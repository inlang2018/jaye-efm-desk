const dialog=()=>document.querySelector("#media-dialog");
export function closeMedia(){const el=dialog();if(el?.open)el.close();el?.querySelector(".media-content")?.replaceChildren();}
export function trailerSource(value){
 let url;try{url=new URL(value);}catch{return null;}
 if(url.protocol!=="https:"||url.username||url.password)return null;
 const host=url.hostname,parts=url.pathname.split("/").filter(Boolean);
 if(["youtu.be","youtube.com","www.youtube.com","m.youtube.com","www.youtube-nocookie.com"].includes(host)){
   const id=host==="youtu.be"?parts[0]:parts[0]==="watch"?url.searchParams.get("v"):["shorts","live","embed"].includes(parts[0])?parts[1]:"";
   return /^[\w-]{11}$/.test(id||"")?{type:"frame",src:"https://www.youtube-nocookie.com/embed/"+id+"?playsinline=1"}:null;
 }
 if(["vimeo.com","www.vimeo.com","player.vimeo.com"].includes(host)){
   const idx=parts.findIndex(p=>/^\d+$/.test(p)),id=parts[idx];if(!id)return null;
   const hash=url.searchParams.get("h")||parts[idx+1]||"";
   const src=new URL("https://player.vimeo.com/video/"+id);src.searchParams.set("dnt","1");
   if(hash&&/^[\da-zA-Z]+$/.test(hash))src.searchParams.set("h",hash);
   return {type:"frame",src:src.href};
 }
 return {type:"video",src:url.href};
}
export function showTrailer(film){
 if(!film?.trailer)return;
 const el=dialog(),content=el.querySelector(".media-content");content.replaceChildren();
 el.querySelector("h2").textContent=film.title+" · 예고편";
 const source=trailerSource(film.trailer),msg=document.createElement("p");
 const original=document.createElement("a");original.className="btn";original.href=film.trailer;original.target="_blank";original.rel="noopener noreferrer";original.textContent="원본에서 열기";
 const actions=document.createElement("div");actions.className="actions";actions.append(original);
 if(source){
   const player=document.createElement(source.type==="frame"?"iframe":"video");player.className="trailer-player";
   if(source.type==="frame"){player.title=film.title+" 예고편";player.referrerPolicy="strict-origin-when-cross-origin";player.allow="fullscreen; encrypted-media; picture-in-picture";player.allowFullscreen=true;}
   else{player.controls=true;player.playsInline=true;player.preload="metadata";player.addEventListener("error",()=>{msg.textContent="이 형식은 기기에서 재생할 수 없습니다. 원본 링크에서 열어 주세요.";});}
   player.src=source.src;content.append(player);
 }else msg.textContent="이 링크는 원본에서 열어 주세요.";
 msg.setAttribute("role","status");content.append(msg,actions);el.showModal();
}
export async function showMediaLogin(film,slot){
 if(!film?.mediaAvailable?.[slot])return;
 const el=dialog(),content=el.querySelector(".media-content");
 el.querySelector("h2").textContent=(slot==="promo"?"프로모":"스크리너")+" 로그인 정보";
 const status=document.createElement("p");status.textContent="불러오는 중…";content.replaceChildren(status);el.showModal();
 try{
   const url="/api/desk?"+new URLSearchParams({mediaLogin:film.id,slot});
   const r=await fetch(url,{cache:"no-store",credentials:"same-origin",redirect:"error",signal:AbortSignal.timeout(9000)});
   const data=await r.json();if(!r.ok)throw Error(data.error||"로그인 정보를 불러오지 못했습니다.");
   if(!status.isConnected||!el.open)return;
   content.replaceChildren();
   for(const [name,value] of [["아이디",data.user],["패스워드",data.password]]){
     const label=document.createElement("label");label.className="field";label.textContent=name;
     const input=document.createElement("input");input.readOnly=true;input.type=name==="패스워드"?"password":"text";input.value=value;label.append(input);content.append(label);
     if(name==="패스워드"&&value){const toggle=document.createElement("button");toggle.type="button";toggle.textContent="패스워드 표시";toggle.onclick=()=>{input.type=input.type==="password"?"text":"password";toggle.textContent=input.type==="password"?"패스워드 표시":"패스워드 숨기기";};content.append(toggle);}
   }
 }catch(e){if(status.isConnected)status.textContent=e.message;}
}
export function extraLinkField(value=""){
 const row=document.createElement("div");row.className="extra-link-row";
 const input=document.createElement("input");input.name="extraLink";input.type="url";input.maxLength=1800;input.value=value;input.placeholder="https://";input.setAttribute("aria-label","기타 링크");
 const remove=document.createElement("button");remove.type="button";remove.dataset.action="remove-extra-link";remove.textContent="삭제";row.append(input,remove);return row;
}
