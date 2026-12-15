CREATE TABLE IF NOT EXISTS blocks_run_tickets (
  run_id TEXT PRIMARY KEY NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('sprint40', 'marathon')),
  seed TEXT NOT NULL,
  game_version TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  submitted_at INTEGER
);

CREATE TABLE IF NOT EXISTS blocks_records (
  id TEXT PRIMARY KEY NOT NULL,
  run_id TEXT NOT NULL UNIQUE,
  uid TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('sprint40', 'marathon')),
  time_ms INTEGER,
  score INTEGER NOT NULL,
  lines INTEGER NOT NULL,
  placed_pieces INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  pps_x100 INTEGER NOT NULL,
  seed TEXT NOT NULL,
  game_version TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (run_id) REFERENCES blocks_run_tickets(run_id),
  FOREIGN KEY (uid) REFERENCES profiles(uid)
);

CREATE INDEX IF NOT EXISTS blocks_records_sprint_idx ON blocks_records(mode, time_ms, created_at);
CREATE INDEX IF NOT EXISTS blocks_records_marathon_idx ON blocks_records(mode, score DESC, lines DESC, duration_ms, created_at);
CREATE INDEX IF NOT EXISTS blocks_records_uid_mode_idx ON blocks_records(uid, mode);

