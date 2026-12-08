// The fal.ai client. The approved backend contract declares fal.run as this
// site's provider host (queue.fal.run is the same provider's queue gateway);
// FAL_BASE_URL points the same provider, models and key at the queue
// gateway, where long video jobs belong. Both gateway styles are handled below: a queue gateway answers
// the submit with request handles, a sync gateway answers with the finished
// output in the same call. Model endpoints, each answering 401 Unauthorized
// without a key (verified 2026-12-01):
//   image background removal -> fal-ai/birefnet
//   image object removal     -> fal-ai/lama
//   video background removal -> veed/video-background-removal/fast
//   video object removal     -> bria/video/erase/mask
// The site owner's FAL_KEY is a secret on the Workers; without it every job
// route answers 503 fal_not_connected and nothing is metered.

const DEFAULT_BASE = "https://fal.run";

export function falBase(env) {
  const from = env.FAL_BASE_URL;
  return typeof from === "string" && from.startsWith("https://")
    ? from.replace(/\/+$/, "")
    : DEFAULT_BASE;
}

export const MODELS = {
  image_background_removal: {
    model: "fal-ai/birefnet",
    input: (sourceUrl) => ({ image_url: sourceUrl }),
  },
  image_object_removal: {
    // fal-ai/lama was deprecated by the provider (410, verified 2026-12-08);
    // the replacement on this account is flux-general/inpainting, which takes
    // the erase region as mask_url plus a fill prompt.
    model: "fal-ai/flux-general/inpainting",
    input: (sourceUrl, maskUrl) => ({
      image_url: sourceUrl,
      mask_url: maskUrl,
      prompt: "Fill the masked area seamlessly, matching the surrounding background exactly.",
    }),
  },
  video_background_removal: {
    model: "veed/video-background-removal/fast",
    input: (sourceUrl) => ({ video_url: sourceUrl }),
  },
  video_object_removal: {
    model: "bria/video/erase/mask",
    // bria reads the erase region from a per-frame mask VIDEO (mask_video_url),
    // not a still image — the client records its painted mask with
    // MediaRecorder. auto_trim keeps both inputs inside bria's 5 s limit, and
    // the webm_vp9 output keeps the Worker's magic-byte webm validation true.
    input: (sourceUrl, maskUrl) => ({
      video_url: sourceUrl,
      mask_video_url: maskUrl,
      auto_trim: true,
      output_container_and_codec: "webm_vp9",
    }),
  },
};

export function falKey(env) {
  return env.FAL_KEY || null;
}

export function falConfigured(env) {
  return Boolean(falKey(env));
}

function authHeaders(env) {
  // The contract's privacy promise: no provider-side storage beyond the job.
  return {
    Authorization: `Key ${falKey(env)}`,
    "X-Fal-Store-IO": "0",
    "X-Fal-Object-Lifecycle-Preference": "1h",
  };
}

// Submit a job. Queue gateways return the request handles the status poll and
// result fetch use verbatim (fal returns absolute status_url/response_url);
// sync gateways return the model output directly.
export async function submitToFal(env, jobType, sourceUrl, maskUrl) {
  const def = MODELS[jobType];
  if (!def) throw new Error("unknown_job_type");
  const body = def.input(sourceUrl, maskUrl);
  const jobKind = def.body && typeof def.body.job_type === "string" ? def.body.job_type : "";
  const response = await fetch(`${falBase(env)}/${def.model}`, {
    signal: AbortSignal.timeout(jobKind.startsWith("video") ? 60000 : 110000),
    method: "POST",
    headers: { ...authHeaders(env), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`fal_submit_${response.status}:${text.slice(0, 300)}`);
  }
  const data = await response.json();
  if (data && (data.status_url || data.request_id)) {
    const id = data.request_id ?? null;
    return {
      mode: "queue",
      request_id: id,
      status_url: data.status_url ?? `${falBase(env)}/${def.model}/requests/${id}/status`,
      response_url: data.response_url ?? `${falBase(env)}/${def.model}/requests/${id}`,
    };
  }
  return { mode: "sync", data };
}

// {status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED", queue_position?, error?}
export async function falStatus(job, env) {
  const url = job.fal_status_url || `${falBase(env)}/${MODELS[job.job_type].model}/requests/${job.fal_request_id}/status`;
  const response = await fetch(url, { headers: authHeaders(env), signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`fal_status_${response.status}`);
  return response.json();
}

// Model outputs differ in shape (image/images/image_url, video/videos/video_url);
// pull the first URL whatever shape came back.
export function extractOutputUrl(data) {
  return (
    data?.image?.url ??
    data?.image_url ??
    data?.images?.[0]?.url ??
    data?.video?.url ??
    data?.video?.[0]?.url ?? // veed's background removal answers with a list
    data?.video_url ??
    data?.videos?.[0]?.url ??
    null
  );
}

export async function falResultUrl(job, env) {
  const url = job.fal_response_url || `${falBase(env)}/${MODELS[job.job_type].model}/requests/${job.fal_request_id}`;
  const response = await fetch(url, { headers: authHeaders(env), signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`fal_result_${response.status}`);
  const data = await response.json();
  return extractOutputUrl(data);
}

// The file extension each job's result is stored under in R2 (out/<job>.<ext>).
export const OUTPUT_EXT = {
  image_background_removal: "png",
  image_object_removal: "png",
  video_background_removal: "webm",
  video_object_removal: "webm",
};
