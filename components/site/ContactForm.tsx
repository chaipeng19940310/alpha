"use client";

import { useState } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

// The contact form the Worker stores in D1. The status line is the contract's
// <p data-shipsite-status role="status" aria-live="polite">.
export function ContactForm() {
  const t = uiStringsFor("en");
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setSending(true);
    setStatus(t.cfSending);
    try {
      const r = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      const out = (await r.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (r.ok && out.ok) {
        setStatus(out.message ?? t.cfOk);
        form.reset();
      } else if (out.error === "rate_limited") {
        setStatus(t.cfRate);
      } else {
        setStatus(t.cfError);
      }
    } catch {
      setStatus(t.cfError);
    }
    setSending(false);
  }

  return (
    <form className="contact-card" data-shipsite-contact onSubmit={onSubmit}>
      <label htmlFor="cf-email">{t.cfEmailLabel}</label>
      <input
        id="cf-email"
        name="email"
        type="email"
        required
        autoComplete="email"
        placeholder="you@example.com"
      />
      <label htmlFor="cf-message">{t.cfMessageLabel}</label>
      <textarea id="cf-message" name="message" rows={6} required />
      <button className="btn" type="submit" disabled={sending}>
        {sending ? t.cfSending : t.cfSend}
      </button>
      <p className="status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
