import { assetUrl } from "../services/assets.js";
import { PREFERENCES_KEY, PROFILE_KEY, PROFILE_UPDATED, readPreferences, readProfile, saveGuestProfile, saveValue, escapeMarkup } from "./console-state.js";
import { CONSOLE_ENTRIES, orderedConsoleEntries } from "../domain/console-catalog.js";
import { RECENT_KEY, readRecentlyPlayed, recordRecentlyPlayed } from "../blocks/services/recent.js";
import { gameCover } from "./game-covers.js";
import { validateDisplayName } from "../blocks/services/display-name.js";
import { bindMoneyBalance, moneyMarkup, shopIcon } from "./console-shop.js";
import { openPatchNotes } from "./patch-notes.js";

const svg = (content, extra = "") => `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true" ${extra}>${content}</svg>`;
const icons = {
  news: svg('<path d="M10 10h28a2 2 0 0 1 2 2v21a2 2 0 0 1-2 2H23l-8 5v-5h-5a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2Z" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M14 19h20M14 27h20" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'),
  settings: svg('<circle cx="24" cy="24" r="11" stroke="currentColor" stroke-width="3.5"/><path d="M24 5v8M24 35v8M5 24h8M35 24h8M10.5 10.5l5.7 5.7M31.8 31.8l5.7 5.7M10.5 37.5l5.7-5.7M31.8 16.2l5.7-5.7" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>'),
  wifi: svg('<path d="M5 18q19-15 38 0M12 26q12-10 24 0M19 34q5-5 10 0" stroke="currentColor" stroke-width="5"/><circle cx="24" cy="40" r="2.5" fill="currentColor"/>'),
};
let preferences;
let audioContext;
const reduceQuery = matchMedia("(prefers-reduced-motion: reduce)");
function storage() { try { return localStorage; } catch { return null; } }
function applyPreferences(value) {
  preferences = value;
  document.documentElement.dataset.consoleTheme = value.theme;
  document.documentElement.dataset.consoleMotion = value.motion === "reduced" || reduceQuery.matches ? "reduced" : "full";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", value.theme === "dark" ? "#2d2d2d" : "#ebebeb");
}
applyPreferences(readPreferences(storage()));
reduceQuery.addEventListener("change", () => applyPreferences(preferences));
const reduced = () => document.documentElement.dataset.consoleMotion === "reduced";
function tone(kind = "move") {
  if (!preferences.sound) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === "suspended") void audioContext.resume().catch(() => {});
    const now = audioContext.currentTime;
    const notes = kind === "open" ? [660, 990] : kind === "back" ? [620, 420] : [880];
    notes.forEach((frequency, i) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, now + i * .045);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * .8, now + i * .045 + .09);
      gain.gain.setValueAtTime(0, now + i * .045);
      gain.gain.linearRampToValueAtTime(.055, now + i * .045 + .007);
      gain.gain.exponentialRampToValueAtTime(.001, now + i * .045 + .11);
      oscillator.connect(gain); gain.connect(audioContext.destination);
      oscillator.start(now + i * .045); oscillator.stop(now + i * .045 + .12);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    });
  } catch { /* Audio support is optional. */ }
}
function avatar(profile) {
  return `<img src="${profile.image || assetUrl("/assets/default-profile.png")}" alt="" draggable="false">`;
}
function animate(element, frames, options = {}) {
  const animation = element.animate(frames, { duration: reduced() ? 1 : 340, easing: "cubic-bezier(.2,.8,.2,1)", ...options });
  return animation.finished.catch(() => {});
}
function enter(element) { void animate(element, [{ opacity: 0, transform: "scale(1.035)" }, { opacity: 1, transform: "scale(1)" }]); }
let lastHomeSelection = "";
let lastHomeHistory = null;

export async function launchConsoleItem(element, entry, navigate) {
  if (element.dataset.launching) return;
  element.dataset.launching = "true";
  tone("open");
  if (!reduced()) await animate(element, [{ transform: "scale(1.035)", filter: "brightness(1)" }, { transform: "scale(1.10)", filter: "brightness(1.22)" }, { transform: "scale(.97)", opacity: .35 }], { duration: 250 });
  delete element.dataset.launching;
  await navigate(entry.route);
}

