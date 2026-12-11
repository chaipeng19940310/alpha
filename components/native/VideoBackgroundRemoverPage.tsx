import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, ToolReturn, type Section } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool from "./CutoutTool";
import { photoSamples } from "./samples";
import videoBackgroundJson from "../../content/video-background-remover.json";

const content = videoBackgroundJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function VideoBackgroundRemoverPage({ config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language || "en");
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <SiteChrome config={config} path="/video-background-remover/">
      <PageHero title={content.h1 ?? content.title} lead={content.heroText} wide>
        <CutoutTool t={t} quote={t.toolQuoteVideo} samples={photoSamples} id="tool" />
        <p className="pg-hero-note">
          {inline(
            "The free cut above tests the matte on a single frame, on your device. A whole video is matted frame by frame in [cloud refine](/pricing/), 4 credits per video.",
          )}
        </p>
      </PageHero>
      <Sections sections={sections} bandFrom={2} />
      <Faq items={content.faq} title="Video background: questions" />
      <ToolReturn label={t.toolStart} hint="Test the matte on a frame above, then send the clip through cloud refine." />
    </SiteChrome>
  );
}
