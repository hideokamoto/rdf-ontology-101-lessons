// 第1回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { NS, Graph, literalParts } from '../src/engine.ts';
import { mapApp, uri } from '../src/mapping.ts';
import type { App } from '../src/mapping.ts';

const apps: App[] = JSON.parse(fs.readFileSync(new URL('../data/apps.json', import.meta.url), 'utf8')).apps;
const graph = new Graph();
const added = mapApp(graph, apps.find((app) => app.id === 'shinsei')!);
const run = (...args: string[]) => execFileSync(process.execPath, [new URL('../cli/approver.ts', import.meta.url).pathname, ...args], { encoding: 'utf8' });

test('申請システムの60件が、179本のトリプルになる', () => {
  assert.equal(added, 179);
  assert.equal(graph.size, 179);
});

test('同じトリプルを2回入れても、増えない', () => {
  const g = new Graph();
  assert.equal(g.add('a', 'b', 'c'), true);
  assert.equal(g.add('a', 'b', 'c'), false);
  assert.equal(g.size, 1);
});

test('主語、述語、目的語のどれからでも探せる', () => {
  const me = uri.user('inoue02');
  const [approver] = graph.objects(me, NS.v + '承認者');
  assert.equal(graph.has(me, NS.v + '承認者', approver), true);
  assert.ok(graph.subjects(NS.v + '承認者', approver).includes(me));
  assert.equal(graph.match(null, NS.schema + 'name', null).length, 60);
  assert.equal(graph.match(null, null, null).length, graph.size);
  assert.deepEqual(graph.match('ない', null, null), []);
});

test('ログインID inoue02 から、名前と承認者を引ける', () => {
  const name = (u: string) => literalParts(graph.objects(u, NS.schema + 'name')[0]).value;
  const me = uri.user('inoue02');
  assert.equal(name(me), '井上 芽依');
  assert.equal(name(graph.objects(me, NS.v + '承認者')[0]), '松本 澪');
});

test('コマンドの出力に、名前と承認者が出る', () => {
  assert.equal(run('inoue02'), 'トリプル: 179本\ninoue02 の名前: 井上 芽依\ninoue02 の承認者: 松本 澪\n');
  assert.match(run('nobody'), /nobody の名前: データにない/);
});
