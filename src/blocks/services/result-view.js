import { formatDuration } from "../modes/timing.js";

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

export function canSubmitSoloResult(result) {
  return result?.mode === "marathon" || (result?.mode === "sprint40" && result.reason === "victory" && result.lines >= 40);
}

export function resultRowsMarkup(mode, rows = [], submittedRecordId = null) {
  return rows.map((row) => {
    const metric = mode === "sprint40" ? formatDuration(row.timeMs) : Number(row.score).toLocaleString();
    const isYours = submittedRecordId && row.recordId === submittedRecordId;
    return `<li${isYours ? ' class="your-run"' : ""}><b>#${row.rank}</b><span>${escapeHtml(row.displayName)}</span><strong>${metric}${isYours ? " · YOUR RUN" : ""}</strong></li>`;
  }).join("") || "<li class=empty>No records yet.</li>";
}
