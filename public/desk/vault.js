const encoder=new TextEncoder(),decoder=new TextDecoder();
const random=n=>crypto.getRandomValues(new Uint8Array(n));
export const lifetime=7*24*60*60*1000;
const attempts=5;
function database(){
 return new Promise((resolve,reject)=>{const r=indexedDB.open("efm-desk-2027-private-v1",1);r.onupgradeneeded=()=>r.result.createObjectStore("vault");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
}
async function update(transform,mode="readwrite"){
 const db=await database();
 try{return await new Promise((resolve,reject)=>{const tx=db.transaction("vault",mode),store=tx.objectStore("vault"),r=store.get("active");let out,error;
 r.onsuccess=()=>{try{const action=transform(r.result);out=action.value;if(action.remove)store.delete("active");else if(action.put)store.put(action.put,"active");}catch(e){error=e;tx.abort();}};
 tx.oncomplete=()=>resolve(out);tx.onabort=()=>reject(error||tx.error||Error("로컬 저장을 완료하지 못했습니다."));tx.onerror=()=>{};});}finally{db.close();}
}
const only=(r,names)=>Object.fromEntries(names.filter(k=>Object.hasOwn(r,k)).map(k=>[k,r[k]]));
export function projection(d){
 if(!d||!Array.isArray(d.films)||!Array.isArray(d.events)||!Array.isArray(d.companies)||!d.profile)throw Error("저장할 자료가 완전하지 않습니다.");
 return {profile:d.profile,role:d.role,access:{},review:false,
 personal:(d.personal||[]).map(r=>only(r,["event","notes"])),
 venues:(d.venues||[]).map(r=>only(r,["id","name","aliases","country","city","postalCode","address","entrance","floor","point","pointSource","sourceUrl","checkedAt","sourceStatus","operationStatus","offlineMapStatus","active","notes"])),
 rooms:(d.rooms||[]).map(r=>only(r,["id","venueId","name","number","type","seats","sourceStatus","operationStatus","notes","active"])),
 companies:d.companies.map(r=>only(r,["id","name"])),films:d.films.map(r=>only(r,["id","title","year","country","genre","runtime","company"])),
 events:d.events.map(r=>{
   const fields=["id","kind","start","end","venue","company","primaryFilm","filmIds","manualTitle","meetingTitle","venuePoint","auditorium","venueId","roomId","venueMatchStatus","cancelled"];
   if(r.kind==="meeting")fields.push("booth","venueNotes","contact");
   if(r.kind==="screening")fields.push("rsvpApplied","rsvpRegistered");
   return only(r,fields);
 })};
}
export function checkPin(pin){if(typeof pin!=="string"||pin.length<8||pin.length>12||/[^0-9]/.test(pin))throw Error("PIN은 숫자 8–12자리(0–9)입니다. 공백 없이 입력하세요.");}
export async function derive(pin,device,salt){
 checkPin(pin);
 const secret=await crypto.subtle.sign("HMAC",device,encoder.encode(pin));
 const base=await crypto.subtle.importKey("raw",secret,"PBKDF2",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",iterations:600000,salt},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function seal(data,key,profile){
 const iv=random(12),cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(profile)},key,encoder.encode(JSON.stringify(projection(data))));
 return {iv,cipher};
}
export async function unseal(row,key){
 return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:row.iv,additionalData:encoder.encode(row.profile)},key,row.cipher)));
}
export const info=()=>update(r=>({value:r?only(r,["profile","revision","saved","expires","fails"]):null}),"readonly");
export const wipe=()=>update(()=>({remove:true}));
export async function isolate(profile){return update(r=>r&&r.profile!==profile?{remove:true,value:true}:{value:false});}
export async function enroll(d,pin,valid=()=>true){
 checkPin(pin);const salt=random(16),device=await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]),key=await derive(pin,device,salt),packed=await seal(d,key,d.profile),revision=crypto.randomUUID(),saved=Date.now();
 await update(r=>{if(r||!valid())throw Error("기기 저장 상태가 바뀌었습니다. 다시 확인하세요.");return {put:{profile:d.profile,revision,saved,expires:saved+lifetime,fails:0,salt,device,...packed}};});return {key,revision,profile:d.profile};
}
export async function unlock(pin,profile){
 checkPin(pin);
 const ticket=crypto.randomUUID();
 const row=await update(r=>{
  if(!r||profile&&r.profile!==profile)throw Error("이 사용자의 저장 자료가 없습니다.");
  if(r.expires<=Date.now()||r.fails>=attempts)return {remove:true,value:null};
  return {put:{...r,ticket,fails:r.fails+1},value:r};
 });
 if(!row)throw Error("저장이 만료되었거나 시도 한도에 도달했습니다. 온라인에서 다시 저장하세요.");
 let key,data;
 try{key=await derive(pin,row.device,row.salt);data=await unseal(row,key);}catch{
  await update(r=>r?.ticket===ticket&&r.fails>=attempts?{remove:true}:{});
  throw Error("PIN을 확인하세요. 5회 실패하면 이 기기의 저장본이 삭제됩니다.");
 }
 await update(r=>{if(!r||r.ticket!==ticket||r.revision!==row.revision||r.expires<=Date.now())throw Error("저장 상태가 변경되었습니다. 다시 열어주세요.");return {put:{...r,ticket:null,fails:0}};});
 return {data,key,revision:row.revision,profile:row.profile};
}
export async function refresh(d,ctx,valid=()=>true){
 if(ctx.profile!==d.profile)throw Error("다른 사용자 자료입니다.");
 const packed=await seal(d,ctx.key,d.profile),saved=Date.now(),revision=crypto.randomUUID();
 await update(r=>{if(!r||r.revision!==ctx.revision||r.profile!==d.profile||!valid())throw Error("이 기기의 저장 권한을 다시 확인하세요.");return {put:{...r,...packed,revision,saved,expires:saved+lifetime,ticket:null}};});
 return {...ctx,revision};
}
