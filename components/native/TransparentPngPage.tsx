import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, type Section } from "@/components/site/PageParts";
import transparentPngJson from "../../content/transparent-png.json";

const content = transparentPngJson;

export default function TransparentPngPage({ config }: { route: Route; content: PageContent; config: SiteConfig }) {
  return (
    <SiteChrome config={config} path="/transparent-png/">
      <PageHero title={content.h1} lead={content.heroText}>
        <figure className="png-proof" data-png-proof>
          <div className="ss-switcher png-proof-pair">
            {(["light", "dark"] as const).map((surface) => (
              <div key={surface} className={`png-proof-panel png-proof-${surface}`}>
                {/* Both panels intentionally load the original exported PNG bytes. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img style={{backgroundColor: surface === "light" ? "#fff" : "#192534",display:"block"}} src="/images/transparent-png-export.png" alt={`The same cutout on a ${surface} background`} />
                <span>{surface === "light" ? "Light background" : "Dark background"}</span>
              </div>
            ))}
          </div>
          <figcaption>Look through the handle. The background shows through the opening, while the cup stays the same color.</figcaption>
        </figure>
      </PageHero>
      <Sections sections={content.sections as Section[]} />
      <Faq items={content.faq} title="Transparent PNG questions" />
      <div className="ac-wrap pg-return">
        <a className="pg-return-cta" href={content.ctas[0].href}>{content.ctas[0].label}</a>
      </div>
    </SiteChrome>
  );
}
