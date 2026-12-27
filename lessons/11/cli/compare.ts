// 対応表と決まりを外して、同じ申請と手配の答えを比べる。
// 使い方: node cli/compare.ts
import fs from 'node:fs';
import { FULL, TEXT_FILES, buildWorld } from '../src/model.ts';
import { uri } from '../src/mapping.ts';
import { orderRequirements, roomRequest } from '../src/tools.ts';

const read = (path: string) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const source = {
  apps: JSON.parse(read('data/apps.json')).apps,
  texts: Object.fromEntries(TEXT_FILES.map((f) => [f.id, read(f.path)])),
};
const request = { applicant: uri.user('inoue02'), room: uri.room('R301'), day: '火', hour: 10, project: uri.project('J05') };

const cases: [string, typeof FULL][] = [
  ['全部あり', FULL],
  ['対応表を外す', { links: false, rules: true }],
  ['決まりを外す', { links: true, rules: false }],
];
for (const [label, options] of cases) {
  const world = buildWorld(source, options);
  const room = roomRequest(world, request).summary;
  const order = orderRequirements(world, uri.order('O-1006'))!.summary;
  console.log(label);
  console.log(`  申請を知らせる相手: ${room.total}人`);
  console.log(`  うち部署不明: ${room.unitUnknown}人`);
  console.log(`  この受注だけの不足: ${order.short}種類`);
  console.log(`  ほかの受注の分も合わせた不足: ${order.shortWithOthers}種類`);
}
