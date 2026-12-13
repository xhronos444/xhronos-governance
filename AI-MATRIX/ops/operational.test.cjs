'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes,generateKeyPairSync,sign}=require('node:crypto');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {handler,validateAudit}=require('./api.cjs');
const {migrate}=require('./migrate.cjs');
const {bytes}=require('./evidence.cjs');
const {hash}=require('../veritas/registry-verifier.cjs');
const {createConsensus}=require('../veritas/consensus.cjs');
const tkn=randomBytes(32).toString('base64url');
const pk=k=>k.publicKey.export({format:'pem',type:'spki'});
const b64=(privateKey,b)=>sign(null,b,privateKey).toString('base64');
const digest=x=>x.repeat(64);
async function database(){
 if(process.env.MATRIX_TEST_DATABASE_URL){
  const u=new URL(process.env.MATRIX_TEST_DATABASE_URL);
  if(!['localhost','127.0.0.1'].includes(u.hostname)||u.pathname!=='/matrix_test')throw Error('Use isolated local matrix_test');
  const {Pool}=require('pg');return new Pool({connectionString:u.toString()});
 }
 const {PGlite}=require(process.env.MATRIX_PGLITE_MODULE??'@electric-sql/pglite');const db=new PGlite();
 const query=(q,p)=>q.includes('CREATE SCHEMA IF NOT EXISTS identitas;')?db.exec(q).then(()=>({rowCount:0,rows:[]})):db.query(q,p).then(r=>({...r,rowCount:r.rows.length||r.affectedRows||0}));
 return {query,connect:async()=>({query,release(){}}),end:()=>db.close()};
}
test('real PostgreSQL flow: auth, registry, possession, signed evidence, replay, revocation, audit',async()=>{
 const pool=await database();const k=generateKeyPairSync('ed25519'), source=generateKeyPairSync('ed25519');
 const signers=Array.from({length:3},()=>generateKeyPairSync('ed25519'));
 const validators=signers.map((x,i)=>({id:'V'+i,publicKey:pk(x)}));
 const env={MATRIX_OPERATOR_TOKEN:tkn,MATRIX_DOMAIN:'integration.local',MATRIX_EVIDENCE_PUBLIC_KEY:pk(source),MATRIX_PROTOCOL_HASH:digest('b'),MATRIX_VALIDATORS_JSON:JSON.stringify(validators)};
 const srv=createServer(handler({pool,env})).listen(0,'127.0.0.1');await once(srv,'listening');
 const url='http://127.0.0.1:'+srv.address().port;
 const call=async(body,token=tkn)=>{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return [r.status,await r.json()]};
 try{
  assert.equal((await call({action:'snapshot'},null))[0],401);
  assert.equal((await call({action:'snapshot'},'x'.repeat(43)))[0],401);
  assert.equal((await call({action:'snapshot'}))[0],503);
  await migrate(pool);await migrate(pool);
  let [code,state]=await call({action:'snapshot'});assert.equal(code,200);assert.equal(state.database,'connected');assert.deepEqual(state.machines,[]);assert.equal(state.audit.status,'EMPTY');
  const machineId='integration-node';
  assert.equal((await call({action:'enroll',machineId,publicKey:pk(k),architectureHash:digest('a')}))[0],201);
  assert.equal((await call({action:'enroll',machineId,publicKey:pk(k),architectureHash:digest('a')}))[0],409);
  const c=(await call({action:'challenge',machineId}))[1];
  assert.equal(JSON.parse(c.message)[1],env.MATRIX_DOMAIN);
  const req={action:'prove',machineId,nonce:c.nonce,signature:b64(k.privateKey,Buffer.from(c.message))};
  assert.deepEqual(await call(req),[200,{status:'POSSESSION_CONFIRMED'}]);assert.equal((await call(req))[0],422);
  const e={requestId:digest('1'),machineId,nonce:c.nonce,keyHash:hash(pk(k)),architectureHash:digest('a'),protocolHash:env.MATRIX_PROTOCOL_HASH,architectureProof:'PASS',protocolProof:'PASS',issuedAt:Date.now(),expiresAt:Date.now()+45000};
  const v={...e,evidenceHash:hash([e.machineId,e.keyHash,e.architectureHash,e.protocolHash,'PASS','PASS','PASS'])};
  const cs=createConsensus(validators,env.MATRIX_DOMAIN);
  const votes=signers.slice(0,2).map((x,i)=>({id:'V'+i,signature:b64(x.privateKey,cs.message(v,'V'+i))}));
  const attempt={action:'verifyAttestation',evidence:e,signature:b64(source.privateKey,bytes(env.MATRIX_DOMAIN,e)),votes};
  assert.equal((await call({...attempt,evidence:{...e,protocolHash:digest('c')}}))[0],422);
  assert.deepEqual(await call({...attempt,votes:votes.slice(0,1)}),[200,{status:'UNVERIFIED'}]);
  assert.deepEqual(await call(attempt),[200,{status:'VERIFIED'}]);
  assert.deepEqual(await call(attempt),[200,{status:'UNVERIFIED'}]);
  state=(await call({action:'snapshot'}))[1];assert.equal(state.machines[0].status,'CURRENT');assert.equal(state.audit.status,'VERIFIED_LOCAL');
  assert.equal((await call({action:'execute'}))[0],409);
  assert.equal((await call({action:'revoke',machineId}))[1].revoked,true);
  state=(await call({action:'snapshot'}))[1];assert.equal(state.machines[0].status,'REVOKED');assert.equal(state.audit.events.length,4);
  const q=await pool.query('SELECT * FROM memoria.event ORDER BY seq');
  assert.equal(validateAudit([{...q.rows[0],bytes:'[]'}]),'FAIL');
  assert.equal((await call({action:'attacker',machineId}))[0],400);
 }finally{await new Promise(r=>srv.close(r));await pool.end();}
});
