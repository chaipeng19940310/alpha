import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, type Section } from "@/components/site/PageParts";
import removeLogoJson from "../../content/remove-background-from-logo.json";

const content = removeLogoJson as unknown as PageContent;

export default function RemoveBackgroundFromLogoPage({ route, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <SiteChrome config={config} path="/remove-background-from-logo/">
      <PageHero
        title={content.h1}
        lead={content.heroText}
        note={route.lastModified ? (
          <>
            Last updated <time dateTime={route.lastModified}>{new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(route.lastModified))}</time>
          </>
        ) : null}
      />
      <Sections sections={sections} />
      <Faq items={content.faq} title="Removing a logo background: questions" />
      <div className="ac-wrap pg-return">
        <a className="pg-return-cta" href={content.ctas[0].href}>{content.ctas[0].label}</a>
        <a className="pg-return-cta" href={content.ctas[1].href}>{content.ctas[1].label}</a>
      </div>
    </SiteChrome>
  );
}
