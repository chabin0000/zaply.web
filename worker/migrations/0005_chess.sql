CREATE TABLE IF NOT EXISTS chess_players (
  guest_id TEXT PRIMARY KEY NOT NULL,
  display_name TEXT,
  display_name_normalized TEXT UNIQUE,
  rating INTEGER NOT NULL DEFAULT 1000 CHECK (rating >= 100),
  games_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_played_at INTEGER
);

CREATE TABLE IF NOT EXISTS chess_matches (
  match_id TEXT PRIMARY KEY NOT NULL,
  white_guest_id TEXT NOT NULL,
  black_guest_id TEXT NOT NULL,
  white_rating_before INTEGER NOT NULL,
  black_rating_before INTEGER NOT NULL,
  white_rating_after INTEGER NOT NULL,
  black_rating_after INTEGER NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('white', 'black', 'draw')),
  termination TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  rated_applied INTEGER NOT NULL DEFAULT 0 CHECK (rated_applied IN (0, 1)),
  FOREIGN KEY (white_guest_id) REFERENCES chess_players(guest_id),
  FOREIGN KEY (black_guest_id) REFERENCES chess_players(guest_id)
);

CREATE INDEX IF NOT EXISTS chess_leaderboard_idx ON chess_players(rating DESC, games_played DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS chess_matches_white_idx ON chess_matches(white_guest_id, ended_at DESC);
CREATE INDEX IF NOT EXISTS chess_matches_black_idx ON chess_matches(black_guest_id, ended_at DESC);
