"use client";

import { useRef, useState } from "react";
import type { ReactElement } from "react";

/** Competitor-style before/after proof: ONE image, a split the visitor drags. */
export function BeforeAfter({
  before,
  after,
  alt,
  caption,
  checker,
}: {
  before: string;
  after: string;
  alt: string;
  caption?: ReactElement | string;
  checker?: boolean;
}): ReactElement {
  const [pos, setPos] = useState(50);
  const stage = useRef<HTMLDivElement>(null);

  const drag = (clientX: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };

  return (
    <figure className={"beforeafter" + (checker ? " ex-checker" : "")} data-before-after>
      <div
        className="ba-stage"
        ref={stage}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) drag(e.clientX);
        }}
      >
        <img className="ba-img" src={before} alt={alt} draggable={false} loading="lazy" />
        <div className="ba-after" style={{ width: pos + "%" }} aria-hidden={pos <= 0}>
          <img className="ba-img" src={after} alt="" draggable={false} loading="lazy" />
        </div>
        <div className="ba-handle" style={{ left: pos + "%" }} aria-hidden="true" />
        <span className="ba-tag ba-tag-before" aria-hidden="true">
          Before
        </span>
        <span className="ba-tag ba-tag-after" aria-hidden="true">
          After
        </span>
        <input
          type="range"
          className="ba-range"
          min={0}
          max={100}
          value={Math.round(pos)}
          onChange={(e) => setPos(Number(e.target.value))}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          aria-label="Drag to compare before and after"
          aria-valuetext={`${Math.round(pos)}% after shown`}
        />
      </div>
      {caption ? <figcaption className="ba-caption">{caption}</figcaption> : null}
    </figure>
  );
}
