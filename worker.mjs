import {connect} from "cloudflare:sockets";
import {handle} from "./core/api.mjs";
import {sendGmail} from "./core/gmail.mjs";
import {login,logout,identity,json,randomKey,fingerprint,safePost} from "./core/access.mjs";

export default {
 async fetch(request,env){
  const url=new URL(request.url);
  const path=url.pathname;
  if(!env.JAYE_ADMIN_PASSWORD || env.JAYE_ADMIN_PASSWORD.trim().length<16 || env.JAYE_ADMIN_PASSWORD.length>256)
   return new Response("Cloudflare에서 관리자 비밀번호를 16~256자로 설정하세요.",{status:503,headers:{"Content-Type":"text/plain;charset=utf-8"}});
  if(path==="/login")return login(request,env);
  if(path==="/logout")return logout(request,env.DB);
  if(path==="/"||path.startsWith("/api/")){
   const user=await identity(request,env);
   if(path==="/")return Response.redirect(new URL(user?"/desk":"/login",url),302);
   if(!user)return json({error:"로그인이 필요합니다."},401);
   if(path==="/api/meeting-access"){
    if(user.role!=="screening"||!safePost(request))return json({},403);
    if(url.searchParams.has("revoke")){
     await env.DB.prepare("DELETE FROM jaye_staff WHERE subject='meeting'").run();
     return json({revoked:true});
    }
    const password=randomKey();
    await env.DB.prepare("INSERT OR REPLACE INTO jaye_staff VALUES('meeting',?)").bind(await fingerprint(password)).run();
    return json({password});
   }
   if(path!=="/api/desk")return json({},404);
   const options={mediaKey:user.media,tmdbToken:env.TMDB_READ_TOKEN,
    sendMemo:(config,mail)=>sendGmail(connect,config,user.media,mail)};
   if(user.role)options.invitedRole=user.role;
   else options.identityEmail=user.email;
   return handle(request,env.DB,"jaye:"+user.subject,options);
  }
  if(path==="/desk")url.pathname="/desk.html";
  return env.ASSETS.fetch(new Request(url,request));
 }
};
