// アプリのレコードと決まりから、グラフを作る。
// links: 番号の対応表を入れるか / rules: 決まりを当てるか

import { Graph, infer, loadTurtle } from './engine.ts';
import { mapApp } from './mapping.ts';
import type { App } from './mapping.ts';

export const TEXT_FILES = [
  { id: 'orgRules', path: 'data/org-rules.ttl', label: '組織の決まり', note: 'W3C の Organization Ontology からの抜粋' },
  { id: 'rules', path: 'data/rules.ttl', label: '部品の決まり', note: 'この会社が書いた' },
  { id: 'shapes', path: 'data/shapes.ttl', label: '発注書の検証', note: 'SHACL' },
];
export const LINK_APP = 'idmap';
export const FULL = { links: true, rules: true };
/** apps はアプリのレコード、texts は TEXT_FILES の中身（id ごと） */
export type Source = { apps: App[]; texts: Record<string, string> };

function writeApps(graph: Graph, apps: App[], options: typeof FULL) {
  const loaded: { id: string; count: number }[] = [];
  for (const app of apps) {
    if (app.id === LINK_APP && !options.links) continue;
    loaded.push({ id: app.id, count: mapApp(graph, app) });
  }
  return loaded;
}

export function buildWorld(source: Source, options = FULL) {
  // 検証に使う「書いたまま」のグラフ。決まりも、導いたトリプルも入れない
  const asWritten = new Graph();
  writeApps(asWritten, source.apps, options);

  const graph = new Graph();
  const loaded = writeApps(graph, source.apps, options);
  const written = graph.size;
  let ruleCount = 0;
  let stats = { rounds: 0, added: 0 };
  if (options.rules) {
    ruleCount = loadTurtle(graph, source.texts.orgRules, 'orgRules') + loadTurtle(graph, source.texts.rules, 'rules');
    stats = infer(graph);
  }

  const shapes = new Graph();
  loadTurtle(shapes, source.texts.shapes, 'shapes');

  return {
    graph,
    asWritten,
    shapes,
    options,
    source,
    stats: {
      written,
      ruleCount,
      inferred: stats.added,
      rounds: stats.rounds,
      loaded,
    },
  };
}
