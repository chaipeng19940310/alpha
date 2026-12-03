// Frontend mirror of AlphaCut's pricing contract (backend/tiers.mjs is the
// authoritative copy the Worker serves through /api/quote and /api/pay/plan).
// These numbers exist so the tool's radio labels and quote slip can state the
// price of a job before a file is chosen; the running quote always comes from
// the Worker. Change a price only in both files together.

export const JOB_TYPES = [
  "image_background_removal",
  "image_object_removal",
  "video_background_removal",
  "video_object_removal",
] as const;

export type JobType = (typeof JOB_TYPES)[number];

export const JOB_COSTS: Record<
  JobType,
  { credits: number; per: "job" | "second"; minSeconds?: number }
> = {
  image_background_removal: { credits: 1, per: "job" },
  image_object_removal: { credits: 6, per: "job" },
  video_background_removal: { credits: 12, per: "second", minSeconds: 2 },
  video_object_removal: { credits: 24, per: "second", minSeconds: 2 },
};

export const FREE_PLAN = { creditsPerMonth: 30, signupCredits: 5 };

// The exact price of a job before it runs: flat for image jobs, per whole
// second (2-second minimum) for video jobs.
export function quoteFor(
  jobType: JobType,
  durationSeconds?: number,
): { units: number; credits: number } {
  const cost = JOB_COSTS[jobType];
  if (cost.per === "job") return { units: 1, credits: cost.credits };
  const min = cost.minSeconds ?? 2;
  const duration = Number(durationSeconds);
  const units =
    Number.isFinite(duration) && duration > 0
      ? Math.max(min, Math.ceil(duration))
      : min;
  return { units, credits: units * cost.credits };
}

// What each job is called in the interface, what it accepts, and how long the
// wait roughly is (the estimate line while the job runs).
export const JOB_META: Record<
  JobType,
  {
    label: string;
    radioLabel: string;
    verb: string;
    accept: string;
    media: "image" | "video";
    needsMask: boolean;
    resultExt: "png" | "webm";
    resultMime: string;
    isVideo: boolean;
    estimateSeconds: (units: number) => number;
  }
> = {
  image_background_removal: {
    label: "Cut the background off a photo",
    radioLabel: "Image background",
    verb: "Remove the background",
    accept: "image/png,image/jpeg,image/webp",
    media: "image",
    needsMask: false,
    resultExt: "png",
    resultMime: "image/png",
    isVideo: false,
    estimateSeconds: () => 15,
  },
  image_object_removal: {
    label: "Erase an object and fill the backdrop",
    radioLabel: "Image object erase",
    verb: "Erase the object",
    accept: "image/png,image/jpeg,image/webp",
    media: "image",
    needsMask: true,
    resultExt: "png",
    resultMime: "image/png",
    isVideo: false,
    estimateSeconds: () => 25,
  },
  video_background_removal: {
    label: "Cut the background off a clip",
    radioLabel: "Video background",
    verb: "Remove the background",
    accept: "video/mp4,video/webm,video/quicktime",
    media: "video",
    needsMask: false,
    resultExt: "webm",
    resultMime: "video/webm",
    isVideo: true,
    estimateSeconds: (units) => Math.max(40, Math.round(units * 5)),
  },
  video_object_removal: {
    label: "Erase an object from a clip",
    radioLabel: "Video object erase",
    verb: "Erase the object",
    accept: "video/mp4,video/webm,video/quicktime",
    media: "video",
    needsMask: true,
    resultExt: "webm",
    resultMime: "video/webm",
    isVideo: true,
    estimateSeconds: (units) => Math.max(60, Math.round(units * 8)),
  },
};
