#!/usr/bin/env node
/**
 * One-time generator for the home-page "Examples" showcase (public/examples/).
 *
 * Every demo asset is produced from NASA material (public domain), fetched with
 * URL + sha256 pinned below and cached under .cache/examples/. Generated files
 * are committed to public/examples/, so builds never need to re-run this.
 *
 * Sources (all NASA, public domain):
 *  - plane        ED07-0164-05   X-48B blended wing body against clear sky
 *  - balloonVideo GSFC_20160519_SPB_m12262_Balloons~preview.mp4 (480x270 preview)
 *  - balloonStill GSFC_20171208_Archive_e000339~large.jpg (2017 Wanaka campaign)
 *
 * Produced:
 *  img-bg-before.jpg / img-bg-after.png          task 1  image background removal
 *  img-object-before.jpg / img-object-after.jpg  task 2  image object removal + fill
 *  vid-bg-before.mp4 / vid-bg-after.mp4 (+ posters)   task 3  video background removal
 *  vid-object-before.mp4 / vid-object-after.mp4 (+ posters)  task 4  video object removal + fill
 *
 * Run manually with the ffmpeg binary present at .cache/bin/ffmpeg:
 *   node scripts/generate-examples.mjs
 */
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.join(ROOT, '.cache/examples');
const OUT = path.join(ROOT, 'public/examples');
const sharp = createRequire(path.join(ROOT, 'package.json'))('sharp');
const FF = process.env.FFMPEG_BINARY || path.join(ROOT, '.cache/bin/ffmpeg');

const SOURCES = {
  plane: {
    url: 'https://images-assets.nasa.gov/image/ED07-0164-05/ED07-0164-05~medium.jpg',
    sha256: '6b765da679dd3809b482ad2a6b0651af0e69f80519ea7cd6707ff62345b199d2',
    file: 'plane-src.jpg',
    credit: 'NASA / Dryden Flight Research Center, ED07-0164-05 (public domain)',
  },
  balloonVideo: {
    url: 'https://images-assets.nasa.gov/video/GSFC_20160519_SPB_m12262_Balloons/GSFC_20160519_SPB_m12262_Balloons~preview.mp4',
    sha256: '719618ab6c759871b2f51094f9d56b2f138907d0f38e4e74c261f6a6c930c660',
    file: 'balloon.mp4',
    credit: 'NASA Goddard Space Flight Center, GSFC_20160519_SPB_m12262_Balloons (public domain)',
  },
  balloonStill: {
    url: 'https://images-assets.nasa.gov/image/GSFC_20171208_Archive_e000339/GSFC_20171208_Archive_e000339~large.jpg',
    sha256: '002f201c22045e621a61befcfac7b53bdda4a9d4c2e6b4d334ef5ee463646c41',
    file: 'balloon-still.jpg',
    credit: 'NASA Goddard Space Flight Center, GSFC_20171208_Archive_e000338 (public domain)',
  },
};

/** Window constants inside the balloon preview video (480x270, 30 fps).
 *  Both windows are free of NASA captions; the top-right NASA bug is removed by the crop. */
const VID = {
  payload: { start: 44.6, end: 45.92, fps: 30 }, // payload + tether on open blue sky (task 3)
  erase: { start: 44.6, end: 45.92, fps: 30 }, // payload + tether again (task 4) — same clean window as task 3
};
/** Crop removes the NASA bug (top-right, x>428) and any bottom edge stripe. */
const CROP_PAYLOAD = { left: 6, top: 44, width: 422, height: 218 };
// task 4 reuses CROP_PAYLOAD: its erase fill needs the object against smooth sky only
/** Rough balloon outline (in cropped balloon-scene coordinates) for the erase mask. */
const PAYLOAD_ERASE_POLY = [
  // upper tether run (payload hangs from a line that exits the top of frame) — wide: the line sways
  [[190, 0], [264, 0], [268, 108], [204, 108]],
  // payload body: solar panels, box, small fittings below (generous margin; fill is sky)
  [[174, 86], [302, 92], [306, 132], [298, 166], [284, 194], [260, 208], [234, 210],
    [212, 200], [196, 184], [184, 160], [174, 130]],
  // lower tether stub running off the bottom edge
  [[240, 190], [266, 188], [278, 218], [246, 218]],
];

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

