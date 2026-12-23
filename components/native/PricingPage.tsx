import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, SectionBlock, type Section, type SectionItem } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import pricingJson from "../../content/pricing.json";

// Pricing: four cards side by side, the numbers buyers pay today, one button
// per paid plan straight to that plan's checkout, the comparison table under
// them and the FAQ last. The copy is content/pricing.json, kept in its order.

type Cta = { label: string; href: string; primary?: boolean; action?: string; product?: string };

const raw = pricingJson as unknown as PageContent & { h1?: string; heroText?: string; ctas?: Cta[] };
const sections = (raw.sections ?? []) as unknown as Section[];
const ctas = raw.ctas ?? [];

const PRODUCT_BY_CARD = ["", "pro", "pro-annual", "pack"];

function ctaFor(product: string): Cta | undefined {
  return ctas.find((cta) => cta.product === product);
}

/** "Pro" → "$6" big, "a month · 18 cloud uses…" small: the price leads the card. */
function splitPrice(body: string): { price: string; rest: string } {
  const at = body.indexOf(" · ");
  if (at === -1) return { price: "", rest: body };
  return { price: body.slice(0, at), rest: body.slice(at + 3) };
}

function PlanCards({ items }: { items: SectionItem[] }) {
  return (
    <div className="ac-plans">
      {items.map((item, index) => {
        if (typeof item === "string") return null;
        const product = PRODUCT_BY_CARD[index] ?? "";
        const cta = product ? ctaFor(product) : undefined;
        const { price, rest } = splitPrice(item.body ?? "");
        const free = index === 0;
        return (
          <article className={`ac-plan${index === 1 ? " ac-plan-lead" : ""}`} key={index}
            data-shipsite-paywall={cta ? true : undefined}
            data-shipsite-moment={cta ? "page" : undefined}
            data-shipsite-offer={cta ? product : undefined}>
            <h3 className="ac-plan-name">{item.title}</h3>
            {price ? <p className="ac-plan-price">{price}</p> : null}
            <p className="ac-plan-body">{inline(rest)}</p>
            {cta ? (
              <a
                className={index === 1 ? "ss-primary ac-plan-cta" : "ac-plan-cta ac-plan-cta-quiet"}
                href={`/api/pay/checkout?plan=${product}`}
                data-shipsite-checkout
                data-product={product}
                data-shipsite-cta
                data-shipsite-moment="page"
                data-shipsite-offer={product}
              >
                {cta.label}
              </a>
            ) : null}
            {free ? (
              <a className="ac-plan-cta ac-plan-cta-quiet" href="/">
                <span aria-hidden="true">←</span>{" "}
                {ctas.find((c) => !c.product)?.label ?? "Back to background remover"}
              </a>
            ) : null}
          </article>
        );
      })}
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
            <div className="ac-wrap pg-section-inner">
              <div className="pg-section-head">
                <h2 className="pg-h2" id="plans-h">
                  {section.title}
                </h2>
              </div>
              <div className="pg-section-body">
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
      <Faq items={raw.faq} title="Pricing questions" />
    </SiteChrome>
  );
}
