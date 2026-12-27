import official from "../public/desk/venue-master.json" with {type:"json"};
const fail=(message,status=422)=>Object.assign(new Error(message),{status});
const normalize=s=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
const uuid=s=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
function field(s,n){
  if(s==null)return "";
  if(typeof s!=="string"||s.trim().length>n)throw fail("입력 내용을 확인하세요.");
  return s.trim();
}
function natural(value,max){
  if(value==null||value==="")return null;
  const n=Number(value);
  if(!Number.isInteger(n)||n<1||n>max)throw fail("좌석 수와 상영관 번호를 확인하세요.");
  return n;
}
function coordinate(value){
  if(value==null)return null;
  if(!Array.isArray(value)||value.length!==2||!value.every(Number.isFinite)||Math.abs(value[0])>90||Math.abs(value[1])>180)throw fail("위도와 경도를 확인하세요.");
  return value;
}
// The Sites migration contains only schema. The first authorized request applies the
// official data and exact legacy links together under the same D1 transaction.
export async function ensureVenues(db,q){
  if(await q("SELECT id FROM venue_setup WHERE id=1").first())return;
  const ops=[];
  for(const [table,records] of [["venues",official.venues],["rooms",official.rooms]]){
    const room=table==="rooms";
    ops.push(q(`INSERT OR IGNORE INTO ${table}(id,name,normalized,active,body,version${room?",venueId":""})
      SELECT value->>'$.id',value->>'$.name',lower(value->>'$.name'),1,value,1${room?",value->>'$.venueId'":""}
      FROM json_each(?) WHERE NOT EXISTS(SELECT 1 FROM venue_setup WHERE id=1)`,JSON.stringify(records)));
    ops.push(q(`INSERT OR IGNORE INTO venue_history(entity,entityId,version,body)
      SELECT ?,id,version,body FROM ${table} WHERE NOT EXISTS(SELECT 1 FROM venue_setup WHERE id=1)`,room?"room":"venue"));
  }
  // COUNT = 1 keeps ambiguous legacy text unlinked. Only the new FK columns change.
  const exactVenue=`SELECT id FROM venues
    WHERE normalized=lower(trim(events.venue))
       OR EXISTS(SELECT 1 FROM json_each(venues.body,'$.aliases')
                 WHERE lower(value)=lower(trim(events.venue)))`;
  const exactRoom=`SELECT id FROM rooms WHERE venueId=events.venueId AND
    (normalized=lower(trim(json_extract(events.body,'$.auditorium'))) OR
     CAST(json_extract(rooms.body,'$.number') AS TEXT)=trim(json_extract(events.body,'$.auditorium')))`;
  for(const [column,match] of [["venueId",exactVenue],["roomId",exactRoom]]){
    ops.push(q(`UPDATE events SET ${column}=(${match})
      WHERE kind='screening' AND (SELECT count(*) FROM (${match}))=1
        AND NOT EXISTS (SELECT 1 FROM venue_setup WHERE id=1)`));
  }
  ops.push(q("INSERT OR IGNORE INTO venue_setup(id) VALUES(1)"));
  await db.batch(ops);
}
export const venueQueries=q=>[q("SELECT body FROM venues ORDER BY name,id"),q("SELECT body FROM rooms ORDER BY venueId,CAST(json_extract(body,'$.number') AS INTEGER),name,id")];
const parseRows=result=>result.results.map(r=>JSON.parse(r.body));
export function venueSnapshot([venues,rooms]){
  return {venues:parseRows(venues),rooms:parseRows(rooms)};
}
export async function screeningVenue({db,q,b,oldRow,venue,auditorium,guard}){
  const {venues,rooms}=venueSnapshot(await db.batch(venueQueries(q)));
  function resolve(list,key,text,oldId,exact,unchanged){
    if(b[key]!==undefined){
      if(!b[key])return null;
      const found=list.find(item=>item.id===b[key]&&(item.active||item.id===oldId));
      if(!found||!exact(found,text)&&!(unchanged&&oldId===found.id))throw fail("극장과 상영관 선택을 확인하세요.");
      return found;
    }
    if(unchanged&&oldId)return list.find(item=>item.id===oldId)||null;
    const matches=list.filter(item=>item.active&&exact(item,text));
    return matches.length===1?matches[0]:null;
  }
  const previous=oldRow?JSON.parse(oldRow.body):{};
  const matchVenue=(item,name)=>[item.name,...item.aliases].some(s=>normalize(s)===normalize(name));
  const matchRoom=(item,name)=>normalize(item.name)===normalize(name)||(item.number!=null&&String(item.number)===name.trim());
  const place=resolve(venues,"venueId",venue,oldRow?.venueId,matchVenue,venue===oldRow?.venue);
  const room=resolve(rooms.filter(r=>r.venueId===place?.id),"roomId",auditorium,oldRow?.roomId,matchRoom,venue===oldRow?.venue&&auditorium===previous.auditorium);
  if(place)guard("EXISTS (SELECT 1 FROM venues WHERE id=? AND version=?)",place.id,place.version);
  if(room)guard("EXISTS (SELECT 1 FROM rooms WHERE id=? AND venueId=? AND version=?)",room.id,place.id,room.version);
  return [place?.id??null,room?.id??null];
}
export async function manageVenue({request,db,q,m,budget}){
  if(!m.screeningAdmin||!m.editSchedule)throw fail("극장 마스터 관리자 권한이 필요합니다.",403);
  if(request.method!=="POST")throw fail("지원하지 않는 요청입니다.",405);
  if(request.headers.get("origin")!==new URL(request.url).origin||!request.headers.get("content-type")?.startsWith("application/json"))throw fail("동일 출처의 JSON 요청이 필요합니다.",403);
  const {kind,id,version,body}=await budget(request)||{};
  if(!["venue","room"].includes(kind)||!Number.isSafeInteger(version)||version<0||!body||typeof body!=="object"||typeof id!=="string"||id.length>80||(version===0&&!uuid(id)))throw fail("극장 변경 요청을 확인하세요.");
  const ops=[];
  const guard=(expr,...args)=>ops.push(q("INSERT INTO write_guard(ok) SELECT CASE WHEN ("+expr+") THEN 1 ELSE 0 END",...args));
  guard("EXISTS(SELECT 1 FROM members m JOIN role_enrollments e ON e.subject=m.subject AND e.role=m.role WHERE m.subject=? AND m.role='screening' AND m.editSchedule=1)",m.subject);
  async function save(kind,id,version,input,parentInBatch){
    const table=kind==="venue"?"venues":"rooms";
    const existing=await q("SELECT body FROM "+table+" WHERE id=?",id).first();
    const old=existing?JSON.parse(existing.body):null;
    if((old?.version??0)!==version)throw fail("최신 극장 정보를 다시 조회하세요.",409);
    if(input.active!==undefined&&typeof input.active!=="boolean")throw fail("활성 상태를 확인하세요.");
    const value={...old,id,active:input.active??old?.active??true,notes:field(input.notes??old?.notes,3000),version:version+1};
    if(old?.sourceStatus!=="OFFICIAL_FACILITY"){
      value.sourceStatus="USER_REGISTERED";
      value.operationStatus="UNCONFIRMED";
      value.name=field(input.name??old?.name,kind==="venue"?240:160);
      if(kind==="venue"){
        for(const [key,max] of Object.entries({address:400,entrance:200,floor:200,country:80,city:100,postalCode:20}))value[key]=field(input[key]??old?.[key],max);
        value.point=coordinate(input.point===undefined?old?.point:input.point);
        Object.assign(value,{pointSource:"",pointPrecision:value.point?"사용자 지정 좌표":"",aliases:[],sourceUrl:"",checkedAt:"",offlineMapStatus:"ONLINE_ONLY"});
      }else{
        value.venueId=field(input.venueId??old?.venueId,80);
        if(old&&value.venueId!==old.venueId)throw fail("등록된 상영관의 소속 극장을 변경할 수 없습니다.");
        if(!parentInBatch)guard("EXISTS (SELECT 1 FROM venues WHERE id=? AND (active=1 OR ?=1))",value.venueId,old?1:0);
        value.number=natural(input.number===undefined?old?.number:input.number,9999);
        value.seats=natural(input.seats===undefined?old?.seats:input.seats,100000);
        value.type=input.type??old?.type??"CINEMA";
        if(!["CINEMA","STUDIO"].includes(value.type))throw fail("상영관 유형을 확인하세요.");
        if(!value.name&&value.number)value.name=String(value.number);
      }
      if(!value.name)throw fail("극장 또는 상영관 이름을 입력하세요.");
    }
    const nameKey=normalize(value.name), encoded=JSON.stringify(value);
    guard("COALESCE((SELECT version FROM "+table+" WHERE id=?),0)=?",id,version);
    if(kind==="venue"){
      guard("NOT EXISTS(SELECT 1 FROM venues AS v,json_each(v.body,'$.aliases') a WHERE v.id<>? AND lower(trim(a.value))=?)",id,nameKey);
    }else if(value.number!==null){
      guard("NOT EXISTS(SELECT 1 FROM rooms WHERE id<>? AND venueId=? AND json_extract(body,'$.number')=?)",id,value.venueId,value.number);
    }
    const extra=kind==="room";
    ops.push(q("INSERT INTO "+table+" (id,name,normalized,active,body,version"+(extra?",venueId":"")+") VALUES (?,?,?,?,?,?"+(extra?",?":"")+") ON CONFLICT(id) DO UPDATE SET name=excluded.name,normalized=excluded.normalized,active=excluded.active,body=excluded.body,version=excluded.version",id,value.name,nameKey,Number(value.active),encoded,value.version,...(extra?[value.venueId]:[])));
    ops.push(q("INSERT INTO venue_history(actor,entity,entityId,version,body) VALUES(?,?,?,?,?)",m.subject,kind,id,value.version,encoded));
  }
  await save(kind,id,version,body,false);
  if(body.firstRoom!==undefined){
    if(kind!=="venue"||version!==0||!uuid(body.firstRoom?.id))throw fail("신규 상영관을 확인하세요.");
    await save("room",body.firstRoom.id,0,{...body.firstRoom,venueId:id},true);
  }
  ops.push(q("DELETE FROM write_guard"));
  try{await db.batch(ops);}catch(e){
    if(/constraint|invariant|unique|foreign key/i.test(String(e.message)+" "+String(e.cause)))throw fail("중복 항목, 변경된 권한 또는 버전 충돌입니다. 최신 목록을 확인하세요.",409);
    throw e;
  }
  return {kind,id,version:version+1};
}
