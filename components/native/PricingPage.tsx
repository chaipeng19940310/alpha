import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, SectionBlock, type Section, type SectionItem } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import { PlanColumns, type PlanOption } from "@/components/native/PlanColumns";
import pricingJson from "../../content/pricing.json";

// Pricing: the Free card, then the sold plans as columns — the subscription
// sizes and the one-time pack as a vertical list of selectable rows each
// (data-shipsite-plan-option), one buy button per column for the row picked —
// the comparison table under them and the FAQ last. The copy is
// content/pricing.json, kept in its order.

type Cta = { label: string; href: string; primary?: boolean; action?: string; product?: string };

type PlanItemJson = { title: string; body?: string; options?: PlanOption[] };

const raw = pricingJson as unknown as PageContent & { h1?: string; heroText?: string; ctas?: Cta[] };
const sections = (raw.sections ?? []) as unknown as Section[];
const ctas = raw.ctas ?? [];

/** "$0 · Use the whole tool…" → "$0" big, the rest small: the price leads the card. */
function splitPrice(body: string): { price: string; rest: string } {
  const at = body.indexOf(" · ");
  if (at === -1) return { price: "", rest: body };
  return { price: body.slice(0, at), rest: body.slice(at + 3) };
}

function PlanCards({ items }: { items: SectionItem[] }) {
  const buyLabels: Record<string, string> = {};
  for (const cta of ctas) {
    if (cta.product) buyLabels[cta.product] = cta.label;
  }
  const freeLabel = ctas.find((cta) => !cta.product)?.label ?? "Back to background remover";

  const planItems = items as unknown as PlanItemJson[];
  const free = planItems.find((item) => item.body && !item.options);
  const columns = planItems
    .filter((item) => item.options && item.options.length > 0)
    .map((item) => ({ title: item.title, options: item.options as PlanOption[] }));

  const { price, rest } = splitPrice(free?.body ?? "");
  return (
    <div className="ss-stack">
      {free ? (
        <article className="ac-plan" key="free">
          <div className="ss-grid">
            <div className="ss-stack">
              <h3 className="ac-plan-name">{free.title}</h3>
              {price ? <p className="ac-plan-price">{price}</p> : null}
            </div>
            <div className="ss-stack">
              <p className="ac-plan-body">{inline(rest)}</p>
              <div className="ac-plan-cta">
                <a className="ac-quiet-cta" href="/">
                  <span aria-hidden="true">←</span> {freeLabel}
                </a>
              </div>
            </div>
          </div>
        </article>
      ) : null}
      <div className="ss-plans">
        <PlanColumns columns={columns} buyLabels={buyLabels} />
      </div>
    </div>
  );
}

export default function PricingPage({ route, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const lastModified = route.lastModified;
  return (
    <SiteChrome config={config} path="/pricing/">
      <PageHero
        title={raw.h1 ?? raw.title}
        lead={raw.heroText}
        wide
        note={lastModified ? (
          <>
            Last updated <time dateTime={lastModified}>
              {new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(lastModified))}
            </time>
            {" · "}
            <a href="#plans">See the plans</a>
          </>
        ) : (
          <a href="#plans">See the plans</a>
        )}
      />
      {sections.map((section) =>
        section.id === "plans" ? (
          <section className="pg-section" id="plans" key="plans" aria-labelledby="plans-h">
            <div className="ac-wrap ss-stack">
              <div className="pg-section-head">
                <h2 className="pg-h2" id="plans-h">
                  {section.title}
                </h2>
              </div>
              <div className="ss-stack">
                {section.body ? <p className="ac-p">{inline(section.body)}</p> : null}
                <PlanCards items={section.items ?? []} />
                <p className="ac-manage-line">
                  <a className="ac-plan-cta ac-plan-cta-quiet" href="/api/pay/portal" data-shipsite-billing-portal="true">
                    Manage or cancel a subscription
                  </a>{" "}
                  <span>
                    Signed in with the email you bought with; a monthly or yearly plan can be changed or cancelled
                    there, and sign-in is asked for if you are not.
                  </span>
                </p>
              </div>
            </div>
          </section>
        ) : (
          <SectionBlock key={section.id} section={section} />
        ),
      )}
      <Faq id="pricing-questions" items={raw.faq} title="Pricing questions" />
    </SiteChrome>
  );
}
