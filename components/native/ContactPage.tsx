import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { siteConfig } from "../../lib/site-config";
import { inline } from "../site/inline";
import { ContactForm } from "../site/ContactForm";

export default function ContactPage({
  content,
}: {
  content: PageContent;
}): ReactElement {
  const sections = content.sections ?? [];
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/contact/" />
      <main id="main">
        <div className="wrap pagehead">
          <h1>{content.h1}</h1>
          <p className="lede">{inline(content.heroText)}</p>
          <p className="updated">Last updated: <time dateTime="2026-12-01">1 December 2026</time></p>
        </div>
        <div className="wrap contact-grid">
          <ContactForm />
          <article className="prose">
            {sections.map((s) => (
              <section key={s.id} id={s.id}>
                <h2>{s.title}</h2>
                {s.body ? <p>{inline(s.body)}</p> : null}
                {s.items ? (
                  <ul>
                    {s.items.map((it) => (
                      <li key={it.title}>
                        <strong>{it.title}.</strong> {inline(it.body)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </article>
        </div>
        <div className="wrap row-ctas">
          {(content.ctas ?? []).map((c) => (
            <a key={c.href} className="link-quiet" href={c.href}>
              {c.label}
            </a>
          ))}
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
