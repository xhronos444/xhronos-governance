'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {runDemo}=require('./demo.cjs');
function createServer(){return http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'");
 const url=new URL(req.url,'http://localhost');
 if(req.method!=='GET'){res.writeHead(405);return res.end();}
 if(url.pathname==='/api/demo'){try{const data=runDemo(url.searchParams.get('scenario')||'normal');res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(data));}catch{res.writeHead(400);return res.end('Invalid scenario');}}
 const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
 const f=files[url.pathname];if(!f){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',f[1]);res.end(fs.readFileSync(path.join(__dirname,f[0])));
});}
 if(require.main===module)createServer().listen(3000,'127.0.0.1');
 module.exports={createServer};
