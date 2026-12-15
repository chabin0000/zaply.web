async function listFlatComments(db, params) {
  const beforeId = params.get("beforeId");
  const noticeId = "game-requests";
  if (!beforeId) {
    const { results } = await db.prepare(
      "SELECT id, nickname, body, created_at, COUNT(*) OVER () AS total FROM notice_comments WHERE notice_id = ? ORDER BY created_at DESC, id DESC LIMIT 51"
    ).bind(noticeId).all();
    return {
      comments: results.slice(0, 50).map(({ id, nickname, body, created_at }) => ({ id, nickname, body, created_at })),
      hasMore: results.length > 50,
      total: results[0]?.total ?? 0,
    };
  }

  const before = Number(params.get("before"));
  if (!Number.isSafeInteger(before) || before <= 0 || beforeId.length > 100) return null;
  const { results } = await db.prepare(
    "SELECT id, nickname, body, created_at FROM notice_comments WHERE notice_id = ? AND (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT 51"
  ).bind(noticeId, before, beforeId).all();
  return { comments: results.slice(0, 50), hasMore: results.length > 50 };
}

export async function handleNoticeRoute(request, env, verifyAccess) {
  const reply = (status, body) => new Response(JSON.stringify(body), { status });
  const url = new URL(request.url);
  if (url.pathname !== '/v1/notices/game-requests/comments') return reply(404, { error: 'not_found' });
  if (request.method === 'GET') {
    if (url.searchParams.get("flat") === "1") {
      const result = await listFlatComments(env.DB, url.searchParams);
      return result ? reply(200, result) : reply(400, { error: "invalid_cursor" });
    }
    const before = Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER;
    const parent = url.searchParams.get('parent') || null;
    const { results } = await env.DB.prepare('SELECT id, nickname, body, created_at, parent_id, (SELECT COUNT(*) FROM notice_comments r WHERE r.parent_id = notice_comments.id) AS reply_count FROM notice_comments WHERE notice_id = ? AND created_at < ? AND parent_id IS ? ORDER BY created_at DESC LIMIT 51').bind('game-requests', before, parent).all();
    return reply(200, { comments: results.slice(0, 50), hasMore: results.length > 50 });
  }
  if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!await verifyAccess(token)) return reply(401, { error: 'unauthorized' });
  if (Number(request.headers.get('Content-Length')) > 10000) return reply(413, { error: 'too_large' });
  let data; try { const raw = await request.text(); if (raw.length > 4000) return reply(413, { error: 'too_large' }); data = JSON.parse(raw); } catch { return reply(400, { error: 'invalid_input' }); }
  const nickname = typeof data?.nickname === 'string' ? data.nickname.trim() : '';
  const body = typeof data?.body === 'string' ? data.body.trim() : '';
  if (!nickname || nickname.length > 20 || !body || body.length > 1000) return reply(400, { error: 'invalid_input' });
  const parent = data?.parent_id ?? null;
  if (parent !== null) {
    if (typeof parent !== 'string' || parent.length > 100) return reply(400, { error: 'invalid_parent' });
    const original = await env.DB.prepare('SELECT id FROM notice_comments WHERE id = ? AND notice_id = ? AND parent_id IS NULL').bind(parent, 'game-requests').first();
    if (!original) return reply(400, { error: 'invalid_parent' });
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  const session = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  const now = Date.now();
  const comment = { id: crypto.randomUUID(), nickname, body, created_at: now, parent_id: parent };
  const result = await env.DB.prepare('INSERT INTO notice_comments (id, notice_id, nickname, body, created_at, session_hash, parent_id) SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM notice_comments WHERE session_hash = ? AND created_at > ?)').bind(comment.id, 'game-requests', nickname, body, now, session, parent, session, now - 15000).run();
  if (!result.meta.changes) return reply(429, { error: 'too_fast' });
  return reply(201, { comment });
}
