CREATE TABLE IF NOT EXISTS profiles (
  uid TEXT PRIMARY KEY NOT NULL,
  nickname TEXT NOT NULL,
  nickname_normalized TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
