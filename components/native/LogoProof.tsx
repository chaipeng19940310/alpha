"use client";
import { useState } from "react";
const original = "/logo/Eco-Shop_Logo.jpg";
const download = "/logo/first-pass.png";
const details = [
  { name: "First o · counter", x: 1860, y: 700, width: 450, result: "Red remains inside the letter (242/255 opacity). Use Erase here for an open hole." },
  { name: "White fill", x: 1740, y: 700, width: 240, result: "The white stroke stays fully opaque (255/255). Keep the eraser off this area." },
  { name: "Thin white line", x: 3984, y: 430, width: 84, result: "The nine white pixels across this line survive, but are partly transparent (225–247/255)." },
];
export default function LogoProof() {
  const [split, setSplit] = useState(50);
  return (
    <>
      <p className="pg-body">Drag to compare: original on the left, downloaded PNG on the right. The close-ups move with the slider.</p>
      <div className="product-swipe">
        <img src={download} width="4800" height="1396" alt="First-pass Eco-Shop PNG against charcoal" />
        <img src={original} width="4800" height="1396" style={{clipPath:`inset(0 ${100-split}% 0 0)`}} alt="Original white Eco-Shop lettering on red" />
        <span aria-hidden="true" style={{ left: `${split}%` }} />
        <input type="range" value={split} onChange={e => setSplit(e.target.valueAsNumber)} aria-label="Compare Eco-Shop original and downloaded PNG" aria-valuetext={`${split}% original, ${100-split}% PNG`} />
      </div>
      <p className="pg-body">Each pair shows the same detail on light and dark backgrounds. Coordinates mark the center pixel, measured from the top left.</p>
      {details.map(({ name, x, y, width, result }) => (
        <figure key={name}>
          <figcaption className="pg-body"><strong>{name} ({x}, {y})</strong> — {result}</figcaption>
          <div style={{ display: "flex" }}>
            {["#fafafa", "#20232a"].map(background => (
              <svg key={background} width="50%" viewBox={`${x-width/2} ${y-width/4} ${width} ${width/2}`} aria-hidden="true" style={{ background, overflow:"hidden" }}>
                <image href={download} width="4800" height="1396" />
                <svg x={x-width/2} y={y-width/4} width={width*split/100} height={width/2} overflow="hidden">
                  <image href={original} x={width/2-x} y={width/4-y} width="4800" height="1396" />
                </svg>
              </svg>
            ))}
          </div>
        </figure>
      ))}
      <p className="pg-body"><a href="https://commons.wikimedia.org/wiki/File:Eco-Shop_Logo.jpg">Eco-Shop Logo by Stella Soon</a> via Wikimedia Commons. Original, background removal and detail crops licensed under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. No endorsement implied.</p>
    </>
  );
}
