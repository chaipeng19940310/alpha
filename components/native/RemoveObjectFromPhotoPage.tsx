import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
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
    name: "NASA aircraft photo",
    jobType: JOB,
    src: "/examples/img-object-before.jpg",
    output: "/examples/demos/img-object-before-clean.png",
    credit: "NASA: experimental aircraft, public domain",
  },
  {
    name: "NASA portrait photo",
    jobType: JOB,
    src: "/samples/sample-photo-1.jpg",
    output: "/examples/demos/sample-photo-1-clean.png",
    credit: "NASA: official portrait, public domain",
  },
  {
    name: "NASA spacesuit portrait",
    jobType: JOB,
    src: "/samples/sample-photo-2.jpg",
    output: "/examples/demos/sample-photo-2-clean.png",
    credit: "NASA: official portrait, public domain",
  },
  {
    name: "NASA balloon still",
    jobType: JOB,
    src: "/examples/vid-object-before-poster.jpg",
    output: "/examples/demos/vid-object-before-poster-clean.png",
    credit: "NASA: balloon still, public domain",
  },
];

// The proof, beside the tool: the real before/after this variant produces —
// the aircraft brushed out, the sky filled back in behind it.
function AsidePair(): ReactElement {
  return (
    <div className="asidepic ex-media">
      <figure className="ex-pane">
        <img
          src="/examples/img-object-before.jpg"
          alt="Original NASA aircraft photo with a second aircraft in frame"
          loading="lazy"
        />
        <figcaption>Before</figcaption>
      </figure>
      <figure className="ex-pane">
        <img
          src="/examples/img-object-after.jpg"
          alt="The same photo after this tool removed the aircraft and filled the sky back in"
          loading="lazy"
        />
        <figcaption>After: object removed, sky filled in</figcaption>
      </figure>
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
