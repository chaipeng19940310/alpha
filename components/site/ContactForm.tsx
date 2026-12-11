"use client";

import { useState } from "react";
import { uiStringsFor } from "@/lib/ui-strings";

// The site's one contact form: name, the address we reply to, the message. It
// posts to the site's own Worker, and the status line under the button says
// what happened — stored, or why not.

export function ContactForm({ language }: { language?: string }) {
  const t = uiStringsFor(language || "en");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [status, setStatus] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setState("sending");
    setStatus(t.contactSending);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: data.get("email"),
          message: data.get("message"),
          name: data.get("name") || undefined,
          page: typeof window === "undefined" ? undefined : window.location.pathname,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!response.ok || !body.ok) {
        setState("error");
        setStatus(body.error === "invalid_email" ? t.contactErrorEmail : body.error === "rate_limited" ? t.contactErrorRate : t.contactErrorGeneric);
        return;
      }
      setState("sent");
      setStatus(t.contactSent);
      form.reset();
    } catch {
      setState("error");
      setStatus(t.contactErrorGeneric);
    }
  }

  return (
    <form className="ac-contact" data-shipsite-contact onSubmit={onSubmit}>
      <div className="ac-field">
        <label className="ac-label" htmlFor="contact-email">
          {t.contactEmailLabel}
        </label>
        <input
          className="ac-input"
          id="contact-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={t.contactEmailHint}
        />
      </div>
      <div className="ac-field">
        <label className="ac-label" htmlFor="contact-name">
          {t.contactNameLabel}
        </label>
        <input className="ac-input" id="contact-name" name="name" type="text" autoComplete="name" />
      </div>
      <div className="ac-field">
        <label className="ac-label" htmlFor="contact-message">
          {t.contactMessageLabel}
        </label>
        <textarea className="ac-input ac-textarea" id="contact-message" name="message" rows={6} required />
      </div>
      <button className="ss-primary ac-contact-send" type="submit" aria-busy={state === "sending"} aria-disabled={state === "sending"}>
        {state === "sending" ? t.contactSending : t.contactSend}
      </button>
      <p className="ac-contact-status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
