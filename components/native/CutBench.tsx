"use client";

// The bench hosts the four declared job lanes. Every lane is a complete,
// self-contained tool surface (see JobLane.tsx): its own file control, its
// own quote, its own run, its own result. This component holds what is
// genuinely shared across lanes — the sign-in state, the credit balance and,
// on the home, the approved comp's task tab strip. A pinned page (each tool
// page hosts its own variant) draws no tab strip and never hides its lane.

import { useEffect, useMemo, useState } from "react";
import { uiStringsFor } from "../../lib/ui-strings";
import { track } from "../site/telemetry";
import JobLane from "./JobLane";
import { ANON_JOB, JOB_TYPES, type Sample } from "./bench-shared";

export type { Sample } from "./bench-shared";

export default function CutBench({
  language = "en",
  samples = [],
  pin,
}: {
  language?: string;
  samples?: Sample[];
  pin?: (typeof JOB_TYPES)[number];
}) {
  const t = useMemo(() => uiStringsFor(language), [language]);
  const [jobType, setJobType] = useState<(typeof JOB_TYPES)[number]>(pin ?? ANON_JOB);
  // A page can pin one lane (each tool page hosts its own variant); the home
  // hosts all four behind the comp's task tabs, and a file dropped onto a
  // hidden lane's control brings that lane forward (JobLane calls onActivate).
  const lanes = pin ? [pin] : JOB_TYPES;
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [signInReady, setSignInReady] = useState<boolean | null>(null);
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    // Whether Google sign-in is connected at all (GET /api/auth/config, the
    // contract's one flag): the per-job sign-in wall in the lanes only
    // exists when it answers ready. While the launch is free-first it
    // answers false and every declared job runs signed-out, bounded by the
    // Worker's daily visitor lane.
    fetch("/api/auth/config", { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { sign_in_ready?: boolean } | null) => {
        if (live) setSignInReady(Boolean(d?.sign_in_ready));
      })
      .catch(() => {});
    fetch("/api/auth/me", { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { signed_in?: boolean; credits?: number } | null) => {
        if (!live || !d) return;
        setSignedIn(Boolean(d.signed_in));
        if (typeof d.credits === "number") setBalance(d.credits);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="bench tool-card" role="group" aria-label={t.benchLabel}>
      {!pin ? (
        <div className="task-tabs" role="tablist" aria-label={t.jobsLegend}>
          {JOB_TYPES.map((jt) => (
            <button
              key={jt}
              type="button"
              role="tab"
              id={`tab-${jt}`}
              aria-selected={jobType === jt}
              aria-controls={`panel-${jt}`}
              className={jobType === jt ? "task-tab is-active" : "task-tab"}
              onClick={() => {
                setJobType(jt);
                track("job_select", { job_type: jt });
              }}
            >
              {t.jobLabels[jt]}
            </button>
          ))}
        </div>
      ) : null}
      <div className="lanes">
        {lanes.map((jt) => (
          <div
            key={jt}
            role="tabpanel"
            id={`panel-${jt}`}
            aria-labelledby={`tab-${jt}`}
            hidden={pin ? undefined : jobType !== jt}
            className="lane-wrap"
          >
            <JobLane
              key={jt}
              jobType={jt}
              active={pin ? true : jobType === jt}
              onActivate={() => {
                setJobType(jt);
                track("job_select", { job_type: jt });
              }}
              signedIn={signedIn}
              signInReady={signInReady}
              onBalance={setBalance}
              samples={samples.filter((s) => s.jobType === jt)}
              t={t}
            />
          </div>
        ))}
      </div>
      {samples.length > 0 ? (
        <small className="samplescredit" data-shipsite-example-credit>
          {t.samplesCredit}{" "}
          <a href="https://images.nasa.gov" target="_blank" rel="noreferrer noopener">
            {t.samplesSource}
          </a>
        </small>
      ) : null}
    </div>
  );
}
