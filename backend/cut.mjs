// The site's metered route, as .shipsite/plan/backend-contract.md and the
// pricing contract state it: POST /api/cut/cloud runs BiRefNet on the owner's
// Replicate account for a signed-in buyer and spends ONE credit per image (the
// contract prices every cloud job at 1 credit: a Pro month grants 18, a credit
// pack 4, the free plan has no cloud lane). GET /api/cut/usage reads the
// balance back.
// The free cutout never reaches the Worker: it runs in the visitor's browser,
// so no image byte is stored here — the picture only passes through memory.

import { json, errJson, hex, nowIso, readJson } from "./util.mjs";
import { userFromRequest } from "./auth.mjs";
import { balanceFor, ledgerEntry } from "./credits.mjs";
import { PLANS } from "./tiers.mjs";
import { settleTrialTask } from "./trial-task.mjs";

const REPLICATE_BASE = "https://api.replicate.com";
// BiRefNet, pinned to the model whose licence allows this commercial use.
const BIREFNET_OWNER = "men1scus";
const BIREFNET_NAME = "birefnet";
const MAX_IMAGE_BYTES = 25 * 1000 * 1000;
// One cloud refinement = one credit (backend/tiers.mjs is the pricing source).
const CLOUD_COST = 1;

// What a plan's monthly grant buys in cloud runs; the balance is the real
// allowance (a pack's credits spend the same way), this only answers the
// plans endpoint and the usage read.
export function cloudAllowanceFor(plan) {
  return PLANS[plan]?.credits_per_month ?? 0;
}

