'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync,sign,randomBytes}=require('node:crypto');
const {createVerifier,hash}=require('./registry-verifier.cjs');
const {createConsensus}=require('./consensus.cjs');
test('persistent quorum and replay',async()=>{
 const url=process.env.VERITAS_TEST_DATABASE_URL;
 if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).pathname!=='/identitas_test')throw Error('disposable local database required');
 const {Pool}=require('pg');const pool=new Pool({connectionString:url});
 try{
 const machineId='VERITAS-TEST',pem=generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'});
 const architectureHash='a'.repeat(64),protocolHash='b'.repeat(64);
 await pool.query('INSERT INTO identitas.machine(machine_id,public_key_pem,architecture_hash) VALUES($1,$2,$3)',[machineId,pem,architectureHash]);
 const pairs=Array.from({length:3},()=>generateKeyPairSync('ed25519'));
 const validators=pairs.map((p,i)=>({id:String(i),publicKey:p.publicKey.export({type:'spki',format:'pem'})}));
 const consensus=createConsensus(validators,'ci');
 const e={machineId,keyHash:hash(pem),architectureHash,protocolHash,keyProof:'PASS',architectureProof:'PASS',protocolProof:'PASS',requestId:randomBytes(32).toString('hex'),issuedAt:Date.now(),expiresAt:Date.now()+59000};
 e.evidenceHash=hash([machineId,e.keyHash,architectureHash,protocolHash,e.keyProof,e.architectureProof,e.protocolProof]);
 const votes=pairs.slice(0,2).map((p,i)=>({id:String(i),signature:sign(null,consensus.message(e,String(i)),p.privateKey)}));
 const verifier=createVerifier(pool,validators,'ci',async()=>e);
 assert.equal(await verifier.submit(e.requestId,[votes[0]]),'UNVERIFIED');
 const results=await Promise.all([verifier.submit(e.requestId,votes),verifier.submit(e.requestId,votes)]);
 assert.deepEqual(results.sort(),['UNVERIFIED','VERIFIED']);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM veritas.decision')).rows[0].n,1);
 await pool.query('UPDATE identitas.machine SET revoked_at=clock_timestamp() WHERE machine_id=$1',[machineId]);
 assert.equal(await verifier.submit(e.requestId,votes),'REVOKED');
 }finally{await pool.end();}
});
