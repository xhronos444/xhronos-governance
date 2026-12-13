'use strict';
const {createPublicKey,verify,createHash}=require('node:crypto');
// Trusted configuration and current evidence must originate server-side.
function createConsensus(validators,domain){
 if(typeof domain!=='string'||!domain||!Array.isArray(validators)||validators.length!==3)throw Error('invalid configuration');
 const keys=new Map(), fingerprints=new Set();
 for(const v of validators){
 const k=createPublicKey(v.publicKey);
 if(typeof v.id!=='string'||!v.id||keys.has(v.id)||k.asymmetricKeyType!=='ed25519')throw Error('invalid validator');
 const f=createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex');
 if(fingerprints.has(f))throw Error('duplicate key');
 fingerprints.add(f);keys.set(v.id,k);
 }
 function message(e,id){return Buffer.from(JSON.stringify(['VERITAS-v1',domain,id,e.machineId,e.evidenceHash,e.requestId,e.issuedAt,e.expiresAt,'PASS']));}
 function evaluate(e,votes,now=Date.now()){
 if(e?.registryStatus==='REVOKED')return 'REVOKED';
 if(e?.registryStatus!=='ACTIVE')return 'UNVERIFIED';
 const checks=['keyProof','architectureProof','protocolProof'];
 if(checks.some(k=>e[k]==='FAIL'))return 'REJECTED';
 if(!checks.every(k=>e[k]==='PASS'))return 'UNVERIFIED';
 if(typeof e.machineId!=='string'||!e.machineId||typeof e.evidenceHash!=='string'||!/^[a-f0-9]{64}$/.test(e.evidenceHash)||typeof e.requestId!=='string'||!/^[a-f0-9]{64}$/.test(e.requestId)||!Number.isSafeInteger(e.issuedAt)||!Number.isSafeInteger(e.expiresAt)||!Number.isSafeInteger(now)||e.issuedAt>now||e.expiresAt<=now||e.expiresAt-e.issuedAt>60000)return 'UNVERIFIED';
 if(!Array.isArray(votes)||votes.length>3)return 'UNVERIFIED';
 const seen=new Set();
 for(const v of votes){
 if(!v||!keys.has(v.id)||seen.has(v.id)||!Buffer.isBuffer(v.signature)||v.signature.length!==64)return 'UNVERIFIED';
 if(!verify(null,message(e,v.id),keys.get(v.id),v.signature))return 'UNVERIFIED';
 seen.add(v.id);
 }
 return seen.size>=2?'VERIFIED':'UNVERIFIED';
 }
 return {message,evaluate};
}
module.exports={createConsensus};
