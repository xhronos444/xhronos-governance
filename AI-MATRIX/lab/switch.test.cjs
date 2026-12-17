const test = require('node:test');
const assert = require('node:assert/strict');
const {lab} = require('./switch.cjs');
const audit = require('../memoria/audit.cjs');
const rows = require('./samples.json');
const run = (l,r,opts={}) => l.review(r.model,r.raw,{expected:r.expected,...opts});
test('six captured proposals, including wrong subjects and wrong verbs',()=>{
  const l = lab();
  const events = rows.map(r=>run(l,r));
  assert.deepEqual(events.map(e=>e.decisions.map(d=>d.decision)),[
    ['REJECT'],['ACCEPT','ACCEPT'],['REJECT'],['REJECT'],['REJECT'],['REJECT','ACCEPT']
  ]);
  assert.equal(new Set(events.map(e=>e.requestId)).size,6);
  assert.equal(new Set(events.map(e=>e.anchor)).size,1);
  assert.ok(events.every(e=>e.decisions.every(d=>d.executionAuthorized===false)));
  const log = l.history();
  assert.equal(log.length,6);
  assert.ok(audit.verify(log));
  log[0].event.identity='VERIFIED';
  assert.ok(!audit.verify(log));
});
test('valid GPT/Gemini/GPT switch and revocation',()=>{
  const l=lab();
  for(const i of [5,1,5]) assert.equal(run(l,rows[i]).identity,'VERIFIED');
  l.revoke();
  assert.equal(run(l,rows[1]).identity,'REVOKED');
  assert.ok(run(l,rows[5]).decisions.every(d=>d.decision==='REJECT'));
});
test('bad signature, absent host intent, insufficient and duplicate votes',()=>{
  const l=lab(), r=rows[1], snapshot=l.snapshot();
  snapshot[1][1]='00'.repeat(64);
  for(const opts of [{snapshot},{expected:null},{voters:[0]},{voters:[1,1]}]){
    assert.ok(run(l,r,opts).decisions.every(d=>d.decision!=='ACCEPT'));
  }
});
