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
