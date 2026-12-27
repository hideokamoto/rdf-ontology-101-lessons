// 人事マスタと申請システムを1つのグラフに写し、名前で人を探す。
// 使い方: node cli/people.ts 井上芽依
import fs from 'node:fs';
import { Graph } from '../src/engine.ts';
import { mapApp } from '../src/mapping.ts';
import type { App } from '../src/mapping.ts';
import { findPeople } from '../src/tools.ts';

const apps: App[] = JSON.parse(fs.readFileSync(new URL('../data/apps.json', import.meta.url), 'utf8')).apps;
const graph = new Graph();
for (const app of apps) if (['shinsei', 'jinji'].includes(app.id)) mapApp(graph, app);

const text = process.argv[2] ?? '井上芽依';
const people = findPeople({ graph }, text);

console.log(`トリプル: ${graph.size}本`);
console.log(`「${text}」で見つかった人: ${people.length}件`);
for (const p of people) {
  console.log(`- ${p.name}　社員番号: ${p.no || 'なし'}　ログインID: ${p.login || 'なし'}　所属: ${p.unit?.name ?? 'なし'}`);
}
