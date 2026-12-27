// 第6回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { NS, RDF_TYPE } from '../src/engine.ts';
import { uri } from '../src/mapping.ts';
import * as tools from '../src/tools.ts';
import { world } from './helpers.ts';

const w = world();
const REQUEST = { applicant: uri.user('inoue02'), room: uri.room('R301'), day: '火', hour: 10, project: uri.project('J05') };

test('読み込む決まりは7本で、導いた分と合わせて1,872本になる', () => {
  assert.equal(w.stats.ruleCount, 7);
  assert.equal(w.graph.size, 1872);
});

test('組織を1つのクラスで引くと、18件（本社1、部署17）', () => {
  const all = w.graph.subjects(RDF_TYPE, NS.org + 'Organization');
  assert.equal(all.length, 18);
  assert.equal(all.filter((u) => w.graph.has(u, RDF_TYPE, NS.org + 'OrganizationalUnit')).length, 17);
});

test('営業1課から逆向きに引くと、所属者が6人', () => {
  assert.equal(tools.nameOf(w, uri.unit('U11')), '営業1課');
  const members = w.graph.objects(uri.unit('U11'), NS.org + 'hasMember').map((m) => tools.person(w, m).uri);
  assert.equal(new Set(members).size, 6);
});

test('知らせる相手は、22人のまま変わらない', () => {
  assert.equal(tools.roomRequest(w, REQUEST).summary.total, 22);
});

test('コマンドの出力に、18件、6人、22人が出る', () => {
  const out = execFileSync(process.execPath, [new URL('../cli/units.ts', import.meta.url).pathname], { encoding: 'utf8' });
  assert.match(out, /組織: 18件（本社1、部署17）/);
  assert.match(out, /営業1課の所属者: 6人/);
  assert.match(out, /知らせる相手: 22人/);
});
