'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {runDemo}=require('./demo.cjs');const {verify}=require('../memoria/audit.cjs');const {createServer}=require('./server.cjs');
for(const [scenario,decision] of [['normal','ACCEPT'],['revoked','REJECT'],['critical','SAFE_MODE'],['violation','REJECT'],['expired','REVISE']])test(scenario,()=>{const r=runDemo(scenario);assert.equal(r.judgment.decision,decision);assert.equal(r.judgment.executionAuthorized,false);assert.equal(r.auditValid,true);assert.equal(r.mode,'SIMULATION');});
test('tampering detected',()=>{const r=runDemo();r.log[0].event.keyProof='FAIL';assert.equal(verify(r.log),false);});
test('HTTP dashboard and API',async()=>{const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));try{const u='http://127.0.0.1:'+s.address().port;assert.match(await (await fetch(u)).text(),/SIMULATION ONLY/);assert.equal((await (await fetch(u+'/api/demo')).json()).judgment.decision,'ACCEPT');assert.equal((await fetch(u+'/api/demo?scenario=invalid')).status,400);assert.equal((await fetch(u+'/api/demo',{method:'POST'})).status,405);}finally{await new Promise(r=>s.close(r));}});
