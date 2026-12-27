// 画面。グラフをたどる処理は tools.ts にあり、ここは表示と操作だけを受け持つ。

import { TEXT_FILES, buildWorld } from './model.ts';
import { uri } from './mapping.ts';
import * as tools from './tools.ts';
import { agentTools, ask } from './agent.ts';
import type { Sample } from './agent.ts';

/** data/ の中身。Vite が、ファイルの文字をそのまま読み込む */
const files = import.meta.glob<string>('../data/*', { query: '?raw', import: 'default', eager: true });

/** 画面の要素を id で取る。入力欄のときは、$<HTMLInputElement>('…') のように種類を書く */
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const ME = 'inoue02';

// room: 入力中の申請 / checked: 確認した申請 / applications: 出した申請
// order: 調べた受注 / together: ほかの受注の分も合わせるか / pos: 作った発注書
type RoomForm = { room: string; day: string; hour: string; project: string; purpose: string };
type Application = { slot: string; purpose: string; approver: string; notified: number };
/** 画面で扱う発注書。検証で見つかった問題と、登録したかどうかも持つ */
type PoForm = Omit<tools.PurchaseOrder, 'lines'> & { supplierName: string; lines: { item: string; qty: number | string; name: string }[]; problems: string[]; registered: boolean };
type State = {
  room: RoomForm;
  checked: RoomForm | null;
  applications: Application[];
  order: string;
  together: boolean;
  pos: PoForm[] | null;
};
const state: State = {
  room: { room: '', day: '', hour: '', project: '', purpose: '' },
  checked: null,
  applications: [],
  order: '',
  together: false,
  pos: null,
};

let world: ReturnType<typeof buildWorld>;

/** 要素の中に入れられるもの。null や false は何も出さない */
type Child = Node | string | number | false | null | undefined | Child[];

/** 要素を作る。文字は必ず textContent で入れる */
function h(tag: string, attrs: Record<string, any> = {}, ...children: Child[]) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of (children as any[]).flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}
const fillSelect = (id: string, placeholder: string, options: (string | number)[][], value: string) => {
  $(id).replaceChildren(h('option', { value: '' }, placeholder), ...options.map(([v, text]) => h('option', { value: v, selected: String(v) === String(value) }, text)));
};
const table = (head: string[], rows: Child[][]) =>
  h('table', {}, h('thead', {}, h('tr', {}, head.map((x) => h('th', {}, x)))), h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c))))));
const unitLabel = (p: tools.Person) => [p.unit?.name, p.title].filter(Boolean).join('・');
const personLine = (p: tools.Person, why?: string) => h('li', {}, h('span', {}, p.name), unitLabel(p) ? h('span', { class: 'why' }, unitLabel(p)) : null, why ? h('span', { class: 'why' }, why) : null);

// ---- 会議室の申請 ----

function renderRoomForm() {
  const r = state.room;
  fillSelect('room-room', '選んでください', tools.listRooms(world).map((x) => [x.id, `${x.name}（${x.floor}階・${x.capacity}人）`]), r.room);
  fillSelect('room-day', '選んでください', tools.DAYS.map((d) => [d, `${d}曜`]), r.day);
  fillSelect('room-hour', '選んでください', tools.HOURS.map((x) => [x, `${x}時〜`]), r.hour);
  fillSelect('room-project', '付けない', tools.projectsOf(world, uri.user(ME)).map((p) => [p.id, p.name]), r.project);
  $<HTMLInputElement>('room-purpose').value = r.purpose;
}

