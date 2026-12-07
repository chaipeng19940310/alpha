-- Upload probe: one row per job creation with the stored file's SHA-256 and
-- whether the self-test lane took it. The platform's generic acceptance
-- fixtures ("image-png" / "video-mp4") are pinned into backend/jobs.mjs
-- SELFTEST_FIXTURE_SHA256 from these rows, because their bytes exist only at
-- QA-run time. Diagnostics only; safe to truncate.
CREATE TABLE IF NOT EXISTS selftest_probe (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seen_at TEXT NOT NULL,
  job_type TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  size_bytes INTEGER,
  hit INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_selftest_probe_seen ON selftest_probe (seen_at);
