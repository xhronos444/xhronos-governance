'use strict';
// Draft evidence policy. Inputs are trusted verifier outputs, never raw client claims.
function evaluate(e){
 if(!e||typeof e!=='object')return 'UNVERIFIED';
 if(e.registryStatus==='REVOKED')return 'REVOKED';
 if(e.registryStatus!=='ACTIVE')return 'UNVERIFIED';
 const checks=['keyProof','architectureProof','protocolProof'];
 if(checks.some(k=>e[k]==='FAIL'))return 'REJECTED';
 if(!checks.every(k=>e[k]==='PASS'))return 'UNVERIFIED';
 // Consensus and evidence authentication are not implemented in Phase I.
 return 'UNVERIFIED';
}
module.exports={evaluate};
