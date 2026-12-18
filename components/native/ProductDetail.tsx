"use client";

import { useState } from "react";

export default function ProductDetail() {
  const [split, setSplit] = useState(45);
  return (
    <figure className="product-detail">
      <div className="product-swipe">
        <img width="420" height="280" loading="lazy" src="/images/earbuds/cut.png" alt="Automatic cut on dark gray, with some white plastic missing" />
        <img width="420" height="280" loading="lazy" src="/images/earbuds/original.png" alt="The same detail of the white earbuds before removal" style={{clipPath:`inset(0 ${100-split}% 0 0)`}} />
        <span aria-hidden="true" style={{left:`${split}%`}}>↔</span>
        <input type="range" min="0" max="100" value={split} onChange={e=>setSplit(e.target.valueAsNumber)} aria-label="Compare original earbuds with the automatic cut" aria-valuetext={`${split}% original, ${100-split}% cut`} />
      </div>
      <figcaption>Drag right for the <a href="/images/earbuds/photo.jpg">original photo</a> or left for the same detail from the downloaded PNG before touch-ups. Dark gray shows through transparent pixels.</figcaption>
    </figure>
  );
}