async function pinnedSource(key) {
  const s = SOURCES[key];
  const p = path.join(CACHE, s.file);
  if (fs.existsSync(p)) {
    const cur = sha256(fs.readFileSync(p));
    if (s.sha256 !== cur) throw new Error(`cached ${s.file} sha mismatch (${cur}); delete it to re-fetch`);
    return p;
  }
  const res = await fetch(s.url, { headers: { 'user-agent': 'alphacut-site-build/1.0 (NASA public-domain example assets)' } });
  if (!res.ok) throw new Error(`fetch failed ${res.status} for ${s.url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha256(buf);
  if (got !== s.sha256) throw new Error(`sha mismatch for ${s.url}: got ${got}`);
  fs.writeFileSync(p, buf);
  return p;
}

function ffmpeg(args) {
  execFileSync(FF, ['-hide_banner', '-loglevel', 'error', ...args], { stdio: 'inherit' });
}

async function extractFrames(srcP, win, crop, dir) {
  fs.mkdirSync(dir, { recursive: true });
  ffmpeg([
    '-y', '-ss', String(win.start), '-i', srcP, '-t', String(win.end - win.start),
    '-vf', `fps=${win.fps},crop=${crop.width}:${crop.height}:${crop.left}:${crop.top}`,
    path.join(dir, 'f%04d.png'),
  ]);
  const frames = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  if (!frames.length) throw new Error(`no frames extracted (${win.start}..${win.end})`);
  return frames;
}

/** Subject alpha from "not deep-blue sky", tuned to the balloon-launch footage. */
function subjectAlphaFromSky(data, w, h) {
  const a = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const val = Math.max(r, g, b) / 255;
    const blueish = b - Math.max(r, g);
    const skyProb = clamp01((blueish - 12) / 46) * clamp01((val - 0.3) / 0.28);
    a[i] = 1 - skyProb;
  }
  return a;
}

/** Keep only the largest connected alpha>=0.5 component; clear tiny specks. */
function keepLargestComponent(a, w, h) {
  const n = w * h;
  const label = new Int32Array(n).fill(-1);
  const stack = new Int32Array(n);
  let best = -1, bestSize = 0, next = 0;
  for (let s = 0; s < n; s++) {
    if (a[s] < 0.5 || label[s] !== -1) continue;
    let sp = 0, size = 0;
    stack[sp++] = s; label[s] = next;
    while (sp > 0) {
      const i = stack[--sp]; size++;
      const x = i % w, y = (i / w) | 0;
      if (x > 0 && a[i - 1] >= 0.5 && label[i - 1] === -1) { label[i - 1] = next; stack[sp++] = i - 1; }
      if (x < w - 1 && a[i + 1] >= 0.5 && label[i + 1] === -1) { label[i + 1] = next; stack[sp++] = i + 1; }
      if (y > 0 && a[i - w] >= 0.5 && label[i - w] === -1) { label[i - w] = next; stack[sp++] = i - w; }
      if (y < h - 1 && a[i + w] >= 0.5 && label[i + w] === -1) { label[i + w] = next; stack[sp++] = i + w; }
    }
    if (size > bestSize) { bestSize = size; best = next; }
    next++;
  }
  for (let i = 0; i < n; i++) if (a[i] >= 0.5 && label[i] !== best) a[i] = 0;
  return bestSize;
}

function boxBlur(src, w, h, radius, passes = 2) {
  let cur = Float32Array.from(src);
  for (let p = 0; p < passes; p++) {
    const tmp = new Float32Array(cur.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, c = 0;
      for (let dx = -radius; dx <= radius; dx++) { const xx = x + dx; if (xx >= 0 && xx < w) { s += cur[y * w + xx]; c++; } }
      tmp[y * w + x] = s / c;
    }
    const out = new Float32Array(tmp.length);
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
      let s = 0, c = 0;
      for (let dy = -radius; dy <= radius; dy++) { const yy = y + dy; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; c++; } }
      out[y * w + x] = s / c;
    }
    cur = out;
  }
  return cur;
}

/** Separable box morphological close (dilate then erode), radius r. */
function morphOp(a, w, h, r, dilate) {
  const tmp = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = dilate ? 0 : 1;
    for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx;
      if (xx < 0 || xx >= w) continue;
      const s = a[y * w + xx];
      v = dilate ? Math.max(v, s) : Math.min(v, s);
    }
    tmp[y * w + x] = v;
  }
  const out = new Float32Array(a.length);
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    let v = dilate ? 0 : 1;
    for (let dy = -r; dy <= r; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= h) continue;
      const s = tmp[yy * w + x];
      v = dilate ? Math.max(v, s) : Math.min(v, s);
    }
    out[y * w + x] = v;
  }
  return out;
}
function morphClose(a, w, h, r) {
  return morphOp(morphOp(a, w, h, r, true), w, h, r, false);
}

function inPolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Gauss-Seidel smooth fill of masked pixels from surrounding image (init: horizontal interp). */
function laplaceFill(rgb, w, h, mask, iters = 500) {
  const n = w * h;
  const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) { ch[0][i] = rgb[i * 3]; ch[1][i] = rgb[i * 3 + 1]; ch[2][i] = rgb[i * 3 + 2]; }
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (!mask[y * w + x]) { x++; continue; }
      const s = x;
      while (x < w && mask[y * w + x]) x++;
      const e = x;
      for (let c = 0; c < 3; c++) {
        const lv = s > 0 ? ch[c][y * w + s - 1] : e < w ? ch[c][y * w + e] : 128;
        const rv = e < w ? ch[c][y * w + e] : lv;
        for (let xx = s; xx < e; xx++) {
          const t = (xx - s + 1) / (e - s + 1);
          ch[c][y * w + xx] = lv + (rv - lv) * t;
        }
      }
    }
  }
  for (let it = 0; it < iters; it++) {
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      for (let c = 0; c < 3; c++) ch[c][i] = (ch[c][i - 1] + ch[c][i + 1] + ch[c][i - w] + ch[c][i + w]) * 0.25;
    }
  }
  const out = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) { out[i * 3] = ch[0][i]; out[i * 3 + 1] = ch[1][i]; out[i * 3 + 2] = ch[2][i]; }
  return out;
}

/** Sky flood-fill from the borders; returns mask of NON-sky (the object). */
function objectMaskFromSky(data, w, h) {
  const n = w * h;
  const sky = new Uint8Array(n);
  const isSkyLike = (i) => {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = (mx - mn) / (mx || 1), val = mx / 255;
    return val > 0.3 && val < 0.97 && sat > 0.28 && b - r > 24 && b - g > 10;
  };
  const stack = [];
  for (let x = 0; x < w; x++) { if (isSkyLike(x)) sky[x] = 1, stack.push(x); if (isSkyLike((h - 1) * w + x)) sky[(h - 1) * w + x] = 1, stack.push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { if (isSkyLike(y * w)) sky[y * w] = 1, stack.push(y * w); if (isSkyLike(y * w + w - 1)) sky[y * w + w - 1] = 1, stack.push(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % w, y = (i / w) | 0;
    if (x > 0 && !sky[i - 1] && isSkyLike(i - 1)) { sky[i - 1] = 1; stack.push(i - 1); }
    if (x < w - 1 && !sky[i + 1] && isSkyLike(i + 1)) { sky[i + 1] = 1; stack.push(i + 1); }
    if (y > 0 && !sky[i - w] && isSkyLike(i - w)) { sky[i - w] = 1; stack.push(i - w); }
    if (y < h - 1 && !sky[i + w] && isSkyLike(i + w)) { sky[i + w] = 1; stack.push(i + w); }
  }
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = sky[i] ? 0 : 1;
  // drop tiny specks (noise): keep components >= 80 px
  const label = new Int32Array(n).fill(-1);
  const stk = new Int32Array(n);
  let next = 0;
  const sizes = [];
  for (let s = 0; s < n; s++) {
    if (!mask[s] || label[s] !== -1) continue;
    let sp = 0, size = 0;
    stk[sp++] = s; label[s] = next;
    while (sp > 0) {
      const i = stk[--sp]; size++;
      const x = i % w, y = (i / w) | 0;
      if (x > 0 && mask[i - 1] && label[i - 1] === -1) { label[i - 1] = next; stk[sp++] = i - 1; }
      if (x < w - 1 && mask[i + 1] && label[i + 1] === -1) { label[i + 1] = next; stk[sp++] = i + 1; }
      if (y > 0 && mask[i - w] && label[i - w] === -1) { label[i - w] = next; stk[sp++] = i - w; }
      if (y < h - 1 && mask[i + w] && label[i + w] === -1) { label[i + w] = next; stk[sp++] = i + w; }
    }
    sizes[next++] = size;
  }
  for (let i = 0; i < n; i++) if (mask[i] && sizes[label[i]] < 80) mask[i] = 0;
  return mask;
}

function checkerboardRaw(w, h, square = 24) {
  const c1 = [0xe8, 0xec, 0xef], c2 = [0x7d, 0x8b, 0x96]; // matches the page's CSS checker
  const buf = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    const sy = Math.floor(y / square) % 2;
    for (let x = 0; x < w; x++) {
      const c = (sy ^ (Math.floor(x / square) % 2)) ? c1 : c2;
      const i = (y * w + x) * 3;
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
    }
  }
  return buf;
}

async function savePngWithAlpha(rgb, alpha, w, h, out) {
  const a8 = Uint8Array.from(alpha, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255));
  const rgba = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
    .joinChannel(Buffer.from(a8.buffer, a8.byteOffset, a8.byteLength), { raw: { width: w, height: h, channels: 1 } })
    .png({ compressionLevel: 9 }).toBuffer();
  fs.writeFileSync(out, rgba);
}

async function encodePingPong(fwdDir, out, fps, ext = 'jpg') {
  const fwd = fs.readdirSync(fwdDir).filter((f) => f.endsWith('.' + ext)).sort();
  const dir = fwdDir + '-pp';
  fs.mkdirSync(dir, { recursive: true });
  let k = 1;
  const stamp = (i) => String(i).padStart(4, '0');
  for (const f of fwd) fs.copyFileSync(path.join(fwdDir, f), path.join(dir, `f${stamp(k++)}.${ext}`));
  for (let i = fwd.length - 2; i >= 1; i--) fs.copyFileSync(path.join(fwdDir, fwd[i]), path.join(dir, `f${stamp(k++)}.${ext}`));
  ffmpeg(['-y', '-framerate', String(fps), '-i', path.join(dir, `f%04d.${ext}`),
    '-c:v', 'libx264', '-crf', '18', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
}

// pixels below alpha 0.5 not reachable from the image border are interior holes — make them opaque
function fillEnclosedHoles(a, w, h) {
  const n = w * h;
  const outside = new Uint8Array(n);
  const stack = new Int32Array(n);
  let sp = 0;
  const push = (i) => { if (!outside[i] && a[i] < 0.5) { outside[i] = 1; stack[sp++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (sp > 0) {
    const i = stack[--sp];
    const x = i % w, y = (i / w) | 0;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }
  for (let i = 0; i < n; i++) if (a[i] < 0.5 && !outside[i]) a[i] = 1;
}

async function task1ImageBackgroundRemoval() {
  const src = await pinnedSource('balloonStill');
  const meta = await sharp(src).metadata();
  // Tight crop around the balloon: ends above the cloud band / ridge the envelope overlaps,
  // so the background behind the subject is pure blue sky everywhere.
  const cl = Math.round(meta.width * 0.33);
  const ct = Math.round(meta.height * 0.01);
  const cw = Math.round(meta.width * 0.36);
  const ch = Math.round(meta.height * 0.545);
  const base = sharp(src).extract({ left: cl, top: ct, width: cw, height: ch });
  const width = Math.min(640, cw);
  const beforeP = path.join(OUT, 'img-bg-before.jpg');
  await base.clone().resize({ width }).jpeg({ quality: 84 }).toFile(beforeP);
  const { data, info } = await base.clone().resize({ width }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  const alpha = subjectAlphaFromSky(data, w, h);
  keepLargestComponent(alpha, w, h);
  // close thin near-sky crease channels, then make enclosed shadow pockets opaque
  const closed = morphClose(alpha, w, h, 2);
  fillEnclosedHoles(closed, w, h);
  // opaque interior with a softened ~2px edge (no checkerboard ghosts inside the envelope)
  const bin = Uint8Array.from(closed, (v) => (v >= 0.5 ? 255 : 0));
  const softE = boxBlur(bin, w, h, 1, 1);
  for (let i = 0; i < w * h; i++) alpha[i] = softE[i] / 255;
  await savePngWithAlpha(data, alpha, w, h, path.join(OUT, 'img-bg-after.png'));
  console.log('task1 ok', meta.width + 'x' + meta.height, 'crop', cw + 'x' + ch, '->', w + 'x' + h);
}

async function task2ImageObjectRemoval() {
  const src = await pinnedSource('plane');
  const width = 800;
  const { data, info } = await sharp(src).resize({ width }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  const beforeP = path.join(OUT, 'img-object-before.jpg');
  await sharp(data, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 84 }).toFile(beforeP);
  const mask = objectMaskFromSky(data, w, h);
  const filled = laplaceFill(data, w, h, mask, 600);
  const softM = boxBlur(Uint8Array.from(mask, (v) => v * 255), w, h, 1, 1);
  const out = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const t = softM[i] / 255;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = data[i * 3 + c] * (1 - t) + filled[i * 3 + c] * t;
  }
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 84 }).toFile(path.join(OUT, 'img-object-after.jpg'));
  console.log('task2 ok', w + 'x' + h, 'masked px:', mask.reduce((s, v) => s + v, 0));
}

async function task3VideoBackgroundRemoval(srcP) {
  const dir = path.join(CACHE, 'gen/ex3');
  fs.rmSync(dir, { recursive: true, force: true });
  const frames = await extractFrames(srcP, VID.payload, CROP_PAYLOAD, path.join(dir, 'fwd'));
  const { width: w, height: h } = CROP_PAYLOAD;
  const checker = checkerboardRaw(w, h, 18);
  const compDir = path.join(dir, 'comp');
  fs.mkdirSync(compDir, { recursive: true });
  for (let i = 0; i < frames.length; i++) {
    const name = `f${String(i + 1).padStart(4, '0')}.jpg`;
    const { data } = await sharp(path.join(dir, 'fwd', frames[i])).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const alpha = subjectAlphaFromSky(data, w, h);
    keepLargestComponent(alpha, w, h);
    const closed = morphClose(alpha, w, h, 1);
    fillEnclosedHoles(closed, w, h);
    const bin = Uint8Array.from(closed, (v) => (v >= 0.5 ? 255 : 0)); // opaque interior, soft edge
    const softE = boxBlur(bin, w, h, 1, 1);
    for (let p = 0; p < w * h; p++) alpha[p] = softE[p] / 255;
    const rgbaBuf = await sharp(data, { raw: { width: w, height: h, channels: 3 } })
      .joinChannel(Buffer.from(Uint8Array.from(alpha, (v) => Math.round(v * 255))), { raw: { width: w, height: h, channels: 1 } })
      .png().toBuffer();
    await sharp(checker, { raw: { width: w, height: h, channels: 3 } })
      .composite([{ input: rgbaBuf }])
      .jpeg({ quality: 90 }).toFile(path.join(compDir, name));
  }
  // posters from the middle of the forward run
  const midIdx = Math.floor(frames.length / 2);
  const midFrame = path.join(dir, 'fwd', frames[midIdx]);
  const midCompFrame = path.join(compDir, `f${String(midIdx + 1).padStart(4, '0')}.jpg`);
  await sharp(midFrame).jpeg({ quality: 84 }).toFile(path.join(OUT, 'vid-bg-before-poster.jpg'));
  await sharp(midCompFrame).jpeg({ quality: 84 }).toFile(path.join(OUT, 'vid-bg-after-poster.jpg'));
  await encodePingPong(path.join(dir, 'fwd'), path.join(OUT, 'vid-bg-before.mp4'), VID.payload.fps, 'png');
  await encodePingPong(compDir, path.join(OUT, 'vid-bg-after.mp4'), VID.payload.fps, 'jpg');
  console.log('task3 ok frames:', frames.length);
}

async function task4VideoObjectRemoval(srcP) {
  const dir = path.join(CACHE, 'gen/ex4');
  fs.rmSync(dir, { recursive: true, force: true });
  const frames = await extractFrames(srcP, VID.erase, CROP_PAYLOAD, path.join(dir, 'fwd'));
  const { width: w, height: h } = CROP_PAYLOAD;
  // base erase mask from hand-drawn payload polygons
  const polyMask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (PAYLOAD_ERASE_POLY.some((poly) => inPolygon(x, y, poly))) polyMask[y * w + x] = 1;
  const fillDir = path.join(dir, 'fill');
  fs.mkdirSync(fillDir, { recursive: true });
  let savedMask = false;
  for (let i = 0; i < frames.length; i++) {
    const name = `f${String(i + 1).padStart(4, '0')}.jpg`;
    const { data } = await sharp(path.join(dir, 'fwd', frames[i])).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    // per-frame mask: the polygons plus every near-black pixel (the launch tube sways with the payload), dilated over its soft edge
    const raw = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) {
      const lum = (data[p * 3] + data[p * 3 + 1] + data[p * 3 + 2]) / 765;
      if (polyMask[p] || lum < 0.38) raw[p] = 1;
    }
    const grown = morphOp(raw, w, h, 4, true);
    const maskArr = Uint8Array.from(grown, (v) => (v >= 0.5 ? 1 : 0));
    const maskU8 = Uint8Array.from(maskArr, (v) => v * 255);
    const softM = boxBlur(maskU8, w, h, 2, 2);
    const filled = laplaceFill(data, w, h, maskArr, 500);
    const out = Buffer.alloc(w * h * 3);
    for (let p = 0; p < w * h; p++) {
      const t = softM[p] / 255;
      for (let c = 0; c < 3; c++) out[p * 3 + c] = data[p * 3 + c] * (1 - t) + filled[p * 3 + c] * t;
    }
    await sharp(out, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 90 }).toFile(path.join(fillDir, name));
    if (!savedMask) {
      fs.writeFileSync(path.join(dir, 'mask.png'), await sharp(maskU8, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer());
      savedMask = true;
    }
  }
  const midIdx = Math.floor(frames.length / 2);
  await encodePingPong(path.join(dir, 'fwd'), path.join(OUT, 'vid-object-before.mp4'), VID.erase.fps, 'png');
  await encodePingPong(fillDir, path.join(OUT, 'vid-object-after.mp4'), VID.erase.fps, 'jpg');
  await sharp(path.join(dir, 'fwd', frames[midIdx])).jpeg({ quality: 84 }).toFile(path.join(OUT, 'vid-object-before-poster.jpg'));
  await sharp(path.join(fillDir, `f${String(midIdx + 1).padStart(4, '0')}.jpg`)).jpeg({ quality: 84 }).toFile(path.join(OUT, 'vid-object-after-poster.jpg'));
  console.log('task4 ok frames:', frames.length);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  const run = (name) => only.length === 0 || only.includes(name);
  const balloonVideoP = await pinnedSource('balloonVideo');
  if (run('t1')) await task1ImageBackgroundRemoval();
  if (run('t2')) await task2ImageObjectRemoval();
  if (run('t3')) await task3VideoBackgroundRemoval(balloonVideoP);
  if (run('t4')) await task4VideoObjectRemoval(balloonVideoP);
  const credits = ['# Example asset credits', '',
    'All example material on the home page was produced by AlphaCut from NASA imagery (public domain):', '',
    ...Object.values(SOURCES).map((s) => `- ${s.credit} — ${s.url}`), '',
    'Generated by scripts/generate-examples.mjs (URL + sha256 pinned).', ''].join('\n');
  fs.writeFileSync(path.join(OUT, 'CREDITS.md'), credits);
  console.log('ALL DONE');
}

main().catch((e) => { console.error(e); process.exit(1); });
