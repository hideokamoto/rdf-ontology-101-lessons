// 第2回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { NS, RDF_TYPE, Graph } from '../src/engine.ts';
import { mapApp } from '../src/mapping.ts';
import type { App } from '../src/mapping.ts';
import { findPeople } from '../src/tools.ts';

const apps: App[] = JSON.parse(fs.readFileSync(new URL('../data/apps.json', import.meta.url), 'utf8')).apps;
const graph = new Graph();
for (const id of ['shinsei', 'jinji']) mapApp(graph, apps.find((app) => app.id === id)!);
const run = (...args: string[]) => execFileSync(process.execPath, [new URL('../cli/people.ts', import.meta.url).pathname, ...args], { encoding: 'utf8' });

test('2本のアプリの120件が、479本のトリプルになる', () => {
  assert.equal(graph.size, 479);
});

test('社員と利用者を、クラスで分けて引ける', () => {
  assert.equal(graph.subjects(RDF_TYPE, NS.v + '社員').length, 60);
  assert.equal(graph.subjects(RDF_TYPE, NS.v + '利用者').length, 60);
});

test('「井上 芽依」は、社員番号とログインIDの2件に分かれる', () => {
  const found = findPeople({ graph }, '井上 芽依');
  assert.equal(found.length, 2);
  assert.deepEqual(found.map((p) => p.no || p.login).sort(), ['E036', 'inoue02']);
});

test('所属の部署コードが付いているのは、社員番号の側だけ', () => {
  const found = findPeople({ graph }, '井上芽依');
  assert.equal(found.find((p) => p.no)!.unit!.name, 'U24');
  assert.equal(found.find((p) => p.login)!.unit, null);
});

test('コマンドの出力に、2件が分かれて出る', () => {
  const out = run('井上芽依');
  assert.match(out, /トリプル: 479本/);
  assert.match(out, /見つかった人: 2件/);
  assert.match(out, /社員番号: E036　ログインID: なし　所属: U24/);
  assert.match(out, /社員番号: なし　ログインID: inoue02　所属: なし/);
});
