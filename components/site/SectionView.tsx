import type { ReactElement } from "react";

import type { PageContent } from "../../lib/content";
import { uiStringsFor } from "../../lib/ui-strings";
import { inline } from "./inline";

// The one block renderer every composed page shares: a titled section that can
// carry prose, numbered steps, a data table, item cards or before/after
// examples, and: for a page's last plain block: one action back to the
// page's tool. Pages map their sections over SectionView in content order;
// nothing here is placed by id, so the owner can reorder sections in the
// Studio and the page follows.

export type Section = NonNullable<PageContent["sections"]>[number];
export type Cta = NonNullable<PageContent["ctas"]>[number];
type DataTable = NonNullable<Section["table"]>;
type Example = NonNullable<Section["examples"]>[number];
type ExampleMedia = Example["before"];

export function DataTable({ t }: { t: DataTable }): ReactElement {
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

export function ExamplesGrid({ examples }: { examples: Example[] }): ReactElement {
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

export function SectionView({
  s,
  backLabel,
  backHref,
  onBack,
  aside,
}: {
  s: Section;
  backLabel?: string;
  backHref?: string;
  onBack?: () => void;
  aside?: boolean;
}): ReactElement {
  const plain = !s.steps && !s.table && !s.items && !s.examples && !s.faq;
  if (aside) {
    return (
      <section className="aside-sec" id={s.id}>
        <h2 className="aside-h">{s.title}</h2>
        {s.body ? <p className="aside-body">{inline(s.body)}</p> : null}
        {s.steps ? (
          <ol className="aside-items">
            {s.steps.map((st) => (
              <li key={st.title}>
                <strong>{st.title}</strong>
                <span>{inline(st.body)}</span>
              </li>
            ))}
          </ol>
        ) : null}
        {s.items ? (
          <ul className="aside-items">
            {s.items.map((it) => (
              <li key={it.title}>
                <strong>{it.title}</strong>
                <span>{inline(it.body)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {s.table ? <DataTable t={s.table} /> : null}
        {s.examples ? <ExamplesGrid examples={s.examples} /> : null}
      </section>
    );
  }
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
      {s.table ? <DataTable t={s.table} /> : null}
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
      {s.faq ? (
        <ul className="faq-list">
          {s.faq.map((f) => (
            <li key={f.question}>
              <details>
                <summary>{f.question}</summary>
                <p>{inline(f.answer)}</p>
              </details>
            </li>
          ))}
        </ul>
      ) : null}
      {s.examples ? <ExamplesGrid examples={s.examples} /> : null}
      {plain ? (
        <div className="close">
          <p className="sub">{inline(s.body ?? "")}</p>
          {backLabel ? (
            <a className="big" href={backHref ?? "#tool"} onClick={onBack}>
              {backLabel}
            </a>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function CtaRow({ ctas, selfHref }: { ctas?: Cta[]; selfHref?: string }): ReactElement {
  if (!ctas || ctas.length === 0) return <></>;
  const hrefFor = (href: string) => (selfHref && href === selfHref ? "#tool" : href);
  return (
    <div className="ctas">
      {ctas.map((c) =>
        c.primary ? (
          <a key={c.href} className="btn" href={hrefFor(c.href)}>
            {c.label}
          </a>
        ) : (
          <a key={c.href} className="link-quiet" href={hrefFor(c.href)}>
            {c.label}
          </a>
        ),
      )}
    </div>
  );
}

export function FaqBlock({ faq }: { faq?: NonNullable<PageContent["faq"]> }): ReactElement | null {
  if (!faq || faq.length === 0) return null;
  return (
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
  );
}
