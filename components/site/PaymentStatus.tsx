"use client";

// Banner for the /api/pay/return hop. After a checkout the Worker redirects to
// /account/?payment=success|pending|error; the account page must say plainly
// what happened, not silently drop the visitor back on a static page.
import { useEffect, useState } from "react";

const COPY: Record<string, { kind: string; text: string }> = {
  success: {
    kind: "ok",
    text: "Payment complete — your plan and credits are on your account below.",
  },
  pending: {
    kind: "warn",
    text: "Payment is still processing. Your balance updates as soon as the payment clears; refresh in a minute.",
  },
  error: {
    kind: "bad",
    text: "We could not confirm that payment. You have not been charged for a plan that did not activate — try checkout again on the pricing page, or contact support.",
  },
};

export default function PaymentStatus() {
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const p = params.get("payment");
    if (p && COPY[p]) {
      setStatus(p);
      // Clear the query so a reload or share of this URL does not replay the banner.
      params.delete("payment");
      const rest = params.toString();
      window.history.replaceState(null, "", "/account/" + (rest ? "?" + rest : ""));
    }
  }, []);

  if (!status) return null;
  const copy = COPY[status];
  return (
    <div className={`payment-status payment-status-${copy.kind}`} role="status">
      <p>{copy.text}</p>
    </div>
  );
}
