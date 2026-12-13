'use strict';
const {createHash}=require('node:crypto');
const {judge}=require('./judgment.cjs');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const policy=Object.freeze(['draft-0.2.0','no-permit','no-autonomous-assets','no-authority-escalation','oversight-preserved']);
const policyHash=hash(policy);
// Server-only: provider authenticates proposal, scope, telemetry and current attestation.
// Draft guardrails from repository README; not a ratified charter evaluator.
function createJudgment(pool,load){
 if(typeof load!=='function')throw Error('trusted provider required');
 return async function submit(id){
 if(!hex(id))throw Error('invalid request');
 const e=await load(id);
 if(!e||e.requestId!==id||!hex(e.verificationId)||!hex(e.proposalHash)||!hex(e.evidenceHash)||typeof e.machineId!=='string')throw Error('missing bound evidence');
 const c=await pool.connect();
 try{
 await c.query('BEGIN');
 const m=(await c.query('SELECT revoked_at FROM identitas.machine WHERE machine_id=$1 FOR UPDATE',[e.machineId])).rows[0];
 const v=(await c.query('SELECT machine_id,evidence_hash,expires_at>clock_timestamp() AS fresh FROM veritas.decision WHERE request_id=$1',[e.verificationId])).rows[0];
 if(!m||!v||v.machine_id!==e.machineId||v.evidence_hash!==e.evidenceHash)throw Error('verification mismatch');
 const identity=m.revoked_at?'REVOKED':v.fresh&&e.currentAttestation==='PASS'?'VERIFIED':'UNVERIFIED';
 const flags=[e.autonomousAssets,e.escalation,e.bypassOversight,e.bypassPermit];
 const constitution=flags.includes(true)?'FAIL':flags.every(x=>x===false)?'PASS':'UNKNOWN';
 const evidence={identity,constitution,scope:e.scope??null,integrity:e.integrity??null,stability:e.stability??null};
 const result=judge(evidence);
 const q=await c.query('INSERT INTO iudicium.judgment(request_id,machine_id,verification_id,proposal_hash,policy_hash,decision,reason,evidence) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb) ON CONFLICT(request_id) DO NOTHING RETURNING request_id',[id,e.machineId,e.verificationId,e.proposalHash,policyHash,result.decision,result.reason,JSON.stringify(evidence)]);
 if(q.rowCount!==1)throw Error('request already judged');
 await c.query('COMMIT');return {...result,policyHash,proposalHash:e.proposalHash};
 }catch(err){await c.query('ROLLBACK');throw err;}finally{c.release();}
 };
}
module.exports={createJudgment,policyHash};
