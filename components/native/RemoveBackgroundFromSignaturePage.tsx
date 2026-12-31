import Link from "next/link";
import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, SectionBlock, type Section } from "@/components/site/PageParts";
import { uiStringsFor } from "@/lib/ui-strings";
import CutoutTool from "./CutoutTool";
import removeSignatureJson from "../../content/remove-background-from-signature.json";

const content = removeSignatureJson as unknown as PageContent;

// The sample this page was built from: the drawn pseudonym the worked example
// judges, preloaded so "try the sample" runs the same job the copy describes.
const signatureSamples = [{ src: "/signature/signature-photo.jpg", label: "Handwritten signature on paper", credit: "Drawn for this page" }];

// The signature page is the logo page's sibling: same tool, same chrome, with
// the worked example's proof rendered under the section that introduces it.
// The closing "use-your-own" section comes back after the questions, as on the
// logo page, and points logo readers the other way in its own copy.
export default function RemoveBackgroundFromSignaturePage({ route, content, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language || "en");
  const sections = (content.sections ?? []) as unknown as Section[];
  const closing = sections.find((section) => section.id === "use-your-own");
  const worked = sections.find((section) => section.id === "worked-example");
  const workedSection = worked ? ({ ...worked, component: "signature-proof" } as Section) : undefined;
  const main = sections.filter((section) => section !== closing && section !== worked);

  return (
    <SiteChrome config={config} path="/remove-background-from-signature/">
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
        <div id="cut-the-signature-out">
          <CutoutTool t={t} quote={t.toolQuoteFree} samples={signatureSamples} id="tool" demoSample />
        </div>
      </PageHero>
      {workedSection ? <SectionBlock section={workedSection} /> : null}
      {main.map(section => <SectionBlock key={section.id} section={section} />)}
      <Faq items={content.faq} title="Signature questions" />
      {closing ? <SectionBlock section={closing} /> : null}
      <div className="ac-wrap pg-return">
        <p className="pg-return-hint pg-return-note">
          Exporting for a print or layout that rejects transparency?{" "}
          <Link href="/remove-alpha-channel/">See how to remove an alpha channel</Link> to flatten the signature for JPEG.
        </p>
        <a className="pg-return-cta" href={content.ctas[0].href}>{content.ctas[0].label}</a>
      </div>
    </SiteChrome>
  );
}
