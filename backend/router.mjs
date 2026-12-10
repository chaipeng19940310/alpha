// The Worker's /api dispatch. Pages call: quote, upload, jobs, file,
// auth/config, auth/me, pay/plan, pay/checkout, pay/portal, _site/contact,
// _site/events. Every route answers JSON for scripts and a human redirect or
// page for a browser hit on a visitor-facing entry point (checkout, portal).

import { errJson } from "./util.mjs";
import { handleQuote, handleCreateJob, handleJobStatus } from "./jobs.mjs";
import { handleUpload, handleUploadPut, handleFile } from "./storage.mjs";
import { handleConfig, handleMe, handleGoogleStart, handleGoogleCallback, handleLogout } from "./auth.mjs";
import {
  handlePlan,
  handleStatus,
  handleCheckout,
  handlePayReturn,
  handleWebhook,
  handlePortal,
  handleRecovery,
  handleRecoveryConsume,
} from "./pay.mjs";
import { handleContact, handleEvents } from "./contact_events.mjs";
import { ensureSchema } from "./schema.mjs";

export async function handleApiRequest(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const db = env.DB;
  const method = request.method.toUpperCase();
  try {
    if (!db || typeof db.prepare !== "function") {
      return errJson("db_missing", "The site database is not bound to this Worker.", 503);
    }
    // Any fresh database (new environment, local dev) gets its schema on the
    // first API request; on the migrated databases this is a no-op.
    await ensureSchema(db);
    // ---- tools (upload is anonymous; jobs meter and charge) ----
    if (path === "/api/quote" && method === "POST") return handleQuote(request, env, db);
    if (path === "/api/upload" && method === "POST") return handleUpload(request, env, db);
    if (path === "/api/upload/put" && (method === "PUT" || method === "POST")) return handleUploadPut(request, env, db);
    if (path === "/api/jobs" && method === "POST") return handleCreateJob(request, env, db, ctx);
    if (path.startsWith("/api/jobs/") && method === "GET") {
      return handleJobStatus(request, env, db, decodeURIComponent(path.slice("/api/jobs/".length)));
    }
    if (path.startsWith("/api/file/") && method === "GET") {
      return handleFile(request, env, db, decodeURIComponent(path.slice("/api/file/".length)));
    }
    // ---- sign-in ----
    if (path === "/api/auth/config" && method === "GET") return handleConfig(request, env);
    if (path === "/api/auth/me" && method === "GET") return handleMe(request, env, db);
    if (path === "/api/auth/google/start" && method === "GET") return handleGoogleStart(request, env);
    if (path === "/api/auth/google/callback" && method === "GET") return handleGoogleCallback(request, env, db);
    if (path === "/api/auth/logout" && (method === "POST" || method === "GET")) return handleLogout(request, env, db);
    // ---- plans, checkout, portal, webhook ----
    if (path === "/api/pay/plan" && method === "GET") return handlePlan(request, env, db);
    if (path === "/api/pay/status" && method === "GET") return handleStatus(request, env);
    if (path === "/api/pay/checkout" && method === "GET") return handleCheckout(request, env, db);
    if (path === "/api/pay/return" && method === "GET") return handlePayReturn(request, env, db);
    if (path === "/api/pay/webhook" && method === "POST") return handleWebhook(request, env, db);
    if (path === "/api/pay/portal" && method === "GET") return handlePortal(request, env, db);
    if (path === "/api/pay/recovery" && method === "GET") return handleRecovery(request, env, db);
    if (path === "/api/pay/recovery" && method === "POST") return handleRecoveryConsume(request, env, db);
    // ---- platform: contact + aggregate events ----
    if (path === "/api/_site/contact" && method === "POST") return handleContact(request, env, db);
    if (path === "/api/_site/events" && method === "POST") return handleEvents(request, env, db);
    return errJson("not_found", `No API route at ${path}.`, 404);
  } catch (error) {
    console.error("api_error", path, String(error?.stack ?? error));
    return errJson("internal_error", "Something went wrong on our side — try again.", 500);
  }
}
