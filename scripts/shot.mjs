import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { mkdirSync } from "node:fs";

const root = "dist";
const mime = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".svg": "image/svg+xml", ".txt": "text/plain", ".json": "application/json",
  ".webm": "video/webm", ".ico": "image/x-icon", ".mp4": "video/mp4",
};
const srv = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let f = join(root, p);
    if (p.endsWith("/")) f = join(root, p, "index.html");
    const data = await readFile(f);
    res.writeHead(200, { "content-type": mime[extname(f)] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("no");
  }
});
await new Promise((r) => srv.listen(4173, r));
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch();
const pages = [
  ["home-1440", "/", 1440, 900, false],
  ["home-390", "/", 390, 844, false],
  ["pricing-1440", "/pricing/", 1440, 900, true],
  ["contact-1440", "/contact/", 1440, 900, false],
  ["account-1440", "/account/", 1440, 900, false],
  ["privacy-1440", "/privacy/", 1440, 900, false],
  ["cookies-1440", "/cookies/", 1440, 900, false],
  ["refunds-1440", "/refunds/", 1440, 900, false],
  ["terms-1440", "/terms/", 1440, 900, false],
];
for (const [name, path, w, h, full] of pages) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  await page.goto("http://localhost:4173" + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `shots/${name}.jpg`, type: "jpeg", quality: 70, fullPage: full });
  await ctx.close();
}
await browser.close();
srv.close();
console.log("shots done");
