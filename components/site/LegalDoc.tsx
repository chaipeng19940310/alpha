import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import { inline } from "./inline";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import { siteConfig } from "../../lib/site-config";

// The four policy pages (privacy, terms, cookies, refunds) share one document
// design: a page head with the policy's own h1 and lede, then the approved
// sections set as centred prose on a single surface card. Each route registers
// its own thin page component; this is their one shared skeleton because the
// four pages are drawn the same way.

type Section = NonNullable<PageContent["sections"]>[number];

export function LegalDoc({
  content,
  current,
}: {
  content: PageContent;
  current: string;
}): ReactElement {
  const sections = content.sections ?? [];
  const faq = content.faq ?? [];
  const ctas = content.ctas ?? [];
  return (
    <>
      <SiteHeader config={siteConfig} currentPath={current} />
      <main id="main">
        <div className="wrap pagehead">
          <h1>{content.h1}</h1>
          <p className="lede">{inline(content.heroText)}</p>
          {ctas.length > 0 && (
            <div className="ctas">
              {ctas.map((c) => (
                <a
                  key={c.href}
                  className={c.primary ? "btn" : "link-quiet"}
                  href={c.href}
                >
                  {c.label}
                </a>
              ))}
            </div>
          )}
        </div>
        <div className="wrap">
          <div className="legal-card">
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
              {faq.length > 0 && (
                <ul className="faq-list">
                  {faq.map((f) => (
                    <li key={f.question}>
                      <details>
                        <summary>{f.question}</summary>
                        <p>{inline(f.answer)}</p>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </div>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
