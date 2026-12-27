import {resetAlertPreferences, readAlertPreferences, setAlertPreference} from "./alerts.js";

export function notificationSettings(state) {
  if (!["online", "offline"].includes(state.mode) || !state.data.profile) return "";
  const prefs = readAlertPreferences(state.data.profile,state.data.role);
  const toggle = (key, label) => '<label class="settings-row"><span>' + label +
    '</span><input type="checkbox" data-notification-setting="' + key + '"' +
    (prefs[key] ? " checked" : "") + '></label>';
  return '<section class="settings-section" aria-labelledby="notification-options">' +
    '<h2 id="notification-options">일정 알림</h2><div class="panel settings-panel">' +
    toggle("screening", "스크리닝 알림") + toggle("meeting", "미팅 알림") +
    '<p class="settings-row">알림 시점 · 시작 30분 전</p>' + toggle("sound", "알림음") + toggle("vibrate", "진동") +
    '<button type="button" data-action="reset-notifications">기본 설정으로 복원</button><p class="meta">이 기기에서 이 계정에 적용됩니다. 앱을 열어 두면 베를린 현지 일정에 맞춰 알립니다. 소리와 진동은 기기의 지원 및 허용 범위에서 작동합니다.</p><p role="status" data-notification-status></p></div></section>';
}

export function changeNotificationSetting(input, profile,role) {
  if (!profile) return;
  const key = input.dataset.notificationSetting;
  const value = input.type === "checkbox" ? input.checked : Number(input.value);
  const section=input.closest("section");
  const status = section.querySelector("[data-notification-status]");
  try {
    if(input.dataset.action==="reset-notifications"){
      resetAlertPreferences(profile);
      const defaults=readAlertPreferences(profile,role);
      for(const toggle of section.querySelectorAll("[data-notification-setting]"))toggle.checked=defaults[toggle.dataset.notificationSetting];
      status.textContent="이 계정의 역할별 기본 설정을 복원했습니다.";
      return;
    }
    setAlertPreference(profile, key, value);
    status.textContent = "개인 알림 설정을 적용했습니다.";
  } catch {
    const prefs = readAlertPreferences(profile,role);
    if (input.type === "checkbox") input.checked = prefs[key];
    else input.value = prefs[key];
    status.textContent = "이 기기에 알림 설정을 저장할 수 없습니다.";
  }
}
