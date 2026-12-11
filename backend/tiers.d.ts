// Types for the pricing contract table (backend/tiers.mjs), so the static build
// can read the same numbers the checkout charges with instead of copying them.

export type PlanTier = {
  label: string;
  price_usd?: number;
  credits?: number;
  credits_per_month?: number;
  signup_credits?: number;
  metered_units_per_month?: number;
  monthly_equivalent_usd?: number;
  most_popular?: boolean;
};

export declare const JOB_COSTS: Record<string, number>;
export declare const ENTITLEMENT_CREDITS: Record<string, number>;
export declare const PAID_JOB_ENTITLEMENTS: Record<string, number>;
export declare const PACK_ENTITLEMENTS: Record<string, number>;
export declare const PLANS: Record<string, PlanTier>;
export declare function checkoutIdOf(planId: string): string;
export declare function priceLineOf(planId: string): string;