function periodKey() {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function parseImage(body) {
  const raw = typeof body?.image === "string" ? body.image.trim() : "";
  if (!raw) return null;
  if (raw.startsWith("data:")) {
    const comma = raw.indexOf(",");
    if (comma < 0) return null;
    const meta = raw.slice(5, comma);
    if (!/^image\/(png|jpe?g|webp)/i.test(meta)) return null;
    const bytes = Math.floor((raw.length - comma - 1) * 0.75);
    if (bytes > MAX_IMAGE_BYTES) return { tooLarge: true };
    return { dataUri: raw, bytes, shaSeed: raw };
  }
  if (!/^[A-Za-z0-9+/=\s]+$/.test(raw)) return null;
  const bytes = Math.floor((raw.replace(/\s/g, "").length * 3) / 4);
  if (bytes > MAX_IMAGE_BYTES) return { tooLarge: true };
  const mime = raw.startsWith("/9j/") ? "image/jpeg" : raw.startsWith("UklGR") ? "image/webp" : "image/png";
  return { dataUri: `data:${mime};base64,${raw.replace(/\s/g, "")}`, bytes, shaSeed: raw };
}

export async function handleCutCloud(request, env, db) {
  const { user } = await userFromRequest(request, db);
  // 1. Not signed in.
  if (!user) return errJson("sign_in_required", "Sign in to run the cloud refinement.", 401, { sign_in_required: true });

  // 2. Signed in with no credit to spend: nothing entitles a cloud run.
  const balance = await balanceFor(db, user.id);
  if (!(balance >= CLOUD_COST)) {
    return errJson("upgrade_required", "Cloud refine comes with a Pro plan or a credit pack.", 403, {
      upgrade_required: true,
      balance,
      cost: CLOUD_COST,
    });
  }

  // 3. The owner has not connected the model account yet.
  const token = env.REPLICATE_API_TOKEN;
  if (!token) {
    return errJson("replicate_not_connected", "The cloud model is not connected yet. Nothing was charged.", 503, {
      cost: CLOUD_COST,
    });
  }

  const body = await readJson(request);
  const image = parseImage(body);
  if (!image) return errJson("bad_image", "Send one PNG, JPEG or WebP image.", 400);
  if (image.tooLarge) return errJson("image_too_large", "Cloud refine takes images up to 25 MB.", 413);

  // 4. Charge first — one ledger row — then run the model; a failed run is
  // refunded, so a model that never answered never costs the buyer anything.
  const jobId = `j_${hex(8)}`;
  const startedAt = nowIso();
  // One row per job, written on success and on failure alike: the jobs table is
  // where a run's failure_reason is kept, so the next report can say what broke
  // instead of counting reasonless errors. Hashes only, never the picture.
  const writeJob = async ({ status, reason = null }) => {
    try {
      await db
        .prepare(
          "INSERT INTO jobs (id, user_id, job_type, units, credits, status, file_key, failure_reason, created_at, updated_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(
          jobId,
          user.id,
          "image_background_removal",
          1,
          CLOUD_COST,
          status,
          `sha256:${(await sha256Hex(image.shaSeed)).slice(0, 16)}`,
          reason,
          startedAt,
          nowIso(),
          status === "success" ? nowIso() : null
        )
        .run();
    } catch (error) {
      console.error("job_row_write", String(error?.message ?? error));
    }
  };
  const period = periodKey();
  await ledgerEntry(db, {
    userId: user.id,
    delta: -CLOUD_COST,
    reason: "job",
    jobId,
    meta: { task: "cut_cloud", period },
  });
  const chargesLeft = await balanceFor(db, user.id);

  const refund = async (reason) => {
    await ledgerEntry(db, { userId: user.id, delta: CLOUD_COST, reason: "refund", jobId, meta: { reason } });
    await writeJob({ status: "failed", reason });
    // Final settlement of a job that delivered nothing usable: the trial_task
    // row goes in after the refund row, so the ledger this measurement reads
    // is already settled. Server-only; a failure here never changes the reply.
    await settleTrialTask(db, env, { jobId, userId: user.id, outcome: "error", path: "/api/cut/cloud" });
    return errJson(reason, "The cloud run failed, so it was not charged. Your free cut is untouched.", 502, {
      refunded: true,
      cost: CLOUD_COST,
    });
  };

  let prediction;
  try {
    const response = await fetch(`${REPLICATE_BASE}/v1/models/${BIREFNET_OWNER}/${BIREFNET_NAME}/predictions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        // Wait for the model inside this request: one image is seconds, and
        // the visitor is looking at a progress line while it runs.
        Prefer: "wait",
      },
      body: JSON.stringify({
        input: { image: image.dataUri, ...(body?.shadow === true ? { refine_foreground: true } : {}) },
      }),
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) {
      const text = await response.text();
      console.error("replicate_submit", response.status, text.slice(0, 200));
      return await refund("model_unavailable");
    }
    prediction = await response.json();
  } catch (error) {
    console.error("replicate_submit_error", String(error?.message ?? error));
    return await refund("model_unavailable");
  }

  if (prediction?.status !== "succeeded") {
    console.error("replicate_status", prediction?.status, String(prediction?.error ?? "").slice(0, 200));
    return await refund("model_failed");
  }
  const output = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
  if (typeof output !== "string" || !/^https?:\/\//.test(output)) {
    return await refund("model_failed");
  }

  let png;
  try {
    const media = await fetch(output, { signal: AbortSignal.timeout(60000) });
    if (!media.ok) return await refund("model_failed");
    const buf = new Uint8Array(await media.arrayBuffer());
    if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
      return await refund("model_failed");
    }
    png = buf;
  } catch {
    return await refund("model_failed");
  }

  await writeJob({ status: "success" });
  // Final settlement of a delivered job: one server-only trial_task row per
  // logical job (INSERT OR IGNORE), after the job row, so the ledger is
  // settled when the measurement reads it.
  await settleTrialTask(db, env, { jobId, userId: user.id, outcome: "ok", path: "/api/cut/cloud" });

  let base64 = "";
  const chunk = 0x8000;
  for (let i = 0; i < png.length; i += chunk) {
    base64 += String.fromCharCode.apply(null, png.subarray(i, i + chunk));
  }
  return json({
    status: "ok",
    job_id: jobId,
    image_png: btoa(base64),
    bytes: png.length,
    cost: CLOUD_COST,
    credits: chargesLeft,
  });
}

export async function handleCutUsage(request, env, db) {
  const { user } = await userFromRequest(request, db);
  if (!user) return errJson("sign_in_required", "Sign in to read your cloud runs.", 401, { sign_in_required: true });
  const period = periodKey();
  const plan = user.plan ?? "free";
  const credits = await balanceFor(db, user.id);
  return json({
    status: "ok",
    plan,
    period,
    cost: CLOUD_COST,
    monthly_grant: cloudAllowanceFor(plan),
    credits,
    cloud_runs_left: Math.floor(credits / CLOUD_COST),
  });
}
