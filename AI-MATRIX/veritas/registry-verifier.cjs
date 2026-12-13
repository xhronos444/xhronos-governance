'use strict';
const {createHash}=require('node:crypto');
const {createConsensus}=require('./consensus.cjs');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Server-only adapter. loadEvidence must independently authenticate proofs.
// No execution permit is issued. A historical decision is not current authorization.
function createVerifier(pool,validators,domain,loadEvidence){
 if(typeof loadEvidence!=='function')throw Error('trusted evidence provider required');
 const consensus=createConsensus(validators,domain);
 async function submit(requestId,votes){
 if(typeof requestId!=='string'||!/^[a-f0-9]{64}$/.test(requestId))return 'UNVERIFIED';
 const e=await loadEvidence(requestId);
 if(!e||e.requestId!==requestId)return 'UNVERIFIED';
 const c=await pool.connect();
 try{
 await c.query('BEGIN');
 const r=(await c.query('SELECT public_key_pem,architecture_hash,revoked_at FROM identitas.machine WHERE machine_id=$1 FOR UPDATE',[e.machineId])).rows[0];
 let status='UNVERIFIED';
 if(r?.revoked_at)status='REVOKED';
 else if(r&&r.architecture_hash&&r.architecture_hash===e.architectureHash&&hash(r.public_key_pem)===e.keyHash){
 const evidenceHash=hash([e.machineId,e.keyHash,e.architectureHash,e.protocolHash,e.keyProof,e.architectureProof,e.protocolProof]);
 if(e.evidenceHash===evidenceHash&&typeof e.protocolHash==='string'&&/^[a-f0-9]{64}$/.test(e.protocolHash)){
 const now=Number((await c.query('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
 status=consensus.evaluate({...e,registryStatus:'ACTIVE'},votes,now);
 if(status==='VERIFIED'){
 const q=await c.query('INSERT INTO veritas.decision(request_id,machine_id,evidence_hash,expires_at,votes) VALUES($1,$2,$3,to_timestamp($4::double precision/1000),$5::jsonb) ON CONFLICT(request_id) DO NOTHING RETURNING request_id',[requestId,e.machineId,evidenceHash,e.expiresAt,JSON.stringify(votes.map(v=>({id:v.id,signature:v.signature.toString('base64')})))]);
 if(q.rowCount!==1)status='UNVERIFIED';
 }
 }
 }
 await c.query('COMMIT');return status;
 }catch(err){await c.query('ROLLBACK');throw err;}finally{c.release();}
 }
 return {submit};
}
module.exports={createVerifier,hash};
