import ProductDetail from "./ProductDetail";
import Link from "next/link";
import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, Sections, ToolReturn, type Section } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool, { type SamplePhoto } from "./CutoutTool";
import FirstCutFlow from "@/components/site/FirstCutFlow";
import { JOB_COSTS, PLANS, priceLineOf } from "../../backend/tiers.mjs";
import homeJson from "../../content/home.json";

// The home page: the ground truth of the product on the first screen — one
// headline, one sentence, and the tool itself. Everything else waits below.

const content = homeJson as unknown as PageContent & { heroText?: string; summary?: string };

const samples: SamplePhoto[] = [
  { src: "/images/home-hands-crop.png", label: "Hands and a product", credit: "Pexels" },
  { src: "/images/home-marketplace-listing.png", label: "Marketplace listing", credit: "Pexels" },
  { src: "/images/studio-product-shoot.png", label: "Studio product shot", credit: "Pexels" },
];

// The result moment's one offer: the free cut has already given the visitor the
// file, so the only thing worth saying here is what the cloud route costs and
// where the plans are. Every number comes from the plan table the checkout
// charges with (backend/tiers.mjs) — none is typed on this page.
const cloudCost = JOB_COSTS.image_background_removal ?? 1;

const resultOffer = (
  <aside className="ac-result-offer" aria-label="Cloud refine and plans"
    data-shipsite-paywall="true" data-shipsite-moment="result" data-offer-reason="quality" data-shipsite-offer="cloud-refine">
    <p className="ac-result-offer-lead">
      <strong>Hair, fur or glass edges not clean enough?</strong> The cloud refine runs this same photo
      through a stronger model for {cloudCost} {cloudCost === 1 ? "credit" : "credits"}. Pro is{" "}
      {priceLineOf("pro")} for {PLANS.pro.credits_per_month} cloud uses, Pro yearly is{" "}
      {priceLineOf("pro_annual")}, and a pack is {priceLineOf("pack")} for {PLANS.pack.credits} that never
      expire.
    </p>
    <Link className="ss-secondary" href="/pricing/" data-shipsite-cta data-shipsite-moment="result" data-shipsite-offer="cloud-refine">
      See plans and cloud uses
    </Link>
  </aside>
);

export default function HomePage({ config, route }: { route: Route; content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language || "en");
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <SiteChrome config={config} path="/">
      <section className="ac-hero pg-hero" aria-labelledby="home-h1">
        <div className="ac-wrap">
          <div className="pg-hero-copy">
            <h1 className="ac-h1 pg-h1" id="home-h1">
              {/* #tool, not #home-upload: the file input is visually hidden, so an anchor to it
                  cannot scroll anywhere and the headline click reads as dead. */}
              <a href="#tool">{content.h1}</a>
            </h1>
          </div>
          <p className="pg-hero-note"><strong>Photos only for background removal.</strong> Video background removal and transparent video export are unavailable.</p>
          <div className="ss-hero-tool">
            <CutoutTool
              t={t}
              quote={t.toolQuoteFree}
              emptyHint="Free photo background removal · Transparent PNG"
              samples={samples}
              resultOffer={resultOffer}
              id="tool"
              inputId="home-upload"
            />
          </div>
          {content.heroText ? <p className="pg-hero-note">{inline(content.heroText)}</p> : null}

          {route.lastModified ? (
            <p className="pg-hero-note">
              Last updated <time dateTime={route.lastModified}>{new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(route.lastModified))}</time>
            </p>
          ) : null}
        </div>
      </section>

      <section className="pg-section" aria-labelledby="white-background">
        <div className="ac-wrap pg-section-inner">
          <div className="pg-section-head">
            <h2 className="pg-h2" id="white-background">How do I remove a white background without losing a white product?</h2>
            <p className="pg-body">A background remover uses opacity to separate the subject from the background: white pixels aren’t necessarily transparent.</p>
            <p className="pg-body"><a href="#tool">Choose a photo</a> and select <strong>{t.toolStart}</strong>. Set Backdrop to <strong>Transparent</strong> and download the PNG.</p>
          </div>
          <div className="pg-section-body">
            <ProductDetail />
            <h3>White fringe or missing edge?</h3>
            <p className="pg-body">Open <strong>More options</strong> and use a small brush under <strong>Fix the edges</strong>.</p>
            <p className="pg-body"><strong>Erase</strong> a white rim outside the shell or leftover backdrop in the gap between the earbuds. Work in short strokes so you can undo one if you cross the outline.</p>
            <p className="pg-body"><strong>Restore</strong> where dark gray cuts into the curve of the earbud. Brush just inside the original outline to bring back the missing plastic.</p>
            <h3>Check the downloaded PNG on a dark background</h3>
            <p className="pg-body">Place the PNG over a dark layer in your editor at 100% zoom. Look for a halo in the gap or a notch in the shell, then touch up any missed edges and download again.</p>
          </div>
        </div>
      </section>

      <Sections sections={sections} />

      <Faq items={content.faq} title="Background removal questions" mid={<FirstCutFlow />} />

      <ToolReturn
        label={t.toolStart}
        hint="Your photo never leaves this device for the free cut."
      />
    </SiteChrome>
  );
}
