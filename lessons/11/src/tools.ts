// グラフをたどる関数。画面も、テストも、Claude に渡すツールも、ここの関数を呼ぶ。
// どの関数も world.graph にあるトリプルだけで答える。トリプルがなければ、空や null を返す。

import { NS, RDF_TYPE, SAME_AS, Graph, infer, isLiteral, literalParts, loadTurtle } from './engine.ts';
import type { Triple } from './engine.ts';
import { validate } from './shacl.ts';

const { v, org, schema, d } = NS;

/** グラフをたどる関数に渡すもの */
export type World = { graph: Graph };

const PREFIXES = [
  [v, 'v:'], [NS.s, 's:'], [d, 'd:'], [org, 'org:'], [schema, 'schema:'], [NS.owl, 'owl:'], [NS.rdfs, 'rdfs:'], [NS.rdf, 'rdf:'], [NS.xsd, 'xsd:'],
];
export function shorten(term: string) {
  for (const [long, short] of PREFIXES) if (term.startsWith(long)) return short + term.slice(long.length);
  return term;
}

const textOf = (g: Graph, s: string, p: string) => {
  const o = g.objects(s, p).find(isLiteral);
  return o ? literalParts(o).value : '';
};
const numberOf = (g: Graph, s: string, p: string) => {
  const t = textOf(g, s, p);
  return t === '' ? null : Number(t);
};
/** 書いてあるトリプルを先に、導いたトリプルを後に並べる */
const writtenFirst = (triples: Triple[]) => [...triples].sort((a, b) => Number(Boolean(a.inferred)) - Number(Boolean(b.inferred)));
const first = (g: Graph, s: string, p: string) => writtenFirst(g.match(s, p, null)).find((t) => !isLiteral(t.o))?.o ?? null;
const isWritten = (g: Graph, s: string, p: string, o: string) => {
  const t = g.get(s, p, o);
  return Boolean(t && !t.inferred);
};
const codeOf = (u: string) => u.slice(u.lastIndexOf('/') + 1);
export const nameOf = (world: World, u: string) => textOf(world.graph, u, schema + 'name') || codeOf(u);

/** 答えの根拠にしたトリプル。導いたものには、決まりの名前と、元になったトリプルが付く */
export type Evidence = {
  triple: string[];
  how: string;
  source?: string;
  rule?: string;
  from?: string[][];
};
/** そのトリプルが、書いてあるのか、導いたのか。なければ null */
export function evidence(world: World, s: string, p: string, o: string): Evidence | null {
  const t = world.graph.get(s, p, o);
  if (!t) return null;
  if (t.inferred) return { triple: [s, p, o], how: '導いた', rule: t.inferred.label, from: t.inferred.from.map((f) => [f.s, f.p, f.o]) };
  return { triple: [s, p, o], how: '書いてある', source: t.source };
}
/** 主語、述語、目的語の3つ組 */
type Spo = [string, string, string];
const evs = (world: World, list: Spo[]) => list.map(([s, p, o]) => evidence(world, s, p, o)).filter((e) => e !== null);

// ---- 人 ----

/** 同じものとして結ばれている URI を、自分も含めて返す */
export function sameThings(world: World, u: string) {
  const g = world.graph;
  const seen = new Set([u]);
  const queue = [u];
  while (queue.length) {
    const x = queue.pop()!; // 空でないことは while で見ている
    for (const y of [...g.objects(x, SAME_AS), ...g.subjects(SAME_AS, x)]) {
      if (!seen.has(y)) {
        seen.add(y);
        queue.push(y);
      }
    }
  }
  return [...seen];
}

/** 社員番号とログインIDを1人にまとめる。対応表がなければ、まとまらない */
export function person(world: World, u: string) {
  const g = world.graph;
  const ids = sameThings(world, u);
  const emp = ids.find((x) => isWritten(g, x, RDF_TYPE, v + '社員')) ?? null;
  const user = ids.find((x) => isWritten(g, x, RDF_TYPE, v + '利用者')) ?? null;
  const unitTriple = emp ? g.match(emp, org + 'memberOf', null).find((t) => t.source === 'jinji') : null;
  const unit = unitTriple ? unitTriple.o : null;
  return {
    uri: emp ?? u,
    ids,
    no: emp ? codeOf(emp) : '',
    login: user ? codeOf(user) : '',
    name: textOf(g, emp ?? u, schema + 'name') || codeOf(u),
    title: emp ? textOf(g, emp, v + '役職') : '',
    unit: unit ? { uri: unit, name: nameOf(world, unit) } : null,
    linked: Boolean(emp && user),
  };
}