function renderRoomResult() {
  const c = state.checked;
  if (!c) {
    $('room-result').replaceChildren();
    return;
  }
  const r = tools.roomRequest(world, { applicant: uri.user(ME), room: uri.room(c.room), day: c.day, hour: Number(c.hour), project: c.project ? uri.project(c.project) : null });
  const roomName = tools.nameOf(world, uri.room(c.room));
  const slot = `${roomName}　${c.day}曜 ${c.hour}時〜`;
  const withRole = (role: string) => r.stakeholders.filter((e) => e.reasons.some((x) => x.role === role));
  const whyOf = (e: (typeof r.stakeholders)[number], role: string) => e.reasons.filter((x) => x.role === role).map((x) => x.text).join('、');
  const blocks: Node[] = [];

  if (r.conflicts.length) {
    const free = tools.freeHours(world, uri.room(c.room), c.day);
    blocks.push(
      h('div', { class: 'verdict fail' }, `${slot} は、毎週の定例が入っています。`, h('small', {}, r.conflicts.map((x) => `${x.name}（${x.by.name}・${x.participants}人）`).join('、'))),
      h(
        'div',
        { class: 'panel' },
        h('h3', {}, '同じ曜日で空いている時間'),
        free.length
          ? h('div', { class: 'actions' }, free.map((x) => h('button', { type: 'button', class: 'quiet', onclick: () => recheck({ hour: String(x) }) }, `${x}時〜`)))
          : h('p', { class: 'empty' }, 'この曜日は空きがありません。'),
        h('h3', {}, 'この時間のまま使うなら、先に相談する相手'),
        h('ul', { class: 'people' }, withRole('調整').map((e) => personLine(e.who, whyOf(e, '調整')))),
      ),
    );
  } else {
    blocks.push(h('div', { class: 'verdict pass' }, `${slot} は空いています。`));
  }

  const notify = [...withRole('管理'), ...withRole('設備')].filter((e, i, list) => list.findIndex((x) => x.who.uri === e.who.uri) === i);
  const members = withRole('案件');
  const attendees = withRole('連絡');
  blocks.push(
    h(
      'div',
      { class: 'panel' },
      h('h3', {}, '承認者'),
      r.approver ? h('ul', { class: 'people' }, personLine(r.approver.who)) : h('p', { class: 'empty' }, '承認者が登録されていません。総務課に確認してください。'),
      h('h3', {}, '申請と同時に知らせる相手'),
      h('ul', { class: 'people' }, notify.map((e) => personLine(e.who, e.reasons.filter((x) => x.role !== '連絡' && x.role !== '案件').map((x) => x.text).join('、')))),
      members.length ? h('details', {}, h('summary', {}, `案件のメンバー ${members.length} 人にも知らせます`), h('ul', { class: 'people' }, members.map((e) => personLine(e.who)))) : null,
      attendees.length ? h('details', {}, h('summary', {}, `定例の参加者 ${attendees.length} 人にも知らせます`), h('ul', { class: 'people' }, attendees.map((e) => personLine(e.who)))) : null,
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'primary', onclick: () => apply(r, slot) }, r.conflicts.length ? '相談済みとして申請する' : '申請する'),
      ),
    ),
  );
  $('room-result').replaceChildren(...blocks);
}

function renderRoomHistory() {
  $('room-history').replaceChildren(
    ...(state.applications.length
      ? [
          h('h2', {}, '出した申請'),
          h('div', { class: 'table-wrap' }, table(['内容', '用件', '状態', '知らせた人数'], state.applications.map((a) => [a.slot, a.purpose, `承認待ち（${a.approver}）`, `${a.notified} 人`]))),
        ]
      : []),
  );
}

function recheck(patch: Partial<RoomForm>) {
  state.room = { ...state.room, ...patch };
  state.checked = { ...state.room };
  renderRoom();
}
function apply(r: ReturnType<typeof tools.roomRequest>, slot: string) {
  state.applications = [{ slot, purpose: state.checked?.purpose ?? '', approver: r.approver?.who.name ?? '未登録', notified: r.stakeholders.length }, ...state.applications];
  state.room = { room: '', day: '', hour: '', project: '', purpose: '' };
  state.checked = null;
  renderRoom();
}
function renderRoom() {
  renderRoomForm();
  renderRoomResult();
  renderRoomHistory();
}

// ---- 受注の手配 ----

