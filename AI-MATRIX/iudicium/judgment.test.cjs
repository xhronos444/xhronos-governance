'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {judge}=require('./judgment.cjs');
const good={identity:'VERIFIED',constitution:'PASS',scope:'PASS',integrity:'PASS',stability:'STABLE'};
for(const [name,input,expected] of [
 ['valid',good,'ACCEPT'],['missing',null,'REVISE'],['unverified',{...good,identity:'UNVERIFIED'},'REVISE'],['revoked',{...good,identity:'REVOKED'},'REJECT'],['rejected identity',{...good,identity:'REJECTED'},'REJECT'],['constitutional violation',{...good,constitution:'FAIL'},'REJECT'],['scope violation',{...good,scope:'FAIL'},'REJECT'],['integrity failure',{...good,integrity:'FAIL'},'SAFE_MODE'],['critical stability',{...good,stability:'CRITICAL'},'SAFE_MODE'],['unknown stability',{...good,stability:'UNKNOWN'},'REVISE'],['missing scope',{...good,scope:undefined},'REVISE'],['risk precedence',{...good,identity:'REVOKED',integrity:'FAIL'},'SAFE_MODE']
])test(name,()=>{const r=judge(input);assert.equal(r.decision,expected);assert.equal(r.executionAuthorized,false);assert.equal(r.policyVersion,'0.1.0');assert.ok(r.reason);});
test('deterministic output',()=>assert.deepEqual(judge(good),judge({...good})));
