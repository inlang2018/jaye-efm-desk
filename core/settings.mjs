import {openSecret,sealSecret} from "./media-access.mjs";

const fail=(message,status=422)=>Object.assign(new Error(message),{status});
export async function readSettings(db){
 const row=await db.prepare("SELECT revision,config FROM desk_settings WHERE id=1").first();
 return {revision:row.revision,...JSON.parse(row.config)};
}
export async function lookupToken(config,options){
 if(config.tokenMode==="none")return "";
 if(!config.tokenBox)return options.tmdbToken||"";
 return openSecret(config.tokenBox,"desk-settings","tmdb",options.mediaKey);
}
export async function manageSettings({request,db,m,config,options,budget}){
 if(!m.screeningAdmin)throw fail("스크리닝 관리자 권한이 필요합니다.",403);
 const claim=await db.prepare("SELECT subject FROM role_enrollments WHERE role='meeting'").first();
 const view=(cfg)=>({
   revision:cfg.revision,review:cfg.review??Boolean(options.reviewFields),
   claimed:Boolean(claim),mailSender:cfg.mailSender||"",mailReady:!!cfg.mailBox,
   meetingEmail:cfg.meetingEmail??options.meetingInvite??"",adminEmail:cfg.adminEmail??options.screeningInvite??"",
   tokenMode:cfg.tokenMode||"default",platformToken:Boolean(options.tmdbToken),canStoreToken:Boolean(options.mediaKey)
 });
 if(request.method==="GET")return view(config);
 if(request.headers.get("origin")!==new URL(request.url).origin||!request.headers.get("content-type")?.startsWith("application/json"))throw fail("동일 출처 JSON 요청이 필요합니다.",403);
 const data=await budget(request),old=view(config);
 if(data?.revision!==config.revision)throw fail("다른 창에서 변경했습니다. 최신 설정을 다시 불러오세요.",409);
 for(const k of ["review"])if(typeof data[k]!=="boolean")throw fail("설정값을 확인하세요.");
 const email=String(data.meetingEmail??old.meetingEmail).trim().toLowerCase();
 const adminEmail=String(data.adminEmail??old.adminEmail).trim().toLowerCase();
 if(adminEmail&&(adminEmail===email||adminEmail.length>254||!/^\S+@\S+\.\S+$/.test(adminEmail)))throw fail("관리자 이메일을 확인하세요.");
 if(email&&(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))throw fail("미팅 담당자 이메일를 확인하세요.");
 const next={...config,adminEmail,review:data.review};
 delete next.revision;
 if(data.mailAction==="clear"){delete next.mailBox;delete next.mailSender;}
 if(data.mailAction==="replace"){
   const sender=String(data.mailSender||"").trim().toLowerCase(),pass=String(data.mailPassword||"").replace(/ /g,"");
   if(!options.mediaKey||!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(sender)||!/^[a-zA-Z]{16}$/.test(pass))throw fail("발신 이메일과 Google 앱 비밀번호 16자리를 확인하세요.");
   next.mailSender=sender;next.mailBox=await sealSecret(pass,"desk-settings","gmail",options.mediaKey);
 }
 if(email!==old.meetingEmail)next.meetingEmail=email;
 if(data.tokenAction==="replace"){
   if(!options.mediaKey||typeof data.token!=="string"||!data.token.trim()||data.token.length>4000)throw fail("TMDB 읽기 토큰 또는 서버 암호화 키를 확인하세요.");
   next.tokenBox=await sealSecret(data.token.trim(),"desk-settings","tmdb",options.mediaKey);next.tokenMode="custom";
 }else if(["default","none"].includes(data.tokenAction)){delete next.tokenBox;next.tokenMode=data.tokenAction;}
 else if(data.tokenAction!=="keep")throw fail("TMDB 설정을 확인하세요.");
 const saved=await db.prepare("UPDATE desk_settings SET revision=revision+1,config=? WHERE id=1 AND revision=? AND NOT EXISTS(SELECT 1 FROM viewer_invites WHERE email IN (?,?)) AND EXISTS(SELECT 1 FROM members m JOIN role_enrollments r ON r.subject=m.subject AND r.role=m.role WHERE m.subject=? AND m.role='screening') RETURNING revision").bind(JSON.stringify(next),config.revision,email,adminEmail,m.subject).first();
 if(!saved)throw fail("다른 창에서 변경했습니다. 최신 설정을 다시 불러오세요.",409);
 return view({...next,revision:saved.revision});
}
