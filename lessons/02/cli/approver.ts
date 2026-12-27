// ログインIDから、名前と承認者を引く。
// 使い方: node cli/approver.ts inoue02
import fs from 'node:fs';
import { NS, Graph, literalParts } from '../src/engine.ts';
import { mapApp, uri } from '../src/mapping.ts';
import type { App } from '../src/mapping.ts';

const apps: App[] = JSON.parse(fs.readFileSync(new URL('../data/apps.json', import.meta.url), 'utf8')).apps;
const graph = new Graph();
for (const app of apps) if (app.id === 'shinsei') mapApp(graph, app);

const login = process.argv[2] ?? 'inoue02';
const nameOf = (u: string) => {
  const [name] = graph.objects(u, NS.schema + 'name');
  return name ? literalParts(name).value : 'データにない';
};
const [approver] = graph.objects(uri.user(login), NS.v + '承認者');

console.log(`トリプル: ${graph.size}本`);
console.log(`${login} の名前: ${nameOf(uri.user(login))}`);
console.log(`${login} の承認者: ${approver ? nameOf(approver) : 'データにない'}`);
