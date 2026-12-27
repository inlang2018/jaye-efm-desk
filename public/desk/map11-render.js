// WGS84 local tangent-plane approximation at Potsdamer Platz. East and south are metres.
// Pitch is orthographic. Heading stays north; the scale bar measures horizontal ground distance.
const ORIGIN = [13.376,52.509];
const MX = 67903.3, MY = 111277.2;
const tilt = Math.PI / 6;
const bounded = (v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const fmt = value => Number(value.toFixed(2));
const xml = value => String(value??"").replace(/[&<>"']/g,k=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[k]));
export const groundXY = ([lon,lat])=>[(lon-ORIGIN[0])*MX,(ORIGIN[1]-lat)*MY];
export const groundLonLat = ([x,y])=>[ORIGIN[0]+x/MX,ORIGIN[1]-y/MY];
export function projectPoint(point,view,height=0){
 const [x,y]=groundXY(point),factor=view.pitch?Math.cos(tilt):1;
 return [view.width/2+(x-view.cx)*view.zoom,view.height/2+((y-view.cy)*factor-height*(view.pitch?Math.sin(tilt):0))*view.zoom];
}
export function inversePoint([x,y],view){
 return groundLonLat([view.cx+(x-view.width/2)/view.zoom,view.cy+(y-view.height/2)/(view.zoom*(view.pitch?Math.cos(tilt):1))]);
}
function prepare(lines,properties){
 let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
 const parts=lines.map(line=>line.map(point=>{
   const xy=groundXY(point);xmin=Math.min(xmin,xy[0]);xmax=Math.max(xmax,xy[0]);ymin=Math.min(ymin,xy[1]);ymax=Math.max(ymax,xy[1]);return xy;
 }));
 return {...properties,parts,xmin,xmax,ymin,ymax};
}
export function prepareMapGeometry(g){
 const poly = feature=>prepare(feature.rings,{height:typeof feature.height==="number"&&feature.height>0?Math.min(feature.height,400):4.5});
 return {bbox:g.bbox,trees:(g.trees||[]).map(p=>groundXY(p.point||p)),buildings:g.buildings.map(poly).sort((a,b)=>a.ymax-b.ymax),parks:g.parks.map(poly),water:g.water.map(poly),
   roads:g.roads.map(f=>prepare([f.points],{kind:f.class||"road",name:f.name||"",layer:Number(f.layer)||0})).sort((a,b)=>a.layer-b.layer)};
}
const roadWidth={motorway:13,trunk:12,primary:10,secondary:9,tertiary:8,residential:6,unclassified:5,living_street:5,service:3.5,
 pedestrian:5,footway:1.8,path:1.6,steps:2,cycleway:2.4,track:2.6,bridleway:2.5,corridor:1.6};
const paths = new Set(["footway","path","steps","cycleway","corridor","bridleway","track"]);
const wide = new Set(["primary","secondary","tertiary","trunk","motorway"]);
function groundScene(scene,view){
 const {width,height,cx,cy,zoom,pitch}=view;
 const factor=pitch?Math.cos(tilt):1,xx=width/2-cx*zoom,yy=height/2-cy*zoom*factor;
 const project=([x,y],lift=0)=>[fmt(xx+x*zoom),fmt(yy+(y*factor-lift)*zoom)];
 const labelSpace=[],left=cx-width/(2*zoom)-15,right=cx+width/(2*zoom)+15,top=cy-height/(2*zoom*factor)-15,bottom=cy+height/(2*zoom*factor)+15;
 const visible=(f,lift=0)=>f.xmax>=left&&f.xmin<=right&&f.ymax>=top&&f.ymin<=bottom+lift;
 function line(part,close=false,lift=0){
  if(!part.length)return "";
  return "M"+part.map(p=>project(p,lift).join(",")).join("L")+(close?"Z":"");
 }
 const tags=['<rect width="'+width+'" height="'+height+'" fill="#eeece7"/>'];
 for(const [features,fill] of [[scene.parks,"#c9deb0"],[scene.water,"#b9d8da"]]){
  const d=features.filter(f=>visible(f)&&(f.xmax-f.xmin)*(f.ymax-f.ymin)*zoom*zoom>1).map(f=>f.parts.map(p=>line(p,true)).join("")).join("");
  tags.push('<path fill="'+fill+'" fill-rule="evenodd" d="'+d+'"/>');
 }
 const roadGroups=new Map();
 for(const f of scene.roads){
  if(!visible(f)||(zoom<.24&&paths.has(f.kind)))continue;
  const key=f.layer+"/"+f.kind;
  if(!roadGroups.has(key))roadGroups.set(key,{kind:f.kind,layer:f.layer,d:[]});
  roadGroups.get(key).d.push(line(f.parts[0]));
 }
 const groups=[...roadGroups.values()], levels=[...new Set(groups.map(g=>g.layer))].sort((a,b)=>a-b);
 for(const z of levels){
  const batch=groups.filter(g=>g.layer===z);
  for(const border of [true,false])for(const group of batch){
   const walk=paths.has(group.kind),widthM=roadWidth[group.kind]||4.5;
   if(border&&walk)continue;
   const sw=Math.max(walk?0.7:1.1,widthM*zoom)+(border?Math.max(0.7,Math.min(1.6,zoom)):0);
   const color=z<0?"#cbc7c1":border?"#d4d0c9":walk?"#f9f7ef":"#fffefa";
   tags.push('<path d="'+group.d.join("")+'" fill="none" stroke="'+color+'" stroke-width="'+fmt(sw)+'" stroke-linecap="round" stroke-linejoin="round"'+(z<0?' stroke-dasharray="4 3"':"")+'/>');
  }
 }
 if(zoom>.27){
  const shade=[],canopy=[],sun=[];
  for(const xy of scene.trees){
   if(xy[0]<left||xy[0]>right||xy[1]<top||xy[1]>bottom)continue;
   const [x,y]=project(xy),r=bounded(2.55*zoom,1.3,7),ry=r*.83,dy=pitch?Math.min(5.2*zoom,10):0;
   function oval(cx,cy,rx,ry){return "M"+fmt(cx-rx)+","+fmt(cy)+"a"+fmt(rx)+","+fmt(ry)+" 0 1 0 "+fmt(2*rx)+",0a"+fmt(rx)+","+fmt(ry)+" 0 1 0 "+fmt(-2*rx)+",0Z";}
   shade.push(oval(x+1,y+1,r*.9,ry*.67));canopy.push(oval(x,y-dy*.48,r,ry));sun.push(oval(x-r*.25,y-dy*.48-ry*.25,r*.66,ry*.61));
  }
  for(const [parts,fill] of [[shade,"#b5bf9f"],[canopy,"#a0bd85"],[sun,"#b8ce9c"]])if(parts.length)tags.push('<path d="'+parts.join("")+'" fill="'+fill+'"/>');
 }
 for(const f of scene.buildings){
  const lift=pitch?f.height*Math.sin(tilt):0;
  if(!visible(f,lift))continue;
  const ring=f.parts[0];if(!ring||ring.length<3)continue;
  if((f.xmax-f.xmin)*zoom<1&&(f.ymax-f.ymin)*zoom<1)continue;
  const roof=f.parts.map(p=>line(p,true,lift)).join("");
  if(lift*zoom>.7){
   const faces=[[],[]],courses=[];
   for(const part of f.parts){
    let area=0;
    for(let i=0;i<part.length;i++){const a=part[i],b=part[(i+1)%part.length];area+=a[0]*b[1]-a[1]*b[0];}
    const orientation=(area>=0?1:-1)*(part===ring?1:-1);
    for(let i=0;i<part.length;i++){
     const a=part[i],b=part[(i+1)%part.length];
     if((b[0]-a[0])*orientation>=0)continue;
     const face=[project(a),project(b),project(b,lift),project(a,lift)];
     faces[(b[1]-a[1])*orientation>0?0:1].push("M"+face.map(p=>p.join(",")).join("L")+"Z");
     // Subtle tone bands express the extrusion, not surveyed floors or windows.
     if(lift*zoom>10&&Math.abs(face[1][0]-face[0][0])>7){
      const bands=lift*zoom>38?3:1;
      for(let n=1;n<=bands;n++){const h=lift*n/(bands+1);courses.push("M"+project(a,h).join(",")+"L"+project(b,h).join(","));}
     }
    }
   }
   for(let j=0;j<faces.length;j++)if(faces[j].length)tags.push('<path d="'+faces[j].join("")+'" fill="'+(j?"#c9c6c3":"#b7b6b5")+'"/>');
   if(courses.length)tags.push('<path d="'+courses.join("")+'" stroke="#e6e3df" stroke-width=".65" fill="none"/>');
  }
  tags.push('<path d="'+roof+'" fill="#f4f2ef" fill-rule="evenodd" stroke="#c9c6c2" stroke-width="'+fmt(bounded(zoom*.38,.32,.9))+'" stroke-linejoin="round"/>');
 }
 const names=new Set(),mainRoads=scene.roads.filter(f=>visible(f)&&wide.has(f.kind)&&f.name)
  .sort((a,b)=>((b.xmax-b.xmin)+(b.ymax-b.ymin))-((a.xmax-a.xmin)+(a.ymax-a.ymin)));
 for(const road of mainRoads){
  if(names.has(road.name)||road.layer<0)continue;
  const coords=road.parts[0],a=project(coords[0]),b=project(coords.at(-1)),p=project(coords[Math.floor((coords.length-1)/2)]),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const span=road.name.length*6.2;
  if(len<span+14||p[0]<span*.5+10||p[0]>width-span*.5-10||p[1]<28||p[1]>height-28||labelSpace.some(([x,y])=>Math.abs(x-p[0])<span*.65+42&&Math.abs(y-p[1])<46))continue;
  let angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;if(angle>90)angle-=180;if(angle< -90)angle+=180;
  names.add(road.name);labelSpace.push(p);
  tags.push('<text transform="translate('+p.join(" ")+') rotate('+fmt(angle)+')" text-anchor="middle" fill="#575652" stroke="#fffefa" stroke-width="2.6" paint-order="stroke" font-size="11">'+xml(road.name)+'</text>');
 }
 return tags.join("");
}
function venuePins(venues){
 const out=[];
 for(const v of venues||[]){
  if(!Array.isArray(v.point)||!v.point.every(Number.isFinite))continue;
  const latlon=[v.point[1],v.point[0]];
  out.push({id:v.id,name:v.name,coords:latlon});
 }
 return out;
}
const circle=(p,r,attrs)=>'<circle cx="'+fmt(p[0])+'" cy="'+fmt(p[1])+'" r="'+fmt(r)+'" '+attrs+'/>';
function pinPath(x,y,size,fill){
 return '<path transform="translate('+fmt(x)+' '+fmt(y)+') scale('+size+')" d="M0 0C-1 -5 -8 -11 -8 -16A8 8 0 1 1 8 -16C8 -10 2 -4 0 0Z" fill="'+fill+'" stroke="white" stroke-width="1.7"/>'+circle([x,y-16*size],2.7*size,'fill="white"');
}
function fitView(pins,width,height,pitch=true,minSpan=[390,420]){
 const xy=pins.map(p=>groundXY(p.coords));
 if(!xy.length)xy.push([0,0]);
 const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]),loX=Math.min(...xs),hiX=Math.max(...xs),loY=Math.min(...ys),hiY=Math.max(...ys);
 return {width,height,cx:(hiX+loX)/2,cy:(loY+hiY)/2,zoom:bounded(Math.min((width-72)/Math.max(hiX-loX,minSpan[0]),(height-132)/(Math.max(hiY-loY,minSpan[1])*(pitch?Math.cos(tilt):1))),.12,2.7),pitch};
}
function annotation(view,model){
 const tags=[],{width,height}=view,spots=[],groups=[];
 const inView=([x,y])=>x>=0&&x<=width&&y>=0&&y<=height;
 const route=model.route||[];
 if(route.length>1){
  const d="M"+route.map(p=>projectPoint(p,view).map(fmt).join(",")).join("L");
  for(const [color,sw] of [["white",7],["#247ad9",4]])tags.push('<path fill="none" d="'+d+'" stroke="'+color+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round"/>');
 }
 if(route.length)tags.push(circle(projectPoint(route.at(-1),view),5,'fill="#247ad9" stroke="white" stroke-width="2" data-route-end="true"'));
 if(model.start){const p=projectPoint(model.start,view);tags.push(circle(p,5,'fill="white" stroke="#247ad9" stroke-width="2.5"'));}
 let aggregate=null;
 const building=model.pins.filter(p=>p.id==="efm-gropius"||p.id==="efm-level2");
 if(building.length===2){
  const a=projectPoint(building[0].coords,view),b=projectPoint(building[1].coords,view);
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<82)aggregate={id:"_cluster",name:"Gropius Bau · 2",p:[(a[0]+b[0])/2,(a[1]+b[1])/2],members:building};
 }
 const labels=[];
 for(const pin of model.pins){
  if(aggregate&&building.includes(pin))continue;
  labels.push({...pin,p:projectPoint(pin.coords,view)});
 }
 if(aggregate)labels.push(aggregate);
 labels.sort((a,b)=>a.p[1]-b.p[1]);
 for(const pin of labels){
  const [x,y]=pin.p;if(!inView(pin.p))continue;
  const group=pin.id==="_cluster",active=pin.id===model.selected||group&&pin.members.some(m=>m.id===model.selected);
  const name=pin.name==="CinemaxX Potsdamer Platz"?"CinemaxX":pin.name;
  const w=Math.min(Math.max(48,Array.from(name).reduce((total,c)=>total+(/[^\x00-\x7F]/.test(c)?11:6.8),19)),Math.min(width-12,200)),h=24;
  let label;
  for(const [dx,dy] of [[-w/2,-50],[9,-47],[-w-10,-46],[-w/2,5],[-w-10,4],[10,6],[-w/2,-77],[-w/2,33]]){
   const px=bounded(x+dx,5,Math.max(5,width-w-5)),py=bounded(y+dy,5,Math.max(5,height-h-5));
   if(!spots.some(s=>px<s.x+s.w+3&&px+w+3>s.x&&py<s.y+s.h+3&&py+h+3>s.y)){
    label={x:px,y:py,w,h};spots.push(label);break;
   }
  }
  const attr='data-map-target="'+xml(pin.id)+'" role="button" tabindex="0" aria-label="'+xml(pin.name)+'"';
  tags.push('<g '+attr+'><title>'+xml(pin.name)+'</title>');
  if(group)for(const member of pin.members){const tip=projectPoint(member.coords,view);tags.push(circle(tip,2.5,'fill="#bb102c" stroke="white" stroke-width="1"'));}
  if(label){
   const anchorX=bounded(x,label.x+3,label.x+w-3),anchorY=bounded(y-19,label.y,label.y+h);
   tags.push('<path d="M'+fmt(anchorX)+','+fmt(anchorY)+'L'+fmt(x)+','+fmt(y-17)+'" stroke="#b9122c" fill="none"/>');
  }
  tags.push(pinPath(x,y,active?1.12:1,"#c41432"),circle([x,y-12],17,'fill="white" fill-opacity="0" pointer-events="all"'));
  if(label)tags.push('<rect x="'+fmt(label.x)+'" y="'+fmt(label.y)+'" rx="5" width="'+fmt(w)+'" height="'+h+'" fill="'+(active?"#920e26":"#bd1732")+'" stroke="white" stroke-width="1.5"/><text x="'+fmt(label.x+w/2)+'" y="'+fmt(label.y+16)+'" text-anchor="middle" fill="white" font-size="12" font-weight="bold">'+xml(name.length>25?name.slice(0,23)+"…":name)+'</text>');
  tags.push('</g>');
  if(group&&model.expanded)groups.push(pin);
 }
 for(const group of groups){
  const w=151,h=30,x=bounded(group.p[0]+10,4,width-w-4),y=bounded(group.p[1]+8,4,height-h*group.members.length-4);
  group.members.forEach((m,i)=>{const py=y+h*i;tags.push('<g role="button" tabindex="0" data-map-target="'+xml(m.id)+'" aria-label="'+xml(m.name)+'"><rect x="'+fmt(x)+'" y="'+fmt(py)+'" width="'+w+'" height="'+h+'" rx="4" fill="white" stroke="#b31230"/><text x="'+fmt(x+10)+'" y="'+fmt(py+20)+'" font-size="12" fill="#93152d">'+xml(m.name)+'</text></g>');});
 }
 if(model.gps){
  const gps=model.gps,p=projectPoint([gps.lon,gps.lat],view),rx=Math.max(0,Number(gps.accuracy)||0)*view.zoom,ry=rx*(view.pitch?Math.cos(tilt):1);
  tags.push('<ellipse cx="'+fmt(p[0])+'" cy="'+fmt(p[1])+'" rx="'+fmt(rx)+'" ry="'+fmt(ry)+'" fill="#227ada" fill-opacity=".13" stroke="#247ad9" stroke-opacity=".45"/>',circle(p,7,'fill="#1675d7" stroke="white" stroke-width="2.6"'));
 }
 const length=[1,2,5,10,20,50,100,200,500,1000,2000].filter(d=>d*view.zoom<=Math.min(110,width/3)).at(-1)||1,sw=length*view.zoom;
 const sx=width-14-sw,sy=height-16;
 tags.push('<g aria-hidden="true"><rect x="'+fmt(sx-7)+'" y="'+fmt(sy-22)+'" width="'+fmt(sw+14)+'" height="31" rx="4" fill="white" fill-opacity=".87"/><path d="M'+fmt(sx)+' '+(sy-4)+'v4h'+fmt(sw)+'v-4" fill="none" stroke="#57544f" stroke-width="1.6"/><text x="'+fmt(sx+sw/2)+'" y="'+(sy-7)+'" text-anchor="middle" font-size="10" fill="#393735">'+length+' m</text><g transform="translate('+(width-24)+' 29)"><path d="M0 -9 L6 9 L0 6 L-6 9Z" fill="#b81631" stroke="white"/><text x="0" y="-11" font-size="10" font-weight="bold" fill="#9b1830" text-anchor="middle">N</text></g></g>');
 return tags.join("");
}
export function mapSnapshotSvg(geometry,venues,width=1400,height=900){
 const scene=prepareMapGeometry(geometry),pins=venuePins(venues),view=fitView(pins,width,height);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" font-family="DejaVu Sans, sans-serif">'+groundScene(scene,view)+annotation(view,{pins})+
 '<g><rect x="16" y="16" width="286" height="57" rx="6" fill="white" fill-opacity=".95"/><rect x="16" y="16" width="4" height="57" fill="#b81631"/><text x="32" y="40" font-weight="bold" font-size="18">EFM DESK 2027</text><text x="32" y="58" font-size="12" fill="#65615b">Potsdamer Platz · Offline venue map</text></g><rect x="8" y="'+(height-27)+'" width="252" height="21" rx="4" fill="white" fill-opacity=".9"/><text x="15" y="'+(height-12)+'" fill="#57544f" font-size="10">© OpenStreetMap contributors · ODbL</text></svg>';
}
export function createMapRenderer(container,geometry,{venues=[],regionName="포츠다머 플라츠",overviewSpan,onVenue=()=>{},onGround=()=>{}}={}){
 const scene=prepareMapGeometry(geometry),pins=venuePins(venues);
 const model={pins:[...pins],selected:null,gps:null,route:[],start:null,expanded:false};
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
 svg.setAttribute("class","map11-surface");svg.setAttribute("tabindex","0");svg.setAttribute("role","group");
 svg.setAttribute("aria-label",regionName+" 지도. 화살표 키로 이동하고 더하기와 빼기 키로 확대하거나 축소하세요.");
 const background=document.createElementNS(ns,"g"),overlay=document.createElementNS(ns,"g");
 background.setAttribute("aria-hidden","true");svg.append(background,overlay);container.append(svg);
 const dims=()=>[Math.max(container.clientWidth,1),Math.max(container.clientHeight,1)];
 let [w,h]=dims(),view=fitView(pins,w,h,true,overviewSpan),raf=null,dirty=true,disposed=false,autofit=true,painted=null;
 const bbox=scene.bbox,westSouth=groundXY([bbox[0],bbox[1]]),eastNorth=groundXY([bbox[2],bbox[3]]);
 function clampCenter(){
  view.cx=bounded(view.cx,westSouth[0],eastNorth[0]);view.cy=bounded(view.cy,eastNorth[1],westSouth[1]);
 }
 function draw(){
  raf=null;if(disposed)return;
  svg.setAttribute("viewBox","0 0 "+view.width+" "+view.height);
  if(dirty){
   const offset=base=>{
    const k=view.zoom/base.zoom,c=Math.cos(view.pitch?tilt:0);
    return {k,tx:view.width/2-base.width*k/2+(base.cx-view.cx)*view.zoom,ty:view.height/2-base.height*k/2+(base.cy-view.cy)*view.zoom*c};
   };
   let transform=painted&&offset(painted);
   if(!painted||painted.pitch!==view.pitch||transform.k<.83||transform.k>1.2||transform.tx>0||transform.ty>0||transform.tx+painted.width*transform.k<view.width||transform.ty+painted.height*transform.k<view.height){
    painted={...view,width:view.width+160,height:view.height+160};
    background.innerHTML=groundScene(scene,painted);transform=offset(painted);
   }
   background.setAttribute("transform","translate("+fmt(transform.tx)+" "+fmt(transform.ty)+") scale("+transform.k+")");dirty=false;
  }
  overlay.innerHTML=annotation(view,model)+'<g aria-label="OpenStreetMap attribution"><rect x="4" y="'+(view.height-21)+'" width="183" height="17" rx="3" fill="white" fill-opacity=".9"/><text x="8" y="'+(view.height-9)+'" font-size="9" fill="#4b4946">© OpenStreetMap contributors · ODbL</text></g>';
 }
 function queue(base=false){dirty=dirty||base;if(raf===null)raf=requestAnimationFrame(draw);}
 function center(p){if(!p?.every(Number.isFinite))return;[view.cx,view.cy]=groundXY(p);autofit=false;clampCenter();queue(true);}
 function pan(dx,dy){view.cx-=dx/view.zoom;view.cy-=dy/(view.zoom*(view.pitch?Math.cos(tilt):1));autofit=false;clampCenter();queue(true);}
 function zoom(f,anchor){
  const centerPoint=anchor||[view.width/2,view.height/2],before=inversePoint(centerPoint,view);
  view.zoom=bounded(view.zoom*f,.075,8);autofit=false;
  const after=projectPoint(before,view);pan(centerPoint[0]-after[0],centerPoint[1]-after[1]);
 }
 function fitVenues(){autofit=true;view=fitView(model.pins,view.width,view.height,view.pitch,overviewSpan);queue(true);}
 const observer=new ResizeObserver(()=>{
  [w,h]=dims();if(w===view.width&&h===view.height)return;
  if(autofit)view=fitView(model.pins,w,h,view.pitch,overviewSpan);else{view.width=w;view.height=h;}queue(true);
 });
 observer.observe(container);
 const events=new AbortController(),signal=events.signal,pointers=new Map();
 const at=e=>{const r=svg.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
 function activate(id){if(id==="_cluster"){model.expanded=!model.expanded;queue();return;}if(id){model.expanded=false;onVenue(id);queue();}}
 svg.addEventListener("pointerdown",e=>{
  if(e.button!==0)return;
  const p=at(e);pointers.set(e.pointerId,{p,initial:p,target:e.target.closest("[data-map-target]")?.getAttribute("data-map-target"),drag:false});
  if(pointers.size>1)for(const item of pointers.values())item.drag=true;
  svg.setPointerCapture(e.pointerId);
 },{signal});
 svg.addEventListener("pointermove",e=>{
  const item=pointers.get(e.pointerId);if(!item)return;
  const p=at(e),old=item.p;
  if(pointers.size===2){
   const other=[...pointers.values()].find(o=>o!==item);
   const len=(q)=>Math.hypot(q[0]-other.p[0],q[1]-other.p[1]);
   const m=q=>[(q[0]+other.p[0])/2,(q[1]+other.p[1])/2];
   const a=m(old),b=m(p);if(len(old)>2&&len(p)>2)zoom(len(p)/len(old),a);pan(b[0]-a[0],b[1]-a[1]);item.p=p;return;
  }
  if(!item.drag&&Math.hypot(p[0]-item.initial[0],p[1]-item.initial[1])<4)return;
  item.drag=true;item.p=p;pan(p[0]-old[0],p[1]-old[1]);
 },{signal});
 svg.addEventListener("pointerup",e=>{
  const item=pointers.get(e.pointerId);pointers.delete(e.pointerId);if(!item||item.drag)return;
  if(item.target)activate(item.target);else {model.expanded=false;onGround(inversePoint(at(e),view));queue();}
 },{signal});
 svg.addEventListener("pointercancel",e=>pointers.delete(e.pointerId),{signal});
 svg.addEventListener("wheel",e=>{e.preventDefault();zoom(Math.exp(-bounded(e.deltaY,-160,160)*.0025),at(e));},{passive:false,signal});
 svg.addEventListener("keydown",e=>{
  const target=e.target.closest("[data-map-target]");
  if(target&&(e.key===" "||e.key==="Enter")){e.preventDefault();activate(target.getAttribute("data-map-target"));return;}
  const factor=e.shiftKey?120:45,keys={ArrowLeft:[factor,0],ArrowRight:[-factor,0],ArrowUp:[0,factor],ArrowDown:[0,-factor]};
  if(keys[e.key]){e.preventDefault();pan(...keys[e.key]);}
  if(e.key==="+"||e.key==="="){e.preventDefault();zoom(1.35);}
  if(e.key==="-"){e.preventDefault();zoom(1/1.35);}
  if(e.key==="Enter"&&!target){e.preventDefault();onGround(groundLonLat([view.cx,view.cy]));}
 },{signal});
 draw();
 return {setPlaces(items){model.pins=venuePins(items);queue();},setRoute(points,fit=false){model.route=points||[];if(fit&&points.length){view=fitView(points.map(coords=>({coords})),view.width,view.height,view.pitch);autofit=false;}queue(fit);},setStart(p){model.start=p;queue();},setGPS(gps){model.gps=gps;queue();},
  setSelected(id){model.selected=id;model.expanded=false;queue();},center,zoom,fitVenues,
  setPitch(enabled){view.pitch=!!enabled;queue(true);},
  setMeeting(m){model.pins=m?[...pins,...venuePins([m])]:[...pins];queue();},
  destroy(){disposed=true;events.abort();observer.disconnect();if(raf!==null)cancelAnimationFrame(raf);svg.remove();}
 };
}
