'use strict';
function gateway({env=process.env,fetchImpl=fetch}={}){
 const key=env.AI_GATEWAY_API_KEY;
 const models={gpt:env.NEXUS_GPT_MODEL,grok:env.NEXUS_GROK_MODEL,xhronos:env.NEXUS_CHIEF_MODEL};
 if(!key||!models.gpt?.startsWith('openai/')||!models.grok?.startsWith('xai/')||!models.xhronos||!Object.values(models).every(x=>/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._:-]+$/.test(x)))throw Error('Gateway credentials and explicit model IDs required');
 return async(node,messages)=>{
  if(!Object.hasOwn(models,node))throw Error('Unknown node');
  const response=await fetchImpl('https://ai-gateway.vercel.sh/v1/chat/completions',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
   headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify({model:models[node],messages,max_completion_tokens:1000,stream:false})
  });
  if(!response.ok)throw Error('Gateway request failed');
  const body=await response.json();const choice=body.choices?.[0];
  if(choice?.finish_reason!=='stop'||typeof choice.message?.content!=='string')throw Error('Incomplete gateway response');
  return choice.message.content;
 };
}
module.exports={gateway};
