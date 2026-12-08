"use client";

import CutBench, { type Sample } from "./CutBench";
import { FaqBlock, SectionView } from "../site/SectionView";
import { inline } from "../site/inline";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { siteConfig } from "../../lib/site-config";
import type { PageContent } from "../../lib/content";
import raw from "../../content/home.json";

const HOME_SAMPLES: Sample[] = [
  {
    name: "NASA portrait photo",
    jobType: "image_background_removal",
    src: "/samples/sample-photo-1.jpg",
    output: "/examples/demos/sample-photo-1-cut.png",
    credit: "NASA — official portrait, public domain",
  },
  {
    name: "NASA spacesuit portrait",
    jobType: "image_background_removal",
    src: "/samples/sample-photo-2.jpg",
    output: "/examples/demos/sample-photo-2-cut.png",
    credit: "NASA — official portrait, public domain",
  },
  {
    name: "NASA balloon launch",
    jobType: "video_background_removal",
    src: "/examples/vid-bg-before.mp4",
    thumb: "/examples/vid-bg-before-poster.jpg",
    output: "/examples/demos/vid-bg.webm",
    credit: "NASA — public domain",
  },
  {
    name: "NASA aircraft photo",
    jobType: "image_object_removal",
    src: "/examples/img-object-before.jpg",
    output: "/examples/demos/img-object-before-clean.png",
    credit: "NASA — experimental aircraft, public domain",
  },
  {
    name: "NASA balloon clip",
    jobType: "video_object_removal",
    src: "/examples/vid-object-before.mp4",
    thumb: "/examples/vid-object-before-poster.jpg",
    output: "/examples/demos/vid-object.webm",
    credit: "NASA — public domain",
  },
];

const C = raw as unknown as PageContent;

// One real output of this tool per job card — the evidence the "One tool,
// four jobs" cards sit on (all NASA material, public domain, cut by the
// site's own lanes). Keyed by the copy's item title; an unknown title falls
// back to the plain card, so reordering or renaming in the Studio still works.
// Before/after pairs in the style the leading tools use: the original beside
// the result, the result panel on the transparency checkerboard, each pane
// labelled. All real outputs of this site's own lanes (NASA material, public
// domain); keyed by the copy's item title, an unknown title falls back to the
// plain card so reordering or renaming in the Studio still works.
const TASK_MEDIA: Record<
  string,
  { before: string; after: string; alpha?: boolean; beforeLabel: string; afterLabel: string; href: string }
> = {
  "Image background removal": {
    before: "/samples/sample-photo-1.jpg",
    after: "/examples/demos/sample-photo-1-cut.png",
    alpha: true,
    beforeLabel: "Original",
    afterLabel: "Transparent PNG",
    href: "/transparent-png/",
  },
  "Photo object removal": {
    before: "/examples/img-object-before.jpg",
    after: "/examples/demos/img-object-before-clean.png",
    beforeLabel: "Original",
    afterLabel: "Object removed",
    href: "/remove-object-from-photo/",
  },
  "Video background removal": {
    before: "/examples/vid-bg-before-poster.jpg",
    after: "/examples/demos/vid-bg-before-poster-cut.png",
    alpha: true,
    beforeLabel: "Original frame",
    afterLabel: "Transparent",
    href: "/video-background-remover/",
  },
  "Video object removal": {
    before: "/examples/vid-object-before-poster.jpg",
    after: "/examples/demos/vid-object-before-poster-clean.png",
    beforeLabel: "Original frame",
    afterLabel: "Object removed",
    href: "/remove-object-from-video/",
  },
};

export default function HomePage() {
  const sentences = C.heroText.match(/[^.!?]+[.!?]+["']?/g) ?? [C.heroText];
  const lede = sentences[0] ?? "";
  const factline = sentences[sentences.length - 1] ?? "";
  const note = sentences.slice(1, -1).join(" ");
  const backLabel = "Drop in a photo and remove its background now";
  const panelHref = "#panel-alpha-image-background-removal";
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/" />
      <main id="main">
        <section className="stage wrap" id="tool">
          <div className="stage-copy">
            <h1>{C.h1}</h1>
            <p className="lede">{lede}</p>
            <figure className="print-frame">
              <img
                src="/images/hero-cutout-stage.png"
                alt="A portrait photo beside its cut-out, the background replaced by a transparency checkerboard"
                width={760}
                height={520}
              />
            </figure>
            <p className="factline">{factline}</p>
            <div className="stage-ctas">
              {C.ctas.map((cta) => (
                <a key={cta.href} className="link-quiet" href={cta.href}>
                  {cta.label}
                </a>
              ))}
            </div>
          </div>
          <div className="tool-col">
            <CutBench language="en" samples={HOME_SAMPLES} />
          </div>
        </section>
        {note ? <p className="stage-note wrap">{note}</p> : null}
        {C.sections.map((s) => {
          if (s.id === "how-it-works") {
            return (
              <div key={s.id} className="how-band wrap">
                <SectionView s={s} />
                <figure className="how-figure">
                  <img
                    src="/examples/demos/sample-photo-1-cut.png"
                    alt="A portrait photo with the background cut away, shown on a transparency checkerboard"
                    loading="lazy"
                  />
                  <figcaption>Cut with this tool. Image: NASA, public domain.</figcaption>
                </figure>
              </div>
            );
          }
          if (s.id === "who-for") {
            return (
              <div key={s.id} className="how-band wrap">
                <SectionView s={s} />
                <figure className="how-figure">
                  <img
                    src="/examples/demos/vid-bg-pair.png"
                    alt="The sample video frame beside the same frame with its background cut away, shown on a transparency checkerboard"
                    loading="lazy"
                  />
                  <figcaption>
                    A frame of the sample video, before and after the background is removed, on the
                    transparency checkerboard. Video: NASA, public domain.
                  </figcaption>
                </figure>
              </div>
            );
          }
          if (s.id === "four-tasks") {
            return (
              <section className="block wrap" key={s.id} id={s.id}>
                <h2>{s.title}</h2>
                {s.body ? <p className="sub">{inline(s.body)}</p> : null}
                <div className="cards task-grid">
                  {(s.items ?? []).map((it) => {
                    const media = TASK_MEDIA[it.title];
                    return (
                      <div className="card task-card" key={it.title}>
                        {media ? (
                          <a href={media.href} className="task-thumb" tabIndex={-1} aria-hidden="true">
                            <span className="thumb-pane">
                              <img src={media.before} alt="" loading="lazy" />
                              <span className="thumb-tag">{media.beforeLabel}</span>
                            </span>
                            <span className={media.alpha ? "thumb-pane alpha" : "thumb-pane"}>
                              <img src={media.after} alt="" loading="lazy" />
                              <span className="thumb-tag">{media.afterLabel}</span>
                            </span>
                          </a>
                        ) : null}
                        <h3>{media ? <a href={media.href}>{it.title}</a> : it.title}</h3>
                        <p>{inline(it.body)}</p>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          }
          if (s.id === "closing-cta") {
            return (
              <SectionView
                key={s.id}
                s={s}
                backLabel={backLabel}
                backHref={panelHref}
              />
            );
          }
          return <SectionView key={s.id} s={s} />;
        })}
        <FaqBlock faq={C.faq} />
        <p className="faq-close wrap">
          <a className="link-quiet" href={panelHref}>
            {backLabel}
          </a>
        </p>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
