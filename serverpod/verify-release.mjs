// A single fictional shift. This never looks up another visitor's room.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const id = () => randomUUID().replaceAll('-', '');
const room = id();
const local = process.argv.includes('--local');
const base = local ? 'http://127.0.0.1:8082' : 'https://warmroute.serverpod.space';
async function call(payload) {
  const start = performance.now();
  const res = await fetch(base + '/dispatch', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({room, key:id(), ...payload})
  });
  const {state,error} = await res.json();
  return {status:res.status,state,error,ms:Math.round(performance.now()-start)};
}
const home = await fetch(base, {signal:AbortSignal.timeout(35000)});
assert.equal(home.status,200);
assert.match(await home.text(),/WarmRoute/);
const start = await call({op:'open'});
assert.equal(start.status,200);
assert.equal(start.state.short,32);
const pending = call({op:'watch',version:0});
await new Promise(resolve=>setTimeout(resolve,500));
const sent = performance.now();
const claims = ['Riya','Aman'].map(owner=>({op:'claim',bundle:'B1',owner,version:0}));
const [first,second,changed] = await Promise.all([...claims.map(call),pending]);
assert.deepEqual([first.status,second.status].sort(),[200,409]);
assert.equal((first.status===409 ? first:second).error,'already_claimed');
assert.equal(changed.status,200);
assert.equal(changed.state.version,1);
const owner = changed.state.bundles[0].owner;
assert.equal(owner,claims[first.status===200?0:1].owner);
console.log(local?'Entry point check:':'Hosted run from GitHub Actions (one sample, milliseconds): open',start.ms,
  'claims',first.ms,second.ms,'both replies and subscribed reader',Math.round(performance.now()-sent));
const pickup = await call({op:'pickup',bundle:'B1',owner,version:1});
assert.equal(pickup.status,200);
const receipt={op:'deliver',bundle:'B1',owner,version:2,value:3,key:id()};
assert.equal((await call(receipt)).status,200);
assert.equal((await call(receipt)).state.version,3);
const after = await call({op:'read'});
assert.deepEqual(after.state.actual,[0,0,3]);
assert.equal(after.state.short,34);
assert.equal(after.state.bundles[0].gapBefore,32);
assert.equal(after.state.bundles[0].gapAfter,34);
assert.equal(after.state.version,3);
console.log(local?'PASS: release check.':'Hosted checks passed.', 'One reservation, one conflict, three received, gap 34, safe replay.');
