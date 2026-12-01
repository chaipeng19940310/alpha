-- Daily/hourly usage buckets: the anonymous daily allowance, the per-IP quote
-- and upload rate limits, and job concurrency all read these counters.
-- On previews the subject is the x-shipsite-qa-visit header (never a raw IP),
-- matching the owner-accounts contract.
CREATE TABLE IF NOT EXISTS usage_counters (
  subject TEXT NOT NULL,
  period TEXT NOT NULL,
  credits_used INTEGER NOT NULL DEFAULT 0,
  jobs_started INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (subject, period)
);
