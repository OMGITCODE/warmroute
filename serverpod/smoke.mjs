import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const base = process.argv[2] ?? 'http://127.0.0.1:8082';
const token = () => randomUUID().replaceAll('-', '');
const room = token();
async function send(cmd, status) {
  const res = await fetch(base + '/dispatch', {method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({room, ...cmd}),signal:AbortSignal.timeout(30000)});
  const raw = await res.text();
  if (!raw.startsWith('{')) throw Error(cmd.op+' returned '+res.status+' without a JSON object: '+raw.slice(0,100));
  const data = JSON.parse(raw);
  if (status) assert.equal(res.status,status,JSON.stringify(data).slice(0,200));
  return {status:res.status,...data};
}
const first = (await send({op:'open'},200)).state;
assert.equal(first.short,32);
assert.equal((await send({op:'read',room:token()},410)).error,'room_expired');
await send({op:'open',room:'bad'},400);
await send({op:'claim', key:token(), version:0, owner:'Fake',bundle:'B1'},400);
const total = Number(process.env.CLAIMS ?? 2);
assert.ok(Number.isInteger(total) && total >= 2 && total <= 100);
const attempts = Array.from({length:total}, (_,i) => ({op:'claim', owner:first.volunteers[i%4],
  key:token(), version:first.version, bundle:'B1'}));
const results = await Promise.all(attempts.map(c => send(c)));
const win = results.findIndex(r => r.status === 200);
assert.equal(results.filter(r=>r.status===200).length,1);
assert.equal(results.filter(r=>r.status===409 && r.error==='already_claimed').length,total-1);
const claim = attempts[win];
assert.equal((await send(claim,200)).state.version,1);
await send({...claim, bundle:'B2'},409);
await send({...claim,key:token(),op:'deliver',version:1},409);
await send({...claim,key:token(),op:'pickup',version:1},200);
const delivery = {...claim,key:token(),op:'deliver',version:2};
await send(delivery,200);
assert.equal((await send(delivery,200)).state.version,3);
const after = (await send({op:'read'},200)).state;
assert.deepEqual(after.actual,[0,0,5]);
assert.equal((await send({op:'open',room:token()},200)).state.version,0);
console.log('PASS: '+total+' requests, 1 accepted, '+(total-1)+' confirmed conflicts. Delivery counted once. Rooms isolated.');

// Exercise the commit notification path on local Postgres, not a public load test.
if (base.startsWith('http://127.0.0.1')) {
  const id = token();
  await send({room:id,op:'open'},200);
  const waiting = send({room:id,op:'watch',version:0},200);
  await new Promise(resolve=>setTimeout(resolve,180));
  const at = Date.now();
  const report = {room:id, op:'headcount',site:0,value:51,key:token(),version:0};
  await send(report,200);
  const update = (await waiting).state;
  assert.equal(update.short,43);
  assert.equal(update.version,1);
  const elapsed=Date.now()-at;
  assert.ok(elapsed<3500, 'watch did not wake promptly');
  assert.equal((await send({room:id,op:'watch',version:0},200)).state.version,1);
  await send({room:id,op:'watch',version:'1'},400);
  await send({room:id,op:'donate',site:2,value:5,version:0,key:token()},409);
  assert.equal((await send({op:'read'},200)).state.version,3);
  console.log('PASS: waiting client saw a committed headcount change in '+elapsed+' ms on CI, stale writes rejected.');
}
