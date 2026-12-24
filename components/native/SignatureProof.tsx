"use client";
import { useState } from "react";
const original = "/signature/signature-photo.jpg";
const download = "/signature/signature-cut.png";
const details = [
  { name: "Pen tip", x: 330, y: 705, width: 170, result: "The tapering entry stroke survives, at about 143/255 opacity at its thinnest point (305, 725). It reads lighter than the body of the name, so zoom here first on your own cut." },
  { name: "The dots", x: 834, y: 414, width: 440, result: "Both dots above the letters survive: 206/255 at (668, 420) and 107/255 at (1000, 408), measured at the center pixel." },
  { name: "Paper inside a loop", x: 1042, y: 762, width: 170, result: "The gap inside the g loop stayed transparent — 1/255 of paper tone — so a colored page shows through the hole instead of a gray patch." },
];
export default function SignatureProof() {
  const [split, setSplit] = useState(50);
  return (
    <>
      <p className="pg-body">Drag to compare: the photographed page on the left, the downloaded transparent PNG on the right. The close-ups move with the slider.</p>
      <div className="product-swipe">
        <img src={download} width="1600" height="1200" alt="The cut signature PNG: ink kept, paper transparent" />
        <img src={original} width="1600" height="1200" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} alt="A handwritten pseudonym photographed on paper" />
        <span aria-hidden="true" style={{ left: `${split}%` }} />
        <input type="range" value={split} onChange={e => setSplit(e.target.valueAsNumber)} aria-label="Compare the signature photo and the downloaded PNG" aria-valuetext={`${split}% photo, ${100 - split}% PNG`} />
      </div>
      <p className="pg-body">Each pair shows the same detail on light and dark backgrounds. Coordinates mark the center pixel, measured from the top left.</p>
      {details.map(({ name, x, y, width, result }) => (
        <figure key={name}>
          <figcaption className="pg-body"><strong>{name} ({x}, {y})</strong> — {result}</figcaption>
          <div style={{ display: "flex" }}>
            {["#fafafa", "#20232a"].map(background => (
              <svg key={background} width="50%" viewBox={`${x - width / 2} ${y - width / 4} ${width} ${width / 2}`} aria-hidden="true" style={{ background, overflow: "hidden" }}>
                <image href={download} width="1600" height="1200" />
                <svg x={x - width / 2} y={y - width / 4} width={width * split / 100} height={width / 2} overflow="hidden">
                  <image href={original} x={width / 2 - x} y={width / 4 - y} width="1600" height="1200" />
                </svg>
              </svg>
            ))}
          </div>
        </figure>
      ))}
      <p className="pg-body">Sample drawn and cut for this page: the photo is a handwritten pseudonym on paper, and the PNG is this tool's actual first-pass export at the photo's own 1600 × 1200 pixels.</p>
    </>
  );
}
