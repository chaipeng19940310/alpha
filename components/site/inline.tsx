import type { ReactNode } from "react";
import Link from "next/link";

// Approved copy marks links as [label](/path/). The page writes them as real
// anchors, in the site's own type, with **bold** kept for the few lead-ins.
const TOKEN = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;

function LinkOrAnchor({ href, children }: { href: string; children: ReactNode }) {
  // The site's API endpoints are not page routes: send them as a plain full-page
  // anchor, exactly as written (next/link would rewrite /api/pay/portal to the
  // page form /api/pay/portal/ and route it through the page router).
  if (href.startsWith("/api/")) {
    return <a href={href}>{children}</a>;
  }
  if (href.startsWith("/") || href.startsWith("#")) {
    return <Link href={href}>{children}</Link>;
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/** Approved copy as nodes: links and bold, everything else plain text. */
export function inline(text: string | undefined | null): ReactNode[] {
  const value = String(text ?? "");
  if (!value) return [];
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let key = 0;
  for (const match of value.matchAll(TOKEN)) {
    const at = match.index ?? 0;
    if (at > cursor) nodes.push(value.slice(cursor, at));
    if (match[1] !== undefined && match[2] !== undefined) {
      nodes.push(
        <LinkOrAnchor key={`l${key++}`} href={match[2]}>
          {match[1]}
        </LinkOrAnchor>,
      );
    } else if (match[3] !== undefined) {
      nodes.push(<strong key={`b${key++}`}>{match[3]}</strong>);
    }
    cursor = at + match[0].length;
  }
  if (cursor < value.length) nodes.push(value.slice(cursor));
  return nodes;
}

/** A paragraph of approved copy. */
export function P({ text, className = "pg-body" }: { text?: string; className?: string }) {
  if (!text) return null;
  return <p className={className}>{inline(text)}</p>;
}
