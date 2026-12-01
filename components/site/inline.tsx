import type { ReactNode } from "react";

// Approved copy carries inline markdown links ([label](href)). This renders
// them as real anchors; external links open in a new tab, internal links stay.
const MD_LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export function inline(text: string): ReactNode {
  if (!text.includes("[")) return text;
  const parts: ReactNode[] = [];
  let last = 0;
  let k = 0;
  MD_LINK.lastIndex = 0;
  let m = MD_LINK.exec(text);
  while (m !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const href = m[2];
    const external = /^https?:\/\//i.test(href);
    parts.push(
      <a
        key={`l${k++}`}
        href={href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {m[1]}
      </a>,
    );
    last = m.index + m[0].length;
    m = MD_LINK.exec(text);
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
