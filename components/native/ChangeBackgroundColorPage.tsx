import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import Link from "next/link";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, Sections, type Section } from "@/components/site/PageParts";
import changeBackgroundJson from "../../content/change-background-color.json";

const content = changeBackgroundJson as unknown as PageContent;

// A guide page in the white-background family: it teaches the
// cutout-first method for changing a photo's background color. Content
// only — no new tool, sign-in, upload or price. The copy's markdown
// links already point back to the tool and the white background guide.
export default function ChangeBackgroundColorPage({ route, content: pageContent, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const c = pageContent ?? content;
  return (
    <SiteChrome config={config} path="/change-background-color/">
      <section className="ac-hero pg-hero">
        <div className="ac-wrap pg-hero-inner">
          {c.eyebrow ? <p className="ac-eyebrow">{c.eyebrow}</p> : null}
          <h1 className="ac-h1 pg-h1">{c.h1}</h1>
          {c.heroText ? <p className="ac-lead pg-lead">{c.heroText}</p> : null}
          {route.lastModified ? (
            <p className="pg-hero-note">
              Last updated <time dateTime={route.lastModified}>{new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(route.lastModified))}</time>
            </p>
          ) : null}
        </div>
      </section>
      <Sections sections={(c.sections ?? []) as unknown as Section[]} />
      <Faq items={c.faq} title="Changing background color questions" />
      <div className="ac-wrap pg-return">
        <div className="pg-return-inner">
          <p className="pg-return-hint">Working from an iPhone instead? The <Link href="/remove-background-from-photo-on-iphone/">iPhone guide</Link> walks the same cutout through Safari, from the photo album to the transparent PNG in Files.</p>
          <a className="pg-return-cta" href={c.ctas[0].href}>{c.ctas[0].label}</a>
        </div>
      </div>
    </SiteChrome>
  );
}
