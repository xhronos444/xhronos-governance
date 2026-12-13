'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {createJudgment}=require('./persistent-judgment.cjs');
test('persistent judgment, policy denial, replay and revocation',async()=>{
 const url=process.env.IUDICIUM_TEST_DATABASE_URL;
 if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).pathname!=='/identitas_test')throw Error('local fixture only');
 const {Pool}=require('pg');const pool=new Pool({connectionString:url});
 const id=()=>randomBytes(32).toString('hex');
 const machineId='JUDGMENT-FIXTURE',verificationId=id(),evidenceHash=id();
 try{
 await pool.query('INSERT INTO identitas.machine(machine_id,public_key_pem) VALUES($1,$2)',[machineId,'fixture']);
 await pool.query("INSERT INTO veritas.decision(request_id,machine_id,evidence_hash,expires_at,votes) VALUES($1,$2,$3,clock_timestamp()+interval '60 seconds','[]')",[verificationId,machineId,evidenceHash]);
 let e={requestId:id(),machineId,verificationId,evidenceHash,proposalHash:id(),currentAttestation:'PASS',autonomousAssets:false,escalation:false,bypassOversight:false,bypassPermit:false,scope:'PASS',integrity:'PASS',stability:'STABLE'};
 const submit=createJudgment(pool,async()=>e);
 const r=await submit(e.requestId);assert.equal(r.decision,'ACCEPT');assert.equal(r.executionAuthorized,false);
 await assert.rejects(submit(e.requestId),/already judged/);
 e={...e,requestId:id(),autonomousAssets:true};assert.equal((await submit(e.requestId)).decision,'REJECT');
 e={...e,requestId:id(),autonomousAssets:false,evidenceHash:id()};await assert.rejects(submit(e.requestId),/mismatch/);
 e={...e,requestId:id(),evidenceHash};await pool.query('UPDATE identitas.machine SET revoked_at=clock_timestamp() WHERE machine_id=$1',[machineId]);assert.equal((await submit(e.requestId)).decision,'REJECT');
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM iudicium.judgment')).rows[0].n,3);
 }finally{await pool.end();}
});
