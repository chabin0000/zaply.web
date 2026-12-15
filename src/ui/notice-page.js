import { SUGGESTIONS_TITLE } from "../domain/suggestions.js";
import { escapeMarkup, PROFILE_KEY, PROFILE_UPDATED, readGuestName } from "./console-state.js";

const API = "https://zaply-access.suhang-moa-2026.workers.dev/v1/notices/game-requests/comments";
const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});

// Keep the board styles with the bundle used by the published Apps Script shell.
const styles = `
.suggestions { --mint: #a7e8d2; --ink: #1c2924; --rule: #d6e0dc;
  width: min(100%, 760px); margin: 24px auto 48px; color: var(--ink);
  background: #fff; border: 1px solid var(--rule); }
.suggestions :focus-visible { outline: 2px solid #1e765b; outline-offset: 2px; }
.suggestions-bar { display: flex; align-items: center; justify-content: space-between;
  gap: 16px; padding: 8px 18px; border-bottom: 2px solid #26765e; background: var(--mint); }
.suggestions-bar strong { font-size: 18px; }
.suggestions button { color: #14382c; background: var(--mint); border: 1px solid #629d89;
  border-radius: 0; padding: 7px 12px; min-height: 36px; font-weight: 700; cursor: pointer; }
.suggestions-bar button, .suggestions button[data-more] { background: #fff; }
.suggestions button:disabled { opacity: .6; cursor: wait; }
.suggestions-title { margin: 0; padding: 16px 18px 12px; border-bottom: 1px solid var(--rule);
  font-size: 21px; line-height: 1.4; }
.suggestions-body { margin: 0; padding: 17px 18px 30px; font-size: 16px; line-height: 1.65; }
.suggestions-comments h2 { margin: 0; padding: 10px 18px; border-block: 1px solid var(--rule);
  background: #eefaf5; font-size: 16px; }
.suggestions-count { color: #20674f; font-weight: 600; }
.suggestions-list { list-style: none; margin: 0; padding: 0; }
.suggestions-list li { padding: 11px 18px; border-bottom: 1px solid var(--rule); }
.suggestions-list div { display: flex; align-items: baseline; flex-wrap: wrap; gap: 5px 12px; }
.suggestions-list strong { overflow-wrap: anywhere; font-size: 14px; }
.suggestions-list time { color: #54645d; font-size: 12px; }
.suggestions-list p { margin: 5px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; }
.suggestions-load { padding: 8px 18px; color: #54645d; font-size: 14px; }
.suggestions-load p { margin: 4px 0; }
.suggestions-form { margin: 14px 18px 18px; border: 1px solid #a5b5ae; }
.suggestions-form input, .suggestions-form textarea {
  display: block; width: 100%; border: 0; border-radius: 0; padding: 11px 12px;
  color: inherit; background: #fff; font: inherit; }
.suggestions-form input { border-bottom: 1px solid var(--rule); }
.suggestions-form textarea { min-height: 100px; resize: vertical; }
.suggestions-form :is(input, textarea):focus-visible { outline-offset: -2px; }
.suggestions-actions { display: flex; align-items: center; justify-content: flex-end;
  gap: 12px; padding: 7px 9px; border-top: 1px solid var(--rule); background: #f6faf8; }
.suggestions-status { color: #205c48; font-size: 13px; }
@media (max-width: 600px) {
  .suggestions { margin: 0 auto 24px; border-inline: 0; }
  .suggestions-bar, .suggestions-title, .suggestions-body, .suggestions-comments h2,
  .suggestions-list li, .suggestions-load { padding-inline: 12px; }
  .suggestions-form { margin-inline: 12px; }
}
`;

function commentMarkup({ nickname, body, created_at }) {
  const date = new Date(created_at);
  return `<li><div><strong>${escapeMarkup(nickname)}</strong><time datetime="${date.toISOString()}">${dateFormat.format(date)}</time></div>
    <p>${escapeMarkup(body)}</p></li>`;
}

