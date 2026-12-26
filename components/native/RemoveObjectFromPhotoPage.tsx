import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, ToolReturn, type Section } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool from "./CutoutTool";
import { photoSamples } from "./samples";
import removeObjectJson from "../../content/remove-object-from-photo.json";

const content = removeObjectJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function RemoveObjectFromPhotoPage({ config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language || "en");
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <SiteChrome config={config} path="/remove-object-from-photo/">
      <PageHero title={content.h1 ?? content.title} lead={content.heroText} leadBelow wide>
        <CutoutTool t={t} quote={t.toolQuoteObject} samples={photoSamples} id="tool" />
        <p className="pg-hero-note">
          {inline(
            "Cut the subject out here for free, then use the erase and restore brush under the result to take out what you do not want. Background fill for a hole in the scene runs in [cloud refine](/pricing/).",
          )}
        </p>
      </PageHero>
      <Sections sections={sections} bandFrom={3} />
      <Faq items={content.faq} title="Removing an object: questions" />
      <ToolReturn label={t.toolStart} hint="The brush under the result is where an object goes; start with the photo above." />
    </SiteChrome>
  );
}
