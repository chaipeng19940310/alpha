"use client";

import CutBench, { type Sample } from "./CutBench";
import { BeforeAfter } from "../site/BeforeAfter";
import { FaqBlock, SectionView } from "../site/SectionView";
import { inline } from "../site/inline";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { SignedInLede } from "../site/SignedInLede";
import { RelatedTools } from "../site/RelatedTools";
import { siteConfig } from "../../lib/site-config";
import type { MouseEvent as ReactMouseEvent } from "react";
import type { PageContent } from "../../lib/content";
import raw from "../../content/home.json";

const HOME_SAMPLES: Sample[] = [
  {
    name: "Portrait photo",
    jobType: "image_background_removal",
    src: "/samples/sample-portrait.jpg",
    output: "/examples/demos/portrait-cut.png",
    credit: "Pexels — free to use",
  },
  {
    name: "Street scene photo",
    jobType: "image_object_removal",
    src: "/samples/sample-street.jpg",
    output: "/examples/demos/street-clean.jpg",
    credit: "Pexels — free to use",
  },
  {
    name: "Street walk clip",
    jobType: "video_background_removal",
    src: "/examples/demos/walk-before.mp4",
    thumb: "/examples/demos/walk-alpha-poster.jpg",
    output: "/examples/demos/walk-alpha.webm",
    credit: "Pexels — free to use",
  },
  {
    name: "Dog in the park clip",
    jobType: "video_object_removal",
    src: "/examples/demos/dog-before.mp4",
    thumb: "/examples/demos/dog-object-poster.jpg",
    output: "/examples/demos/dog-object-removed.webm",
    credit: "Pexels — free to use",
  },
];

const C = raw as unknown as PageContent;

// One real output of this tool per job card — the evidence the "One tool,
// four jobs" cards sit on (everyday-scene photos from Pexels, cut by the
// site's own lanes). Keyed by the copy's item title; an unknown title falls
// back to the plain card, so reordering or renaming in the Studio still works.
const TASK_MEDIA: Record<string, { src: string; alt: string; href: string }> = {
  "Image background removal": {
    src: "/examples/demos/portrait-cut.png",
    alt: "",
    href: "/transparent-png/",
  },
  "Photo object removal": {
    src: "/examples/demos/street-clean.jpg",
    alt: "",
    href: "/remove-object-from-photo/",
  },
  "Video background removal": {
    src: "/examples/demos/walk-alpha-poster.jpg",
    alt: "",
    href: "/video-background-remover/",
  },
  "Video object removal": {
    src: "/examples/demos/dog-object-poster.jpg",
    alt: "",
    href: "/remove-object-from-video/",
  },
};

export default function HomePage() {
  const sentences = C.heroText.match(/[^.!?]+[.!?]+["']?/g) ?? [C.heroText];
  const lede = sentences[0] ?? "";
  const factline = sentences[sentences.length - 1] ?? "";
  const note = sentences.slice(1, -1).join(" ");
  const backLabel = "Drop in a photo and remove its background now";
  // Each lane's panel is id="panel-<capability>" (CAPABILITY_IDS in
  // bench-shared), so the photo/row links name the capability, not the job.
  const panelHref = "#panel-alpha-image-background-removal";
  // The hero picture and the "drop in a photo" row invite the visit to start:
  // they open the visible lane's real file input, so the click does what it
  // looks like it does. When no bench is on the page the anchor's hash jump
  // (the fixed panel id above) still lands on the tool.
  const openUpload = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    const input = document.querySelector<HTMLInputElement>('.lane.is-active input[type="file"]');
    if (!input) return;
    event.preventDefault();
    document.getElementById("tool")?.scrollIntoView({ behavior: "smooth", block: "start" });
    input.click();
  };
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/" />
      <main id="main">
        <section className="stage wrap" id="tool">
          <div className="stage-copy">
            <h1>{C.h1}</h1>
            <p className="lede">{lede}</p>
            <div className="print-frame">
              <a href={panelHref} className="print-frame-link" onClick={openUpload} aria-label="Open the background remover tool and drop in a photo">
              <BeforeAfter
                before="/samples/sample-portrait.jpg"
                after="/examples/demos/portrait-cut.png"
                checker
                alt="Drag the handle to compare a portrait photo with its cut-out, the background replaced by a transparency checkerboard"
              />
              </a>
            </div>
            <SignedInLede mode="home" signedOut={factline} className="factline" />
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
        <RelatedTools />
        {C.sections.map((s) => {
          if (s.id === "how-it-works") {
            return (
              <div key={s.id} className="how-band wrap">
                <SectionView s={s} />
                <figure className="how-figure">
                  <a href={panelHref} aria-label="Open the background remover tool and drop in a photo">
                    <img
                      src="/examples/demos/portrait-cut.png"
                      alt="A portrait with the background cut away, shown on a transparency checkerboard"
                      loading="lazy"
                    />
                  </a>
                  <figcaption>Cut with this tool. Image: Pexels, free to use.</figcaption>
                </figure>
              </div>
            );
          }
          if (s.id === "who-for") {
            return (
              <div key={s.id} className="how-band wrap">
                <SectionView s={s} />
                <figure className="how-figure">
                  <a href={panelHref} aria-label="Open the background remover tool and drop in a photo">
                    <img
                      src="/examples/demos/walk-alpha-poster.jpg"
                      alt="A frame of the sample video with its background cut away, shown on a transparency checkerboard"
                      loading="lazy"
                    />
                  </a>
                  <figcaption>
                    A frame of the sample video after the background is removed, on the transparency
                    checkerboard. Video: Pexels, free to use.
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
                          <a href={media.href} className="task-thumb" aria-label={`Open the ${it.title} tool`}>
                            <img src={media.src} alt="" loading="lazy" />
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
          <a className="link-quiet" href={panelHref} onClick={openUpload}>
            {backLabel}
          </a>
        </p>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
