import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { Faq, PageHero, Sections, type Section } from "@/components/site/PageParts";
import { AccountArea } from "@/components/AccountArea";
import accountJson from "../../content/account.json";

const content = accountJson as unknown as PageContent & { h1?: string; heroText?: string };

// The account page: who you are and what your plan has left, first — the
// AccountArea block is the page's subject, so it sits directly under the h1
// inside the first screen, and the copy explains the rest below it.
export default function AccountPage({ config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <SiteChrome config={config} path="/account/">
      <PageHero title={content.h1 ?? content.title} lead={content.heroText} wide>
        <div className="ac-account-panel">
          <AccountArea />
        </div>
      </PageHero>
      <Sections sections={sections} />
      <Faq items={content.faq} title="Account questions" />
    </SiteChrome>
  );
}
