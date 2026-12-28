import { Cards } from "@/components/Layout";
import { SiteChrome } from "@/components/site/SiteChrome";
import { PageHero, SectionBlock } from "@/components/site/PageParts";
import type { Route } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import content from "../../content/remove-background-from-gif.json";

export default function RemoveBackgroundFromGifPage({ config, route }: { config: SiteConfig; route: Route }) {
  const lastUpdated = route.lastModified
    ? new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(route.lastModified))
    : null;
  const [motion, ...workflow] = content.sections;
  const [example, ...frames] = motion.items;
  return (
    <SiteChrome config={config} path="/remove-background-from-gif/">
      <PageHero title={content.h1} lead={content.heroText} />
      {route.lastModified ? (
        <div className="ac-wrap">
          <p className="pg-hero-note">
            Last updated <time dateTime={route.lastModified}>{lastUpdated}</time>
          </p>
        </div>
      ) : null}
      <SectionBlock section={{ ...motion, items: [example] }} />
      <div className="ac-wrap">
        <Cards>
          {frames.map(frame => (
            <article className="ac-card" key={frame.title}>
              <h3>{frame.title}</h3>
              <p>{frame.body}</p>
            </article>
          ))}
        </Cards>
      </div>
      {workflow.map(({ items, ...section }) => (
        <SectionBlock key={section.id} section={section.id === "compare-cutouts" || section.id === "check-the-export"
          ? { ...section, items }
          : { ...section, steps: items }} />
      ))}
    </SiteChrome>
  );
}
