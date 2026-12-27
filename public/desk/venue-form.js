import {esc} from "./views.js";

const option=(value,label,selected=false)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
const official=v=>v.sourceStatus!=="USER_REGISTERED";
const label=v=>v.name+(v.active===false?" · 비활성":"");
const address=v=>[v.address,...[v.postalCode,v.city].filter(x=>x&&!v.address?.includes(x))].filter(Boolean).join(", ");
const selectRooms=(d,vid,rid)=>(d.rooms||[]).filter(r=>r.venueId===vid&&(r.active||r.id===rid));
const detailsList=rows=>'<dl class="venue-facts">'+rows.filter(([,v])=>v!==null&&v!==undefined&&v!=="").map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join("")+'</dl>';
function roomOptions(d,vid,rid){
 return option("","상영관 미지정",!rid)+selectRooms(d,vid,rid).map(r=>option(r.id,label(r),r.id===rid)).join("");
}
export function venueFacts(d,vid,rid){
 const venue=(d.venues||[]).find(v=>v.id===vid);
 if(!venue)return "";
 const room=(d.rooms||[]).find(r=>r.id===rid&&r.venueId===vid);
 return detailsList([["주소",address(venue)],["출입구",venue.entrance],["층 / 위치",venue.floor],
   ["좌석 수",room?.seats==null?"":room.seats+"석"],["시설 유형",room?.type],["상영관 안내",room?.notes],["극장 메모",venue.notes]]);
}
export function venueFields(s,event,field){
 const d=s.data,vid=event.venueId||"",rid=event.roomId||"",selected=(d.venues||[]).some(v=>v.id===vid);
 const venues=(d.venues||[]).filter(v=>v.active||v.id===vid);
 return '<label class="field">극장명 / 장소 *<select name="venueId">'+option("","직접 입력",!selected)+
   venues.map(v=>option(v.id,label(v)+(official(v)?"":" · 사용자 등록"),v.id===vid)).join("")+
   (d.access.admin?option("+","새 극장 등록…"):"")+'</select></label>'+
   '<label class="field" data-master-room '+(!selected?"hidden":"")+'>상영관<select name="roomId">'+roomOptions(d,vid,rid)+'</select></label>'+
   '<div data-manual-place '+(selected?"hidden":"")+'>'+field("극장명 직접 입력","venue",event.venue,"text",{req:!selected})+'</div>'+
   '<div data-manual-place '+(selected?"hidden":"")+'>'+field("상영관 직접 입력","auditorium",event.auditorium)+'</div>'+
   '<section class="wide venue-metadata" aria-live="polite">'+venueFacts(d,vid,rid)+'</section>';
}
export function updateVenueFields(editor,d,old,changedVenue){
 const f=editor.elements,vid=f.venueId.value,venue=(d.venues||[]).find(v=>v.id===vid);
 if(changedVenue){
   if(!editor.dataset.lastVenue){
     editor.dataset.manualVenue=f.venue.value;editor.dataset.manualRoom=f.auditorium.value;editor.dataset.manualPoint=f.venueCoords.value;
   }
   f.roomId.innerHTML=roomOptions(d,vid,old?.venueId===vid?old.roomId:"");
 }
 const room=(d.rooms||[]).find(r=>r.id===f.roomId.value&&r.venueId===vid);
 if(venue){
   f.venue.value=old?.venueId===vid?old.venue:venue.name;
   const retainOriginal=old?.venueId===vid&&(old.roomId||"")===(room?.id||"");
   f.auditorium.value=retainOriginal?(old.auditorium||""):(room?.name||"");
   if(old?.venueId===vid&&!old.roomId&&old.auditorium)f.roomId.options[0].textContent="기존 입력 유지 · "+old.auditorium;
   f.venueCoords.value=(venue.point||[]).join(", ");
 }else if(changedVenue){
   f.venue.value=editor.dataset.manualVenue||"";f.auditorium.value=editor.dataset.manualRoom||"";
   f.venueCoords.value=editor.dataset.manualPoint||"";
 }
 for(const wrap of editor.querySelectorAll("[data-manual-place]"))wrap.hidden=!!venue;
 editor.querySelector("[data-master-room]").hidden=!venue;
 editor.querySelector(".place-coordinate").hidden=!!venue;
 f.venue.required=!venue;
 editor.querySelector(".venue-metadata").innerHTML=venue?venueFacts(d,vid,room?.id)+'<button type="button" data-action="master-map" data-venue="'+esc(vid)+'" data-room="'+esc(room?.id||"")+'">지도 위치 보기</button>':"";
 editor.dataset.lastVenue=vid;
}
const screenSource="https://www.efm-berlinale.de/en/screenings/film-entry/film-entry.html";
export function venueDirectory(s){
 const venues=s.data.venues||[];
 if(!["online","offline"].includes(s.mode))return "";
 return '<details class="panel venue-directory"><summary>극장 · 상영관 안내</summary><div class="venue-directory-body">'+
 venues.filter(v=>v.active||s.data.access.admin).map(v=>{
   const rooms=(s.data.rooms||[]).filter(r=>r.venueId===v.id&&(r.active||s.data.access.admin));
   return '<details class="venue-entry"><summary>'+esc(label(v))+' <small>'+esc(official(v)?"EFM 시설":"사용자 등록")+' · '+rooms.length+'개 관</small></summary>'+
    venueFacts(s.data,v.id)+
    '<div class="actions"><button type="button" data-action="master-map" data-venue="'+esc(v.id)+'">지도 · 내 위치</button>'+
    (s.mode==="online"&&s.data.access.admin?'<button type="button" data-action="manage-venue" data-venue="'+esc(v.id)+'">극장 관리</button><button type="button" data-action="add-room" data-venue="'+esc(v.id)+'">상영관 추가</button>':"")+'</div>'+
    '<ul class="venue-room-list">'+rooms.map(r=>'<li><span>'+esc(label(r))+' · '+esc(r.type)+(r.seats==null?"":" · "+esc(r.seats)+"석")+'</span>'+
      (s.mode==="online"&&s.data.access.admin?'<button type="button" data-action="manage-room" data-room="'+esc(r.id)+'">관리</button>':"")+'</li>').join("")+'</ul></details>';
 }).join("")+
 (s.mode==="online"&&s.data.access.admin?'<button type="button" data-action="manage-venue">신규 극장 등록</button>':"")+
 '<p class="meta">공식 시설 목록 기준 2026.12.03 · 2027년 작품별 배정 확인 전<br>CinemaxX는 시설 설명에 18개, 좌석표와 요금표에 1–19관으로 표기됩니다.</p>'+
 (s.mode==="online"?'<div class="actions"><a class="btn" href="'+screenSource+'" target="_blank" rel="noopener noreferrer">공식 일정 확인</a><button type="button" data-action="venue-reload">극장 목록 새로고침</button></div>':"")+
 '<p class="meta">공식 일정표 재검토 예정 · 2027.01.29</p></div></details>';
}
const control=(label,name,value="",type="text",extra="")=>'<label class="field">'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value??"")+'" '+extra+'></label>';
const category=(name,current,disabled="")=>'<label class="field">상영관 유형<select name="'+name+'" '+disabled+'>'+["CINEMA","STUDIO"].map(t=>option(t,t,t===current)).join("")+'</select></label>';
let dialog;
export function closeVenueDialog(){dialog?.close();}
export function editVenueMaster({kind,record,parent,onSaved}){
 closeVenueDialog();
 const isVenue=kind==="venue",editing=!!record,locked=editing&&official(record);
 const v=record||{},ro=locked?"readonly":"",req=locked?"readonly":"required";
 dialog=document.createElement("dialog");
 const active=editing?'<label class="field"><span><input type="checkbox" name="active" '+(v.active?"checked":"")+'> 선택 목록에서 활성화</span></label>':"";
 const firstRoom=isVenue&&!editing?'<fieldset class="wide"><legend>첫 상영관 (선택)</legend><div class="fields">'+control("상영관명 또는 번호","firstName","","text",'maxlength="160"')+
   category("firstType","CINEMA")+control("좌석 수","firstSeats","","number",'min="1" max="100000"')+'</div></fieldset>':"";
 const fields=isVenue?control("극장명 *","name",v.name,"text",req+' maxlength="240"')+control("도로명 주소","address",v.address,"text",ro)+
   control("우편번호","postalCode",v.postalCode,"text",ro)+control("도시","city",v.city??"Berlin","text",ro)+control("국가","country",v.country??"Germany","text",ro)+
   control("출입구","entrance",v.entrance,"text",ro)+control("건물 / 층수","floor",v.floor,"text",ro)+control("위도, 경도","point",v.point?.join(", "),"text",ro+' placeholder="위도, 경도"'):
   control("상영관명 또는 번호 *","name",v.name,"text",req+' maxlength="160"')+control("상영관 번호","number",v.number,"number",ro+' min="1" max="9999"')+
   category("type",v.type||"CINEMA",locked?"disabled":"")+control("좌석 수","seats",v.seats,"number",ro+' min="1" max="100000"');
 dialog.className="venue-master-dialog";dialog.setAttribute("aria-labelledby","master-dialog-title");
 dialog.innerHTML='<form><h2 id="master-dialog-title">'+(editing?"":"신규 ")+(isVenue?"극장":"상영관")+(editing?" 관리":" 등록")+'</h2>'+
   (parent?'<p class="meta">'+esc(parent.name)+'</p>':"")+'<div class="fields">'+fields+
   control("메모","notes",v.notes,"text",'maxlength="1000"')+active+firstRoom+'</div><p role="alert"></p>'+
   '<div class="actions"><button type="button" class="primary" data-master-save>저장</button><button type="button" data-master-close>닫기</button></div></form>';
 const node=dialog,form=node.querySelector("form"),id=v.id||crypto.randomUUID(),roomId=crypto.randomUUID();
 document.body.append(node);node.showModal();
 node.addEventListener("close",()=>{node.remove();if(dialog===node)dialog=null;},{once:true});
 form.onsubmit=e=>e.preventDefault();
 form.querySelector("[data-master-close]").onclick=()=>node.close();
 form.querySelector("[data-master-save]").onclick=async()=>{
   if(!form.reportValidity())return;
   const fd=new FormData(form),val=k=>String(fd.get(k)||"").trim(),body={notes:val("notes"),active:editing?fd.has("active"):true};
   try{
     if(!locked){
       body.name=val("name");
       if(isVenue){
         for(const key of ["address","postalCode","city","country","entrance","floor"])body[key]=val(key);
         const point=val("point");body.point=null;
         if(point){
           const raw=point.split(",").map(x=>x.trim()),coords=raw.map(Number);
           if(raw.length!==2||raw.some(x=>!x)||coords.some((x,i)=>!Number.isFinite(x)||Math.abs(x)>(i?180:90)))throw Error("지도 위치에 유효한 위도와 경도를 입력하세요.");
           body.point=coords;
         }
         if(!editing&&val("firstSeats")&&!val("firstName"))throw Error("좌석 수를 저장하려면 상영관명을 입력하세요.");
         if(!editing&&val("firstName"))body.firstRoom={id:roomId,name:val("firstName"),type:val("firstType"),seats:val("firstSeats")?Number(val("firstSeats")):null};
       }else Object.assign(body,{venueId:v.venueId||parent.id,seats:val("seats")?Number(val("seats")):null,number:val("number"),type:val("type")});
     }
     form.querySelector("[data-master-save]").disabled=true;
     const response=await fetch("/api/desk?venueMaster=1",{method:"POST",credentials:"same-origin",redirect:"error",headers:{"content-type":"application/json"},
       body:JSON.stringify({kind,id,version:v.version||0,body}),signal:AbortSignal.timeout(15000)});
     const result=await response.json();
     if(!response.ok)throw Error(result.error||"극장 정보를 저장하지 못했습니다.");
     if(!node.isConnected)return;
     node.close();await onSaved(id,body.firstRoom?.id);
   }catch(err){node.querySelector('[role="alert"]').textContent=err.message;form.querySelector("[data-master-save]").disabled=false;}
 };
}
