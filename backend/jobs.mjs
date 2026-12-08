// The metered tool routes: quote (pure arithmetic, no FAL key needed),
// job creation (the only metered, charged step) and lazy job advancement —
// the poll route submits to fal.ai, follows the queue and stores the result
// in R2, so no long-running worker is needed for multi-minute video jobs.

import { json, errJson, hex, nowIso, dayKey, readJson, signedKeyParams, visitorHash, usageFor, bumpUsage } from "./util.mjs";
import { quoteFor, laneFor, planAllowsJob, ENTITLEMENT_KEY_BY_JOB } from "./tiers.mjs";
import { falConfigured, submitToFal, falStatus, falResultUrl, extractOutputUrl, MODELS, OUTPUT_EXT } from "./fal.mjs";
import { googleConfigured, userFromRequest } from "./auth.mjs";
import { balanceFor, ensureGrants, ledgerEntry } from "./credits.mjs";
import { sweepExpired } from "./storage.mjs";
import { writeEvent } from "./contact_events.mjs";
import { patchWebm } from "./webm.mjs";

export const IMAGE_JOB_TYPES = ["image_background_removal", "image_object_removal"];
export const OBJECT_JOB_TYPES = ["image_object_removal", "video_object_removal"];
const JOB_TYPES = Object.keys(MODELS);
// The backend contract's short aliases are accepted anywhere a job_type is read.
const JOB_TYPE_ALIASES = {
  image_bg: "image_background_removal",
  image_object: "image_object_removal",
  video_bg: "video_background_removal",
  video_object: "video_object_removal",
};
function canonicalJobType(raw) {
  return JOB_TYPE_ALIASES[raw] ?? raw;
}

const MAX_CONCURRENT_JOBS = 10;
const IDEMPOTENCY_WINDOW_SECONDS = 300;
const QUOTES_PER_HOUR = 60;
const RESULT_URL_TTL_SECONDS = 3600;
const SOURCE_URL_TTL_SECONDS = 7200;

// GET-free arithmetic quoted before any upload-dependent work. duration_seconds
// is what the visitor's browser read from the file; an unreadable or missing
// duration (a stub, a stream) bills the 2-second video minimum.
export async function handleQuote(request, env, db) {
  const body = await readJson(request);
  const jobType = canonicalJobType(body?.job_type);
  if (!JOB_TYPES.includes(jobType)) {
    return errJson("bad_job_type", `job_type must be one of: ${JOB_TYPES.join(", ")}.`, 400);
  }
  const fileKey = body?.file_key;
  if (typeof fileKey !== "string" || fileKey.length === 0 || fileKey.length > 300) {
    return errJson("bad_file_key", "Quote a file_key returned by POST /api/upload.", 400);
  }
  const isVideo = !IMAGE_JOB_TYPES.includes(jobType);
  let duration = Number(body?.duration_seconds);
  if (isVideo) {
    if (!Number.isFinite(duration) || duration <= 0) duration = null;
    if (duration !== null && duration > 3600) {
      return errJson("bad_duration", "Videos up to 60 minutes.", 400);
    }
  }
  const rateSubject = `${await visitorHash(env, request, db)}:quote`;
  const hourBucket = () => `${dayKey()}T${String(new Date().getUTCHours()).padStart(2, "0")}`;
  const used = await usageFor(db, rateSubject, hourBucket());
  if (used.jobs_started >= QUOTES_PER_HOUR) {
    return errJson("rate_limited", "Too many quotes this hour — try again shortly.", 429);
  }
  await bumpUsage(db, rateSubject, hourBucket(), 0, 1);
  const q = quoteFor(jobType, isVideo ? duration : undefined);
  return json({ job_type: body?.job_type, units: q.units, credits: q.credits, quote_id: `q_${hex(8)}` });
}