export function mountConsoleHome(root, { navigate, openDaily }) {
  let profile = readProfile(storage());
  const abort = new AbortController();
  const signal = abort.signal;
  root.innerHTML = `<section class="nx-home" aria-label="ZAPLY 홈">
    <header class="nx-statusbar">
      <button class="nx-profile nx-item" data-home-item="profile" aria-label="${escapeMarkup(profile.name)} 프로필 편집"><span class="nx-avatar">${avatar(profile)}</span><span class="nx-profile-label">${escapeMarkup(profile.name)}</span></button>
      <div class="nx-status">${moneyMarkup()}<time class="nx-time" aria-label="현재 시간"></time><span class="nx-network" aria-label="온라인">${icons.wifi}</span><span class="nx-battery" hidden><span class="nx-battery-value"></span><span class="nx-battery-icon"><i></i></span></span></div>
    </header>
    <section class="nx-game-space" aria-label="최근 플레이 순서의 게임"><h1 class="nx-game-heading"></h1><nav class="nx-game-shelf" aria-label="게임 선택">${orderedConsoleEntries(storage()).map(entry => `<${entry.mode === "navigation" ? 'a href="'+entry.url+'" target="_top"' : "button"} class="nx-game-tile nx-item" data-home-item="game:${entry.id}" data-launch-id="${entry.id}" aria-label="${escapeMarkup(entry.title)}"><span class="nx-tile-art">${gameCover(entry)}</span>${entry.id === "skate-3" ? '<span class="nx-tile-badge">FAN GAME</span>' : ""}</${entry.mode === "navigation" ? "a" : "button"}>`).join("")}</nav><p class="nx-shelf-caption">최근에 플레이한 순서</p></section>
    <nav class="nx-dock" aria-label="홈 메뉴">
      <button class="nx-applet nx-item nx-news" data-home-item="news" aria-label="뉴스"><span class="nx-disc">${icons.news}</span><span class="nx-item-label">뉴스</span></button>
      <button class="nx-applet nx-item nx-shop" data-home-item="shop" aria-label="상점"><span class="nx-disc">${shopIcon}</span><span class="nx-item-label">상점</span></button>
      <button class="nx-applet nx-item nx-settings" data-home-item="settings" aria-label="설정"><span class="nx-disc">${icons.settings}</span><span class="nx-item-label">설정</span></button>
    </nav>
    <footer class="nx-footer"><button type="button" class="nx-attendance-shortcut" data-open-daily><span aria-hidden="true">✦</span> 출석 룰렛</button><div class="nx-hints"><span class="nx-keyboard-hint"><span class="nx-arrows">↔</span> 이동</span><span><kbd>A</kbd> 선택</span></div></footer>
  </section><div class="nx-live sr-only" role="status" aria-live="polite"></div>`;
  const scene = root.querySelector(".nx-home");
  const items = [...root.querySelectorAll("[data-home-item]")];
  const source = items.find(item => item.dataset.homeItem === "profile");
  const shelf = root.querySelector(".nx-game-shelf");
  const daily = root.querySelector("[data-open-daily]");
  daily.addEventListener("click", openDaily, { signal });
  bindMoneyBalance(root, storage(), signal);
  const gameItems = () => [...shelf.querySelectorAll("[data-launch-id]")];
  shelf.addEventListener("wheel", event => { if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) { event.preventDefault(); shelf.scrollLeft += event.deltaY; } }, {signal, passive:false});
  let lastGameItem = gameItems()[0];
  let selected = "";
  let dialog;
  let closeNews;
  let flying;
  let closing = false;
  let homeAvatarBounds;
  function select(item, audible = true) {
    if (selected === item.dataset.homeItem) return;
    selected = item.dataset.homeItem;
    lastHomeSelection = selected;
    items.forEach(button => button.classList.toggle("is-selected", button === item));
    if (item.dataset.launchId) {
      lastGameItem = item;
      root.querySelector(".nx-game-heading").textContent = CONSOLE_ENTRIES.find(entry => entry.id === item.dataset.launchId).title;
      const left = item.offsetLeft - shelf.offsetLeft;
      if (left < shelf.scrollLeft + 20) shelf.scrollTo({ left: Math.max(0, left - shelf.clientWidth * .08), behavior: reduced() ? "instant" : "smooth" });
      else if (left + item.offsetWidth > shelf.scrollLeft + shelf.clientWidth - 25) shelf.scrollTo({ left: left + item.offsetWidth - shelf.clientWidth + shelf.clientWidth * .08, behavior: reduced() ? "instant" : "smooth" });
    }
    if (audible) tone();
  }
  const historySignature = JSON.stringify(readRecentlyPlayed(storage()));
  const historyChanged = lastHomeHistory !== historySignature;
  lastHomeHistory = historySignature;
  select((!historyChanged && items.find(item => item.dataset.homeItem === lastHomeSelection)) || gameItems()[0], false);
  items.forEach(item => {
    item.addEventListener("pointerenter", event => { if (event.pointerType !== "touch") select(item); }, { signal });
    item.addEventListener("focus", () => select(item), { signal });
    item.addEventListener("click", () => {
      select(item, false);
      if (item.dataset.homeItem === "news") { tone("open"); closeNews = openPatchNotes({ storage: storage() }); }
      if (item.dataset.homeItem === "shop") { tone("open"); navigate("/shop"); }
      if (item.dataset.homeItem === "settings") { tone("open"); navigate("/settings"); }
      if (item.dataset.homeItem === "profile") { tone("open"); openProfile(); }
      if (item.dataset.launchId) { const entry = CONSOLE_ENTRIES.find(entry => entry.id === item.dataset.launchId); if(entry.mode === "navigation") { tone("open"); recordRecentlyPlayed(storage(),entry.id); } else void launchConsoleItem(item, entry, navigate); }
    }, { signal });
  });
  const updateClock = () => { root.querySelector(".nx-time").textContent = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date()); };
  const updateNetwork = () => { const element = root.querySelector(".nx-network"); element.classList.toggle("is-offline", !navigator.onLine); element.setAttribute("aria-label", navigator.onLine ? "온라인" : "오프라인"); };
  updateClock(); updateNetwork();
  const interval = setInterval(updateClock, 15000);
  window.addEventListener("online", updateNetwork, { signal }); window.addEventListener("offline", updateNetwork, { signal });
  // Show real battery information only when the browser actually provides it.
  if (navigator.getBattery) navigator.getBattery().then(battery => {
    if (signal.aborted) return;
    const update = () => {
      const level = Math.round(battery.level * 100);
      const element = root.querySelector(".nx-battery");
      element.hidden = false; element.setAttribute("aria-label", `배터리 ${level}%${battery.charging ? ", 충전 중" : ""}`);
      element.querySelector(".nx-battery-value").textContent = `${level}%`;
      element.querySelector("i").style.width = `${level}%`;
    };
    update(); battery.addEventListener("levelchange", update, { signal }); battery.addEventListener("chargingchange", update, { signal });
  }).catch(() => {});

  async function fly(from, to, image) {
    flying?.remove();
    const element = document.createElement("span"); flying = element;
    element.className = "nx-flying-avatar"; element.innerHTML = image;
    Object.assign(element.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.width}px`, height: `${to.height}px` });
    (dialog?.open ? dialog : document.body).append(element);
    await animate(element, [
      { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width})` },
      { transform: "translate(0, 0) scale(1)" },
    ], { duration: reduced() ? 1 : 460 });
    element.remove(); if (flying === element) flying = null;
  }
  function openProfile() {
    if (dialog || closing) return;
    let draft = { ...profile };
    let busy = false;
    const from = source.querySelector(".nx-avatar").getBoundingClientRect();
    homeAvatarBounds = from;
    dialog = document.createElement("dialog");
    dialog.className = "nx-profile-dialog";
    dialog.setAttribute("aria-labelledby", "nx-profile-title");
    dialog.innerHTML = `<form class="nx-profile-form"><button type="button" class="nx-close" aria-label="프로필 닫기">×</button><div class="nx-editor-avatar">${avatar(draft)}</div><p class="nx-eyebrow">YOUR SPACE</p><h1 id="nx-profile-title">내 프로필</h1><label class="nx-upload">사진 변경<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="프로필 사진 파일 선택"></label><p class="nx-file-help">JPG, PNG, WebP, GIF · 최대 10 MB</p><label class="nx-name-label" for="nx-profile-name">이름</label><input id="nx-profile-name" name="name" type="text" maxlength="16" required value="${escapeMarkup(draft.name)}" autocomplete="nickname"><p class="nx-profile-message" role="status">3~16자 · 한글, 영문, 숫자, _</p><div class="nx-form-actions"><button type="button" class="nx-secondary" data-cancel>취소</button><button type="submit" class="nx-primary">저장</button></div></form>`;
    root.append(dialog); dialog.showModal();
    const editor = dialog;
    scene.classList.add("is-blurred"); scene.inert = true;
    const target = dialog.querySelector(".nx-editor-avatar");
    const message = dialog.querySelector(".nx-profile-message");
    dialog.querySelector(".nx-upload").insertAdjacentHTML("afterend", '<button type="button" class="nx-reset-photo">기본 사진</button>');
    const resetPhoto = dialog.querySelector(".nx-reset-photo");
    resetPhoto.disabled = !draft.image;
    resetPhoto.addEventListener("click", () => { draft.image = ""; target.innerHTML = avatar(draft); resetPhoto.disabled = true; message.textContent = "기본 사진을 적용하려면 저장을 누르세요."; }, { signal });
    source.style.visibility = "hidden"; target.style.visibility = "hidden";
    void fly(from, target.getBoundingClientRect(), avatar(profile)).then(() => { if (!closing && dialog === editor) target.style.visibility = ""; });
    // Keep the panel geometry still: the avatar travels independently above it.
    // Fading the card itself prevents the old empty rectangle from flashing first.
    void animate(editor.querySelector("form"), [{ opacity: 0 }, { opacity: 1 }], { duration: reduced() ? 1 : 260, delay: reduced() ? 0 : 80, fill: "backwards" });
    dialog.querySelector(".nx-close").addEventListener("click", closeProfile, { signal });
    dialog.querySelector("[data-cancel]").addEventListener("click", closeProfile, { signal });
    dialog.addEventListener("cancel", event => { event.preventDefault(); closeProfile(); }, { signal });
    dialog.addEventListener("click", event => { if (event.target === dialog) { const box = dialog.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeProfile(); } }, { signal });
    const fileInput = dialog.querySelector('[type="file"]');
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0]; if (!file) return;
      if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type) || file.size > 10 * 1024 * 1024) { message.textContent = "10 MB 이하의 JPG, PNG, WebP, GIF 이미지를 선택하세요."; fileInput.value = ""; return; }
      busy = true; dialog.querySelector('[type="submit"]').disabled = true; message.textContent = "사진을 준비하고 있습니다…";
      try {
        const image = await createImageBitmap(file);
        const canvas = document.createElement("canvas"); canvas.width = canvas.height = 384;
        const context = canvas.getContext("2d");
        const side = Math.min(image.width, image.height);
        context.fillStyle = "#ededed"; context.fillRect(0, 0, 384, 384);
        context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 384, 384);
        image.close(); draft.image = canvas.toDataURL("image/jpeg", .87);
        resetPhoto.disabled = false;
        target.innerHTML = avatar(draft); message.textContent = "사진이 준비되었습니다. 저장을 눌러 적용하세요.";
      } catch { message.textContent = "이미지를 읽을 수 없습니다. 다른 파일을 선택하세요."; }
      finally { busy = false; if (dialog === editor) editor.querySelector('[type="submit"]').disabled = false; }
    }, { signal });
    dialog.querySelector("form").addEventListener("submit", event => {
      event.preventDefault(); if (busy) return;
      const name = dialog.querySelector('[name="name"]').value.trim();
      const error = validateDisplayName(name);
      if (error) { message.textContent = error; dialog.querySelector('[name="name"]').focus(); return; }
      draft.name = name;
      if (!saveGuestProfile(storage(), draft)) { message.textContent = "저장 공간을 사용할 수 없습니다. 브라우저의 사이트 저장 권한을 확인하세요."; return; }
      refreshProfile();
      root.querySelector(".nx-live").textContent = "프로필이 저장되었습니다.";
      closeProfile();
    }, { signal });
  }
  async function closeProfile() {
    if (!dialog || closing) return;
    closing = true; tone("back");
    const currentDialog = dialog;
    currentDialog.classList.add("is-closing");
    currentDialog.querySelector("form").getAnimations().forEach(animation => animation.cancel());
    const target = currentDialog.querySelector(".nx-editor-avatar");
    target.style.visibility = "hidden";
    scene.classList.remove("is-blurred"); scene.inert = false;
    await Promise.all([
      fly(target.getBoundingClientRect(), homeAvatarBounds, avatar(profile)),
      animate(currentDialog.querySelector("form"), [{ opacity: 1 }, { opacity: 0 }], { duration: reduced() ? 1 : 180, fill: "forwards" }),
    ]);
    currentDialog.close(); currentDialog.remove(); dialog = null;
    source.style.visibility = ""; closing = false;
    if (!signal.aborted) source.focus({ preventScroll: true });
  }
  document.addEventListener("keydown", event => {
    if (dialog || document.querySelector("dialog[open]") || document.activeElement === daily || event.altKey || event.ctrlKey || event.metaKey) return;
    const selectedItem = items.find(item => item.dataset.homeItem === selected) || gameItems()[0];
    const row = gameItems(); const index = row.indexOf(selectedItem);
    const dock = items.filter(item => item.classList.contains("nx-applet"));
    const dockIndex = dock.indexOf(selectedItem);
    let next;
    if (event.key === "ArrowUp") next = index >= 0 ? source : lastGameItem;
    if (event.key === "ArrowDown") next = selected === "profile" ? lastGameItem : index >= 0 ? dock[0] : selectedItem;
    if (event.key === "ArrowLeft") next = index >= 0 ? row[Math.max(0, index - 1)] : (dock[dockIndex - 1] || selectedItem);
    if (event.key === "ArrowRight") next = index >= 0 ? row[Math.min(row.length - 1, index + 1)] : (dockIndex >= 0 ? dock[dockIndex + 1] || selectedItem : selectedItem);
    if (event.key === "Home") next = row[0];
    if (event.key === "End") next = row.at(-1);
    if (next) { event.preventDefault(); select(next); next.focus({ preventScroll: true }); }
    if (event.key.toLowerCase() === "a" || ((event.key === "Enter" || event.key === " ") && !items.includes(document.activeElement))) { event.preventDefault(); selectedItem.click(); }
  }, { signal });
  function refreshProfile() {
    profile = readProfile(storage());
    source.querySelector(".nx-avatar").innerHTML = avatar(profile);
    source.querySelector(".nx-profile-label").textContent = profile.name;
    source.setAttribute("aria-label", profile.name + " 프로필 편집");
  }
  window.addEventListener(PROFILE_UPDATED, refreshProfile, { signal });
  const sync = event => {
    if (event.key === PREFERENCES_KEY) applyPreferences(readPreferences(storage()));
    if ((!event.key || event.key === PROFILE_KEY) && !dialog) refreshProfile();
    if (event.key === RECENT_KEY) {
      lastHomeHistory = JSON.stringify(readRecentlyPlayed(storage()));
      const before = new Map(gameItems().map(item => [item.dataset.launchId, item.getBoundingClientRect()]));
      orderedConsoleEntries(storage()).forEach(entry => shelf.append(gameItems().find(item => item.dataset.launchId === entry.id)));
      if (!reduced()) gameItems().forEach(item => { const prior = before.get(item.dataset.launchId); const after = item.getBoundingClientRect(); void animate(item, [{ transform: `translateX(${prior.x - after.x}px)` }, { transform: "none" }]); });
      shelf.scrollTo({ left: 0, behavior: reduced() ? "instant" : "smooth" });
      if (!dialog) select(gameItems()[0], false);
    }
  };
  window.addEventListener("storage", sync, { signal });
  enter(scene);
  return () => { abort.abort(); clearInterval(interval); closeNews?.(); dialog?.close(); dialog?.remove(); flying?.remove(); };
}

