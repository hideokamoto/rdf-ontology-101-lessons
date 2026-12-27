// 第10回の終わりの動きを確かめる。LLM は呼ばず、LLM に渡るツールの返り値だけを見る。
import test from 'node:test';
import assert from 'node:assert/strict';
import { agentTools, ask, toolDefinitions } from '../src/agent.ts';
import type { Sample } from '../src/agent.ts';
import { uri } from '../src/mapping.ts';
import * as tools from '../src/tools.ts';
import { world } from './helpers.ts';

const w = world();
const defs = toolDefinitions(w);
const run = (name: string, input = {}): any => defs.find((t) => t.name === name)!.run(input);

test('ツールは7つで、どれも説明と入力の形を持つ', () => {
  assert.equal(defs.length, 7);
  assert.ok(defs.every((t) => t.description && t.inputSchema.type === 'object'));
});

test('O-1006 に足りない部品は、画面と同じ6種類', () => {
  const short = (parts: { code: string; short: number }[]) => parts.filter((p) => p.short > 0).map((p) => [p.code, p.short]);
  const got = short(run('order_requirements', { order_id: 'O-1006' }).parts);
  assert.equal(got.length, 6);
  assert.deepEqual(got, short(tools.orderRequirements(w, uri.order('O-1006'))!.parts));
});

test('会議室の申請の関係者は、画面と同じ22人', () => {
  const r = run('room_request_stakeholders', { applicant_login: 'inoue02', room_id: 'R301', day: '火', hour: 10, project_id: 'J05' });
  assert.equal(r.summary.total, 22);
});

test('データにないものには、空か null を返す', () => {
  assert.deepEqual(run('find_people', { text: 'いない人' }), []);
  assert.equal(run('order_requirements', { order_id: 'O-9999' }), null);
  assert.deepEqual(run('where_used', { item_code: 'C-999' }), []);
});

test('発注書は、画面と同じ検証を通す', () => {
  const po = tools.draftPurchaseOrders(tools.orderRequirements(w, uri.order('O-1006'))!, { user: 'inoue02', due: '2027-02-01' })[0];
  const input = { supplier_id: po.supplier, user_login: po.user, due: po.due, lines: po.lines.map((l) => ({ item_code: l.item, qty: l.qty })) };
  assert.deepEqual(run('validate_purchase_order', input), { ok: true, problems: [] });
  const stopped = run('validate_purchase_order', { ...input, supplier_id: 'S99' });
  assert.equal(stopped.ok, false);
  assert.ok(stopped.problems.every((p: { message: string }) => p.message));
});

test('LLM に渡す形のツールを呼ぶと、結果と記録が残る', async () => {
  const log: string[] = [];
  let sent = '';
  const sample: Sample = async (prompt, options) => {
    sent = prompt;
    const orders = options.tools.find((t) => t.name === 'list_orders')!.execute({}) as object[];
    return { text: `${orders.length}件` };
  };
  const answer = await ask(sample, '受注は何件？', { toolList: agentTools(w, (entry) => log.push(entry.tool)) });
  assert.match(sent, /質問: 受注は何件？$/);
  assert.equal(answer.text, '14件');
  assert.deepEqual(log, ['list_orders']);
});
