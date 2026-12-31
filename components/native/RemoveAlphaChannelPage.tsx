import { SiteChrome } from "@/components/site/SiteChrome";
import { PageHero, Sections } from "@/components/site/PageParts";
import type { NativeRouteProps } from "./registry";

export default function RemoveAlphaChannelPage({ content, config, route }: NativeRouteProps) {
  const cta = content.ctas?.find((item) => item.primary) ?? content.ctas?.[0];
  return (
    <SiteChrome config={config}>
      <main>
        <PageHero
          title={content.h1}
          lead={content.heroText}
          note={route.lastModified ? (
            <>Guide · Updated <time dateTime={route.lastModified}>{new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(route.lastModified))}</time></>
          ) : null}
        />
        <Sections sections={content.sections} />
        {cta ? (
          <section className="pg-return" aria-label="Next step">
            <div className="ac-wrap">
              <p className="pg-return-hint pg-return-note">
                Want a clean transparent PNG for an overlay or cutout? Keep the alpha channel and export it directly.
              </p>
              <a className="pg-return-cta" href={cta.href}>
                {cta.label}
              </a>
            </div>
          </section>
        ) : null}
      </main>
    </SiteChrome>
  );
}
