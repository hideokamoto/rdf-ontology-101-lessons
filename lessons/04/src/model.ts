// アプリのレコードから、グラフを作る。
// links: 番号の対応表を入れるか

import { Graph } from './engine.ts';
import { MAPPINGS, mapApp } from './mapping.ts';
import type { App } from './mapping.ts';

// レコードのほかに読み込むファイル。いまは1つもない
export const TEXT_FILES: { id: string; path: string }[] = [];
export const LINK_APP = 'idmap';
export const FULL = { links: true };
/** apps はアプリのレコード、texts は TEXT_FILES の中身（id ごと） */
export type Source = { apps: App[]; texts: Record<string, string> };

function writeApps(graph: Graph, apps: App[], options: typeof FULL) {
  const loaded: { id: string; count: number }[] = [];
  for (const app of apps) {
    if (!MAPPINGS[app.id]) continue; // 写し方をまだ書いていないアプリは飛ばす
    if (app.id === LINK_APP && !options.links) continue;
    loaded.push({ id: app.id, count: mapApp(graph, app) });
  }
  return loaded;
}

export function buildWorld(source: Source, options = FULL) {
  const graph = new Graph();
  const loaded = writeApps(graph, source.apps, options);
  const written = graph.size;

  return {
    graph,
    options,
    source,
    stats: {
      written,
      loaded,
    },
  };
}
