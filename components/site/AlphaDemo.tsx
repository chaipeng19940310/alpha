// A code-drawn answer to the question "What you get back" asks: what a real
// alpha channel gives you that a painted white box does not. The same cut-out
// subject twice — once with the background faked as white pixels, once with
// the transparency the free cut actually saves. Drawn with the site's own
// tokens; the checkerboard is an inline SVG pattern, never a CSS gradient.
export default function AlphaDemo() {
  return (
    <figure className="ac-picture pg-figure pg-figure-alpha">
      <svg viewBox="0 0 640 264" role="img" aria-label="Diagram: the same cut-out vase as two files — left, the background painted white so a white box follows the product; right, a real alpha channel shown over a transparency checkerboard.">
        <defs>
          <pattern id="alpha-check" width="20" height="20" patternUnits="userSpaceOnUse">
            <rect width="20" height="20" fill="var(--ac-check-a, #ffffff)" />
            <rect x="10" width="10" height="10" fill="var(--ac-check-b, #dfe3dc)" />
            <rect y="10" width="10" height="10" fill="var(--ac-check-b, #dfe3dc)" />
          </pattern>
          <path
            id="alpha-vase"
            d="M0,-64 C21,-60 29,-44 29,-27 C29,-12 15,-5 15,6 C33,12 39,27 39,42 L-39,42 C-39,27 -33,12 -15,6 C-15,-5 -29,-12 -29,-27 C-29,-44 -21,-60 0,-64 Z"
          />
        </defs>

        {/* left: the white box baked into the file */}
        <g>
          <rect x="10" y="10" width="290" height="204" rx="14" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
          <use href="#alpha-vase" transform="translate(155 136)" fill="var(--text)" />
          <text x="155" y="244" textAnchor="middle" fontSize="15" fill="var(--muted)">
            A white box faked onto the photo
          </text>
        </g>

        {/* right: the real alpha channel, checkerboard = transparent */}
        <g>
          <rect x="340" y="10" width="290" height="204" rx="14" fill="url(#alpha-check)" stroke="var(--line)" strokeWidth="1.5" />
          <use href="#alpha-vase" transform="translate(485 136)" fill="var(--text)" />
          <text x="485" y="244" textAnchor="middle" fontSize="15" fill="var(--muted)">
            The real alpha channel
          </text>
        </g>
      </svg>
      <figcaption>
        The same cut-out saved two ways. Left, the background is really white pixels, so a white box follows the
        product onto every page you drop it on. Right, the free cut&rsquo;s real alpha channel: the checkerboard is
        exactly what your design tool sees as transparent.
      </figcaption>
    </figure>
  );
}
