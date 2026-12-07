-- Anal Friends: one row per player per day, and the first game of the day counts.
-- The Worker scores the game itself from the answers, so these are never what the page claimed.
CREATE TABLE anal_friends_scores (
  date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  bills_right INTEGER NOT NULL,
  points INTEGER NOT NULL,
  timer_seconds INTEGER NOT NULL,
  total_ms INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (date, player_id)
);

-- Most points first, then the quickest.
CREATE INDEX anal_friends_scores_by_rank ON anal_friends_scores (date, points DESC, total_ms ASC, created_at ASC);
