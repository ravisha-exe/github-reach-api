import { createServer } from 'node:http';
import { createHandler } from './worker.js';
const handler=createHandler({localCache:new Map()});
const port=Number(process.env.PORT||3000),host=process.env.HOST||'127.0.0.1';
createServer(async(req,res)=>{
 try{
 const request=new Request('http://localhost:'+port+(req.url||'/'),{method:req.method,headers:req.headers});
 const response=await handler(request);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500,{'content-type':'application/json'});res.end('{"error":{"code":"internal_error","message":"Unexpected internal error"}}');}
}).listen(port,host,()=>console.log('GitHub Reach API listening on http://'+host+':'+port));
