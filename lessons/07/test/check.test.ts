// 第7回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { uri } from '../src/mapping.ts';
import * as tools from '../src/tools.ts';
import { source, world } from './helpers.ts';

const w = world();
const req = tools.orderRequirements(w, uri.order('O-1006'))!;

test('12本のアプリの447件がそろい、2,730本になる', () => {
  assert.equal(w.stats.loaded.length, 12);
  assert.equal(source.apps.reduce((n, a) => n + a.records.length, 0), 447);
  assert.equal(w.graph.size, 2730);
});

test('部品表の93件が、465本のトリプルになる', () => {
  assert.equal(source.apps.find((a) => a.id === 'buhinhyo')!.records.length, 93);
  assert.equal(w.stats.loaded.find((l) => l.id === 'buhinhyo')!.count, 465);
});

test('必要数は、員数を階層ごとに掛けた合計になる', () => {
  // P-106 × 1: A-12 が2個、A-12 1個に A-60 が2個、A-60 1個に C-300 が6個なので24個
  assert.equal(tools.explode(w, uri.item('P-106'), 1).get(uri.item('C-300'))!.need, 24);
});

test('受注 O-1006 に、足りない部品が6種類ある', () => {
  assert.equal(`${req.order.product.name} × ${req.order.qty}`, 'デスクライト 調光 × 60');
  assert.equal(req.summary.short, 6);
});

test('廃番の部品（調光つまみ）を使っている', () => {
  assert.deepEqual(req.summary.discontinued, ['C-640']);
  assert.equal(req.parts.find((p) => p.code === 'C-640')!.name, '調光つまみ');
});

test('ない受注を渡すと、null を返す', () => {
  assert.equal(tools.orderRequirements(w, uri.order('O-9999')), null);
});
