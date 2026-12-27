const encoder=new TextEncoder(),decoder=new TextDecoder();
const base64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
const bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
const fail=(message,status)=>Object.assign(new Error(message),{status});
async function keyFrom(secret){
 if(!secret)throw fail("영상 로그인 보관함을 열 수 없습니다.",503);
 return crypto.subtle.importKey("raw",bytes(secret),"AES-GCM",false,["encrypt","decrypt"]);
}
const params=(id,slot,iv)=>({name:"AES-GCM",iv,additionalData:encoder.encode("EFM:v1:"+id+":"+slot)});
export async function openSecret(box,id,slot,secret){
 const key=await keyFrom(secret);
 const plain=await crypto.subtle.decrypt(params(id,slot,bytes(box.iv)),key,bytes(box.cipher));
 return JSON.parse(decoder.decode(plain));
}
export async function openLogin(box,id,slot,secret){
 return box?openSecret(box,id,slot,secret):{user:"",password:""};
}
export async function sealSecret(value,id,slot,secret){
 const iv=crypto.getRandomValues(new Uint8Array(12)),key=await keyFrom(secret);
 const cipher=await crypto.subtle.encrypt(params(id,slot,iv),key,encoder.encode(JSON.stringify(value)));
 return {iv:base64(iv),cipher:base64(cipher)};
}
export async function updateLogins(previous={},patch={},id,secret){
 const result={...previous};
 for(const slot of ["screener","promo"]){
   const data=patch?.[slot];if(!data)continue;
   if(data.clear===true){delete result[slot];continue;}
   for(const name of ["user","password"])if(data[name]!==undefined&&(typeof data[name]!=="string"||data[name].length>512))throw fail("영상 아이디와 패스워드는 각각 512자까지 입력할 수 있습니다.",422);
   if(!data.user&&!data.password)continue;
   const old=await openLogin(previous[slot],id,slot,secret);
   const plain={user:data.user||old.user,password:data.password||old.password};
   result[slot]=await sealSecret(plain,id,slot,secret);
 }
 return result;
}
