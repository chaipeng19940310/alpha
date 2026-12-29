import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, ToolReturn, type Section } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool from "./CutoutTool";
import videoBackgroundJson from "../../content/video-background-remover.json";

const content = videoBackgroundJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function VideoBackgroundRemoverPage({ config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language || "en");
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <SiteChrome config={config} path="/video-background-remover/">
      <PageHero title={content.h1 ?? content.title} wide>
        <CutoutTool t={t} quote="Full-video removal is unavailable · File stays on this device · No credits charged" mode="video" id="tool" />
        {content.heroText && <p className="ac-lead pg-lead">{inline(content.heroText)}</p>}
      </PageHero>
      <Sections sections={sections} bandFrom={2} />
      <Faq items={content.faq} title="Video background: questions" />
      <ToolReturn label={t.toolVideoChoose} hint="Return to the video tool to check your clip." />
    </SiteChrome>
  );
}
