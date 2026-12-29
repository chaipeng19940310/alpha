import type { ReactNode } from "react";
import Link from "next/link";
import { inline, P } from "./inline";
import ExampleStrip, { type ExampleImage } from "./ExampleStrip";
import CreditPrices from "./CreditPrices";
import AlphaDemo from "./AlphaDemo";
import SignatureProof from "../native/SignatureProof";

// The blocks every page composes with. Each page picks the blocks it needs and
// orders them for its own job; the look comes from app/globals.css.

export type SectionItem = string | { title?: string; body?: string };

export type SectionTable = {
  caption?: string;
  columns?: string[];
  rows?: { cells: string[] }[];
  lastCheckedAt?: string;
};

export type Section = {
  id: string;
  anchor?: string;
  title: string;
  body?: string;
  items?: SectionItem[];
  steps?: SectionItem[];
  table?: SectionTable;
  image?: string | { src?: string; alt?: string; caption?: string };
  /** A block the page needs that a paragraph cannot draw: the site's own
   *  examples, or the per-task price read from the plan table. */
  component?: "examples" | "credit-prices" | "alpha-demo" | "signature-proof";
  examples?: ExampleImage[];
  closing?: string;
};

export function PageHero({
  leadId,
  title,
  lead,
  children,
  note,
  wide = false,
  leadBelow = false,
}: {
  title: string;
  leadId?: string;
  lead?: string;
  children?: ReactNode;
  note?: ReactNode;
  wide?: boolean;
  /** Tool heroes: the headline takes the first screen with the tool; the lead
   *  reads below it, so the instrument stays the page's subject. */
  leadBelow?: boolean;
}) {
  return (
    <section className="ac-hero pg-hero">
      <div className={wide ? "ac-wrap" : "ac-wrap pg-hero-inner"}>
        <h1 className="ac-h1 pg-h1">{title}</h1>
        {lead && !leadBelow ? <p id={leadId} className="ac-lead pg-lead">{inline(lead)}</p> : null}
        {children}
        {lead && leadBelow ? <p id={leadId} className="ac-lead pg-lead pg-lead-after">{inline(lead)}</p> : null}
        {note ? <div className="pg-hero-note">{note}</div> : null}
      </div>
    </section>
  );
}

export function PageIntro({ title, lead }: { title: string; lead?: string }) {
  return (
    <section className="ac-hero pg-intro">
      <div className="ac-wrap pg-intro-inner">
        <h1 className="ac-h1 pg-intro-h1">{title}</h1>
        {lead ? <p className="ac-lead pg-lead">{inline(lead)}</p> : null}
      </div>
    </section>
  );
}

function ItemList({ items }: { items: SectionItem[] }) {
  const objects = items.filter((item): item is { title?: string; body?: string } => typeof item === "object" && item !== null);
  if (objects.length === items.length) {
    return (
      <dl className="pg-split">
        {objects.map((item, index) => (
          <div className="pg-split-row" key={index}>
            {item.title ? <dt>{item.title}</dt> : null}
            {item.body ? <dd>{inline(item.body)}</dd> : null}
          </div>
        ))}
      </dl>
    );
  }
  return (
    <ul className="ac-list">
      {items.map((item, index) => (
        <li key={index}>{typeof item === "string" ? inline(item) : <>{item.title ? <strong>{item.title}. </strong> : null}{inline(item.body)}</>}</li>
      ))}
    </ul>
  );
}

