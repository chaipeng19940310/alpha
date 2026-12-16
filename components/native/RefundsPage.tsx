import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { DocBody } from "@/components/site/DocBody";
import refundsJson from "../../content/refunds.json";

const content = refundsJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function RefundsPage({ route, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  return (
    <SiteChrome config={config} path={route.path}>
      <DocBody
        content={content}
        lastModified={route.lastModified}
        note="A job that failed never costs a credit. If a charge looks wrong, [send the date and the plan](/contact/) and we look it up against your account."
      />
    </SiteChrome>
  );
}
