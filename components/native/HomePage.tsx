import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, Sections, ToolReturn, type Section } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool, { type SamplePhoto } from "./CutoutTool";
import homeJson from "../../content/home.json";

// The home page: the ground truth of the product on the first screen — one
// headline, one sentence, and the tool itself. Everything else waits below.

const content = homeJson as unknown as PageContent & { heroText?: string; summary?: string };

const samples: SamplePhoto[] = [
  { src: "/images/home-hands-crop.png", label: "Hands and a product", credit: "Pexels" },
  { src: "/images/home-marketplace-listing.png", label: "Marketplace listing", credit: "Pexels" },
  { src: "/images/studio-product-shoot.png", label: "Studio product shot", credit: "Pexels" },
];

export default function HomePage({ config }: { route: Route; content: PageContent; config: SiteConfig }) {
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
            {content.heroText ? <p className="ac-lead pg-lead">{inline(content.heroText)}</p> : null}
          </div>
          <CutoutTool t={t} quote={t.toolQuoteFree} samples={samples} id="tool" />
          <p className="pg-hero-note">
            {inline(
              "Full-size, watermark-free PNG, on your device. Need a cleaner edge on hair or glass? [Cloud refine](/pricing/) runs the same photo through a stronger model.",
            )}
          </p>
        </div>
      </section>

      <Sections sections={sections} />

      <Faq items={content.faq} title="Background removal questions" />

      <ToolReturn
        label={t.toolStart}
        hint="Your photo never leaves this device for the free cut."
      />
    </SiteChrome>
  );
}
