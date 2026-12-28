import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, Sections, type Section } from "@/components/site/PageParts";
import whiteBackgroundJson from "../../content/white-background.json";

const content = whiteBackgroundJson as unknown as PageContent;

// A guide page for the existing Backdrop → White option: it teaches the choice,
// it adds no feature and it never changes the tool's default (Transparent).
// The eyebrow renders above the h1 with the hero's own shared classes.
export default function WhiteBackgroundPage({ route, content: pageContent, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const c = pageContent ?? content;
  return (
    <SiteChrome config={config} path="/white-background/">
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
      <Faq items={c.faq} title="White background questions" />
      <div className="ac-wrap pg-return">
        <div className="pg-return-inner">
          <a className="pg-return-hint" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, textDecoration: "underline" }} href="/remove-background-from-gif/">Remove a GIF background frame by frame</a>
          <a className="pg-return-cta" href={c.ctas[0].href}>{c.ctas[0].label}</a>
          <p className="pg-return-hint">
            Need any color instead of white? The <a href="/change-background-color/">change background color guide</a> reuses the same cutout for every color.
          </p>
        </div>
      </div>
    </SiteChrome>
  );
}
