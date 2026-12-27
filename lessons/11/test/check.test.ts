// 第11回の終わりの動きを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const out = execFileSync(process.execPath, [new URL('../cli/compare.ts', import.meta.url).pathname], { encoding: 'utf8' });
/** 出力を、見出しごとの数の並びにする。並びは、相手、部署不明、この受注だけの不足、ほかの受注も合わせた不足 */
const numbers: Record<string, number[]> = {};
let label = '';
for (const line of out.trimEnd().split('\n')) {
  if (line.startsWith(' ')) numbers[label].push(Number(/: (\d+)/.exec(line)![1]));
  else numbers[(label = line)] = [];
}

test('全部あり：22人、部署不明0人、6種類、18種類', () => {
  assert.deepEqual(numbers['全部あり'], [22, 0, 6, 18]);
});

test('対応表を外すと、部署不明が5人になる', () => {
  assert.equal(numbers['対応表を外す'][1], 5);
});

test('決まりを外すと、知らせる相手が8人に、合わせた不足が6種類になる', () => {
  assert.equal(numbers['決まりを外す'][0], 8);
  assert.equal(numbers['決まりを外す'][3], 6);
});

test('この受注だけの不足は、どちらを外しても6種類のまま', () => {
  assert.deepEqual(Object.values(numbers).map((n) => n[2]), [6, 6, 6]);
});
