export const statusOptions={
  rsvpRequired:["필요","불필요"],
  rsvpApplied:["미신청","신청 완료"],
  rsvpRegistered:["미확인","확인 대기","등록 완료","등록 거절"],
  attended:["관람 전","관람 완료","불참"]
};
export function screeningStatus(record={},personal){
  const legacy=record.rsvp;
  const uncertain=Boolean(legacy)&&!["미신청","신청 완료","불필요"].includes(legacy);
  return {
    rsvpRequired:record.rsvpRequired??(legacy==="불필요"?"불필요":"필요"),
    rsvpApplied:record.rsvpApplied??(legacy==="신청 완료"?"신청 완료":uncertain?"":"미신청"),
    rsvpRegistered:record.rsvpRegistered??({대기:"확인 대기",확정:"등록 완료"}[legacy]||"미확인"),
    attended:record.attended??(["관람 완료","불참"].includes(personal?.attendance)?personal.attendance:"관람 전")
  };
}
export function setScreeningStatus(input,previous){
  const historical=input.rsvp??previous.rsvp;
  if(input.rsvp!==undefined&&input.rsvp!==previous.rsvp&&!["미신청","신청 완료","확정","대기","취소","불필요"].includes(historical))throw Error("기존 RSVP 값을 확인하세요.");
  const result=screeningStatus({...previous,rsvp:historical});
  if(input.rsvp!==undefined && input.rsvp!==previous.rsvp){
    if(["미신청","신청 완료"].includes(input.rsvp))result.rsvpApplied=input.rsvp;
    if(input.rsvp==="확정")result.rsvpRegistered="등록 완료";
    if(input.rsvp==="대기")result.rsvpRegistered="확인 대기";
    if(input.rsvp==="불필요")result.rsvpRequired="불필요";
    if(previous.rsvp==="불필요"&&input.rsvp!=="불필요")result.rsvpRequired="필요";
  }
  // Preserve unknown legacy application history until a specialist explicitly resolves it.
  for(const [key,choices] of Object.entries(statusOptions)){
    if(input[key]===undefined)continue;
    if(!choices.includes(input[key]))throw Error("RSVP 또는 실제 참석 값을 확인하세요.");
    result[key]=input[key];
  }
  // Legacy attendance may exist only in a private row. Leave it there on unrelated edits.
  if(!Object.hasOwn(input,"attended")&&!Object.hasOwn(previous,"attended"))delete result.attended;
  let compatibility=historical??result.rsvpApplied;
  if(Object.keys(statusOptions).some(k=>Object.hasOwn(input,k)) && ["미신청","신청 완료","불필요","대기","확정",""].includes(compatibility)){
    compatibility=result.rsvpRequired==="불필요"?"불필요":result.rsvpRegistered==="등록 완료"?"확정":
      result.rsvpRegistered==="확인 대기"?"대기":result.rsvpApplied||compatibility||"미신청";
  }
  return {...result,rsvp:compatibility};
}
