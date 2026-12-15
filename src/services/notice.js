export const NOTICE_ID = "account-launch-2026-08";
const RETIRED_NOTICE_IDS = new Set([NOTICE_ID]);
const storageKey = (id) => `zaply.notice.${id}`;
export const noticeIsActive = (id = NOTICE_ID) => !RETIRED_NOTICE_IDS.has(id);
export const shouldShowNotice = (storage, id = NOTICE_ID) => noticeIsActive(id) && storage.getItem(storageKey(id)) !== "acknowledged";
export const acknowledgeNotice = (storage, id = NOTICE_ID) => storage.setItem(storageKey(id), "acknowledged");

export function noticeMarkup({ eyebrow = "ZAPLY UPDATE", title = "ZAPLY Notice", body = "", note = "" } = {}) {
  return `<div id="site-notice" class="modal-layer" role="dialog" aria-modal="true" aria-labelledby="notice-title"><div class="notice-card"><p class="eyebrow blue">${eyebrow}</p><h2 id="notice-title">${title}</h2><p>${body}</p>${note ? `<p class="notice-note">${note}</p>` : ""}<button id="notice-confirm" class="primary-button" type="button">확인</button></div></div>`;
}
