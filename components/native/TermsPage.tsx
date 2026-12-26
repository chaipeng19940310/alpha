import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { DocBody } from "@/components/site/DocBody";
import termsJson from "../../content/terms.json";

const content = termsJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function TermsPage({ route, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  return (
    <SiteChrome config={config} path="/terms/">
      <DocBody
        content={content}
        lastModified={route.lastModified}
        note="A term that does not fit your use — resale, a team of editors, a client's footage? [Ask first](/contact/); we would rather agree it than surprise you."
      />
    </SiteChrome>
  );
}
