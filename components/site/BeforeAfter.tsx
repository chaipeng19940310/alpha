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
  onActivate,
}: {
  before: string;
  after: string;
  alt: string;
  caption?: ReactElement | string;
  checker?: boolean;
  onActivate?: () => void;
}): ReactElement {
  const [pos, setPos] = useState(50);
  const stage = useRef<HTMLDivElement>(null);
  const tap = useRef<{ x: number; y: number } | null>(null);

  // A tap that is not a drag asks for the visitor's own photo, so the proof
  // reads as the way in and never as a dead picture. It has to run on
  // pointerup: a touch on the range input does not fire a click at all (iOS
  // Chrome and Chromium's own touch emulation both stay silent), which is why
  // tapping the sample picture did nothing for the visitor. Only touch screens
  // do it — with a mouse the same press drags the split.
  const activateOnTap = (clientX: number, clientY: number) => {
    const start = tap.current;
    tap.current = null;
    if (!start || !onActivate) return;
    if (Math.abs(clientX - start.x) >= 10 || Math.abs(clientY - start.y) >= 10) return;
    const coarse =
      typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(pointer: coarse)").matches
        : false;
    if (coarse) onActivate();
  };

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
          tap.current = { x: e.clientX, y: e.clientY };
          drag(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) drag(e.clientX);
        }}
        onPointerUp={(e) => activateOnTap(e.clientX, e.clientY)}
        onPointerCancel={() => {
          tap.current = null;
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
          onClick={(e) => e.stopPropagation()}
          aria-label="Drag to compare before and after"
          aria-valuetext={`${Math.round(pos)}% after shown`}
        />
      </div>
      {caption ? <figcaption className="ba-caption">{caption}</figcaption> : null}
    </figure>
  );
}
