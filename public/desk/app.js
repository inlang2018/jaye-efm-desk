import {companyPage,initIntegration,integrationPayload} from "./integration.js";
import {activeRelease} from "./release.js";
import {createScheduleAlerts} from "./alerts.js";
import {changeNotificationSetting} from "./notification-settings.js";
import {mountOfflineMap} from "./map11-ui.js";
import {closeVenueDialog,editVenueMaster,updateVenueFields} from "./venue-form.js";
import {preferences,setPreference,reduceMotion} from "./preferences.js";
import {hydrateAdminSettings} from "./admin-settings.js";
import {captureSelection,animateSelection} from "./selection.js";
import {openRadarPicker} from "./radar.js";
import {closeMedia,showTrailer,showMediaLogin,extraLinkField} from "./media.js";
import {closeMap,showMap} from "./venue-map.js";
import {posterError,chrome,home,settings,list,detail,form,link,title,esc,roleName,empty,canCreate} from "./views.js";
import {readWorkbook,previewSheet,importView} from "./excel.js";
import {catalogLookup} from "./catalog.js";
import * as vault from "./vault.js";
const blank=()=>({access:{},companies:[],films:[],events:[],personal:[]});
const openingDate="2027-02-09";
const s={mode:"loading",data:blank(),date:openingDate,get zone(){return preferences.zone;},search:"",refreshing:false};
const main=document.querySelector("main");
document.addEventListener("error",posterError,true);
if(!location.hash&&preferences.startup!=="home")history.replaceState(history.state,"","#"+preferences.startup);
const route=()=>location.hash.slice(1).split("/").filter(Boolean);
const go=path=>{if(location.hash==="#"+path)render();else location.hash=path;};
let epoch=0,context=null,meta=null,busy=false,requestDraft=null,flashTimer,swReady=false,lockedAt=0;
let workbookState=null;
let listOrigin=null,deleteIntent=null;
let closeMapPage=null,closeMapOverlay=null;
let alertDialog=null;
function openAlertDetail(event){
 alertDialog?.close();
 const dialog=document.createElement("dialog");
 dialog.setAttribute("aria-label","일정 상세 정보");
 const body=document.createElement("section");
 body.innerHTML=detail(s,event.kind,event.id);
 body.querySelectorAll("button,a,.actions").forEach(node=>node.remove());
 const close=document.createElement("button");close.textContent="닫기";close.onclick=()=>dialog.close();
 dialog.append(body,close);document.body.append(dialog);alertDialog=dialog;
 dialog.addEventListener("close",()=>{dialog.remove();if(alertDialog===dialog)alertDialog=null;},{once:true});
 dialog.showModal();
}
const alerts=createScheduleAlerts({detail:openAlertDetail,map:openNavigationMap});
function clearNavigationMaps(){
 closeMapPage?.();closeMapPage=null;closeMapOverlay?.();closeMapOverlay=null;
}
function openNavigationMap(event){
 closeMapOverlay?.();
 const dialog=document.createElement("dialog");dialog.className="m11-root m11-overlay";
 dialog.setAttribute("aria-label","오프라인 장소 지도");document.body.append(dialog);dialog.showModal();
 const close=()=>dialog.close();
 const cleanup=mountOfflineMap(dialog,{data:s.data,event,onClose:close,onDetail:()=>{
  close();showMap(event,{venues:s.data.venues,rooms:s.data.rooms,shellVersion:SHELL_VERSION,online:s.mode==="online",canEdit:s.mode==="online"&&event.canEdit,onSaved:()=>load({force:true})});
 }});
 const dismiss=()=>{cleanup();if(dialog.open)dialog.close();dialog.remove();if(closeMapOverlay===dismiss)closeMapOverlay=null;};
 dialog.addEventListener("close",dismiss,{once:true});closeMapOverlay=dismiss;
}
window.addEventListener("pagehide",clearNavigationMaps);
const deleteDialog=document.querySelector("#delete-dialog");
function closeDelete(){deleteIntent=null;if(deleteDialog.open)deleteDialog.close();}
function promptDelete(button){
 const [kind,id]=route();
 const row=kind==="film"?s.data.films.find(f=>f.id===id):s.data.events.find(e=>e.kind===kind&&e.id===id);
 if(!row||s.mode!=="online"||!(s.data.access[kind]||row.canEdit))return;
 deleteIntent={profile:s.data.profile,back:s.returnTo?.path||kind,input:{kind,id,version:Number(button.dataset.version),requestId:crypto.randomUUID(),action:"delete",body:{}}};
 deleteDialog.querySelector("h2").textContent="‘"+(main.querySelector("h1")?.textContent||"항목")+"’ 삭제";
 const related=kind==="film"?s.data.events.filter(e=>e.filmIds.includes(id)):[];
 if(related.length){deleteIntent=null;flash("연결된 일정 "+related.length+"건을 먼저 확인하고 연결을 해제하세요.");return;}
 const explanation=kind==="screening"?"이 스크리닝과 연결된 관람 기록을 함께 삭제합니다.":kind==="meeting"?"이 미팅과 상담 메모를 삭제합니다.":related.length?"연결된 일정 "+related.length+"건은 유지합니다. 스크리닝에는 작품명이 남고 미팅에서는 이 작품의 연결만 해제됩니다.":"필름 리스트에서 이 작품을 삭제합니다.";
 deleteDialog.querySelector("#delete-message").textContent=explanation;
 deleteDialog.querySelector("#delete-error").textContent="";
 deleteDialog.showModal();
}
async function applyDelete(){
 const intent=deleteIntent;if(!intent||busy||s.mode!=="online"||s.data.profile!==intent.profile)return;
 busy=true;for(const button of deleteDialog.querySelectorAll("button"))button.disabled=true;
 try{
   const r=await fetch("/api/desk",{method:"POST",credentials:"same-origin",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify(intent.input),signal:AbortSignal.timeout(15000)});
   if([401,403].includes(r.status)){closeDelete();await unavailable(r.status);return;}
   const result=await r.json();if(!r.ok)throw Error(result.error||"삭제하지 못했습니다.");
   if(deleteIntent!==intent)return;
   closeDelete();await load({force:true});if(s.mode==="online"){go(intent.back);flash("삭제했습니다.");}
 }catch(err){deleteDialog.querySelector("#delete-error").textContent=err.message||"연결을 확인한 뒤 다시 시도하세요.";}
 finally{busy=false;for(const button of deleteDialog.querySelectorAll("button"))button.disabled=false;}
}
deleteDialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();else deleteIntent=null;});
const channel=typeof BroadcastChannel!=="undefined"?new BroadcastChannel("efm-desk-2027-lock"):null;
function flash(t){const n=document.querySelector("#notice");n.textContent=t;clearTimeout(flashTimer);flashTimer=setTimeout(()=>n.textContent="",4500);}
function clear(mode){alerts.update(null);alertDialog?.close();clearNavigationMaps();closeVenueDialog();closeMap();closeMedia();closeDelete();epoch++;context=null;s.data=blank();s.mode=mode;requestDraft=null;workbookState=null;s.search="";s.returnTo=null;listOrigin=null;lockedAt=0;}
async function getMeta(){try{meta=await vault.info();}catch{meta=null;}}
function pinPage(){
 const online=s.mode==="online",opened=s.mode==="offline";const state=opened?"저장 자료 열람 중":online?"이 기기의 오프라인 보관함":"로컬 PIN 열람";
 const desc=meta?"마지막 저장 "+new Date(meta.saved).toLocaleString("ko-KR"):"이 기기에 저장한 자료가 없습니다.";
 const pinForm=(id,label,confirm=false)=>{
   const attrs='type="password" inputmode="numeric" pattern="[0-9]{8,12}" minlength="8" autocomplete="'+(confirm?"new-password":"current-password")+'" aria-describedby="pin-help pin-error" required';
   return '<form id="'+id+'" novalidate><p id="pin-help">숫자 8–12자리(0–9)를 공백 없이 입력하세요.</p>'+
     '<label class="field">기기 PIN<input '+attrs+' name="pin"></label>'+
     (confirm?'<label class="field">PIN 확인<input '+attrs+' name="confirm"></label>':'')+
     '<p role="alert" id="pin-error"></p><button class="primary">'+label+'</button></form>';
 };
 let controls="";
 if(online){controls+=!meta?pinForm("enroll","자료 저장",true):context?'<button data-action="refresh-vault">저장 자료 갱신</button>':pinForm("open-vault","PIN 확인 및 저장 자료 갱신");}
 else if(meta&&!opened)controls+=pinForm("open-vault","저장 자료 열기");
 if(opened)controls+='<button data-action="lock">다시 잠그기</button>';
 if(meta)controls+='<div class="actions"><button data-action="remove">기기 저장본 삭제</button></div>';
 return title("OFFLINE / PIN","오프라인 보관함")+'<div class="panel lockbox"><h2>'+state+'</h2><p class="meta">'+esc(desc)+'</p><p class="notice">작품 기본 정보, 일정, 극장·상영관 안내 및 나의 관람 메모를 열람할 수 있습니다. 보관 기간은 마지막 저장 후 7일입니다. PIN 5회 실패 시 기기 저장본을 삭제합니다.</p>'+controls+'<div class="actions"><button data-action="connect">온라인 다시 확인</button>'+(online?'<button data-action="logout">로그아웃</button>':'<a class="btn" target="_top" href="/login">담당자 로그인</a>')+'</div>'+(s.data.qa?'<p class="meta">격리 검증 계정 · '+esc(roleName[s.data.role])+'</p>':'')+'</div>';
}
function render(){
 const selection=captureSelection();
 main.dataset.selectionPage=location.hash||"#home";
 const [raw="home",id,act]=route(),k=["home","screening","meeting","film","company","offline-map","all","pin","settings"].includes(raw)?raw:"home";
 chrome(s,k);
 closeMapPage?.();closeMapPage=null;
 if(k==="offline-map"){main.innerHTML='<div class="m11-root"></div>';closeMapPage=mountOfflineMap(main.firstElementChild,{data:s.data});}
 else if(k==="company")main.innerHTML=companyPage(s,id,act==="edit");
 else if(k==="home")main.innerHTML=home(s);
 else if(k==="pin")main.innerHTML=pinPage();
 else if(k==="settings"){main.innerHTML=settings(s);if(s.mode==="online"&&s.data.access.admin)void hydrateAdminSettings(s);}
 else if(k==="film"&&id==="radar"){location.replace("#film/new");return;}
 else if(id==="import"&&["screening","meeting","film"].includes(k))main.innerHTML=importView(s,k,workbookState?.kind===k?workbookState:null);
 else if(id==="new"||act==="edit"||act==="personal")main.innerHTML=form(s,k,id==="new"?null:id,act==="personal");
 else if(id)main.innerHTML=detail(s,k,id);
 else main.innerHTML=list(s,k);
 const editor=main.querySelector("#editor");
 initIntegration(editor,s.data,id==="new"?act:null);
 if(editor?.dataset.kind==="film"){
   const links=s.data.films.find(f=>f.id===editor.dataset.id)?.extraLinks||[];
   for(const url of links.length?links:[""])editor.querySelector("#extra-links").append(extraLinkField(url));
 }
 if(editor?.elements.venueId)updateVenueFields(editor,s.data,s.data.events.find(e=>e.id===editor.dataset.id),false);
 if(editor?.dataset.kind==="meeting")syncFilmPrices(editor);
 if(editor?.elements.contactMode)updateContactFields(editor,false);
 animateSelection(selection);
}
async function unavailable(status){
 const prior=s.mode;clear(status===403?"denied":status===401?"signedout":"unavailable");
 if(status===403){await vault.wipe().catch(()=>{});channel?.postMessage("revoke");}
 await getMeta();if(meta&&(prior==="online"||prior==="loading")&&status!==403&&route()[0]!=="offline-map")go("pin");render();
}
async function load({notify=false,force=false}={}){
 if(s.refreshing&&!force&&!notify)return;
 const run=++epoch;
 try{
  const r=await fetch("/api/desk",{cache:"no-store",credentials:"same-origin",redirect:"error",signal:AbortSignal.timeout(12000)});
  if(run!==epoch)return;
  if(!r.ok){if(notify&&s.mode==="online"&&r.status>=500){flash("서버 연결을 확인하세요. 현재 화면을 유지합니다.");return false;}if(s.mode==="offline"&&r.status!==403){if(notify)flash("서버 인증을 확인할 수 없습니다.");return;}await unavailable(r.status);if(notify)flash(r.status===401?"다시 로그인해 주세요.":r.status===403?"접근 권한을 확인해 주세요.":"새로고침하지 못했습니다. 잠시 후 다시 시도하세요.");return;}
  const data=await r.json();if(run!==epoch)return;
  vault.projection(data);const previous=s.data.profile;
  if(previous&&previous!==data.profile){clear("loading");channel?.postMessage("account-change");render();return load({force:true});}
  const removed=await vault.isolate(data.profile).catch(()=>false);if(run!==epoch)return;
  if(removed){context=null;channel?.postMessage("account-change");}
  const inEditor=!!document.querySelector("#editor, #workbook-file");const previousMode=s.mode;
  const sameSettingsAccess=previous===data.profile&&s.data.role===data.role&&s.data.access.admin===data.access.admin&&s.data.access.film===data.access.film;
  if(!data.access.film&&document.querySelector("#media-dialog input[readonly]"))closeMedia();
  restoreRefreshView(data.profile);
  s.data=data;s.mode="online";alerts.update(data);lockedAt=0;
  let failedVault=false;
  if(context&&context.profile===data.profile){
    try{context=await vault.refresh(data,context,()=>run===epoch);}
    catch{if(run===epoch){context=null;failedVault=true;}}
  }
  await getMeta();if(run!==epoch)return;
  const [section,record]=route();
  const editable=(section==="company"&&data.access.film)||data.access[section]||(section==="meeting"&&(["new","import"].includes(record)?data.access.createMeeting:data.events.some(e=>e.id===record&&e.canEdit)));
  const pinEntry=main.querySelector("#enroll,#open-vault");
  if(!force&&!removed&&section==="pin"&&previousMode==="online"&&pinEntry&&(pinEntry.id==="enroll")===!meta&&[...pinEntry.querySelectorAll("input")].some(i=>i.value||i===document.activeElement))chrome(s,section);

  else if(!removed&&section==="settings"&&previousMode==="online"&&sameSettingsAccess)chrome(s,section);
  else if(force||!inEditor||previousMode!=="online"||!editable)render();else chrome(s,section);
  if(failedVault)flash("기기 자료 저장에 실패했습니다. 마지막 정상 저장본을 유지했습니다.");
  else if(notify)flash("최신 자료를 확인했습니다.");
  return !failedVault;
 }catch{if(run!==epoch)return;if(notify&&s.mode==="online"){flash("연결을 확인하세요. 현재 입력을 유지합니다.");return false;}if(s.mode==="offline"){if(notify)flash("연결을 확인하세요.");return;}await unavailable(0);if(notify)flash("연결을 확인한 뒤 다시 시도하세요.");}
}
async function refreshVault(pin){if(!swReady)throw Error("오프라인 앱 준비를 완료한 뒤 다시 시도하세요.");
 const run=epoch,d=s.data,mode=s.mode;
 const ctx=await vault.unlock(pin,mode==="online"?d.profile:null);
 if(run!==epoch)throw Error("연결 상태가 바뀌었습니다. 다시 시도하세요.");
 if(mode==="online"){context=await vault.refresh(d,ctx,()=>run===epoch);flash("기기 저장본을 갱신했습니다.");}
 else{context=ctx;s.data=ctx.data;s.mode="offline";alerts.update(ctx.data);lockedAt=Date.now();go("home");flash("저장 자료를 읽기 전용으로 열었습니다.");}
 await getMeta();render();
}
function syncFilmPrices(form){
 const box=form.querySelector("[data-film-prices]");
 if(!box)return;
 const selected=new Set([...form.elements.filmIds.selectedOptions].map(o=>o.value));
 const stored=s.data.events.find(e=>e.id===form.dataset.id)?.filmPrices||{};
 for(const group of box.children)group.hidden=!selected.has(group.dataset.film);
 for(const option of form.elements.filmIds.selectedOptions){
   if([...box.children].some(group=>group.dataset.film===option.value))continue;
   const group=document.createElement("fieldset"),title=document.createElement("legend");
   group.className="fields panel";group.dataset.film=option.value;title.textContent=option.text;group.append(title);
   for(const [key,label] of [["asking","애스킹가"],["offer","오퍼가"],["result","작품별 상담 결과"]]){
     const wrap=document.createElement("label"),input=document.createElement("input");wrap.className="field";wrap.textContent=label;
     input.dataset.price=key;input.maxLength=key==="result"?3000:100;input.placeholder=key==="result"?"권리·조건·후속 협의":"예: USD 20,000";input.value=stored[option.value]?.[key]||"";
     wrap.append(input);group.append(wrap);
   }
   box.append(group);
 }
}
async function saveForm(f){
 if(s.mode!=="online"||!navigator.onLine)throw Error("온라인 로그인 후 저장할 수 있습니다.");
 const fd=new FormData(f),body=Object.fromEntries(fd),kind=f.dataset.kind,v=Number(f.dataset.version);
 if(f.elements.cancelled)body.cancelled=f.elements.cancelled.checked;
 if(kind==="screening"||kind==="meeting")body.filmIds=fd.getAll("filmIds").filter(Boolean);
 if(kind==="meeting"){
   const old=s.data.events.find(e=>e.id===f.dataset.id);
   if(body.filmSource==="registered"){
     if(old?.manualTitle&&!confirm("기존 직접 입력작 ‘"+old.manualTitle+"’과 해당 가격·상담 기록을 지우고 등록 작품 선택으로 저장할까요?"))return;
     body.manualTitle="";
   }else if(!body.manualTitle?.trim()&&[body.manualAsking,body.manualOffer,body.manualResult].some(x=>x?.trim())){
     throw Error("직접 입력작의 가격이나 상담 기록을 저장하려면 상영작 제목을 입력하세요.");
   }
   if(!body.manualTitle)for(const key of ["manualAsking","manualOffer","manualResult"])delete body[key];
   delete body.filmSource;
   body.filmPrices={};
   for(const group of f.querySelectorAll("[data-film-prices] fieldset:not([hidden])")){
     body.filmPrices[group.dataset.film]=Object.fromEntries([...group.querySelectorAll("[data-price]")].map(i=>[i.dataset.price,i.value]));
   }
 }
 if(kind==="meeting"||kind==="screening"){
   const coords=body.venueCoords.trim();
   const old=s.data.events.find(e=>e.id===f.dataset.id);
   body.venuePoint=coords?coords.split(",").map(p=>p.trim()?Number(p):NaN):null;
   if(!body.venueId&&old&&old.venue!==body.venue&&f.elements.venueCoords.value===f.elements.venueCoords.defaultValue)body.venuePoint=null;
   delete body.venueCoords;
 }
 if(kind==="personal")body.eventVersion=Number(f.dataset.eventVersion);
 if(kind==="screening"){
   if(v>0&&f.elements.personalNotes.value===f.elements.personalNotes.defaultValue)delete body.personalNotes;
   else body.personalVersion=Number(f.dataset.personalVersion);
   if(body.rsvpApplied==="")delete body.rsvpApplied;
   if(body.filmSource==="manual")body.filmIds=[];
   else body.manualTitle="";
   delete body.filmSource;
 }
 if(body.contactMode==="shared"){
   body.updateShared=fd.has("updateShared");
   if(body.updateShared)body.companyRevision=Number(f.dataset.companyRevision||0);
 }else delete body.updateShared;
 let pre=f.dataset.id;
 if(kind==="film"){
  body.extraLinks=fd.getAll("extraLink").map(v=>v.trim()).filter(Boolean);delete body.extraLink;
  body.mediaLogins={};
  for(const slot of ["screener","promo"]){
    body.mediaLogins[slot]={user:body[slot+"User"],password:body[slot+"Password"],clear:fd.has(slot+"Clear")};
    for(const suffix of ["User","Password","Clear"])delete body[slot+suffix];
  }
  const file=fd.get("posterFile");delete body.posterFile;
  body.poster=s.data.films.find(r=>r.id===pre)?.poster||"";
  if(file?.size){if(file.size>256000||!["image/jpeg","image/png"].includes(file.type))throw Error("250 KiB 이하 JPEG 또는 PNG 파일을 선택하세요.");
   body.poster=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error("포스터 파일 읽기 실패"));r.readAsDataURL(file);});}
 }
 if(kind==="meeting"&&v){
   const saved=s.data.events.find(e=>e.id===pre),owner=s.data.companies.find(c=>c.id===saved?.company);
   const removed=(saved?.filmIds||[]).filter(id=>!body.filmIds.includes(id));
   if(removed.length&&(owner?.name||"").trim()!==body.companyName.trim()){
     const titles=removed.map(id=>s.data.films.find(f=>f.id===id)?.title||id);
     if(!confirm("회사를 변경하고 다음 작품의 미팅 연결을 해제할까요? "+titles.join(", ")))return;
     body.confirmCompanyUnlink=true;
   }
 }
 integrationPayload(f,body);
 const signature=JSON.stringify([kind,pre,v,body]);
 if(!requestDraft||requestDraft.signature!==signature)requestDraft={signature,input:{kind,id:pre||crypto.randomUUID(),version:v,requestId:crypto.randomUUID(),notifyMemo:true,body}};
 const sending=requestDraft.input,run=epoch;
 const r=await fetch("/api/desk",{method:"POST",credentials:"same-origin",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify(sending),signal:AbortSignal.timeout(15000)});
 if(run!==epoch)throw Error("인증 상태가 바뀌었습니다. 최신 목록을 확인하세요.");
 if(r.status===401||r.status===403){await unavailable(r.status);throw Error("권한을 다시 확인하세요.");}
 const result=await r.json();if(!r.ok){
   if(r.status===409){
     const fresh=await fetch("/api/desk",{cache:"no-store"});if(fresh.ok){
       const data=await fresh.json(),record=(kind==="company"?data.companies:kind==="film"?data.films:kind==="personal"?data.personal:data.events).find(x=>(x.id||x.event)===pre);
       const diff=Object.entries(body).filter(([k,val])=>record&&Object.hasOwn(record,k)&&typeof val==="string"&&record[k]!==val).map(([k])=>k+" · "+String(record[k]??"").slice(0,120));
       throw Error((result.error||"변경 충돌")+" 입력 내용을 유지했습니다. 서버 최신값: "+(diff.join(" / ")||"연결 또는 버전 변경"));
     }
   }
   throw Error(result.error||"저장 실패");
 }
 requestDraft=null;
 if(body.start)s.date=body.start.slice(0,10);
 await load({force:true});if(s.mode==="online"){go((kind==="personal"?"screening":kind)+"/"+result.id);flash(({sent:"저장했습니다. 담당자에게 메모 이메일을 발송했습니다.",unconfigured:"저장했습니다. 이메일은 발신 계정 연결 후 사용할 수 있습니다.",unconfirmed:"저장했습니다. 이메일 발송을 확인하지 못했습니다.",pending:"저장했습니다. 이메일 발송 결과를 확인 중입니다."})[result.mail]||"저장했습니다.");}
}
document.addEventListener("submit",e=>{
 e.preventDefault();
 if(["enroll","open-vault"].includes(e.target.id))void submitForm(e.target);
});
async function submitForm(f){
 if(busy)return;busy=true;const submit=f.querySelector('[data-action="save-record"]')||f.querySelector("button");if(submit){submit.disabled=true;submit.setAttribute("aria-busy","true");submit.dataset.caption=submit.textContent;submit.textContent="처리 중…";}
 try{
 if(f.id==="editor")await saveForm(f);
 else{
 const fd=new FormData(f),pin=fd.get("pin");
 vault.checkPin(pin);
 if(f.id==="enroll"){
   if(!fd.get("confirm"))throw Error("PIN 확인란에 같은 숫자를 다시 입력하세요.");
   vault.checkPin(fd.get("confirm"));
 }
 if(f.id==="enroll"){if(pin!==fd.get("confirm"))throw Error("PIN 확인 값이 일치하지 않습니다.");if(!swReady||s.mode!=="online")throw Error("온라인 로그인과 오프라인 앱 준비가 필요합니다.");
 const run=epoch;context=await vault.enroll(s.data,pin,()=>run===epoch);await getMeta();flash("암호화한 자료를 이 기기에 저장했습니다.");render();}
 else if(f.id==="open-vault")await refreshVault(pin);
 }
 }catch(err){const out=f.querySelector("#form-error,#pin-error");if(out)out.textContent=err.message;flash(err.message);}finally{busy=false;if(submit){submit.disabled=false;submit.removeAttribute("aria-busy");submit.textContent=submit.dataset.caption;}}
}
function selectSheet(state,sheetId){
 state.sheetId=sheetId;state.error="";state.rows=[];
 try{state.rows=previewSheet(state.book.getWorksheet(sheetId),state.kind,s.data.films,state.book.properties.date1904,s.data);}
 catch(error){state.error=error.message;}
}
async function openWorkbook(file){
 const [kind,action]=route();
 if(!file||action!=="import"||!canCreate(s,kind)||workbookState?.busy)return;
 const state={kind,source:action,profile:s.data.profile,rows:[]};
 workbookState=state;render();
 try{
   const book=await readWorkbook(file);
   if(workbookState!==state||s.data.profile!==state.profile)return;
   state.book=book;
   const preferred={film:"필름 리스트",meeting:"미팅",screening:"스크리닝"}[kind];
   selectSheet(state,(book.getWorksheet(preferred)||book.worksheets[0]).id);
 }catch(error){state.error=error.message;}
 render();
}
async function saveWorkbook(){
 const state=workbookState;
 if(!state||state.busy||state.rows.some(row=>row.selected!==false&&row.problem)||!canCreate(s,state.kind))return;
 state.busy=true;state.error="";render();
 let completed=0;
 try{
   for(const row of state.rows){
     if(state!==workbookState||state.profile!==s.data.profile||!canCreate(s,state.kind)||route().join("/")!==state.kind+"/"+state.source)break;
     if(row.selected===false||["저장 완료","중복 제외"].includes(row.state))continue;
     const input=row.input??={kind:state.kind,version:0,id:crypto.randomUUID(),requestId:crypto.randomUUID(),body:row.body};
     try{
       const response=await fetch("/api/desk",{method:"POST",credentials:"same-origin",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify(input),signal:AbortSignal.timeout(20000)});
       const result=await response.json();
       if(!response.ok){
         row.state="실패";row.message=result.error||"저장 실패";
         if([401,403,429,503].includes(response.status))break;
       }else{row.state="저장 완료";row.message="";completed++;}
     }catch{row.state="재시도";row.message="연결을 확인한 뒤 다시 저장하세요.";break;}
     if(state.rows.length<60||completed%10===0)render();
   }
 }finally{
   state.busy=false;
   if(state===workbookState&&s.data.profile===state.profile){
     if(completed)await load({force:true});
     render();
   }
 }
}
document.addEventListener("click",async e=>{
 const target=e.target.closest('a[href^="#"]');
 if(target){
   const next=target.getAttribute("href").slice(1),[section="home",id]=route();
   if(!id&&["home","all","film","meeting","screening"].includes(section)&&next.includes("/")){
     listOrigin={path:section,date:s.date,panel:s.homePanel||"all",scroll:window.scrollY,search:s.search};
     s.returnTo=listOrigin;
   }else if(target.closest("#side,#mobile,#top") || !next.includes("/")&&next!==listOrigin?.path){
     listOrigin=null;s.returnTo=null;
   }
 }
 const card=e.target.closest("[data-home-panel]");
 if(card){
   const panel=card.dataset.homePanel;s.homePanel=s.homePanel===panel?"all":panel;render();
   main.querySelector('[data-home-panel="'+panel+'"]')?.focus({preventScroll:true});return;
 }
 const el=e.target.closest("[data-date],[data-action]");if(!el)return;
 if(el.dataset.date){s.date=el.dataset.date;render();main.querySelector(".day.active")?.focus({preventScroll:true});return;}
 try{switch(el.dataset.action){
 case "reset-notifications":changeNotificationSetting(el,s.data.profile,s.data.role);break;
 case "alert-review":if(!alerts.review(s.data.events.find(row=>row.id===el.dataset.event)))flash("이 일정 유형의 알림이 꺼져 있거나 일정이 취소되었습니다.");break;
 case "refresh":{
   if(s.refreshing)break;
   if(busy||workbookState?.busy){flash("저장을 마친 뒤 새로고침하세요.");break;}
   s.refreshing=true;
   const restoreFocus=document.activeElement===el;
   el.setAttribute("aria-busy","true");
   el.setAttribute("aria-disabled","true");
   try{
     const update=checkRelease().catch(()=>"failed");
     const updated=await load({notify:true});
     const release=await update;
     if(updated&&(release==="new"||release==="current"))applyNewRelease(release==="new");
     else if(s.mode==="online"&&release==="failed")flash("화면 업데이트 확인에 실패했습니다. 다시 새로고침하세요.");
   }
   finally{
     s.refreshing=false;
     const source=el.closest("main")?"main":"#top";
     for(const item of document.querySelectorAll('[data-action="refresh"]')){item.setAttribute("aria-busy","false");item.setAttribute("aria-disabled","false");}
     const button=document.querySelector(source+' [data-action="refresh"]')||document.querySelector('#top [data-action="refresh"]');
     if(restoreFocus&&document.activeElement===document.body)button?.focus({preventScroll:true});
   }
   break;
 }
 case "play-trailer":showTrailer(s.data.films.find(f=>f.id===route()[1]));break;
 case "media-login":await showMediaLogin(s.data.films.find(f=>f.id===route()[1]),el.dataset.slot);break;
 case "close-media":closeMedia();break;
 case "master-map":{
   const venue=s.data.venues?.find(v=>v.id===el.dataset.venue);
   if(venue)openNavigationMap({kind:"screening",venue:venue.name,venueId:venue.id,roomId:el.dataset.room||null});
   break;
 }
 case "venue-reload":{
   await load({force:true,notify:true});const directory=main.querySelector(".venue-directory");if(directory)directory.open=true;break;
 }
 case "manage-venue":case "manage-room":case "add-room":{
   if(s.mode!=="online"||!s.data.access.admin)break;
   const kind=el.dataset.action==="manage-venue"?"venue":"room";
   const venue=s.data.venues.find(v=>v.id===el.dataset.venue),room=s.data.rooms.find(r=>r.id===el.dataset.room);
   editVenueMaster({kind,record:kind==="venue"?venue:room,parent:kind==="room"?(venue||s.data.venues.find(v=>v.id===room?.venueId)):null,
     onSaved:async()=>{await load({force:true});const dir=main.querySelector(".venue-directory");if(dir)dir.open=true;flash("극장 목록을 갱신했습니다.");}});
   break;
 }
 case "venue-map":{
   const event=s.data.events.find(e=>e.id===el.dataset.event);
   if(event)openNavigationMap(event);
   break;
 }
 case "add-extra-link":{const box=document.querySelector("#extra-links");if(box.children.length<20){const row=extraLinkField();box.append(row);row.querySelector("input").focus();}break;}
 case "remove-extra-link":el.closest(".extra-link-row").remove();break;
 case "radar-picker":{
   const editor=main.querySelector('#editor[data-kind="film"]');
   if(!editor||!canCreate(s,"film"))break;
   openRadarPicker(editor,body=>{
     editor.elements.contactMode.value="local";updateContactFields(editor,true);
     for(const key of ["title","director","year","country","genre","runtime","synopsis","imdb","trailer","posterUrl","companyName","contact","contactInfo","email","radarNotes"]){
       const field=editor.elements.namedItem(key);
       if(body[key]!==""&&body[key]!=null||field.dataset.radarValue===field.value){
         field.value=body[key]??"";field.dataset.radarValue=field.value;
       }
     }
     const extras=editor.querySelector("#extra-links");
     for(const old of extras.querySelectorAll(".extra-link-row")){
       const input=old.querySelector("input");
       if(!input.value||input.dataset.radarValue===input.value)old.remove();
     }
     for(const url of body.extraLinks||[]){
       const row=extraLinkField(url);row.querySelector("input").dataset.radarValue=url;extras.append(row);
     }
     if(!extras.children.length)extras.append(extraLinkField());
     editor.elements.radarNotes.closest("details").hidden=!editor.elements.radarNotes.value;
     updateContactFields(editor,false);flash("작품 정보를 적용했습니다. 확인 후 저장하세요.");
   });break;
 }
 case "save-record":if(el.form?.reportValidity())await submitForm(el.form);break;
 case "delete-record":promptDelete(el);break;
 case "apply-delete":await applyDelete();break;
 case "cancel-delete":if(!busy)closeDelete();break;
 case "lookup":case "lookup-choice":await catalogLookup(el);break;
 case "import-save":await saveWorkbook();break;
 case "connect":await load({force:true,notify:true});break;
 case "lock":clear("unavailable");go("pin");render();break;
 case "refresh-vault":await load({notify:true,force:true});break;
 case "remove":if(confirm("이 기기의 오프라인 저장본을 삭제할까요?")){await vault.wipe();context=null;channel?.postMessage("purge");if(s.mode==="offline")clear("unavailable");await getMeta();render();}break;
 case "logout":{
   const response=await fetch("/logout",{method:"POST"});
   if(!response.ok){flash("연결을 확인한 뒤 로그아웃을 다시 시도하세요.");break;}
   clear("signedout");render();await vault.wipe();channel?.postMessage("logout");location.replace("/login");break;}
 }}catch(err){flash(err.message);}
});
function updateContactFields(form,changed){
 const fields=form.elements,shared=fields.contactMode.value==="shared";
 const key=value=>value.trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase();
 const company=s.data.companies.find(c=>key(c.name)===key(fields.companyName.value));
 form.querySelector("[data-shared-action]").hidden=!shared;
 if(changed||form.dataset.companyRevision===undefined)form.dataset.companyRevision=String(company?.contactRevision||0);
 if(changed)fields.updateShared.checked=false;
 for(const name of ["contact","email","contactInfo"]){
   if(shared&&(changed||!fields.updateShared.checked))fields[name].value=company?.[name]||"";
   fields[name].readOnly=shared&&!fields.updateShared.checked;
 }
}
document.addEventListener("change",e=>{
 const input=e.target;
 if(input.dataset.notificationSetting){changeNotificationSetting(input,s.data.profile,s.data.role);return;}
 if(["contactMode","companyName","updateShared"].includes(input.name)&&input.form?.elements.contactMode)updateContactFields(input.form,input.name!=="updateShared");
 if(input.id==="workbook-file"){void openWorkbook(input.files?.[0]);return;}
 if(input.id==="workbook-sheet"&&workbookState&&!workbookState.busy){selectSheet(workbookState,Number(input.value));render();return;}
 if(input.name==="venueId"||input.name==="roomId"){
   const editor=input.form;if(!editor||editor.dataset.kind!=="screening")return;
   const old=s.data.events.find(e=>e.id===editor.dataset.id);
   if(input.name==="venueId"&&input.value==="+"){
     input.value=editor.dataset.lastVenue||"";
     if(s.mode==="online"&&s.data.access.admin)editVenueMaster({kind:"venue",onSaved:async(id,roomId)=>{
       await load();if(!editor.isConnected||!s.data.access.admin)return;
       const venue=s.data.venues.find(v=>v.id===id);if(!venue)return;
       input.add(new Option(venue.name+" · 사용자 등록",venue.id),input.querySelector('[value="+"]'));input.value=id;
       updateVenueFields(editor,s.data,old,true);
       if(roomId){editor.elements.roomId.value=roomId;updateVenueFields(editor,s.data,old,false);}
       flash("등록한 극장을 선택했습니다.");
     }});
   }else updateVenueFields(editor,s.data,old,input.name==="venueId");
 }
 if(input.name==="filmSource"){
   for(const wrap of main.querySelectorAll("[data-film-mode]")){
     const selected=wrap.dataset.filmMode===input.value;wrap.hidden=!selected;
     const control=wrap.querySelector("input,select");
     if(input.form.dataset.kind==="screening"){control.required=selected&&!input.form.elements.newFilmTitle?.value.trim();control.disabled=!selected;}
   }
 }
 if(input.name==="filmIds"&&input.form?.dataset.kind==="meeting")syncFilmPrices(input.form);
 if(input.name==="filmIds"&&input.form?.dataset.kind==="screening"){
   const film=s.data.films.find(f=>f.id===input.value);
   if(film)for(const key of ["companyName","contact","contactInfo","email"]){
     const control=input.form.elements[key],value=key==="companyName"?s.data.companies.find(c=>c.id===film.company)?.name:film[key];
     if(!control.value||control.value===control.dataset.suggested){control.value=value||"";control.dataset.suggested=control.value;}
   }
   if(film&&input.form.elements.contactMode.value==="shared")updateContactFields(input.form,true);
 }
 if(input.dataset.preference||input.id==="zone"){
   const key=input.dataset.preference||"zone";
   const saved=setPreference(key,input.value);
   if(input.id==="zone")render();
   if(key==="motion"&&reduceMotion())clearRing();
   if(!saved)flash("설정을 현재 탭에 적용했습니다. 기기 저장 공간을 사용할 수 없습니다.");
 }
 if(input.id==="date"&&input.value){s.date=input.value;render();}
});
document.addEventListener("input",e=>{if(e.target.id==="search"){s.search=e.target.value;const n=e.target.selectionStart;render();const field=document.querySelector("#search");field.focus();field.setSelectionRange(n,n);}});
document.addEventListener("keydown",e=>{
 if(e.key!=="Enter"||e.isComposing||e.keyCode===229)return;
 if(e.target.id==="catalog-query"){e.preventDefault();e.target.closest("section").querySelector("button").click();}
 else if(e.target.matches("#editor input"))e.preventDefault();
});
window.addEventListener("hashchange",e=>{
 clearNavigationMaps();
 closeVenueDialog();closeMap();closeMedia();closeDelete();
 if(new URL(e.newURL).hash!==location.hash)return;
 const [path="home",id]=route();
 const [previousMenu="home",previousRecord]=new URL(e.oldURL).hash.slice(1).split("/").filter(Boolean);
 if(path!==previousMenu)s.date=openingDate;
 const restore=!id&&previousRecord&&listOrigin?.path===path?listOrigin:null;
 if(restore){s.date=restore.date;s.homePanel=restore.panel;s.search=restore.search;}
 else s.search="";
 if(!id){s.returnTo=null;listOrigin=null;}
 requestDraft=null;render();main.focus({preventScroll:true});
 scrollTo(0,restore?.scroll||0);
});
window.addEventListener("offline",()=>{if(s.mode!=="offline")void unavailable(0);});
document.addEventListener("desk-settings-saved",()=>void load());
window.addEventListener("online",()=>void load({force:true}));
window.addEventListener("pageshow",e=>{if(e.persisted){clear("loading");render();void load();}});
document.querySelector("#media-dialog").addEventListener("close",()=>{if(!document.querySelector("#media-dialog").open)closeMedia();});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&document.querySelector("#media-dialog input[readonly]"))closeMedia();if(document.hidden&&s.mode==="offline"){clear("unavailable");go("pin");render();}else if(!document.hidden&&s.mode!=="offline"&&!busy)void load();});
channel?.addEventListener("message",async e=>{clear(e.data==="logout"?"signedout":"unavailable");await getMeta();go("pin");render();});
let checkingRevision=false;
setInterval(async()=>{
 if(s.mode==="offline"&&(Date.now()-lockedAt>=300000||Date.now()>=(meta?.expires??0))){clear("unavailable");go("pin");render();return;}
 if(document.hidden||busy||s.refreshing||checkingRevision||s.mode!=="online"||preferences.refresh!=="auto")return;
 checkingRevision=true;
 try{
   const response=await fetch("/api/desk?contentRevision=1",{cache:"no-store",signal:AbortSignal.timeout(7000)});
   if(response.status===401||response.status===403){await unavailable(response.status);return;}
   if(response.ok&&(await response.json()).revision!==s.data.contentRevision&&!busy)await load();
 }catch{}finally{checkingRevision=false;}
},4000);
render();
let reloadingRelease=false;
const refreshViewKey="efm-desk-refresh-view-v1";
function restoreRefreshView(profile){
 try{
   const raw=sessionStorage.getItem(refreshViewKey);if(!raw)return;
   sessionStorage.removeItem(refreshViewKey);
   const saved=JSON.parse(raw);
   if(saved.profile!==profile||saved.route!==location.hash||Date.now()-saved.time>60000)return;
   s.date=saved.date;s.search=saved.search;s.homePanel=saved.panel;
   requestAnimationFrame(()=>flash(saved.newRelease?"최신 데이터와 새 화면을 적용했습니다.":"최신 데이터와 화면을 다시 불러왔습니다."));
 }catch{}
}
function applyNewRelease(newRelease=true){
 if(reloadingRelease)return;
 const draft=busy||document.querySelector('#editor,#workbook-file,[data-admin-dirty="true"],dialog[open]')||
  [...document.querySelectorAll('#enroll input,#open-vault input,[name=viewerEmail]')].some(input=>input.value);
 if(draft){flash(newRelease?"새 화면이 준비됐습니다. 입력을 마친 뒤 목록에서 새로고침하세요.":"최신 데이터를 확인했습니다. 입력 중인 화면은 유지합니다.");return;}
 try{sessionStorage.setItem(refreshViewKey,JSON.stringify({profile:s.data.profile,route:location.hash,date:s.date,search:s.search,panel:s.homePanel,time:Date.now(),newRelease}));}catch{}
 reloadingRelease=true;
 location.reload();
}
async function checkRelease(){
 if(!navigator.onLine)return;

 const response=await fetch("/desk/release.json?online",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error("운영 버전을 확인하지 못했습니다.");
 const {shell}=await response.json();
 if(typeof shell!=="string"||!shell.startsWith("efm-desk-2027-shell-"))throw Error("잘못된 화면 버전입니다.");
 if(!navigator.serviceWorker)return shell===SHELL_VERSION?"current":"new";
 const reg=await navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"});
 await reg.update();
 if(await activeRelease(reg,shell,navigator.serviceWorker,true)!=="current")throw Error("새 화면을 설치하지 못했습니다.");
 return shell===SHELL_VERSION?"current":"new";
}
const SHELL_VERSION="efm-desk-2027-shell-4.2.2";
async function confirmShell(){
 try{
  const cache=await caches.open(SHELL_VERSION);
  swReady=!!navigator.serviceWorker.controller&&!!(await cache.match("/desk"));
 }catch{swReady=false;}
}
if("serviceWorker" in navigator){
 navigator.serviceWorker.addEventListener("controllerchange",async()=>{
  await confirmShell();
  if(s.refreshing)return;
  try{const reg=await navigator.serviceWorker.ready;if(await activeRelease(reg,SHELL_VERSION)==="new")applyNewRelease();}catch{}
 });
 navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"}).then(r=>r.update()).catch(()=>{});
 navigator.serviceWorker.ready.then(confirmShell).catch(()=>{});
}
void load();


// Focus may travel between controls only while their local group stays mounted.
const focusRing=document.createElement("span");
focusRing.className="desk-focus-ring";
focusRing.setAttribute("aria-hidden","true");
let previousRect=null, travelling=null, lastControl=null;
function clearRing(){
 travelling?.cancel();travelling=null;focusRing.remove();previousRect=null;lastControl=null;
}
function moveRing(event){
 const control=event.target.closest?.('button:not(:disabled),a[href],.file-button,[role="button"]');
 if(!control){if(event.type==="pointerdown"||event.target.matches?.("input,select,textarea"))clearRing();return;}
 if(control===lastControl)return;
 const rect=control.getBoundingClientRect();
 if(!rect.width||!rect.height)return;
 const scope=element=>element?.closest(".days,.cards,.navlinks,#mobile,.agenda,.entry-actions,.actions,.header-actions,.efm-month-days,.efm-month-nav,.map-controls,.map-zoom,.catalog-options")||element?.parentElement;
 const sameGroup=lastControl?.isConnected&&scope(lastControl)===scope(control);
 const start=sameGroup?(travelling?.playState==="running"?focusRing.getBoundingClientRect():previousRect):null;
 travelling?.cancel();focusRing.remove();
 previousRect=rect;lastControl=control;
 if(!start||!focusRing.animate||reduceMotion())return;
 (control.closest("dialog[open]")||document.body).append(focusRing);
 const frame=r=>({transform:"translate("+r.left+"px,"+r.top+"px)",width:r.width+"px",height:r.height+"px"});
 travelling=focusRing.animate([frame(start),frame(rect)],{duration:300,easing:"cubic-bezier(.22,.72,.18,1)"});
 const motion=travelling;
 motion.onfinish=()=>{if(travelling===motion)focusRing.remove();};
}
document.addEventListener("focusin",moveRing,true);
document.addEventListener("pointerdown",moveRing,true);
window.addEventListener("scroll",clearRing,true);
window.addEventListener("resize",clearRing);
window.addEventListener("blur",clearRing);
