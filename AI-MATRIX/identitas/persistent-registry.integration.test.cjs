'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync,sign,randomUUID}=require('node:crypto');
const {PersistentRegistry}=require('./persistent-registry.cjs');
test('isolated PostgreSQL registry lifecycle',async()=>{
 if(process.env.IDENTITAS_TEST_CONFIRM!=='divine-scene-24166478')throw Error('explicit test environment required');
 const url=process.env.IDENTITAS_TEST_DATABASE_URL;
 if(!url)throw Error('test database URL required');
 const {Pool}=require('pg');
 const pool=new Pool({connectionString:url,max:4});
 const id='QUAL-'+randomUUID();
 const keys=generateKeyPairSync('ed25519'),wrong=generateKeyPairSync('ed25519');
 const pem=keys.publicKey.export({type:'spki',format:'pem'});
 const registry=new PersistentRegistry(pool,async(actor,action,scope)=>actor==='fixture-operator'||(actor===id&&scope.id===id&&['challenge','verify'].includes(action)));
 try{
 await assert.rejects(registry.enroll('unauthorized',id,pem,'a'.repeat(64)),/forbidden/);
 await registry.enroll('fixture-operator',id,pem,'a'.repeat(64));
 await assert.rejects(registry.challenge('unauthorized',id),/forbidden/);
 const c=await registry.challenge(id,id);
 const sig=sign(null,Buffer.from(c.message),keys.privateKey);
 assert.equal(await registry.verifyIdentity('unauthorized',id,c.nonce,sig),false);
 const results=await Promise.all([registry.verifyIdentity(id,id,c.nonce,sig),registry.verifyIdentity(id,id,c.nonce,sig)]);
 assert.equal(results.filter(Boolean).length,1);
 const d=await registry.challenge(id,id);
 assert.equal(await registry.verifyIdentity(id,id,d.nonce,sign(null,Buffer.from(d.message),wrong.privateKey)),false);
 const e=await registry.challenge(id,id);
 await assert.rejects(registry.revoke(id,id),/forbidden/);
 assert.equal(await registry.revoke('fixture-operator',id),true);
 assert.equal(await registry.verifyIdentity(id,id,e.nonce,sign(null,Buffer.from(e.message),keys.privateKey)),false);
 await assert.rejects(registry.challenge(id,id),/inactive/);
 }finally{await pool.end();}
});
