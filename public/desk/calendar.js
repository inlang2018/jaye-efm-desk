import {icon} from "./icons.js";
import {berlinWall} from "./time.js";

const weekdays=["월","화","수","목","금","토","일"];
const pad=n=>String(n).padStart(2,"0");
const calendarDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  Number.isFinite(Date.parse(value+"T12:00:00Z"))&&new Date(value+"T12:00:00Z").toISOString().slice(0,10)===value;
const dateLabel=value=>calendarDate(value)?value.replaceAll("-",". "):"날짜 선택";
const stamp=value=>new Date(value+"T12:00:00Z");
const iso=date=>date.toISOString().slice(0,10);
function shiftDate(value,days){
  const date=stamp(value);
  date.setUTCDate(date.getUTCDate()+days);
  return date.getUTCFullYear()>=1&&date.getUTCFullYear()<=9999?iso(date):value;
}
function shiftMonth(value,months){
  const date=stamp(value),day=date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth()+months);
  if(date.getUTCFullYear()<1||date.getUTCFullYear()>9999)return value;
  const last=new Date(date);
  last.setUTCMonth(last.getUTCMonth()+1,0);
  date.setUTCDate(Math.min(day,last.getUTCDate()));
  return iso(date);
}

// Only the date or Berlin wall-clock value is named and submitted to the API.
export function calendarField(label,key,value="",withTime=false){
  const date=value.slice(0,10);
  const safeDate=calendarDate(date)?date:"";
  const time=withTime&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value.slice(11))?value.slice(11):"";
  const home=key==="date",required=withTime||home;
  const trigger='<button type="button" class="efm-date-trigger" data-calendar-trigger aria-haspopup="dialog" aria-expanded="false" aria-label="'+label+' 날짜 선택">'+icon("calendar",18)+'<span>'+dateLabel(safeDate)+'</span></button>';
  const hidden='<input type="hidden" data-calendar-value '+(home?'id="date"':'name="'+key+'"')+' value="'+safeDate+(withTime&&safeDate&&time?'T'+time:'')+'">';
  const clock=withTime?'<input type="time" data-calendar-time aria-label="'+label+' 시각" required value="'+time+'">':"";
  return '<div class="'+(home?'datepick':'field')+' efm-calendar-field" data-calendar-field="'+key+'" data-calendar-label="'+label+'" data-calendar-date="'+safeDate+'" '+(required?'data-calendar-required':'')+'>'+
    '<span>'+label+(withTime?' *':'')+'</span><div class="efm-date-controls">'+trigger+clock+hidden+'</div></div>';
}

function syncValue(field){
  const date=field.dataset.calendarDate;
  const clock=field.querySelector("[data-calendar-time]");
  const value=field.querySelector("[data-calendar-value]");
  value.value=clock?(date&&clock.value?date+"T"+clock.value:""):date;
  value.dispatchEvent(new Event("change",{bubbles:true}));
}

