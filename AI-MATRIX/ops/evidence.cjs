'use strict';
const {createPublicKey,verify,createHash}=require('node:crypto');
const {hash}=require('../veritas/registry-verifier.cjs');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
const signature=x=>typeof x==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(x)&&Buffer.from(x,'base64').toString('base64')===x?Buffer.from(x,'base64'):null;
const fields=['requestId','machineId','nonce','keyHash','architectureHash','protocolHash','architectureProof','protocolProof','issuedAt','expiresAt'];
const bytes=(domain,e)=>Buffer.from(JSON.stringify(['MATRIX-EVIDENCE-v1',domain,...fields.map(k=>e[k])]));
const freshness=(e,now)=>Number.isSafeInteger(e.issuedAt)&&Number.isSafeInteger(e.expiresAt)&&e.issuedAt<=now&&e.expiresAt>now&&e.expiresAt-e.issuedAt<=60000;
function fingerprint(key){return createHash('sha256').update(key.export({format:'der',type:'spki'})).digest('hex');}
function trustedOptions(env){
 const values=[env.MATRIX_EVIDENCE_PUBLIC_KEY,env.MATRIX_VALIDATORS_JSON,env.MATRIX_PROTOCOL_HASH];
 if(!values.some(Boolean))return null;
 if(!values.every(Boolean)||!hex(values[2]))throw Error('invalid trust configuration');
 const evidenceKey=createPublicKey(values[0]), validators=JSON.parse(values[1]);
 if(evidenceKey.asymmetricKeyType!=='ed25519'||!Array.isArray(validators)||validators.some(v=>!id(v.id)||fingerprint(createPublicKey(v.publicKey))===fingerprint(evidenceKey)))throw Error('invalid trust configuration');
 return {evidenceKey,validators,protocolHash:values[2]};
}
async function authenticateEvidence(pool,domain,trust,e,sig,now=Date.now()){
 if(!e||!trust||!sig||!id(e.machineId)||!['requestId','nonce','keyHash','architectureHash','protocolHash'].every(k=>hex(e[k]))||!['PASS','FAIL'].includes(e.architectureProof)||!['PASS','FAIL'].includes(e.protocolProof)||e.protocolHash!==trust.protocolHash||!freshness(e,now)||!verify(null,bytes(domain,e),trust.evidenceKey,sig))return null;
 const q=await pool.query(`SELECT 1 FROM identitas.possession WHERE nonce=$1 AND machine_id=$2 AND verified_at>=clock_timestamp()-interval '60 seconds'`,[e.nonce,e.machineId]);
 if(q.rowCount!==1)return null;
 const bound={...Object.fromEntries(fields.map(k=>[k,e[k]])),keyProof:'PASS'};
 bound.evidenceHash=hash([e.machineId,e.keyHash,e.architectureHash,e.protocolHash,bound.keyProof,e.architectureProof,e.protocolProof]);return Object.freeze(bound);
}
module.exports={trustedOptions,authenticateEvidence,bytes,signature,hex,id};
