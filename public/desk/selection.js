import {reduceMotion} from "./preferences.js";
// Capture the painted position before replacing navigation or calendar markup.
const groups=[
 [".days",".day.active","date"],
 [".cards",'.module[aria-pressed="true"]',"homePanel"],
 [".navlinks","a.active","href"],
 ["#mobile","a.active","href"]
];
function selected(group,selector,key){
 const item=group?.querySelector(selector);
 if(!item||!item.getClientRects().length)return null;
 return {item,key:item.dataset[key]??item.getAttribute(key)};
}
export function captureSelection(){
 if(reduceMotion())return [];
 return groups.map(([selector,active,key])=>{
   const group=document.querySelector(selector),match=selected(group,active,key);
   if(!match)return null;
   const painted=group.querySelector(".moving-selection")||match.item;
   return {page:group.closest("main")?.dataset.selectionPage,key:match.key,rect:painted.getBoundingClientRect(),moving:painted!==match.item};
 });
}
export function animateSelection(before){
 if(!Element.prototype.animate||reduceMotion())return;
 groups.forEach(([selector,active,key],i)=>{
   const old=before[i];
   if(!old)return;
   const group=document.querySelector(selector),next=selected(group,active,key);
   if(group&&!group.querySelector(".moving-selection"))group.classList.remove("selection-travelling");
   if(!next||old.page!==group.closest("main")?.dataset.selectionPage||(!old.moving&&next.key===old.key))return;
   const rect=next.item.getBoundingClientRect(),dx=old.rect.left-rect.left,dy=old.rect.top-rect.top;
   if(Math.abs(dx)+Math.abs(dy)<1)return;
   const paint=getComputedStyle(next.item),layer=document.createElement("span");
   layer.className="moving-selection";layer.setAttribute("aria-hidden","true");
   group.append(layer);
   const origin=group.getBoundingClientRect();
   Object.assign(layer.style,{left:(rect.left-origin.left-group.clientLeft+group.scrollLeft)+"px",top:(rect.top-origin.top-group.clientTop+group.scrollTop)+"px",
     width:rect.width+"px",height:rect.height+"px",backgroundColor:paint.backgroundColor,borderRadius:paint.borderRadius});
   group.classList.add("selection-travelling");
   const timing={duration:300,easing:"cubic-bezier(.22,.72,.18,1)"};
   if(selector===".days"){
     const previous=group.querySelector('[data-date="'+CSS.escape(old.key)+'"]');
     for(const label of next.item.children)label.animate([{color:"var(--ink)"},{color:"#fff"}],timing);
     if(previous&&previous!==next.item){
       for(const label of previous.children)label.animate([{color:"#fff"},{color:getComputedStyle(label).color}],timing);
     }
   }
   const animation=layer.animate([
     {transform:"translate("+dx+"px,"+dy+"px) scale("+old.rect.width/rect.width+","+old.rect.height/rect.height+")"},
     {transform:"none"}
   ],timing);
   animation.onfinish=animation.oncancel=()=>{
     layer.remove();
     if(!group.querySelector(".moving-selection"))group.classList.remove("selection-travelling");
   };
 });
}
