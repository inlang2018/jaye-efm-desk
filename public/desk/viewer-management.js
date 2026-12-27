export function viewerManagement() {
  return '<section class="panel" id="viewer-management" aria-labelledby="viewer-heading">' +
    '<h2 id="viewer-heading">사용자 관리</h2><p>미팅 담당자에게 발급한 비밀번호를 안전하게 전달하세요. 재발급하면 이전 비밀번호와 세션은 만료됩니다.</p><div class="actions"><button type="button" data-meeting-key>미팅 비밀번호 발급</button><button type="button" data-meeting-revoke>미팅 접근 회수</button></div><p data-key-result></p><h3>조회 전용 사용자</h3><p>등록 시 한 번 표시되는 비밀번호를 담당자에게 전달하세요.</p>' +
    '<form><label class="field">조회 사용자 이메일<input type="email" name="viewerEmail" required maxlength="254" autocomplete="off"></label>' +
    '<div class="actions"><button type="button" data-viewer-invite disabled>조회 사용자 등록</button><button type="button" data-viewer-reload>다시 불러오기</button></div></form>' +
    '<div data-viewer-list></div><p role="status" aria-live="polite">조회 사용자를 불러오는 중…</p>' +
    '<p class="meta">권한을 회수하면 앱 서버 접근이 즉시 중지됩니다. 연결이 끊긴 기기에서는 마지막 저장 후 최대 7일 동안 PIN으로 기존 자료를 열 수 있습니다.</p></section>';
}

export async function hydrateViewerManagement() {
  const section = document.querySelector("#viewer-management");
  if (!section) return;
  const result = section.querySelector("[data-key-result]");
  async function meetingAccess(revoke){
    if(!confirm(revoke?"미팅 담당자의 접속 권한을 회수할까요?":"기존 접속을 종료하고 새 미팅 비밀번호를 발급할까요?"))return;
    result.textContent="";
    try{
      const response=await fetch("/api/meeting-access"+(revoke?"?revoke":""),{method:"POST"});
      if(!response.ok)throw Error();
      const data=await response.json();
      result.textContent=revoke?"미팅 접근을 회수했습니다.":"미팅 비밀번호 · "+data.password;
    }catch{result.textContent="요청을 확인할 수 없습니다. 다시 시도하세요.";}
  }
  section.querySelector("[data-meeting-key]").onclick=()=>meetingAccess(false);
  section.querySelector("[data-meeting-revoke]").onclick=()=>meetingAccess(true);
  const form = section.querySelector("form");
  const list = section.querySelector("[data-viewer-list]");
  const status = section.querySelector('[role="status"]');
  let busy = false;
  let loaded = false;

  async function refresh(action, email, revision) {
    if (busy) return;
    busy = true;
    const disable = value => section.querySelectorAll("input,button").forEach(el => { el.disabled = value; });
    disable(true);
    status.textContent = "접근 권한을 확인하는 중…";
    try {
      const options = {credentials: "same-origin", cache: "no-store"};
      if (action) Object.assign(options, {
        method: "POST", headers: {"content-type": "application/json"},
        body: JSON.stringify({action, email, revision})
      });
      const response = await fetch("/api/desk?viewers=1", options);
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "조회 권한을 변경할 수 없습니다.");
      if (!section.isConnected) return;
      list.replaceChildren();
      for (const viewer of data.viewers) {
        const row = document.createElement("div");
        row.className = "settings-row";
        const identity = document.createElement("span");
        identity.textContent = viewer.email + (viewer.status === "active" ? " · 로그인 확인" : " · 첫 로그인 대기");
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.textContent = "권한 회수";
        revoke.setAttribute("aria-label", viewer.email + " 권한 회수");
        revoke.addEventListener("click", () => refresh("revoke", viewer.email, viewer.revision));
        row.append(identity, revoke);
        list.append(row);
      }
      if (!data.viewers.length) list.textContent = "등록된 조회 사용자가 없습니다.";
      if (action === "invite") form.reset();
      loaded = true;
      status.textContent = action === "invite" ? "조회 비밀번호 · "+data.password :
        action === "revoke" ? "앱 조회 권한을 회수했습니다." : "";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      disable(false);
      section.querySelector("[data-viewer-invite]").disabled = !loaded;
    }
  }
  form.addEventListener("submit", event => event.preventDefault());
  section.querySelector("[data-viewer-invite]").addEventListener("click", () => {
    if (form.reportValidity()) void refresh("invite", form.elements.viewerEmail.value.trim(), 0);
  });
  section.querySelector("[data-viewer-reload]").addEventListener("click", () => refresh());
  await refresh();
}
