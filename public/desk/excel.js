import {esc, ko, title, link, canCreate, empty, templateLink} from "./views.js";
import {statusOptions} from "./rsvp.js";
import {toInstant} from "./time.js";

const shared={companyName:["세일즈사","회사명","회사","Sales Company","Company"],contact:["세일즈사 담당자","담당자","담당자명","Contact Name","Contact"],contactInfo:["전화 / 연락처","연락처","전화번호","전화","Phone","Mobile"],email:["이메일","담당자 이메일","세일즈사 이메일","Email","E-mail"]};
const times={start:["시작 일시","시작","시작시간","시작일시(베를린)","Start","Start Time"],end:["종료 일시","종료","종료시간","종료일시(베를린)","End","End Time"],date:["날짜","상영 날짜","일자","Date"],venue:["장소","극장명","극장","미팅 장소","Venue","Location"]};
const fields={
 film:{title:["작품명","제목","영화명","원제","Title"],director:["감독","Director"],year:["제작연도","연도","Year"],country:["제작국가","국가","Country"],genre:["장르","Genre"],runtime:["러닝타임","상영시간","Runtime"],...shared,synopsis:["시놉시스","줄거리","Synopsis"],imdb:["IMDb","IMDb URL"],tmdb:["TMDB","TMDB URL"],trailer:["예고편","Trailer"],screener:["스크리너","스크리너 링크","Screener"],promo:["프로모 링크","Promo"],extraLinks:["기타 링크","Other Links"],screenerUser:["스크리너 아이디"],screenerPassword:["스크리너 패스워드"],promoUser:["프로모 아이디"],promoPassword:["프로모 패스워드"],posterUrl:["포스터 링크","포스터 URL","Poster URL"]},
 screening:{sequence:["순서","상영 순서","Sequence"],title:["상영작","상영작 제목","작품명","제목","Title","Film"],...times,venue:["극장명 / 장소","극장명","장소","극장","Venue","Location"],auditorium:["상영관","Auditorium","Screen"],
   rsvpRequired:["RSVP 필요 여부"],rsvpApplied:["RSVP 신청 여부","신청 여부"],rsvpRegistered:["RSVP 등록 여부","RSVP 최종 등록 여부"],attended:["참석 상태","실제 참석 여부"],personalNotes:["개인 관람 메모","메모","관람 메모"],...shared},
 meeting:{meetingTitle:["미팅명","미팅 제목","제목","Meeting Title","Meeting"],...times,...shared,films:["관련 작품","작품명","Films"],notes:["상담 기록","메모","Notes"]}
};
const sheetNames={film:"필름 리스트",screening:"스크리닝",meeting:"미팅"};
const normalize=v=>String(v??"").normalize("NFKC").trim().toLowerCase().replace(/[\s_()/.-]+/g,"");
let library;
async function excelJS(){
 if(window.ExcelJS)return window.ExcelJS;
 if(!library)library=new Promise((resolve,reject)=>{
   const script=document.createElement("script");
   script.src="/desk/vendor/exceljs-4.4.0.min.js";
   script.onload=()=>resolve(window.ExcelJS);
   script.onerror=()=>{library=null;script.remove();reject(Error("엑셀 도구를 불러오지 못했습니다. 다시 시도하세요."));};
   document.head.append(script);
 });
 return library;
}
function cellValue(cell){
 const v=cell.value;
 if(v==null)return "";
 if(v instanceof Date || typeof v!=="object")return v;
 if(v.formula||v.sharedFormula){if(v.result==null)throw Error("수식을 값으로 저장한 뒤 다시 시도하세요.");return cellValue({value:v.result});}
 if(v.richText)return v.richText.map(t=>t.text).join("");
 if(v.hyperlink)return v.text||v.hyperlink;
 if(v.error)throw Error("오류가 있는 셀을 확인하세요.");
 return String(v.text??"");
}
function display(v){return String(v??"").trim();}
function instantText(v,date,date1904){
 if(v==null||v==="")throw Error("시작과 종료 일시를 입력하세요.");
 const epoch=date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,30);
 const iso=x=>x.toISOString().slice(0,16);
 const isoDate=x=>x instanceof Date?iso(x).slice(0,10):typeof x==="number"?iso(new Date(epoch+x*86400000)).slice(0,10):display(x).replace(/[./]/g,"-");
 const base=isoDate(date);
 let str;
 if(v instanceof Date){
   str=iso(v);
   if(base && v.getUTCFullYear()<1905)str=base+"T"+str.slice(11);
 }else if(typeof v==="number"){
   if(v>=0&&v<1&&base)str=base+"T"+iso(new Date(Math.round(v*86400000))).slice(11);
   else str=iso(new Date(epoch+Math.round(v*86400000)));
 }else{
   str=display(v);
   if(/^\d{1,2}:\d{2}(:\d{2})?$/.test(str)&&base)str=base+"T"+str;
   const match=/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})[ T](\d{1,2}):(\d{2})(?::00)?$/.exec(str);
   if(!match)throw Error("일시는 YYYY-MM-DD HH:mm 또는 엑셀 날짜·시간으로 입력하세요.");
   str=match[1]+"-"+match[2].padStart(2,"0")+"-"+match[3].padStart(2,"0")+"T"+match[4].padStart(2,"0")+":"+match[5];
 }
 toInstant(str);
 return str;
}
const rsvpStates=new Map([["","미신청"],["n","미신청"],["no","미신청"],["x","미신청"],["아니오","미신청"],["y","신청 완료"],["o","신청 완료"],["yes","신청 완료"],["신청","신청 완료"],["예","신청 완료"],...["미신청","신청 완료","확정","대기","취소","불필요"].map(v=>[normalize(v),v])]);
function matchFilm(films,title){
 const needle=display(title).normalize("NFKC").toLowerCase();
 const matches=films.filter(f=>f.id===title||f.title.trim().normalize("NFKC").toLowerCase()===needle);
 if(matches.length>1)throw Error("동명 작품이 여러 편입니다. 작품 ID로 지정하세요.");
 return matches[0];
}
export function rowBody(kind,raw,films,date1904){
 const body=Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,display(v)]));
 if(body.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email))throw Error("이메일 형식을 확인하세요.");
 if(kind==="film"){
   if(!body.title)throw Error("작품명이 필요합니다.");
   for(const [key,min,max] of [["year",1880,2150],["runtime",1,1500]])if(body[key]&&(!Number.isInteger(Number(body[key]))||Number(body[key])<min||Number(body[key])>max))throw Error(fields.film[key][0]+" 값을 확인하세요.");
   for(const key of ["imdb","tmdb","trailer","screener","promo","posterUrl"]){
     if(!body[key])continue;
     let u;try{u=new URL(body[key]);}catch{}
     if(u?.protocol!=="https:"||u.username||u.password)throw Error("HTTPS 링크를 확인하세요.");
   }
   if(body.extraLinks){
     body.extraLinks=body.extraLinks.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
     if(body.extraLinks.length>20||body.extraLinks.some(v=>{try{const u=new URL(v);return u.protocol!=="https:"||!!u.username||!!u.password;}catch{return true;}}))throw Error("기타 링크는 HTTPS 주소를 한 줄에 한 개씩 입력하세요.");
   }else delete body.extraLinks;
   body.mediaLogins={};
   for(const slot of ["screener","promo"]){
     const pair={};
     for(const [field,key] of [[slot+"User","user"],[slot+"Password","password"]]){
       const value=raw[field];
       if(typeof value==="number")throw Error("아이디와 패스워드는 텍스트 형식으로 입력하세요.");
       if(value!==undefined&&value!==""){if(typeof value!=="string"||value.length>512)throw Error("영상 로그인 정보를 확인하세요.");pair[key]=value;}
       delete body[field];
     }
     if(Object.keys(pair).length)body.mediaLogins[slot]=pair;
   }
   return body;
 }
 body.start=instantText(raw.start,raw.date,date1904);body.end=instantText(raw.end,raw.date,date1904);
 if(toInstant(body.end)<=toInstant(body.start))throw Error("종료는 시작 이후여야 합니다.");
 if(!body.venue)throw Error("장소가 필요합니다.");
 delete body.date;
 if(kind==="screening"){
   if(!body.title)throw Error("상영작 제목이 필요합니다.");
   if(body.sequence){
     if(!/^\d+$/.test(body.sequence)||!Number.isSafeInteger(Number(body.sequence))||Number(body.sequence)<1||Number(body.sequence)>999999)throw Error("순서는 1부터 999999까지 정수로 입력하세요.");
     body.sequence=Number(body.sequence);
   }else delete body.sequence;
   const f=matchFilm(films,body.title);
   body.filmIds=f?[f.id]:[];body.manualTitle=f?"":body.title;
   const app=rsvpStates.get(normalize(body.rsvpApplied));
   if(body.rsvp || (body.rsvpApplied&&!statusOptions.rsvpApplied.includes(body.rsvpApplied)&&app)){
     const legacy=rsvpStates.get(normalize(body.rsvp||body.rsvpApplied));
     if(!legacy)throw Error("이전 RSVP 값을 확인하세요.");
     body.rsvp=legacy;
     if(app&&!statusOptions.rsvpApplied.includes(body.rsvpApplied))delete body.rsvpApplied;
   }
   for(const [key,options] of Object.entries(statusOptions)){
     if(!body[key]){delete body[key];continue;}
     if(!options.includes(body[key]))throw Error(fields.screening[key][0]+" 값을 확인하세요.");
   }
   delete body.title;
 }else{
   if(!body.companyName&&!body.meetingTitle)throw Error("미팅명 또는 세일즈사가 필요합니다.");
   body.filmIds=(body.films||"").split("|").map(v=>v.trim()).filter(Boolean).map(v=>{
     const f=matchFilm(films,v);if(!f)throw Error("관련 작품을 찾을 수 없습니다: "+v);return f.id;
   });
   delete body.films;
 }
 return body;
}
const venueKey=value=>display(value).normalize("NFKC").replace(/\s+/g," ").toLowerCase();
function linkScreeningVenue(body,data){
 if(!data.venues||!data.rooms)return "";
 const venueText=venueKey(body.venue);
 const matches=data.venues.filter(v=>[v.name,...(v.aliases||[])].some(name=>venueKey(name)===venueText));
 if(!matches.length){
   body.venueId=null;body.roomId=null;
   return "신규 극장 등록 후보 · 일정에 장소명만 저장";
 }
 if(matches.length!==1)throw Error("같은 이름의 극장이 여러 곳입니다. 정확한 극장명을 입력하세요.");
 const venue=matches[0];
 if(!venue.active)throw Error("비활성 극장입니다. 현재 사용할 극장을 확인하세요.");
 body.venueId=venue.id;body.venue=venue.name;body.roomId=null;
 if(!body.auditorium)return venue.address||"";
 const roomText=venueKey(body.auditorium);
 const rooms=data.rooms.filter(room=>room.venueId===venue.id&&[room.name,room.number,...(room.aliases||[])].some(name=>name!=null&&venueKey(name)===roomText));
 if(rooms.length!==1||!rooms[0].active)throw Error("선택한 극장에 해당하는 활성 상영관을 확인하세요.");
 const room=rooms[0];body.roomId=room.id;body.auditorium=room.name;
 return [room.name,room.seats==null?"":room.seats+"석",venue.address].filter(Boolean).join(" · ");
}
export function duplicateKey(kind,body){
 const text=v=>String(v??"").trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase();
 if(kind==="film")return JSON.stringify([text(body.title),Number(body.year)||"",text(body.country),text(body.director)]);
 const identity=kind==="screening"?(body.filmIds?.[0]||"manual:"+text(body.manualTitle)):text(body.companyName)||"meeting:"+text(body.meetingTitle);
 const place=kind==="screening"&&body.venueId?{venueId:body.venueId}:text(body.venue);
 const room=body.roomId?{roomId:body.roomId}:text(body.auditorium);
 return JSON.stringify([kind,body.start.length===16?toInstant(body.start):body.start,place,identity,...(kind==="screening"&&room?[room]:[])]);
}
export function previewSheet(sheet,kind,films,date1904=false,data={}){
 const existing=kind==="film"?films:(data.events||[]).filter(e=>e.kind===kind).map(e=>({...e,companyName:data.companies?.find(c=>c.id===e.company)?.name}));
 const identities=new Set(existing.map(record=>duplicateKey(kind,record)));
 const aliases=new Map();
 for(const [key,labels] of Object.entries(fields[kind])) for(const label of [...labels,key])aliases.set(normalize(label),key);
 if(kind==="screening")aliases.set("rsvp","rsvp");
 const columns=new Map(),seen=new Set(),head=sheet.getRow(1);
 head.eachCell((cell,index)=>{const key=aliases.get(normalize(cellValue(cell)));if(!key)return;
   if(seen.has(key))throw Error("중복된 열 제목: "+(fields[kind][key]?.[0]||key));seen.add(key);columns.set(index,key);
 });
 // Prior templates used a single 상영관 column as the venue. Retain that meaning when no theater column exists.
 if(kind==="screening"&&seen.has("auditorium")&&!seen.has("venue")){
   for(const [index,key] of columns)if(key==="auditorium")columns.set(index,"venue");
   seen.add("venue");
 }
 const required=kind==="film"?["title"]:kind==="screening"?["title","start","end","venue"]:["start","end","venue"];
 for(const key of required)if(!seen.has(key))throw Error("첫 행에 ‘"+fields[kind][key][0]+"’ 열이 필요합니다.");
 if(kind==="meeting"&&!seen.has("companyName")&&!seen.has("meetingTitle"))throw Error("미팅명 또는 세일즈사 열이 필요합니다.");
 const rows=[];
 sheet.eachRow((row,num)=>{
   if(num===1)return;
   const raw={};
   try{
     for(const [index,key] of columns){
       const cell=row.getCell(index);raw[key]=cellValue(cell);
       if(key==="contactInfo"&&typeof raw[key]==="number"){
         if(Number.isSafeInteger(raw[key])&&/^0{2,}$/.test(cell.numFmt||""))raw[key]=String(raw[key]).padStart(cell.numFmt.length,"0");
         else throw Error("전화번호는 앞자리 0과 국가번호를 보존하도록 텍스트 형식으로 입력하세요.");
       }
     }
     if(!Object.values(raw).some(v=>display(v)!==""))return;
     const body=rowBody(kind,raw,films,date1904);
     const venuePreview=kind==="screening"?linkScreeningVenue(body,data):"";
     const identity=duplicateKey(kind,body),duplicate=identities.has(identity);
     identities.add(identity);
     rows.push({num,label:display(raw.title||raw.meetingTitle||raw.companyName),body,venuePreview,state:duplicate?"중복 제외":"대기"});
   }catch(e){rows.push({num,label:display(raw.title||raw.meetingTitle||raw.companyName),problem:e.message,state:"오류"});}
   if(rows.length>2000)throw Error("한 번에 2,000행까지 가져올 수 있습니다. 파일을 나눠 주세요.");
 });
 if(!rows.length)throw Error("첫 행 아래에 가져올 자료를 입력하세요.");
 return rows;
}
export async function readWorkbook(file){
 if(!file||!file.name.toLowerCase().endsWith(".xlsx"))throw Error("엑셀 통합 문서(.xlsx)를 선택하세요.");
 if(file.size>12*1024*1024)throw Error("12MB 이하의 엑셀 파일을 선택하세요.");
 const Excel=await excelJS(),book=new Excel.Workbook();
 try{await book.xlsx.load(await file.arrayBuffer());}catch{throw Error("엑셀 파일을 읽을 수 없습니다. 암호를 해제하고 .xlsx 형식으로 저장하세요.");}
 if(!book.worksheets.length)throw Error("시트가 없습니다.");return book;
}
export function importView(s,k,state){
 if(!canCreate(s,k))return link(k,"목록으로")+empty("pin","온라인 편집 권한이 필요합니다.");
 const rows=state?.rows||[],book=state?.book,busy=state?.busy;
 const pending=rows.filter(r=>!r.problem&&!["저장 완료","중복 제외"].includes(r.state)).length;
 const invalid=rows.filter(r=>r.problem).length;
 const counts=rows.length?'<p class="meta" role="status">저장 성공 '+rows.filter(r=>r.state==="저장 완료").length+' · 실패 '+rows.filter(r=>r.problem||["실패","재시도"].includes(r.state)).length+' · 중복 제외 '+rows.filter(r=>r.state==="중복 제외").length+' · 대기 '+rows.filter(r=>r.state==="대기").length+'</p>':"";
 const controls='<div class="panel import-panel"><div class="entry-actions"><label class="btn file-button">엑셀 파일 선택<input id="workbook-file" type="file" accept=".xlsx" '+(busy?"disabled":"")+'></label>' + templateLink(k) + '</div><p class="meta">.xlsx · 첫 행은 열 제목입니다. 파일을 선택하면 저장할 행을 먼저 확인할 수 있습니다.</p>'+
 (book?'<label class="field">시트 선택<select id="workbook-sheet" '+(busy?"disabled":"")+'>'+book.worksheets.map(sh=>'<option value="'+sh.id+'" '+(sh.id===state.sheetId?"selected":"")+'>'+esc(sh.name)+'</option>').join("")+'</select></label>':"")+'</div>';
 const caption=rows.length?'<div class="sectionhead"><h2>미리보기 · '+rows.length+'행</h2><button class="primary" data-action="import-save" '+(busy||!pending||invalid?"disabled":"")+'>'+(busy?"저장 중…":pending?pending+"행 저장":"저장 완료")+'</button></div>':"";
 const table=rows.length?'<div class="import-rows"><table><thead><tr><th>엑셀 행</th><th>작품 / 미팅</th><th>일시 / 세일즈사</th><th>상태</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+r.num+'</td><td>'+esc(r.label)+'</td><td>'+esc(r.body?.start?.replace("T"," ")||r.body?.companyName||"")+(r.venuePreview?'<br><small>'+esc(r.venuePreview)+'</small>':'')+'</td><td>'+esc(r.problem||r.message||r.state)+'</td></tr>').join("")+'</tbody></table></div>':"";
 return link(s.returnTo?.path||k,s.returnTo?.path==="home"?"홈으로":"목록으로","btn back","back")+title("EXCEL IMPORT",sheetNames[k]+" 엑셀 가져오기")+controls+(state?.error?'<p class="notice" role="alert">'+esc(state.error)+'</p>':"")+(invalid?'<p class="notice">오류가 있는 행을 엑셀에서 수정한 뒤 파일을 다시 선택하세요.</p>':"")+caption+counts+table;
}
