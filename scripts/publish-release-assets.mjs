// Resume immutable release-part uploads without changing the public feed until all assets are ready.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const directory = `D:/Feel-build/releases/${version}`;
const config = JSON.parse(fs.readFileSync("apps/desktop/renderer/shared/config/updates.json"));
const key = crypto.createPrivateKey(fs.readFileSync(process.env.FEEL_RELEASE_KEY_FILE || "D:/Feel-publishing/updates-private.pem"));
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const partSize = 8 * 1024 * 1024;
const resume = Number(process.env.FEEL_DESKTOP_UPLOADED_PARTS || 0);
if(!Number.isSafeInteger(resume) || resume < 0) throw Error("Invalid resume count");
async function put(name,bytes) {
 const pathname=`/_publish/releases/${name}`;
 const signature=crypto.sign(null,Buffer.from(`feel-release-v1\nPUT\n${pathname}\n${hash(bytes)}\n${bytes.length}`),key).toString("hex");
 for(let attempt=0;;attempt++) {
  try {
   const response=await fetch(config.baseUrl+pathname,{method:"PUT",headers:{"content-type":"application/octet-stream","x-release-signature":signature},body:bytes,signal:AbortSignal.timeout(120000)});
   if(!response.ok) throw Error(`Upload failed (${response.status})`);
   return;
  } catch(error) {if(attempt>=2)throw error;}
 }
}
const manifests=[];
for(const [kind,file] of [["desktop",process.argv[2]],["installer",process.argv[3]]]) {
 if(!file){if(kind==="installer")continue;throw Error("Pass a completed desktop executable path");}
 if(kind==="installer" && process.env.FEEL_INSTALLER_READY_FILE) {
   const deadline=Date.now()+20*60*1000;
   while(!fs.existsSync(process.env.FEEL_INSTALLER_READY_FILE)) {
     if(Date.now()>deadline)throw Error("Installer packaging did not finish in time");
     await new Promise(resolve=>setTimeout(resolve,1000));
   }
 }
 const handle=fs.openSync(file,"r"),size=fs.fstatSync(handle).size;
 if(size<1000000)throw Error("Executable is incomplete");
 if(kind==="desktop" && resume>Math.ceil(size/partSize))throw Error("Resume exceeds release size");
 const digest=crypto.createHash("sha256"),parts=[];
 let pending=[];
 try {
  for(let offset=0,index=0;offset<size;index++) {
   const bytes=Buffer.alloc(Math.min(partSize,size-offset));
   if(fs.readSync(handle,bytes,0,bytes.length,offset)!==bytes.length)throw Error("Incomplete file read");
   digest.update(bytes);
   const name=`${kind}/${version}/part-${String(index).padStart(3,"0")}`;
   parts.push({key:name,size:bytes.length,sha256:hash(bytes)});
   if(kind!=="desktop" || index>=resume) pending.push(put(name,bytes));
   offset+=bytes.length;
   if(pending.length>=3) {await Promise.all(pending);pending=[];console.log(`${kind}: ${Math.round(offset/size*100)}%`);}
  }
  await Promise.all(pending);
 } finally {fs.closeSync(handle);}
 manifests.push([`${kind}.json`,Buffer.from(JSON.stringify({version,size,sha256:digest.digest("hex"),parts}))]);
 console.log(`${kind}: complete`);
}
// The signed archive and native executables are all present before publishing discovery metadata.
await put(`bundles/${version}.tar.gz`,fs.readFileSync(path.join(directory,`bundle-${version}.tar.gz`)));
for(const [name,bytes]of manifests)await put(name,bytes);
await put("manifest.json",fs.readFileSync(path.join(directory,"manifest.json")));
console.log(`Published complete signed Feel ${version}.`);
