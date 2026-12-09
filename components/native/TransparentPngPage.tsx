import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import CutBench, { type Sample } from "./CutBench.tsx";
import { CtaRow, FaqBlock, SectionView, type Section } from "../site/SectionView.tsx";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { SignedInLede } from "../site/SignedInLede.tsx";
import { RelatedTools } from "../site/RelatedTools.tsx";
import { siteConfig } from "../../lib/site-config";
import { inline } from "../site/inline.tsx";

// /transparent-png/: its own page around the pinned image cut-out lane: the
// tool beside a sticky aside that shows one real cutout of this tool on the
// checkerboard plus the format facts, then the page's sections in content
// order, the FAQ, and one quiet action back to the tool. Every word comes
// from content/transparent-png.json.

const JOB = "image_background_removal" as const;

// Sample photos (public/samples/): Pexels, free to use under the Pexels license.
// A sample run goes through the same quote-and-process pipeline as the
// visitor's own file and costs the same credits.
const samples: Sample[] = [
  {
    name: "Portrait photo",
    jobType: JOB,
    src: "/samples/sample-portrait.jpg",
    output: "/examples/demos/portrait-cut.png",
    credit: "Pexels, free to use",
  },
  {
    name: "Product still",
    jobType: JOB,
    src: "/samples/sample-product.jpg",
    output: "/examples/demos/product-cut.png",
    credit: "Pexels, free to use",
  },
  {
    name: "Pet portrait",
    jobType: JOB,
    src: "/samples/sample-pet.jpg",
    output: "/examples/demos/pet-cut.png",
    credit: "Pexels, free to use",
  },
];

// The proof: a real cutout this tool produced, over the checkerboard. The
// checkerboard is drawn by CSS (no baked-in pattern in the file), so the
// picture shows exactly what the tool exported: pixels with alpha.
function AsideCut(): ReactElement {
  return (
    <figure className="asidepic ex-pane ex-checker">
      <img
        src="/examples/demos/portrait-cut.png"
        alt="Transparent PNG of the portrait cut out by this tool, shown over a checkerboard"
        loading="lazy"
      />
      <figcaption>
        A cutout this tool produced: the checkerboard is drawn behind it to show the transparent
        area.{" "}
        Source: Pexels (free to use)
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
          <SignedInLede mode="cutout" signedOut={content.heroText} className="lede" />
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
