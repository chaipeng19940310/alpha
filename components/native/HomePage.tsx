import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import { uiStringsFor } from "../../lib/ui-strings";
import CutBench, { type Sample } from "./CutBench";
import { inline } from "../site/inline";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { siteConfig } from "../../lib/site-config";

// The home: the approved first screen (dark cutting bench, copy column and
// the tool beside it), then the approved sections in their order, then the
// FAQ, ending back at the tool. Every word below the first screen comes from
// content/home.json; the first screen's h1 and lede are its approved copy too.

type Section = NonNullable<PageContent["sections"]>[number];
type Cta = NonNullable<PageContent["ctas"]>[number];
type DataTable = NonNullable<Section["table"]>;
type Example = NonNullable<Section["examples"]>[number];
type ExampleMedia = Example["before"];

// Real, public-domain sample files (public/samples/): NASA Image Library
// photos and clip. A sample run goes through the same quote-and-process
// pipeline as the visitor's own file and costs the same credits.
const samples: Sample[] = [
  {
    name: "NASA portrait photo",
    jobType: "image_background_removal",
    src: "/samples/sample-photo-1.jpg",
    credit: "NASA — official portrait, public domain · 1 credit",
  },
  {
    name: "NASA spacesuit portrait",
    jobType: "image_background_removal",
    src: "/samples/sample-photo-2.jpg",
    credit: "NASA — official portrait, public domain · 1 credit",
  },
  {
    name: "NASA spacewalk clip",
    jobType: "video_background_removal",
    src: "/samples/sample-clip.mp4",
    credit: "NASA — public domain · 6 credits per second",
  },
  {
    name: "NASA aircraft photo",
    jobType: "image_object_removal",
    src: "/examples/img-object-before.jpg",
    credit: "NASA — experimental aircraft, public domain · 6 credits",
  },
  {
    name: "NASA balloon clip",
    jobType: "video_object_removal",
    src: "/examples/vid-object-before.mp4",
    credit: "NASA — public domain · 12 credits per second",
  },
];

function Table({ t }: { t: DataTable }): ReactElement {
  return (
    <>
      <table className="restack">
        <caption>{t.caption}</caption>
        <thead>
          <tr>
            {t.columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r) => (
            <tr key={r.cells[0]}>
              {r.cells.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row">
                    {c}
                  </th>
                ) : (
                  <td key={j} data-label={t.columns[j]}>{inline(c)}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {t.lastCheckedAt ? (
        <p className="updated">
          Checked <time dateTime={t.lastCheckedAt}>{t.lastCheckedAt}</time>
        </p>
      ) : null}
    </>
  );
}

function ExampleMedia({ m, label }: { m: ExampleMedia; label: string }): ReactElement {
  const name = m.alt ?? label;
  if (m.video) {
    return (
      <figure className={m.checker ? "ex-pane ex-checker" : "ex-pane"}>
        <video controls muted loop playsInline preload="metadata" poster={m.poster} aria-label={name}>
          <source src={m.src} type="video/mp4" />
        </video>
        <figcaption>{label}</figcaption>
      </figure>
    );
  }
  return (
    <figure className={m.checker ? "ex-pane ex-checker" : "ex-pane"}>
      <img src={m.src} alt={name} loading="lazy" />
      <figcaption>{label}</figcaption>
    </figure>
  );
}

function ExamplesGrid({ examples }: { examples: Example[] }): ReactElement {
  return (
    <div className="cards ex-grid">
      {examples.map((ex) => (
        <div className="card" key={ex.task} data-task={ex.task}>
          <h3>{ex.task}</h3>
          <div className="ex-media">
            <ExampleMedia m={ex.before} label="Before" />
            <ExampleMedia m={ex.after} label="After" />
          </div>
          <p>{ex.note}</p>
        </div>
      ))}
    </div>
  );
}

function HomeSection({ s, backHref }: { s: Section; backHref: string }): ReactElement {
  const plain = !s.steps && !s.table && !s.items && !s.examples;
  return (
    <section className="block wrap" id={s.id}>
      <h2>{s.title}</h2>
      {s.body && !plain ? <p className="sub">{inline(s.body)}</p> : null}
      {s.steps ? (
        <div className="prose-wide">
          <ol className="steps">
            {s.steps.map((st) => (
              <li key={st.title}>
                <h3>{st.title}</h3>
                <p>{inline(st.body)}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      {s.table ? <Table t={s.table} /> : null}
      {s.items ? (
        <div className="cards">
          {s.items.map((it) => (
            <div className="card" key={it.title}>
              <h3>{it.title}</h3>
              <p>{inline(it.body)}</p>
            </div>
          ))}
        </div>
      ) : null}
      {s.examples ? <ExamplesGrid examples={s.examples} /> : null}
      {plain ? (
        <div className="close">
          <p className="sub">{inline(s.body ?? "")}</p>
          <a className="big" href={backHref}>
            Remove a background now
          </a>
        </div>
      ) : null}
    </section>
  );
}

export default function HomePage({ content }: { content: PageContent }): ReactElement {
  const sections = content.sections ?? [];
  const faq = content.faq ?? [];
  const ctas = content.ctas ?? [];
  const backCta: Cta | undefined = ctas.find((c) => c.primary) ?? ctas[0];
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/" />
      <main id="main">
        <div className="hero">
          <div className="hero-bg" aria-hidden="true">
            <img src="/images/hero-cutout-stage.png" alt="" />
          </div>
          <div className="wrap stage">
            <div>
              <h1>{content.h1}</h1>
              <p className="lede">{inline(content.heroText)}</p>
              {ctas.length > 0 && (
                <div className="ctas">
                  {ctas.map((c) =>
                    c.primary ? (
                      <a key={c.href} className="btn" href={c.href}>
                        {c.label}
                      </a>
                    ) : (
                      <a key={c.href} className="link-quiet" href={c.href}>
                        {c.label}
                      </a>
                    ),
                  )}
                </div>
              )}
            </div>
            <div id="tool">
              <CutBench language="en" samples={samples} />
            </div>
          </div>
        </div>
        {sections.map((s) => (
          <HomeSection key={s.id} s={s} backHref={backCta ? backCta.href : "#tool"} />
        ))}
        {faq.length > 0 && (
          <section className="block wrap" id="faq">
            <h2>{uiStringsFor("en").faqHeading}</h2>
            <ul className="faq-list">
              {faq.map((f) => (
                <li key={f.question}>
                  <details>
                    <summary>{f.question}</summary>
                    <p>{inline(f.answer)}</p>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="wrap">
          <p className="updated">
            Last updated: <time dateTime="2026-12-01">1 December 2026</time>
          </p>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
