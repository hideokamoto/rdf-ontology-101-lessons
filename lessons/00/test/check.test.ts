// 「はじめに」の準備ができているかを確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import N3 from 'n3';

test('Node.js は 22.18 以上', () => {
  const [major, minor] = process.versions.node.split('.').map(Number);
  assert.ok(major > 22 || (major === 22 && minor >= 18), `いまは ${process.versions.node}`);
});

test('業務アプリ12本のレコードが447件ある', () => {
  const apps: { records: object[] }[] = JSON.parse(fs.readFileSync(new URL('../data/apps.json', import.meta.url), 'utf8')).apps;
  assert.equal(apps.length, 12);
  assert.equal(apps.reduce((n, app) => n + app.records.length, 0), 447);
});

test('N3.js を読み込める', () => {
  assert.equal(typeof N3.Parser, 'function');
});
