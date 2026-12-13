'use strict';
const {Pool}=require('pg');
const {handler}=require('../ops/api.cjs');
let serve;
module.exports=function(req,res){
 const cs=process.env.MATRIX_DATABASE_URL;
 if(!cs){res.setHeader('Cache-Control','no-store');return res.status(503).json({error:'Database not configured'});}
 if(!serve){
  let url;try{url=new URL(cs);url.searchParams.set('sslmode','verify-full');url.searchParams.delete('uselibpqcompat');}
  catch{res.setHeader('Cache-Control','no-store');return res.status(503).json({error:'Database not configured'});}
  const pool=new Pool({connectionString:url.toString(),max:3,connectionTimeoutMillis:5000,statement_timeout:5000,query_timeout:6000,idleTimeoutMillis:10000});
  pool.on('error',()=>{});
  serve=handler({pool});
 }
 return serve(req,res);
};