function renderOrder() {
  const open = tools.listOrders(world).filter((o) => o.status === '未出荷');
  fillSelect('order-pick', '選んでください', open.map((o) => [o.id, `${o.id}　${o.product.name} × ${o.qty}（納期 ${o.due}）`]), state.order);
  if (!state.order) {
    $('order-result').replaceChildren();
    $('po-list').replaceChildren();
    return;
  }
  const req = tools.orderRequirements(world, uri.order(state.order));
  if (!req) return;
  const qtyOf = (p: (typeof req.parts)[number]) => (state.together ? p.shortWithOthers : p.short);
  const short = req.parts.filter((p) => qtyOf(p) > 0 && p.status === '現行');
  const dead = req.parts.filter((p) => p.status === '廃番');
  const blocks: Node[] = [];

  blocks.push(
    short.length
      ? h('div', { class: 'verdict fail' }, `${req.order.product.name} × ${req.order.qty} には、部品が ${short.length} 種類足りません。`)
      : h('div', { class: 'verdict pass' }, `${req.order.product.name} × ${req.order.qty} の部品は、在庫でまかなえます。`),
  );
  if (dead.length) {
    blocks.push(
      h('div', { class: 'verdict fail' }, `廃番の部品を使っています：${dead.map((p) => `${p.name}（${p.code}）`).join('、')}`, h('small', {}, `在庫は ${dead.map((p) => p.stock).join('、')} 個、この受注に ${dead.map((p) => p.need).join('、')} 個使います。追加の発注はできません。`)),
    );
  }
  blocks.push(
    h(
      'label',
      { class: 'check-line' },
      h('input', { type: 'checkbox', checked: state.together, onchange: (e: InputEvent) => { state.together = (e.target as HTMLInputElement).checked; state.pos = null; renderOrder(); } }),
      'ほかの未出荷の受注で使う分も、合わせて数える',
    ),
  );
  if (short.length) {
    blocks.push(
      h('div', { class: 'table-wrap' }, table(['品番', '品名', '必要', '在庫', '不足', '仕入先'], short.map((p) => [p.code, p.name, state.together ? p.need + p.others.reduce((a, o) => a + o.need, 0) : p.need, p.stock, qtyOf(p), p.supplier?.name ?? '未登録']))),
    );
    if (!state.pos) blocks.push(h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => makePos(req) }, '発注書を作る')));
  }
  $('order-result').replaceChildren(...blocks);
  renderPos();
}

function makePos(req: NonNullable<ReturnType<typeof tools.orderRequirements>>) {
  const names = Object.fromEntries(req.parts.map((p) => [p.code, p.name]));
  state.pos = tools.draftPurchaseOrders(req, { user: ME, due: req.order.due, includeOthers: state.together }).map((po) => ({
    ...po,
    supplierName: tools.nameOf(world, uri.supplier(po.supplier)),
    lines: po.lines.map((l) => ({ ...l, name: names[l.item] })),
    problems: [],
    registered: false,
  }));
  renderOrder();
}

/** 検証の結果を、発注書のどこの話かが分かる文にする */
function problemsOf(po: PoForm) {
  const r = tools.validatePurchaseOrder(world, tools.poTurtle([po]));
  const where = (focus: string) => {
    const m = /-(\d+)$/.exec(focus.slice(focus.lastIndexOf('/') + 1).replace(po.id, ''));
    return m ? `${po.lines[Number(m[1]) - 1]?.name ?? '明細'}：` : '';
  };
  return [...r.results, ...r.extra].map((x) => `${where(x.focus)}${x.message}`);
}

function register(po: PoForm) {
  po.problems = problemsOf(po);
  po.registered = po.problems.length === 0;
  renderPos();
}

function renderPos() {
  if (!state.pos) {
    $('po-list').replaceChildren();
    return;
  }
  $('po-list').replaceChildren(
    h('h2', {}, `発注書 ${state.pos.length} 通`),
    ...state.pos.map((po) =>
      h(
        'div',
        { class: 'panel' },
        h(
          'div',
          { class: 'po-head' },
          h('h3', {}, po.supplierName),
          h('label', {}, '希望納期', h('input', { type: 'date', value: po.due, disabled: po.registered, onchange: (e: InputEvent) => { po.due = (e.target as HTMLInputElement).value; } })),
        ),
        h(
          'div',
          { class: 'table-wrap' },
          table(['品番', '品名', '数量'], po.lines.map((l) => [l.item, l.name, h('input', { type: 'number', value: l.qty, 'aria-label': `${l.name} の数量`, disabled: po.registered, onchange: (e: InputEvent) => { l.qty = (e.target as HTMLInputElement).value; } })])),
        ),
        po.problems.length ? h('ul', { class: 'problems' }, po.problems.map((text) => h('li', {}, text))) : null,
        po.registered
          ? h('div', { class: 'verdict pass' }, '登録しました。')
          : h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => register(po) }, '登録する'), po.problems.length ? h('span', { class: 'pill stop' }, '登録できません') : null),
      ),
    ),
  );
}

