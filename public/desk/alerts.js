import {displayTime} from "./time.js";
import {preferences} from "./preferences.js";

const minute=60000;
const settingsKey=profile=>"efm-desk-schedule-alerts-v1."+profile;
const toggles=["screening","meeting","sound","vibrate"];
function savedSettings(profile){
 try{return JSON.parse(globalThis.localStorage.getItem(settingsKey(profile))||"{}")||{};}catch{return {};}
}
export function readAlertPreferences(profile,role){
 const value={screening:role==="screening",meeting:role==="meeting",minutes:30,sound:true,vibrate:true};
 const saved=savedSettings(profile);
 for(const key of toggles)if(typeof saved[key]==="boolean")value[key]=saved[key];
 return value;
}
export function setAlertPreference(profile,key,value){
 if(!profile||!toggles.includes(key)||typeof value!=="boolean")throw Error("사용자와 알림 설정을 확인하세요.");
 globalThis.localStorage.setItem(settingsKey(profile),JSON.stringify({...savedSettings(profile),[key]:value}));
 globalThis.window?.dispatchEvent(new Event("efm-alert-preferences"));
}
export function resetAlertPreferences(profile){
 if(!profile)throw Error("사용자를 확인하세요.");
 globalThis.localStorage.removeItem(settingsKey(profile));
 globalThis.window?.dispatchEvent(new Event("efm-alert-preferences"));
}
export function dueAlerts(events,prefs,now){
 return events.filter(e=>{
  if(!["meeting","screening"].includes(e.kind)||!prefs[e.kind]||e.cancelled)return false;
  const starts=Date.parse(e.start);
  return starts>now && starts-prefs.minutes*minute<=now;
 }).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)||a.id.localeCompare(b.id));
}
export const deliveryKey=(profile,e)=>JSON.stringify([profile,e.kind,e.id,Date.parse(e.start)]);

let receiptsDB;
const volatileReceipts=new Map();
function openReceipts(){
 if(!receiptsDB)receiptsDB=new Promise((resolve,reject)=>{
  const req=indexedDB.open("efm-desk-alert-receipts-v1",1);
  req.onupgradeneeded=()=>{
   const store=req.result.createObjectStore("receipts",{keyPath:"key"});
   store.createIndex("expiry","expiry");
  };
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;
   db.onversionchange=()=>{db.close();receiptsDB=null;};
   const pruning=db.transaction("receipts","readwrite").objectStore("receipts").index("expiry").openCursor(IDBKeyRange.upperBound(Date.now()));
   pruning.onsuccess=()=>{const c=pruning.result;if(c){c.delete();c.continue();}};
   resolve(db);
  };
 }).catch(err=>{receiptsDB=null;throw err;});
 return receiptsDB;
}
export async function claimAlert(profile,e){
 const key=deliveryKey(profile,e), expiry=Date.parse(e.start)+minute;
 try{
  const db=await openReceipts();
  // A read-write transaction serializes claims even across independent tabs.
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction("receipts","readwrite"),store=tx.objectStore("receipts");
   let fresh=false;const existing=store.getKey(key);
   existing.onsuccess=()=>{if(existing.result===undefined){store.put({key,expiry});fresh=true;}};
   tx.oncomplete=()=>resolve(fresh);tx.onabort=()=>reject(tx.error);
  });
 }catch{
  // Browsers that block persistent storage still show alerts for the current session.
  const fallback=()=>{
   const now=Date.now();
   for(const [id,time] of volatileReceipts)if(time<=now)volatileReceipts.delete(id);
   if(volatileReceipts.has(key))return false;
   try{
    const historyKey=settingsKey(profile)+".received";
    const history=JSON.parse(localStorage.getItem(historyKey)||"{}");
    if(Object.hasOwn(history,key))return false;
    for(const [id,time] of Object.entries(history))if(time<=now)delete history[id];
    history[key]=expiry;localStorage.setItem(historyKey,JSON.stringify(history));
   }catch{}
   volatileReceipts.set(key,expiry);return true;
  };
  return globalThis.navigator?.locks? navigator.locks.request("efm-schedule-alert-receipts",fallback):fallback();
 }
}

