'use strict';
const {randomBytes,randomUUID,createPublicKey,verify}=require('node:crypto');
class Registry {
 #records=new Map(); #challenges=new Map(); #instance=randomUUID();
 // Trusted operator boundary: never expose directly to untrusted clients.
 enroll(id,pem){
  if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||this.#records.has(id)) throw Error('invalid or duplicate ID');
  const key=createPublicKey(pem);
  if(key.asymmetricKeyType!=='ed25519') throw Error('Ed25519 required');
  this.#records.set(id,{key,revoked:false});
 }
 challenge(id){
  const r=this.#records.get(id);
  if(!r||r.revoked) throw Error('inactive identity');
  const nonce=randomBytes(32).toString('hex'), expires=Date.now()+60000;
  const message=JSON.stringify(['XMR-001',this.#instance,id,nonce,expires]);
  this.#challenges.set(nonce,{id,expires,message});
  return {nonce,message,expires};
 }
 verifyIdentity(id,nonce,signature){
  const c=this.#challenges.get(nonce),r=this.#records.get(id);
  if(!c||c.id!==id||!r||r.revoked) return false;
  this.#challenges.delete(nonce);
  if(Date.now()>=c.expires||!Buffer.isBuffer(signature)||signature.length!==64) return false;
  return verify(null,Buffer.from(c.message),r.key,signature);
 }
 revoke(id){const r=this.#records.get(id);if(!r) throw Error('unknown identity');r.revoked=true;for(const [n,c] of this.#challenges)if(c.id===id)this.#challenges.delete(n);}
}
module.exports={Registry};
