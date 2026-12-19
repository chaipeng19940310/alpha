import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, SectionBlock, type Section } from "@/components/site/PageParts";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool from "./CutoutTool";
import { photoSamples } from "./samples";
import removeLogoJson from "../../content/remove-background-from-logo.json";

const content = removeLogoJson as unknown as PageContent;

// The logo page carries the cutout tool itself, before the worked guidance, so
// a visitor can cut a JPG, PNG or WebP logo here without going back to the home
// page first. The free on-device cut is the whole product on this page. The
// "try-your-own" section closes the page, after the questions.
export default function RemoveBackgroundFromLogoPage({ route, content, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language || "en");
  const sections = (content.sections ?? []) as unknown as Section[];
  const closing = sections.find((section) => section.id === "try-your-own");
  const main = sections.filter((section) => section.id !== "try-your-own").map(section =>
    section.id === "compare-with-a-slider" ? { ...section, anchor: "worked-example" } : section
  );

  return (
    <SiteChrome config={config} path="/remove-background-from-logo/">
      <PageHero
        title={content.h1}
        leadId="the-short-answer"
        lead={content.heroText}
        wide
        note={route.lastModified ? (
          <>
            Last updated <time dateTime={route.lastModified}>{new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(route.lastModified))}</time>
          </>
        ) : null}
      >
        <div id="cut-the-logo-out">
          <CutoutTool t={t} quote={t.toolQuoteFree} samples={photoSamples} id="tool" />
        </div>
      </PageHero>
      <Sections sections={main} />
      <Faq headingAnchor="limits" items={content.faq} title="Logo questions" />
      {closing ? <SectionBlock section={closing} /> : null}
      <div className="ac-wrap pg-return">
        <a className="pg-return-cta" href={content.ctas[0].href}>{content.ctas[0].label}</a>
        <a className="pg-return-cta" href={content.ctas[1].href}>{content.ctas[1].label}</a>
      </div>
    </SiteChrome>
  );
}
