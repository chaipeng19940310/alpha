import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import CutBench, { type Sample } from "./CutBench";
import { CtaRow, FaqBlock, SectionView, type Section } from "../site/SectionView";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { RelatedTools } from "../site/RelatedTools";
import { siteConfig } from "../../lib/site-config";
import { inline } from "../site/inline";

// /video-background-remover/: its own page around the pinned video cut-out
// lane: the tool beside a sticky aside with the WebM format facts and one
// real transparent clip of this tool on the checkerboard, then the page's
// sections in content order with a playable before/after pair next to the
// worked example, the FAQ, and one quiet action back to the tool. Every word
// comes from content/video-background-remover.json.

const JOB = "video_background_removal" as const;

const samples: Sample[] = [
  {
    name: "NASA balloon launch",
    jobType: JOB,
    src: "/examples/vid-bg-before.mp4",
    thumb: "/examples/vid-bg-before-poster.jpg",
    output: "/examples/demos/vid-bg.webm",
    credit: "NASA: public domain",
  },
];

// The proof, beside the tool: this tool's own transparent WebM, over the
// checkerboard (drawn by CSS: the file itself carries real alpha).
function AsideClip(): ReactElement {
  return (
    <figure className="asidepic ex-pane ex-checker">
      <video
        controls
        muted
        loop
        playsInline
        preload="metadata"
        poster="/examples/vid-bg-after-poster.jpg"
        aria-label="AlphaCut's transparent WebM of the NASA spacewalk clip, over a checkerboard"
      >
        <source src="/examples/vid-bg-after.mp4" type="video/mp4" />
      </video>
      <figcaption>
        This tool's transparent WebM from the spacewalk clip: the checkerboard shows where the
        alpha is.{" "}
        <a href="https://images.nasa.gov" target="_blank" rel="noreferrer noopener">
          Source: NASA (public domain)
        </a>
      </figcaption>
    </figure>
  );
}

// The worked example's evidence: the real input and the real output, playable
// in the page, side by side.
function SpacewalkPair(): ReactElement {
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
            poster="/examples/vid-bg-before-poster.jpg"
            aria-label="Original NASA spacewalk clip"
          >
            <source src="/examples/vid-bg-before.mp4" type="video/mp4" />
          </video>
          <figcaption>Before: the original clip</figcaption>
        </figure>
        <figure className="ex-pane ex-checker">
          <video
            controls
            muted
            loop
            playsInline
            preload="metadata"
            poster="/examples/vid-bg-after-poster.jpg"
            aria-label="AlphaCut's transparent WebM of the same clip, over a checkerboard"
          >
            <source src="/examples/vid-bg-after.mp4" type="video/mp4" />
          </video>
          <figcaption>After: this tool's transparent WebM, checkerboard drawn behind</figcaption>
        </figure>
      </div>
      <figcaption className="proofcap">
        Real input and output from this tool: NASA spacewalk footage (public domain).{" "}
        <a href="https://images.nasa.gov" target="_blank" rel="noreferrer noopener">
          Source
        </a>
      </figcaption>
    </figure>
  );
}

export default function VideoBackgroundRemoverPage({ content }: { content: PageContent }): ReactElement {
  const sections = content.sections ?? [];
  const asideSec: Section | undefined = sections.length > 1 ? sections[1] : undefined;
  const flow = sections.filter((_, i) => i !== 1);
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/video-background-remover/" />
      <main id="main">
        <div className="toolhead wrap">
          <h1>{content.h1}</h1>
          <p className="lede">{inline(content.heroText)}</p>
          <CtaRow ctas={content.ctas} selfHref="/video-background-remover/" />
        </div>
        <div className="toolrow wrap" id="tool">
          <div className="toolmain">
            <CutBench language="en" samples={samples} pin={JOB} />
          </div>
          <aside className="toolaside" aria-label="WebM format facts">
            <AsideClip />
            {asideSec ? <SectionView s={asideSec} aside /> : null}
          </aside>
        </div>
        {flow.map((s, i) => (
          <div key={s.id}>
            <SectionView
              s={s}
              backLabel="Remove my video's background now"
              backHref="#tool"
            />
            {i === 1 ? <SpacewalkPair /> : null}
          </div>
        ))}
        <FaqBlock faq={content.faq} />
        <RelatedTools exclude="/video-background-remover/" />
        <div className="wrap endlink-wrap">
          <p className="endlink">
            <a href="#tool">Remove a video background: back to the tool above</a>
          </p>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
