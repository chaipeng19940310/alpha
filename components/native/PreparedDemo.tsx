"use client";

import { useState } from "react";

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
  const [loaded, setLoaded] = useState({ before: false, after: false });
  const [failed, setFailed] = useState(false);
  const ready = !failed && loaded.before && loaded.after;
  const decoded = (key: "before" | "after") => setLoaded(prev => ({ ...prev, [key]: true }));
  const format = pair.after.split(".").pop()!;
  return <div className="resultpane" data-result="" data-state={failed ? "error" : ready ? "success" : "loading"} data-result-kind="prepared-demo">
    <strong>{pair.name} · prepared example</strong>
    <p role="status">{failed ? "This example could not be opened. Try again or choose your own file." : !ready ? "Opening the original and its finished export…" : before ? "Original" : pair.alpha ? "Background removed · transparent export" : "Object removed · background filled"}</p>
    {!failed && <div className="resultstage checker">{(["before", "after"] as const).map(key => <div key={key} hidden={(key === "before") !== before}>
      {pair.video ? <video controls playsInline preload="auto" src={pair[key]} aria-label={`${pair.name}, ${key}`} onLoadedData={() => decoded(key)} onError={() => setFailed(true)} style={{maxWidth:"100%",maxHeight:280}} /> : <img src={pair[key]} alt={`${pair.name}, ${key}`} onLoad={() => decoded(key)} onError={() => setFailed(true)} style={{maxWidth:"100%",maxHeight:280}} />}
    </div>)}</div>}
    {ready && <><button type="button" onClick={e => { e.currentTarget.parentElement?.querySelectorAll("video").forEach(v => v.pause()); setBefore(!before); }}>{before ? "Show result" : "Compare original"}</button> <a className="dl" data-tool-download="" href={pair.after} download={`alphacut-example.${format}`}>Download sample {format.toUpperCase()}</a> </>}
    <button type="button" onClick={close}>Close example</button>
  </div>;
}
