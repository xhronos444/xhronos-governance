'use strict';
const {createPublicKey,randomBytes,verify}=require('node:crypto');
class PersistentRegistry {
 constructor(pool,authorize,domain='local-matrix-test'){if(typeof authorize!=='function')throw Error('authorization required');this.pool=pool;this.authorize=authorize;this.domain=domain;}
 async tx(fn){const c=await this.pool.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
 async enroll(actor,id,pem,hash){
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))throw Error('invalid manifest');
 const key=createPublicKey(pem);if(key.asymmetricKeyType!=='ed25519')throw Error('invalid key');
 const canonical=key.export({type:'spki',format:'pem'});
 if(await this.authorize(actor,'enroll',{id,publicKey:canonical,hash})!==true)throw Error('forbidden');
 await this.pool.query('INSERT INTO identitas.machine(machine_id,public_key_pem,architecture_hash) VALUES ($1,$2,$3)',[id,canonical,hash]);
 }
 async challenge(actor,id){
 if(await this.authorize(actor,'challenge',{id})!==true)throw Error('forbidden');
 return this.tx(async c=>{
 const r=(await c.query('SELECT revoked_at FROM identitas.machine WHERE machine_id=$1 FOR UPDATE',[id])).rows[0];if(!r||r.revoked_at)throw Error('inactive identity');
 await c.query('DELETE FROM identitas.challenge WHERE machine_id=$1 AND expires_at<=clock_timestamp()',[id]);
 const count=await c.query('SELECT count(*)::int AS n FROM identitas.challenge WHERE machine_id=$1',[id]);if(count.rows[0].n>=10)throw Error('challenge limit');
 const nonce=randomBytes(32).toString('hex');
 const expires=(await c.query("SELECT clock_timestamp()+interval '60 seconds' AS expiry")).rows[0].expiry;
 const message=JSON.stringify(['XMR-001-persistent-v2',this.domain,id,nonce,expires.toISOString()]);
 await c.query('INSERT INTO identitas.challenge(nonce,machine_id,message,expires_at) VALUES($1,$2,$3,$4)',[nonce,id,message,expires]);return {nonce,message,expires};
 });
 }
 async verifyIdentity(actor,id,nonce,signature){
 if(await this.authorize(actor,'verify',{id})!==true)return false;
 if(!Buffer.isBuffer(signature)||signature.length!==64)return false;
 return this.tx(async c=>{
 const r=(await c.query('SELECT public_key_pem,revoked_at FROM identitas.machine WHERE machine_id=$1 FOR UPDATE',[id])).rows[0];if(!r||r.revoked_at)return false;
 const q=await c.query('UPDATE identitas.challenge SET consumed_at=clock_timestamp() WHERE nonce=$1 AND machine_id=$2 AND consumed_at IS NULL AND expires_at>clock_timestamp() RETURNING message',[nonce,id]);
 if(q.rowCount!==1||!verify(null,Buffer.from(q.rows[0].message),createPublicKey(r.public_key_pem),signature))return false;
 await c.query('INSERT INTO identitas.possession(nonce,machine_id) VALUES($1,$2)',[nonce,id]);
 return true;
 });
 }
 async revoke(actor,id){
 if(await this.authorize(actor,'revoke',{id})!==true)throw Error('forbidden');
 return this.tx(async c=>{const r=await c.query('UPDATE identitas.machine SET revoked_at=clock_timestamp() WHERE machine_id=$1 AND revoked_at IS NULL',[id]);return r.rowCount===1;});
 }
}
module.exports={PersistentRegistry};
