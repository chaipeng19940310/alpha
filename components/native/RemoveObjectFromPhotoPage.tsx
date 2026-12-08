import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import { BeforeAfter } from "../site/BeforeAfter";
import CutBench, { type Sample } from "./CutBench";
import { CtaRow, FaqBlock, SectionView, type Section } from "../site/SectionView";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { RelatedTools } from "../site/RelatedTools";
import { siteConfig } from "../../lib/site-config";
import { inline } from "../site/inline";

// /remove-object-from-photo/: its own page around the pinned image object
// lane: the tool (brush + fill) beside a sticky aside that shows a real
// before/after pair from this tool and how the fill works, then the page's
// sections in content order, the FAQ, and one quiet action back to the tool.
// Every word comes from content/remove-object-from-photo.json.

const JOB = "image_object_removal" as const;

const samples: Sample[] = [
  {
    name: "Street scene photo",
    jobType: JOB,
    src: "/samples/sample-street.jpg",
    output: "/examples/demos/street-clean.jpg",
    credit: "Pexels — free to use",
  },
  {
    name: "Pet photo",
    jobType: JOB,
    src: "/samples/sample-pet.jpg",
    output: "/examples/demos/pet-clean.png",
    credit: "Pexels — free to use",
  },
];

// The proof, beside the tool: the real before/after this variant produces —
// the stray object brushed out, the street filled back in behind it. One
// image with a draggable split, like the competitors show.
function AsidePair(): ReactElement {
  return (
    <div className="asidepic ex-media">
      <BeforeAfter
        before="/samples/sample-street.jpg"
        after="/examples/demos/street-clean.jpg"
        alt="A street scene before and after: the stray object removed and the background filled back in"
        caption="Drag the split: left, the original; right, this tool's finished export."
        checker
      />
      <figcaption className="proofcap">
        Real output from this tool: object removed, background filled in.{" "}
        <a href="https://www.pexels.com" target="_blank" rel="noreferrer noopener">
          Photo: Pexels (free to use)
        </a>
      </figcaption>
    </div>
  );
}

export default function RemoveObjectFromPhotoPage({ content }: { content: PageContent }): ReactElement {
  const sections = content.sections ?? [];
  const asideSec: Section | undefined = sections.length > 1 ? sections[1] : undefined;
  const flow = sections.filter((_, i) => i !== 1);
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/remove-object-from-photo/" />
      <main id="main">
        <div className="toolhead wrap">
          <h1>{content.h1}</h1>
          <p className="lede">{inline(content.heroText)}</p>
          <CtaRow ctas={content.ctas} selfHref="/remove-object-from-photo/" />
        </div>
        <div className="toolrow wrap" id="tool">
          <div className="toolmain">
            <CutBench language="en" samples={samples} pin={JOB} />
          </div>
          <aside className="toolaside" aria-label="How the background fill works">
            <AsidePair />
            {asideSec ? <SectionView s={asideSec} aside /> : null}
          </aside>
        </div>
        {flow.map((s) => (
          <SectionView
            key={s.id}
            s={s}
            backLabel="Remove an object from a photo now"
            backHref="#tool"
          />
        ))}
        <FaqBlock faq={content.faq} />
        <RelatedTools exclude="/remove-object-from-photo/" />
        <div className="wrap endlink-wrap">
          <p className="endlink">
            <a href="#tool">Remove an object from a photo: back to the tool above</a>
          </p>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
