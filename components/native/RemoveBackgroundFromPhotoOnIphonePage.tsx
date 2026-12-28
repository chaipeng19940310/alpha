import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, Sections, type Section } from "@/components/site/PageParts";
import { inline } from "@/components/site/inline";
import iphoneJson from "../../content/remove-background-from-photo-on-iphone.json";

const content = iphoneJson as unknown as PageContent;

// A guide page in the white-background family: it walks an iPhone owner
// through removing a photo background in Safari and finding the transparent
// PNG in Files. Content only — no new tool, sign-in, upload or price. The
// copy's markdown links already point back to the home tool and, in the FAQ,
// to the change-background-color guide.
export default function RemoveBackgroundFromPhotoOnIphonePage({ route, content: pageContent, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const c = pageContent ?? content;
  return (
    <SiteChrome config={config} path="/remove-background-from-photo-on-iphone/">
      <section className="ac-hero pg-hero">
        <div className="ac-wrap pg-hero-inner">
          {c.eyebrow ? <p className="ac-eyebrow">{c.eyebrow}</p> : null}
          <h1 className="ac-h1 pg-h1">{c.h1}</h1>
          {c.heroText ? <p className="ac-lead pg-lead">{inline(c.heroText)}</p> : null}
          {route.lastModified ? (
            <p className="pg-hero-note">
              Last updated <time dateTime={route.lastModified}>{new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(route.lastModified))}</time>
            </p>
          ) : null}
        </div>
      </section>
      <Sections sections={(c.sections ?? []) as unknown as Section[]} />
      <Faq items={c.faq} title="iPhone questions" />
      <div className="ac-wrap pg-return">
        <div className="pg-return-inner">
          <a className="pg-return-cta" href={c.ctas[0].href}>{c.ctas[0].label}</a>
        </div>
      </div>
    </SiteChrome>
  );
}
