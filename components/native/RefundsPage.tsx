import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { DocBody } from "@/components/site/DocBody";
import refundsJson from "../../content/refunds.json";

const fallbackContent = refundsJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function RefundsPage({ route, content: pageContent, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  // Each refund route has its own contentKey (refunds, refund-policy, refund),
  // so the per-route sections — and their anchor ids — come from the prop;
  // the shared refunds copy is only the fallback.
  const content = (pageContent ?? fallbackContent) as PageContent & { h1?: string; heroText?: string };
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
