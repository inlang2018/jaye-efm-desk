const root="/desk/map11-data/",manifestPath=root+"manifest.json",meta="efm-map11-index";
const slot="/desk/map11-active",prefix="efm-map11-pack-",shell="efm-desk-2027-shell-4.2.2";
const invalid=()=>Error("지도 파일 검증에 실패했습니다. 온라인에서 다시 저장하세요.");
async function digest(bytes){
 const hash=await crypto.subtle.digest("SHA-256",bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}
function manifest(m){
 if(!m||m.schema!==1||typeof m.version!=="string"||!Array.isArray(m.files)||!m.files.length)throw invalid();
 const names=new Set();
 for(const f of m.files){
  if(!/^\/desk\/map11-data\/[a-zA-Z0-9_-]+\.json$/.test(f.path)||names.has(f.path)||!Number.isSafeInteger(f.bytes)||f.bytes<=0||!/^[a-f0-9]{64}$/.test(f.sha256))throw invalid();
  names.add(f.path);
 }
 for(const name of ["graph.json","geometry.json","entrances.json","provenance.json"])if(!names.has(root+name))throw invalid();
 if(!Array.isArray(m.shellFiles))throw invalid();
 const shellPaths=new Set();
 for(const f of m.shellFiles){
  if(!/^\/desk(?:$|\.[a-z]+$|\/[a-zA-Z0-9._-]+$)/.test(f.path)||shellPaths.has(f.path)||!Number.isSafeInteger(f.bytes)||f.bytes<=0||!/^[a-f0-9]{64}$/.test(f.sha256))throw invalid();
  shellPaths.add(f.path);
 }
 for(const path of ["/desk","/desk/map11-ui.js","/desk/map11-store.js","/desk/map11-route.js","/desk/map11-render.js","/desk/map11.css","/desk/map11-render.css","/desk/venue-master.json"])if(!shellPaths.has(path))throw invalid();
 return m;
}
async function checked(response,file){
 if(!response?.ok||response.redirected)throw invalid();
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength!==file.bytes||await digest(bytes)!==file.sha256)throw invalid();
 return bytes;
}
const network=path=>fetch(path,{cache:"no-store",credentials:"same-origin",redirect:"error"});
async function onlineManifest(){const r=await network(manifestPath);if(!r.ok)throw invalid();return manifest(await r.json());}
async function releaseManifest(){
 const cached=globalThis.caches&&await caches.has(shell)?await(await caches.open(shell)).match(manifestPath):null;
 return cached?.ok?manifest(await cached.json()):await onlineManifest();
}
const sameFile=(a,b)=>!!a&&!!b&&a.path===b.path&&a.bytes===b.bytes&&a.sha256===b.sha256;
async function active(){
 const response=await(await caches.open(meta)).match(slot);
 if(!response)return null;
 const state=await response.json();
 if(!state.key?.startsWith(prefix))throw invalid();
 manifest(state.manifest);return state;
}
async function shellReady(m){
 if(!await caches.has(shell))return false;
 const cache=await caches.open(shell);
 for(const asset of m.shellFiles||[]){
  const res=await cache.match(asset.path);
  if(!res?.ok)return false;
  await checked(res,asset);
 }
 return !!m.shellFiles?.length;
}
async function inspect(state){
 const m=await releaseManifest(),installed=state.manifest.files;
 if(installed.length!==m.files.length||!m.files.every(file=>sameFile(file,installed.find(row=>row.path===file.path))))throw invalid();
 if(!await caches.has(state.key)||!await shellReady(m))throw invalid();
 const cache=await caches.open(state.key);
 for(const f of m.files)await checked(await cache.match(f.path),f);
 return {ready:true,status:"ready",version:m.version,schema:m.schema,coverage:m.coverage,bytes:m.sizes?.total??m.files.reduce((n,f)=>n+f.bytes,0),graphStatus:m.graphStatus,sizes:m.sizes,geoSource:m.geoSource,installedAt:state.installedAt,verifiedAt:new Date().toISOString()};
}
export async function mapStatus(){
 if(!globalThis.caches||!globalThis.crypto?.subtle)return {ready:false,status:"unsupported"};
 try{
  const state=await active();
  if(await caches.has(shell)){
   const cache=await caches.open(shell);
   if(await cache.match(root+"geometry.json")){
    const m=await releaseManifest();
    return {...await inspect({key:shell,manifest:m}),bundled:true,extraCopy:!!state};
   }
  }
  return state?await inspect(state):{ready:false,status:"empty"};
 }
 catch{return {ready:false,status:"damaged"};}
}
function writer(fn){
 if(!globalThis.navigator?.locks)throw Error("이 브라우저에서는 안전한 지도 저장을 지원하지 않습니다.");
 return navigator.locks.request("efm-map11-update",fn);
}
export function installMap(onProgress=()=>{}){return writer(async()=>{
 const m=await onlineManifest();
 const key=prefix+crypto.randomUUID(),cache=await caches.open(key);
 let bytes=0,verified;
 try{
  for(const [i,f] of m.files.entries()){
   const data=await checked(await network(f.path),f);
   await cache.put(f.path,new Response(data,{headers:{"content-type":"application/json"}}));
   bytes+=data.byteLength;onProgress({completed:i+1,total:m.files.length,bytes});
  }
  const state={key,manifest:m,installedAt:new Date().toISOString()};
  verified=await inspect(state);
  await(await caches.open(meta)).put(slot,Response.json(state));
 }catch(error){await caches.delete(key);if(error?.name==="QuotaExceededError")throw Error("기기 저장 공간이 부족합니다.");throw error;}
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==key)await caches.delete(name);
 return verified;
});}
export function removeMap(){return writer(async()=>{
 await(await caches.open(meta)).delete(slot);
 for(const key of await caches.keys())if(key.startsWith(prefix))await caches.delete(key);
 return {ready:false,status:"empty"};
});}
export function loadMapFile(filename){
 const read=()=>readFile(filename);
 return globalThis.navigator?.locks?navigator.locks.request("efm-map11-update",{mode:"shared"},read):read();
}
async function readFile(filename){
 if(!/^[a-zA-Z0-9_-]+\.json$/.test(filename))throw invalid();
 if(["venue-master.json","official-venues.json","east-geometry.json","east-graph.json"].includes(filename)){
  const path="/desk/"+filename,s=globalThis.caches?await active():null;
  const m=await releaseManifest(),file=m.shellFiles.find(f=>f.path===path);
  if(!file)throw invalid();
  const cached=globalThis.caches&&await caches.has(shell)?await(await caches.open(shell)).match(path):null;
  return JSON.parse(new TextDecoder().decode(await checked(cached||(s?null:await network(path)),file)));
 }
 const path=root+filename;
 const m=await releaseManifest();
 const bundled=globalThis.caches&&await caches.has(shell)?await(await caches.open(shell)).match(path):null;
 if(bundled){
  const file=m.files.find(f=>f.path===path);if(!file)throw invalid();
  return JSON.parse(new TextDecoder().decode(await checked(bundled,file)));
 }
 const s=globalThis.caches?await active():null;
 const file=m.files.find(f=>f.path===path);if(!file||s&&!sameFile(file,s.manifest.files.find(f=>f.path===path)))throw invalid();
 const r=s?await(await caches.open(s.key)).match(path):await network(path);
 return JSON.parse(new TextDecoder().decode(await checked(r,file)));
}
