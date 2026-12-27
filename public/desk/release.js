// An activated worker may still be waiting to take control of this document.
export async function activeRelease(reg,expected,service=navigator.serviceWorker,waitForExpected=false){
 const deadline=Date.now()+90000;
 while(Date.now()<deadline){
  const candidate=reg.installing||reg.waiting||reg.active;
  if(candidate?.state==="activated"&&service.controller===candidate){
   const version=await new Promise((resolve,reject)=>{
    const channel=new MessageChannel();
    const timer=setTimeout(()=>{channel.port1.close();reject(Error("화면 버전 확인 시간 초과"));},4000);
    channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
    candidate.postMessage("desk-release",[channel.port2]);
   });
   if(service.controller===candidate&&!reg.installing&&!reg.waiting){
     if(version===expected)return "current";
     if(!waitForExpected)return "new";
   }
  }
  await new Promise(resolve=>setTimeout(resolve,120));
 }
 throw Error("화면 업데이트 시간 초과");
}
