// MEASURE: the PNG the tool hands out is a real transparent RGBA image at the
// source dimensions, and it is not blank. Decoded here independently of the
// page: PNG chunks + zlib, no library.
import { chromium } from "playwright";
import fs from "node:fs";
import zlib from "node:zlib";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");

function decode(buf) {
  if (buf.slice(0, 8).toString("latin1") !== "\x89PNG\r\n\x1a\n") throw new Error("not a PNG");
  let off = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.slice(off + 4, off + 8).toString("latin1");
    const data = buf.slice(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 4)) throw new Error(`bitDepth ${bitDepth} colorType ${colorType}`);
  const channels = colorType === 6 ? 4 : 2;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * channels);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    const line = raw.slice(pos, pos + stride);
    pos += stride;
    const cur = out.slice(y * stride, (y + 1) * stride);
    const prev = y > 0 ? out.slice((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      const v = line[x];
      let r;
      switch (filter) {
        case 0: r = v; break;
        case 1: r = v + a; break;
        case 2: r = v + b; break;
        case 3: r = v + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: throw new Error(`filter ${filter}`);
      }
      cur[x] = r & 0xff;
    }
  }
  return { width, height, channels, pixels: out };
}

function measureAlpha(img) {
  const step = img.channels;
  let transparent = 0, opaque = 0;
  const total = img.width * img.height;
  for (let i = 0; i < total; i++) {
    const a = img.pixels[i * step + step - 1];
    if (a < 16) transparent++;
    else if (a > 240) opaque++;
  }
  return { transparentShare: transparent / total, opaqueShare: opaque / total };
}

function line(name, passed, value, unit, detail) {
  console.log(`MEASURE ${JSON.stringify({ name, ok: passed, value, unit, detail })}`);
  return passed;
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
let pass = true;
try {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.locator(".ac-sample-link").first().click();
  await page.waitForSelector('[data-tool-result][data-state="ready"][data-tool-output]', { timeout: 420000 });
  const canvasDims = await page.evaluate(() => {
    const c = document.querySelector("[data-tool-output] canvas");
    return { w: c.width, h: c.height };
  });
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    page.locator("[data-download]").first().click(),
  ]);
  const buf = fs.readFileSync(await download.path());
  const img = decode(buf);
  const alpha = measureAlpha(img);
  pass = line("png dimensions match the cut", img.width === canvasDims.w && img.height === canvasDims.h, img.width, "px wide", `cut ${canvasDims.w}x${canvasDims.h}, file ${img.width}x${img.height}, ${buf.length} B`) && pass;
  pass = line("png is rgba with an alpha channel", img.channels === 4, img.channels, "channels", "colorType 6 expected") && pass;
  pass = line("cutout has transparent pixels around the subject", alpha.transparentShare > 0.02, Number(alpha.transparentShare.toFixed(3)), "share", "bounds >0.02 of the canvas") && pass;
  pass = line("cutout keeps the subject (not blank)", alpha.opaqueShare > 0.05, Number(alpha.opaqueShare.toFixed(3)), "share", "bounds >0.05 of the canvas") && pass;
} catch (err) {
  pass = line("png measurement", false, 0, "", String(err).slice(0, 200)) && pass;
} finally {
  await browser.close();
}
process.exit(pass ? 0 : 1);
