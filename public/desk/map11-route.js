// WGS84 coordinates on screen and in the return value are [longitude, latitude].
// Each graph edge joins consecutive source nodes. Geometric crossings do not join ways.
const rad=Math.PI/180, metres=6371008.8*rad;
const maxAge=30000, maxAccuracy=25;
const fail=reason=>({ok:false,current:false,reason,points:[],distance:null,minutes:null});
const inside=(x,y,b)=>x>=b[0]&&y>=b[1]&&x<=b[2]&&y<=b[3];

function fixIssue(f,b,now){
 if(!f||!Number.isFinite(f.lon)||!Number.isFinite(f.lat))return "출발 위치를 선택하세요.";
 if(!inside(f.lon,f.lat,b))return "지도 범위 밖의 위치입니다.";
 if(!f.manual){
  if(!Number.isFinite(f.time)||now-f.time>maxAge||f.time>now+5000)return "오래된 위치입니다. 새 위치 수신을 기다리세요.";
  if(!Number.isFinite(f.accuracy)||f.accuracy<=0||f.accuracy>maxAccuracy)return "GPS 오차가 큽니다. 새 위치를 기다리거나 출발점을 직접 선택하세요.";
 }
 return "";
}

function project(f,a,b){
 const sx=metres*Math.cos(f.lat*rad),dx=(b[0]-a[0])*sx,dy=(b[1]-a[1])*metres;
 const px=(f.lon-a[0])*sx,py=(f.lat-a[1])*metres;
 const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
 return {t,gap:Math.hypot(px-t*dx,py-t*dy),point:[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]};
}

class MinHeap{
 list=[];
 push(id,distance){
  const v=[id,distance],a=this.list;let i=a.length;
  a.push(v);
  while(i){const parent=(i-1)>>1;if(a[parent][1]<=distance)break;a[i]=a[parent];i=parent;}
  a[i]=v;
 }
 pop(){
  const a=this.list,top=a[0],last=a.pop();
  if(a.length){
   let i=0;
   while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1][1]<a[c][1])c++;
    if(a[c][1]>=last[1])break;a[i]=a[c];i=c;}
   a[i]=last;
  }
  return top;
 }
}

export function createRouter(graph){
 const {bbox,nodes,edges}=graph;
 if(!Array.isArray(bbox)||bbox.length!==4||!bbox.every(Number.isFinite)||!Array.isArray(nodes)||!Array.isArray(edges))throw Error("보행 그래프 형식을 확인하세요.");
 const locations=nodes.map(([,lon,lat])=>[lon,lat]);
 const ids=new Map(nodes.map(([id],i)=>[String(id),i]));
 const adj=Array.from({length:nodes.length},()=>[]);
 for(const [a,b,m,dir] of edges){
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||!adj[a]||!adj[b]||!(Number.isFinite(m)&&m>0)||![0,-1,1].includes(dir))throw Error("보행 그래프 연결을 확인하세요.");
  if(dir>=0)adj[a].push([b,m]);
  if(dir<=0)adj[b].push([a,m]);
 }
 function originEdge(f){
  const near=[];
  // Only a small on-line observation tolerance, never a walk from arbitrary GPS to road.
  const tolerance=f.manual?4:Math.min(4,f.accuracy);
  const ambiguity=f.manual?1:f.accuracy;
  for(const [i,e] of edges.entries()){
   const p=project(f,locations[e[0]],locations[e[1]]);
   if(p.gap<=tolerance+ambiguity)near.push({...p,e,i});
  }
  near.sort((a,b)=>a.gap-b.gap);
  const best=near[0];
  if(!best||best.gap>tolerance)return fail("연결 가능한 보행로 위에 출발점을 지정하세요.");
  const closeJunction=new Set();
  if(best.t*best.e[2]<=2)closeJunction.add(best.e[0]);
  if((1-best.t)*best.e[2]<=2)closeJunction.add(best.e[1]);
  // Two sidewalks, bridges and tunnels can overlap in plan. Keep them disconnected.
  for(const other of near.slice(1)){
   if(other.gap>best.gap+ambiguity)break;
   const [a,b]=other.e;
   if(a===best.e[0]&&b===best.e[1]||a===best.e[1]&&b===best.e[0])continue;
   if(closeJunction.has(a)&&other.t*other.e[2]<=2||closeJunction.has(b)&&(1-other.t)*other.e[2]<=2)continue;
   return fail("겹치는 보행로가 있습니다. 교차 지점을 벗어나 이용할 보행로를 선택하세요.");
  }
  return best;
 }
 function route(origin,entrance,now=Date.now()){
  if(entrance?.status!=="VERIFIED"||entrance.nodeId==null)return fail("검증된 보행 출입구가 없어 이 시설의 길찾기가 잠겨 있습니다.");
  const target=ids.get(String(entrance.nodeId));
  if(target===undefined)return fail("출입구가 이 보행 그래프에 연결되지 않았습니다.");
  const destPoint=entrance.point;
  if(!Array.isArray(destPoint)||destPoint.length!==2||!destPoint.every(Number.isFinite)||
     Math.hypot((destPoint[1]-locations[target][0])*metres*Math.cos(destPoint[0]*rad),(destPoint[0]-locations[target][1])*metres)>2)
    return fail("출입구 좌표와 보행 그래프의 목표점이 일치하지 않습니다.");
  const issue=fixIssue(origin,bbox,now);
  if(issue)return fail(issue);
  const snap=originEdge(origin);
  if(snap.ok===false)return snap;
  return pathFrom(snap,target);
 }
 function pathFrom(snap,target,candidates){
  const [a,b,length,direction]=snap.e;
  const dist=new Float64Array(nodes.length).fill(Infinity);
  const parent=new Int32Array(nodes.length).fill(-1),queue=new MinHeap();
  function seed(i,d){if(d<dist[i]){dist[i]=d;queue.push(i,d);}}
  if(direction<=0||snap.t===0)seed(a,length*snap.t);
  if(direction>=0||snap.t===1)seed(b,length*(1-snap.t));
  while(queue.list.length){
   const [i,d]=queue.pop();if(dist[i]!==d)continue;
   if(i===target)break;
   for(const [j,w] of adj[i]){const next=d+w;if(next>=dist[j])continue;
    dist[j]=next;parent[j]=i;queue.push(j,next);}
  }
  if(candidates)target=candidates.find(c=>Number.isFinite(dist[c.id]))?.id;
  if(!Number.isFinite(dist[target]))return fail("두 지점 사이에 연결된 보행 경로가 없습니다.");
  const path=[];
  for(let i=target;i>=0;i=parent[i])path.push(locations[i]);
  path.reverse();
  if(path[0][0]!==snap.point[0]||path[0][1]!==snap.point[1])path.unshift(snap.point);
  return {ok:true,current:true,reason:"",points:path,distance:dist[target],minutes:dist[target]/75,originOffset:snap.gap,speedKmh:4.5};
 }
 function routeToPlace(origin,point,now=Date.now()){
  const issue=fixIssue(origin,bbox,now);if(issue)return fail(issue);
  if(!point?.every(Number.isFinite)||point.length!==2||!inside(point[1],point[0],bbox))return fail("목적지 좌표가 지도 범위에 없습니다.");
  const starts=[];
  for(const e of edges){
   const p=project(origin,locations[e[0]],locations[e[1]]);
   if(p.gap<=75)starts.push({...p,e});
  }
  starts.sort((a,b)=>a.gap-b.gap);
  if(!starts.length)return fail("출발 위치 근처에서 보행로를 찾지 못했습니다. 도로 가까이에 출발점을 지정하세요.");
  const destination={lon:point[1],lat:point[0]};
  const candidates=locations.map((p,id)=>({id,gap:project(destination,p,p).gap})).filter(c=>c.gap<=100).sort((a,b)=>a.gap-b.gap);
  if(!candidates.length)return fail("목적지 인근에 저장된 보행로가 없습니다.");
  for(const start of starts){
   const result=pathFrom(start,null,candidates);
   if(result.ok){const end=result.points.at(-1);result.destinationOffset=project(destination,end,end).gap;return result;}
  }
  return fail("두 지점 사이에 연결된 보행 경로가 없습니다.");
 }
 return {bounds:bbox,route,routeToPlace};
}

