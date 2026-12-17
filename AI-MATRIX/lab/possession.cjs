'use strict';
// Run on the identity holder. No operator credentials, network or key export.
const {createHash,createPublicKey,sign}=require('node:crypto');
function holder(machineId,key) {
  if(typeof machineId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(machineId)||
     key?.type!=='private'||key.asymmetricKeyType!=='ed25519') throw Error('invalid identity');
  const publicKey=createPublicKey(key).export({format:'pem',type:'spki'});
  return {
    enrollment(manifest) {
      if(!Buffer.isBuffer(manifest)||!manifest.length) throw Error('missing manifest');
      const architectureHash=createHash('sha256').update(manifest).digest('hex');
      return {action:'enroll',machineId,publicKey,architectureHash};
    },
    challenge(){return {action:'challenge',machineId};},
    proof({nonce,message,expires}) {
      const now=Date.now(), end=Date.parse(expires);
      if(typeof nonce!=='string'||!/^[a-f0-9]{64}$/.test(nonce)||
         !(end>now&&end<=now+60000)||new Date(end).toISOString()!==expires||
         message!==JSON.stringify(['XMR-001-persistent-v2','matrix.xhronos.ai',machineId,nonce,expires]))
        throw Error('invalid challenge');
      return {action:'prove',machineId,nonce,signature:sign(null,Buffer.from(message),key).toString('base64')};
    }
  };
}
module.exports={holder};
