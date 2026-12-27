// 第3回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { NS, literalParts } from '../src/engine.ts';
import { uri } from '../src/mapping.ts';
import * as tools from '../src/tools.ts';
import { source, world } from './helpers.ts';

const w = world();
const REQUEST = { applicant: uri.user('inoue02'), room: uri.room('R301'), day: '火', hour: 10, project: uri.project('J05') };

test('7本のアプリの215件が、1,010本のトリプルになる', () => {
  const ids = w.stats.loaded.map((l) => l.id);
  assert.equal(ids.length, 7);
  assert.equal(source.apps.filter((a) => ids.includes(a.id)).reduce((n, a) => n + a.records.length, 0), 215);
  assert.equal(w.graph.size, 1010);
});

test('定員と開始時は、数の型が付いている', () => {
  const [capacity] = w.graph.objects(REQUEST.room, NS.v + '定員');
  assert.equal(literalParts(capacity).datatype, NS.xsd + 'integer');
  assert.equal(typeof tools.listRooms(w)[0].capacity, 'number');
});

test('会議室 3A の火曜10時は、定例と重なる', () => {
  assert.equal(tools.nameOf(w, REQUEST.room), '会議室 3A');
  const r = tools.roomRequest(w, REQUEST);
  assert.deepEqual(r.conflicts.map((c) => c.name), ['営業本部 週次定例']);
  assert.equal(r.approver!.who.name, '松本 澪');
});

test('同じ曜日の空きは、9時、14時、15時、16時', () => {
  assert.deepEqual(tools.freeHours(w, REQUEST.room, '火'), [9, 14, 15, 16]);
});

test('定例のない時間を選ぶと、重なりは出ない', () => {
  assert.deepEqual(tools.roomRequest(w, { ...REQUEST, hour: 9 }).conflicts, []);
});

test('関係者は8人で、部署不明が5人いる', () => {
  const { total, unitUnknown } = tools.roomRequest(w, REQUEST).summary;
  assert.deepEqual([total, unitUnknown], [8, 5]);
});
