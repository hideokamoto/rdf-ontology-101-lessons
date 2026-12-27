// 第9回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { uri } from '../src/mapping.ts';
import * as tools from '../src/tools.ts';
import { world } from './helpers.ts';

const w = world();
const req = tools.orderRequirements(w, uri.order('O-1006'))!;
const draft = () => tools.draftPurchaseOrders(req, { user: 'inoue02', due: req.order.due });
const check = (pos: tools.PurchaseOrder[], options?: { afterRules: boolean }) => tools.validatePurchaseOrder(w, tools.poTurtle(pos), options);

test('仕入先ごとに、発注書が5通できて、検証を通る', () => {
  assert.equal(draft().length, 5);
  assert.equal(check(draft()).ok, true);
});

test('廃番の部品は、発注書に入らない', () => {
  assert.ok(!draft().flatMap((po) => po.lines).some((l) => l.item === 'C-640'));
});

test('数量を0にすると、理由つきで止まり、直すと通る', () => {
  const pos = draft();
  const line = pos[0].lines[0];
  const qty = line.qty;
  line.qty = 0;
  const stopped = check(pos);
  assert.equal(stopped.ok, false);
  assert.deepEqual(stopped.results.map((r) => [tools.shorten(r.path), r.message]), [['v:数量', '数量は、1以上の整数で書く']]);
  line.qty = qty;
  assert.equal(check(pos).ok, true);
});

test('壊れた発注書は、発注先、担当、希望納期、品目のそれぞれで止まる', () => {
  const r = check([{ id: 'BAD', supplier: 'S99', user: 'nobody', due: '来週', lines: [{ item: 'C-999', qty: 1 }] }]);
  assert.deepEqual([...new Set(r.results.map((x) => tools.shorten(x.path)))].sort(), ['v:品目', 'v:希望納期', 'v:担当', 'v:発注先'].sort());
});

test('明細の品目の仕入先と、発注先が違えば止まる', () => {
  const [a, b] = draft();
  const r = check([{ ...a, lines: b.lines }]);
  assert.equal(r.ok, false);
  assert.equal(r.extra.length, b.lines.length);
});

test('決まりを当てた後に検証すると、正しい発注書も「担当は1人」で止まる', () => {
  const r = check(draft(), { afterRules: true });
  assert.equal(r.results.length, 5);
  assert.ok(r.results.every((x) => tools.shorten(x.path) === 'v:担当'));
});
