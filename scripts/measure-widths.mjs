// Measure text-block widths on a built page so one-measure advice can be
// fixed at the exact offenders. Run: node scripts/measure-widths.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";

const root = "dist";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webm": "video/webm", ".txt": "text/plain", ".xml": "application/xml", ".json": "application/json" };
const srv = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  try {
    const f = await readFile(join(root, p));
    res.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" });
    res.end(f);
  } catch {
    res.writeHead(404); res.end("no");
  }
});
await new Promise((r) => srv.listen(4199, r));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
for (const route of ["/", "/pricing/"]) {
  await page.goto("http://localhost:4199" + route, { waitUntil: "networkidle" });
  const rows = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll("h1, h2, h3, p, li")) {
      if (el.closest("table") || el.closest("nav") || el.closest("footer")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none") continue;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || !el.textContent.trim()) continue;
      out.push({ tag: el.tagName, cls: String(el.className || ""), w: Math.round(r.width), text: el.textContent.trim().slice(0, 40) });
    }
    return out;
  });
  const byWidth = {};
  for (const r of rows) (byWidth[r.w] ??= []).push(r);
  console.log("== " + route + " ==");
  for (const w of Object.keys(byWidth).map(Number).sort((a, b) => b - a).slice(0, 8)) {
    const g = byWidth[w];
    console.log(`  ${w}px x${g.length}: ${g.slice(0, 3).map((x) => `${x.tag}.${x.cls} "${x.text}"`).join(" | ")}`);
  }
}
await browser.close();
srv.close();
