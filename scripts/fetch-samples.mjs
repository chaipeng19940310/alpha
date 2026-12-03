// One-time fetch of the bench's real sample files from the NASA Image Library
// (public domain). The files land in public/samples/ and are committed with
// their credit. Run: node scripts/fetch-samples.mjs
import { mkdir, writeFile } from "node:fs/promises";

const dir = "public/samples";
await mkdir(dir, { recursive: true });
const UA = { headers: { "user-agent": "alphacut-site-build/1.0 (sample fetch)" } };
const saved = [];

async function json(url) {
  const r = await fetch(url, UA);
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  return r.json();
}

// --- two real photos: astronaut official portraits (plain backdrop) ---
const imgSearch = await json(
  "https://images-api.nasa.gov/search?q=astronaut%20official%20portrait&media_type=image&page_size=40",
);
let n = 0;
for (const item of imgSearch.collection.items) {
  if (n >= 2) break;
  const d = item.data?.[0];
  if (!d || !item.links?.length) continue;
  if (!/portrait/i.test(d.title ?? "")) continue;
  const base = item.links[0].href;
  let done = false;
  for (const size of ["~medium", "~small", "~thumb"]) {
    const url = base.replace(/~(thumb|small|medium|orig)/, size);
    try {
      const r = await fetch(url, UA);
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 60_000) continue;
      const name = `sample-photo-${n + 1}.jpg`;
      await writeFile(`${dir}/${name}`, buf);
      saved.push({
        file: name,
        bytes: buf.length,
        credit: `NASA — ${d.title} (nasa_id ${d.nasa_id ?? "n/a"})`,
        url,
      });
      n += 1;
      done = true;
      break;
    } catch {
      /* try next size */
    }
  }
  if (!done) console.log(`skip (no size worked): ${d.title}`);
}

// --- one real clip: a spacewalk, for the video job ---
const vidSearch = await json(
  "https://images-api.nasa.gov/search?q=spacewalk%20expedition&media_type=video&page_size=20",
);
let vdone = false;
for (const item of vidSearch.collection.items) {
  if (vdone) break;
  const d = item.data?.[0];
  if (!d) continue;
  let assets;
  try {
    assets = await json(item.href);
    if (!Array.isArray(assets)) assets = await json(`${item.href}.json`);
  } catch {
    continue;
  }
  if (!Array.isArray(assets)) continue;
  const candidates = assets
    .filter((a) => typeof a === "string" && /\.mp4$/.test(a))
    .filter((a) => /~(preview|mobile)\.mp4$/.test(a))
    .concat(assets.filter((a) => typeof a === "string" && /\.mp4$/.test(a)));
  for (const url of candidates.slice(0, 4)) {
    try {
      const head = await fetch(url, { ...UA, method: "HEAD" });
      const len = Number(head.headers.get("content-length") ?? 0);
      if (len > 8_000_000) continue;
      const r = await fetch(url, UA);
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 200_000) continue;
      await writeFile(`${dir}/sample-clip.mp4`, buf);
      saved.push({
        file: "sample-clip.mp4",
        bytes: buf.length,
        credit: `NASA — ${d.title} (nasa_id ${d.nasa_id ?? "n/a"})`,
        url,
      });
      vdone = true;
      break;
    } catch {
      /* next candidate */
    }
  }
}

console.log(JSON.stringify(saved, null, 1));
if (saved.length < 2) {
  console.error("FEW_SAMPLES_SAVED");
  process.exit(1);
}
