CREATE TABLE pub_scores (
  date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  takings_pence INTEGER NOT NULL,
  orders_served INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (date, player_id)
);

CREATE INDEX pub_scores_by_rank ON pub_scores (date, takings_pence DESC, orders_served DESC, created_at ASC);
