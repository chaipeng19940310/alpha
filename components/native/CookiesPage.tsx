import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { DocBody } from "@/components/site/DocBody";
import cookiesJson from "../../content/cookies.json";

const content = cookiesJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function CookiesPage({ route, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  return (
    <SiteChrome config={config} path="/cookies/">
      <DocBody
        content={content}
        lastModified={route.lastModified}
        note="You can use the free cut with every cookie refused: it runs in the page, not on a server. [Contact us](/contact/) if a banner, a setting or a stored item looks wrong."
      />
    </SiteChrome>
  );
}