export function makeGuidance(router){
 let origin=null,destination=null,result=null;
 const calculate=(reroute=false)=>{
  result=router.route(origin,destination);
  if(result.ok)result.recalculated=reroute;
  return result;
 };
 return {
  setOrigin(f){origin=f;return calculate();},
  setDestination(e){destination=e;return calculate();},
  clear(){origin=null;destination=null;result=null;},
  update(f){
   origin=f;
   if(!result?.ok||fixIssue(f,router.bounds,Date.now()))return calculate();
   let gap=Infinity;
   const points=result.points;
   for(let i=0;i<points.length;i++)gap=Math.min(gap,project(f,points[i],points[i+1]||points[i]).gap);
   return gap>Math.max(8,1.5*(f.manual?0:f.accuracy))?calculate(true):result;
  }
 };
}

export function gpsWatcher({bounds,onFix,onState,geolocation=globalThis.navigator?.geolocation,clock=Date.now}){
 let watchId=null,expiry=null,stopped=false,sequence=0;
 function status(reason){if(!stopped)onState?.(reason);}
 function reject(reason){clearTimeout(expiry);sequence++;status(reason);}
 if(!geolocation||globalThis.isSecureContext===false){
  status("HTTPS와 기기 위치 권한이 필요합니다.");return ()=>{};
 }
 function receive(position){
  if(stopped)return;
  clearTimeout(expiry);
  const {longitude:lon,latitude:lat,accuracy}=position.coords;
  const f={lon,lat,accuracy,time:position.timestamp,manual:false};
  const now=clock(),issue=fixIssue(f,bounds,now);
  if(issue){reject(issue);return;}
  const ticket=++sequence;
  expiry=setTimeout(()=>{if(!stopped&&ticket===sequence)reject("위치가 만료됐습니다. 새 위치 수신을 기다리세요.");},Math.max(1,maxAge-(now-f.time)+1));
  onFix?.(f);
 }
 try{
  watchId=geolocation.watchPosition(receive,e=>{
   reject(e.code===1?"위치 권한이 거부됐습니다. 출발점을 직접 선택하세요.":e.code===3?"현재 위치 수신 시간이 초과됐습니다.":"현재 위치를 수신할 수 없습니다.");
  },{enableHighAccuracy:true,maximumAge:0,timeout:15000});
 }catch{reject("기기 위치 권한을 확인하세요.");}
 return ()=>{if(stopped)return;stopped=true;sequence++;clearTimeout(expiry);if(watchId!=null)geolocation.clearWatch(watchId);};
}
