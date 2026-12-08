import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import CutBench, { type Sample } from "./CutBench";
import { CtaRow, FaqBlock, SectionView, type Section } from "../site/SectionView";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { RelatedTools } from "../site/RelatedTools";
import { siteConfig } from "../../lib/site-config";
import { inline } from "../site/inline";

// /transparent-png/: its own page around the pinned image cut-out lane: the
// tool beside a sticky aside that shows one real cutout of this tool on the
// checkerboard plus the format facts, then the page's sections in content
// order, the FAQ, and one quiet action back to the tool. Every word comes
// from content/transparent-png.json.

const JOB = "image_background_removal" as const;

// Real, public-domain sample photos (public/samples/): NASA Image Library.
// A sample run goes through the same quote-and-process pipeline as the
// visitor's own file and costs the same credits.
const samples: Sample[] = [
  {
    name: "NASA portrait photo",
    jobType: JOB,
    src: "/samples/sample-photo-1.jpg",
    output: "/examples/demos/sample-photo-1-cut.png",
    credit: "NASA: official portrait, public domain",
  },
  {
    name: "NASA spacesuit portrait",
    jobType: JOB,
    src: "/samples/sample-photo-2.jpg",
    output: "/examples/demos/sample-photo-2-cut.png",
    credit: "NASA: official portrait, public domain",
  },
  {
    name: "NASA aircraft photo",
    jobType: JOB,
    src: "/examples/img-object-before.jpg",
    output: "/examples/demos/img-object-before-cut.png",
    credit: "NASA: experimental aircraft, public domain",
  },
  {
    name: "NASA balloon launch still",
    jobType: JOB,
    src: "/examples/vid-bg-before-poster.jpg",
    output: "/examples/demos/vid-bg-before-poster-cut.png",
    credit: "NASA: balloon launch still, public domain",
  },
];

// The proof: a real cutout this tool produced, over the checkerboard. The
// checkerboard is drawn by CSS (no baked-in pattern in the file), so the
// picture shows exactly what the tool exported: pixels with alpha.
function AsideCut(): ReactElement {
  return (
    <figure className="asidepic ex-pane ex-checker">
      <img
        src="/examples/img-bg-after.png"
        alt="Transparent PNG of the NASA portrait cut out by this tool, shown over a checkerboard"
        loading="lazy"
      />
      <figcaption>
        A cutout this tool produced: the checkerboard is drawn behind it to show the transparent
        area.{" "}
        <a href="https://images.nasa.gov" target="_blank" rel="noreferrer noopener">
          Source: NASA (public domain)
        </a>
      </figcaption>
    </figure>
  );
}

export default function TransparentPngPage({ content }: { content: PageContent }): ReactElement {
  const sections = content.sections ?? [];
  const asideSec: Section | undefined = sections.length > 1 ? sections[1] : undefined;
  const flow = sections.filter((_, i) => i !== 1);
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/transparent-png/" />
      <main id="main">
        <div className="toolhead wrap">
          <h1>{content.h1}</h1>
          <p className="lede">{inline(content.heroText)}</p>
          <CtaRow ctas={content.ctas} selfHref="/transparent-png/" />
        </div>
        <div className="toolrow wrap" id="tool">
          <div className="toolmain">
            <CutBench language="en" samples={samples} pin={JOB} />
          </div>
          <aside className="toolaside" aria-label="Cutout formats and facts">
            <AsideCut />
            {asideSec ? <SectionView s={asideSec} aside /> : null}
          </aside>
        </div>
        {flow.map((s) => (
          <SectionView
            key={s.id}
            s={s}
            backLabel="Make a transparent PNG now"
            backHref="#tool"
          />
        ))}
        <FaqBlock faq={content.faq} />
        <RelatedTools exclude="/transparent-png/" />
        <div className="wrap endlink-wrap">
          <p className="endlink">
            <a href="#tool">Make a transparent PNG: back to the tool above</a>
          </p>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
