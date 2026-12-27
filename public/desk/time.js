const berlin = new Intl.DateTimeFormat("sv-SE", {timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
export function berlinWall(instant) { return berlin.format(new Date(instant)).replace(" ","T"); }
export function toInstant(wall) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(wall)) throw Error("베를린 날짜와 시간을 입력하세요.");
  const nominal = Date.parse(wall + ":00Z");
  if (!Number.isFinite(nominal)) throw Error("날짜가 올바르지 않습니다.");
  const matches = [1,2].map(h=>new Date(nominal-h*3600000).toISOString()).filter(t=>berlinWall(t)===wall);
  if(matches.length!==1) throw Error("서머타임 전환으로 존재하지 않거나 두 번 나타나는 시각입니다.");
  return matches[0];
}
export function daily(events,date,kind) {
  return events.filter(e=>berlinWall(e.start).slice(0,10)===date && (!kind || e.kind===kind)).sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id));
}
export function displayTime(iso,zone="Europe/Berlin") {
  const options={timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"};
  if(zone==="Asia/Seoul") Object.assign(options,{month:"2-digit",day:"2-digit"});
  return new Intl.DateTimeFormat("ko-KR",options).format(new Date(iso));
}
