import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import { createDatabase } from '../scripts/database.mjs';
test('public app icon and authenticated GIF artwork round trip', async () => {
 const DB=createDatabase(), env={DB,PASSWORD_PEPPER:'test-only',LOCAL_CLIENT_IP:'gif-test'};
 const request=(path,method='GET',data,token)=>worker.fetch(new Request('https://feel.test'+path,{method,headers:{...(token?{authorization:`Bearer ${token}`} : {}),...(data?{'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})}),env,{waitUntil:p=>p.catch(()=>{})});
 try {
  const icon=await request('/assets/feel-icon.png');assert.equal(icon.status,200);assert.equal(icon.headers.get('content-type'),'image/png');assert.equal(Buffer.from(await icon.arrayBuffer()).subarray(1,4).toString(),'PNG');
  const register=await request('/v1/auth/register','POST',{email:'gif@example.test',username:'giftest',displayName:'GIF',password:'Correct horse battery staple!'});
  assert.equal(register.status,201);const token=(await register.json()).accessToken;
  const image='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  assert.equal((await request('/v1/me/artwork','POST',{image})).status,401);
  const result=await request('/v1/me/artwork','POST',{image},token);assert.equal(result.status,200);const {url}=await result.json();
  assert.ok(url.endsWith('.gif'));
  const head=await request(new URL(url).pathname,'HEAD');assert.equal(head.status,200);assert.equal(head.headers.get('content-type'),'image/gif');assert.equal(Number(head.headers.get('content-length')),Buffer.from(image.split(',')[1],'base64').length);
  const download=await request(new URL(url).pathname);assert.equal(download.status,200);assert.equal(download.headers.get('content-type'),'image/gif');assert.deepEqual(Buffer.from(await download.arrayBuffer()),Buffer.from(image.split(',')[1],'base64'));
  const bad=await request('/v1/me/artwork','POST',{image:'data:image/gif;base64,'+Buffer.from('not an image').toString('base64')},token);assert.equal(bad.status,400);
  assert.equal((await request('/v1/me/artwork','DELETE',null,token)).status,204);
  assert.equal((await request(new URL(url).pathname)).status,404);
 } finally {DB.close();}
});
