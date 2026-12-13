'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync,sign}=require('node:crypto');
const {Registry}=require('./registry.cjs');
function setup(){const r=new Registry(),k=generateKeyPairSync('ed25519');r.enroll('machine-1',k.publicKey.export({type:'spki',format:'pem'}));return {r,k};}
test('valid proof and replay rejection',()=>{const {r,k}=setup(),c=r.challenge('machine-1'),s=sign(null,Buffer.from(c.message),k.privateKey);assert.equal(r.verifyIdentity('machine-1',c.nonce,s),true);assert.equal(r.verifyIdentity('machine-1',c.nonce,s),false);});
test('wrong key rejected',()=>{const {r}=setup(),c=r.challenge('machine-1'),k=generateKeyPairSync('ed25519');assert.equal(r.verifyIdentity('machine-1',c.nonce,sign(null,Buffer.from(c.message),k.privateKey)),false);});
test('revocation invalidates proof',()=>{const {r,k}=setup(),c=r.challenge('machine-1');r.revoke('machine-1');assert.equal(r.verifyIdentity('machine-1',c.nonce,sign(null,Buffer.from(c.message),k.privateKey)),false);assert.throws(()=>r.challenge('machine-1'));});
test('duplicate enrollment rejected',()=>{const {r,k}=setup();assert.throws(()=>r.enroll('machine-1',k.publicKey.export({type:'spki',format:'pem'})));});
test('unknown identity rejected',()=>{const {r}=setup();assert.throws(()=>r.challenge('unknown'));});
