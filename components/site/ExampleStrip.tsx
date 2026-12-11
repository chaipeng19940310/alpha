"use client";

// The site's own sample photos, offered as the examples a visitor can run: a
// press loads that exact file into the tool above and the cut happens there,
// so the before and the after are one file, never a borrowed result.

export type ExampleImage = { src: string; alt?: string; caption?: string };

export function ExampleStrip({ examples }: { examples: ExampleImage[] }) {
  const run = (src: string) => {
    document.dispatchEvent(new CustomEvent<string>("ac:sample", { detail: src }));
    document.getElementById("tool")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <ul className="ac-examples">
      {examples.map((example) => (
        <li className="ac-example" key={example.src}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={example.src} alt={example.alt ?? ""} loading="lazy" width={480} height={320} />
          <div className="ac-example-foot">
            <span className="ac-example-caption">{example.caption ?? ""}</span>
            <button type="button" className="ss-secondary ac-example-btn" onClick={() => run(example.src)}>
              Cut this photo
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default ExampleStrip;
