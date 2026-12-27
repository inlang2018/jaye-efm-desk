import {companyLink,sharedReports} from "./integration.js";
import {venueDirectory,venueFields,venueFacts} from "./venue-form.js";
import {preferenceOptions,preferences} from "./preferences.js";
import {notificationSettings} from "./notification-settings.js";
import {adminSettings} from "./admin-settings.js";
import {calendarField} from "./calendar.js";
import {statusOptions} from "./rsvp.js";
import {icon} from "./icons.js";
import {daily,displayTime,berlinWall} from "./time.js";
export const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const names={home:"Home",screening:"Screening",meeting:"Meeting",film:"Film List","offline-map":"OFFLINE MAP",all:"All Schedule",pin:"Offline / PIN",settings:"설정"};
export const ko={home:"홈",screening:"스크리닝",meeting:"미팅",film:"작품","offline-map":"지도",all:"전체 일정",pin:"오프라인",settings:"설정"};
export const roleName={screening:"스크리닝 담당",meeting:"미팅 담당",reader:"조회 담당"};
export const brand='<a class="brand efm-lockup" href="#home" aria-label="European Film Market 2027 홈"><img src="/desk/efm-logo.png" alt="European Film Market"><span class="brand-year">2027</span></a>';
export const link=(to,label,cls="btn",ico="")=>'<a class="'+cls+'" href="#'+esc(to)+'">'+(ico?icon(ico,17):"")+esc(label)+'</a>';
export const empty=(ico,title,sub="")=>'<div class="empty">'+icon(ico,25)+'<h3>'+esc(title)+'</h3>'+(sub?'<p class="meta">'+esc(sub)+'</p>':'')+'</div>';
const opt=(v,t,selected)=>'<option value="'+esc(v)+'" '+(selected?"selected":"")+'>'+esc(t)+'</option>';
export const company=(d,id)=>d.companies.find(c=>c.id===id)?.name||"";
const film=(d,id)=>d.films.find(f=>f.id===id);
const eventTitle=(d,e)=>e.kind==="screening"?(film(d,e.primaryFilm)?.title||e.manualTitle):(e.meetingTitle||company(d,e.company));
export const title=(en,kr,extra="")=>'<div class="heading"><div><p class="kicker">'+esc(en)+'</p><h1>'+esc(kr)+'</h1></div>'+extra+'</div>';
const fmtDate=d=>new Intl.DateTimeFormat("ko-KR",{timeZone:"UTC",month:"long",day:"numeric",weekday:"long"}).format(new Date(d+"T12:00:00Z"));
export function chrome(s,route){
 const state=s.mode==="online"?"온라인 · "+(roleName[s.data.role]||"조회"):s.mode==="offline"?"오프라인 열람":s.mode==="loading"?"연결 확인 중":s.mode==="denied"?"접근 권한 없음":s.mode==="unavailable"?"서버 연결 끊김":"로그인 필요";
 const nav=(items,m=false)=>items.map(k=>'<a '+(k===route?'class="active" aria-current="page"':'')+' href="#'+k+'">'+icon(k==="offline-map"?"place":k,m?19:20)+'<span>'+esc(m?ko[k]:names[k])+'</span></a>').join("");
 document.querySelector("#side").innerHTML='<div class="side-brand">'+brand+'</div><nav class="navlinks" aria-label="업무 메뉴">'+nav(["home","screening","meeting","film","offline-map"])+'<div class="divider"></div>'+nav(["all","pin","settings"])+'</nav><div class="sidefoot"><p class="micro">BERLIN · 2027</p><p class="meta">European Film Market<br>2월 10일 – 16일</p></div>';
 document.querySelector("#mobile").innerHTML=nav(["home","screening","meeting","film","offline-map","settings"],true);
 const refresh='<button type="button" class="header-refresh" data-action="refresh" aria-label="새로고침" title="새로고침" aria-busy="'+Boolean(s.refreshing)+'" aria-disabled="'+Boolean(s.refreshing)+'">'+icon("rotate",19)+'<span>새로고침</span></button>';
 document.querySelector("#top").innerHTML='<div class="edition">BERLIN 2027 <img class="jaye-top" src="/desk/jaye.png" alt="Jaye Entertainment"></div><div class="mbrand">'+brand+'</div><div class="header-actions">'+refresh+'<a class="status" href="#pin"><span class="dot '+(s.mode==="online"?"online":"")+'"></span>'+esc(state)+'</a></div>';
}
export function settings(s){
 if(s.mode==="loading")return title("SETTINGS","설정")+empty("pin","접근 권한 확인 중");
 const labels={zone:"일정 표시 시간대",startup:"처음 열 메뉴",motion:"버튼 전환 효과",refresh:"데이터 자동 새로고침"};
 const choices=Object.entries(labels).map(([key,label])=>'<label class="settings-row"><span>'+label+'</span><select data-preference="'+key+'">'+preferenceOptions[key].map(([v,text])=>opt(v,text,preferences[key]===v)).join("")+'</select></label>').join("");
 const online=s.mode==="online",offline=s.mode==="offline";
 const identity=online?roleName[s.data.role]||"조회 담당":offline?"오프라인 열람 중":s.mode==="denied"?"접근 권한 없음":"로그인 필요";
 const session=online?'<button type="button" data-action="logout">로그아웃</button>':offline?'<button type="button" data-action="lock">다시 잠그기</button>':'<a class="btn" target="_top" href="/login">담당자 로그인</a>';
 return title("SETTINGS","설정")+
   notificationSettings(s)+(s.data.role==="meeting"?"":'<section class="settings-section" aria-labelledby="device-options"><h2 id="device-options">이 기기의 설정</h2><div class="panel settings-panel">'+choices+'</div></section>')+
   '<section class="settings-section" aria-labelledby="account-options"><h2 id="account-options">계정 및 데이터</h2><div class="panel settings-panel"><div class="settings-row"><span>'+esc(identity)+'</span>'+session+'</div>'+
   '<div class="settings-row"><span>오프라인 보관함</span>'+link("pin","PIN 및 저장 자료","btn","pin")+'</div><div class="settings-row"><span>데이터 및 화면 업데이트</span><button type="button" data-action="refresh" aria-busy="'+s.refreshing+'" aria-disabled="'+s.refreshing+'">'+icon("rotate",17)+'새로고침</button></div></div></section>'+adminSettings(s);
}
function calendar(s){
 const dates=Array.from({length:8},(_,i)=>"2027-02-"+String(9+i).padStart(2,"0"));
 return '<div class="toolbar"><b>'+esc(fmtDate(s.date))+'</b>'+calendarField("베를린","date",s.date)+'</div><div class="days" aria-label="행사 날짜">'+dates.map((v,i)=>'<button class="day '+(v===s.date?"active":"")+'" data-date="'+v+'" aria-pressed="'+(v===s.date)+'"><span>'+["화","수","목","금","토","일","월","화"][i]+'</span><strong>'+Number(v.slice(-2))+'</strong></button>').join("")+'</div>';
}
const zoneSelect=s=>'<label class="datepick">'+icon("clock",16)+'<select id="zone" aria-label="표시 시간대">'+opt("Europe/Berlin","베를린 시각",s.zone==="Europe/Berlin")+opt("Asia/Seoul","서울 시각",s.zone==="Asia/Seoul")+'</select></label>';
const statusLine=e=>e.rsvpRequired?'<br><span class="meta">'+["RSVP "+e.rsvpRequired,"신청 · "+(e.rsvpApplied||"과거 기록 미확인"),"등록 · "+e.rsvpRegistered,"관람 · "+e.attended].map(esc).join(" / ")+'</span>':"";
const venueButton=e=>'<button type="button" class="venue-button" data-action="venue-map" data-event="'+esc(e.id)+'" aria-label="'+esc(e.venue)+' 지도와 내 위치 보기">'+icon("place",15)+esc(e.venue)+'</button>';
function recordRow(detailLink,actions){
 return '<div class="event-row">'+detailLink+(actions?'<div class="record-actions">'+actions+'</div>':'')+'</div>';
}
function eRow(d,e,s){
 const lead=film(d,e.primaryFilm||e.filmIds?.[0]);
 const image=lead&&(lead.poster||lead.posterUrl)?poster(lead):"";
 const head='<a class="listitem" href="#'+e.kind+'/'+esc(e.id)+'">'+image+'<span class="time">'+esc(displayTime(e.start,s.zone))+'</span><span class="stretch"><strong>'+esc(eventTitle(d,e)||ko[e.kind])+'</strong><br><span class="meta">'+esc(displayTime(e.end,s.zone))+' 종료</span>'+statusLine(e)+'</span><span class="badge">'+ko[e.kind]+(e.cancelled?" · 취소":"")+'</span>'+icon("chevron",15)+'</a>';
 return recordRow(head,venueButton(e)+companyLink(d,e.company));
}
const posterPlaceholder=()=>'<span class="posterbox" aria-label="포스터 없음">'+icon("film",24)+'</span>';
function poster(f,hero=false){
 const remote=typeof f.posterUrl==="string"&&f.posterUrl.startsWith("https://")?f.posterUrl:"";
 const src=f.poster||remote;
 if(!src)return hero?"":posterPlaceholder();
 return '<img class="poster'+(hero?' hero':'')+'" alt="'+(hero?'작품 포스터':'')+'" referrerpolicy="no-referrer"'+(f.poster&&remote?' data-fallback="'+esc(remote)+'"':'')+' src="'+esc(src)+'">';
}
export function posterError(event){
 const img=event.target;
 if(!img.matches?.("img.poster"))return;
 if(img.dataset.fallback){const next=img.dataset.fallback;delete img.dataset.fallback;img.src=next;return;}
 if(img.classList.contains("hero"))img.remove();else img.outerHTML=posterPlaceholder();
}
function fRow(d,f){
 const head='<a class="listitem" href="#film/'+esc(f.id)+'">'+poster(f)+'<span class="stretch"><strong>'+esc(f.title)+'</strong><br><span class="meta">'+[f.year,f.country,f.genre].filter(Boolean).map(esc).join(" · ")+'</span></span>'+icon("chevron",15)+'</a>';
 return recordRow(head,companyLink(d,f.company));
}
export function canCreate(s,k) {
 return s.mode==="online" && (s.data.access[k] || (k==="meeting" && s.data.access.createMeeting));
}
export function templateLink(k){
 const label={screening:"스크리닝",meeting:"미팅",film:"필름리스트"}[k];
 return '<a class="btn" href="/desk/templates/'+k+'.xlsx" download="EFM_'+label+'_표준양식.xlsx" aria-label="'+label+' 엑셀 표준양식 내려받기">표준양식 내려받기</a>';
}
function add(s,k) {
 if(!["film","screening","meeting"].includes(k))return "";
 if (!canCreate(s,k)) return s.mode==="online"?templateLink(k):"";
 const label={film:"작품 등록",screening:"스크리닝 등록",meeting:"개별 미팅 추가"}[k];
 return '<div class="entry-actions">'+link(k+"/new",label,"btn primary","add")+link(k+"/import","엑셀 가져오기","btn")+templateLink(k)+'</div>';
}
function previewLogin(s){if(s.mode==="online"||s.mode==="offline"||s.mode==="loading")return "";return '<div class="loginbox"><span>'+esc(s.mode==="denied"?"프로젝트 담당자 승인이 필요합니다.":s.mode==="unavailable"?"연결이 끊겼습니다. 저장한 자료는 PIN으로 열어주세요.":"담당자 로그인 후 일정을 조회할 수 있습니다.")+'</span>'+(s.mode==="unavailable"?link("pin","PIN 열람"):'<a class="btn" target="_top" href="/login">로그인</a>')+'</div>';}
export function home(s){
 const d=s.data, es=daily(d.events,s.date), selected=s.homePanel||"all";
 const labels={screening:"스크리닝",meeting:"미팅",film:"필름 리스트",all:"선택일 일정"};
 const visible=selected==="film"?d.films:es.filter(e=>selected==="all"||e.kind===selected);
 const cards=["screening","meeting","film"].map(k=>{
   const count=k==="film"?d.films.length:es.filter(e=>e.kind===k).length;
   return '<button type="button" class="module" data-home-panel="'+k+'" aria-controls="home-list" aria-pressed="'+(selected===k)+'">'+icon(k,24)+'<em>'+(["online","offline"].includes(s.mode)?count:"–")+'</em><b>'+labels[k]+'</b></button>';
 }).join("");
 const rows=visible.map(item=>selected==="film"?fRow(d,item):eRow(d,item,s)).join("");
 return '<img class="jaye-home" src="/desk/jaye.png" alt="Jaye Entertainment">'+title("MARKET WORKSPACE","마켓 데스크",link("all","전체 일정","btn","all"))+previewLogin(s)+calendar(s)+
   '<div class="cards" aria-label="홈에서 목록 보기">'+cards+'</div><section id="home-list" class="home-results"><div class="sectionhead"><div><h2>'+labels[selected]+' <span class="muted">'+visible.length+'</span></h2><p class="meta">'+(selected==="film"?"전체 작품":esc(fmtDate(s.date)))+'</p></div>'+
   (selected==="all"?zoneSelect(s):add(s,selected))+'</div><div class="agenda">'+(rows||empty(selected,"등록된 "+(selected==="film"?"작품":"일정")+"이 없습니다."))+'</div></section>'+
   '<div class="date-line"><span class="meta">개막 리셉션 2.9 저녁 · 마켓 스크리닝 2.9–16<br>EFM 2.10–16 · 베를리날레 2.10–21</span>'+link("pin","오프라인 / PIN","quiet","pin")+'</div>';
}
export function list(s,k){
 const d=s.data,key=s.search.toLocaleLowerCase(),isFilm=k==="film";
 const entries=isFilm?d.films.filter(f=>[f.title,f.director,f.country,company(d,f.company)].join(" ").toLocaleLowerCase().includes(key)):daily(d.events,s.date,k==="all"?null:k).filter(e=>[eventTitle(d,e),e.venue,company(d,e.company)].join(" ").toLocaleLowerCase().includes(key));
 const rows=entries.map(x=>isFilm?fRow(d,x):eRow(d,x,s)).join("");
 return title(names[k].toUpperCase(),{film:"작품 목록",all:"전체 일정",screening:"스크리닝 일정",meeting:"미팅 일정"}[k],add(s,k))+previewLogin(s)+(isFilm?"":calendar(s))+'<div class="toolbar"><label class="search">'+icon("search",18)+'<input id="search" type="search" placeholder="'+(isFilm?"작품명 · 감독 · 국가 · 세일즈사":"작품 · 장소 · 세일즈사")+'" aria-label="목록 검색" value="'+esc(s.search)+'"></label>'+(!isFilm?zoneSelect(s):"")+'</div><div class="sectionhead"><h2>'+esc(ko[k])+' <span class="muted">'+entries.length+'</span></h2></div><div class="agenda">'+(rows||empty(k,s.search?"검색 결과가 없습니다.":"등록된 "+(isFilm?"작품":"일정")+"이 없습니다."))+'</div>'+(k==="screening"?venueDirectory(s):"");
}
const facts=rows=>'<dl class="record">'+rows.filter(r=>r[1]!==""&&r[1]!=null).map(([k,v,html])=>'<dt>'+esc(k)+'</dt><dd>'+(html??esc(v))+'</dd>').join("")+'</dl>';
function urlLinks(f){
 const anchor=(url,label)=>'<a class="btn" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
 const links=[["imdb","IMDb"],["tmdb","TMDB"],["screener","스크리너"],["promo","프로모"],["posterUrl","포스터 링크"]].filter(([key])=>f[key]).map(([key,label])=>anchor(f[key],label));
 if(f.trailer)links.unshift('<button type="button" data-action="play-trailer">예고편 재생</button>');
 for(const [key,label] of [["screener","스크리너"],["promo","프로모"]])if(f.mediaAvailable?.[key])links.push('<button type="button" data-action="media-login" data-slot="'+key+'">'+label+' 로그인 정보</button>');
 (f.extraLinks||[]).forEach((url,i)=>links.push(anchor(url,"기타 링크 "+(i+1)+" · "+new URL(url).hostname)));
 return links.length?'<div class="desk-button-group">'+links.join("")+'</div>':"";
}
export function detail(s,k,id){
 const d=s.data,f=k==="film"?film(d,id):d.events.find(e=>e.id===id&&e.kind===k);
 if(!f)return link(k,"목록으로","btn back","back")+empty(k,"자료를 찾을 수 없습니다.");
 const edit=s.mode==="online"&&(d.access[k]||f.canEdit)?'<div class="entry-actions">'+link(k+"/"+id+"/edit","수정","btn primary")+'<button type="button" class="danger-link" data-action="delete-record" data-version="'+f.version+'">삭제</button></div>':"";
 let html=link(s.returnTo?.path||k,s.returnTo?.path==="home"?"홈으로":"목록으로","btn back","back")+title(names[k].toUpperCase(),k==="film"?f.title:eventTitle(d,f)||ko[k],edit);
 if(k==="film"){
  const section=(name,content)=>'<details open class="panel"><summary><strong>'+esc(name)+'</strong></summary>'+content+'</details>';
  html+=section("영화 기본 정보",poster(f,true)+facts([["원제",f.originalTitle],["영문 제목",f.englishTitle],["감독",f.director],["주연",f.cast],["제작연도",f.year],["국가",f.country],["장르",f.genre],["러닝타임",f.runtime?f.runtime+"분":""],["시놉시스",f.synopsis]]));
  const rel=d.events.filter(e=>e.filmIds.includes(id));
  for(const kind of ["screening","meeting"]){
    const records=rel.filter(e=>e.kind===kind);
    html+=section(ko[kind]+" ("+records.length+")",records.map(e=>'<p class="meta">'+esc(berlinWall(e.start).slice(0,10))+'</p>'+eRow(d,e,s)+facts([["담당자",e.contact],["공유 평가",e.sharedRating],["공유 메모",e.sharedNote],["상담 결과",e.filmPrices?.[id]?.result],["애스킹가",e.filmPrices?.[id]?.asking],["오퍼가",e.filmPrices?.[id]?.offer||e.offerPrice]])).join("")+(canCreate(s,kind)?link(kind+"/new/"+id,ko[kind]+" 등록"):""));
  }
  html+=section("세일즈사",companyLink(d,f.company)+facts([["담당자",f.contact],["연락처",f.contactInfo],["이메일",f.email]]));
  html+=section("자료",urlLinks(f));
  if(d.access.film)html+=section("수입 검토",facts([["관심 상태",f.interest],["검토 상태",f.reviewStage],["한국 판권",f.rights],["근거",f.evidence],["확인일",f.evidenceDate],["MG",f.mg],["권리 범위",f.rightsScope]])+(f.salesRights||[]).map(r=>companyLink(d,r.companyId)+facts([["지역",r.territory],["권리",r.rights],["기간",r.period],["근거",r.source]])).join(""));
  if(f.radarNotes)html+=section("필름레이더 원본 정보",'<p class="radar-notes">'+esc(f.radarNotes)+'</p>');
 }else{
  html+='<div class="panel">'+facts([["베를린 일시",berlinWall(f.start).replace("T"," ")+" – "+berlinWall(f.end).replace("T"," ")],["서울 시각",displayTime(f.start,"Asia/Seoul")+" – "+displayTime(f.end,"Asia/Seoul")],[k==="screening"?"극장명 / 장소":"미팅 장소",f.venue,venueButton(f)],["부스 번호",f.booth],["장소 메모",f.venueNotes],["일정 상태",f.cancelled?"취소":""],["상영관",f.auditorium],["극장 연결",({ROOM_REVIEW:"기존 상영관명 확인 필요",VENUE_REVIEW:"직접 입력 · 극장 연결 검토"})[f.venueMatchStatus]],["순서",f.sequence],["나의 관람 메모",k==="screening"?d.personal.find(p=>p.event===id)?.notes:""],["세일즈사",company(d,f.company),companyLink(d,f.company)],["직접 입력 상영작",f.manualTitle],["직접 입력작 애스킹가",f.manualAsking],["직접 입력작 오퍼가",f.manualOffer],["직접 입력작 상담 결과",f.manualResult],["RSVP 필요 여부",f.rsvpRequired],["RSVP 신청 여부",f.rsvpRequired?(f.rsvpApplied||"과거 기록 미확인"):""],["RSVP 최종 등록",f.rsvpRegistered],["실제 참석",f.attended],["이전 RSVP 기록",f.rsvp&&!["미신청","신청 완료","불필요"].includes(f.rsvp)?f.rsvp:""],["세일즈사 담당자",f.contact],["전화 / 연락처",f.contactInfo],["이메일",f.email],["공유 관람 평가",f.sharedRating],["공유 관람 메모",f.sharedNote],["상담 기록",f.notes],["오퍼가",f.offerPrice]])+(k==="screening"?venueFacts(d,f.venueId,f.roomId):"")+'</div><div class="sectionhead"><h2>관련 작품</h2></div><div class="agenda">'+(f.filmIds.map(i=>film(d,i)).filter(Boolean).map(x=>fRow(d,x)+(k==="meeting"?sharedReports(d,x.id):"")+(f.filmPrices?.[x.id]?facts([["애스킹가",f.filmPrices[x.id].asking],["오퍼가",f.filmPrices[x.id].offer],["상담 결과",f.filmPrices[x.id].result]]):"")).join("")||(f.manualTitle&&k==="meeting"?'<p>'+esc(f.manualTitle)+'</p>':empty("film","연결된 작품이 없습니다.")))+'</div>';
  html+='<div class="actions"><button type="button" data-action="alert-review" data-event="'+esc(id)+'">알림 내용 보기</button></div>';
  if(k==="screening"&&s.mode==="online"&&d.access.screening){const p=d.personal.find(p=>p.event===id)||{};html+='<div class="sectionhead"><h2>나의 관람 기록</h2>'+link(k+"/"+id+"/personal","기록 편집")+'</div><div class="panel">'+facts([["내부 참석 상태",p.attendance||f.attended||"미정"],["관람 평가",p.rating?p.rating+"/5":""]])+'</div>';}
 }
 return html;
}
const field=(label,name,value="",type="text",opts={})=>'<label class="field '+(opts.wide?"wide":"")+'">'+esc(label)+(opts.req?" *":"")+(type==="textarea"?'<textarea name="'+name+'" maxlength="'+(opts.max||9000)+'">'+esc(value)+'</textarea>':type==="select"?'<select name="'+name+'" '+(opts.multi?"multiple ":"")+(opts.req?"required":"")+'>'+opts.options+'</select>':'<input name="'+name+'" type="'+type+'" '+(opts.req?"required ":"")+(opts.extra||"")+' value="'+esc(value)+'">')+(opts.help?'<small>'+esc(opts.help)+'</small>':"")+'</label>';
function lookupPanel(){
 return '<section class="panel lookup-panel" aria-label="작품 정보 조회"><label class="field" for="catalog-query">IMDb · TMDB 작품 정보 가져오기</label><div class="lookup-bar"><input id="catalog-query" type="search" maxlength="250" placeholder="작품명, IMDb ID 또는 TMDB 영화 링크"><button type="button" data-action="lookup">조회</button></div><small class="meta">작품명으로 검색하거나 IMDb·TMDB 식별자로 조회합니다. 공개 카탈로그에서 확인한 값으로 빈 칸만 채웁니다.</small><div id="lookup-results" aria-live="polite"></div></section>';
}
export function form(s,k,id,personal=false){
 const d=s.data,old=k==="film"?film(d,id):d.events.find(e=>e.id===id&&e.kind===k);
 if(s.mode!=="online"||(id?!(d.access[k]||old?.canEdit):!canCreate(s,k))||(id&&!old))return empty("pin","현재 편집 권한이 없습니다.")+link(k,"목록으로");
 const f=old||{},p=d.personal.find(p=>p.event===id)||{};
 const sel=(name,label,choices,val)=>field(label,name,val,"select",{options:choices.map(c=>opt(c,c,c===val)).join("")});
 const companyField=()=>field("세일즈사","companyName",company(d,f.company),"text",{extra:'list="companies"',help:"기존 회사를 선택하거나 새 회사명을 입력하세요."})+
   '<datalist id="companies">'+d.companies.map(c=>opt(c.name,c.name,false)).join("")+'</datalist>';
 const contacts=()=>[field("지정 담당자","contactId","","select",{options:opt("","선택",true)}),field("연락처 사용 방식","contactMode","","select",{options:opt("local","이 항목의 연락처",f.contactMode!=="shared")+opt("shared","회사 공통 연락처",f.contactMode==="shared")}),
   '<label class="field wide" data-shared-action '+(f.contactMode==="shared"?"":"hidden")+'><span><input type="checkbox" name="updateShared"> 공통 연락처 수정 · 연결된 항목에 함께 반영</span></label>',
   field("세일즈사 담당자","contact",f.contact),field("전화 / 연락처","contactInfo",f.contactInfo,"tel"),field("담당자 이메일","email",f.email,"email")];
 let items=[];
 if(personal)items=[sel("attendance","내부 참석 상태",["미정","참석 예정","관람 완료","불참"],p.attendance||(f.attended==="관람 전"?"미정":f.attended)),field("관람 평가 (1–5)","rating",p.rating,"number",{extra:'min="1" max="5"'}),field("개인 관람 메모","notes",p.notes,"textarea",{wide:true,max:5000,help:d.role==="screening"?"메모를 추가하거나 수정해 저장하면 미팅 담당자에게 이메일로 보냅니다.":""})];
 else if(k==="film"){items=[field("작품명 / 원제","title",f.title,"text",{wide:true,req:true}),field("감독","director",f.director),field("제작연도","year",f.year,"number",{extra:'min="1880" max="2150"'}),field("제작국가","country",f.country),field("장르","genre",f.genre),field("러닝타임 (분)","runtime",f.runtime,"number",{extra:'min="1" max="1500"'}),companyField(),...contacts(),field("시놉시스","synopsis",f.synopsis,"textarea",{wide:true}),field("IMDb","imdb",f.imdb,"url"),field("TMDB","tmdb",f.tmdb,"url"),field("예고편","trailer",f.trailer,"url"),...["screener","promo"].flatMap(slot=>{
 const label=slot==="screener"?"스크리너":"프로모",saved=f.mediaAvailable?.[slot];
 return [field(label+" 링크",slot,f[slot],"url",{wide:true}),
 field(label+" 아이디",slot+"User","","text",{extra:'autocomplete="off" maxlength="512"'}),
 field(label+" 패스워드",slot+"Password","","password",{extra:'autocomplete="new-password" maxlength="512"'}),
 ...(saved?['<label class="field wide"><span><input type="checkbox" name="'+slot+'Clear"> 저장된 '+label+' 아이디·패스워드 삭제</span><small>빈 칸으로 저장하면 기존 값을 유지합니다.</small></label>']:[])];
 }),'<div class="field wide"><span>기타 링크</span><div id="extra-links"></div><button type="button" data-action="add-extra-link">기타 링크 추가</button></div>', field("포스터 링크","posterUrl",f.posterUrl,"url",{help:"이미지의 HTTPS 주소를 입력하면 작품 목록에 표시됩니다."}),field("포스터","posterFile","","file",{wide:true,extra:'accept="image/jpeg,image/png"',help:"JPEG 또는 PNG, 최대 250 KiB"})];
 items.push('<details class="wide" '+(f.radarNotes?"":"hidden")+'><summary>필름레이더 원본 정보</summary><textarea name="radarNotes" aria-label="필름레이더 원본 정보" readonly>'+esc(f.radarNotes||"")+'</textarea></details>');
 for(const [key,label] of [["originalTitle","원제"],["englishTitle","영문 제목"],["cast","주연배우"],["mg","MG"],["rightsScope","권리 범위"],["reviewStage","수입 검토 상태"]])items.push(field(label,key,f[key]));
 items.push('<section class="panel wide"><h2>세일즈사별 권리</h2><div data-rights></div><button type="button" data-add-right>판권 관계 추가</button></section>');
 if(d.review)items.push(sel("interest","관심 상태",["미정","관심","우선 검토","보류"],f.interest),sel("rights","한국 판권",["미확인","판매 가능 확인","판매 완료 확인"],f.rights),field("판권 확인 근거","evidence",f.evidence),calendarField("판권 확인일","evidenceDate",f.evidenceDate||""));
 }else{
 const multi=k==="meeting";
 if(multi)items.push(field("미팅명","meetingTitle",f.meetingTitle,"text",{wide:true,help:"개별 미팅은 세일즈사 없이 미팅명만 입력할 수 있습니다."}));
 const opts=(multi?"":opt("","작품 선택",!f.primaryFilm))+d.films.map(v=>opt(v.id,v.title+(v.year?" · "+v.year:""),f.filmIds?.includes(v.id))).join("");
 const manual=!!f.manualTitle||(!id&&!d.films.length);
 items.push(field("상영작 입력 방식","filmSource","","select",{wide:true,options:opt("registered","등록 작품 선택",!manual)+opt("manual","제목 직접 입력",manual)}),
   '<div class="wide" data-film-mode="registered"'+(manual?" hidden":"")+'>'+field("상영작","filmIds","","select",{req:!multi&&!manual,multi,options:opts,help:multi?"복수 선택 가능 · 작품 없이 미팅만 저장할 수도 있습니다.":""})+
   (multi?'<section><strong>세일즈사 라인업</strong><div class="actions" data-lineup></div></section>':"")+'</div>',
   '<div class="wide" data-film-mode="manual"'+(!manual?" hidden":"")+'>'+field("상영작 제목","manualTitle",f.manualTitle,"text",{req:!multi&&manual,extra:'maxlength="250"',help:multi?"입력한 제목은 이 미팅에 저장됩니다. 선택해 둔 등록 작품도 함께 유지됩니다.":""})+
   (multi?field("애스킹가","manualAsking",f.manualAsking)+field("오퍼가","manualOffer",f.manualOffer)+field("작품별 상담 결과","manualResult",f.manualResult,"textarea",{max:3000}):"")+'</div>');
 if(multi)items.push('<div class="wide" data-film-prices></div>');
 items.push('<details class="wide"><summary>신규 작품 등록 및 연결</summary>'+field("신규 작품명","newFilmTitle")+field("제작연도","newFilmYear","","number",{extra:'min="1880" max="2150"'})+'<p role="status" data-title-candidates></p><label><input type="checkbox" name="createLinkedFilm"> 후보 확인 후 새 작품과 일정을 함께 저장</label></details>');
 items.push(calendarField("시작 · 베를린","start",f.start?berlinWall(f.start):s.date+"T09:00",true),calendarField("종료 · 베를린","end",f.end?berlinWall(f.end):s.date+"T10:00",true));
 if(multi)items.push(field("미팅 장소","venue",f.venue,"text",{wide:true,req:true}),field("부스 번호","booth",f.booth,"text",{extra:'maxlength="160"'}),field("장소 메모","venueNotes",f.venueNotes,"textarea",{wide:true,max:2000}));
 else items.push(field("순서","sequence",f.sequence,"number",{extra:'min="1" step="1"'}),venueFields(s,f,field));
 items.push('<details class="wide place-coordinate"><summary>지도 좌표 입력</summary>'+field("위도, 경도","venueCoords",f.venuePoint?.join(", "),"text",{extra:'autocomplete="off" placeholder="52.509, 13.375"',help:"장소 상세 지도에서도 위치를 선택해 저장할 수 있습니다."})+'</details>');
 items.push(companyField(),...contacts());
 if(!multi){
   items.push(field("공유 관람 평가 (1–5)","sharedRating",f.sharedRating,"number",{extra:'min="1" max="5"'}),field("공유 관람 메모","sharedNote",f.sharedNote,"textarea",{wide:true,max:5000}));
   items.push(field("오퍼가","offerPrice",f.offerPrice,"text",{extra:'maxlength="100" placeholder="예: USD 20,000"'}));
   items.push(...Object.entries(statusOptions).map(([key,choices])=>{
     const label={rsvpRequired:"RSVP 필요 여부",rsvpApplied:"RSVP 신청 여부",rsvpRegistered:"RSVP 최종 등록",attended:"실제 참석"}[key];
     const blank=key==="rsvpApplied"&&id&&f[key]==="";
     return field(label,key,"","select",{options:(blank?opt("","과거 기록 미확인",true):"")+choices.map(c=>opt(c,c,c===(f[key]??choices[0]))).join("")});
   }),field("나의 관람 메모","personalNotes",p.notes,"textarea",{wide:true,max:5000,help:d.role==="screening"?"메모를 추가하거나 수정해 저장하면 미팅 담당자에게 이메일로 보냅니다.":""}));
 }
 items.push('<label class="field wide"><span><input type="checkbox" name="cancelled"'+(f.cancelled?" checked":"")+'> 일정 취소 · 알림 중지</span></label>');
 if(multi)items.push(field("상담 기록 / 메모","notes",f.notes,"textarea",{wide:true,help:d.role==="meeting"?"내용을 추가하거나 수정해 저장하면 스크리닝 담당자에게 이메일로 보냅니다.":""}));
 }
 const ret=id?k+"/"+id:(s.returnTo?.path||k);
 return link(ret,"돌아가기","btn back","back")+title(names[k].toUpperCase(),personal?"나의 관람 기록":ko[k]+(id?" 수정":" 등록"))+(k==="film"&&!id?'<div class="entry-actions"><button type="button" data-action="radar-picker">필름레이더 작품 가져오기</button></div>':"")+(k==="film"?lookupPanel():"")+'<form id="editor" data-personal-version="'+(p.version||0)+'" data-event-version="'+(f.version||0)+'" data-kind="'+(personal?"personal":k)+'" data-id="'+esc(id||"")+'" data-version="'+(personal?p.version||0:f.version||0)+'"><div class="panel fields">'+items.join("")+'</div><div class="actions"><button type="button" data-action="save-record" class="primary">저장</button>'+link(ret,"취소")+'</div><p id="form-error" role="alert"></p></form>';
}

