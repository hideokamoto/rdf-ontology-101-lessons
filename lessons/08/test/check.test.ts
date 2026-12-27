// 第8回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { uri } from '../src/mapping.ts';
import * as tools from '../src/tools.ts';
import { source, world } from './helpers.ts';
import { buildWorld } from '../src/model.ts';

const w = world();
const ORDER = uri.order('O-1006');

test('決まりは、配られている7本と自分で書いた2本。導いた分と合わせて2,968本になる', () => {
  assert.equal(w.stats.ruleCount, 9);
  assert.equal(w.graph.size, 2968);
});

test('ほかの未出荷の受注の分も合わせると、足りない部品が6種類から18種類になる', () => {
  const { short, shortWithOthers } = tools.orderRequirements(w, ORDER)!.summary;
  assert.deepEqual([short, shortWithOthers], [6, 18]);
});

test('末端の部品から、使っている商品を逆に引ける', () => {
  assert.deepEqual(tools.whereUsed(w, uri.item('C-640')).map((x) => x.code), ['P-108']);
});

test('自分で書いた決まりは、どちらを外しても18種類にならない', () => {
  const lines = source.texts.rules.split('\n');
  const rules = lines.filter((l) => l.startsWith('v:'));
  assert.equal(rules.length, 2);
  for (const drop of rules) {
    const texts = { ...source.texts, rules: lines.filter((l) => l !== drop).join('\n') };
    assert.notEqual(tools.orderRequirements(buildWorld({ ...source, texts }), ORDER)!.summary.shortWithOthers, 18);
  }
});
