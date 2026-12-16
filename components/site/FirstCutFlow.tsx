// A code-drawn answer to the FAQ question "Why is the first cut slower than
// the second?": the model reaches the browser once, the browser caches it,
// and later cuts start straight away. Same figure language as AlphaDemo.
export default function FirstCutFlow() {
  return (
    <figure className="ac-picture pg-figure pg-figure-flow">
      <svg
        viewBox="0 0 640 118"
        role="img"
        aria-label="Diagram: first cut — the model arrives in your browser; then your browser caches it; later cuts start straight away."
      >
        <defs>
          <marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 Z" fill="var(--muted)" />
          </marker>
        </defs>

        <g>
          <rect x="6" y="18" width="188" height="66" rx="14" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
          <text x="100" y="44" textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--text)">First cut</text>
          <text x="100" y="62" textAnchor="middle" fontSize="12.5" fill="var(--muted)">the model arrives</text>
          <text x="100" y="77" textAnchor="middle" fontSize="12.5" fill="var(--muted)">in your browser</text>
        </g>
        <line x1="198" y1="51" x2="226" y2="51" stroke="var(--muted)" strokeWidth="1.5" markerEnd="url(#flow-arrow)" />

        <g>
          <rect x="230" y="18" width="180" height="66" rx="14" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
          <text x="320" y="44" textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--text)">Cached</text>
          <text x="320" y="62" textAnchor="middle" fontSize="12.5" fill="var(--muted)">your browser keeps it</text>
        </g>
        <line x1="414" y1="51" x2="442" y2="51" stroke="var(--muted)" strokeWidth="1.5" markerEnd="url(#flow-arrow)" />

        <g>
          <rect x="446" y="18" width="188" height="66" rx="14" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.5" />
          <text x="540" y="44" textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--text)">Later cuts</text>
          <text x="540" y="62" textAnchor="middle" fontSize="12.5" fill="var(--muted)">start straight away,</text>
          <text x="540" y="77" textAnchor="middle" fontSize="12.5" fill="var(--muted)">nothing to download</text>
        </g>
      </svg>
      <figcaption>
        Why the first cut waits: the model reaches your browser once, your browser caches it, and every cut after
        that starts working right away.
      </figcaption>
    </figure>
  );
}
