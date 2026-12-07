-- One row per player per day: the first game of the day counts.
CREATE TABLE scores (
  date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  hold_ms INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (date, player_id)
);

CREATE INDEX scores_by_time ON scores (date, hold_ms);
