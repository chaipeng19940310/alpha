-- 0005: the processing lane a job runs in. Pro and Pro Annual take the
-- priority lane (sold on the pricing page): those jobs are submitted to the
-- model API the moment they are created and polled first. See laneFor() in
-- backend/tiers.mjs and backend/jobs.mjs.
ALTER TABLE jobs ADD COLUMN lane TEXT NOT NULL DEFAULT 'standard';
