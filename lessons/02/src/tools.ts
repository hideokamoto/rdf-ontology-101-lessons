// グラフをたどる関数。画面も、テストも、Claude に渡すツールも、ここの関数を呼ぶ。
// どの関数も world.graph にあるトリプルだけで答える。トリプルがなければ、空や null を返す。

import { NS, RDF_TYPE, isLiteral, literalParts } from './engine.ts';
import type { Graph } from './engine.ts';

const { v, org, schema } = NS;

/** グラフをたどる関数に渡すもの */
export type World = { graph: Graph };

const textOf = (g: Graph, s: string, p: string) => {
  const o = g.objects(s, p).find(isLiteral);
  return o ? literalParts(o).value : '';
};
const isWritten = (g: Graph, s: string, p: string, o: string) => g.has(s, p, o);
const codeOf = (u: string) => u.slice(u.lastIndexOf('/') + 1);
export const nameOf = (world: World, u: string) => textOf(world.graph, u, schema + 'name') || codeOf(u);

// ---- 人 ----

/** URI から、1人分の情報を読む。社員番号の URI とログインIDの URI は、別の人として扱う */
export function person(world: World, u: string) {
  const g = world.graph;
  const ids = [u];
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
