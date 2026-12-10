-- Funnel step 8: the plan an unfinished checkout was for, kept only for a
-- visitor who consented (?consent=1) and offered back once when they return.
CREATE TABLE IF NOT EXISTS abandoned_checkouts (
  subject TEXT PRIMARY KEY,
  plan TEXT NOT NULL,
  offer_id TEXT,
  created_at TEXT NOT NULL,
  consumed_at TEXT
);
