"use client";

import { useEffect, useState } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

type Me = {
  signed_in: boolean;
  user?: { sub?: string; email?: string };
  balance?: number;
  recent_jobs?: Array<{
    id: string;
    job_type: string;
    status: string;
    credits: number;
    created_at: string;
  }>;
};

export function AccountPanel() {
  const t = uiStringsFor("en");
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : { signed_in: false }))
      .then((m: Me) => {
        if (alive) setMe(m);
      })
      .catch(() => {
        if (alive) setMe({ signed_in: false });
      });
    fetch("/api/auth/config", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { sign_in_ready?: boolean } | null) => {
        if (alive) setReady(Boolean(c?.sign_in_ready));
      })
      .catch(() => {
        if (alive) setReady(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!me) return null;

  if (!me.signed_in) {
    return (
      <div className="panel">
        <h2>{t.acctSignInTitle}</h2>
        <p>{t.acctSignInBody}</p>
        {ready ? (
          <a className="btn" href="/api/auth/google/start">
            Sign in with Google
          </a>
        ) : (
          <p className="fnote">{t.signInComingSoon}</p>
        )}
        <p className="fnote">{t.acctWelcome}</p>
      </div>
    );
  }

  const jobs = me.recent_jobs ?? [];
  const jobName = (jt: string) =>
    jt === "image_background_removal"
      ? t.jobNameImageBg
      : jt === "image_object_removal"
        ? t.jobNameImageObj
        : jt === "video_background_removal"
          ? t.jobNameVideoBg
          : jt === "video_object_removal"
            ? t.jobNameVideoObj
            : jt;

  return (
    <>
      <div className="balance-grid">
        <div className="panel">
          <p className="ballabel">{t.acctBalance}</p>
          <p className="balnum">{me.balance ?? 0}</p>
          <p className="fnote">{t.acctBalanceNote}</p>
        </div>
        <div className="panel">
          <p className="ballabel">{me.user?.email}</p>
          <div className="accountlink">
            <a href="/api/pay/portal">{t.acctManage}</a>
            <a href="/pricing/">{t.acctBuy}</a>
          </div>
          <p className="fnote">{t.acctPortalNote}</p>
        </div>
      </div>
      <div className="panel jobslist">
        <p className="ballabel">{t.acctJobs}</p>
        {jobs.length === 0 ? (
          <p>{t.acctNoJobs}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">{t.thWhen}</th>
                <th scope="col">{t.thJob}</th>
                <th scope="col">{t.thStatus}</th>
                <th scope="col">{t.thCredits}</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td>{j.created_at.slice(0, 10)}</td>
                  <td>{jobName(j.job_type)}</td>
                  <td>{j.status}</td>
                  <td>{j.credits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