/** 1人分の情報。person が返すものの型 */
export type Person = ReturnType<typeof person>;

export function findPeople(world: World, text: string) {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const hits = new Map<string, Person>();
  for (const type of ['社員', '利用者']) {
    for (const u of world.graph.subjects(RDF_TYPE, v + type)) {
      if (!isWritten(world.graph, u, RDF_TYPE, v + type)) continue;
      const p = person(world, u);
      if (hits.has(p.uri)) continue;
      if ([p.name.replace(/\s/g, ''), p.no, p.login].some((x) => x.toLowerCase().includes(q.replace(/\s/g, '')))) hits.set(p.uri, p);
    }
  }
  return [...hits.values()].slice(0, 20);
}

function headOf(world: World, unit: string) {
  const h = writtenFirst(world.graph.match(null, org + 'headOf', unit))[0]?.s;
  return h ? { who: person(world, h), evidence: evs(world, [[h, org + 'headOf', unit]]) } : null;
}

/** その部署と、下にある部署すべての所属者。下の部署は、決まりから導いたトリプルでたどる */
export function membersUnder(world: World, unit: string) {
  const g = world.graph;
  const out = new Map<string, { who: Person; evidence: Evidence[] }>();
  const units = [unit, ...g.subjects(org + 'transitiveSubOrganizationOf', unit)];
  for (const x of units) {
    for (const m of writtenFirst(g.match(null, org + 'memberOf', x)).map((t) => t.s)) {
      const who = person(world, m);
      if (out.has(who.uri)) continue;
      const proof: Spo[] = [[m, org + 'memberOf', x]];
      if (x !== unit) proof.push([x, org + 'transitiveSubOrganizationOf', unit]);
      out.set(who.uri, { who, evidence: evs(world, proof) });
    }
  }
  return [...out.values()];
}

// ---- 会議室の申請 ----

export const DAYS = ['月', '火', '水', '木', '金'];
export const HOURS = [9, 10, 11, 13, 14, 15, 16];

