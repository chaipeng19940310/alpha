import LogoProof from "./LogoProof";
import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, SectionBlock, type Section } from "@/components/site/PageParts";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool from "./CutoutTool";
import Link from "next/link";
const logoSamples = [{ src: "/logo/Eco-Shop_Logo.jpg", label: "Eco-Shop logo", credit: "Stella Soon" }];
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
  const main = sections.filter(section => section !== closing);

  return (
    <SiteChrome config={config} path="/remove-background-from-logo/">
      <PageHero
        title={content.h1}
        leadId="the-short-answer"
        lead={content.heroText}
        leadBelow
        wide
        note={route.lastModified ? (
          <>Last updated <time dateTime={route.lastModified}>
            {new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(route.lastModified))}
          </time></>
        ) : undefined}
      >
        <div id="cut-the-logo-out">
          <CutoutTool t={t} quote={t.toolQuoteFree} samples={logoSamples} id="tool" />
        </div>
      </PageHero>
      {main.map(section => section.id === "worked-example" ? (
        <section key={section.id} id="worked-example" className="pg-section"><h2 className="pg-h2">{section.title}</h2><p className="pg-body">We ran the Eco-Shop JPG through the default on-device cut, downloaded the transparent PNG at 4800 × 1396 and reopened it. This is the first pass, without brush repairs or cloud refinement. Judge your own first pass the same way, at 100% zoom: clean edges and open counters mean you can download and ship as it is; a filled counter, a broken hairline or a fringe of the old background color means one of the short fixes in the next sections, a couple of minutes each.</p><LogoProof /></section>
      ) : <SectionBlock key={section.id} section={section} />)}
      <Faq headingAnchor="limits" items={content.faq} title="Logo questions" />
      {closing ? <SectionBlock section={closing} /> : null}
      <div className="ac-wrap pg-return">
        <p className="pg-return-hint pg-return-note">
          Need a JPEG or an opaque layout instead? <Link href="/remove-alpha-channel/">Learn how to remove an alpha channel</Link>{" "}
          and flatten the logo onto a solid background.
        </p>
        <div className="pg-return-inner">
          <a className="pg-return-hint" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, textDecoration: "underline" }} href="/remove-background-from-gif/">Remove a GIF background frame by frame</a>
          <p className="pg-return-hint">Cutting a handwritten signature instead of a logo? The <Link href="/remove-background-from-signature/">signature background remover</Link> presets this same tool for thin strokes, dots and open letter loops.</p>
          <a className="pg-return-cta" href="#tool">{t.logoReturn}</a>
        </div>
      </div>
    </SiteChrome>
  );
}
