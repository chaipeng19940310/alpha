import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, ToolReturn, type Section } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool from "./CutoutTool";
import { photoSamples } from "./samples";
import transparentPngJson from "../../content/transparent-png.json";

const content = transparentPngJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function TransparentPngPage({ config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language || "en");
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <SiteChrome config={config} path="/transparent-png/">
      <PageHero title={content.h1 ?? content.title} lead={content.heroText} wide>
        <CutoutTool t={t} quote={t.toolQuoteFree} samples={photoSamples} id="tool" />
        <p className="pg-hero-note">
          {inline(
            "A real PNG with an alpha channel, written at your photo's own pixel size. Glass and fine hair come out clean in [cloud refine](/pricing/); the free cut keeps them rough.",
          )}
        </p>
      </PageHero>
      <Sections sections={sections} bandFrom={2} />
      <Faq items={content.faq} title="Transparent PNG questions" />
      <ToolReturn label={t.toolStart} hint="Drop a photo above and the PNG is yours to download." />
    </SiteChrome>
  );
}
