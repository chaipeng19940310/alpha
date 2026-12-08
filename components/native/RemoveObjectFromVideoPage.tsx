import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import CutBench, { type Sample } from "./CutBench";
import { CtaRow, FaqBlock, SectionView, type Section } from "../site/SectionView";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { RelatedTools } from "../site/RelatedTools";
import { siteConfig } from "../../lib/site-config";
import { inline } from "../site/inline";

// /remove-object-from-video/: its own page around the pinned video object
// lane: the tool (brush over the object, then run) beside a sticky aside that
// lists what it removes and shows this tool's own transparent result, then
// the how-it-works steps with a real before/after pair, the FAQ, and one
// quiet action back to the tool. Every word comes from
// content/remove-object-from-video.json.

const JOB = "video_object_removal" as const;

const samples: Sample[] = [
  {
    name: "NASA balloon clip",
    jobType: JOB,
    src: "/examples/vid-object-before.mp4",
    thumb: "/examples/vid-object-before-poster.jpg",
    output: "/examples/demos/vid-object.webm",
    credit: "NASA: public domain",
  },
];

// The proof, beside the tool: this variant's own output: the brushed object
// gone, the background filled back in, exported as transparent WebM.
function AsideClip(): ReactElement {
  return (
    <figure className="asidepic ex-pane ex-checker">
      <video
        controls
        muted
        loop
        playsInline
        preload="metadata"
        poster="/examples/vid-object-after-poster.jpg"
        aria-label="AlphaCut's result from the balloon clip: the balloon removed and the background filled in, over a checkerboard"
      >
        <source src="/examples/vid-object-after.mp4" type="video/mp4" />
      </video>
      <figcaption>
        This tool's result from the balloon clip: balloon brushed out, background filled back in.{" "}
        <a href="https://images.nasa.gov" target="_blank" rel="noreferrer noopener">
          Source: NASA (public domain)
        </a>
      </figcaption>
    </figure>
  );
}

// The steps' evidence: the real input and the real output, playable in the
// page, side by side.
function BalloonPair(): ReactElement {
  return (
    <figure className="proofpair wrap">
      <div className="ex-media">
        <figure className="ex-pane">
          <video
            controls
            muted
            loop
            playsInline
            preload="metadata"
            poster="/examples/vid-object-before-poster.jpg"
            aria-label="Original NASA balloon clip"
          >
            <source src="/examples/vid-object-before.mp4" type="video/mp4" />
          </video>
          <figcaption>Before: the balloon drifting through the frame</figcaption>
        </figure>
        <figure className="ex-pane">
          <video
            controls
            muted
            loop
            playsInline
            preload="metadata"
            poster="/examples/vid-object-after-poster.jpg"
            aria-label="After this tool removed the balloon and filled the background back in"
          >
            <source src="/examples/vid-object-after.mp4" type="video/mp4" />
          </video>
          <figcaption>After: balloon removed, background filled in</figcaption>
        </figure>
      </div>
      <figcaption className="proofcap">
        Real input and output from this tool: NASA footage (public domain).{" "}
        <a href="https://images.nasa.gov" target="_blank" rel="noreferrer noopener">
          Source
        </a>
      </figcaption>
    </figure>
  );
}

export default function RemoveObjectFromVideoPage({ content }: { content: PageContent }): ReactElement {
  const sections = content.sections ?? [];
  const asideSec: Section | undefined = sections.length > 1 ? sections[1] : undefined;
  const flow = sections.filter((_, i) => i !== 1);
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/remove-object-from-video/" />
      <main id="main">
        <div className="toolhead wrap">
          <h1>{content.h1}</h1>
          <p className="lede">{inline(content.heroText)}</p>
          <CtaRow ctas={content.ctas} selfHref="/remove-object-from-video/" />
        </div>
        <div className="toolrow wrap" id="tool">
          <div className="toolmain">
            <CutBench language="en" samples={samples} pin={JOB} />
          </div>
          <aside className="toolaside" aria-label="What this tool removes">
            <AsideClip />
            {asideSec ? <SectionView s={asideSec} aside /> : null}
          </aside>
        </div>
        {flow.map((s, i) => (
          <div key={s.id}>
            <SectionView
              s={s}
              backLabel="Remove an object from my video now"
              backHref="#tool"
            />
            {i === 0 ? <BalloonPair /> : null}
          </div>
        ))}
        <FaqBlock faq={content.faq} />
        <RelatedTools exclude="/remove-object-from-video/" />
        <div className="wrap endlink-wrap">
          <p className="endlink">
            <a href="#tool">Remove an object from a video: back to the tool above</a>
          </p>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
