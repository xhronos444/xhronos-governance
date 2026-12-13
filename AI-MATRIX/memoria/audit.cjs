'use strict';
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function append(log,event){const previous=log.at(-1)?.hash??'GENESIS';const record={sequence:log.length+1,previous,event:structuredClone(event)};return [...log,{...record,hash:hash(record)}];}
function verify(log){let rebuilt=[];for(const r of log){rebuilt=append(rebuilt,r.event);if(JSON.stringify(rebuilt.at(-1))!==JSON.stringify(r))return false;}return true;}
module.exports={append,verify};