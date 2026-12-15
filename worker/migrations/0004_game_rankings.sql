CREATE TABLE IF NOT EXISTS game_run_tickets (
  run_id TEXT PRIMARY KEY NOT NULL,
  game_id TEXT NOT NULL,
  mode_id TEXT NOT NULL,
  seed TEXT NOT NULL,
  game_version TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  submitted_at INTEGER
);

CREATE TABLE IF NOT EXISTS leaderboard_records (
  record_id TEXT PRIMARY KEY NOT NULL,
  run_id TEXT NOT NULL UNIQUE,
  game_id TEXT NOT NULL,
  mode_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  primary_value INTEGER NOT NULL,
  secondary_value INTEGER NOT NULL DEFAULT 0,
  tertiary_value INTEGER NOT NULL DEFAULT 0,
  result_json TEXT NOT NULL,
  game_version TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (run_id) REFERENCES game_run_tickets(run_id)
);

CREATE INDEX IF NOT EXISTS leaderboard_score_idx ON leaderboard_records(game_id, mode_id, primary_value DESC, secondary_value DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS leaderboard_time_idx ON leaderboard_records(game_id, mode_id, primary_value ASC, secondary_value ASC, created_at ASC);
