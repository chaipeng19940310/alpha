import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, ToolReturn, type Section } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool from "./CutoutTool";
import { photoSamples } from "./samples";
import removeObjectVideoJson from "../../content/remove-object-from-video.json";

const content = removeObjectVideoJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function RemoveObjectFromVideoPage({ config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language || "en");
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <SiteChrome config={config} path="/remove-object-from-video/">
      <PageHero title={content.h1 ?? content.title} lead={content.heroText} leadBelow wide>
        <CutoutTool t={t} quote={t.toolQuoteVideo} samples={photoSamples} id="tool" />
        <p className="pg-hero-note">
          {inline(
            "Try the matte on one frame here for free; a scene-wide object removal runs in [cloud refine](/pricing/) at 4 credits per video, and a failed job costs nothing.",
          )}
        </p>
      </PageHero>
      <Sections sections={sections} bandFrom={2} />
      <Faq items={content.faq} title="Removing an object from video: questions" />
      <ToolReturn label={t.toolStart} hint="Start with a frame above; the clip follows once the matte looks right." />
    </SiteChrome>
  );
}
