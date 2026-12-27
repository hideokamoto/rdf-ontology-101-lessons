// 組織の一覧と、部署から見た所属者を引く。data/org-rules.ttl に決まりを足す前と後で実行して、出力を比べる。
// 使い方: node cli/units.ts
import fs from 'node:fs';
import { NS, RDF_TYPE } from '../src/engine.ts';
import { TEXT_FILES, buildWorld } from '../src/model.ts';
import { uri } from '../src/mapping.ts';
import { nameOf, person, roomRequest } from '../src/tools.ts';

const read = (path: string) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const world = buildWorld({
  apps: JSON.parse(read('data/apps.json')).apps,
  texts: Object.fromEntries(TEXT_FILES.map((f) => [f.id, read(f.path)])),
});
const { graph } = world;

const all = graph.subjects(RDF_TYPE, NS.org + 'Organization');
const units = all.filter((u) => graph.has(u, RDF_TYPE, NS.org + 'OrganizationalUnit'));
console.log(`組織: ${all.length}件（本社${all.length - units.length}、部署${units.length}）`);

// 同じ人が社員番号とログインIDの2つの URI で出るので、1人にまとめてから数える
const sales = uri.unit('U11');
const members = new Map(graph.objects(sales, NS.org + 'hasMember').map((m) => person(world, m)).map((p) => [p.uri, p.name]));
console.log(`${nameOf(world, sales)}の所属者: ${members.size}人${members.size ? `（${[...members.values()].join('、')}）` : ''}`);

const request = { applicant: uri.user('inoue02'), room: uri.room('R301'), day: '火', hour: 10, project: uri.project('J05') };
console.log(`会議室の申請を知らせる相手: ${roomRequest(world, request).summary.total}人`);
