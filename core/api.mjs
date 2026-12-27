import {ensureVenues,venueQueries,venueSnapshot,screeningVenue,manageVenue} from "./venues.mjs";
import {toInstant} from "../public/desk/time.js";
import {screeningStatus,setScreeningStatus} from "../public/desk/rsvp.js";
import {lookupFilm} from "./catalog.mjs";
import {openLogin,updateLogins} from "./media-access.mjs";
import {readSettings,manageSettings,lookupToken} from "./settings.mjs";
import {viewerMember,manageViewers} from "./viewers.mjs";
import {findMember} from "./enrollment.mjs";
const json = (value,status=200)=>Response.json(value,{status,headers:{"cache-control":"no-store","X-Content-Type-Options":"nosniff","Vary":"Cookie"}});
const failure=(message,status=422)=>Object.assign(new Error(message),{status});
const norm=s=>s.trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase();
function str(v,limit,required=false){
  if(v==null)v="";
  if(typeof v!=="string"||v.trim().length>limit||(required&&!v.trim()))throw failure("필수값 또는 입력 길이를 확인하세요.");
  return v.trim();
}
function externalId(link,type){
  if(!link)return "";
  let u;try{u=new URL(link);}catch{return "";}
  const host=u.hostname.toLowerCase().replace(/^www\./,"");
  if(type==="imdb"&&host==="imdb.com")return u.pathname.match(/^\/title\/(tt\d+)(?:\/|$)/i)?.[1].toLowerCase()||"";
  if(type==="tmdb"&&host==="themoviedb.org")return u.pathname.match(/^\/movie\/(\d+)(?:[-/]|$)/)?.[1]||"";
  return "";
}
function choice(v,choices){if(!choices.includes(v))throw failure("선택값을 확인하세요.");return v;}
function salesContact(input, previous) {
  const email = str(input.email ?? previous.email, 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw failure("세일즈사 이메일 주소를 확인하세요.");
  return {
    contact: str(input.contact ?? previous.contact, 160),
    contactInfo: str(input.contactInfo ?? previous.contactInfo, 320),
    email
  };
}
function href(v){const raw=str(v,1800);if(!raw)return "";try{const u=new URL(raw);if(u.protocol==="https:"&&!u.username&&!u.password)return u.href;}catch{}throw failure("HTTPS 링크를 입력하세요.");}
const uuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
async function hash(v){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");}
function poster(v){
  const p=str(v,350000);if(!p)return "";
  if(!/^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo)[A-Za-z0-9+/=]+$/.test(p))throw failure("PNG 또는 JPEG 포스터만 등록할 수 있습니다.");return p;
}
function integer(v,min,max){if(v==null||v==="")return "";const n=Number(v);if(!Number.isInteger(n)||n<min||n>max)throw failure("숫자 범위를 확인하세요.");return n;}
function venuePoint(value){
 if(value==null||value==="")return null;
 if(!Array.isArray(value)||value.length!==2||!value.every(Number.isFinite)||Math.abs(value[0])>90||Math.abs(value[1])>180)throw failure("장소 좌표를 위도, 경도 순으로 확인하세요.");
 return value;
}
function filmBody(b,review){
  const body={title:str(b.title,250,true),director:str(b.director,160),year:integer(b.year,1880,2150),country:str(b.country,120),genre:str(b.genre,120),runtime:integer(b.runtime,1,1500),synopsis:str(b.synopsis,9000),imdb:href(b.imdb),trailer:href(b.trailer),screener:href(b.screener),poster:poster(b.poster)};
  if(review){
    body.interest=choice(b.interest||"미정",["미정","관심","우선 검토","보류"]);
    body.rights=choice(b.rights||"미확인",["미확인","판매 가능 확인","판매 완료 확인"]);
    body.evidence=str(b.evidence,1800);body.evidenceDate=str(b.evidenceDate,10);
    if(body.rights!=="미확인"&&(!body.evidence||!/^\d{4}-\d{2}-\d{2}$/.test(body.evidenceDate)))throw failure("판권 근거와 확인일을 입력하세요.");
    if(body.evidenceDate){const t=Date.parse(body.evidenceDate+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==body.evidenceDate)throw failure("확인일을 확인하세요.");}
  }
  return body;
}
function allowed(member,kind){
  return ["screening","meeting"].includes(member.role) && ["film","screening","meeting"].includes(kind);
}
function budget(request){
  return (async()=>{const rd=request.body?.getReader();if(!rd)throw failure("입력 없음");let size=0,raw="";const dec=new TextDecoder();
    for(;;){const {done,value}=await rd.read();if(done)break;size+=value.length;if(size>420000){await rd.cancel();throw failure("입력 용량 초과",413);}raw+=dec.decode(value,{stream:true});}
    try{return JSON.parse(raw+dec.decode());}catch{throw failure("잘못된 입력 형식",400);}
  })();
}
export async function handle(request,db,subject,options={}){
  try{
    if(!["POST","GET"].includes(request.method))return json({error:"지원하지 않는 요청"},405);
    if(!subject)return json({error:"로그인이 필요합니다."},401);
    const q=(s,...args)=>db.prepare(s).bind(...args);
    const config=await readSettings(db);
    options={...options,screeningInvite:config.adminEmail??options.screeningInvite};
    const invite=options.invitedRole;
    const m=await findMember(db,subject,request.method==="GET"?invite:null) ?? (!invite ? await viewerMember(db,subject,options.identityEmail,request.method==="GET"):null);
    if(!m)return json({error:"이 프로젝트의 접근 권한이 없습니다."},403);
    const profile=await hash("efm-desk-2027:"+subject);
    const review=config.review??(options.reviewFields===true);
    const params=new URL(request.url).searchParams;
    if(request.method==="GET"&&params.has("contentRevision"))return json(await q("SELECT COALESCE(MAX(rowid),0) AS revision FROM writes").first());
    if(params.has("viewers"))return json(await manageViewers({request,db,m,options,config,budget}));
    await ensureVenues(db,q);
    if(params.has("venueMaster"))return json(await manageVenue({request,db,q,m,budget}));
    if(params.has("settings"))return json(await manageSettings({request,db,m,config,options,budget}));
    if(params.get("radar")==="catalog"){
      if(!allowed(m,"film"))throw failure("작품 편집 권한이 필요합니다.",403);
      if(request.method==="GET"){
        if(!params.has("filmKey"))return json((await q("SELECT film_key,title,year FROM radar_catalog WHERE subject=? ORDER BY title,year",subject).run()).results);
        const row=await q("SELECT body FROM radar_catalog WHERE subject=? AND film_key=?",subject,params.get("filmKey")).first();
        if(!row)throw failure("작품을 찾을 수 없습니다.",404);
        return json(JSON.parse(row.body));
      }
      if(request.headers.get("origin")!==new URL(request.url).origin||!request.headers.get("content-type")?.startsWith("application/json"))throw failure("동일 출처 요청이 필요합니다.",403);
      const batch=await budget(request);
      if(!Array.isArray(batch)||!batch.length||batch.length>35)throw failure("작품 수를 확인하세요.");
      const ops=[];
      for(const item of batch){
        const body={...filmBody(item,false),companyName:str(item.companyName,200),...salesContact(item,{}),posterUrl:href(item.posterUrl),radarNotes:str(item.radarNotes,30000)};
        body.extraLinks=(item.extraLinks||[]).map(href);
        const key=await hash(body.imdb||JSON.stringify([norm(body.title),body.year,norm(body.director),norm(body.country)]));
        ops.push(q("INSERT INTO radar_catalog(subject,film_key,title,year,body) VALUES(?,?,?,?,?) ON CONFLICT(subject,film_key) DO UPDATE SET title=excluded.title,year=excluded.year,body=excluded.body",subject,key,body.title,String(body.year),JSON.stringify(body)));
      }
      await db.batch(ops);return json({count:ops.length});
    }
    if(request.method==="GET"&&params.has("mediaLogin")){
      if(!allowed(m,"film"))throw failure("작품 편집 권한이 필요합니다.",403);
      const id=params.get("mediaLogin"),slot=choice(params.get("slot"),["screener","promo"]);
      if(!uuid(id))throw failure("작품을 확인하세요.");
      const row=await q("SELECT body FROM films WHERE id=?",id).first();
      if(!row)throw failure("작품을 찾을 수 없습니다.",404);
      const box=JSON.parse(row.body).mediaVault?.[slot];
      if(!box)throw failure("등록된 로그인 정보가 없습니다.",404);
      return json(await openLogin(box,id,slot,options.mediaKey));
    }
    if(request.method==="GET"&&new URL(request.url).searchParams.get("lookup")==="film"){
      if(!allowed(m,"film"))throw failure("작품 편집 권한이 필요합니다.",403);
      return json(await lookupFilm(new URL(request.url).searchParams,{token:await lookupToken(config,options),send:options.catalogFetch}));
    }
    if(request.method==="GET"){
      const [cs,fs,es,links,ps,...master]=await db.batch([
        q("SELECT id,name,sharedContact,contactRevision FROM companies ORDER BY name"),q("SELECT id,company,body,version FROM films ORDER BY title,id"),
        q("SELECT id,kind,start,end,venue,venueId,roomId,company,primaryFilm,body,version FROM events ORDER BY start,id"),
        q("SELECT event,film FROM event_films ORDER BY event,film"),q("SELECT event,body,version FROM personal WHERE subject=?",subject),...venueQueries(q),q("SELECT COALESCE(MAX(rowid),0) AS revision FROM writes")]);
      const contentRevision=master.pop().results[0].revision;
      const companyData=cs.results.map(c=>m.role==="reader" ? {id:c.id,name:c.name} :
        {id:c.id,name:c.name,contactRevision:c.contactRevision,...(c.sharedContact?JSON.parse(c.sharedContact):{})});
      const ownPersonal=new Map(ps.results.map(p=>[p.event,JSON.parse(p.body)]));
      const directories=new Map(cs.results.map(c=>[c.id,c.sharedContact?JSON.parse(c.sharedContact):{}]));
      function resolveContact(fields,id){
        if(fields.contactId&&m.role!=="reader"){
          const person=directories.get(id)?.people?.find(p=>p.id===fields.contactId);
          if(person)return {...fields,contact:person.contact,email:person.email,contactInfo:person.contactInfo};
        }
        if(fields.contactMode!=="shared" || m.role==="reader")return fields;
        const c=directories.get(id);
        return {...fields,contact:c?.contact||"",email:c?.email||"",contactInfo:c?.contactInfo||""};
      }
      return json({...venueSnapshot(master),contentRevision,profile,role:m.role,qa:options.qa===true,access:{admin:!!m.screeningAdmin,film:allowed(m,"film"),screening:allowed(m,"screening"),meeting:allowed(m,"meeting"),createMeeting:allowed(m,"meeting")},review,companies:companyData,
        films:fs.results.map(({body,...row})=>{
          const {mediaVault,...fields}=JSON.parse(body);
          if(m.role==="reader"){
            const keys=["title","originalTitle","englishTitle","cast","director","year","country","genre","runtime","synopsis","imdb","tmdb","trailer","poster","posterUrl"];
            return {...row,...Object.fromEntries(keys.filter(k=>Object.hasOwn(fields,k)).map(k=>[k,fields[k]]))};
          }
          if(allowed(m,"film"))fields.mediaAvailable={screener:!!mediaVault?.screener,promo:!!mediaVault?.promo};
          else delete fields.radarNotes;
          if(!review)for(const k of ["rights","evidence","evidenceDate","interest"])delete fields[k];
          return {...row,...resolveContact(fields,row.company)};
        }),
        events:es.results.map(({body,...row})=>{
          const {createdBy, ...fields}=JSON.parse(body);
          let visible={...fields,cancelled:fields.cancelled===true};
          if(row.kind==="screening")Object.assign(visible,screeningStatus(fields,ownPersonal.get(row.id)));
          visible=resolveContact(visible,row.company);
          if(m.role==="reader"){
            const shared=row.kind==="meeting"
              ? ["meetingTitle","manualTitle","booth","venueNotes","venuePoint","cancelled"]
              : ["manualTitle","sequence","auditorium","rsvpApplied","rsvpRegistered","venuePoint","cancelled"];
            visible=Object.fromEntries(shared.filter(k=>Object.hasOwn(visible,k)).map(k=>[k,visible[k]]));
            if(row.kind==="meeting")visible.contact=fields.contactMode==="shared"?(directories.get(row.company)?.contact||""):(fields.contact||"");
          }
          return {...row,...visible,...(row.kind==="screening"?{venueMatchStatus:row.venueId?(row.roomId||!fields.auditorium?"MATCHED":"ROOM_REVIEW"):"VENUE_REVIEW"}:{}),canEdit:allowed(m,row.kind),filmIds:links.results.filter(l=>l.event===row.id).map(l=>l.film)};
        }),
        personal:ps.results.map(({body,...row})=>{
          const personal=JSON.parse(body),event=es.results.find(e=>e.id===row.event);
          const actual=event&&JSON.parse(event.body).attended;
          if(actual)personal.attendance=actual==="관람 전"?(personal.attendance==="참석 예정"?"참석 예정":"미정"):actual;
          return {...row,...personal};
        })});
    }
    if(request.headers.get("origin")!==new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json"))throw failure("동일 출처의 JSON 요청이 필요합니다.",403);
    if(m.role==="reader")throw failure("담당자 수정 권한이 필요합니다.",403);
    const input=await budget(request);const {kind,id,version,requestId}=input||{};
    if(!["screening","meeting","film","personal","company"].includes(kind)||!(kind==="company"?/^[a-f0-9]{64}$/.test(id):uuid(id))||!uuid(requestId)||!Number.isSafeInteger(version)||version<0||!input.body||typeof input.body!=="object")throw failure("요청 형식을 확인하세요.");
    const action=input.action??"save";
    if(!["save","delete","pinVenue"].includes(action)||action==="delete"&&(kind==="personal"||version<1))throw failure("삭제할 항목과 현재 버전을 확인하세요.");
    if(action==="pinVenue"&&(!["screening","meeting"].includes(kind)||!version))throw failure("일정 위치를 확인하세요.");
    const target=kind==="company"?"film":kind==="personal"?"screening":kind;
    const isEvent=kind==="meeting"||kind==="screening";
    const oldRow=version>0 && kind!=="personal" && kind!=="company" ? await q(isEvent?"SELECT body,company,venue,venueId,roomId FROM events WHERE id=?":"SELECT body,company FROM films WHERE id=?",id).first():null;
    const previous=oldRow?JSON.parse(oldRow.body):{};
    const dg=await hash(JSON.stringify(input)),b=input.body;
    async function replay(){const r=await q("SELECT digest,result FROM writes WHERE subject=? AND request=?",subject,requestId).first();if(!r)return null;if(r.digest!==dg)throw failure("같은 요청 번호의 내용이 다릅니다.",409);return json(JSON.parse(r.result));}
    if(!allowed(m,target))throw failure("담당자 수정 권한이 필요합니다.",403);
    const prior=await replay();if(prior)return prior;
    let memoMail=null;
    if(action==="save"&&input.notifyMemo===true){
      const screening=(kind==="screening"||kind==="personal")&&m.role==="screening";
      const meeting=kind==="meeting"&&m.role==="meeting";
      const note=screening?(kind==="personal"?b.notes:b.personalNotes):meeting?b.notes:null;
      if(typeof note==="string"&&note.trim()){
        const old=screening?await q("SELECT json_extract(body,'$.notes') AS notes FROM personal WHERE event=? AND subject=?",id,subject).first():previous;
        if(note.trim()!==(old?.notes||"").trim()){
          const label=screening?"스크리닝 관람 메모":"미팅 상담 기록";
          memoMail={to:screening?(config.meetingEmail??options.meetingInvite):options.screeningInvite,subject:"[EFM DESK] "+label,
            text:label+"\n\n"+note.trim()+"\n\n"+new URL(request.url).origin+"/desk#"+(screening?"screening":"meeting")+"/"+id};
        }
      }
    }
    const ops=[];
    const guard=(s,...args)=>ops.push(q("INSERT INTO write_guard(ok) SELECT CASE WHEN ("+s+") THEN 1 ELSE 0 END",...args));
    guard("EXISTS (SELECT 1 FROM members WHERE subject=? AND role=? AND role IN ('screening','meeting'))",subject,m.role);
    const val={id,kind,version:version+1};
    if(kind==="company"){
      if(action!=="save")throw failure("연결된 세일즈사는 삭제할 수 없습니다.");
      const existing=await q("SELECT name,sharedContact FROM companies WHERE id=?",id).first();
      if(!existing)throw failure("회사를 찾을 수 없습니다.",404);
      const priorDirectory=JSON.parse(existing.sharedContact||"{}");
      const people=b.people??priorDirectory.people??[];
      if(!Array.isArray(people)||people.length>100||people.some(p=>!p||!uuid(p.id))||new Set(people.map(p=>p.id)).size!==people.length)throw failure("담당자 목록을 확인하세요.");
      if((priorDirectory.people||[]).some(p=>!people.some(item=>item.id===p.id)))throw failure("기록 보존을 위해 담당자를 비활성화하세요.");
      const name=str(b.name??existing.name,200,true);
      const directory={...priorDirectory,country:str(b.country,120),website:href(b.website),aliases:str(b.aliases,600),notes:str(b.notes,5000),
        people:people.map(p=>({...salesContact(p,{}),id:p.id,contact:str(p.contact,160,true),job:str(p.job,120),active:p.active!==false}))};
      guard("EXISTS(SELECT 1 FROM companies WHERE id=? AND contactRevision=?)",id,version);
      ops.push(q("UPDATE companies SET name=?,normalized=?,sharedContact=?,contactRevision=contactRevision+1 WHERE id=?",name,norm(name),JSON.stringify(directory),id));
    }else if(action==="pinVenue"){
      const point=venuePoint(b.venuePoint);
      if(!point)throw failure("위도와 경도를 지정하세요.");
      guard("EXISTS(SELECT 1 FROM events WHERE id=? AND kind=? AND version=?)",id,kind,version);
      ops.push(q("UPDATE events SET body=json_set(body,'$.venuePoint',json(?)),version=version+1 WHERE id=?",JSON.stringify(point),id));
    }else if(action==="delete"){
      val.deleted=true;
      // Private restoration records never enter the snapshot projection or the client write receipt.
      const table=kind==="film"?"films":"events";
      const related=kind==="film"?"json_array()":"(SELECT json_group_array(film) FROM event_films WHERE event=t.id)";
      const personal=kind==="film"?"json_array()":"(SELECT json_group_array(json_object('subject',p.subject,'body',json(p.body),'version',p.version)) FROM personal p WHERE p.event=t.id)";
      const columns=kind==="film"?["id","title","identity","company","body","version"]:["id","kind","start","end","venue","company","primaryFilm","identity","body","version","venueId","roomId"];
      const row=columns.map(c=>"'"+c+"',t."+c).join(",");
      ops.push(q("INSERT INTO deleted_records(operation,subject,kind,record_id,snapshot) SELECT ?,?,?,t.id,json_object('row',json_object("+row+"),'films',json("+related+"),'personal',json("+personal+")) FROM "+table+" t WHERE id=? AND version=?",requestId,subject,kind,id,version));
      if(kind==="film"){
        guard("EXISTS(SELECT 1 FROM films WHERE id=? AND version=?)",id,version);
        guard("NOT EXISTS(SELECT 1 FROM event_films WHERE film=?) AND NOT EXISTS(SELECT 1 FROM events WHERE primaryFilm=?)",id,id);
        ops.push(q("DELETE FROM films WHERE id=?",id));
      }else{
        guard("EXISTS(SELECT 1 FROM events WHERE id=? AND kind=? AND version=?)",id,kind,version);
        ops.push(q("DELETE FROM personal WHERE event=?",id),q("DELETE FROM event_films WHERE event=?",id),q("DELETE FROM events WHERE id=? AND kind=?",id,kind));
      }
    }else if(kind==="personal"){
      guard("EXISTS (SELECT 1 FROM events WHERE id=? AND kind='screening')",id);
      if(b.eventVersion!==undefined)guard("EXISTS(SELECT 1 FROM events WHERE id=? AND version=?)",id,b.eventVersion);
      const body=JSON.stringify({attendance:choice(b.attendance||"미정",["미정","참석 예정","관람 완료","불참"]),rating:integer(b.rating,1,5),notes:str(b.notes,5000)});
      guard("COALESCE((SELECT version FROM personal WHERE event=? AND subject=?),0)=?",id,subject,version);
      const actual=["불참","관람 완료"].includes(b.attendance)?b.attendance:"관람 전";
      ops.push(q("UPDATE events SET version=version+1,body=json_set(body,'$.attended',?) WHERE id=? AND kind='screening' AND COALESCE(json_extract(body,'$.attended'),'')<>?",actual,id,actual));
      ops.push(q("INSERT INTO personal(event,subject,body,version) VALUES(?,?,?,?) ON CONFLICT(event,subject) DO UPDATE SET body=excluded.body,version=excluded.version",id,subject,body,val.version));
    }else{
      const table=kind==="film"?"films":"events";
      const sel=table==="films"?"SELECT version FROM films WHERE id=?":"SELECT version FROM events WHERE id=? AND kind=?";
      guard("COALESCE(("+sel+"),0)=?",...[id,...(table==="events"?[kind]:[]),version]);
      if(table==="events")guard("NOT EXISTS(SELECT 1 FROM events WHERE id=? AND kind<>?)",id,kind);
      const companyName=str(b.companyName,200);
      const knownCompany=companyName?await q("SELECT id FROM companies WHERE normalized=?",norm(companyName)).first():null;
      const company=companyName?(knownCompany?.id??await hash("company:"+norm(companyName))):b.companyName===undefined?(oldRow?.company??null):null;
      if(companyName)ops.push(q("INSERT INTO companies(id,name,normalized) VALUES(?,?,?) ON CONFLICT(normalized) DO NOTHING",company,companyName,norm(companyName)));
      const contactMode=choice(b.contactMode??previous.contactMode??"local",["local","shared"]);
      if(contactMode==="shared"&&!company)throw failure("공통 연락처를 연결할 회사를 선택하세요.");
      const contact=contactMode==="shared"?{contactMode}:{contactMode,...salesContact(b,previous)};
      const contactId=b.contactId??(company===oldRow?.company?previous.contactId:"")??"";
      if(contactId){
        if(!uuid(contactId)||!company)throw failure("회사와 담당자를 확인하세요.");
        guard("EXISTS(SELECT 1 FROM companies c,json_each(c.sharedContact,'$.people') p WHERE c.id=? AND json_extract(p.value,'$.id')=?)",company,contactId);
        contact.contactId=contactId;
      }
      if(b.updateShared===true){
        if(contactMode!=="shared"||!Number.isSafeInteger(b.companyRevision)||b.companyRevision<0)throw failure("공통 연락처의 현재 버전을 확인하세요.");
        const shared=salesContact(b,{});
        guard("EXISTS (SELECT 1 FROM companies WHERE id=? AND contactRevision=?)",company,b.companyRevision);
        ops.push(q("UPDATE companies SET sharedContact=json_patch(COALESCE(sharedContact,'{}'),?),contactRevision=contactRevision+1 WHERE id=?",JSON.stringify(shared),company));
      }
      if(kind==="film"){
        let body={...filmBody(b,review),radarNotes:str(b.radarNotes??previous.radarNotes,30000),tmdb:href(b.tmdb??previous.tmdb),posterUrl:href(b.posterUrl??previous.posterUrl),...contact};
        for(const key of ["originalTitle","englishTitle","cast","reviewStage","mg","rightsScope"])body[key]=str(b[key]??previous[key],900);
        body.salesRights=b.salesRights??previous.salesRights??[];
        if(!Array.isArray(body.salesRights)||body.salesRights.length>100)throw failure("판권 관계 수를 확인하세요.");
        const relations=new Set();
        body.salesRights=body.salesRights.map(row=>{
          if(!row||!uuid(row.id)||relations.has(row.id)||!/^([a-f0-9]{64})$/.test(row.companyId))throw failure("판권 관계를 확인하세요.");
          relations.add(row.id);guard("EXISTS(SELECT 1 FROM companies WHERE id=?)",row.companyId);
          return {id:row.id,companyId:row.companyId,territory:str(row.territory,160),rights:str(row.rights,300),period:str(row.period,160),source:str(row.source,400)};
        });
        const external={imdb:externalId(body.imdb,"imdb"),tmdb:externalId(body.tmdb,"tmdb")};
        for(const [key,value] of Object.entries(external)){
          if(!value)continue;
          const matches=(await q("SELECT id,json_extract(body,?) AS url FROM films WHERE id<>?","$."+key,id).run()).results;
          if(matches.some(f=>externalId(f.url,key)===value))throw failure("외부 식별자가 기존 작품과 겹칩니다. 작품을 확인하세요.",409);
          guard("NOT EXISTS(SELECT 1 FROM films WHERE id<>? AND json_extract(body,?)=?)",id,"$.external."+key,value);
        }
        body.external=external;
        body.promo=href(b.promo??previous.promo);
        const links=b.extraLinks??previous.extraLinks??[];
        if(!Array.isArray(links)||links.length>20)throw failure("기타 링크는 최대 20개까지 등록할 수 있습니다.");
        body.extraLinks=links.map(href).filter(Boolean);
        body.mediaVault=await updateLogins(previous.mediaVault,b.mediaLogins,id,options.mediaKey);
        if(!review && version>0){
          for(const k of ["rights","evidence","evidenceDate","interest"])if(k in previous)body[k]=previous[k];
        }
        const key=JSON.stringify([norm(body.title),body.year,norm(body.country),norm(body.director)]);
        ops.push(q("INSERT INTO films(id,title,identity,company,body,version) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,identity=excluded.identity,company=excluded.company,body=excluded.body,version=excluded.version",id,body.title,key,company,JSON.stringify(body),val.version));
      }else{
        let start,end;try{start=toInstant(b.start);end=toInstant(b.end);}catch(e){throw failure(e.message);}
        if(end<=start)throw failure("종료는 시작 이후여야 합니다.");
        if(!Array.isArray(b.filmIds)||b.filmIds.length>50||!b.filmIds.every(uuid))throw failure("연계 작품을 확인하세요.");
        const ids=[...new Set(b.filmIds)].sort();
        if(kind==="meeting"&&oldRow&&oldRow.company!==company&&b.confirmCompanyUnlink!==true){
          const before=(await q("SELECT film FROM event_films WHERE event=?",id).run()).results;
          if(before.some(link=>!ids.includes(link.film)))throw failure("회사 변경과 함께 해제할 작품을 확인하세요.",409);
        }
        if(b.newFilm){
          const newId=b.newFilm.id,title=str(b.newFilm.title,250,true),year=integer(b.newFilm.year,1880,2150);
          if(!uuid(newId)||ids.includes(newId)||ids.length>=50||kind==="screening"&&ids.length)throw failure("신규 작품 정보를 확인하세요.");
          const newBody=filmBody({title,year},false);
          const identity=JSON.stringify([norm(title),year,"",""]);
          ops.push(q("INSERT INTO films(id,title,identity,company,body,version) VALUES(?,?,?,?,?,1)",newId,title,identity,company,JSON.stringify(newBody)));
          ids.push(newId);
        }
        const manualTitle=str(b.manualTitle ?? (ids.length?"":previous.manualTitle),250);
        const meetingTitle=str(b.meetingTitle ?? previous.meetingTitle,250);
        if(kind==="screening" && !(ids.length===1&&!manualTitle||ids.length===0&&manualTitle))throw failure("등록 작품 한 편을 선택하거나 상영작 제목을 직접 입력하세요.");
        if(kind==="meeting"&&!companyName&&!meetingTitle)throw failure("미팅명 또는 세일즈사를 입력하세요.");
        const venue=str(b.venue,240,true),primary=kind==="screening"?(ids[0]||null):null;
        const identity=kind==="screening"?(primary||"manual:"+norm(manualTitle)):(company||"meeting:"+norm(meetingTitle));
        const auditorium=kind==="screening"?str(b.auditorium??previous.auditorium,160):"";
        const key=JSON.stringify([kind,start,norm(venue),identity,...(auditorium?[norm(auditorium)]:[])]);

        let status;
        if(kind==="screening"){
          try{status=setScreeningStatus(b,previous);}catch(e){throw failure(e.message);}
          if(b.personalNotes!==undefined){
            str(b.personalNotes,5000);
            if(version>0&&(!Number.isSafeInteger(b.personalVersion)||b.personalVersion<0))throw failure("나의 메모 버전을 확인하세요.");

          }
        }
        const body=kind==="meeting"
          ? {...contact,meetingTitle,createdBy:previous.createdBy??(version===0?profile:null),notes:str(b.notes??previous.notes,9000),booth:str(b.booth??previous.booth,160),venueNotes:str(b.venueNotes??previous.venueNotes,2000)}
          : {...contact,manualTitle,...status,auditorium};
        if(kind==="screening"){body.offerPrice=str(b.offerPrice??previous.offerPrice,100);body.sharedNote=str(b.sharedNote??previous.sharedNote,5000);body.sharedRating=integer(b.sharedRating??previous.sharedRating,1,5);}
        else {
          body.manualTitle=str(b.manualTitle??previous.manualTitle,250);
          for(const [key,max] of [["manualAsking",100],["manualOffer",100],["manualResult",3000]]){
            body[key]=body.manualTitle?str(b[key]??previous[key],max):"";
          }
          const prices=b.filmPrices??previous.filmPrices??{};
          if(typeof prices!=="object"||Array.isArray(prices)||b.filmPrices&&Object.keys(prices).some(key=>!ids.includes(key)))throw failure("연결된 작품의 가격을 확인하세요.");
          body.filmPrices={};
          for(const filmId of ids){
            const item=prices[filmId];if(!item)continue;
            const asking=str(item.asking,100),offer=str(item.offer,100);
            const result=str(item.result,3000);
            if(asking||offer||result)body.filmPrices[filmId]={asking,offer,...(result?{result}:{})};
          }
        }
        if(b.cancelled!==undefined&&typeof b.cancelled!=="boolean")throw failure("일정 취소 상태를 확인하세요.");
        body.cancelled=b.cancelled??previous.cancelled??false;
        const [venueId,roomId]=kind==="screening"?await screeningVenue({db,q,b,oldRow,venue,auditorium,guard}):[null,null];
        if(kind==="screening")body.sequence=integer(b.sequence??previous.sequence,1,999999);
        body.venuePoint=venuePoint(b.venuePoint!==undefined?b.venuePoint:oldRow?.venue===venue?previous.venuePoint:null);
        ops.push(q("INSERT INTO events(id,kind,start,end,venue,company,primaryFilm,identity,body,version,venueId,roomId) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET start=excluded.start,end=excluded.end,venue=excluded.venue,venueId=excluded.venueId,roomId=excluded.roomId,company=excluded.company,primaryFilm=excluded.primaryFilm,identity=excluded.identity,body=excluded.body,version=excluded.version",id,kind,start,end,venue,company,primary,key,JSON.stringify(body),val.version,venueId,roomId));
        if(kind==="screening"&&b.personalNotes!==undefined&&(version>0||b.personalNotes.trim())){
          guard("COALESCE((SELECT version FROM personal WHERE event=? AND subject=?),0)=?",id,subject,version>0?b.personalVersion:0);
          const record=JSON.stringify({attendance:"미정",rating:"",notes:b.personalNotes.trim()});
          ops.push(q("INSERT INTO personal(event,subject,body,version) VALUES(?,?,?,1) ON CONFLICT(event,subject) DO UPDATE SET body=json_set(personal.body,'$.notes',json_extract(excluded.body,'$.notes')),version=personal.version+1",id,subject,record));
        }
        ops.push(q("DELETE FROM event_films WHERE event=?",id));
        for(const f of ids)ops.push(q("INSERT INTO event_films(event,film) VALUES(?,?)",id,f));
      }
    }
    if(memoMail)val.mail=config.mailBox&&options.sendMemo&&memoMail.to?"pending":"unconfigured";
    ops.push(q("DELETE FROM write_guard"),q("INSERT INTO writes(subject,request,digest,result) VALUES(?,?,?,?)",subject,requestId,dg,JSON.stringify(val)));
    try{await db.batch(ops);}catch(e){const duplicate=await replay();if(duplicate)return duplicate;
      if(action==="delete"&&kind==="film"&&String(e.message+" "+e.cause).includes("events.identity"))throw failure("동일한 시각과 장소에 같은 제목의 직접 입력 상영이 있습니다. 중복된 일정을 확인한 뒤 다시 삭제하세요.",409);
      if(/constraint|invariant|foreign key|unique/i.test(String(e.message)+" "+String(e.cause)))throw failure("중복, 권한 변경 또는 버전 충돌입니다. 최신 자료를 다시 조회하세요.",409);throw e;}
    if(val.mail==="pending"){
      try{await options.sendMemo(config,memoMail);val.mail="sent";}catch{val.mail="unconfirmed";}
      await q("UPDATE writes SET result=? WHERE subject=? AND request=?",JSON.stringify(val),subject,requestId).run();
    }
    return json(val);
  }catch(e){return json({error:e.status?e.message:"저장소를 사용할 수 없습니다. 다시 시도하세요."},e.status||503);}
}
