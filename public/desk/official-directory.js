export const layers={SCREENING:"스크리닝",MARKET:"마켓",EVENT:"미팅·이벤트",SERVICE:"안내·배지",SHUTTLE:"셔틀 정류장",ACCESSIBILITY:"접근성",BERLINALE_PRO:"Berlinale Pro"};
const fold=value=>String(value||"").normalize("NFKC").trim().toLowerCase();
export function findOfficial(items,event,anchors={}){
 if(!event)return null;
 if(event.venueId){const byId=items.find(x=>x.venueId===event.venueId);if(byId)return byId;}
 const matches=items.filter(x=>[x.official,x.name].some(v=>fold(v)===fold(event.venue)));
 if(matches.length===1)return matches[0];
 const buildings=Object.values(anchors).filter(a=>[a.name,...(a.aliases||[])].some(v=>fold(v)===fold(event.venue)));
 if(buildings.length!==1)return null;
 return items.find(x=>x.parent_anchor===buildings[0].id&&["MARKET","BERLINALE_PRO"].includes(x.category))||null;
}
export function visiblePlaces(items,anchors,zone,active,term){
 const q=fold(term);
 return items.filter(x=>x.zone===zone&&(q||active.has(x.category))&&(!q||
 [x.name,x.official,x.address,x.floor,x.guide,anchors[x.parent_anchor]?.name,...(anchors[x.parent_anchor]?.aliases||[]),layers[x.category]].some(v=>fold(v).includes(q))));
}
export function directoryControls(root){
 const box=document.createElement("section");box.className="official-directory";
 box.innerHTML='<div class="m11-fields"><label>지도 구역<select data-region><option value="CORE">포츠다머 플라츠</option><option value="OPTIONAL_EAST">동부 · Radialsystem</option></select></label></div><details class="m11-filter"><summary>시설 유형</summary><fieldset><legend class="m11-sr">표시할 시설</legend></fieldset></details>';
 for(const [key,label] of Object.entries(layers)){
  const wrap=document.createElement("label"),input=document.createElement("input");input.type="checkbox";input.value=key;input.checked=["MARKET","SCREENING"].includes(key);
  wrap.append(input,document.createTextNode(label));box.querySelector("fieldset").append(wrap);
 }
 box.querySelector(".m11-fields").append(...root.querySelectorAll(".m11-selectors > label"));
 root.querySelector(".m11-selectors").replaceWith(box);
 return box;
}
