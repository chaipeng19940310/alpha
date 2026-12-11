import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { DocBody } from "@/components/site/DocBody";
import refundJson from "../../content/refund.json";

const content = refundJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function RefundPage({ config }: { route: Route; content: PageContent; config: SiteConfig }) {
  return (
    <SiteChrome config={config} path="/refund/">
      <DocBody
        content={content}
        note="The full policy, with the renewal and cancellation terms, is on [Refunds and cancellation](/refunds/)."
      />
    </SiteChrome>
  );
}
