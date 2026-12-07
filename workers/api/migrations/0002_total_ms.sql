-- The score is now the whole round time (held plus answering), not just the time held.
ALTER TABLE scores RENAME COLUMN hold_ms TO total_ms;
