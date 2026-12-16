import type { PageContent } from "@/lib/content";
import { Faq, PageIntro, Sections, type Section } from "./PageParts";
import { inline } from "./inline";

// A document page (privacy, terms, cookies, refunds): the visitor came to read
// one clause, not to be sold to. The page leads with the h1 and the approved
// lede, then an index of its own sections beside the text, so a desktop reader
// can jump straight to the clause and the lines stay at a reading measure.

type AnyContent = PageContent & { h1?: string; heroText?: string };

export function DocBody({
  content,
  note,
  lastModified,
}: {
  content: AnyContent;
  note?: string;
  lastModified?: string;
}) {
  const sections = (content.sections ?? []) as unknown as Section[];

  return (
    <>
      <PageIntro title={content.h1 ?? content.title} lead={content.heroText} />
      <div className="ac-wrap doc-layout">
        <nav className="doc-index" aria-label="On this page">
          <p className="doc-index-h">On this page</p>
          <ol className="doc-index-list">
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.title}</a>
              </li>
            ))}
            {content.faq?.length ? (
              <li>
                <a href="#faq">Questions</a>
              </li>
            ) : null}
          </ol>
        </nav>
        <article className="doc-text">
          {lastModified ? (
            <p className="pg-hero-note">
              Last updated <time dateTime={lastModified}>{new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(lastModified))}</time>
            </p>
          ) : null}
          <Sections sections={sections} />
          <Faq items={content.faq} title="Questions" />
          {note ? <p className="doc-note">{inline(note)}</p> : null}
        </article>
      </div>
    </>
  );
}
