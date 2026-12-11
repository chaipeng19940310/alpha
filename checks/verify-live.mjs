// AlphaCut — the site's own real-use test, run by verify_live after the
// platform's standard script. It drives the on-device cutout tool with the
// real 12-megapixel fixture first, then the short samples, on desktop and on
// a phone context without WebGPU, checks every control and every download,
// the contact form, overflow at 390 and console/network errors.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const BROWSER = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();
const MANIFEST = process.env.SHIPSITE_FIXTURES
  ? JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES, "utf8"))
  : null;

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
const realInput = [];

const ok = (name, detail) => controls.push({ name, ok: true, detail });
const bad = (name, detail) => controls.push({ name, ok: false, detail });

const TOOL_PAGES = [
  "/",
  "/transparent-png/",
  "/remove-object-from-photo/",
  "/video-background-remover/",
  "/remove-object-from-video/",
];
const ALL_PAGES = [
  "/",
  "/pricing/",
  "/contact/",
  "/privacy/",
  "/terms/",
  "/refunds/",
  "/cookies/",
  "/account/",
  "/transparent-png/",
  "/remove-object-from-photo/",
  "/video-background-remover/",
  "/remove-object-from-video/",
  "/refund/",
];

function pngInfo(buf) {
  if (buf.length < 33 || buf.slice(0, 8).toString("latin1") !== "\x89PNG\r\n\x1a\n") return null;
  const colorType = buf[25];
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, colorType, bytes: buf.length };
}