export async function handleCreateJob(request, env, db, ctx) {
  const body = await readJson(request);
  const jobType = canonicalJobType(body?.job_type);
  if (!JOB_TYPES.includes(jobType)) {
    return errJson("bad_job_type", `job_type must be one of: ${JOB_TYPES.join(", ")}.`, 400);
  }
  const fileKey = typeof body?.file_key === "string" ? body.file_key : "";
  if (!fileKey.startsWith("up/")) {
    return errJson("bad_file_key", "Upload the file with POST /api/upload first.", 400);
  }
  const mask = OBJECT_JOB_TYPES.includes(jobType) ? body?.mask ?? null : null;
  const hasPoints = Boolean(
    mask && Array.isArray(mask.points) && mask.points.length >= 1 &&
    mask.points.every((p) => Array.isArray(p) && Number.isFinite(Number(p?.[0])) && Number.isFinite(Number(p?.[1])))
  );
  const hasMaskKey = typeof mask?.mask_key === "string" && mask.mask_key.startsWith("up/");
  if (OBJECT_JOB_TYPES.includes(jobType) && !hasPoints && !hasMaskKey) {
    return errJson("mask_required", "Brush over the object to remove, then run the job.", 400);
  }

  const origin = new URL(request.url).origin;
  const { session, user: sessionUser } = await userFromRequest(request, db);
  if (!sessionUser) {
    return errJson("sign_in_required", googleConfigured(env) ? "Sign in to process this file." : "Sign-in is currently unavailable. Your file has not been processed.", 402, { sign_in_required: true });
  }
  const visitor = await visitorHash(env, request, db);
  let user = sessionUser;
  if (user) {
    await ensureGrants(db, user); // signup bonus + this month's grant, once each
    user = await db.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
  }

  const q = quoteFor(jobType, IMAGE_JOB_TYPES.includes(jobType) ? undefined : Number(body?.duration_seconds) || null);
  const credits = q.credits;

  // Idempotent retry: same visitor, file and job type within 5 minutes
  // returns the same job instead of a second charge.
  const cutoff = new Date(Date.now() - IDEMPOTENCY_WINDOW_SECONDS * 1000).toISOString();
  const recent = await db.prepare(
    `SELECT id, status, credits FROM jobs
     WHERE user_id = ? AND file_key = ? AND job_type = ? AND mask_key IS ? AND mask_points IS ? AND created_at > ? AND status != 'deleted'
     ORDER BY created_at DESC LIMIT 1`
  ).bind(user.id, fileKey, jobType, mask?.mask_key ?? null, hasPoints ? JSON.stringify(mask.points) : null, cutoff).first();
  if (recent) {
    return json({ job_id: recent.id, status: recent.status, credits_charged: recent.credits, idempotent: true });
  }

  const busy = await db.prepare(
    `SELECT COUNT(*) AS n FROM jobs WHERE (user_id = ? OR visitor_hash = ?) AND status IN ('queued','processing','saving')`
  ).bind(user?.id ?? "", visitor).first();
  if ((busy?.n ?? 0) >= MAX_CONCURRENT_JOBS) {
    return errJson("too_many_jobs", "Let your current jobs finish first — up to 10 run at once.", 429);
  }

  // Plan enforcement: the visitor's own plan must list this job type (the
  // entitlements each plan sells — see tiers.mjs). Paid plans and the pass
  // sell all four job types today; the check reads each plan's own set, so a
  // plan without the entitlement is refused here and only here.
  // The priced entitlement this job runs, named the way the pricing contract
  // and /api/pay/plan name it (image_transparent_export, image_object_removal,
  // video_transparent_export, video_object_removal — tiers.mjs maps each job
  // type to its key). The Worker enforces the entitlement for the plans that
  // sell it and only those plans; the credits charged are the same numbers
  // the plan answer's limits and the tool's quote line carry.
  const entitlement = ENTITLEMENT_KEY_BY_JOB[jobType];
  if (user && !planAllowsJob(user.plan, jobType)) {
    return errJson(
      "not_in_plan",
      `Your current plan does not include ${entitlement.replace(/_/g, " ")}.`,
      402,
      { needed: credits, entitlement }
    );
  }

  if (!falConfigured(env)) {
    return errJson("fal_not_connected", "The model API is not connected yet — the site owner finishes this step. Nothing was charged.", 503);
  }

  const watermark = 0; // every export is watermark-free — the spec promises clean output on every tier (no per-tier mark)
  // The processing lane: Pro and Pro Annual take the priority lane (the
  // pricing page sells it): their jobs are submitted to the model API the
  // moment the job is created instead of waiting for the visitor's polls.
  const lane = laneFor(user?.plan ?? "free");
  let balanceAfter = null;
  const balance = await balanceFor(db, user.id);
    if (balance < credits) {
      return errJson("insufficient_credits", `This job needs ${credits} credits; the balance is ${balance}.`, 402, { needed: credits, balance });
    }
  const jobId = `job_${hex(8)}`;
  if (user) {
    await ledgerEntry(db, { userId: user.id, delta: -credits, reason: "job_charge", jobId });
    balanceAfter = await balanceFor(db, user.id);
    await bumpUsage(db, user.id, dayKey(), credits, 1);
  } else {
    await bumpUsage(db, visitor, dayKey(), credits, 1);
  }
  await db.prepare(
    `INSERT INTO jobs (id, user_id, visitor_hash, job_type, units, credits, status, file_key, mask_key, mask_points, mask_brush_px, watermark, lane, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    jobId,
    user?.id ?? null,
    visitor,
    jobType,
    q.units,
    credits,
    fileKey,
    mask?.mask_key ?? null,
    Array.isArray(mask?.points) ? JSON.stringify(mask.points) : null,
    mask?.brush_px ?? null,
    watermark,
    lane,
    nowIso(),
    nowIso()
  ).run();
  // Measurement: the first job a paying user runs after their purchase (or a
  // renewed billing period) is the first_paid_use funnel event.
  if (user && user.plan && user.plan !== "free") {
    try {
      const earlier = await db
        .prepare("SELECT id FROM jobs WHERE user_id = ? AND created_at >= ? LIMIT 1")
        .bind(user.id, user.period_start ?? "1970-01-01")
        .first();
      if (!earlier) await writeEvent(db, "first_paid_use", "/api/jobs", { job_type: jobType, plan: user.plan });
    } catch {
      // measurement must never break the job
    }
  }
  // Priority-lane jobs start processing now: the same advance step the poll
  // route runs, kicked off the moment the job is created, so the model call
  // is already in flight when the visitor's first poll arrives.
  if (lane === "priority" && ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(handleJobStatus(request, env, db, jobId));
  }
  return json({ job_id: jobId, status: "queued", credits_charged: credits, balance: balanceAfter, lane }, 201);
}

async function signedFileUrl(db, origin, key, ttlSeconds) {
  const { sig, exp } = await signedKeyParams(db, key, ttlSeconds, "get");
  return `${origin}/api/file/${key.split("/").map(encodeURIComponent).join("/")}?exp=${exp}&sig=${sig}`;
}

// A polygon painted with a round brush, as the mask the model reads:
// black background, white strokes. Used when the client sent points only.
function maskSvgDataUri(points, brushPx, width, height) {
  const pts = points.map((p) => `${Number(p[0])},${Number(p[1])}`).join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width ?? 1024}" height="${height ?? 1024}"><rect width="100%" height="100%" fill="black"/><polyline points="${pts}" fill="none" stroke="white" stroke-width="${brushPx ?? 24}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

async function refundJob(db, job) {
  if (job.user_id) {
    await ledgerEntry(db, { userId: job.user_id, delta: job.credits, reason: "failed_refund", jobId: job.id });
  }
}

async function failJob(db, job, reason) {
  await refundJob(db, job);
  await db.prepare("UPDATE jobs SET status = 'failed', failure_reason = ?, completed_at = ?, updated_at = ? WHERE id = ?")
    .bind(String(reason).slice(0, 300), nowIso(), nowIso(), job.id).run();
  // Return the updated row: callers spread the row they read before the
  // update, so the failure reason must ride back on this object.
  return { ...job, status: "failed", failure_reason: String(reason).slice(0, 300) };
}

// Fetch the provider's finished media into R2 and mark the job done. Shared
// by the queue path and by sync answers (the provider returned the output in
// the submit call itself).
// P4: a finished export is validated before it is ever offered to a visitor —
// the bytes must carry the container's own magic number, not just an HTTP 200.
// Image jobs must be PNG (alpha lives nowhere else); video jobs WebM/EBML.
function magicOk(head, ext) {
  if (ext === "webm") {
    return head.length > 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
  }
  return head.length > 4 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
}

function byteTypeOk(ct, ext) {
  if (!ct) return true; // no header is not proof of wrong bytes
  const expectedPrefix = ext === "webm" ? "video/" : "image/";
  return ct.startsWith(expectedPrefix) || ct === "application/octet-stream";
}

// Buffer-and-remux cap: the container finisher needs the whole export in
// memory twice (input plus rebuilt container), so beyond this size the raw
// container is stored as it came rather than risking the Worker's memory
// limit.
const WEBM_PATCH_MAX_BYTES = 64 * 1000 * 1000;

async function storeResult(env, db, job, resultUrl) {
  const media = await fetch(resultUrl, { signal: AbortSignal.timeout(jobIsVideo(job) ? 600000 : 120000) });
  if (!media.ok || !media.body) throw new Error(`result_fetch_${media.status}`);
  const ct = (media.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const ext = OUTPUT_EXT[job.job_type] ?? "bin";
  const byteExt = ext === "webm" ? "webm" : "png";
  if (!byteTypeOk(ct, byteExt)) throw new Error(`result_bad_type: ${ct}`);
  const reader = media.body.getReader();
  let head = new Uint8Array(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const merged = new Uint8Array(head.length + value.length);
    merged.set(head, 0);
    merged.set(value, head.length);
    head = merged;
    if (head.length >= 16) break;
  }
  if (!magicOk(head, byteExt)) throw new Error("result_bad_bytes");
  const resultKey = `out/${job.id}.${ext}`;
  const contentType = ext === "webm" ? "video/webm" : "image/png";
  // R2 only accepts a body with a known length: size a FixedLengthStream from
  // the provider's content-length and feed it the validated head plus the
  // rest. Without a content-length (chunked response), buffer the file.
  const declaredLen = Number(media.headers.get("content-length") ?? 0);
  let stored;
  if (ext === "webm" && declaredLen > 0 && declaredLen <= WEBM_PATCH_MAX_BYTES) {
    // The provider's raw WebM carries no Segment → Info → Duration and no
    // Cues index (or a malformed SeekHead), so a browser measures no length
    // and the exported file fails its own acceptance ("at least 1 s").
    // Buffer the export and rewrite container bytes only — no re-encode,
    // tracks and clusters copied verbatim (backend/webm.mjs).
    const parts = [head];
    let total = head.length;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      total += value.length;
      if (total > declaredLen) throw new Error(`result_bad_size: ${total}`);
    }
    if (total !== declaredLen) throw new Error(`result_bad_size: ${total}`);
    const buf = new Uint8Array(total);
    let off = 0;
    for (const p of parts) {
      buf.set(p, off);
      off += p.length;
    }
    stored = patchWebm(buf)?.bytes ?? buf;
  } else if (declaredLen > 0) {
    if (declaredLen < head.length || declaredLen > 800 * 1000 * 1000) {
      throw new Error(`result_bad_size: ${declaredLen}`);
    }
    const fixed = new FixedLengthStream(declaredLen);
    const rest = new ReadableStream({
      start(controller) {
        controller.enqueue(head);
      },
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      },
      cancel() {
        return reader.cancel();
      },
    });
    rest.pipeTo(fixed.writable).catch(() => {});
    stored = fixed.readable;
  } else {
    const parts = [head];
    let total = head.length;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      total += value.length;
      if (total > 800 * 1000 * 1000) throw new Error("result_too_large");
    }
    const buf = new Uint8Array(total);
    let off = 0;
    for (const p of parts) {
      buf.set(p, off);
      off += p.length;
    }
    stored = buf;
    if (ext === "webm" && total <= WEBM_PATCH_MAX_BYTES) {
      stored = patchWebm(buf)?.bytes ?? buf;
    }
  }
  await env.R2.put(resultKey, stored, { httpMetadata: { contentType } });
  await db.prepare("UPDATE jobs SET status = 'success', result_key = ?, completed_at = ?, updated_at = ? WHERE id = ?")
    .bind(resultKey, nowIso(), nowIso(), job.id).run();
  await sweepExpired(env, db);
  return { ...job, status: "success", result_key: resultKey };
}

// Run budget: a queued/processing job older than this fails and refunds
// instead of spinning forever (the provider hung or never answered).
const IMAGE_RUN_LIMIT_MS = 100000;
const VIDEO_RUN_LIMIT_MS = 840000;

function jobIsVideo(job) {
  return !IMAGE_JOB_TYPES.includes(job.job_type);
}

// Called from the status route: submits a queued job to the model provider,
// follows it and stores the finished media in R2.
async function advanceJob(request, env, db, job) {
  const origin = new URL(request.url).origin;
  const runLimitMs = jobIsVideo(job) ? VIDEO_RUN_LIMIT_MS : IMAGE_RUN_LIMIT_MS;
  const runAgeMs = Date.now() - Date.parse(job.created_at);
  if (!job.fal_request_id) {
    if (Number.isFinite(runAgeMs) && runAgeMs > runLimitMs) {
      return await failJob(db, job, `job_timeout: not started within ${Math.round(runLimitMs / 1000)}s`);
    }
    const sourceUrl = await signedFileUrl(db, origin, job.file_key, SOURCE_URL_TTL_SECONDS);
    let maskUrl = null;
    if (job.mask_key) maskUrl = await signedFileUrl(db, origin, job.mask_key, SOURCE_URL_TTL_SECONDS);
    else if (job.mask_points) {
      try {
        maskUrl = maskSvgDataUri(JSON.parse(job.mask_points), job.mask_brush_px ?? 24);
      } catch {
        return await failJob(db, job, "mask_unreadable");
      }
    }
    try {
      const submitted = await submitToFal(env, job.job_type, sourceUrl, maskUrl);
      if (submitted.mode === "sync") {
        // The gateway answered the finished output in the submit call.
        const out = extractOutputUrl(submitted.data);
        if (!out) throw new Error("result_url_missing");
        return await storeResult(env, db, job, out);
      }
      await db.prepare("UPDATE jobs SET fal_request_id = ?, fal_status_url = ?, fal_response_url = ?, status = 'processing', updated_at = ? WHERE id = ?")
        .bind(submitted.request_id, submitted.status_url, submitted.response_url, nowIso(), job.id).run();
      return { ...job, status: "processing", fal_request_id: submitted.request_id };
    } catch (error) {
      const msg = String(error?.message ?? error);
      const aborted =
        error?.name === "AbortError" || error?.name === "TimeoutError" || /abort|timeout/i.test(msg);
      if (aborted) {
        // The provider call timed out or the visitor's poll went away mid
        // submit: leave the job queued for the next poll. The run budget
        // above fails it with a refund if no provider answer ever arrives.
        return { ...job, status: job.status };
      }
      return await failJob(db, job, `submit_failed: ${msg.slice(0, 180)}`);
    }
  }
  if (job.status !== "processing" && job.status !== "saving") return job;
  let status;
  try {
    status = await falStatus(job, env);
  } catch {
    return job; // a poll error is not a job failure; the next poll retries
  }
  if (status.status !== "COMPLETED") {
    if (typeof status.error === "string" && status.error) {
      return await failJob(db, job, `fal_error: ${status.error.slice(0, 180)}`);
    }
    if (Number.isFinite(runAgeMs) && runAgeMs > runLimitMs) {
      return await failJob(db, job, `job_timeout: exceeded ${Math.round(runLimitMs / 1000)}s`);
    }
    return job;
  }
  try {
    const resultUrl = await falResultUrl(job, env);
    if (!resultUrl) throw new Error("result_url_missing");
    return await storeResult(env, db, job, resultUrl);
  } catch (error) {
    return await failJob(db, job, `result_failed: ${String(error?.message ?? error).slice(0, 180)}`);
  }
}

export async function handleJobStatus(request, env, db, jobId) {
  let job = await db.prepare("SELECT * FROM jobs WHERE id = ?").bind(jobId).first();
  if (!job || job.status === "deleted") {
    return errJson("not_found", "No such job — results clear 24 hours after they finish.", 404);
  }
  const { session } = await userFromRequest(request, db);
  const visitor = await visitorHash(env, request, db);
  let owns = false;
  if (session && job.user_id) {
    const owner = await db.prepare("SELECT id FROM users WHERE google_sub = ?").bind(session.user_sub).first();
    owns = Boolean(owner && owner.id === job.user_id);
  } else if (!job.user_id && job.visitor_hash) {
    owns = job.visitor_hash === visitor;
  }
  if (!owns) return errJson("forbidden", "This job belongs to another visitor.", 403);

  if ((job.status === "queued" || job.status === "processing") && falConfigured(env)) {
    job = await advanceJob(request, env, db, job);
  }
  let resultUrl = null;
  let resultExpiresAt = null;
  if (job.status === "success" && job.result_key !== `out/${job.id}.${OUTPUT_EXT[job.job_type]}`) {
    return json({ job_id: job.id, job_type: job.job_type, status: "failed", result_url: null, error: "No verified output for this job." });
  }
  if (job.status === "success" && job.result_key) {
    resultUrl = await signedFileUrl(db, new URL(request.url).origin, job.result_key, RESULT_URL_TTL_SECONDS);
    resultExpiresAt = new Date(Date.now() + RESULT_URL_TTL_SECONDS * 1000).toISOString();
  }
  const lane = job.lane ?? "standard";
  return json({
    job_id: job.id,
    job_type: job.job_type,
    units: job.units,
    status: job.status,
    credits_charged: job.credits,
    watermark: Boolean(job.watermark),
    result_file_key: job.result_key ?? null,
    result_url: resultUrl,
    result_url_expires_at: resultExpiresAt,
    failure_reason: job.failure_reason ?? null,
    created_at: job.created_at,
    completed_at: job.completed_at ?? null,
    lane,
    poll_after_ms: lane === "priority" ? 1200 : 2500,
  });
}
