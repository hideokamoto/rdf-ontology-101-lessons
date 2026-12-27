// 第5回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { NS } from '../src/engine.ts';
import { uri } from '../src/mapping.ts';
import * as tools from '../src/tools.ts';
import { world } from './helpers.ts';

const w = world();
const noRules = world({ links: true, rules: false });
const REQUEST = { applicant: uri.user('inoue02'), room: uri.room('R301'), day: '火', hour: 10, project: uri.project('J05') };

test('読み込む決まりは2本で、導いた分と合わせて1,714本になる', () => {
  assert.equal(w.stats.ruleCount, 2);
  assert.equal(w.graph.size, 1714);
});

test('課から本社まで、推移性でたどれる', () => {
  const up = (x: typeof w) => x.graph.objects(uri.unit('U11'), NS.org + 'transitiveSubOrganizationOf').sort();
  assert.deepEqual(up(noRules), []);
  assert.deepEqual(up(w), [uri.unit('U00'), uri.unit('U10')]);
});

test('知らせる相手が、8人から22人になる', () => {
  assert.equal(tools.roomRequest(noRules, REQUEST).summary.total, 8);
  assert.equal(tools.roomRequest(w, REQUEST).summary.total, 22);
});

test('増えた14人は、営業本部の定例の参加者', () => {
  const before = new Set(tools.roomRequest(noRules, REQUEST).stakeholders.map((s) => s.who.uri));
  const more = tools.roomRequest(w, REQUEST).stakeholders.filter((s) => !before.has(s.who.uri));
  assert.equal(more.length, 14);
  assert.ok(more.every((s) => s.reasons.some((r) => r.text === '定例「営業本部 週次定例」の参加者')));
});

test('導いたトリプルには、どの決まりから導いたかが残る', () => {
  const e = tools.evidence(w, uri.unit('U11'), NS.org + 'transitiveSubOrganizationOf', uri.unit('U00'))!;
  assert.equal(e.how, '導いた');
  assert.equal(e.rule, '推移性');
});

test('ログイン中の人の部署は、決まりを当てた後も購買課のまま', () => {
  assert.equal(tools.person(w, uri.user('inoue02')).unit!.name, '購買課');
});
