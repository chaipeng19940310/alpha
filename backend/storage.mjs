// R2 object storage: signed upload (the browser PUTs straight to this Worker,
// which streams the body into R2), signed downloads, and the 24-hour sweep
// that clears finished jobs' files.

import { json, errJson, hex, nowIso, dayKey, readJson, signedKeyParams, verifyKeySig, visitorHash } from "./util.mjs";

const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/tiff", "image/bmp", "image/avif"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-msvideo", "video/x-matroska"];

export function isSupportedType(contentType) {
  const type = String(contentType || "").toLowerCase().split(";")[0].trim();
  return IMAGE_TYPES.includes(type) || VIDEO_TYPES.includes(type);
}

function safeName(name) {
  const base = String(name || "").split(/[\\/]/).pop() || "";
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 80);
  return cleaned || "file.bin";
}

// POST /api/upload  {filename, content_type, size_bytes}
export async function handleUpload(request, env, db) {
  const body = await readJson(request);
  if (!body || typeof body !== "object") return errJson("bad_request", "Send JSON: filename, content_type, size_bytes.", 400);
  if (!body.filename || !body.content_type || !Number.isFinite(body.size_bytes)) {
    return errJson("bad_request", "filename, content_type and size_bytes are required.", 400);
  }
  if (body.size_bytes <= 0 || body.size_bytes > MAX_UPLOAD_BYTES) {
    return errJson("file_too_large", "Files up to 200 MB.", 413);
  }
  if (!isSupportedType(body.content_type)) {
    return errJson("unsupported_media_type", "Upload a photo (JPEG, PNG, WebP) or a video (MP4, MOV, WebM).", 415);
  }
  const visitor = await visitorHash(env, request, db);
  const rateSubject = `${visitor}:upload`;
  const { jobs_started } = await usageForCount(db, rateSubject, `${dayKey()}T${String(new Date().getUTCHours()).padStart(2, "0")}`);
  if (jobs_started >= 20) {
    return errJson("rate_limited", "Too many uploads this hour — try again shortly.", 429);
  }
  await bump(db, rateSubject, `${dayKey()}T${String(new Date().getUTCHours()).padStart(2, "0")}`, 0, 1);

  const key = `up/${hex(12)}/${safeName(body.filename)}`;
  const { sig, exp } = await signedKeyParams(db, key, 3600, "put");
  const origin = new URL(request.url).origin;
  return json(
    {
      file_key: key,
      upload_url: `${origin}/api/upload/put?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`,
      expires_at: new Date(exp * 1000).toISOString(),
    },
    201
  );
}

// PUT /api/upload/put?key=&exp=&sig=  (body: the file bytes)
export async function handleUploadPut(request, env, db) {
  const url = new URL(request.url);
  const key = url.searchParams.get("key") || "";
  const sig = url.searchParams.get("sig");
  const exp = url.searchParams.get("exp");
  if (!key.startsWith("up/")) return errJson("forbidden", "Invalid upload key.", 403);
  if (!(await verifyKeySig(db, key, sig, exp, "put"))) {
    return errJson("signature_invalid", "This upload link is invalid or expired — request a new one.", 403);
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (!length || length > MAX_UPLOAD_BYTES) return errJson("file_too_large", "Files up to 200 MB.", 413);
  await env.R2.put(key, request.body, {
    httpMetadata: { contentType: request.headers.get("content-type") || "application/octet-stream" },
  });
  return json({ ok: true, file_key: key }, 201);
}

// GET /api/file/<key>?exp=&sig=
export async function handleFile(request, env, db, key) {
  const url = new URL(request.url);
  const sig = url.searchParams.get("sig");
  const exp = url.searchParams.get("exp");
  if (!/^(up|out)\//.test(key)) return errJson("not_found", "No such file.", 404);
  if (!(await verifyKeySig(db, key, sig, exp, "get"))) {
    return errJson("signature_invalid", "This file link is invalid or expired.", 403);
  }
  const object = await env.R2.get(key);
  if (!object) return errJson("not_found", "No such file.", 404);
  return new Response(object.body, {
    status: 200,
    headers: {
      "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
      "Content-Length": String(object.size),
      "Cache-Control": "private, no-store",
    },
  });
}

// Finished jobs' files live for 24 hours (the pricing promise), then the
// objects are deleted and the job is marked deleted. Runs inline on status
// polls — cheap by design (LIMIT 20 per call).
export async function sweepExpired(env, db) {
  const cutoff = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const rows = await db
    .prepare(
      "SELECT id, file_key, mask_key, result_key FROM jobs WHERE status IN ('success','failed') AND completed_at IS NOT NULL AND completed_at < ? LIMIT 20"
    )
    .bind(cutoff)
    .all();
  const stale = rows.results ?? [];
  for (const row of stale) {
    for (const key of [row.file_key, row.mask_key, row.result_key]) {
      if (key) {
        try {
          await env.R2.delete(key);
        } catch {
          // the sweep is best-effort; the row still moves on
        }
      }
    }
    await db.prepare("UPDATE jobs SET status = 'deleted', result_key = NULL, updated_at = ? WHERE id = ?").bind(nowIso(), row.id).run();
  }
  return stale.length;
}

// small counters helpers (kept beside storage so both quote/upload/jobs share them)
async function usageForCount(db, subject, period) {
  const row = await db
    .prepare("SELECT credits_used, jobs_started FROM usage_counters WHERE subject = ? AND period = ?")
    .bind(subject, period)
    .first();
  return { credits_used: row?.credits_used ?? 0, jobs_started: row?.jobs_started ?? 0 };
}

async function bump(db, subject, period, credits, jobs) {
  await db
    .prepare(
      `INSERT INTO usage_counters (subject, period, credits_used, jobs_started, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(subject, period) DO UPDATE SET
         credits_used = credits_used + excluded.credits_used,
         jobs_started = jobs_started + excluded.jobs_started,
         updated_at = excluded.updated_at`
    )
    .bind(subject, period, credits, jobs, nowIso())
    .run();
}

export { usageForCount, bump };
