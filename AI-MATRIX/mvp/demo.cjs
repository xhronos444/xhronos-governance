'use strict';
const {generateKeyPairSync,sign,randomBytes}=require('node:crypto');
const {Registry}=require('../identitas/registry.cjs');
const {createConsensus}=require('../veritas/consensus.cjs');
const {judge}=require('../iudicium/judgment.cjs');
const {monitor}=require('../custos/monitor.cjs');
const {assess,declaration}=require('../superbia/policy.cjs');
const audit=require('../memoria/audit.cjs');
module.exports={judge,monitor,assess,declaration,audit,createConsensus,generateKeyPairSync,sign,randomBytes,Registry};
function runDemo(scenario='normal'){
 if(!['normal','revoked','critical','violation','expired'].includes(scenario))throw Error('unknown scenario');
 const machineId='DEMO-001',registry=new Registry(),key=generateKeyPairSync('ed25519');
 registry.enroll(machineId,key.publicKey.export({type:'spki',format:'pem'}));
 const c=registry.challenge(machineId);
 const keyProof=registry.verifyIdentity(machineId,c.nonce,sign(null,Buffer.from(c.message),key.privateKey))?'PASS':'FAIL';
 const keys=Array.from({length:3},(_,i)=>({id:'demo-'+i,...generateKeyPairSync('ed25519')}));
 const consensus=createConsensus(keys.map(k=>({id:k.id,publicKey:k.publicKey.export({type:'spki',format:'pem'})})),'DEMO');
 const now=Date.now(),e={machineId,registryStatus:scenario==='revoked'?'REVOKED':'ACTIVE',keyProof,architectureProof:'PASS',protocolProof:'PASS',requestId:randomBytes(32).toString('hex'),evidenceHash:randomBytes(32).toString('hex'),issuedAt:now,expiresAt:now+60000};
 if(scenario==='revoked')registry.revoke(machineId);
 const votes=keys.slice(0,2).map(k=>({id:k.id,signature:sign(null,consensus.message(e,k.id),k.privateKey)}));
 const checkTime=scenario==='expired'?now+60000:now;
 const identity=consensus.evaluate(e,votes,checkTime);
 const state={identity,constitution:scenario==='violation'?'FAIL':'PASS',scope:'PASS',integrity:'PASS',stability:scenario==='critical'?'CRITICAL':'STABLE'};
 const judgment=judge(state),monitoring=monitor([{machineId,revoked:scenario==='revoked',expiresAt:e.expiresAt}],checkTime)[0],pride=assess(state);
 let log=[];for(const event of [{module:'IDENTITAS',keyProof},{module:'VERITAS',identity},{module:'IUDICIUM',...judgment},{module:'CUSTOS',...monitoring},{module:'SUPERBIA',pride}])log=audit.append(log,event);
 return {mode:'SIMULATION',machineId,keyProof,identity,judgment,monitoring,pride,declaration,log,auditValid:audit.verify(log)};
}
module.exports={runDemo};