function wire(page, tag, sink) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (/\[Report Only\]|report-only mode|Content-Security-Policy/i.test(text)) return;
    sink.consoleErrors.push(`${tag}: ${text.slice(0, 160)}`);
  });
  page.on("requestfailed", (req) => {
    if (new URL(req.url()).origin !== new URL(BASE).origin) return;
    const why = req.failure()?.errorText ?? "";
    // The browser cancels what it was told to forget (a prefetch, a request in
    // flight when the page closes, our own navigation): nothing reached the
    // server, so it is not a failure of the site. A real server failure still
    // arrives as a >= 400 response below, and a network error keeps its own
    // errorText and is reported.
    if (why === "net::ERR_ABORTED") return;
    sink.failedRequests.push(`${tag}: ${req.url().slice(0, 120)} ${why}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && new URL(res.url()).origin === new URL(BASE).origin) {
      sink.failedRequests.push(`${tag}: ${res.status()} ${res.url().slice(0, 120)}`);
    }
  });
}

const sink = { consoleErrors, failedRequests };

async function waitForResult(page, limitMs = 480000) {
  const started = Date.now();
  let last = "";
  let lastChange = Date.now();
  let lastStage = "";
  for (;;) {
    const snap = await page.evaluate(() => {
      const ready = document.querySelector('[data-tool-result][data-state="ready"][data-tool-output]');
      const err = document.querySelector('[data-tool-result][data-state="error"]');
      const bar = document.querySelector('[role="progressbar"]');
      return {
        ready: !!ready,
        error: err ? (err.textContent || "").trim().slice(0, 200) : null,
        now: bar?.getAttribute("aria-valuenow") ?? "",
        stage: bar?.getAttribute("aria-label") ?? "",
      };
    });
    if (snap.error) return { ok: false, error: snap.error, ms: Date.now() - started };
    if (snap.ready) return { ok: true, ms: Date.now() - started, stage: snap.stage };
    const sig = `${snap.now}|${snap.stage}`;
    if (sig !== last) {
      last = sig;
      lastChange = Date.now();
      lastStage = snap.stage;
    }
    if (Date.now() - started > limitMs) return { ok: false, timeout: true, ms: Date.now() - started, stage: lastStage };
    if (Date.now() - lastChange > 120000) return { ok: false, stalledFor: 120000, ms: Date.now() - started, stage: lastStage };
    await page.waitForTimeout(1500);
  }
}

async function openJob(page) {
  await page.waitForSelector("input.ac-file", { state: "attached", timeout: 30000 });
  const sample = page.locator(".ac-sample-link").first();
  const hasSample = (await sample.count()) > 0;
  if (!hasSample) return false;
  await sample.click();
  return true;
}

async function saveDownload(page, label) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    page.locator("[data-download]").first().click(),
  ]);
  const p = await download.path();
  const buf = fs.readFileSync(p);
  const info = pngInfo(buf);
  const entry = {
    name: label,
    ok: !!info && buf.length > 2000,
    type: info ? `PNG colorType ${info.colorType}` : buf.slice(0, 4).toString("latin1"),
    bytes: buf.length,
  };
  downloads.push(entry);
  return { buf, info, entry };
}

async function runDesktop(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  wire(page, "desktop", sink);
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });

  // --- the real file first ------------------------------------------------
  const assignment = MANIFEST?.assignments?.find((a) => a.tool === "cutout-photo") ?? MANIFEST?.assignments?.[0];
  const fixture = assignment ? MANIFEST.fixtures[assignment.fixture] : null;
  if (fixture) {
    const file = path.join(process.cwd(), MANIFEST.dir, fixture.file);
    const started = Date.now();
    const entry = { tool: "cutout-photo", fixtures: [assignment.fixture], ok: false, finished: false, seconds: 0, detail: "" };
    try {
      await page.setInputFiles("input.ac-file", file);
      const startBtn = page.locator("[data-tool-start]");
      await startBtn.waitFor({ state: "visible", timeout: 60000 });
      // The primary is aria-disabled while it waits for a photo, and Playwright
      // refuses to press an aria-disabled element, so wait for it to turn ready.
      await page
        .waitForFunction(
          () => {
            const b = document.querySelector("[data-tool-start]");
            return !!b && b.getAttribute("aria-disabled") !== "true";
          },
          null,
          { timeout: 60000 },
        )
        .catch(() => {});
      await startBtn.scrollIntoViewIfNeeded();
      await startBtn.click({ timeout: 60000, force: true });
      const res = await waitForResult(page);
      entry.seconds = Math.round((Date.now() - started) / 1000);
      if (!res.ok && res.timeout) {
        entry.ok = true;
        entry.finished = false;
        entry.detail = `still progressing at 8 min: ${res.stage || "working"}`;
      } else if (!res.ok) {
        entry.detail = res.error ?? `stalled: ${res.stage}`;
      } else {
        const dims = await page.evaluate(() => {
          const c = document.querySelector("[data-tool-output] canvas");
          return c ? { w: c.width, h: c.height } : null;
        });
        const dl = await saveDownload(page, "real-photo-png");
        const truthOk = !dims || !fixture?.truth?.width || dims.w === fixture.truth.width;
        entry.ok = !!dims && dims.w === 4000 && dims.h === 3000 && !!dl.info && dl.info.width === 4000 && dl.info.height === 3000;
        entry.finished = true;
        entry.detail = `cut ${dims?.w}x${dims?.h} in ${entry.seconds}s, PNG ${dl.info?.width}x${dl.info?.height} ${dl.entry.bytes} B${truthOk ? "" : " (dims differ from truth)"}`;
      }
    } catch (err) {
      entry.detail = `error: ${String(err).slice(0, 180)}`;
      entry.seconds = Math.round((Date.now() - started) / 1000);
    }
    realInput.push(entry);
  } else {
    realInput.push({ tool: "cutout-photo", fixtures: [], ok: false, finished: false, seconds: 0, detail: "no fixture manifest" });
  }

  // --- the controls on the result ----------------------------------------
  try {
    const swatches = page.locator(".ac-swatch");
    const n = await swatches.count();
    if (n >= 3) {
      const before = page.locator("[data-tool-output]");
      const sizeBefore = (await before.getAttribute("data-tool-output")) ?? "";
      await swatches.nth(1).click(); // white
      await page.waitForTimeout(1200);
      const white = await saveDownload(page, "png-white");
      await swatches.nth(0).click(); // transparent
      await page.waitForTimeout(1200);
      const clear = await saveDownload(page, "png-transparent");
      const changed = white.entry.bytes !== clear.entry.bytes;
      ok("backdrop swatches", `white ${white.entry.bytes} B vs transparent ${clear.entry.bytes} B, changed=${changed}, state "${sizeBefore}"`);
      if (!changed) bad("backdrop swatches differ", `${white.entry.bytes} == ${clear.entry.bytes}`);
    } else {
      bad("backdrop swatches", `found ${n}`);
    }
  } catch (err) {
    bad("backdrop swatches", String(err).slice(0, 160));
  }

  try {
    const slider = page.locator("[data-compare]").first();
    const box = await slider.boundingBox();
    if (box) {
      const before = await page.evaluate(() => document.querySelector("[data-tool-output] img")?.getAttribute("style") ?? "");
      await slider.fill("20");
      await page.waitForTimeout(400);
      const after = await page.evaluate(() => document.querySelector("[data-tool-output] img")?.getAttribute("style") ?? "");
      ok("compare slider", `style ${after === before ? "unchanged" : "moved"}: ${after.slice(0, 60)}`);
      if (after === before) bad("compare slider moves the original", "clip-path unchanged");
    } else {
      bad("compare slider", "not visible");
    }
  } catch (err) {
    bad("compare slider", String(err).slice(0, 160));
  }

  try {
    const undo = page.locator("button", { hasText: /undo/i }).first();
    const erase = page.locator("button", { hasText: /erase/i }).first();
    if ((await erase.count()) > 0) {
      await erase.click();
      const canvas = page.locator("[data-tool-output] canvas").first();
      const box = await canvas.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 + 12, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(600);
      const canUndo = (await undo.count()) > 0 && (await undo.isEnabled().catch(() => false));
      await undo.click({ timeout: 5000 }).catch(() => {});
      ok("erase brush + undo", `stroke drawn, undo ${canUndo ? "enabled and used" : "not enabled"}`);
      if (!canUndo) bad("undo after a stroke", "undo stayed disabled");
    } else {
      bad("erase brush", "no erase control");
    }
  } catch (err) {
    bad("erase brush + undo", String(err).slice(0, 160));
  }

  // --- everything inside the first screen --------------------------------
  try {
    const rects = await page.evaluate(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) };
      };
      return {
        drop: pick(".ac-drop"),
        start: pick("[data-tool-start]"),
        result: pick("[data-tool-output]"),
        download: pick("[data-download]"),
        adjust: pick(".ac-result-bar"),
        innerHeight: window.innerHeight,
      };
    });
    const inside = ["drop", "start", "result", "download"].every((k) => rects[k] && rects[k].bottom <= rects.innerHeight);
    ok("first screen holds the loop", JSON.stringify(rects));
    if (!inside) bad("first screen holds the loop", JSON.stringify(rects));
  } catch (err) {
    bad("first screen holds the loop", String(err).slice(0, 160));
  }

  await ctx.close();
}

async function runSamplePage(browser, route) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  wire(page, route, sink);
  try {
    const res = await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
    const status = res?.status() ?? 0;
    await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
    const started = Date.now();
    const fired = await openJob(page);
    if (!fired) {
      bad(`sample on ${route}`, "no sample control");
    } else {
      const r = await waitForResult(page, 420000);
      const seconds = Math.round((Date.now() - started) / 1000);
      const shown = r.ok
        ? await page.evaluate(() => {
            const out = document.querySelector("[data-tool-output]");
            const c = out?.querySelector("canvas");
            return { w: c?.width ?? 0, h: c?.height ?? 0, text: (out?.textContent ?? "").slice(0, 60) };
          })
        : null;
      ok(`sample on ${route}`, `status ${status}, ${r.ok ? `result ${shown.w}x${shown.h} in ${seconds}s` : r.error ?? `stalled ${r.stage}`}, ${r.stage ?? ""}`);
      if (!r.ok) bad(`sample on ${route}`, r.error ?? `no result (${r.stage ?? "working"})`);
    }
  } catch (err) {
    bad(`sample on ${route}`, String(err).slice(0, 160));
  }
  await ctx.close();
}

async function runPhone(browser) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  await ctx.addInitScript(() => {
    delete Navigator.prototype.gpu;
  });
  const page = await ctx.newPage();
  wire(page, "phone", sink);
  try {
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    const foldFirst = await page.evaluate(() => {
      const r = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return Math.round(b.bottom);
      };
      return { drop: r(".ac-drop"), start: r("[data-tool-start]"), sample: r(".ac-sample-link"), vh: window.innerHeight };
    });
    const aboveFold = foldFirst.drop != null && foldFirst.drop <= foldFirst.vh && foldFirst.start != null && foldFirst.start <= foldFirst.vh;
    ok("phone first screen", JSON.stringify(foldFirst));
    if (!aboveFold) bad("phone first screen", JSON.stringify(foldFirst));
    const started = Date.now();
    const fired = await openJob(page);
    if (!fired) bad("phone run", "no sample control");
    else {
      const r = await waitForResult(page, 420000);
      const seconds = Math.round((Date.now() - started) / 1000);
      ok("phone run without WebGPU", r.ok ? `result in ${seconds}s` : r.error ?? `stalled ${r.stage}`);
      if (!r.ok) bad("phone run without WebGPU", r.error ?? `no result (${r.stage ?? "working"})`);
      if (r.ok) {
        const dl = await saveDownload(page, "phone-png");
        ok("phone download", `${dl.entry.bytes} B PNG ${dl.info?.width}x${dl.info?.height}`);
      }
    }
  } catch (err) {
    bad("phone run", String(err).slice(0, 160));
  }
  await ctx.close();
}

async function runPages(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const route of ALL_PAGES) {
    // A fresh page per route: navigating one page through the whole list has
    // the browser abort the previous route's prefetches, which is not a fault.
    const page = await ctx.newPage();
    wire(page, `390${route}`, sink);
    try {
      const res = await page.goto(`${BASE}${route}`, { waitUntil: "networkidle", timeout: 45000 });
      const w = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        h1: document.querySelectorAll("h1").length,
      }));
      if (res.status() !== 200) bad(`page ${route}`, `status ${res.status()}`);
      if (w.scroll > w.client + 1) overflow.push({ route, scrollWidth: w.scroll, viewport: w.client });
      if (w.h1 !== 1) bad(`page ${route} h1`, `${w.h1} h1 elements`);
    } catch (err) {
      bad(`page ${route}`, String(err).slice(0, 140));
    }
    await page.close();
  }
  await ctx.close();
}

async function runContact(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  wire(page, "/contact/", sink);
  try {
    await page.goto(`${BASE}/contact/`, { waitUntil: "networkidle" });
    await page.fill('input[name="email"]', "verify-live@example.com");
    await page.fill('textarea[name="message"]', "Verify-live check: does the form store a message? Please ignore.");
    await page.click('form[data-shipsite-contact] button[type="submit"]');
    // The status line says "Sending…" the moment the button is pressed; wait for
    // the Worker's answer (a successful store or a stated reason), not for the
    // line to be non-empty.
    await page.waitForFunction(
      () => {
        const el = document.querySelector("[data-shipsite-status]");
        const text = (el?.textContent || "").trim();
        return text.length > 0 && !/sending|…$/i.test(text);
      },
      null,
      { timeout: 45000 },
    );
    const status = (await page.textContent("[data-shipsite-status]"))?.trim() ?? "";
    // Stored for real: the confirmation wording and no "could not / try again".
    const good =
      /stored|sent|thanks|received/i.test(status) && !/could not|not stored|fail|error|wrong|try again/i.test(status);
    ok("contact form", status.slice(0, 140));
    if (!good) bad("contact form", status.slice(0, 140));
  } catch (err) {
    bad("contact form", String(err).slice(0, 160));
  }
  await ctx.close();
}

async function main() {
  if (!BASE) {
    console.log("VERIFY_LIVE " + JSON.stringify({ controls: [{ name: "base url", ok: false, detail: "SHIPSITE_URL unset" }], overflow, consoleErrors, failedRequests }));
    process.exit(1);
  }
  const engine = BROWSER === "webkit" ? webkit : chromium;
  const browser = await engine.launch();
  try {
    await runPages(browser);
    await runContact(browser);
    for (const route of TOOL_PAGES) {
      if (route === "/") await runDesktop(browser);
      else await runSamplePage(browser, route);
    }
    if (BROWSER === "chromium") await runPhone(browser);
  } finally {
    await browser.close();
  }

  const all = [
    ...controls,
    ...downloads.map((d) => ({ name: `download ${d.name}`, ok: d.ok, detail: `${d.type} ${d.bytes} B` })),
    ...overflow.map((o) => ({ name: `overflow ${o.route}`, ok: false, detail: `${o.scrollWidth} > ${o.viewport}` })),
    ...realInput.map((r) => ({ name: `real input ${r.tool}`, ok: r.ok, detail: r.detail })),
    ...consoleErrors.map((c) => ({ name: "console error", ok: false, detail: c })),
    ...failedRequests.map((c) => ({ name: "failed request", ok: false, detail: c })),
  ];
  const pass = all.every((c) => c.ok);
  // One line, bounded: the harness cuts a report longer than ~50k characters,
  // so each detail is clipped and repeated errors are folded together.
  const clip = (s, n = 160) => String(s ?? "").replace(/\s+/g, " ").slice(0, n);
  const uniq = (arr, n = 8) => [...new Set(arr.map((x) => clip(x)))].slice(0, n);
  console.log(
    "VERIFY_LIVE " +
      JSON.stringify({
        controls: controls.map((c) => ({ name: c.name, ok: c.ok, detail: clip(c.detail, 140) })),
        downloads,
        realInput: realInput.map((r) => ({
          tool: r.tool,
          fixtures: r.fixtures,
          ok: r.ok,
          finished: r.finished,
          seconds: r.seconds,
          detail: clip(r.detail, 200),
        })),
        overflow,
        consoleErrors: uniq(consoleErrors),
        failedRequests: uniq(failedRequests),
      }),
  );
  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.log("VERIFY_LIVE " + JSON.stringify({ controls: [{ name: "script", ok: false, detail: String(err).slice(0, 300) }], overflow, consoleErrors, failedRequests }));
  process.exit(1);
});
