const encoder = new TextEncoder();
const cookieName = "__Host-jaye";
const hours = 12;
const security = {"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY"};
export const json = (body,status=200) => Response.json(body,{status,headers:security});
export const randomKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
export async function fingerprint(value) {
  const digest = await crypto.subtle.digest("SHA-256",encoder.encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}
function equal(a,b) {
  return crypto.subtle.timingSafeEqual(encoder.encode(a),encoder.encode(b));
}
export function safePost(request) {
  return request.method==="POST" && request.headers.get("origin")===new URL(request.url).origin;
}
function redirect(path,token="") {
  const lifetime=token?hours*3600:0;
  return new Response(null,{status:303,headers:{...security,Location:path,
    "Set-Cookie":cookieName+"="+token+"; Path=/; Max-Age="+lifetime+"; Secure; HttpOnly; SameSite=Lax"}});
}
export function loginPage(message="",status=200) {
  const html=`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Jaye · EFM DESK 2027</title>
<link rel="apple-touch-icon" href="/desk/efm-icon-180.png">
<link rel="icon" href="/desk/efm-icon-32.png">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;font:16px system-ui;color:#191c24;background:#f9f9fa}
main{width:min(92vw,420px);padding:34px;border:1px solid #e2e3e7;border-radius:14px;background:white}
img{width:175px}h1{margin:25px 0;font-size:25px}label{display:grid;gap:8px;font-size:14px}
input,button{font:inherit;font-size:16px;border-radius:8px;padding:12px;border:1px solid #cecfd6;width:100%}
button{margin-top:14px;background:#bc1635;color:white;border:0;cursor:pointer}p{color:#a41530;font-size:14px}
</style><main><img src="/desk/jaye.png" alt="Jaye Entertainment"><h1>EFM DESK 2027</h1>
<form method="post" action="/login"><label>접속 비밀번호<input type="password" name="password" maxlength="256" autocomplete="current-password" required></label>
<button>로그인</button></form><p role="alert">${message}</p></main></html>`;
  return new Response(html,{status,headers:{...security,"Content-Type":"text/html; charset=utf-8",
    "Content-Security-Policy":"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"}});
}
export async function sessionHash(req) {
  const token=req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-jaye=([A-Za-z0-9+/]{43}=)(?:;|$)/);
  return token ? fingerprint(token[1]) : null;
}
export async function logout(req,db) {
  if(!safePost(req))return json({},403);
  const key=await sessionHash(req);
  if(key)await db.prepare("DELETE FROM jaye_sessions WHERE token_hash=?").bind(key).run();
  return redirect("/login");
}
export async function login(req,env) {
  if(req.method==="GET")return loginPage();
  if(!safePost(req)||Number(req.headers.get("content-length")||0)>4096)return json({},403);
  const db=env.DB,now=Date.now();
  const source=await fingerprint(req.headers.get("CF-Connecting-IP")||"local");
  const attempt=await db.prepare(`INSERT INTO jaye_attempts VALUES(?,1,?)
    ON CONFLICT(source) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END,
    expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING count`)
    .bind(source,now+300000,now,now).first();
  if(attempt.count>10)return loginPage("잠시 후 다시 시도하세요.",429);
  const form=await req.formData().catch(()=>null);
  const pass=form?.get("password");
  if(typeof pass!=="string"||pass.length>256)return loginPage("비밀번호를 확인하세요.",401);
  const credential=await fingerprint(pass);
  const owner=equal(credential,await fingerprint(env.JAYE_ADMIN_PASSWORD));
  const found=owner?{subject:"admin"}:await db.prepare(`SELECT subject FROM jaye_staff WHERE credential=?
    UNION ALL SELECT 'viewer-'||revision AS subject FROM viewer_invites WHERE credential=?`).bind(credential,credential).first();
  if(!found)return loginPage("비밀번호를 확인하세요.",401);
  const token=randomKey();
  const stored=owner?await fingerprint(token+env.JAYE_ADMIN_PASSWORD):credential;
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO jaye_keys VALUES(1,?)").bind(randomKey()),
    db.prepare("DELETE FROM jaye_attempts WHERE source=? OR expires<=?").bind(source,now),
    db.prepare("DELETE FROM jaye_sessions WHERE expires<=?").bind(now),
    db.prepare("INSERT INTO jaye_sessions VALUES(?,?,?,?)").bind(await fingerprint(token),found.subject,stored,now+hours*3600000)
  ]);
  return redirect("/desk",token);
}
export async function identity(req,env) {
  const key=await sessionHash(req);
  if(!key)return null;
  const row=await env.DB.prepare(`SELECT s.subject,s.credential,k.media,v.email,t.credential AS staffKey
    FROM jaye_sessions s JOIN jaye_keys k ON k.id=1
    LEFT JOIN viewer_invites v ON s.subject='viewer-'||v.revision AND s.credential=v.credential
    LEFT JOIN jaye_staff t ON s.subject=t.subject
    WHERE s.token_hash=? AND s.expires>?`).bind(key,Date.now()).first();
  if(!row)return null;
  if(row.subject==="admin"){
    const token=req.headers.get("cookie").match(/(?:^|;\s*)__Host-jaye=([A-Za-z0-9+/]{43}=)/)[1];
    if(equal(row.credential,await fingerprint(token+env.JAYE_ADMIN_PASSWORD)))return {...row,role:"screening"};
  }
  if(row.subject==="meeting"&&row.credential===row.staffKey)return {...row,role:"meeting"};
  return row.email?row:null;
}
