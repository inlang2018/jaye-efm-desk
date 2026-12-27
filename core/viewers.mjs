import {randomKey,fingerprint} from "./access.mjs";
const fail = (message, status=422) => Object.assign(new Error(message), {status});
const normalize = value => typeof value === "string" ? value.trim().toLowerCase() : "";
const adminExists = "EXISTS (SELECT 1 FROM members m JOIN role_enrollments r ON r.subject=m.subject AND r.role=m.role WHERE m.subject=? AND m.role='screening')";

export async function viewerMember(db, subject, rawEmail, claim) {
  const email = normalize(rawEmail);
  if (!email) return null;
  let grant=await db.prepare("SELECT subject FROM viewer_invites WHERE email=?").bind(email).first();
  if (grant && grant.subject===null && claim) {
    await db.prepare(`UPDATE viewer_invites SET subject=? WHERE email=? AND subject IS NULL
      AND NOT EXISTS (SELECT 1 FROM viewer_invites WHERE subject=?)
      AND NOT EXISTS (SELECT 1 FROM role_enrollments WHERE subject=?)`).bind(subject,email,subject,subject).run();
    grant=await db.prepare("SELECT subject FROM viewer_invites WHERE email=?").bind(email).first();
  }
  return grant?.subject===subject ? {subject,role:"reader",editFilms:0,editSchedule:0,screeningAdmin:0} : null;
}

export async function manageViewers({request,db,m,options,config,budget}) {
  if (!m.screeningAdmin) throw fail("사용자 관리 권한이 필요합니다.",403);
  let password;
  if (request.method === "POST") {
    if (request.headers.get("origin") !== new URL(request.url).origin || !request.headers.get("content-type")?.startsWith("application/json")) throw fail("동일 출처 JSON 요청이 필요합니다.",403);
    const data = await budget(request);
    if (!data || Object.keys(data).some(key=>!["action","email","revision"].includes(key))) throw fail("이메일과 작업을 확인하세요.");
    const email = normalize(data.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254) throw fail("이메일 주소를 확인하세요.");
    let saved;
    if (data.action === "invite" && data.revision === 0) {
      if ([options.screeningInvite,config.meetingEmail??options.meetingInvite].some(value=>normalize(value)===email)) throw fail("담당자 계정은 VIEW 사용자로 추가할 수 없습니다.");
      password=randomKey();
      saved = await db.prepare(`INSERT INTO viewer_invites(email,revision,credential)
        SELECT ?,?,? WHERE ${adminExists} AND EXISTS(SELECT 1 FROM desk_settings WHERE id=1 AND revision=?)
        ON CONFLICT(email) DO NOTHING RETURNING email`).bind(email,crypto.randomUUID(),await fingerprint(password),m.subject,config.revision).first();
    } else if (data.action === "revoke" && typeof data.revision === "string") {
      saved = await db.prepare(`DELETE FROM viewer_invites WHERE email=? AND revision=? AND ${adminExists} RETURNING email`).bind(email,data.revision,m.subject).first();
    } else throw fail("현재 목록에서 작업을 선택하세요.");
    if (!saved) throw fail("사용자 목록이나 권한이 변경되었습니다. 다시 조회하세요.",409);
  }
  const result = await db.prepare(`SELECT email,revision,CASE WHEN subject IS NULL THEN 'pending' ELSE 'active' END AS status FROM viewer_invites WHERE ${adminExists} ORDER BY email`).bind(m.subject).run();
  return {viewers:result.results,password};
}
