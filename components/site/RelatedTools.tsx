import type { ReactElement } from "react";

// Visible internal "Related tools" links between the site's four tool pages.
// Pure server component: static anchors, no client script.

export type RelatedTool = { href: string; label: string; desc: string };

export const RELATED_TOOLS: RelatedTool[] = [
  {
    href: "/transparent-png/",
    label: "Transparent PNG Maker",
    desc: "Remove a photo's background and export a real transparent PNG.",
  },
  {
    href: "/remove-object-from-photo/",
    label: "Remove Object from Photo",
    desc: "Brush anything out of a picture and let the background fill the gap.",
  },
  {
    href: "/video-background-remover/",
    label: "Video Background Remover",
    desc: "Turn a clip's background transparent, frame by frame.",
  },
  {
    href: "/remove-object-from-video/",
    label: "Remove Object from Video",
    desc: "Erase an object from a video and let the scene fill in behind it.",
  },
];

export function RelatedTools({ exclude }: { exclude?: string }): ReactElement {
  const tools = RELATED_TOOLS.filter((t) => t.href !== exclude);
  return (
    <section className="wrap related" aria-labelledby="related-tools-h">
      <h2 id="related-tools-h">Related tools</h2>
      <ul className="related-list">
        {tools.map((t) => (
          <li key={t.href} className="related-item">
            <a href={t.href}>{t.label}</a>
            <span>{t.desc}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
