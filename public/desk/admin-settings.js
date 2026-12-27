import {viewerManagement,hydrateViewerManagement} from "./viewer-management.js";
export function adminSettings(s){
 if(s.mode!=="online"||!s.data.access?.admin)return "";
 return '<section class="panel"><h2>관리자 운영 설정</h2><form id="admin-settings"><p role="status" aria-live="polite">설정을 불러오는 중…</p></form></section>'+viewerManagement();
}
async function request(options){
 const response=await fetch("/api/desk?settings=admin",{cache:"no-store",credentials:"same-origin",...options});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||"운영 설정을 확인할 수 없습니다.");
 return result;
}
export async function hydrateAdminSettings(){
 const form=document.querySelector("#admin-settings");if(!form)return;
 let revision=0;
 function paint(cfg){
   if(!form.isConnected)return;
   revision=cfg.revision;
   form.innerHTML='<div class="fields"><label class="field">스크리닝 담당자 이메일<input name="adminEmail" type="email"></label>'+
    '<label class="field">미팅 담당자 이메일<input name="meetingEmail" type="email"><small class="meta"></small></label>'+
    '<label><input name="review" type="checkbox"> 작품 등록 시 관심 상태·한국 판권 입력</label>'+
    '<label class="field">메모 Gmail 발송<select name="mailAction"><option value="keep">현재 설정 유지</option><option value="replace">발신 계정 연결 또는 변경</option><option value="clear">발신 연결 해제</option></select><small data-mail-state></small></label>'+
    '<label class="field" hidden>발신 Google 이메일<input name="mailSender" type="email"></label><label class="field" hidden>Google 앱 비밀번호<input name="mailPassword" type="password" autocomplete="new-password"><small>Google 계정의 2단계 인증에서 발급한 앱 비밀번호 16자리를 입력하세요.</small></label>'+
    '<label class="field">TMDB 작품 조회<select name="tokenAction"><option value="keep">현재 설정 유지</option><option value="default">서버 기본 토큰 사용</option><option value="replace">새 읽기 토큰 등록</option><option value="none">공개 카탈로그로만 조회</option></select><small data-token-state class="meta"></small></label>'+
    '<label class="field" hidden>새 TMDB 읽기 토큰<input name="token" type="password" autocomplete="new-password"></label></div>'+
    '<div class="actions"><button class="primary" type="button" data-admin-save>운영 설정 저장</button><button type="button" data-admin-reload>다시 불러오기</button></div><p role="status" aria-live="polite"></p>';
   const f=form.elements;
   for(const k of ["review"])f[k].checked=cfg[k];
   f.mailSender.value=cfg.mailSender||"";form.querySelector("[data-mail-state]").textContent=cfg.mailReady?"발신 계정 등록됨 · "+cfg.mailSender:"발신 계정 연결 필요";
   f.mailAction.querySelector('[value="replace"]').disabled=!cfg.canStoreToken;
   f.adminEmail.value=cfg.adminEmail;f.meetingEmail.value=cfg.meetingEmail;
   f.meetingEmail.nextElementSibling.textContent="메모 알림을 사용할 때 입력하세요.";
   f.tokenAction.querySelector('[value="replace"]').disabled=!cfg.canStoreToken;
   form.querySelector("[data-token-state]").textContent=cfg.tokenMode==="custom"?"등록한 읽기 토큰 사용 중":cfg.tokenMode==="default"&&cfg.platformToken?"서버 기본 토큰 사용 중":"공개 카탈로그 사용 중";
   form.dataset.adminDirty="false";
 }
 async function reload(){
   try{paint(await request());}catch(error){form.querySelector('[role="status"]').textContent=error.message;}
 }
 form.addEventListener("input",()=>{form.dataset.adminDirty="true";});
 form.addEventListener("change",()=>{
   form.dataset.adminDirty="true";
   const f=form.elements;f.token.parentElement.hidden=f.tokenAction.value!=="replace";
   for(const input of [f.mailSender,f.mailPassword]){input.parentElement.hidden=f.mailAction.value!=="replace";input.required=!input.parentElement.hidden;}
   if(!f.mailPassword.required)f.mailPassword.value="";
   f.token.required=!f.token.parentElement.hidden;
   if(!f.token.required)f.token.value="";
 });
 form.addEventListener("submit",e=>e.preventDefault());
 form.addEventListener("click",async e=>{
   if(e.target.closest("[data-admin-reload]"))return reload();
   if(!e.target.closest("[data-admin-save]")||!form.reportValidity())return;
   const f=form.elements, data={revision,mailAction:f.mailAction.value,mailSender:f.mailSender.value,mailPassword:f.mailPassword.value,adminEmail:f.adminEmail.value,meetingEmail:f.meetingEmail.value,tokenAction:f.tokenAction.value,token:f.token.value};
   for(const k of ["review"])data[k]=f[k].checked;
   for(const input of f)input.disabled=true;
   try{
     const cfg=await request({method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
     paint(cfg);form.querySelector('[role="status"]').textContent="운영 설정을 저장했습니다.";
     document.dispatchEvent(new Event("desk-settings-saved"));
   }catch(error){for(const input of f)input.disabled=false;form.querySelector('[role="status"]').textContent=error.message;}
 });
 await Promise.all([reload(), hydrateViewerManagement()]);
}
