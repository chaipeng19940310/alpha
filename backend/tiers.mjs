// The pricing contract's ladder, in one table the plan endpoint, the checkout,
// the webhook and the cloud route all read: Free runs the cutout on the
// visitor's device and sells nothing; Pro is $6 a month for 18 cloud uses;
// Pro yearly is $60 for the same 18 cloud uses a month; the credit pack is
// $2.99 once for 4 cloud uses that never expire. One cloud use (one image or
// one video job) spends one credit.
//
// Ids are the contract's checkout ids with underscores where the contract has
// hyphens (pro, pro_annual, pack); checkoutIdOf turns them back for the URL.

export const JOB_COSTS = {
  image_background_removal: 1,
  image_object_removal: 1,
  video_background_removal: 1,
  video_object_removal: 1,
};

// What one cloud use buys on a paid plan: the four jobs the tool offers, at one
// credit each, with no per-job difference the pricing page has to explain.
export const ENTITLEMENT_CREDITS = {
  image_transparent_export: 1,
  image_object_removal: 1,
  video_transparent_export: 1,
  video_object_removal: 1,
};

export const PAID_JOB_ENTITLEMENTS = {
  image_background_removal: 1,
  image_object_removal: 1,
  video_background_removal: 1,
  video_object_removal: 1,
};

export const PACK_ENTITLEMENTS = { ...PAID_JOB_ENTITLEMENTS };

export const PLANS = {
  free: {
    label: "Free",
    price_usd: 0,
    credits_per_month: 0,
    signup_credits: 0,
    metered_units_per_month: 0,
  },
  pro: {
    label: "Pro",
    price_usd: 6,
    credits_per_month: 18,
    metered_units_per_month: 18,
    most_popular: true,
  },
  pro_annual: {
    label: "Pro yearly",
    price_usd: 60,
    credits_per_month: 18,
    metered_units_per_month: 18,
    monthly_equivalent_usd: 5,
  },
  pack: {
    label: "Credit pack",
    price_usd: 2.99,
    credits: 4,
    metered_units_per_month: 4,
  },
};

export function checkoutIdOf(planId) {
  return planId === "pro_annual" ? "pro-year" : planId.replace(/_/g, "-");
}

// The visitor-facing price for one plan, exactly as the contract states it.
export function priceLineOf(planId) {
  const tier = PLANS[planId];
  if (!tier || !tier.price_usd) return "Free";
  if (planId === "pack") return `$${tier.price_usd} once`;
  return planId.endsWith("_annual") ? `$${tier.price_usd} a year` : `$${tier.price_usd} a month`;
}
