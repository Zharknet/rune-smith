import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, unlink, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { credentialStore } from '../server/credentials.js';

test('dedicated secrets rotate and fail closed; production separates games', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'runesmith-test-'));
  t.after(() => rm(dir, { recursive:true, force:true }));
  const root = path.join(dir, 'app'), file = path.join(dir, 'tft');
  await mkdir(root);
  await writeFile(file, 'test-tft-one');
  const env = { NODE_ENV:'production', RIOT_API_KEY:'test-league', RIOT_API_KEY_DEV:'test-dev', RIOT_API_KEY_TFT_FILE:file };
  let clock = 0;
  const store = credentialStore(root, env, () => clock);
  assert.equal(store.key(), 'test-league');
  assert.equal(store.key(true), 'test-tft-one');
  await writeFile(file, 'test-tft-two');
  clock += 2100;
  assert.equal(store.key(true), 'test-tft-two');
  await unlink(file);
  clock += 2100;
  assert.ok(!store.key(true));
  assert.equal(store.key(), 'test-league');
  env.RIOT_API_KEY_TFT_FILE = path.join(root, 'public-key');
  await writeFile(env.RIOT_API_KEY_TFT_FILE, 'test-local');
  clock += 2100;
  assert.ok(!store.key(true));
});

test('skill plan preserves the Sion opening and assigns every remaining level', async () => {
  const source = await readFile(new URL('../public/js/draft/app.js', import.meta.url), 'utf8');
  const complete = vm.runInNewContext('(' + source.slice(source.indexOf('function completeSkillOrder'), source.indexOf('function skillMarkup')).trim() + ')');
  const observed = 'QWEQQRQWQWRWWEE'.split('');
  const result = Array.from(complete('Sion', observed));
  assert.deepEqual(result, [...observed, 'R', 'E', 'E']);
  for (const champ of ['Sion','Udyr','Jayce','Aphelios']) {
    const order = Array.from(complete(champ, []));
    assert.equal(order.length, 18);
    assert.ok(order.every(key => ['Q','W','E','R'].includes(key)));
  }
});

import { publicAddress, permitted } from '../server/outbound.js';
import { ipLimiter, validateQuery } from '../server/request-policy.js';

test('outbound connections require approved HTTPS and public IPv4', () => {
  const hosts = new Set(['catalog.example']);
  assert.ok(permitted(new URL('https://catalog.example/items'), hosts));
  for (const url of ['http://catalog.example', 'https://other.example', 'https://catalog.example:444']) {
    assert.equal(permitted(new URL(url), hosts), false);
  }
  for (const ip of ['127.0.0.1','10.0.0.1','172.16.0.1','192.168.1.1','169.254.169.254','::1','fd00::1','fe80::1']) {
    assert.equal(publicAddress(ip), false);
  }
  assert.equal(publicAddress('1.1.1.1'), true);
});

test('sliding budget ages out individual requests and separates clients', () => {
  const allow = ipLimiter(2, 1000);
  assert.ok(allow('a', 0));
  assert.ok(allow('a', 990));
  assert.ok(allow('b', 995));
  assert.equal(allow('a', 999), false);
  assert.ok(allow('a', 1000));
  assert.equal(allow('a', 1001), false);
});

test('request schema rejects empty player names and malformed identifiers', () => {
  for (const route of ['player?gameName=%20', 'matches/id', 'matches?count=101', 'player?region=euw&region=euw']) {
    assert.equal(validateQuery(new URL('https://example.org/api/' + route), {euw:{}}), 400);
  }
});
