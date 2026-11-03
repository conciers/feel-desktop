import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
const base="https://feel-api.vercel.app",password=crypto.randomBytes(24).toString("hex"),name="qa_rpc_"+crypto.randomBytes(6).toString("hex");
let token;
const recovery="D:/Feel-publishing/rpc-qa-recovery.json";
async function request(path,method="GET",data) {
 return fetch(base+path,{method,headers:{...(token?{authorization:`Bearer ${token}`} : {}),...(data?{"content-type":"application/json"}: {})},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(20000)});
}
try {
 const icon=await fetch("https://feel-music-api.grassyiris20.chatgpt.site/assets/feel-icon.png");assert.equal(icon.status,200);assert.equal(icon.headers.get("content-type"),"image/png");
 const registration=await request("/v1/auth/register","POST",{email:name+"@example.test",username:name,displayName:"Temporary RPC QA",password});assert.equal(registration.status,201);token=(await registration.json()).accessToken;
 fs.writeFileSync(recovery,JSON.stringify({token,password}));
 // This valid GIF is padded with legal comment extension blocks before the trailer to exercise the gateway's maximum normal request size.
 const still=Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7","base64");
 const one=Buffer.concat([still.subarray(0,19),still.subarray(19,-1),still.subarray(19,-1),Buffer.from([0x3b])]);
 const blocks=[];for(let i=0;i<675;i++)blocks.push(Buffer.from([0x21,0xfe,255]),Buffer.alloc(255,65),Buffer.from([0]));
 const gif=Buffer.concat([one.subarray(0,-1),...blocks,Buffer.from([0x3b])]);assert.ok(gif.length<175000);
 const upload=await request("/v1/me/artwork","POST",{image:"data:image/gif;base64,"+gif.toString("base64")});assert.equal(upload.status,200);const {url}=await upload.json();
 assert.ok(url.endsWith(".gif"));const head=await fetch(url,{method:"HEAD"});assert.equal(head.status,200);assert.equal(head.headers.get("content-type"),"image/gif");assert.equal(Number(head.headers.get("content-length")),gif.length);
 const image=await fetch(url);assert.equal(image.status,200);assert.equal(image.headers.get("content-type"),"image/gif");assert.deepEqual(Buffer.from(await image.arrayBuffer()),gif);
 console.log("Live Feel icon and large GIF upload/download verified through the public gateway.");
} finally {
 if(token){const deleted=await request("/v1/me","DELETE",{password});if(deleted.status!==204)throw Error("Temporary QA cleanup needs retry using the private recovery file.");fs.unlinkSync(recovery);console.log("Temporary QA account and artwork removed.");}
}
