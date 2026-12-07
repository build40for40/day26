-- Anal Friends archive: one row per archive game a player has paid £1 for.
-- Saved only after the Worker has read the paid Checkout Session back from Stripe.
CREATE TABLE anal_friends_unlocks (
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  session_id TEXT NOT NULL UNIQUE,
  amount_pence INTEGER NOT NULL,
  livemode INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (player_id, date)
);
