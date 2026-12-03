// AlphaCut's pricing contract, as the plan's pricing stage fixed it
// (.shipsite/plan/pricing.md). The Worker serves /api/pay/plan from these
// constants; the pages render the same numbers from the approved copy and
// lib/costs.ts. Change prices only with a new price, never by editing one.

export const JOB_COSTS = {
  image_background_removal: { credits: 1, per: "job" },
  image_object_removal: { credits: 6, per: "job" },
  video_background_removal: { credits: 12, per: "second", min_seconds: 2 },
  video_object_removal: { credits: 24, per: "second", min_seconds: 2 },
};

export const PLANS = {
  free: {
    label: "Free",
    price_usd: 0,
    credits_per_month: 30,
    signup_credits: 5,
  },
  starter: {
    label: "Starter",
    price_usd: 9,
    credits_per_month: 200,
    intro_first_month_usd: 1.49,
  },
  starter_annual: {
    label: "Starter Annual",
    price_usd: 90,
    credits_per_month: 200,
    monthly_equivalent_usd: 7.5,
  },
  pro: {
    label: "Pro",
    price_usd: 24,
    credits_per_month: 600,
    most_popular: true,
  },
  pro_annual: {
    label: "Pro Annual",
    price_usd: 240,
    credits_per_month: 600,
    monthly_equivalent_usd: 20,
  },
  pass_500: {
    label: "500-Credit Pass",
    price_usd: 19,
    credits: 500,
    valid_days: 31,
  },
};

// quoteFor: the exact price a job costs before it runs.
//   image jobs: flat (1 / 6 credits).
//   video jobs: credits per second, rounded up to whole seconds, with a
//   2-second minimum billable duration (a stub or unreadable duration quotes
//   the minimum: 2 x 12 = 24, 2 x 24 = 48).
export function quoteFor(jobType, durationSeconds) {
  const cost = JOB_COSTS[jobType];
  if (!cost) return null;
  if (cost.per === "job") {
    return { units: 1, credits: cost.credits };
  }
  const duration = Number(durationSeconds);
  const units = Math.max(cost.min_seconds, Number.isFinite(duration) && duration > 0 ? Math.ceil(duration) : cost.min_seconds);
  return { units, credits: units * cost.credits };
}

// Entitlements each plan buys, keyed by the pricing contract's own names.
// The numbers come from JOB_COSTS above, so the plan answer, the pricing page
// and the checkout share one table and cannot drift.
export const ENTITLEMENT_KEY_BY_JOB = {
  image_background_removal: "image_transparent_export",
  image_object_removal: "image_object_removal",
  video_background_removal: "video_transparent_export",
  video_object_removal: "video_object_removal",
};

function jobEntitlements() {
  const out = {};
  for (const [jobType, key] of Object.entries(ENTITLEMENT_KEY_BY_JOB)) {
    const cost = JOB_COSTS[jobType];
    out[key] = `${cost.credits} credit${cost.credits === 1 ? "" : "s"} ${cost.per === "second" ? "per second" : "per image"}`;
  }
  return out;
}

export const PAID_JOB_ENTITLEMENTS = jobEntitlements();

// The same entitlements as numbers: credits per unit. /api/pay/plan carries
// these under each paid tier's limits (limits.<key>); jobs.mjs quotes and
// enforces from the same table.
export const ENTITLEMENT_CREDITS = {
  image_transparent_export: 1,
  image_object_removal: 6,
  video_transparent_export: 12,
  video_object_removal: 24,
};
export const PASS_ENTITLEMENTS = {
  ...PAID_JOB_ENTITLEMENTS,
  metered_units_per_month: 500,
  usage_per_month: 500,
  no_watermark_on_exports: true,
  credits_work_across_image_and_video: true,
};

// The pricing contract's checkout ids are hyphenated (starter-annual,
// pass-500); the tier ids above are the same words with underscores.
export function checkoutIdOf(id) {
  return String(id).replace(/_/g, "-");
}

// True when the visitor's own plan lists this job type. Every plan sells all
// four job types today (they differ in credits, not in reach); the map
// lookup is the enforcement point that keeps "for that plan and only that
// plan" true — a plan without the entitlement is refused here.
export function planAllowsJob(planId, jobType) {
  const entitlements = planId === "pass_500" ? PASS_ENTITLEMENTS : PAID_JOB_ENTITLEMENTS;
  return Boolean(entitlements[ENTITLEMENT_KEY_BY_JOB[jobType]]);
}

// The priority processing lane (sold on Pro): priority-lane jobs are
// submitted to the model API the moment they are created and polled first;
// standard-lane jobs advance on their visitor's polls.
export function laneFor(planId) {
  return planId === "pro" || planId === "pro_annual" ? "priority" : "standard";
}
