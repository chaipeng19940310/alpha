-- One row per processing job. status: queued -> processing -> saving ->
-- success | failed | deleted. The fal_* columns carry the queue.fal.run
-- request handles this Worker's lazy poll advances.
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  visitor_hash TEXT,
  job_type TEXT NOT NULL,
  units INTEGER NOT NULL,
  credits INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  file_key TEXT,
  mask_key TEXT,
  result_key TEXT,
  fal_request_id TEXT,
  fal_status_url TEXT,
  fal_response_url TEXT,
  failure_reason TEXT,
  mask_points TEXT,
  mask_brush_px INTEGER,
  watermark INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_jobs_user ON jobs(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_jobs_visitor ON jobs(visitor_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, updated_at);