export function listRooms(world: World) {
  const g = world.graph;
  return g
    .subjects(RDF_TYPE, v + '会議室')
    .map((u) => ({ uri: u, id: codeOf(u), name: nameOf(world, u), capacity: numberOf(g, u, v + '定員'), floor: numberOf(g, u, v + '階') }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function listProjects(world: World) {
  return world.graph
    .subjects(RDF_TYPE, v + '案件')
    .map((u) => ({ uri: u, id: codeOf(u), name: nameOf(world, u) }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

const ROLE_ORDER = ['調整', '管理', '設備', '連絡', '案件'];

/** 会議室の利用申請。applicant、room、project は URI。project は無くてもよい */
export type RoomRequest = { applicant: string; room: string; day: string; hour: number; project?: string | null };
/** 関係者1人と、関係する理由 */
type Stakeholder = { who: Person; reasons: { role: string; text: string; evidence: Evidence[] }[] };

/** 会議室の利用申請について、承認者と、承認経路には載らない関係者を返す */
export function roomRequest(world: World, request: RoomRequest) {
  const g = world.graph;
  const applicant = person(world, request.applicant);
  const approverUri = first(g, request.applicant, v + '承認者');
  const approver = approverUri
    ? { who: person(world, approverUri), evidence: evs(world, [[request.applicant, v + '承認者', approverUri]]) }
    : null;

  const people = new Map<string, Stakeholder>();
  const note = (who: Person, role: string, text: string, proof: Evidence[]) => {
    if (who.uri === applicant.uri) return;
    const entry = people.get(who.uri) ?? { who, reasons: [] };
    people.set(who.uri, entry);
    if (!entry.reasons.some((r) => r.role === role && r.text === text)) entry.reasons.push({ role, text, evidence: proof });
  };

  // 1. 同じ部屋・同じ枠の定例予約
  const conflicts: { uri: string; name: string; by: { uri: string; name: string }; participants: number }[] = [];
  for (const b of g.subjects(v + '部屋', request.room)) {
    if (!g.has(b, RDF_TYPE, v + '定例予約')) continue;
    if (textOf(g, b, v + '曜日') !== request.day || numberOf(g, b, v + '開始時') !== request.hour) continue;
    const by = first(g, b, v + '主催');
    if (!by) continue;
    const label = nameOf(world, b);
    const base: Spo[] = [[b, v + '部屋', request.room], [b, v + '主催', by]];
    const isProject = g.has(by, RDF_TYPE, v + '案件');
    const contactUnit = isProject ? first(g, by, v + '主管部署') : by;
    const head = contactUnit ? headOf(world, contactUnit) : null;
    if (head) note(head.who, '調整', `定例「${label}」の主催責任者`, [...evs(world, base), ...head.evidence]);
    const members = isProject
      ? g.objects(by, v + 'メンバー').map((m) => ({ who: person(world, m), evidence: evs(world, [[by, v + 'メンバー', m]]) }))
      : membersUnder(world, by);
    for (const m of members) note(m.who, '連絡', `定例「${label}」の参加者`, [...evs(world, base), ...m.evidence]);
    conflicts.push({
      uri: b,
      name: label,
      by: {
        uri: by,
        name: nameOf(world, by),
      },
      participants: members.length,
    });
  }

  // 2. 部屋の管理部署の長
  const manager = first(g, request.room, v + '管理部署');
  const managerHead = manager ? headOf(world, manager) : null;
  if (manager && managerHead) {
    note(managerHead.who, '管理', `部屋の管理部署（${nameOf(world, manager)}）の長`, [...evs(world, [[request.room, v + '管理部署', manager]]), ...managerHead.evidence]);
  }

  // 3. 部屋にある設備の管理担当
  for (const q of g.subjects(v + '設置場所', request.room)) {
    const keeper = first(g, q, v + '管理担当');
    if (keeper) note(person(world, keeper), '設備', `設備「${nameOf(world, q)}」の管理担当`, evs(world, [[q, v + '設置場所', request.room], [q, v + '管理担当', keeper]]));
  }

  // 4. 申請に案件が付いていれば、そのメンバー
  if (request.project) {
    for (const m of g.objects(request.project, v + 'メンバー')) {
      note(person(world, m), '案件', `案件「${nameOf(world, request.project)}」のメンバー`, evs(world, [[request.project, v + 'メンバー', m]]));
    }
  }

  const rank = (e: Stakeholder) => Math.min(...e.reasons.map((r) => ROLE_ORDER.indexOf(r.role)));
  const stakeholders = [...people.values()].sort((a, b) => rank(a) - rank(b) || a.who.name.localeCompare(b.who.name, 'ja'));
  const count = (role: string) => stakeholders.filter((e) => e.reasons.some((r) => r.role === role)).length;
  return {
    applicant,
    approver,
    conflicts,
    stakeholders,
    summary: {
      total: stakeholders.length,
      byRole: Object.fromEntries(ROLE_ORDER.map((r) => [r, count(r)])),
      unitUnknown: stakeholders.filter((e) => !e.who.unit).length,
    },
  };
}

// ---- 受注から発注へ ----

export function listOrders(world: World) {
  const g = world.graph;
  return g
    .subjects(RDF_TYPE, v + '受注')
    .map((u) => {
      const product = first(g, u, v + '受注品目')!; // ! は、必ず値があるという印。どの受注にも商品と数量がある
      return {
        uri: u,
        id: codeOf(u),
        product: {
          uri: product,
          code: codeOf(product),
          name: nameOf(world, product),
        },
        qty: numberOf(g, u, v + '数量')!,
        due: textOf(g, u, v + '納期'),
        status: textOf(g, u, v + '状態'),
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

function bomLines(world: World, item: string) {
  const g = world.graph;
  return g
    .subjects(v + '親', item)
    .filter((n) => g.has(n, RDF_TYPE, v + '部品構成'))
    .map((n) => ({ node: n, child: first(g, n, v + '子')!, qty: numberOf(g, n, v + '員数')! })); // どの行にも子と員数がある
}

/**
 * 末端の部品と必要数。数は掛け算なので、決まりでは出せず、部品表のノードをコードでたどる。
 * 返り値のキーは部品の URI。need は必要数、paths は商品からその部品までの道のり。
 */
export function explode(world: World, item: string, qty: number, trail: string[] = [], out = new Map<string, { need: number; paths: string[][] }>()) {
  const lines = bomLines(world, item);
  if (lines.length === 0 || trail.length > 12) {
    const entry = out.get(item) ?? { need: 0, paths: [] };
    entry.need += qty;
    entry.paths.push([...trail, item]);
    out.set(item, entry);
    return out;
  }
  for (const line of lines) explode(world, line.child, qty * line.qty, [...trail, item], out);
  return out;
}

/** その品目を、どの階層かで使っている商品。決まりから導いた「部品」の線を逆にたどる */
export function whereUsed(world: World, part: string) {
  const g = world.graph;
  return g
    .subjects(v + '部品', part)
    .filter((x) => g.has(x, RDF_TYPE, v + '商品'))
    .map((x) => ({ uri: x, code: codeOf(x), name: nameOf(world, x), evidence: evidence(world, x, v + '部品', part) }));
}

export function orderRequirements(world: World, orderUri: string) {
  const g = world.graph;
  const order = listOrders(world).find((o) => o.uri === orderUri);
  if (!order) return null;
  const open = listOrders(world).filter((o) => o.status === '未出荷' && o.uri !== orderUri);
  const parts = [...explode(world, order.product.uri, order.qty)].map(([u, entry]) => {
    const stock = numberOf(g, u, v + '在庫') ?? 0;
    const supplier = first(g, u, v + '調達先');
    // ほかの未出荷の受注のうち、商品がこの部品を使うもの。使うかどうかは、導いたトリプル1本で分かる
    const others = open
      .filter((o) => g.has(o.product.uri, v + '部品', u))
      .map((o) => ({ order: o.id, need: explode(world, o.product.uri, o.qty).get(u)?.need ?? 0 }));
    const othersNeed = others.reduce((sum, o) => sum + o.need, 0);
    return {
      uri: u,
      code: codeOf(u),
      name: nameOf(world, u),
      need: entry.need,
      paths: entry.paths.map((p) => p.map(codeOf)),
      stock,
      short: Math.max(0, entry.need - stock),
      status: textOf(g, u, v + '状態'),
      supplier: supplier ? { uri: supplier, id: codeOf(supplier), name: nameOf(world, supplier) } : null,
      others,
      shortWithOthers: Math.max(0, entry.need + othersNeed - stock),
    };
  });
  parts.sort((a, b) => b.short - a.short || a.code.localeCompare(b.code));
  const involved = g.objects(order.product.uri, v + '部品');
  return {
    order,
    parts,
    involved: involved.length,
    summary: {
      leafKinds: parts.length,
      short: parts.filter((p) => p.short > 0).length,
      shortWithOthers: parts.filter((p) => p.shortWithOthers > 0).length,
      discontinued: parts.filter((p) => p.status === '廃番').map((p) => p.code),
    },
  };
}

const TURTLE_HEAD = [
  '@prefix v: <https://example.com/gyomu/vocab#> .',
  '@prefix d: <https://example.com/gyomu/> .',
  '@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .',
  '',
].join('\n');

/** 発注書1通。画面で直した値をそのまま入れるので、数量には数のほかに文字も入る */
export type PurchaseOrder = { id: string; supplier: string; user: string; due: string; lines: { item: string; qty: number | string }[] };

/** 発注書を Turtle にする。値は入力のまま書く */
export function poTurtle(pos: PurchaseOrder[]) {
  const ref = (kind: string, id: string) => `<https://example.com/gyomu/${kind}/${String(id).replace(/[<>"{}|^`\\\s]/g, '')}>`;
  const blocks: string[] = [];
  for (const po of pos) {
    const self = ref('po', po.id);
    blocks.push(
      `${self} a v:発注書 ;\n    v:発注先 ${ref('supplier', po.supplier)} ;\n    v:担当 ${ref('user', po.user)} ;\n    v:希望納期 ${quoteAs(po.due, /^\d{4}-\d{2}-\d{2}$/, 'date')} .`,
    );
    po.lines.forEach((line, i) => {
      blocks.push(
        `${ref('po', `${po.id}-${i + 1}`)} a v:発注明細 ;\n    v:所属発注書 ${self} ;\n    v:品目 ${ref('item', line.item)} ;\n    v:数量 ${quoteAs(line.qty, /^-?\d+$/, 'integer')} .`,
      );
    });
  }
  return `${TURTLE_HEAD}\n${blocks.join('\n\n')}\n`;
}
/** 形が合えば型を付け、合わなければただの文字として書く。壊れた値を、壊れたまま検証に渡すため */
function quoteAs(value: number | string, pattern: RegExp, type: string) {
  const text = String(value).replace(/["\\\n\r]/g, '');
  return pattern.test(text) ? `"${text}"^^xsd:${type}` : `"${text}"`;
}

type Requirements = NonNullable<ReturnType<typeof orderRequirements>>;
/** 不足している現行の部品を、仕入先ごとの発注書にまとめる。廃番の部品は入れない */
export function draftPurchaseOrders(req: Requirements, { user, due, includeOthers = false }: { user: string; due: string; includeOthers?: boolean }) {
  const bySupplier = new Map<string, PurchaseOrder>();
  for (const p of req.parts) {
    const qty = includeOthers ? p.shortWithOthers : p.short;
    if (qty <= 0 || p.status !== '現行' || !p.supplier) continue;
    const po = bySupplier.get(p.supplier.id) ?? { id: `NEW-${p.supplier.id}`, supplier: p.supplier.id, user, due, lines: [] };
    po.lines.push({ item: p.code, qty });
    bySupplier.set(p.supplier.id, po);
  }
  return [...bySupplier.values()];
}

function cloneGraph(g: Graph) {
  const copy = new Graph();
  for (const t of g.all()) copy.add(t.s, t.p, t.o, { source: t.source });
  return copy;
}

/** 検証に使うもの。asWritten は書いたままのグラフ、shapes はシェイプ */
export type CheckWorld = World & { asWritten: Graph; shapes: Graph; source: { texts: Record<string, string> } };

/**
 * 発注書（Turtle）を検証する。登録はしない。
 * 検証は「書いたまま」のグラフにかける。afterRules が true のときは、決まりを当てた後にかける（比べるため）。
 */
export function validatePurchaseOrder(world: CheckWorld, turtle: string, { afterRules = false } = {}) {
  const g = cloneGraph(world.asWritten);
  try {
    loadTurtle(g, turtle, 'draft');
  } catch (error) {
    return { ok: false, parseError: error instanceof Error ? error.message : String(error), results: [], extra: [] };
  }
  if (afterRules) {
    loadTurtle(g, world.source.texts.orgRules, 'orgRules');
    loadTurtle(g, world.source.texts.rules, 'rules');
    infer(g);
  }
  const results = validate(g, world.shapes).map((r) => ({ focus: r.focus, path: r.path, constraint: r.constraint, value: r.value ?? null, message: r.message }));

  // SHACL のこの部分集合では書けない確認。明細の品目の仕入先が、発注書の発注先と同じか
  const extra: { focus: string; message: string; value: string }[] = [];
  for (const line of g.subjects(RDF_TYPE, v + '発注明細')) {
    const item = first(g, line, v + '品目');
    const po = first(g, line, v + '所属発注書');
    const to = po ? first(g, po, v + '発注先') : null;
    const supplier = item ? first(g, item, v + '調達先') : null;
    if (item && to && supplier && supplier !== to) {
      extra.push({ focus: line, message: `${codeOf(item)} の仕入先は ${nameOf(world, supplier)} で、発注先と違う`, value: to });
    }
  }
  return { ok: results.length === 0 && extra.length === 0, parseError: null, results, extra };
}

/** その部屋・その曜日で、定例が入っていない開始時 */
export function freeHours(world: World, room: string, day: string) {
  const g = world.graph;
  const taken = new Set(
    g.subjects(v + '部屋', room).filter((b) => g.has(b, RDF_TYPE, v + '定例予約') && textOf(g, b, v + '曜日') === day).map((b) => numberOf(g, b, v + '開始時')),
  );
  return HOURS.filter((x) => !taken.has(x));
}

/** その人がメンバーになっている案件 */
export function projectsOf(world: World, userUri: string) {
  const ids = new Set(sameThings(world, userUri));
  return listProjects(world).filter((p) => world.graph.objects(p.uri, v + 'メンバー').some((m) => ids.has(m)));
}