export function alertSummary(data,e,now){
 const film=data.films?.find(f=>f.id===e.primaryFilm||f.id===e.filmIds?.[0]);
 const company=data.companies?.find(c=>c.id===e.company);
 const isFilm=e.kind==="screening",minutes=Math.ceil((Date.parse(e.start)-now)/minute);
 const rows=[
  ["세일즈사",company?.name||e.companyName],["베를린 시간",displayTime(e.start)+" – "+displayTime(e.end)]];
 if(isFilm)rows.push(["극장 / 상영관",[e.venue,e.auditorium].filter(Boolean).join(" · ")],["RSVP 신청",e.rsvpApplied],["최종 등록",e.rsvpRegistered]);
 else rows.push(["미팅 장소",e.venue],["부스",e.booth],["담당자",e.contact],["장소 메모",e.venueNotes]);
 return {type:isFilm?"SCREENING":"MEETING",title:isFilm?(film?.title||e.manualTitle||"스크리닝"):(e.meetingTitle||company?.name||"미팅"),remaining:minutes>0?"시작 "+minutes+"분 전":"시작 시각 지남",rows};
}
function element(tag,cls,text){
 const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;
}
function cardFor(kind){
 const card=element("article","schedule-alert-card"),meta=element("div","schedule-alert-meta");
 const type=element("strong","schedule-alert-type"),when=element("span","schedule-alert-time"),close=element("button","schedule-alert-close","닫기");
 close.type="button";close.dataset.alertAction="close";meta.append(type,when,close);
 const title=element("h2"),facts=element("dl"),actions=element("div","schedule-alert-actions");
 for(const [action,label] of [["detail","상세 정보"],["map","오프라인 지도"]]){
  const b=element("button",null,label);b.type="button";b.dataset.alertAction=action;actions.append(b);
 }
 if(preferences.motion==="reduced")card.classList.add("reduced-motion");
 card.dataset.kind=kind;card.append(meta,title,facts,actions);
 return {card,update(value){
  type.textContent=value.type;when.textContent=value.remaining;title.textContent=value.title;
  const fields=value.rows.map(([key,val])=>{const pair=element("div");pair.append(element("dt",null,key),element("dd",null,val||"미기재"));return pair;});
  facts.replaceChildren(...fields);
 }};
}
function soundFeedback(){
 let audio;
 const activate=e=>{
  if(!e.isTrusted||!globalThis.isSecureContext)return;
  try{
   const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
   if(Context&&!audio)audio=new Context();
   if(audio?.state==="suspended")void audio.resume().catch(()=>{});
  }catch{}
 };
 document.addEventListener("pointerdown",activate,{capture:true});
 document.addEventListener("keydown",activate,{capture:true});
 return prefs=>{
  try{
   if(prefs.vibrate&&navigator.userActivation?.hasBeenActive!==false)navigator.vibrate?.(65);
   if(!prefs.sound||audio?.state!=="running")return;
   const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
   tone.frequency.value=660;gain.gain.setValueAtTime(0.0001,t);gain.gain.exponentialRampToValueAtTime(0.07,t+.015);gain.gain.exponentialRampToValueAtTime(0.0001,t+.15);
   tone.connect(gain);gain.connect(audio.destination);tone.start(t);tone.stop(t+.16);
   tone.onended=()=>{tone.disconnect();gain.disconnect();};
  }catch{}
 };
}
export function createScheduleAlerts({detail,map}){
 const host=element("aside","schedule-alerts");host.hidden=true;host.setAttribute("aria-label","일정 알림");host.setAttribute("aria-live","polite");
 document.body.append(host);
 const feedback=soundFeedback(),visible=new Map(),seen=new Set();
 let data=null,timer,run=0;
 function remove(key){
  visible.get(key)?.view.card.remove();visible.delete(key);host.hidden=!visible.size;
 }
 function display(e,manual){
  const key=deliveryKey(data.profile,e);
  if(!visible.has(key)){
   const view=cardFor(e.kind);view.card.dataset.alertKey=key;
   visible.set(key,{view,manual,event:e});host.append(view.card);
  }
  const item=visible.get(key);item.event=e;
  const summary=alertSummary(data,e,Date.now()),signature=JSON.stringify(summary);
  if(item.signature!==signature){item.view.update(summary);item.signature=signature;}
  host.hidden=false;
 }
 async function check(){
  const ticket=++run;clearTimeout(timer);if(!data?.profile)return;
  const prefs=readAlertPreferences(data.profile,data.role),now=Date.now(),events=data.events||[];
  const due=dueAlerts(events,prefs,now);
  const active=new Map(due.map(e=>[deliveryKey(data.profile,e),e]));
  for(const [key,item] of visible){
   const e=item.manual?events.find(row=>deliveryKey(data.profile,row)===key):active.get(key);
   if(!e||e.cancelled||!prefs[e.kind])remove(key);else display(e,item.manual);
  }
  if(document.visibilityState==="hidden")return;
  let sounded=false;
  for(const e of due){
   const key=deliveryKey(data.profile,e);if(seen.has(key))continue;
   const profile=data.profile;
   const fresh=await claimAlert(profile,e);
   if(data?.profile!==profile)return;
   seen.add(key);
   if(fresh&&!document.hidden){
    const current=data.events.find(row=>deliveryKey(profile,row)===key);
    const latest=readAlertPreferences(profile,data.role);
    if(current&&dueAlerts([current],latest,Date.now()).length){
     display(current,false);if(!sounded){feedback(latest);sounded=true;}
    }
   }
   if(ticket!==run)return;
  }
  const tickAt=Date.now();let next=tickAt+minute;
  for(const e of events){
   if(!prefs[e.kind]||e.cancelled)continue;
   const start=Date.parse(e.start),trigger=start-prefs.minutes*minute;
   if(trigger>tickAt)next=Math.min(next,trigger);
   if(start>tickAt&&visible.has(deliveryKey(data.profile,e))){
    const delta=(start-tickAt)%minute;next=Math.min(next,tickAt+(delta||minute));
   }
  }
  timer=setTimeout(check,Math.max(25,next-Date.now()));
 }
 host.addEventListener("click",e=>{
  const action=e.target.closest("button")?.dataset.alertAction;
  const key=e.target.closest("article")?.dataset.alertKey, item=visible.get(key);if(!item||!action)return;
  if(action==="close"){remove(key);return;}
  const fn=action==="detail"?detail:map;fn?.(item.event);
 });
 const refresh=()=>void check();
 window.addEventListener("efm-alert-preferences",refresh);
 window.addEventListener("storage",e=>{if(data?.profile&&e.key===settingsKey(data.profile))refresh();});
 document.addEventListener("visibilitychange",refresh);window.addEventListener("pageshow",refresh);
 window.addEventListener("pagehide",()=>{++run;clearTimeout(timer);for(const key of visible.keys())remove(key);});
 return {
  update(next){
   if(next?.profile!==data?.profile){
    for(const key of visible.keys())remove(key);seen.clear();
   }
   data=next;refresh();
  },
  review(e){if(data?.profile&&data.events?.some(row=>row.id===e?.id)&&!e.cancelled&&readAlertPreferences(data.profile,data.role)[e.kind]){display(e,true);return true;}return false;}
 };
}
