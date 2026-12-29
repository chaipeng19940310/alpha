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
        <CutoutTool mode="video" t={t} quote={t.toolQuoteVideo} samples={[]} id="tool" />
        <p className="pg-hero-note">Full-video object removal is currently unavailable. No video is uploaded or charged.</p>
      </PageHero>
      <Sections sections={sections} bandFrom={2} />
      <Faq items={content.faq} title="Removing an object from video: questions" />
      <ToolReturn label={t.toolVideoChoose} hint="Return to video selection." />
    </SiteChrome>
  );
}
