// Only the hosted request handler supplies the identity and invitation addresses.
export function invitedRole(email, screeningAddress, meetingAddress) {
  const normalize = value => typeof value === "string" ? value.trim().toLowerCase() : "";
  const account = normalize(email);
  const screening = normalize(screeningAddress);
  const meeting = normalize(meetingAddress);
  if (!account || screening === meeting) return null;
  if (account === screening) return "screening";
  if (account === meeting) return "meeting";
  return null;
}

export async function findMember(db, subject, role) {
  const find = () => db.prepare(`SELECT members.*,
    EXISTS(SELECT 1 FROM role_enrollments AS r WHERE r.subject = members.subject
      AND r.role = 'screening' AND members.role = 'screening') AS screeningAdmin
    FROM members WHERE subject = ?`).bind(subject).first();
  const existing = await find();
  if (existing || (role !== "screening" && role !== "meeting")) return existing;

  // Consume each invitation once. Keeping this receipt after a member is
  // revoked prevents a later sign-in or a recycled address from regranting it.
  await db.batch([
    db.prepare(`INSERT INTO members (subject, role, editSchedule, editFilms)
      SELECT ?, ?, 1, ?
      WHERE NOT EXISTS (SELECT 1 FROM role_enrollments WHERE role = ? OR subject = ?)
      ON CONFLICT DO NOTHING`).bind(subject, role, role === "screening" ? 1 : 0, role, subject),
    db.prepare(`INSERT INTO role_enrollments (role, subject)
      SELECT role, subject FROM members WHERE role = ? AND subject = ?
      ON CONFLICT DO NOTHING`).bind(role, subject)
  ]);
  return find();
}
