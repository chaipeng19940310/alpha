"use client";

import { useState } from "react";

import { BeforeAfter } from "../site/BeforeAfter";

/** A paired editorial example, never a processing response for a visitor file. */
export type DemoPair = {
  name: string;
  before: string;
  after: string;
  video: boolean;
  alpha: boolean;
};

export default function PreparedDemo({ pair, close }: { pair: DemoPair; close: () => void }) {
  const [before, setBefore] = useState(false);
  const [failed, setFailed] = useState(false);
  const format = pair.after.split(".").pop()!;
  const done = pair.alpha ? "Background removed · transparent export" : "Object removed · background filled";
  return (
    <div className="resultpane" data-result="" data-state={failed ? "error" : "success"} data-result-kind="prepared-demo">
      <strong>{pair.name} · prepared example</strong>
      <p role="status">
        {failed
          ? "This example could not be opened. Try again or choose your own file."
          : pair.video
            ? before
              ? "Original clip"
              : done
            : "Drag the split to compare the original with the finished export."}
      </p>
      {failed ? null : pair.video ? (
        <div className="resultstage checker">
          <video
            key="before"
            controls
            playsInline
            preload="auto"
            src={pair.before}
            aria-label={`${pair.name}, original clip`}
            hidden={before}
            onError={() => setFailed(true)}
            style={{ maxWidth: "100%", maxHeight: 280 }}
          />
          <video
            key="after"
            controls
            playsInline
            preload="auto"
            src={pair.after}
            aria-label={`${pair.name}, finished export`}
            hidden={!before}
            onError={() => setFailed(true)}
            style={{ maxWidth: "100%", maxHeight: 280 }}
          />
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.parentElement?.querySelectorAll("video").forEach((v) => v.pause());
              setBefore(!before);
            }}
          >
            {before ? "Show result" : "Compare original"}
          </button>
        </div>
      ) : (
        <BeforeAfter before={pair.before} after={pair.after} alt={`${pair.name}, before and after`} checker />
      )}
      <a className="dl" data-tool-download="" href={pair.after} download={`alphacut-example.${format}`}>
        Download sample {format.toUpperCase()}
      </a>{" "}
      <button type="button" onClick={close}>
        Close example
      </button>
    </div>
  );
}