function openCalendar(trigger){
  if(document.querySelector("#efm-calendar-dialog"))return;
  const field=trigger.closest("[data-calendar-field]");
  const today=berlinWall(Date.now()).slice(0,10);
  const selected=field.dataset.calendarDate;
  let cursor=selected||today;
  const dialog=document.createElement("dialog");
  dialog.id="efm-calendar-dialog";
  dialog.setAttribute("aria-labelledby","efm-calendar-title");
  const optional=!field.hasAttribute("data-calendar-required");
  dialog.innerHTML='<header><h2 id="efm-calendar-title">'+field.dataset.calendarLabel+' 날짜 선택</h2><button type="button" data-command="close" aria-label="닫기">×</button></header>'+
    '<div class="efm-month-nav"><button type="button" data-command="prev" aria-label="이전 달">'+icon("back",18)+'</button><strong aria-live="polite"></strong><button type="button" data-command="next" aria-label="다음 달">'+icon("chevron",18)+'</button></div>'+
    '<div class="efm-weekdays" aria-hidden="true">'+weekdays.map(w=>'<span>'+w+'</span>').join("")+'</div><div class="efm-month-days" role="group" aria-label="날짜"></div>'+
    '<footer><button type="button" data-command="today">오늘</button>'+(optional?'<button type="button" data-command="clear">선택 해제</button>':'')+'</footer>';
  document.body.append(dialog);
  trigger.setAttribute("aria-expanded","true");
  const grid=dialog.querySelector(".efm-month-days");
  function draw(){
    const date=stamp(cursor),year=date.getUTCFullYear(),month=date.getUTCMonth()+1;
    const first=cursor.slice(0,8)+"01",offset=(stamp(first).getUTCDay()+6)%7;
    date.setUTCMonth(month,0);
    const cells=Array.from({length:offset},()=>'<span></span>');
    for(let i=1;i<=date.getUTCDate();i++){
      const day=first.slice(0,8)+pad(i);
      cells.push('<button type="button" data-calendar-day="'+day+'" tabindex="'+(day===cursor?0:-1)+'" aria-label="'+year+'년 '+month+'월 '+i+'일" aria-pressed="'+(day===selected)+'"'+(day===today?' aria-current="date"':'')+'>'+i+'</button>');
    }
    grid.innerHTML=cells.join("");
    dialog.querySelector(".efm-month-nav strong").textContent=year+"년 "+month+"월";
    dialog.querySelector('[data-command="prev"]').disabled=cursor.startsWith("0001-01");
    dialog.querySelector('[data-command="next"]').disabled=cursor.startsWith("9999-12");
  }
  function focusDay(){grid.querySelector('[tabindex="0"]')?.focus({preventScroll:true});}
  function position(){
    const anchor=trigger.getBoundingClientRect(),edge=8;
    const width=dialog.offsetWidth||Math.min(23*parseFloat(getComputedStyle(document.documentElement).fontSize),document.documentElement.clientWidth-24);
    const left=Math.max(edge,Math.min(anchor.right-width,document.documentElement.clientWidth-width-edge));
    dialog.style.left=(window.scrollX+left)+"px";
    dialog.style.top=(window.scrollY+anchor.bottom+4)+"px";
  }
  function outside(event){
    if(!dialog.contains(event.target)&&!trigger.contains(event.target))dialog.close();
  }
  function escape(event){
    if(event.key==="Escape"&&dialog.open){event.preventDefault();dialog.close();trigger.focus({preventScroll:true});}
  }
  // A data refresh or route change may replace the underlying form.
  const observer=new MutationObserver(()=>{if(!trigger.isConnected&&dialog.open)dialog.close();});
  observer.observe(document.querySelector("main"),{childList:true,subtree:true});
  dialog.addEventListener("close",()=>{
    observer.disconnect();
    document.removeEventListener("pointerdown",outside,true);
    document.removeEventListener("keydown",escape,true);
    window.removeEventListener("resize",position);
    document.removeEventListener("scroll",position,true);
    trigger.setAttribute("aria-expanded","false");
    dialog.remove();
    const current=document.querySelector('[data-calendar-field="'+field.dataset.calendarField+'"] [data-calendar-trigger]');
    if(current&&(!document.activeElement||document.activeElement===document.body||document.activeElement===trigger))
      current.focus({preventScroll:true});
  },{once:true});
  function choose(day){
    dialog.close();
    if(!field.isConnected)return;
    field.dataset.calendarDate=day;
    trigger.querySelector("span").textContent=dateLabel(day);
    syncValue(field);
  }
  dialog.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button){
      if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}
      return;
    }
    if(button.dataset.calendarDay){choose(button.dataset.calendarDay);return;}
    switch(button.dataset.command){
      case "next":case "prev":cursor=shiftMonth(cursor,button.dataset.command==="next"?1:-1);draw();break;
      case "today":choose(today);break;
      case "clear":choose("");break;
      case "close":dialog.close();break;
    }
  });
  dialog.addEventListener("keydown",event=>{
    if(!event.target.closest("[data-calendar-day]"))return;
    const index=(stamp(cursor).getUTCDay()+6)%7;
    const offsets={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-index,End:6-index};
    if(Object.hasOwn(offsets,event.key))cursor=shiftDate(cursor,offsets[event.key]);
    else if(event.key==="PageUp"||event.key==="PageDown")cursor=shiftMonth(cursor,(event.shiftKey?12:1)*(event.key==="PageUp"?-1:1));
    else return;
    event.preventDefault();
    draw();focusDay();
  });
  draw();
  position();dialog.show();position();focusDay();
  document.addEventListener("pointerdown",outside,true);
  document.addEventListener("keydown",escape,true);
  window.addEventListener("resize",position);
  document.addEventListener("scroll",position,true);
}
if(typeof document!=="undefined"){
  document.addEventListener("click",event=>{
    const trigger=event.target.closest("[data-calendar-trigger]");
    if(trigger)openCalendar(trigger);
  });
  document.addEventListener("input",event=>{
    if(event.target.matches("[data-calendar-time]"))syncValue(event.target.closest("[data-calendar-field]"));
  });
}
