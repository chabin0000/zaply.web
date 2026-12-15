import { loadLastDisplayName, validateDisplayName } from "../blocks/services/display-name.js";
import { PROFILE_KEY, PROFILE_UPDATED, escapeMarkup, needsGuestName, readGuestName, readProfile, saveGuestProfile } from "./console-state.js";

export function showGuestNameSetup(storage) {
  const dialog = document.createElement("dialog");
  dialog.className = "nx-profile-dialog nx-guest-setup";
  dialog.setAttribute("aria-labelledby", "nx-guest-title");
  const name = readGuestName(storage) || loadLastDisplayName(storage);
  dialog.innerHTML = `<form class="nx-profile-form">
    <div class="nx-money-mark" aria-hidden="true">M</div>
    <h1 id="nx-guest-title">게임머니가 추가됐어요!</h1>
    <p class="nx-guest-copy">게임과 랭킹에서 사용할 자플 이름을 설정해 주세요.</p>
    <label class="nx-name-label" for="nx-guest-name">자플 이름</label>
    <input id="nx-guest-name" name="name" type="text" maxlength="16" required autocomplete="nickname" autofocus value="${escapeMarkup(name)}">
    <p class="nx-profile-message" role="status">3~16자 · 한글, 영문, 숫자, _</p>
    <button type="submit" class="nx-primary">이름 저장</button>
  </form>`;
  const message = dialog.querySelector('[role="status"]');
  function close() {
    window.removeEventListener("storage", sync);
    dialog.close();
    dialog.remove();
    window.dispatchEvent(new Event(PROFILE_UPDATED));
  }
  function sync(event) {
    if (event.key === PROFILE_KEY && !needsGuestName(storage)) close();
  }
  window.addEventListener("storage", sync);
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("cancel", (event) => event.preventDefault());
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = event.currentTarget.elements.name.value;
    const error = validateDisplayName(name);
    if (error) { message.textContent = error; return; }
    if (!saveGuestProfile(storage, { ...readProfile(storage), name })) {
      message.textContent = "이름을 저장할 수 없습니다. 브라우저의 사이트 저장 권한을 확인해 주세요.";
      return;
    }
    close();
  });
  document.body.append(dialog);
  dialog.showModal();
}
