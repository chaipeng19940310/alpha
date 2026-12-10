import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { RelatedTools } from "../site/RelatedTools";
import { siteConfig } from "../../lib/site-config";
import { inline } from "../site/inline";
import { PlansArea, type PlanCard } from "../site/PlansArea";
import { uiStringsFor } from "../../lib/ui-strings";

const pui = uiStringsFor("en");

// Sentences of an approved item body become the card's short list, word for
// word — never paraphrased.
function sentences(body?: string): string[] {
  return (body ?? "")
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function Table({
  t,
}: {
  t: NonNullable<NonNullable<PageContent["sections"]>[number]["table"]>;
}) {
  return (
    <>
      <table className="restack" aria-label={t.caption}>
        {t.caption ? <caption>{t.caption}</caption> : null}
        <thead>
          <tr>
            {t.columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r, i) => (
            <tr key={i} className={r.status ? `st-${r.status}` : undefined}>
              {r.cells.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {c}
                  </th>
                ) : (
                  <td key={j} data-label={t.columns[j]}>{inline(c)}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {t.lastCheckedAt ? (
        <p className="updated">
          Facts checked{" "}
          <time dateTime={t.lastCheckedAt}>{t.lastCheckedAt}</time>
        </p>
      ) : null}
    </>
  );
}

export default function PricingPage({
  content,
}: {
  content: PageContent;
}): ReactElement {
  const sections = content.sections ?? [];
  const plans = sections.find((s) => s.id === "plans");
  const comparison = sections.find((s) => s.id === "comparison");
  const faqSection = sections.find((s) => s.id === "faq");
  const items = plans?.items ?? [];
  const pick = (i: number) => {
    const title = items[i]?.title ?? "";
    const dash = title.split("–");
    return {
      name: (dash[0] ?? title).trim(),
      forLine: dash.slice(1).join("–").trim(),
      body: items[i]?.body ?? "",
    };
  };
  const free = pick(0);
  const starter = pick(1);
  const starterY = pick(2);
  const pro = pick(3);
  const proY = pick(4);
  const pass = pick(5);

  const monthly: PlanCard[] = [
    {
      name: free.name,
      forLine: free.forLine,
      price: "$0",
      features: sentences(free.body),
      free: true,
      ctaLabel: "Start free",
      ctaHref: "/",
    },
    {
      name: starter.name,
      forLine: starter.forLine,
      price: "$1.49",
      was: "$9",
      per: "for the first month",
      then: "then $9/month",
      features: sentences(starter.body),
      popular: true,
      product: "starter",
      ctaLabel: "Get Starter — $1.49 first month",
      ctaMoment: "pricing",
      ctaOffer: "starter-intro",
    },
    {
      name: pro.name,
      forLine: pro.forLine,
      price: "$24",
      per: "per month",
      features: sentences(pro.body),
      product: "pro",
      // Comparison only: the entry offer leads, Pro never outshouts it.
      comparison: true,
      save: "save $48/yr",
      entryLead:
        "New here? Starter is $1.49 for the first month, then $9/month — 200 credits a month, against the 30 the free plan gives.",
      ctaLabel: "Get Pro",
      ctaMoment: "pricing",
    },
  ];
  const yearly: PlanCard[] = [
    {
      name: free.name,
      forLine: free.forLine,
      price: "$0",
      features: sentences(free.body),
      free: true,
      ctaLabel: "Start free",
      ctaHref: "/",
    },
    {
      name: starterY.name,
      forLine: starterY.forLine,
      price: "$7.50",
      per: "per month",
      was: "$9",
      save: "save 17% — two months free",
      billed: "billed $90 a year",
      features: sentences(starterY.body),
      product: "starter-annual",
      entryLead:
        "Monthly first? Starter is $1.49 for the first month, then $9/month — the same 200 credits a month.",
      ctaLabel: "Get Starter yearly",
      ctaMoment: "pricing",
    },
    {
      name: proY.name,
      forLine: proY.forLine,
      price: "$20",
      per: "per month",
      was: "$24",
      save: "save $48 a year vs monthly",
      billed: "billed $240 a year",
      features: sentences(proY.body),
      product: "pro-annual",
      entryLead:
        "New here? Starter is $1.49 for the first month, then $9/month — 200 credits a month, against the 30 the free plan gives.",
      ctaLabel: "Get Pro yearly",
      ctaMoment: "pricing",
    },
  ];

  const creditPass: PlanCard = {
    name: pass.name,
    forLine: pass.forLine,
    price: "$19",
    per: "one-time · 500 credits · 31 days",
    features: sentences(pass.body),
    product: "pass-500",
    comparison: true,
    entryLead:
      "Cheapest start: Starter is $1.49 for the first month, then $9/month for 200 credits a month — this pass is 500 credits once, against the 30 free credits a month.",
    ctaLabel: pui.passCta,
    ctaMoment: "pricing",
  };

  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/pricing/" />
      <main id="main">
        <div className="wrap pagehead">
          <h1>{content.h1}</h1>
          <p className="lede">{inline(content.heroText)}</p>
          <p className="updated">Last updated: <time dateTime="2026-12-01">1 December 2026</time></p>
        </div>
        <section className="wrap" id="plans">
          <h2>{plans?.title}</h2>
          {plans?.body ? <p className="sub">{inline(plans.body)}</p> : null}
          <PlansArea monthly={[...monthly, creditPass]} yearly={[...yearly, creditPass]} />
          <p className="portal-line">
            <a href="/api/pay/portal" data-shipsite-billing-portal="true">
              Billing portal
            </a>{" "}
            — manage or cancel your plan and payment method any time.
          </p>
        </section>
        <RelatedTools />
        {comparison?.table ? (
          <section className="wrap" id="comparison">
            <h2>{comparison.title}</h2>
            {comparison.body ? (
              <p className="sub">{inline(comparison.body)}</p>
            ) : null}
            <Table t={comparison.table} />
          </section>
        ) : null}
        {faqSection ? (
          <section className="wrap" id="faq">
            <h2>{faqSection.title}</h2>
            {faqSection.body ? (
              <p className="sub">{inline(faqSection.body)}</p>
            ) : null}
            <ul className="faq-list">
              {(content.faq ?? []).map((f) => (
                <li key={f.question}>
                  <details>
                    <summary>{f.question}</summary>
                    <p>{inline(f.answer)}</p>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