export { tone as playConsoleSound, enter as enterConsoleScreen, animate as animateConsole };

export function mountConsoleSettings(root, { navigate }) {
  const abort = new AbortController(); const signal = abort.signal;
  root.innerHTML = `<section class="nx-settings-page" aria-labelledby="nx-settings-title"><header class="nx-settings-header"><button class="nx-back" aria-label="홈으로 돌아가기"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div><p class="nx-eyebrow">ZAPLY / PREFERENCES</p><h1 id="nx-settings-title">설정</h1></div></header><div class="nx-settings-body"><div class="nx-settings-intro"><span class="nx-settings-symbol">${icons.settings}</span><h2>나에게 맞는<br>플레이 공간.</h2><p>원하는 분위기와 움직임으로<br>홈 화면을 설정하세요.</p></div><div class="nx-settings-list"><fieldset class="nx-setting"><legend>화면 테마</legend><p>홈과 프로필, 설정 화면에 적용됩니다.</p><div class="nx-theme-options"><label class="nx-theme-choice"><input type="radio" name="theme" value="light"><span class="nx-theme-preview nx-preview-light"><i></i><b></b><b></b></span><span>라이트 모드 <em>밝고 산뜻하게</em></span></label><label class="nx-theme-choice"><input type="radio" name="theme" value="dark"><span class="nx-theme-preview nx-preview-dark"><i></i><b></b><b></b></span><span>다크 모드 <em>차분하고 편안하게</em></span></label></div></fieldset><div class="nx-setting nx-setting-inline"><div><h3 id="nx-sound-title">UI 효과음</h3><p id="nx-sound-help">선택과 화면 이동에 짧은 효과음을 재생합니다.</p></div><button type="button" class="nx-toggle" role="switch" aria-checked="true" aria-labelledby="nx-sound-title" aria-describedby="nx-sound-help"><span></span></button></div><fieldset class="nx-setting"><legend>애니메이션</legend><p>선택 효과와 화면 전환의 움직임을 조절합니다.</p><div class="nx-segment"><label><input type="radio" name="motion" value="full"><span>기본</span></label><label><input type="radio" name="motion" value="reduced"><span>간소화</span></label></div><p class="nx-reduced-note" ${reduceQuery.matches ? "" : "hidden"}>기기의 ‘동작 줄이기’ 설정이 우선 적용됩니다.</p></fieldset><p class="nx-settings-message" role="status">변경 사항은 이 브라우저에 자동 저장됩니다.</p></div></div><footer class="nx-settings-footer"><span>ZAPLY</span><span><kbd>Esc</kbd> 홈으로</span></footer></section>`;
  const page = root.querySelector(".nx-settings-page");
  function refresh() {
    root.querySelector(`[name="theme"][value="${preferences.theme}"]`).checked = true;
    root.querySelector(`[name="motion"][value="${preferences.motion}"]`).checked = true;
    root.querySelector('[role="switch"]').setAttribute("aria-checked", String(preferences.sound));
  }
  function update(value) {
    const next = { ...preferences, ...value };
    const message = root.querySelector(".nx-settings-message");
    if (!saveValue(storage(), PREFERENCES_KEY, next)) { message.textContent = "설정을 저장할 수 없습니다. 브라우저의 사이트 저장 권한을 확인하세요."; refresh(); return; }
    applyPreferences(next); refresh(); tone(); message.textContent = "설정이 저장되었습니다.";
  }
  root.querySelectorAll('[name="theme"], [name="motion"]').forEach(input => input.addEventListener("change", () => update({ [input.name]: input.value }), { signal }));
  root.querySelector('[role="switch"]').addEventListener("click", () => update({ sound: !preferences.sound }), { signal });
  const back = () => { tone("back"); navigate("/"); };
  root.querySelector(".nx-back").addEventListener("click", back, { signal });
  document.addEventListener("keydown", event => { if (event.key === "Escape" || event.key.toLowerCase() === "b") { event.preventDefault(); back(); } }, { signal });
  window.addEventListener("storage", event => { if (event.key === PREFERENCES_KEY) { applyPreferences(readPreferences(storage())); refresh(); } }, { signal });
  refresh(); enter(page); root.querySelector(".nx-back").focus({ preventScroll: true });
  return () => abort.abort();
}
