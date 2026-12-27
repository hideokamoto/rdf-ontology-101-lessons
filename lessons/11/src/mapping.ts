// 業務アプリのレコードを、トリプルに写す。1本のアプリにつき関数が1つ。
// 写し方はここに書いてある分がすべてで、アプリにない事実は足していない。

import { NS, RDF_TYPE, SAME_AS } from './engine.ts';
import type { Graph } from './engine.ts';

const { d, v, org, schema, xsd } = NS;

/** アプリのレコード1件。項目名はアプリごとに違うので、値の型は決めない */
type Row = Record<string, any>;
export type App = { id: string; records: Row[] };
type Add = (s: string, p: string, o: string) => void;

const lit = (value: string) => `"${String(value).replace(/["\\]/g, '\\$&')}"`;
const num = (value: number) => `"${value}"^^${xsd}integer`;
const date = (value: string) => `"${value}"^^${xsd}date`;

export const uri = {
  emp: (no: string) => `${d}emp/${no}`,
  user: (login: string) => `${d}user/${login}`,
  unit: (code: string) => `${d}unit/${code}`,
  room: (id: string) => `${d}room/${id}`,
  equip: (id: string) => `${d}equip/${id}`,
  booking: (id: string) => `${d}booking/${id}`,
  project: (id: string) => `${d}project/${id}`,
  item: (code: string) => `${d}item/${code}`,
  bom: (parent: string, child: string) => `${d}bom/${parent}_${child}`,
  supplier: (id: string) => `${d}supplier/${id}`,
  order: (id: string) => `${d}order/${id}`,
};

/** 主催の欄は、部署コード（U…）か案件ID（J…）のどちらかが入る */
const organizer = (code: string) => (code.startsWith('U') ? uri.unit(code) : uri.project(code));

/** アプリの id ごとの写し方。r はレコード、add はトリプルを1本足す関数 */
export const MAPPINGS: Record<string, (r: Row, add: Add) => void> = {
  jinji: (r, add) => {
    const s = uri.emp(r.no);
    add(s, RDF_TYPE, v + '社員');
    add(s, schema + 'name', lit(r.name));
    add(s, v + '役職', lit(r.title));
    add(s, org + 'memberOf', uri.unit(r.unit));
  },
  soshiki: (r, add) => {
    const s = uri.unit(r.code);
    add(s, RDF_TYPE, org + (r.parent ? 'OrganizationalUnit' : 'FormalOrganization'));
    add(s, schema + 'name', lit(r.name));
    if (r.parent) add(s, org + 'subOrganizationOf', uri.unit(r.parent));
    if (r.head) add(uri.emp(r.head), org + 'headOf', s);
  },
  shinsei: (r, add) => {
    const s = uri.user(r.login);
    add(s, RDF_TYPE, v + '利用者');
    add(s, schema + 'name', lit(r.name));
    add(s, schema + 'email', lit(r.email));
    if (r.approver) add(s, v + '承認者', uri.user(r.approver));
  },
  idmap: (r, add) => add(uri.user(r.login), SAME_AS, uri.emp(r.no)),
  kaigishitsu: (r, add) => {
    const s = uri.room(r.id);
    add(s, RDF_TYPE, v + '会議室');
    add(s, schema + 'name', lit(r.name));
    add(s, v + '階', num(r.floor));
    add(s, v + '定員', num(r.capacity));
    add(s, v + '管理部署', uri.unit(r.unit));
  },
  setsubi: (r, add) => {
    const s = uri.equip(r.id);
    add(s, RDF_TYPE, v + '設備');
    add(s, schema + 'name', lit(r.name));
    add(s, v + '設置場所', uri.room(r.room));
    add(s, v + '管理担当', uri.emp(r.keeper));
  },
  teirei: (r, add) => {
    const s = uri.booking(r.id);
    add(s, RDF_TYPE, v + '定例予約');
    add(s, schema + 'name', lit(r.name));
    add(s, v + '部屋', uri.room(r.room));
    add(s, v + '曜日', lit(r.day));
    add(s, v + '開始時', num(r.hour));
    add(s, v + '主催', organizer(r.by));
  },
  anken: (r, add) => {
    const s = uri.project(r.id);
    add(s, RDF_TYPE, v + '案件');
    add(s, schema + 'name', lit(r.name));
    add(s, v + '主管部署', uri.unit(r.unit));
    for (const login of r.members) add(s, v + 'メンバー', uri.user(login));
  },
  hinmoku: (r, add) => {
    const s = uri.item(r.code);
    add(s, RDF_TYPE, v + r.kind);
    add(s, schema + 'name', lit(r.name));
    add(s, v + '在庫', num(r.stock));
    add(s, v + '状態', lit(r.status));
    if (r.supplier) add(s, v + '調達先', uri.supplier(r.supplier));
    if (r.kind === '購入部品' && r.status === '現行') add(s, RDF_TYPE, v + '発注できる品目');
  },
  // 員数は親だけにも子だけにも付かない値なので、n項関係として、関係そのものを1つのノードにして書く。たどるための直接の線も1本引く
  buhinhyo: (r, add) => {
    const s = uri.bom(r.parent, r.child);
    add(s, RDF_TYPE, v + '部品構成');
    add(s, v + '親', uri.item(r.parent));
    add(s, v + '子', uri.item(r.child));
    add(s, v + '員数', num(r.qty));
    add(uri.item(r.parent), v + '直接の部品', uri.item(r.child));
  },
  shiiresaki: (r, add) => {
    const s = uri.supplier(r.id);
    add(s, RDF_TYPE, v + '仕入先');
    add(s, schema + 'name', lit(r.name));
  },
  juchu: (r, add) => {
    const s = uri.order(r.id);
    add(s, RDF_TYPE, v + '受注');
    add(s, v + '受注品目', uri.item(r.product));
    add(s, v + '数量', num(r.qty));
    add(s, v + '納期', date(r.due));
    add(s, v + '状態', lit(r.status));
  },
};

/** アプリ1本分を写す。出どころとして、アプリの id をトリプルに付ける */
export function mapApp(graph: Graph, app: App) {
  let added = 0;
  const add: Add = (s, p, o) => {
    if (graph.add(s, p, o, { source: app.id })) added += 1;
  };
  for (const record of app.records) MAPPINGS[app.id](record, add);
  return added;
}
