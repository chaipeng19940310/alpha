import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, type Section } from "@/components/site/PageParts";
import { ContactForm } from "@/components/site/ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";
import contactJson from "../../content/contact.json";

const content = contactJson as unknown as PageContent & { h1?: string; heroText?: string };

// The contact page: the form is the page's subject, so it sits inside the first
// screen beside a short note on what a useful message carries; the longer copy
// (what we can and cannot help with) reads underneath.
export default function ContactPage({ config, route }: { route: Route; content: PageContent; config: SiteConfig }) {
  const t = uiStringsFor(config.language || "en");
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <SiteChrome config={config} path="/contact/">
      <PageHero title={content.h1 ?? content.title} lead={content.heroText} wide>
        <div className="ac-contact-grid">
          <div className="ac-contact-card">
            <ContactForm language={config.language} />
          </div>
          <aside className="ac-contact-side">
            <p className="ac-contact-side-h">{t.contactSideTitle}</p>
            <ul className="ac-list ac-contact-side-list">
              <li>{t.contactSideFiles}</li>
              <li>{t.contactSideReply}</li>
              <li>{t.contactSideDelete}</li>
            </ul>
          </aside>
        </div>
        {route.lastModified ? (
          <p className="pg-hero-note">
            Last updated <time dateTime={route.lastModified}>{new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(route.lastModified))}</time>
          </p>
        ) : null}
      </PageHero>
      <Sections sections={sections} />
      <Faq items={content.faq} title="Contact questions" />
    </SiteChrome>
  );
}
