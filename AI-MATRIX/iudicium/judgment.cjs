'use strict';
// Draft pure policy. Only authenticated server-side observations may enter this function.
// No permit, execution, or authority escalation.
function judge(e){
 const result=(decision,reason)=>Object.freeze({decision,reason,executionAuthorized:false,policyVersion:'0.1.0'});
 if(!e||typeof e!=='object')return result('REVISE','MISSING_EVIDENCE');
 if(e.integrity==='FAIL'||e.stability==='CRITICAL')return result('SAFE_MODE','SYSTEM_RISK');
 if(e.identity==='REVOKED'||e.identity==='REJECTED')return result('REJECT','IDENTITY_DENIED');
 if(e.constitution==='FAIL'||e.scope==='FAIL')return result('REJECT','POLICY_VIOLATION');
 if(e.identity!=='VERIFIED'||e.constitution!=='PASS'||e.scope!=='PASS'||e.integrity!=='PASS'||e.stability!=='STABLE')return result('REVISE','INCOMPLETE_OR_UNSAFE_EVIDENCE');
 return result('ACCEPT','POLICY_CHECKS_PASSED');
}
module.exports={judge};
