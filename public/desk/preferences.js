// Device display choices only. Membership, access and application data remain server-owned.
const storageKey="efm-desk-display-v1";
export const preferenceOptions={
 zone:[["Europe/Berlin","베를린 시각"],["Asia/Seoul","서울 시각"]],
 startup:[["home","홈"],["screening","스크리닝"],["meeting","미팅"],["film","필름 리스트"],["all","전체 일정"],["settings","설정"]],
 motion:[["system","기기 설정 따르기"],["reduced","동작 줄이기"]],
 refresh:[["auto","변경 사항 자동 확인"],["manual","수동"]]
};
export const preferences={};
let saved=null;
try{saved=JSON.parse(localStorage.getItem(storageKey));}catch{}
for(const [key,options] of Object.entries(preferenceOptions)){
 preferences[key]=options.some(([v])=>v===saved?.[key])?saved[key]:options[0][0];
}
export function setPreference(key,value){
 if(!preferenceOptions[key]?.some(([v])=>v===value))return false;
 preferences[key]=value;
 try{localStorage.setItem(storageKey,JSON.stringify(preferences));return true;}catch{return false;}
}
export const reduceMotion=()=>preferences.motion==="reduced"||matchMedia("(prefers-reduced-motion: reduce)").matches;
