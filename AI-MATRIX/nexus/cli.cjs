'use strict';
const {open}=require('node:fs/promises');
const {run}=require('./core.cjs');
const {gateway}=require('./gateway.cjs');
(async()=>{
 if(process.env.NEXUS_LIVE_ENABLED!=='yes')throw Error('Live provider calls disabled');
 const task=process.argv.slice(2).join(' ');
 if(!task.trim())throw Error('Task required');
 const complete=gateway();
 const file=await open('nexus-audit-'+require('node:crypto').randomUUID()+'.jsonl','wx',0o600);
 try{
  const result=await run({task,complete,record:async e=>{await file.appendFile(JSON.stringify(e)+'\n');await file.sync();}});
  console.log(JSON.stringify(result,null,2));
 }finally{await file.close();}
})().catch(()=>{console.error('Session unavailable; no output released.');process.exitCode=1;});
