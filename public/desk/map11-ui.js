import {createMapRenderer} from "./map11-render.js";
import {directoryControls,visiblePlaces,findOfficial} from "./official-directory.js";
import {createRouter,gpsWatcher} from "./map11-route.js";
import {installMap,loadMapFile,mapStatus,removeMap} from "./map11-store.js";
import {icon} from "./icons.js";
import {knownVenue} from "./venue-map.js";

function button(action,label,symbol=""){
 return '<button type="button" data-map-button="'+action+'">'+(symbol?icon(symbol,17):"")+label+'</button>';
}
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
const megabytes=n=>(n/1048576).toFixed(1)+" MB";
function options(select,items,label,includeBlank){
 const list=includeBlank?[new Option(includeBlank,"")]:[];
 select.replaceChildren(...list,...items.map(item=>new Option(label(item),item.id)));
}
function renderFrame(root,modal,hasDetail){
 const heading=modal?'h2':'h1';
 root.innerHTML='<div class="m11-head"><div><p class="kicker">POTSDAMER PLATZ · BERLIN</p><'+heading+'>오프라인 지도</'+heading+'></div><div class="m11-tools">'+button("storage","저장 관리","pin")+(modal?button("close","닫기"):"")+'</div></div>'+
 '<section class="m11-map-wrap" aria-label="베를린 시설 지도"><div class="map11-stage" tabindex="0" aria-label="지도. 방향키로 이동할 수 있습니다."></div>'+
 '<div class="m11-view-tools">'+button("pitch","2D 보기")+button("fit","극장 전체")+'</div>'+
 '<div class="m11-zoom">'+button("in","＋")+button("out","−")+'</div></section>'+
 '<p class="m11-datastate" role="status">지도를 여는 중입니다.</p>'+
 '<section class="m11-card"><div class="m11-selectors"><label>목적지<select data-map-venue></select></label><label>상영관<select data-map-room></select></label></div>'+
 '<div class="m11-place"><strong data-map-title></strong><p data-map-address></p><p data-map-room-info></p><p data-map-source></p></div>'+
 '<div class="m11-actions">'+button("gps","내 위치","place")+button("manual","출발지 지정")+button("route","도보 경로 보기")+(hasDetail?button("detail","장소 상세 지도"):"")+'</div>'+
 '<p data-route-message role="status"></p><p class="m11-gps" aria-live="polite"></p></section>'+
 '<section class="m11-storage" hidden><h3>지도 저장 관리</h3><p data-map-stored role="status"></p><progress hidden></progress><div class="m11-actions">'+button("install","지도 저장")+button("delete","저장 지도 삭제")+button("hide-store","닫기")+'</div></section>';
 root.querySelector('[data-map-button=in]').setAttribute("aria-label","지도 확대");
 root.querySelector('[data-map-button=out]').setAttribute("aria-label","지도 축소");
}
export function mountOfflineMap(root,{data={},event=null,onClose,onDetail}={}){
 renderFrame(root,!!onClose,!!onDetail);
 const $=s=>root.querySelector(s),btn=s=>$('[data-map-button="'+s+'"]');
 const abort=new AbortController(),listeners={signal:abort.signal};
 let renderer,venues=[],rooms=[],selected,roomId=event?.roomId||"",meeting=null;
 let gpsStop=null,manual=false,pitched=true,stored=null,installing=false,loading=false,loadId=0;
 const storage=$(".m11-storage"),status=$(".m11-datastate"),gpsMessage=$(".m11-gps"),panel=$("[data-map-stored]");
 const controls=directoryControls(root),region=controls.querySelector("[data-region]");
 let zone="CORE",official=null,items=[],baseVenues=[],shown=[],entry=null,focusEvent=event;
 const facilities=document.createElement("details");facilities.className="official-building";root.querySelector(".m11-place").append(facilities);
 function buildingDetails(){
  facilities.replaceChildren();facilities.open=false;
  const siblings=entry?items.filter(x=>x.parent_anchor===entry.parent_anchor&&x.id!==entry.id):[];
  facilities.hidden=!siblings.length;if(!siblings.length)return;
  const heading=document.createElement("summary");heading.textContent="같은 건물의 다른 시설 ("+siblings.length+")";facilities.append(heading);
  for(const x of siblings){
   const b=document.createElement("button");b.type="button";b.textContent=[x.official,x.floor,x.guide].filter(Boolean).join(" · ");
   b.onclick=()=>reveal(x);facilities.append(b);
  }
 }
 function refreshPlaces(preferred){
  const active=new Set([...controls.querySelectorAll("input:checked")].map(el=>el.value));
  shown=visiblePlaces(items,official.anchors,zone,active);
  const extras=zone==="CORE"?baseVenues.filter(v=>!items.some(x=>x.venueId===v.id)):[];
  venues=[...shown.map(x=>({...baseVenues.find(v=>v.id===x.venueId),id:x.venueId||x.id,name:x.official,point:x.point,address:x.address,entry:x})),...extras];
  if(meeting&&zone==="CORE")venues.push(meeting);
  displayPins(preferred);
  options($("[data-map-venue]"),venues,v=>v.name,venues.length?"목적지 선택":"검색 결과 없음");
  choose(preferred||"",false);
 }
 function displayPins(preferred){
  const pins=new Map();
  for(const v of venues.filter(v=>point(v.point))){
   const key=v.entry?.category==="SHUTTLE"?v.id:v.entry?.parent_anchor||v.id;
   if(!pins.has(key)||v.id===preferred)pins.set(key,v);
  }
  renderer?.setPlaces([...pins.values()]);
 }
 function reveal(x){
  if(!x)return;controls.querySelector('input[value="'+x.category+'"]').checked=true;
  if(zone!==x.zone){region.value=x.zone;void changeRegion(x);return;}
  const id=x.venueId||x.id;refreshPlaces(id);if(point(x.point))renderer?.center([x.point[1],x.point[0]]);
 }
 async function changeRegion(x=null){
  zone=region.value;$(".m11-head .kicker").textContent=zone==="CORE"?"POTSDAMER PLATZ · BERLIN":"RADIALSYSTEM · BERLIN";origin=null;router=null;stopGPS();resetRoute();renderer?.destroy();renderer=null;root.dataset.mapState="loading";
  if(zone==="OPTIONAL_EAST")controls.querySelector('input[value="BERLINALE_PRO"]').checked=true;
  await load(x);
 }
 region.onchange=()=>void changeRegion();
 controls.querySelector("fieldset").onchange=()=>official&&refreshPlaces();
 let origin=null,router=null,routeRequest=0;
 const routeMessage=$("[data-route-message]");
 function resetRoute(){++routeRequest;renderer?.setRoute([]);routeMessage.textContent="";}
 function canShowNearbyRoute(){return point(selected?.point);}
 async function showRoute(){
  resetRoute();
  if(!point(selected?.point)){routeMessage.textContent="좌표가 있는 목적지를 선택하세요.";return;}
  if(!origin){routeMessage.textContent="내 위치를 누르거나 지도에 출발 위치를 지정하세요.";return;}
  const request=routeRequest,start=origin;
  routeMessage.textContent="보행 경로를 계산하고 있습니다.";
  try{
   router??=createRouter(await loadMapFile(zone==="CORE"?"graph.json":"east-graph.json"));
   if(request!==routeRequest||abort.signal.aborted)return;
   const r=router.routeToPlace(start,selected.point);
   if(!r.ok){routeMessage.textContent=r.reason;return;}
   renderer.setRoute(r.points,true);
   routeMessage.textContent="도보 경로 "+Math.round(r.distance)+" m · 경로 끝점에서 목적지까지 직선 "+Math.round(r.destinationOffset)+" m";
  }catch{if(request===routeRequest&&!abort.signal.aborted)routeMessage.textContent="보행 데이터를 열 수 없습니다. 온라인에서 지도를 저장한 후 다시 시도하세요.";}
 }
 function refreshCard(){
  const r=rooms.find(r=>r.id===roomId&&r.venueId===selected?.id);
  $("[data-map-title]").textContent=selected?.name||"";
  $("[data-map-address]").textContent=[selected?.address,selected?.entrance,selected?.floor].filter(Boolean).join(" · ");
  $("[data-map-room-info]").textContent=r?[r.name,r.seats!=null?r.seats+"석":"",r.type].filter(Boolean).join(" · "):"";
  $("[data-map-source]").textContent=!selected?"":selected.id===meeting?.id?(point(selected.point)?(event?.kind==="meeting"?"행사 장소 자료와 대조한 좌표":"일정에 저장된 장소 좌표"):"장소 좌표 확인 전 · 지도 핀 없음"):
   [selected.operationStatus==="PENDING_SCHEDULE"?"2027년 작품별 배정 확인 전":"",selected.id==="efm-cinemaxx"?"시설 안내 18관 · 좌석표 1–19관":""].filter(Boolean).join(" · ");
 }
 function choose(id,center=false){
  resetRoute();selected=venues.find(v=>v.id===id)||null;
  const venueSelect=$("[data-map-venue]"),roomSelect=$("[data-map-room]");
  venueSelect.value=selected?.id||"";const matches=rooms.filter(r=>r.venueId===selected?.id);
  options(roomSelect,matches,r=>r.name,"전체 상영관");roomSelect.parentElement.hidden=!matches.length;
  if(!matches.some(r=>r.id===roomId))roomId="";roomSelect.value=roomId;
  if(selected)displayPins(id);
  renderer?.setSelected(selected?.id||null);
  if(center&&point(selected?.point))renderer?.center([selected.point[1],selected.point[0]]);
  entry=selected?.entry||null;btn("route").disabled=!canShowNearbyRoute();refreshCard();buildingDetails();
  if(entry){$("[data-map-source]").textContent=[entry.floor,entry.guide,"EFM 공식 목록 · "+entry.checked_date,entry.verifiedEntrance?"출입구 연결 확인":"출입구 미확인",entry.category==="SHUTTLE"?"탑승 지점·운행 시각 미확인":"" ,entry.venueId==="efm-cinemaxx"?"시설 안내 18관 · 좌석표 1–19관":""].filter(Boolean).join(" · ");}
 }
 async function load(initial=null){
  const ticket=++loadId;loading=true;
  try{
   const [geometry,catalog,directory]=await Promise.all([loadMapFile(zone==="CORE"?"geometry.json":"east-geometry.json"),data.venues?.length?data:loadMapFile("venue-master.json"),loadMapFile("official-venues.json")]);
   if(ticket!==loadId||abort.signal.aborted)return;
   official=directory;items=directory.items;const target=initial||findOfficial(items,focusEvent,official.anchors);focusEvent=null;
   if(target&&target.zone!==zone){region.value=target.zone;return await changeRegion(target);}
   baseVenues=venues=catalog.venues.filter(v=>v.active||v.id===event?.venueId);rooms=(catalog.rooms||[]).filter(r=>r.active||r.id===roomId);
   if(event&&!findOfficial(items,event,official.anchors)&&!venues.some(v=>v.id===event.venueId)){
    const normalized=String(event.venue||"").trim().toLowerCase();
    const verified=venues.find(v=>v.pointSource&&[v.name,...(v.aliases||[])].some(name=>name.trim().toLowerCase()===normalized))?.point||knownVenue(event.venue||"");
    const saved=point(event.venuePoint)?event.venuePoint:null;
    const matches=point(verified)&&(!saved||saved.every((n,i)=>Math.abs(n-verified[i])<0.00001));
    const coordinates=event.kind==="meeting"?(matches?verified:null):(saved||verified);
    const [west,south,east,north]=geometry.bbox;
    const within=point(coordinates)&&coordinates[0]>=south&&coordinates[0]<=north&&coordinates[1]>=west&&coordinates[1]<=east;
    meeting={id:"schedule-location",name:event.venue||"일정 장소",point:within?coordinates:null};
   }
   renderer?.destroy();
   renderer=createMapRenderer($(".map11-stage"),geometry,{regionName:zone==="CORE"?"포츠다머 플라츠":"동부 Radialsystem",overviewSpan:zone==="CORE"?undefined:[1050,850],venues:zone==="CORE"?venues.filter(v=>point(v.point)):items.filter(x=>x.zone===zone&&point(x.point)),onVenue:id=>choose(id),onGround:coords=>{
    if(!manual)return;
    manual=false;btn("manual").setAttribute("aria-pressed","false");
    stopGPS();origin={lon:coords[0],lat:coords[1],manual:true};renderer.setStart(coords);
    gpsMessage.textContent="수동 위치 · "+coords[1].toFixed(5)+", "+coords[0].toFixed(5);
   }});
   if(target)reveal(target);else{refreshPlaces();if(meeting&&zone==="CORE")choose(meeting.id,true);}
   root.dataset.bounds=JSON.stringify(geometry.bbox);
   status.textContent="© OpenStreetMap contributors · ODbL";
   root.dataset.mapState="loaded";
  }catch(e){if(ticket!==loadId||abort.signal.aborted)return;status.textContent="지도 데이터를 열 수 없습니다. 연결 또는 기기 저장본을 확인하세요. "+e.message;root.dataset.mapState="error";}
  finally{if(ticket===loadId)loading=false;}
 }
 function stopGPS(){
  origin=null;resetRoute();gpsStop?.();gpsStop=null;renderer?.setGPS(null);btn("gps").setAttribute("aria-pressed","false");btn("gps").textContent="내 위치";
 }
 function startGPS(){
  if(!renderer)return;
  if(gpsStop){stopGPS();gpsMessage.textContent="위치 확인을 중지했습니다.";return;}
  manual=false;btn("manual").setAttribute("aria-pressed","false");renderer.setStart(null);
  origin=null;resetRoute();gpsMessage.textContent="기기 위치 확인 중";let centerNext=true;
  gpsStop=gpsWatcher({bounds:JSON.parse(root.dataset.bounds),onFix:fix=>{
   if(abort.signal.aborted)return;origin=fix;renderer.setGPS(fix);if(centerNext){renderer.center([fix.lon,fix.lat]);centerNext=false;}
   gpsMessage.textContent="내 위치 · 오차 약 "+Math.round(fix.accuracy)+" m · "+new Date(fix.time).toLocaleTimeString("ko-KR");
  },onState:reason=>{
   if(abort.signal.aborted)return;
   origin=null;renderer.setGPS(null);gpsMessage.textContent=reason;
  }});
  btn("gps").setAttribute("aria-pressed","true");btn("gps").textContent="위치 확인 중지";
 }
 async function statusCheck(){
  try{stored=await mapStatus();if(abort.signal.aborted)return;
   panel.textContent=stored.ready?[stored.bundled?"앱에 저장 완료":"저장 완료",stored.version,megabytes(stored.bytes),stored.installedAt?new Date(stored.installedAt).toLocaleString("ko-KR"):"",stored.verifiedAt?"무결성 확인 "+new Date(stored.verifiedAt).toLocaleTimeString("ko-KR"):"","포츠다머 플라츠 일대"].filter(Boolean).join(" · "):({empty:"이 기기에 저장된 지도 없음",damaged:"저장 파일 손상 또는 유실 · 온라인에서 지도를 다시 저장하세요.",unsupported:"이 브라우저는 오프라인 지도 저장을 지원하지 않습니다."}[stored.status]||"정상 저장본 없음");
   btn("install").hidden=!!stored.bundled;btn("install").textContent=stored.ready?"지도 갱신":"지도 저장";btn("delete").hidden=stored.bundled&&!stored.extraCopy;btn("delete").textContent=stored.bundled?"추가 저장본 삭제":"저장 지도 삭제";btn("delete").disabled=!stored.ready&&stored.status!=="damaged";btn("install").disabled=stored.status==="unsupported";
  }catch(error){if(!abort.signal.aborted)panel.textContent="저장 상태 확인 실패 · "+error.message;}
 }
 async function install(){
  if(installing)return;installing=true;btn("install").disabled=btn("delete").disabled=true;const progress=$("progress");progress.hidden=false;
  try{await installMap(p=>{if(abort.signal.aborted)return;progress.max=p.total||1;progress.value=p.completed;panel.textContent="저장 중 · "+p.completed+" / "+p.total;});
   if(abort.signal.aborted)return;await statusCheck();if(!renderer&&!loading)await load();
  }catch(e){if(!abort.signal.aborted)panel.textContent="지도 저장 실패 · "+(e.name==="QuotaExceededError"?"기기 저장 공간이 부족합니다.":e.message);}
  finally{installing=false;if(!abort.signal.aborted){progress.hidden=true;btn("install").disabled=false;btn("delete").disabled=!stored?.version;}}
 }
 root.addEventListener("click",async e=>{
  const action=e.target.closest("[data-map-button]")?.dataset.mapButton;if(!action)return;
  if(action==="close"){onClose?.();return;}
  if(action==="detail"){onDetail?.();return;}
  if(action==="storage"){storage.hidden=false;await statusCheck();if(!abort.signal.aborted)storage.scrollIntoView({block:"nearest"});return;}
  if(action==="hide-store"){storage.hidden=true;btn("storage").focus();return;}
  if(action==="install"){await install();return;}
  if(action==="delete"&&!installing&&confirm("이 기기에 저장된 오프라인 지도를 삭제할까요?")){
   try{await removeMap();await statusCheck();}catch(err){panel.textContent="삭제 실패 · "+err.message;}return;
  }
  if(!renderer)return;
  if(action==="pitch"){pitched=!pitched;renderer.setPitch(pitched);btn("pitch").textContent=pitched?"2D 보기":"2.5D 보기";}
  if(action==="in"||action==="out")renderer.zoom(action==="in"?1.35:1/1.35);
  if(action==="fit")renderer.fitVenues();
  if(action==="route")await showRoute();
  if(action==="gps")startGPS();
  if(action==="manual"){manual=!manual;btn("manual").setAttribute("aria-pressed",String(manual));gpsMessage.textContent=manual?"지도에서 위치를 누르세요.":"";}
 },listeners);
 $("[data-map-venue]").addEventListener("change",e=>choose(e.target.value,true),listeners);
 $("[data-map-room]").addEventListener("change",e=>{roomId=e.target.value;refreshCard();},listeners);
 void load();
 return ()=>{abort.abort();++loadId;gpsStop?.();renderer?.destroy();};
}
