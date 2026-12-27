import {activeRelease} from "/desk/release.js";
const status=document.querySelector('[role="status"]'),retry=document.querySelector("button");
async function update(){
 retry.hidden=true;
 try{
  if("serviceWorker" in navigator){
   const reg=await navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"});
   await reg.update();
   // Compare to the online release rather than to the previously cached app.
   const response=await fetch("/desk/release.json?online",{cache:"no-store",redirect:"error"});
   if(!response.ok||await activeRelease(reg,(await response.json()).shell)!=="current")throw Error();
  }
  location.replace("/desk#offline-map");
 }catch{status.textContent="최신 운영 화면을 확인하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도하세요.";retry.hidden=false;}
}
retry.onclick=update;void update();
