import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {abilityDetails} from '../server/champion-guide.js';

test('spell tooltips resolve one-based effects, scaling and resources',()=>{
  const spell=abilityDetails({tooltip:'<b>{{ e1 }}</b> (+{{ a1 }}) {{ other }}',effectBurn:[null,'10/20'],
    vars:[{key:'a1',link:'spelldamage',coeff:[0.6]}],resource:'{{ cost }} Mana',costBurn:'40/50'});
  assert.equal(spell.detail,'10/20 (+60% AP) (value unpublished)');
  assert.equal(spell.cost,'40/50 Mana');
});

test('private files, invalid parameters and per-client quota',async t=>{
  const child=spawn(process.execPath,['server/server.js'],{env:{...process.env,PORT:'0',AUTO_REFRESH_ENABLED:'false',
    API_REQUESTS_PER_MINUTE:'3',RIOT_API_KEY:'private-test-marker'},stdio:['ignore','pipe','inherit']});
  t.after(async()=>{const done=once(child,'exit');child.kill();await done;});
  const lines=createInterface({input:child.stdout});
  let root;
  for await (const line of lines) {
    root=line.match(/http:\/\/localhost:\d+/)?.[0];
    if(root) break;
  }
  assert.ok(root);
  for(const path of ['/.env','/..%2f.env','/server/server.js','/.git/config','/package.json','/%2e%2e/server/server.js','/.env.local','/docs/DESPLIEGUE.md']) {
    const res=await fetch(root+path);
    assert.equal(res.status,404,path);
    assert.ok(!(await res.text()).includes('private-test-marker'));
  }
  assert.equal((await fetch(root+'/api/player?region=unknown')).status,400);
  assert.equal((await fetch(root+'/api/item-build?role=INVALID')).status,400);
  const health=await fetch(root+'/api/health');
  assert.equal(health.status,200);
  assert.match(health.headers.get('content-security-policy'), /script-src 'self';/);
  assert.equal(health.headers.get('referrer-policy'),'no-referrer');
  assert.ok(!(await health.text()).includes('private-test-marker'));
  const limited = await fetch(root+'/api/health');
  assert.equal(limited.status,429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.equal(health.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.ok(!health.headers.get('content-security-policy').includes('unsafe-inline'));
  const page = await fetch(root + '/');
  assert.equal(page.status, 200);
  assert.ok(!(await page.text()).includes('private-test-marker'));
});
