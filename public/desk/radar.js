import {rowBody,duplicateKey} from "./excel.js";


const columns={
 title:["작품 제목","작품명","제목"], originalTitle:["원제"], koreanTitle:["한국어 제목","한글 제목"],
 year:["제작년도","제작연도"],director:["감독"],genre:["장르"],productionCountries:["제작국가","제작 국가","제작국"],
 imdb:["IMDb 링크"],posterUrl:["포스터 이미지 URL"],trailerUrl:["유튜브 예고편 링크"],alternateTrailerUrl:["추가 예고편 링크"],
 synopsis:["한국어 시놉시스"],synopsisEn:["영문 시놉시스"],sales:["세일즈사 / 배급사","세일즈사"],
 salesPhone:["세일즈사 전화번호"],salesEmail:["세일즈사 공개 이메일","세일즈사 이메일"],
 salesContactName:["세일즈사 담당자","세일즈사 담당자명","담당자명"],contact:["공개 컨택 포인트","세일즈사 홈페이지"]
};
const normalize=v=>String(v??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g,"");
const headers=new Map(Object.entries(columns).flatMap(([key,labels])=>labels.map(l=>[normalize(l),key])));
const clean=v=>typeof v==="string"||typeof v==="number"?String(v).trim():"";
function cellText(cell){
 const v=cell.value;
 if(v instanceof Date)return v.toISOString();
 if(typeof v==="boolean")return v?"예":"아니오";
 if(v?.hyperlink)return v.hyperlink;
 if(v?.richText)return v.richText.map(t=>t.text).join("");
 if(v?.formula)return clean(v.result);
 return clean(v);
}
function canonicalImdb(value){
 try{
   const u=new URL(value);
   if(!/^(www\.|m\.)?imdb\.com$/i.test(u.hostname))return "";
   return /^\/title\/(tt\d+)(?:\/|$)/i.exec(u.pathname)?.[1].toLowerCase()||"";
 }catch{return "";}
}
function radarBody(m){
 const extraLinks=[m.contact,m.alternateTrailerUrl].map(clean).filter(v=>/^https:\/\//i.test(v));
 const id=canonicalImdb(m.imdb);
 return rowBody("film",{
   title:clean(m.title)||clean(m.koreanTitle)||clean(m.originalTitle),year:clean(m.year),
   director:clean(m.director),genre:clean(m.genre),country:Array.isArray(m.productionCountries)?m.productionCountries.map(clean).filter(Boolean).join(", "):clean(m.productionCountries),
   imdb:id?"https://www.imdb.com/title/"+id+"/":clean(m.imdb),posterUrl:clean(m.posterUrl),trailer:clean(m.trailerUrl),
   synopsis:clean(m.synopsis)||clean(m.synopsisEn),companyName:clean(m.sales),contact:clean(m.salesContactName),
   contactInfo:clean(m.salesPhone),email:clean(m.salesEmail),extraLinks:[...new Set(extraLinks)].join("\n")
 },[],false);
}
export function previewRadarSheet(sheet,films){
 const rows=[],ids=new Set(films.map(f=>canonicalImdb(f.imdb)).filter(Boolean));
 const identities=new Set(films.map(f=>duplicateKey("film",f)));
 function append(m,num){
   if(rows.length>=2000)throw Error("한 번에 2,000편까지 가져올 수 있습니다.");
   const label=clean(m?.title)||clean(m?.koreanTitle)||clean(m?.originalTitle);
   try{
     if(!m||typeof m!=="object")throw Error("작품 정보를 확인하세요.");
     const body=radarBody(m),identity=duplicateKey("film",body),imdb=canonicalImdb(body.imdb);
     const duplicate=identities.has(identity)||Boolean(imdb&&ids.has(imdb));
     identities.add(identity);if(imdb)ids.add(imdb);
     rows.push({num,label,body,selected:!duplicate,state:duplicate?"중복 제외":"대기"});
   }catch(e){rows.push({num,label,problem:e.message,selected:false,state:"오류"});}
 }
 const extras=new Map(),keys=new Map();
 sheet.getRow(1).eachCell((c,i)=>{const label=cellText(c),key=headers.get(normalize(label));if(key)keys.set(i,key);
 if(["원제","한국어 제목","영문 시놉시스","관심작","주연","IMDb 평점","IMDb 투표 수","세일즈사 구분","공개 컨택 포인트","컨택 메모","세일즈사 확인 출처","세일즈사 확인일시","작품 등록일시","마지막 수정일시"].includes(label))extras.set(i,label);});
 const known=new Set(keys.values());
 if(!["title","originalTitle","koreanTitle"].some(k=>known.has(k))||!known.has("imdb"))throw Error("필름레이더 작품 목록에서 받은 엑셀 파일을 선택하세요.");
 sheet.eachRow((row,i)=>{
   if(i===1)return;
   const m={};
   for(const [index,key] of keys)m[key]=cellText(row.getCell(index));
   if(Object.values(m).some(Boolean)){
     append(m,i);const body=rows.at(-1)?.body;
     if(body)body.radarNotes=[...extras].map(([col,label])=>{const v=cellText(row.getCell(col));return v?label+" · "+v:"";}).filter(Boolean).join("\n");
   }
 });
 if(!rows.length)throw Error("가져올 작품이 없습니다.");
 return rows;
}
const radarOrigin="";
function eligibleMovie(movie){
 return Boolean(clean(movie?.id)&&clean(movie?.title)&&Array.isArray(movie.licenseStatuses)&&
   movie.licenseStatuses.every(s=>typeof s==="string"&&s.trim().toUpperCase()!=="DROP"));
}
export function liveRadarTitles(movies){
 if(!Array.isArray(movies))throw Error("필름레이더 목록을 확인할 수 없습니다.");
 const titles=new Map();
 for(const movie of movies){
   if(!eligibleMovie(movie))continue;
   const id=clean(movie.id);
   titles.set(id,{id,title:clean(movie.title),year:clean(movie.year)});
 }
 return [...titles.values()];
}
export function liveRadarBody(movie,selectedId){
 if(!eligibleMovie(movie)||clean(movie.id)!==selectedId)throw Error("가져올 수 있는 작품인지 필름레이더에서 다시 확인하세요.");
 const prepared={...movie};
 const notes=[["원제",movie.originalTitle],["한국어 제목",movie.koreanTitle],["영문 시놉시스",movie.synopsisEn],["주연",movie.starring],["IMDb 평점",movie.imdbRating],["IMDb 투표 수",movie.imdbVotes],["컨택 메모",movie.contactNote],["진행 상태",movie.licenseStatuses.join(", ")]];
 // A valid source movie can have multiple emails or an older HTTP media link.
 // Preserve original values in notes when the EFM field accepts a narrower format.
 for(const [key,label] of [["imdb","IMDb"],["posterUrl","포스터"],["trailerUrl","예고편"],["alternateTrailerUrl","추가 예고편"],["contact","공개 컨택 포인트"]]){
   const value=clean(movie[key]);if(!value)continue;
   let url;try{url=new URL(value);}catch{}
   if(url?.protocol==="https:"&&!url.username&&!url.password)continue;
   notes.push([label,value]);prepared[key]="";
 }
 const email=clean(movie.salesEmail);
 if(email&&!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)){
   notes.push(["세일즈사 이메일",email]);
   prepared.salesEmail=email.split(/[;,\s]+/).find(part=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part))||"";
 }
 const year=Number(movie.year);
 if(clean(movie.year)&&(!Number.isInteger(year)||year<1880||year>2150)){notes.push(["제작년도",movie.year]);prepared.year="";}
 const body=radarBody(prepared);
 body.radarNotes=notes.map(([k,v])=>[k,clean(v)]).filter(([,v])=>v).map(([k,v])=>k+" · "+v).join("\n");
 return body;
}
export function openRadarPicker(editor,apply){
 if(!editor||document.querySelector("#radar-picker"))return;
 const dialog=document.createElement("dialog");
 dialog.id="radar-picker";
 dialog.setAttribute("aria-labelledby","radar-live-heading");
 dialog.innerHTML='<header class="dialog-heading"><h2 id="radar-live-heading">필름레이더 관리자 작품</h2><button type="button" data-close>닫기</button></header><p role="status" aria-live="polite"></p><button type="button" data-connect>필름레이더 다시 연결</button><label class="field" hidden>제목 검색<input type="search"></label><div class="catalog-options"></div>';
 document.body.append(dialog);
 const status=dialog.querySelector("[role=status]"),list=dialog.querySelector(".catalog-options");
 const search=dialog.querySelector("input"),retry=dialog.querySelector("[data-connect]");
 let popup,nonce,timer,poll,titles=[],selectedId="",phase="connecting";
 function paint(){
   const query=search.value.trim().toLocaleLowerCase();
   const filtered=titles.filter(f=>f.title.toLocaleLowerCase().includes(query));
   list.replaceChildren();
   const choices=document.createDocumentFragment();
   for(const f of filtered){
     const button=document.createElement("button");
     button.type="button";button.dataset.choice=f.id;button.textContent=f.title+(f.year?" · "+f.year:"");
     choices.append(button);
   }
   list.append(choices);
   status.textContent=titles.length?(filtered.length+"편 · 가져올 작품을 선택하세요."):"가져올 관리자 작품이 없습니다.";
 }
 function release(){
   clearTimeout(timer);clearInterval(poll);
   try{popup?.close();}catch{}
   popup=null;
 }
 function failed(message){
   release();phase="failed";list.replaceChildren();titles=[];selectedId="";
   search.closest("label").hidden=true;retry.hidden=false;status.textContent=message;retry.focus();
 }
 function deadline(ms,message){clearTimeout(timer);timer=setTimeout(()=>failed(message),ms);}
 function connect(){
   release();phase="connecting";nonce=crypto.randomUUID();retry.hidden=true;
   status.textContent="필름레이더 창에서 관리자 작품 연결을 승인하세요.";
   if(!radarOrigin){alert("Jaye 전용 필름레이더 주소를 먼저 연결하세요.");return;}
   popup=window.open(radarOrigin+"/efm-import#"+nonce,"_blank","popup,width=600,height=680");
   if(!popup){failed("팝업이 차단됐습니다. 팝업을 허용한 뒤 다시 연결하세요.");return;}
   deadline(180000,"연결 시간이 지났습니다. 필름레이더를 다시 연결하세요.");
   poll=setInterval(()=>{if(popup?.closed)failed("필름레이더 창과의 연결이 종료됐습니다. 다시 연결하세요.");},750);
 }
 function receive(event){
   if(!popup||event.source!==popup||event.origin!==radarOrigin||event.data?.nonce!==nonce)return;
   const msg=event.data;
   if(msg.type==="efm-radar-error"){failed(clean(msg.message)||"관리자 작품 조회에 실패했습니다.");return;}
   if(msg.type==="efm-radar-ready"&&phase==="connecting"){
     phase="loading";status.textContent="관리자 작품 목록을 불러오는 중…";
     deadline(30000,"목록을 불러오지 못했습니다. 다시 연결하세요.");
     popup.postMessage({type:"efm-radar-list",nonce},radarOrigin);
   }else if(msg.type==="efm-radar-titles"&&phase==="loading"){
     try{titles=liveRadarTitles(msg.movies);}catch(error){failed(error.message);return;}
     clearTimeout(timer);phase="choosing";search.closest("label").hidden=false;paint();search.focus();
   }else if(msg.type==="efm-radar-film"&&phase==="detail"&&clean(msg.id)===selectedId){
     try{
       const body=liveRadarBody(msg.movie,selectedId);
       if(dialog.open&&editor.isConnected)apply(body);
       dialog.close();
     }catch(error){failed(error.message);}
   }
 }
 const observer=new MutationObserver(()=>{if(!editor.isConnected)dialog.close();});
 observer.observe(editor.closest("main"),{childList:true,subtree:true});
 dialog.addEventListener("close",()=>{release();observer.disconnect();window.removeEventListener("message",receive);dialog.remove();},{once:true});
 dialog.addEventListener("click",event=>{
   if(event.target.closest("[data-close]")){dialog.close();return;}
   if(event.target.closest("[data-connect]")){connect();return;}
   const button=event.target.closest("[data-choice]");
   if(!button||phase!=="choosing")return;
   selectedId=button.dataset.choice;phase="detail";
   status.textContent="선택한 작품을 필름레이더에서 다시 확인하는 중…";
   deadline(30000,"작품을 불러오지 못했습니다. 다시 연결하세요.");
   popup.postMessage({type:"efm-radar-get",id:selectedId,nonce},radarOrigin);
 });
 search.addEventListener("input",()=>{if(phase==="choosing")paint();});
 window.addEventListener("message",receive);dialog.showModal();connect();
}
