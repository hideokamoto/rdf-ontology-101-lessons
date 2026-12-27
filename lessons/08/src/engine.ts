// トリプルの入れ物と、決まりから事実を導く処理。
// 項（主語・述語・目的語）は N3.js の id 文字列で持つ。URI はそのまま、値は '"…"' で始まる。

import { Parser } from 'n3';

export const NS = {
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  owl: 'http://www.w3.org/2002/07/owl#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  sh: 'http://www.w3.org/ns/shacl#',
  schema: 'https://schema.org/',
  org: 'http://www.w3.org/ns/org#',
  v: 'https://example.com/gyomu/vocab#',
  d: 'https://example.com/gyomu/',
  s: 'https://example.com/gyomu/shapes#',
};

export const RDF_TYPE = NS.rdf + 'type';
export const SAME_AS = NS.owl + 'sameAs';

export const isLiteral = (term: string) => term.startsWith('"');

/** 値の項を、文字・型・言語に分ける */
export function literalParts(term: string) {
  const end = term.lastIndexOf('"');
  const value = term.slice(1, end);
  const rest = term.slice(end + 1);
  if (rest.startsWith('^^')) return { value, datatype: rest.slice(2), lang: '' };
  if (rest.startsWith('@')) return { value, datatype: NS.rdf + 'langString', lang: rest.slice(1) };
  return { value, datatype: NS.xsd + 'string', lang: '' };
}

/** 導いたときに使った決まりと、元になったトリプル */
type Inferred = { rule: string; label: string; from: Triple[] };
/** トリプル1本。s は主語、p は述語、o は目的語、source は出どころ */
export type Triple = { s: string; p: string; o: string; source?: string; inferred?: Inferred };

const keyOf = (s: string, p: string, o: string) => `${s}\u0001${p}\u0001${o}`;

export class Graph {
  byKey = new Map<string, Triple>();
  bySubject = new Map<string, Triple[]>();
  byPredicate = new Map<string, Triple[]>();
  byObject = new Map<string, Triple[]>();

  get size() {
    return this.byKey.size;
  }

  has(s: string, p: string, o: string) {
    return this.byKey.has(keyOf(s, p, o));
  }

  get(s: string, p: string, o: string) {
    return this.byKey.get(keyOf(s, p, o));
  }

  /** 新しく入ったら true。すでにあれば何もしない */
  add(s: string, p: string, o: string, meta?: { source?: string; inferred?: Inferred }) {
    const key = keyOf(s, p, o);
    if (this.byKey.has(key)) return false;
    const triple = { s, p, o, ...meta };
    this.byKey.set(key, triple);
    index(this.bySubject, s, triple);
    index(this.byPredicate, p, triple);
    index(this.byObject, o, triple);
    return true;
  }

  /** null は「何でもよい」 */
  match(s: string | null, p: string | null, o: string | null): Triple[] {
    if (s !== null && p !== null && o !== null) {
      const hit = this.get(s, p, o);
      return hit ? [hit] : [];
    }
    const pool =
      s !== null ? this.bySubject.get(s) : o !== null ? this.byObject.get(o) : p !== null ? this.byPredicate.get(p) : null;
    const source = pool ?? (s === null && p === null && o === null ? [...this.byKey.values()] : []);
    return source.filter((t) => (s === null || t.s === s) && (p === null || t.p === p) && (o === null || t.o === o));
  }

  objects(s: string, p: string) {
    return this.match(s, p, null).map((t) => t.o);
  }

  subjects(p: string, o: string) {
    return this.match(null, p, o).map((t) => t.s);
  }

  all() {
    return [...this.byKey.values()];
  }
}

function index(map: Map<string, Triple[]>, key: string, triple: Triple) {
  const list = map.get(key);
  if (list) list.push(triple);
  else map.set(key, [triple]);
}

/** N3.js の Parser で Turtle を読み、出どころ（ファイル名）を付けてグラフに入れる */
export function loadTurtle(graph: Graph, text: string, source: string) {
  const quads = new Parser().parse(text);
  let added = 0;
  for (const quad of quads) {
    if (graph.add(quad.subject.id, quad.predicate.id, quad.object.id, { source })) added += 1;
  }
  return added;
}

