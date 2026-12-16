import type { PageContent, Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/site/SiteChrome";
import { DocBody } from "@/components/site/DocBody";
import privacyJson from "../../content/privacy.json";

const content = privacyJson as unknown as PageContent & { h1?: string; heroText?: string };

export default function PrivacyPage({ config, route }: { route: Route; content: PageContent; config: SiteConfig }) {
  return (
    <SiteChrome config={config} path="/privacy/">
      <DocBody
        content={content}
        lastModified={route.lastModified}
        note="Something here unclear, or a deletion you want done now? [Write to us](/contact/) and we answer from the same inbox that reads every policy change."
      />
    </SiteChrome>
  );
}
