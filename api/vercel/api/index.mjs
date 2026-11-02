import { Readable } from 'node:stream';
const origin='https://feel-music-api.grassyiris20.chatgpt.site';
export default async function handler(req,res){
 try {
  const url=new URL(req.url,'https://feel-api.invalid');
  const headers=new Headers();
  for(const name of ['authorization','content-type','user-agent','x-client-timezone','x-request-id']) if(req.headers[name]) headers.set(name,String(req.headers[name]));
  if(req.headers.authorization) headers.set("x-feel-authorization",String(req.headers.authorization));
  const pieces=[];let length=0;
  if(!['GET','HEAD'].includes(req.method)) for await(const piece of req){length+=piece.length;if(length>262144){res.statusCode=413;res.end();return;}pieces.push(piece);}
  const response=await fetch(origin+url.pathname+url.search,{method:req.method,headers,body:pieces.length?Buffer.concat(pieces):undefined,signal:AbortSignal.timeout(30000)});
  res.statusCode=response.status;
  response.headers.forEach((value,key)=>{if(!['content-encoding','transfer-encoding','content-length','connection'].includes(key))res.setHeader(key,value);});
  if(response.body) Readable.fromWeb(response.body).pipe(res);else res.end();
 }catch{res.statusCode=503;res.setHeader('content-type','application/json');res.end(JSON.stringify({message:'Service temporarily unavailable'}));}
}
