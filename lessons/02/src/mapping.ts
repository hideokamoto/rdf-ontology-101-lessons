// 業務アプリのレコードを、トリプルに写す。1本のアプリにつき関数が1つ。
// 写し方はここに書いてある分がすべてで、アプリにない事実は足していない。

import { NS, RDF_TYPE } from './engine.ts';
import type { Graph } from './engine.ts';

const { d, v, org, schema } = NS;

/** アプリのレコード1件。項目名はアプリごとに違うので、値の型は決めない */
type Row = Record<string, any>;
export type App = { id: string; records: Row[] };
type Add = (s: string, p: string, o: string) => void;

const lit = (value: string) => `"${String(value).replace(/["\\]/g, '\\$&')}"`;

export const uri = {
  emp: (no: string) => `${d}emp/${no}`,
  user: (login: string) => `${d}user/${login}`,
  unit: (code: string) => `${d}unit/${code}`,
};

/** アプリの id ごとの写し方。r はレコード、add はトリプルを1本足す関数 */
export const MAPPINGS: Record<string, (r: Row, add: Add) => void> = {
  jinji: (r, add) => {
    const s = uri.emp(r.no);
    add(s, RDF_TYPE, v + '社員');
    add(s, schema + 'name', lit(r.name));
    add(s, v + '役職', lit(r.title));
    add(s, org + 'memberOf', uri.unit(r.unit));
  },
  shinsei: (r, add) => {
    const s = uri.user(r.login);
    add(s, RDF_TYPE, v + '利用者');
    add(s, schema + 'name', lit(r.name));
    add(s, schema + 'email', lit(r.email));
    if (r.approver) add(s, v + '承認者', uri.user(r.approver));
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