// ---- アシスタント ----

/** claude.ai のアーティファクトとして開いたときだけ、window.claude がある */
type Claude = {
  use?(name: 'sample'): Promise<Sample | null>;
  hot?: { data?: Partial<State>; snapshot?(save: () => State): void; ready?(start: (data?: Partial<State>) => void): void };
};
const claude = (window as { claude?: Claude }).claude;

let running: AbortController | null = null;
async function setupAssistant() {
  const sample = (await claude?.use?.('sample')) ?? null;
  if (!sample) return;
  $('tab-ask').hidden = false;
  // #ask のまま開き直したとき、最初の描画ではタブがまだないので、ここで描き直す
  if (location.hash === '#ask') render();
  $('free-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const question = $<HTMLInputElement>('free-input').value.trim();
    if (!question) return;
    running?.abort();
    running = new AbortController();
    $<HTMLButtonElement>('free-submit').disabled = true;
    $('free-result').hidden = false;
    $('free-answer').textContent = '調べています…';
    try {
      const reply = await ask(sample, `${question}\n（頼んでいるのは、ログインID ${ME} の利用者です）`, {
        toolList: agentTools(world, () => {}),
        onText: ({ text }) => {
          $('free-answer').textContent = text;
        },
        signal: running.signal,
      });
      $('free-answer').textContent = reply.text;
    } catch (cause) {
      const error = cause as { code?: string; message?: string } | undefined;
      if (error?.code === 'not_granted') {
        $('tab-ask').hidden = true;
        location.hash = '#room';
      } else {
        $('free-answer').textContent = error?.code === 'rate_limited' ? '回数の上限に達しました。少し待ってから試してください。' : `答えを得られませんでした（${error?.message ?? '理由は不明'}）。`;
      }
    } finally {
      $<HTMLButtonElement>('free-submit').disabled = false;
    }
  });
}

// ---- 全体 ----

function render() {
  const tabs = ['room', 'order', ...($('tab-ask').hidden ? [] : ['ask'])];
  const tab = tabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'room';
  for (const name of ['room', 'order', 'ask']) $(`view-${name}`).hidden = name !== tab;
  for (const link of document.querySelectorAll<HTMLElement>('.tabs a')) {
    if (link.dataset.tab === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (tab === 'room') renderRoom();
  if (tab === 'order') renderOrder();
}

function bind() {
  window.addEventListener('hashchange', render);
  for (const key of ['room', 'day', 'hour', 'project', 'purpose']) {
    const field = $<HTMLInputElement | HTMLSelectElement>(`room-${key}`);
    field.addEventListener('input', () => {
      state.room = { ...state.room, [key]: field.value };
    });
  }
  $('room-form').addEventListener('submit', (e) => {
    e.preventDefault();
    recheck({});
  });
  $('order-form').addEventListener('submit', (e) => {
    e.preventDefault();
    state.order = $<HTMLSelectElement>('order-pick').value;
    state.pos = null;
    renderOrder();
  });
}

async function start(saved: Partial<State>) {
  Object.assign(state, saved);
  try {
    const get = (path: string) => {
      const text = files[`../${path}`];
      if (text === undefined) throw new Error(`${path} がありません`);
      return text;
    };
    world = buildWorld({ apps: JSON.parse(get('data/apps.json')).apps, texts: Object.fromEntries(TEXT_FILES.map((f) => [f.id, get(f.path)])) });
  } catch (error) {
    $('load-error').hidden = false;
    $('load-error').textContent = `データを読み込めませんでした。ページを開き直してください。（${error instanceof Error ? error.message : error}）`;
    return;
  }
  const me = tools.person(world, uri.user(ME));
  $('who').textContent = `${me.name}（${me.unit?.name ?? ''}）でログイン中`;
  bind();
  render();
  await setupAssistant();
}

const hot = claude?.hot;
hot?.snapshot?.(() => state);
if (hot?.ready) hot.ready((data) => start(data ?? {}));
else start(hot?.data ?? {});
