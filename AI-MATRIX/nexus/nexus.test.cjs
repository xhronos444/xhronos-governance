'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {run,hash}=require('./core.cjs');
const {gateway}=require('./gateway.cjs');
test('GPT -> Grok -> chief; release only chief output and chain audit',async()=>{
 const nodes=[],events=[];
 const r=await run({task:'Review protocol',record:async e=>events.push(e),complete:async(n,m)=>{
  nodes.push(n);if(n==='grok')assert.match(m[1].content,/draft/);
  if(n==='xhronos'){assert.match(m[1].content,/review/);return '{"decision":"release","output":"Final answer"}';}
  return n==='gpt'?'draft':'review';
 }});
 assert.deepEqual(nodes,['gpt','grok','xhronos']);assert.equal(r.output,'Final answer');assert.equal(r.decision,'RELEASED_FOR_REVIEW');
 let prev='GENESIS';for(const {hash:d,...e} of events){assert.equal(e.previous,prev);assert.equal(hash(e),d);prev=d;}assert.equal(r.auditHead,prev);
});
for(const reply of ['not json','{"decision":"hold","output":"uncertain"}','{"decision":"release","output":"x","execute":true}']){
 test('fail closed: '+reply,async()=>{const r=await run({task:'task',record:async()=>{},complete:async n=>n==='xhronos'?reply:'draft'});assert.equal(r.decision,'HELD');assert.equal(r.output,null);});
}
test('provider failure stops conversation',async()=>{const nodes=[];const r=await run({task:'task',record:async()=>{},complete:async n=>{nodes.push(n);throw Error('offline');}});assert.deepEqual(nodes,['gpt']);assert.equal(r.output,null);});
test('audit failure prevents release',async()=>{await assert.rejects(run({task:'task',record:async()=>{throw Error('disk');},complete:async()=>{throw Error('must not call');}}));});
test('gateway sends bounded requests to fixed endpoint',async()=>{let request;const fn=gateway({env:{AI_GATEWAY_API_KEY:'fixture',NEXUS_GPT_MODEL:'openai/test',NEXUS_GROK_MODEL:'xai/test',NEXUS_CHIEF_MODEL:'openai/test'},fetchImpl:async(url,opts)=>{request={url,opts};return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'ok'}}]})};}});assert.equal(await fn('grok',[]),'ok');assert.equal(request.url,'https://ai-gateway.vercel.sh/v1/chat/completions');assert.equal(JSON.parse(request.opts.body).max_completion_tokens,1000);});
