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
  <aside className="ac-result-offer" aria-label="Cloud refine and plans">
    <p className="ac-result-offer-lead">
      <strong>Hair, fur or glass edges not clean enough?</strong> The cloud refine runs this same photo
      through a stronger model for {cloudCost} {cloudCost === 1 ? "credit" : "credits"}. Pro is{" "}
      {priceLineOf("pro")} for {PLANS.pro.credits_per_month} cloud uses, Pro yearly is{" "}
      {priceLineOf("pro_annual")}, and a pack is {priceLineOf("pack")} for {PLANS.pack.credits} that never
      expire.
    </p>
    <Link className="ss-secondary" href="/pricing/">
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
              {content.h1}
            </h1>
          </div>
          <div className="ss-hero-tool">
            <CutoutTool
              t={t}
              quote={t.toolQuoteFree}
              emptyHint="Free on-device photo cuts · Paid cloud processing for finer edges and video."
              samples={samples}
              resultOffer={resultOffer}
              id="tool"
            />
          </div>
          {content.heroText ? <p className="pg-hero-note">{inline(content.heroText)}</p> : null}
          <p className="pg-hero-note">JPG, PNG or WebP for a photo · MP4, MOV or WebM for a video.</p>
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
            <h2 className="pg-h2" id="white-background">How do I remove a white background without erasing the product?</h2>
            <p className="pg-body">Start with the background remover rather than deleting every white pixel. Choose a photo and run the free cut in your browser. Check the outline before you download, especially where the product blends into the backdrop.</p>
          </div>
          <div className="pg-section-body">
            <ProductDetail />
            <h3>Which parts should stay white?</h3>
            <p className="pg-body">Follow the curve of the earbud shell. The glossy highlights belong to the plastic. Where the cut eats into that curve, brush with <strong>Restore</strong> to bring back the original pixels. Use <strong>Erase</strong> only on leftover backdrop outside the shell or in the gap between earbuds.</p>
            <h3>Try it on your photo</h3>
            <p className="pg-body"><a href="#tool">Choose a photo</a> and make the cut. For a thin white fringe, reduce the brush size under More options and use short strokes. If you cross the edge, select Undo. Keep the background transparent and download the PNG.</p>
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
