import {esc,link,title} from "./views.js";
const field=(label,key,value="",type="text")=>'<label class="field">'+esc(label)+'<input data-key="'+key+'" type="'+type+'" value="'+esc(value)+'"></label>';
const companyByName=(data,name)=>data.companies.find(c=>c.name.trim().toLowerCase()===name.trim().toLowerCase());
const options=(rows,id)=>'<option value="">선택</option>'+rows.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===id?"selected":"")+'>'+esc(x.name)+'</option>').join("");
const editable=s=>s.mode==="online"&&s.data.access.film;
export const companyLink=(d,id)=>{const c=d.companies.find(x=>x.id===id);return c?link("company/"+c.id,c.name,"btn company-link"):"";};
const panel=(name,body)=>'<details class="panel" open><summary>'+esc(name)+'</summary>'+body+'</details>';
const para=text=>text?'<p>'+esc(text)+'</p>':"";
const lineup=(d,id)=>d.films.filter(f=>f.company===id||f.salesRights?.some(r=>r.companyId===id));
export function companyPage(s,id,edit){
 const d=s.data,c=d.companies.find(x=>x.id===id);
 if(!c)return para("회사 정보를 찾을 수 없습니다.");
 const header=link("film","작품 목록","btn back")+title("SALES COMPANY",c.name,editable(s)&&!edit?link("company/"+id+"/edit","회사·담당자 수정","btn primary"):"");
 if(edit&&editable(s))return header+'<form id="editor" data-kind="company" data-id="'+esc(id)+'" data-version="'+Number(c.contactRevision||0)+'"><section class="panel fields">'+
 [["회사명","name"],["국가","country"],["홈페이지","website"],["별칭","aliases"],["공유 상담 기록","notes"]].map(([label,key])=>'<label class="field">'+label+'<input name="'+key+'" value="'+esc(c[key])+'"></label>').join("")+
 '</section><section class="panel"><h2>담당자</h2><div data-people></div><button type="button" data-add-person>담당자 추가</button></section><button class="primary" type="button" data-action="save-record">저장</button><p id="form-error" role="alert"></p></form>';
 return header+panel("회사 정보",[c.country,c.website,c.aliases,c.notes].map(para).join(""))+
 panel("담당자",((c.people||[]).map(p=>para([p.contact,p.job,p.email,p.contactInfo,p.active?"":"비활성"].filter(Boolean).join(" · "))).join("")||para([c.contact,c.email,c.contactInfo].filter(Boolean).join(" · "))))+
 panel("관련 작품",'<div class="desk-button-group">'+lineup(d,id).map(f=>link("film/"+f.id,f.title)).join("")+'</div>')+
 panel("관련 일정",'<div class="desk-button-group">'+d.events.filter(e=>e.company===id).map(e=>link(e.kind+"/"+e.id,[e.start.slice(0,10),e.meetingTitle||e.manualTitle||d.films.find(f=>f.id===e.primaryFilm)?.title||c.name].join(" · "))).join("")+'</div>');
}
function addRow(box,html,id){const row=document.createElement("fieldset");row.className="fields";row.dataset.row=id;row.innerHTML=html;box.append(row);return row;}
function person(box,p={}){
 const row=addRow(box,[["성명","contact"],["직함","job"],["이메일","email"],["전화번호","contactInfo"]].map(([l,k])=>field(l,k,p[k],k==="email"?"email":"text")).join("")+'<label><input data-active type="checkbox"> 활성</label>',p.id||crypto.randomUUID());
 row.querySelector("[data-active]").checked=p.active!==false;
}
function right(box,d,r={}){
 const row=addRow(box,'<label class="field">세일즈사<select data-key="companyId">'+options(d.companies,r.companyId)+'</select></label>'+[["지역","territory"],["권리 범위","rights"],["기간","period"],["근거","source"]].map(([l,k])=>field(l,k,r[k])).join("")+'<button type="button" data-unlink>이 관계 해제</button>',r.id||crypto.randomUUID());
 row.querySelector("[data-unlink]").onclick=()=>row.remove();
}
export function initIntegration(form,d,preselect){
 if(!form)return;
 const kind=form.dataset.kind,id=form.dataset.id;
 if(kind==="company"){
   const box=form.querySelector("[data-people]");for(const p of d.companies.find(c=>c.id===id)?.people||[])person(box,p);
   form.querySelector("[data-add-person]").onclick=()=>person(box);return;
 }
 if(!["film","screening","meeting"].includes(kind))return;
 const record=kind==="film"?d.films.find(f=>f.id===id):d.events.find(e=>e.id===id);
 if(preselect&&!id&&kind!=="film"&&d.films.some(f=>f.id===preselect)){
   form.elements.filmIds.value=preselect;
 }
 const renderPeople=()=>{
   const c=companyByName(d,form.elements.companyName.value);
   const control=form.elements.contactId,was=control.dataset.company===c?.id?control.value:undefined;
   control.innerHTML=options((c?.people||[]).filter(p=>p.active||p.id===record?.contactId).map(p=>({id:p.id,name:p.contact})),was??record?.contactId);
   control.dataset.company=c?.id||"";
   if(kind==="meeting"){
     const items=lineup(d,c?.id||"");
     const target=form.querySelector("[data-lineup]");target.replaceChildren();
     for(const f of items){const btn=document.createElement("button");btn.type="button";btn.textContent=f.title;btn.onclick=()=>{
       const option=[...form.elements.filmIds.options].find(o=>o.value===f.id);if(option){option.selected=true;form.elements.filmIds.dispatchEvent(new Event("change",{bubbles:true}));}
     };target.append(btn);}
   }
 };
 form.elements.companyName.addEventListener("input",renderPeople);renderPeople();
 if(kind==="film"){const box=form.querySelector("[data-rights]");for(const r of record?.salesRights||[])right(box,d,r);
 form.querySelector("[data-add-right]").onclick=()=>right(box,d);}
 const newTitle=form.elements.newFilmTitle;
 if(newTitle){const line=form.querySelector("[data-title-candidates]");newTitle.oninput=()=>{
   const term=newTitle.value.trim().toLowerCase();
   if(kind==="screening"){form.elements.filmIds.required=!term&&form.elements.filmSource.value==="registered";form.elements.manualTitle.required=!term&&form.elements.filmSource.value==="manual";}
   line.textContent=term?d.films.filter(f=>f.title.toLowerCase().includes(term)).map(f=>[f.title,f.year,f.director].filter(Boolean).join(" · ")).slice(0,12).join(" / "):"";
 };}
}
export function integrationPayload(form,body){
 for(const [selector,key] of [["[data-people]","people"],["[data-rights]","salesRights"]]){
   const box=form.querySelector(selector);if(!box)continue;
   body[key]=[...box.children].map(row=>({id:row.dataset.row,...Object.fromEntries([...row.querySelectorAll("[data-key]")].map(i=>[i.dataset.key,i.value])),...(key==="people"?{active:row.querySelector("[data-active]").checked}:{})}));
 }
 if(body.newFilmTitle?.trim()){
   if(!form.elements.createLinkedFilm.checked)throw Error("후보를 확인하고 신규 작품 생성에 체크하세요.");
   const title=body.newFilmTitle.trim(),year=body.newFilmYear||"";
   if(form.dataset.newTitle!==title){form.dataset.newTitle=title;form.dataset.newId=crypto.randomUUID();}
   body.newFilm={id:form.dataset.newId,title,year};
   if(form.dataset.kind==="screening"){body.filmIds=[];body.manualTitle="";}
 }
 delete body.newFilmTitle;delete body.newFilmYear;delete body.createLinkedFilm;
}
export function sharedReports(d,filmId){
 return d.events.filter(e=>e.kind==="screening"&&e.filmIds.includes(filmId)).map(e=>link("screening/"+e.id,e.start.slice(0,10)+" · "+e.venue,"quiet")+para([e.sharedRating?e.sharedRating+"/5":"",e.sharedNote].filter(Boolean).join(" · "))).join("");
}
