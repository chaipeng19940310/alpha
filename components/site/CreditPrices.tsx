import Link from "next/link";
import { JOB_COSTS, PLANS, priceLineOf } from "../../backend/tiers.mjs";

// The free allowance and the per-task price, read from the plan table the
// checkout charges with (backend/tiers.mjs): no price is typed on this page, so
// the landing page cannot drift from what a buyer is actually billed.

const JOB_LABEL: Record<string, string> = {
  image_background_removal: "Photo, background removed in the cloud",
  image_object_removal: "Photo, object removed and background filled",
  video_background_removal: "Video, background removed",
  video_object_removal: "Video, object removed and background filled",
};

const TRACK_STEPS = ["free", "pro", "pro_annual", "pack"];

function usd(value: number): string {
  return `$${value % 1 === 0 ? value.toFixed(0) : value.toFixed(2)}`;
}

function perJob(price: number, jobs: number): string {
  if (!jobs) return "—";
  const each = price / jobs;
  return `$${each < 0.1 ? each.toFixed(3) : each.toFixed(2)}`;
}

function jobsOf(planId: string): number {
  const tier = PLANS[planId];
  if (!tier) return 0;
  return tier.credits ?? tier.credits_per_month ?? 0;
}

export function CreditPrices() {
  const jobRows = Object.entries(JOB_COSTS);
  // The plan contract's sign-up grant: read from the same table the checkout
  // charges with, so the sentence cannot promise credits the site never gives.
  const signupCredits = PLANS.free.signup_credits ?? 0;
  return (
    <div className="ac-credit-prices">
      <div className="ac-table-wrap pg-table">
        <table className="ac-table">
          <caption>What a job costs, per task</caption>
          <thead>
            <tr>
              <th scope="col">Task</th>
              <th scope="col">Credits</th>
            </tr>
          </thead>
          <tbody>
            {jobRows.map(([job, cost]) => (
              <tr key={job}>
                <th scope="row">{JOB_LABEL[job] ?? job}</th>
                <td>{cost === 1 ? "1 credit" : `${cost} credits`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="ac-table-wrap pg-table">
        <table className="ac-table">
          <caption>Free credits and the paid plans</caption>
          <thead>
            <tr>
              <th scope="col">Plan</th>
              <th scope="col">Price</th>
              <th scope="col">Cloud jobs</th>
              <th scope="col">Cost per job</th>
            </tr>
          </thead>
          <tbody>
            {TRACK_STEPS.filter((planId) => PLANS[planId]).map((planId) => {
              const tier = PLANS[planId];
              const jobs = jobsOf(planId);
              const price = tier.price_usd ?? 0;
              const jobsLabel =
                planId === "pack" ? `${jobs} once, never expire` : planId === "free" ? "0 — the free cut runs on your device" : `${jobs} a month`;
              return (
                <tr key={planId}>
                  <th scope="row">
                    {tier.label}
                    {tier.most_popular ? " (the one most people take)" : ""}
                  </th>
                  <td>{price ? priceLineOf(planId) : "Free, no account"}</td>
                  <td>{jobsLabel}</td>
                  <td>{jobs ? perJob(price, jobs) : "0 credits spent"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="ac-credit-note">
        {signupCredits > 0
          ? `A new account starts with ${signupCredits} free sign-up ${signupCredits === 1 ? "credit" : "credits"}, spendable on cloud jobs.`
          : "A new account starts with no sign-up credits: the free cut itself costs nothing and runs on your device, and a plan or a pack is what pays for cloud jobs."}{" "}
        A failed job returns its credit automatically, and the quote is on the button before the job starts.{" "}
        <Link href="/pricing/">See the plans and what each one includes</Link>.
      </p>
    </div>
  );
}

export default CreditPrices;