/** 規則1つ。run は、前提がそろったトリプルを見つけるたびに emit を呼ぶ。from は前提にしたトリプル */
type Rule = {
  id: string;
  label: string;
  run(g: Graph, emit: (s: string, p: string, o: string, from: Triple[]) => void): void;
};

/**
 * 規則の一覧。名前は W3C の RDFS と OWL 2 RL の規則名に合わせた。このアプリのデータと決まりで働く7種だけを実装している。
 * どれも「前提のトリプルがそろったら、新しいトリプルを1本足す」だけ。
 */
export const RULES: Rule[] = [
  {
    id: 'rdfs9',
    label: 'サブクラス',
    run(g, emit) {
      for (const sub of g.match(null, NS.rdfs + 'subClassOf', null)) {
        for (const typed of g.match(null, RDF_TYPE, sub.s)) emit(typed.s, RDF_TYPE, sub.o, [typed, sub]);
      }
    },
  },
  {
    id: 'rdfs7',
    label: 'サブプロパティ',
    run(g, emit) {
      for (const rule of g.match(null, NS.rdfs + 'subPropertyOf', null)) {
        for (const use of g.match(null, rule.s, null)) emit(use.s, rule.o, use.o, [use, rule]);
      }
    },
  },
  {
    id: 'prp-trp',
    label: '推移性',
    run(g, emit) {
      for (const rule of g.match(null, RDF_TYPE, NS.owl + 'TransitiveProperty')) {
        for (const a of g.match(null, rule.s, null)) {
          for (const b of g.match(a.o, rule.s, null)) emit(a.s, rule.s, b.o, [a, b, rule]);
        }
      }
    },
  },
  {
    id: 'prp-inv',
    label: '逆プロパティ',
    run(g, emit) {
      for (const rule of g.match(null, NS.owl + 'inverseOf', null)) {
        for (const use of g.match(null, rule.s, null)) emit(use.o, rule.o, use.s, [use, rule]);
        for (const use of g.match(null, rule.o, null)) emit(use.o, rule.s, use.s, [use, rule]);
      }
    },
  },
  {
    id: 'eq-sym',
    label: '同じもの（逆向き）',
    run(g, emit) {
      for (const same of g.match(null, SAME_AS, null)) emit(same.o, SAME_AS, same.s, [same]);
    },
  },
  {
    id: 'eq-rep-s',
    label: '同じもの（主語を置き換え）',
    run(g, emit) {
      for (const same of g.match(null, SAME_AS, null)) {
        for (const fact of g.match(same.s, null, null)) {
          if (fact.p !== SAME_AS) emit(same.o, fact.p, fact.o, [fact, same]);
        }
      }
    },
  },
  {
    id: 'eq-rep-o',
    label: '同じもの（目的語を置き換え）',
    run(g, emit) {
      for (const same of g.match(null, SAME_AS, null)) {
        for (const fact of g.match(null, null, same.s)) {
          if (fact.p !== SAME_AS) emit(fact.s, fact.p, same.o, [fact, same]);
        }
      }
    },
  },
];

/**
 * 新しいトリプルが出なくなるまで、決まりを繰り返し当てる。
 * 導いたトリプルには、どの決まりで、どのトリプルから導いたかを残す。
 */
export function infer(graph: Graph, rules = RULES) {
  let rounds = 0;
  let added = 0;
  for (;;) {
    const pending: { s: string; p: string; o: string; rule: Rule; from: Triple[] }[] = [];
    const emit = (s: string, p: string, o: string, from: Triple[], rule: Rule) => {
      // 値は主語になれない。値から先へはたどれない
      if (isLiteral(s)) return;
      if (!graph.has(s, p, o)) pending.push({ s, p, o, rule, from });
    };
    for (const rule of rules) {
      rule.run(graph, (s, p, o, from) => emit(s, p, o, from, rule));
    }
    let addedThisRound = 0;
    for (const item of pending) {
      const ok = graph.add(item.s, item.p, item.o, {
        source: '導いた',
        inferred: {
          rule: item.rule.id,
          label: item.rule.label,
          from: item.from.map((t) => ({ s: t.s, p: t.p, o: t.o })),
        },
      });
      if (ok) addedThisRound += 1;
    }
    rounds += 1;
    added += addedThisRound;
    if (addedThisRound === 0) return { rounds, added };
  }
}
