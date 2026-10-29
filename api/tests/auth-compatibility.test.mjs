import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {createDatabase} from '../scripts/database.mjs';
test('desktop eight-character passwords and known account error codes remain compatible',async()=>{
  const DB=createDatabase();const env={DB,PASSWORD_PEPPER:'test-only-pepper',LOCAL_CLIENT_IP:'compat-test'};
  async function call(path,data){const response=await worker.fetch(new Request('http://localhost'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{waitUntil:p=>p.catch(()=>{})});return {status:response.status,data:await response.json()};}
  try{
    const input={email:'compat@example.test',username:'compat_user',displayName:'Compatibility test',password:'8chars!!'};
    const created=await call('/v1/auth/register',input);assert.equal(created.status,201);
    const login=await call('/v1/auth/login',{email:input.email,password:input.password});assert.equal(login.status,200);assert.equal(login.data.user.id,created.data.user.id);
    const duplicateEmail=await call('/v1/auth/register',{...input,username:'different_user'});assert.equal(duplicateEmail.status,409);assert.equal(duplicateEmail.data.code,'EMAIL_ALREADY_USED');
    const duplicateName=await call('/v1/auth/register',{...input,email:'another@example.test'});assert.equal(duplicateName.data.code,'USERNAME_TAKEN');
    const short=await call('/v1/auth/register',{...input,email:'short@example.test',username:'short_user',password:'7chars!'});assert.equal(short.status,400);
  }finally{DB.close();}
});
