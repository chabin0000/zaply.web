ALTER TABLE notice_comments ADD COLUMN parent_id TEXT REFERENCES notice_comments(id);
CREATE INDEX notice_comments_parent ON notice_comments(parent_id, created_at);