export function mountNoticePage(root, { navigate, getToken }) {
  root.innerHTML = `<style>${styles}</style>
    <section class="suggestions" aria-labelledby="suggestions-title">
      <header class="suggestions-bar"><strong>공지</strong><button type="button" data-back>← 홈</button></header>
      <article>
        <h1 class="suggestions-title" id="suggestions-title">${SUGGESTIONS_TITLE}</h1>
        <p class="suggestions-body">추가하고 싶은 게임, 불편한 점, 편의성 문제를 알려주세요.</p>
      </article>
      <section class="suggestions-comments" aria-labelledby="comments-title">
        <h2 id="comments-title">댓글 <span class="suggestions-count"></span></h2>
        <ul class="suggestions-list"></ul>
        <div class="suggestions-load">
          <p role="status"></p>
          <button type="button" data-more hidden>이전 댓글 더 보기</button>
        </div>
        <form class="suggestions-form">
          <p class="suggestions-author">자플 프로필 <strong data-comment-name></strong></p>
          <label><span class="sr-only">댓글</span><textarea name="body" maxlength="1000" required rows="4" placeholder="댓글을 입력해주세요."></textarea></label>
          <div class="suggestions-actions"><span class="suggestions-status" role="status"></span><button type="submit">등록</button></div>
        </form>
      </section>
    </section>`;

  const controller = new AbortController();
  const form = root.querySelector("form");
  const submit = form.querySelector("button");
  const { body } = form.elements;
  const guestName = () => readGuestName(localStorage);
  const refreshName = () => { form.querySelector("[data-comment-name]").textContent = guestName() || "—"; };
  refreshName();
  window.addEventListener(PROFILE_UPDATED, refreshName, { signal: controller.signal });
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === PROFILE_KEY) refreshName();
  }, { signal: controller.signal });
  const formStatus = root.querySelector(".suggestions-status");
  const list = root.querySelector(".suggestions-list");
  const count = root.querySelector(".suggestions-count");
  const loadArea = root.querySelector(".suggestions-load");
  const loadStatus = loadArea.querySelector("p");
  const more = loadArea.querySelector("[data-more]");
  let nextCursor = null;
  let loadVersion = 0;

  async function load(cursor = null) {
    const version = ++loadVersion;
    const url = new URL(API);
    url.searchParams.set("flat", "1");
    if (cursor) {
      url.searchParams.set("before", cursor.created_at);
      url.searchParams.set("beforeId", cursor.id);
    }

    more.disabled = true;
    loadArea.hidden = false;
    loadStatus.hidden = false;
    loadStatus.textContent = "댓글을 불러오는 중…";
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error("load_failed");
      const { comments, hasMore, total } = await response.json();
      if (version !== loadVersion) return;
      const markup = comments.map(commentMarkup).join("");
      if (cursor) list.insertAdjacentHTML("beforeend", markup);
      else list.innerHTML = markup;
      if (Number.isInteger(total)) count.textContent = `[${total}]`;
      nextCursor = hasMore ? comments.at(-1) : null;
      more.textContent = "이전 댓글 더 보기";
      more.hidden = !nextCursor;
      loadStatus.hidden = list.childElementCount > 0;
      loadStatus.textContent = "아직 댓글이 없습니다.";
      loadArea.hidden = loadStatus.hidden && more.hidden;
    } catch (error) {
      if (error.name === "AbortError" || version !== loadVersion) return;
      nextCursor = cursor;
      loadStatus.textContent = "댓글을 불러오지 못했습니다.";
      more.textContent = "다시 시도";
      more.hidden = false;
    } finally {
      if (version === loadVersion) more.disabled = false;
    }
  }

  root.querySelector("[data-back]").onclick = () => navigate("/");
  more.onclick = () => load(nextCursor);
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const draft = { nickname: guestName(), body: body.value.trim() };
    if (!draft.nickname || !draft.body) {
      formStatus.textContent = draft.nickname ? "댓글을 입력해 주세요." : "홈의 자플 프로필에서 이름을 설정해 주세요.";
      if (draft.nickname) body.focus();
      return;
    }

    submit.disabled = true;
    formStatus.textContent = "등록 중…";
    try {
      const token = await getToken();
      const response = await fetch(API, {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(draft),
      });
      if (response.status === 429) {
        formStatus.textContent = "잠시 기다린 후 다시 등록해주세요.";
        return;
      }
      if (!response.ok) throw new Error("post_failed");
      if (body.value.trim() === draft.body) body.value = "";
      formStatus.textContent = "댓글이 등록되었습니다.";
      await load();
    } catch (error) {
      if (error.name !== "AbortError") formStatus.textContent = "댓글을 등록하지 못했습니다. 다시 시도해주세요.";
    } finally {
      submit.disabled = false;
    }
  };

  void load();
  return () => controller.abort();
}
