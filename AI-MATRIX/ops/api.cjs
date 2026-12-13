'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const {PersistentRegistry}=require('../identitas/persistent-registry.cjs');
const {createRuntime}=require('../runtime/operational.cjs');
const {monitor}=require('../custos/monitor.cjs');
const {assess}=require('../superbia/policy.cjs');
const e=require('./evidence.cjs');
const H=s=>createHash('sha256').update(s).digest();
const LIMIT=16384;
const permissions=new Set(['challenge','enroll','verify','revoke','submitVerification','monitor']);
const publicErrors=new Set(['invalid manifest','invalid key','inactive identity','challenge limit']);
async function readJson(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']??''))return null;
 if(req.body!==undefined){
  const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body);
  if(!raw||Buffer.byteLength(raw)>LIMIT)return null;
  try{return JSON.parse(raw);}catch{return null;}
 }
 const data=[];let n=0;
 for await(const b of req){n+=b.length;if(n>LIMIT)return null;data.push(b);}
 try{return JSON.parse(Buffer.concat(data));}catch{return null;}
}
function reply(res,status,data){
 res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store');res.end(JSON.stringify(data));
}
function validateAudit(rows){
 if(!rows.length)return 'EMPTY';
 let previous=null;
 for(const r of rows){
  let a;try{a=JSON.parse(r.bytes);}catch{return 'FAIL';}
  if(!Array.isArray(a)||a[0]!==String(r.seq)||a[1]!==r.previous||a[2]!==r.kind||a[3]!==r.subject||H(r.bytes).toString('hex')!==r.hash)return 'FAIL';
  if(previous&&(BigInt(r.seq)!==BigInt(previous.seq)+1n||r.previous!==previous.hash))return 'FAIL';
  if(!previous&&String(r.seq)==='1'&&r.previous!=='GENESIS')return 'FAIL';
  previous=r;
 }
 return String(rows[0].seq)==='1'?'VERIFIED_LOCAL':'VERIFIED_WINDOW';
}
function handler({pool,env=process.env}){
 const domain=env.MATRIX_DOMAIN??'matrix.xhronos.ai';
 const actor=Object.freeze({role:'operator'});
 const authorize=(a,p)=>a===actor&&permissions.has(p);
 const registry=new PersistentRegistry(pool,authorize,domain);
 const expected=typeof env.MATRIX_OPERATOR_TOKEN==='string'&&/^[A-Za-z0-9_-]{40,100}$/.test(env.MATRIX_OPERATOR_TOKEN)?H(env.MATRIX_OPERATOR_TOKEN):null;
 return async function(req,res){
  if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(res,405,{error:'Method not allowed'});}
  if(!expected)return reply(res,503,{error:'Operator access is not configured'});
  const header=req.headers.authorization;
  if(typeof header!=='string'||!/^Bearer [A-Za-z0-9_-]{40,100}$/.test(header)||!timingSafeEqual(expected,H(header.slice(7))))return reply(res,401,{error:'Operator authentication required'});
  try{
   const b=await readJson(req);
   if(!b||Array.isArray(b)||typeof b.action!=='string')return reply(res,400,{error:'Invalid JSON request'});
   if(b.action==='snapshot'){
    const c=await pool.connect();let m,a,t;
    try{
     await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
     m=await c.query('SELECT m.machine_id,m.revoked_at,extract(epoch from max(v.expires_at))*1000 AS expiry FROM identitas.machine m LEFT JOIN veritas.decision v ON v.machine_id=m.machine_id GROUP BY m.machine_id,m.revoked_at ORDER BY m.machine_id LIMIT 101');
     a=await c.query('SELECT seq,previous,hash,kind,subject,recorded_at,bytes FROM memoria.event ORDER BY seq DESC LIMIT 100');
     t=await c.query('SELECT clock_timestamp() AS ts');
     await c.query('COMMIT');
    }catch(err){await c.query('ROLLBACK');throw err;}finally{c.release();}
    const now=new Date(t.rows[0].ts), auditStatus=validateAudit(a.rows.slice().reverse());
    return reply(res,200,{database:'connected',execution:'locked',observedAt:now.toISOString(),machines:monitor(m.rows.slice(0,100).map(r=>({machineId:r.machine_id,revoked:!!r.revoked_at,expiresAt:r.expiry===null?null:Number(r.expiry)})),now.getTime()),truncated:m.rows.length>100,audit:{status:auditStatus,head:a.rows[0]?.hash??null,events:a.rows.slice(0,12).map(({seq,kind,subject,recorded_at})=>({sequence:String(seq),kind,subject,at:recorded_at}))},superbia:assess({integrity:auditStatus==='FAIL'?'FAIL':'UNKNOWN',stability:'UNKNOWN'}),verification:env.MATRIX_EVIDENCE_PUBLIC_KEY&&env.MATRIX_VALIDATORS_JSON&&env.MATRIX_PROTOCOL_HASH?'configured':'locked',judgment:'locked'});
   }
   if(b.action==='verifyAttestation'){
    const trust=e.trustedOptions(env);
    if(!trust)return reply(res,409,{error:'Independent evidence and validator keys not configured'});
    const ev=await e.authenticateEvidence(pool,domain,trust,b.evidence,e.signature(b.signature));
    if(!ev)return reply(res,422,{status:'UNVERIFIED'});
    if(!Array.isArray(b.votes)||b.votes.length>3)return reply(res,422,{status:'UNVERIFIED'});
    const rt=createRuntime({pool,authorize,domain,validators:trust.validators,loadEvidence:async x=>x===ev.requestId?ev:null,loadProposal:async()=>null});
    const status=await rt.verify(actor,ev.requestId,b.votes.map(v=>({id:v?.id,signature:e.signature(v?.signature)})));
    return reply(res,200,{status});
   }
   if(['execute','judge','permit'].includes(b.action))return reply(res,409,{error:'Production execution and judgment policy are not qualified'});
   if(!e.id(b.machineId))return reply(res,400,{error:'Invalid machine identifier'});
   if(b.action==='enroll'){
    if(typeof b.publicKey!=='string'||b.publicKey.length>180||!/^-----BEGIN PUBLIC KEY-----\r?\n/.test(b.publicKey)||!e.hex(b.architectureHash))return reply(res,400,{error:'Invalid key or manifest'});
    await registry.enroll(actor,b.machineId,b.publicKey,b.architectureHash);
    return reply(res,201,{status:'ENROLLED_NOT_ATTESTED'});
   }
   if(b.action==='challenge')return reply(res,200,await registry.challenge(actor,b.machineId));
   if(b.action==='prove'){
    const signature=e.signature(b.signature);if(!e.hex(b.nonce)||!signature)return reply(res,400,{error:'Invalid proof'});
    const proven=await registry.verifyIdentity(actor,b.machineId,b.nonce,signature);
    return reply(res,proven?200:422,{status:proven?'POSSESSION_CONFIRMED':'UNVERIFIED'});
   }
   if(b.action==='revoke')return reply(res,200,{revoked:await registry.revoke(actor,b.machineId)});
   return reply(res,400,{error:'Unknown action'});
  }catch(err){
   if(err.code==='23505')return reply(res,409,{error:'Record already exists'});
   if(err.code?.startsWith('ERR_OSSL_')||publicErrors.has(err.message))return reply(res,422,{error:'Request not accepted'});
   return reply(res,503,{error:'Authenticated operation unavailable'});
  }
 };
}
module.exports={handler,validateAudit};
