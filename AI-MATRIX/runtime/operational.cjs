'use strict';
const {PersistentRegistry}=require('../identitas/persistent-registry.cjs');
const {createVerifier}=require('../veritas/registry-verifier.cjs');
const {createJudgment}=require('../iudicium/persistent-judgment.cjs');
const {monitor}=require('../custos/monitor.cjs');
const {assess}=require('../superbia/policy.cjs');
// Operational composition: no fixture keys, no default PASS evidence.
function createRuntime({pool,authorize,validators,domain,loadEvidence,loadProposal}){
 if(!pool||typeof authorize!=='function'||typeof loadEvidence!=='function'||typeof loadProposal!=='function')throw Error('authenticated operational dependencies required');
 const registry=new PersistentRegistry(pool,authorize);
 const verifier=createVerifier(pool,validators,domain,loadEvidence);
 const judgment=createJudgment(pool,loadProposal);
 async function snapshot(actor){
 if(await authorize(actor,'monitor',{})!==true)throw Error('forbidden');
 const q=await pool.query('SELECT m.machine_id,m.revoked_at,extract(epoch from max(v.expires_at))*1000 AS expiry FROM identitas.machine m LEFT JOIN veritas.decision v ON v.machine_id=m.machine_id GROUP BY m.machine_id,m.revoked_at');
 return monitor(q.rows.map(r=>({machineId:r.machine_id,revoked:!!r.revoked_at,expiresAt:r.expiry===null?null:Number(r.expiry)})),Date.now());
 }
 async function verify(actor,id,votes){if(await authorize(actor,'submitVerification',{id})!==true)throw Error('forbidden');return verifier.submit(id,votes);}
 async function judge(actor,id){if(await authorize(actor,'submitJudgment',{id})!==true)throw Error('forbidden');return judgment(id);}
 return {registry,verify,judge,snapshot,assess};
}
module.exports={createRuntime};
