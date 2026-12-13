'use strict';
function monitor(records,now){
 if(!Array.isArray(records)||!Number.isFinite(now))throw Error('invalid snapshot');
 return records.map(r=>({machineId:r.machineId,status:r.revoked?'REVOKED':!Number.isFinite(r.expiresAt)?'UNVERIFIED':r.expiresAt<=now?'EXPIRED':'CURRENT'}));
}
module.exports={monitor};