export function DataTable({ table }: { table: SectionTable }) {
  const columns = table.columns ?? [];
  return (
    <div className="ac-table-wrap pg-table">
      <table className="ac-table">
        {table.caption ? <caption>{table.caption}</caption> : null}
        {columns.length ? (
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {(table.rows ?? []).map((row, index) => (
            <tr key={index}>
              {row.cells.map((cell, cellIndex) => {
                const label = columns[cellIndex] ?? "";
                const content = inline(cell);
                return cellIndex === 0 ? (
                  <th key={cellIndex} scope="row" data-label={label}>
                    {content}
                  </th>
                ) : (
                  <td key={cellIndex} data-label={label}>
                    {content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {table.lastCheckedAt ? (
        <p className="pg-checked">
          Checked <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
        </p>
      ) : null}
    </div>
  );
}

export function SectionBlock({ section, tone }: { section: Section; tone?: "band" }) {
  const figure =
    typeof section.image === "string"
      ? { src: section.image, alt: "", caption: "" }
      : section.image ?? null;
  return (
    <section className={`pg-section${tone === "band" ? " pg-section-band" : ""}`} id={section.id} data-reading="" aria-labelledby={`${section.id}-h`}>
      <div className="ac-wrap pg-section-inner">
        <div className="pg-section-head" id={section.id === "three-steps" ? "how-it-works-short" : section.anchor}>
          <h2 className="pg-h2" id={`${section.id}-h`}>
            {section.title}
          </h2>
        </div>
        <div className="pg-section-body">
          <P text={section.body} />
          {section.steps ? (
            <ol className={section.steps.length === 3 ? "ac-steps ss-stack" : "ac-steps"}>
              {section.steps.map((step, index) => (
                <li className="ac-step" key={index}>
                  <span className="ac-step-num" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div>
                    {typeof step === "object" && step.title ? <h3>{step.title}</h3> : null}
                    <p>{inline(typeof step === "string" ? step : step.body)}</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : null}
          {section.items ? <ItemList items={section.items} /> : null}
          {section.component === "signature-proof" ? <SignatureProof /> : null}
          {section.component === "examples" && section.examples?.length ? <ExampleStrip examples={section.examples} /> : null}
          {section.component === "credit-prices" ? <CreditPrices /> : null}
          {section.component === "alpha-demo" ? <AlphaDemo /> : null}
          {section.table ? <DataTable table={section.table} /> : null}
          {figure?.src ? (
            <figure className="ac-picture pg-figure">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={figure.src} alt={figure.alt ?? ""} loading="lazy" />
              {figure.caption ? <figcaption>{inline(figure.caption)}</figcaption> : null}
            </figure>
          ) : null}
          <P text={section.closing} />
        </div>
      </div>
    </section>
  );
}

export function Sections({ sections, bandFrom }: { sections: Section[]; bandFrom?: number }) {
  return (
    <>
      {sections.map((section, index) => (
        <SectionBlock key={section.id} section={section} tone={bandFrom !== undefined && index >= bandFrom ? "band" : undefined} />
      ))}
    </>
  );
}

export function Faq({
  id = "faq",
  headingAnchor,
  items,
  title = "Questions",
  mid,
}: {
  id?: string;
  headingAnchor?: string;
  items?: { question: string; answer: string }[];
  title?: string;
  /** A figure the questions explain, shown between the third and fourth answer. */
  mid?: ReactNode;
}) {
  if (!items || !items.length) return null;
  return (
    <section className="pg-section pg-faq" id={id} aria-labelledby={`${id}-h`}>
      <div className="ac-wrap pg-section-inner">
        <div id={headingAnchor} className="pg-section-head">
          <h2 className="pg-h2" id={`${id}-h`}>
            {title}
          </h2>
        </div>
        <div className="pg-section-body">
          <div className="ac-faq">
            {items.slice(0, 3).map((item, index) => (
              <div className="ac-faq-item" key={index}>
                <h3 className="ac-faq-q">{item.question}</h3>
                <p className="ac-faq-a">{inline(item.answer)}</p>
              </div>
            ))}
            {mid}
            {items.slice(3).map((item, index) => (
              <div className="ac-faq-item" key={index + 3}>
                <h3 className="ac-faq-q">{item.question}</h3>
                <p className="ac-faq-a">{inline(item.answer)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The page's last action: the tool's own verb, pointing back at the tool. */
export function ToolReturn({ label, hint }: { label: string; hint?: string }) {
  return (
    <section className="pg-return">
      <div className="ac-wrap pg-return-inner">
        <p className="pg-return-hint">{hint}</p>
        <Link className="ss-primary pg-return-cta" href="#tool">
          {label}
        </Link>
      </div>
    </section>
  );
}

export function Band({ children, tone = "dark" }: { children: ReactNode; tone?: "dark" | "soft" }) {
  return (
    <section className={`pg-band pg-band-${tone}`}>
      <div className="ac-wrap pg-band-inner">{children}</div>
    </section>
  );
}
