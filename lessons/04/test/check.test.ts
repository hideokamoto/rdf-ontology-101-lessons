// 第4回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { NS, RDF_TYPE } from '../src/engine.ts';
import { uri } from '../src/mapping.ts';
import * as tools from '../src/tools.ts';
import { world } from './helpers.ts';

const w = world();
const REQUEST = { applicant: uri.user('inoue02'), room: uri.room('R301'), day: '火', hour: 10, project: uri.project('J05') };

test('対応表の58件を足して、1,068本になる', () => {
  assert.equal(w.graph.size, 1068);
  assert.equal(world({ links: false }).graph.size, 1010);
});

test('ログイン中の人の部署が、購買課と分かる', () => {
  const me = tools.person(w, uri.user('inoue02'));
  assert.equal(me.unit!.name, '購買課');
  assert.equal(me.no, 'E036');
});

test('「井上 芽依」は1件にまとまる', () => {
  assert.equal(tools.findPeople(w, '井上 芽依').length, 1);
});

test('関係者8人のうち、部署不明が5人から0人になる', () => {
  const before = tools.roomRequest(world({ links: false }), REQUEST).summary;
  const after = tools.roomRequest(w, REQUEST).summary;
  assert.deepEqual([before.total, before.unitUnknown], [8, 5]);
  assert.deepEqual([after.total, after.unitUnknown], [8, 0]);
});

test('対応表に登録されていない2人は、部署が分からないまま', () => {
  const unlinked = w.graph.subjects(RDF_TYPE, NS.v + '利用者').filter((u) => !tools.person(w, u).unit);
  assert.equal(unlinked.length, 2);
});
