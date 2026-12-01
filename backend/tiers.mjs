// AlphaCut's pricing contract, as the plan's pricing stage fixed it
// (.shipsite/plan/pricing.md). The Worker serves /api/pay/plan from these
// constants; the pages render the same numbers from the approved copy and
// lib/costs.ts. Change prices only with a new price, never by editing one.

export const JOB_COSTS = {
  image_background_removal: { credits: 1, per: "job" },
  image_object_removal: { credits: 6, per: "job" },
  video_background_removal: { credits: 6, per: "second", min_seconds: 2 },
  video_object_removal: { credits: 12, per: "second", min_seconds: 2 },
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
//   the minimum: 2 x 6 = 12, 2 x 12 = 24).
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
