import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import { SiteHeader, SiteFooter } from "../site/SiteChrome.tsx";
import { siteConfig } from "../../lib/site-config";
import { inline } from "../site/inline.tsx";
import { AccountPanel } from "../site/AccountPanel.tsx";
import { SignedInLede } from "../site/SignedInLede.tsx";
import PaymentStatus from "../site/PaymentStatus.tsx";

export default function AccountPage({
  content,
}: {
  content: PageContent;
}): ReactElement {
  const sections = content.sections ?? [];
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/account/" />
      <main id="main">
        <div className="wrap pagehead">
          <PaymentStatus />
          <h1>{content.h1}</h1>
          <SignedInLede mode="account" signedOut={content.heroText} className="lede" />
        </div>
        <div className="wrap">
          <AccountPanel />
        </div>
        {sections.map((s) => (
          <section className="block wrap" key={s.id} id={s.id}>
            <h2>{s.title}</h2>
            {s.body ? <p className="sub">{inline(s.body)}</p> : null}
            {s.items ? (
              <div className="prose">
                {s.items.map((it) => (
                  <div key={it.title}>
                    <h3>{it.title}</h3>
                    <p>{inline(it.body)}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ))}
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
