"use client";

import { useState } from "react";

export default function ProductDetail() {
  const [split, setSplit] = useState(20);
  return (
    <figure className="product-detail">
      <div className="product-swipe">
        <img width="420" height="280" loading="lazy" src="/images/earbuds/cut.png" alt="Automatic cut on dark gray, with some white plastic missing" />
        <img width="420" height="280" loading="lazy" src="/images/earbuds/original.png" alt="The same detail of the white earbuds before removal" style={{clipPath:`inset(0 ${100-split}% 0 0)`}} />
        <svg aria-hidden="true" viewBox="140 250 420 280" style={{position:'absolute', inset:0, width:'100%', height:'100%', pointerEvents:'none'}}>
          {[{x:340, label:'A'}, {x:280, label:'B'}].map(({x,label}) => (
            <g key={label} transform={`translate(${x+.5} 350.5)`} fill="#24272b" stroke="white" strokeWidth="2">
              <circle r="5" />
              <circle cy="-23" r="14" />
              <text y="-16" textAnchor="middle" fill="white" stroke="none" fontSize="20" fontWeight="bold">{label}</text>
            </g>
          ))}
        </svg>
        <span aria-hidden="true" style={{left:`${split}%`}}>↔</span>
        <input type="range" min="0" max="100" value={split} onChange={e=>setSplit(e.target.valueAsNumber)} aria-label="Compare original earbuds with the automatic cut" aria-valuetext={`${split}% original, ${100-split}% cut`} />
      </div>
      <figcaption>
        Drag right for the <a href="/images/earbuds/photo.jpg">original photo</a> or left for the cut on dark gray.<br />
        <strong>A · Shell</strong> (340, 350): 250/255 opacity<br />
        <strong>B · Gap</strong> (280, 350): 1/255 opacity, a trace of background<br />
        Pixels count right and down from (0, 0) at the top left of the full PNG. Alpha runs from 0 (transparent) to 255 (opaque).<br />
        To check, open the <a href="/images/earbuds/download.png">unedited PNG</a> in an editor that reads alpha and sample one pixel at each coordinate.
      </figcaption>
    </figure>
  );
}
