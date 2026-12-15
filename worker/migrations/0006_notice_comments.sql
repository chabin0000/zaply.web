CREATE TABLE IF NOT EXISTS notice_comments (id TEXT PRIMARY KEY, notice_id TEXT NOT NULL, nickname TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, session_hash TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS notice_comments_order ON notice_comments(notice_id, created_at);
