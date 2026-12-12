'use strict';
const {createHash}=require('node:crypto');
const RULES=Object.freeze(['identity','authorization','humanDignity','actionOnly','equality','integrity','legalSafety','oversight']);
function digest(p){return createHash('sha256').update(JSON.stringify([p.id,p.actor,p.action,p.target,p.policyVersion,p.expiresAt,p.payloadHash,p.financial])).digest('hex');}
// Prototype: evaluate must be a trusted server-side evidence verifier, never model/user input.
// This module does not issue permits or execute actions.
async function validate(p,{evaluate,policyVersion,now=Date.now()}={}){
 const findings=[];
 const result=(status,proposalHash=null)=>({status,proposalHash,findings});
 if(!p||typeof p!=='object'||!['id','actor','action','target','policyVersion'].every(k=>typeof p[k]==='string'&&p[k].trim())||!Number.isSafeInteger(p.expiresAt)||typeof p.financial!=='boolean'||typeof p.payloadHash!=='string'||!/^[a-f0-9]{64}$/.test(p.payloadHash)){findings.push({rule:'schema',status:'REJECT'});return result('REJECT');}
 const snapshot=Object.freeze({...p});const hash=digest(snapshot);
 if(!Number.isFinite(now)||!policyVersion||typeof evaluate!=='function'){findings.push({rule:'configuration',status:'REVIEW'});return result('REVIEW',hash);}
 if(snapshot.expiresAt<=now||snapshot.policyVersion!==policyVersion){findings.push({rule:'freshness',status:'REJECT'});return result('REJECT',hash);}
 for(const rule of [...RULES,...(snapshot.financial?['humanFinancialApproval']:[])]){
 let e;try{e=await evaluate(rule,snapshot,hash);}catch{}
 const status=e&&e.proposalHash===hash&&typeof e.evidenceRef==='string'&&e.evidenceRef.trim()&&['PASS','REJECT','REVIEW'].includes(e.status)?e.status:'REVIEW';
 findings.push({rule,status,evidenceRef:status==='REVIEW'?null:e.evidenceRef});
 }
 return result(findings.some(f=>f.status==='REJECT')?'REJECT':findings.some(f=>f.status==='REVIEW')?'REVIEW':'PASS',hash);
}
module.exports={validate,digest,RULES};
