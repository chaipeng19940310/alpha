// The design's recipe (the platform links this sheet beside globals.css).
// The approved design direction (lib/site-config.json visual): a darkroom
// studio — near-black blue-green ground #0a1418, surfaces #122229 / #1a2e36,
// pale text #e9eef1, one amber accent #f2b544, a teal secondary #3aa8a0,
// Gabarito display over Figtree text, one 14px radius on cards and 10px on
// controls. Amber carries hover (lighter) and pressed (deeper) states so the
// primary keeps one hue through its states.
export const recipeStyles: string =
  ":root{--background:#0a1418;--surface:#122229;--surface-2:#1a2e36;--text:#e9eef1;--text-dim:#a9bcc4;--accent:#f2b544;--on-accent:#231a05;--secondary:#3aa8a0;--radius-card:14px;--radius-control:10px;--space-1:4px;--space-2:8px;--space-3:16px;--space-4:24px;--space-5:40px;--space-6:64px;--font-display:'Gabarito',system-ui,sans-serif;--font-body:'Figtree','Segoe UI',sans-serif}" +
  "html{background:var(--background);color:var(--text);font-family:var(--font-body);font-size:17px;line-height:1.6}" +
  "h1,h2,h3{font-family:var(--font-display);font-weight:700;letter-spacing:-0.01em;text-wrap:balance;line-height:1.15}" +
  "p,li,figcaption{text-wrap:pretty}" +
  "a{color:var(--text);text-decoration-thickness:1px;text-underline-offset:3px}a:hover{color:var(--accent)}" +
  ":focus-visible{outline:2px solid var(--accent);outline-offset:2px}" +
  ".btn{min-height:44px;border-radius:var(--radius-control);border:1px solid transparent;padding:12px 24px;font-family:var(--font-body);font-size:16px;font-weight:600;cursor:pointer;transition:background-color .15s ease,border-color .15s ease,color .15s ease}" +
  ".btn-primary{background:var(--accent);color:var(--on-accent)}.btn-primary:hover{background:#f6c25e}.btn-primary:active{background:#d9a135}" +
  ".btn-primary[aria-disabled=true]{background:none;border:1.5px solid #5c4a22;color:#b7a877;cursor:not-allowed}" +
  ".btn-secondary{background:none;border:1.5px solid #6c8b97;color:var(--text)}.btn-secondary:hover{border-color:var(--accent);color:var(--accent)}.btn-secondary:active{background:var(--surface-2)}" +
  ".quote-slip{background:var(--surface-2);border-left:3px solid var(--accent);color:var(--text);padding:10px 16px}" +
  // The painting mat is a dark bench top (the photo sits on it while the
  // visitor brushes); the transparency checkerboard belongs to results.
  ".mat{background:#101c22}" +
  "header,footer{border:none}.header-sep{background:#1a2e36;height:2px}" +
  "@media (max-width:900px){table{display:block;overflow-x:auto}table td,table th{white-space:normal}.row-cards td{display:block;border:none;padding:6px 18px}.row-cards td:first-child{font-weight:600;color:var(--text-dim);padding-top:14px}}" +
  "@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}";
