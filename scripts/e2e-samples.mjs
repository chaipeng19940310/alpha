// Plays the site's own acceptance samples (lib/site-config.json, toolSpecs[].acceptance)
// against a served build, the way QA's jtbd runner replays them. Two separate
// legs per tool:
//   A — upload case: an anonymous visitor uploads a real file, reads the exact
//       quote, presses start and hits the sign-in wall
//       (.errline[data-state=wall]); the lane renders no result. The Google
//       sign-in control inside the wall is asserted where sign-in is
//       configured; where it is not, the wall's explicit "unavailable" copy
//       must be there instead. Either way: no result, no charge.
//   B — prepared case: the clearly-labelled prepared example opens its real
//       before/after pair (data-result-kind=prepared-demo, success state), and
//       the downloaded sample file is decoded (sharp for PNG, EBML magic for
//       WebM) to prove it is a genuine media file of the promised type.
// Signed-in processing of the visitor's own upload, alpha-export validity and
// backend credit deduction need credentials and are measured by QA with a real
// session; this script never fakes them.
// Usage: node scripts/e2e-samples.mjs   (env: E2E_BASE, default 127.0.0.1:8999)
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import sharp from "sharp";

const BASE = process.env.E2E_BASE ?? "http://127.0.0.1:8999";
const specs = JSON.parse(readFileSync("lib/site-config.json", "utf8")).toolSpecs;
const ROUTES = {
  "alpha-image-background-removal": "/transparent-png/",
  "alpha-image-object-removal": "/remove-object-from-photo/",
  "alpha-video-background-removal": "/video-background-remover/",
  "alpha-video-object-removal": "/remove-object-from-video/",
};
const isPng = (b) => b[0] === 0x89 && b[1] === 0x50;
const isWebm = (b) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;

let pass = 0, fail = 0;
const browser = await chromium.launch();

async function play(t, sample, { rushStart = false, label } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
  const scope = "#panel-" + t.id; // the active tool surface; other lanes on the page must not satisfy it
  const q = (sel) => (sel.startsWith("#panel-") ? sel : `${scope} ${sel}`); // config targets are already scoped
  const out = { run: label ?? sample.id, tool: t.id, steps: [], consoleErrors };
  try {
    await page.goto(BASE + ROUTES[t.id], { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector(scope, { timeout: 10000 });
    for (const a of sample.actions) {
      if (a.do === "upload") {
        const f = sample.files?.[a.target];
        if (!f) throw new Error("no fixture bytes for " + a.target);
        await page.waitForSelector(`#${a.target}`, { timeout: 8000 });
        await page.setInputFiles(`#${a.target}`, {
          name: f.name, mimeType: f.mimeType, buffer: Buffer.from(f.base64, "base64"),
        });
        out.steps.push("upload:" + a.target);
      } else if (a.do === "click" && a.target === "@primary") {
        if (rushStart) await page.waitForSelector(q("[data-quote]"), { timeout: 4000 });
        await page.click(q("[data-tool-primary]"));
        out.steps.push("click:primary" + (rushStart ? "(rushed)" : ""));
      } else if (a.do === "click") {
        if (a.target.includes("data-brush-canvas")) {
          await page.waitForFunction(
            (sel) => document.querySelectorAll(sel).length >= 25,
            q(a.target), { timeout: 10000 },
          );
        }
        const els = await page.$$(q(a.target));
        const ns = a.nth ?? [];
        if (els.length < Math.max(1, ns.length)) throw new Error(`only ${els.length} matches for ${a.target}`);
        if (ns.length === 0) await els[0].click();
        else for (const n of ns) await els[n].click();
        out.steps.push(`click:${a.target}[${ns.join(",")}]`);
      } else if (a.do === "assert-text") {
        await page.waitForSelector(q(a.target), { timeout: 6000 });
        const txt = (((await page.textContent(q(a.target))) ?? "")).trim();
        if (!txt.includes(a.contains)) throw new Error(`"${txt.slice(0, 120)}" lacks "${a.contains}"`);
        out.steps.push(`assert:${a.target} ~ ${a.contains}`);
      } else if (a.do === "wait-for") {
        if (a.target.includes("google-login")) {
          // The wall must carry the sign-in control when the backend has
          // sign-in configured; where it does not, the wall must say so.
          try {
            await page.waitForSelector(q(`${a.target}[${a.attr}="${a.value}"]`), { timeout: a.timeoutMs ?? 8000 });
            out.steps.push("wait:sign-in-control");
          } catch {
            const al = (((await page.textContent(q(".errline")).catch(() => "")) ?? ""));
            if (/unavailable/i.test(al)) out.steps.push("wait:sign-in-control (backend says sign-in unavailable)");
            else throw new Error("wall shows neither a sign-in control nor an unavailable note");
          }
        } else {
          await page.waitForSelector(q(`${a.target}[${a.attr}="${a.value}"]`), { timeout: a.timeoutMs ?? 8000 });
          out.steps.push(`wait:${a.attr}=${a.value}`);
        }
      } else if (a.do === "download") {
        const [dl] = await Promise.all([
          page.waitForEvent("download", { timeout: 30000 }),
          page.locator(scope).getByText(a.target, { exact: true }).first().click(),
        ]);
        const bytes = readFileSync(await dl.path());
        const kind = isPng(bytes) ? "png" : isWebm(bytes) ? "webm" : "other";
        if (a.type && kind !== a.type) throw new Error(`download type ${kind} != ${a.type}`);
        if (a.minBytes && bytes.length < a.minBytes) throw new Error(`download ${bytes.length}B < ${a.minBytes}B`);
        if (kind === "png") {
          const meta = await sharp(bytes).metadata();
          if (!meta.width || meta.width < 16) throw new Error("png did not decode");
          out.steps.push(`download:png ${bytes.length}B ${meta.width}x${meta.height} (sharp-decoded)`);
        } else {
          out.steps.push(`download:${kind} ${bytes.length}B`);
        }
      } else throw new Error("unknown action " + JSON.stringify(a));
    }
    // The upload leg must leave no result behind: the wall is the whole outcome.
    if (!sample.id.endsWith("-prepared")) {
      const leak = await page.$(q('[data-result][data-state="success"]'));
      if (leak) throw new Error("anonymous run produced a result despite the sign-in wall");
      out.steps.push("assert:no-result-behind-wall");
    }
    out.ok = true; pass++;
  } catch (e) {
    out.ok = false; fail++;
    out.error = String(e).slice(0, 400);
    out.quoteNow = ((await page.textContent(q("[data-quote]")).catch(() => "")) ?? "").trim().slice(0, 140);
    out.stateNow = await page.getAttribute(q("[data-result]"), "data-state").catch(() => null);
    out.alertNow = (((await page.textContent(q(".errline")).catch(() => "")) ?? "")).replace(/\s+/g, " ").slice(0, 200);
  }
  await ctx.close();
  return out;
}

const results = [];
for (const t of specs) {
  for (const s of t.acceptance ?? []) {
    if (!ROUTES[t.id]) continue;
    results.push(await play(t, s));
  }
}
// The preset-page race: press start the moment the quote shows, before the
// visitor has read anything (QA's replay hits exactly this). Anonymous, so the
// correct outcome is still the sign-in wall — no result, no charge.
const t0 = specs.find((x) => x.id === "alpha-image-background-removal");
results.push(await play(t0, t0.acceptance[0], { rushStart: true, label: "race-transparent-png" }));

// A real photo, anonymous: the start press must end in the VISIBLE sign-in
// wall carrying the automatic-refund note — never a silent non-terminal state,
// never a fake success. (Signed-in model failure and the refund are measured
// by QA with credentials; this probe only proves the wall and its copy.)
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const scope = "#panel-alpha-image-object-removal";
  try {
    await page.goto(BASE + "/remove-object-from-photo/", { waitUntil: "domcontentloaded" });
    const dataUrl = await page.evaluate(() => {
      const c = document.createElement("canvas"); c.width = 480; c.height = 320;
      const x = c.getContext("2d");
      const g = x.createLinearGradient(0, 0, 480, 320);
      g.addColorStop(0, "#7a9"); g.addColorStop(1, "#c52");
      x.fillStyle = g; x.fillRect(0, 0, 480, 320);
      return c.toDataURL("image/png");
    });
    await page.setInputFiles("#iob-file", {
      name: "probe-photo.png", mimeType: "image/png", buffer: Buffer.from(String(dataUrl).split(",")[1], "base64"),
    });
    await page.waitForFunction(
      (sel) => document.querySelectorAll(sel).length >= 25,
      `${scope} [data-brush-canvas]`, { timeout: 10000 },
    );
    await page.click(`${scope} [data-brush-canvas] >> nth=12`);
    await page.click(`${scope} [data-tool-primary]`);
    await page.waitForSelector(`${scope} .errline[data-state="wall"]`, { timeout: 25000 });
    const alert = (((await page.textContent(`${scope} .errline`)) ?? "")).replace(/\s+/g, " ");
    const refund = alert.includes("returned automatically") || alert.includes("refund");
    let signin;
    try {
      await page.waitForSelector(`${scope} a[data-shipsite-google-login="true"]`, { timeout: 3000 });
      signin = true;
    } catch {
      signin = /unavailable/i.test(alert); // backend without sign-in configured must say so
    }
    const leak = await page.$(`${scope} [data-result][data-state="success"]`);
    const ok = refund && signin && !leak;
    results.push({ run: "failed-state-probe", ok, refund, signin, leak: !!leak, alert: alert.slice(0, 220) });
    ok ? pass++ : fail++;
  } catch (e) {
    results.push({ run: "failed-state-probe", ok: false, error: String(e).slice(0, 300) });
    fail++;
  }
  await ctx.close();
}

// The display font must actually load now that the CSP allows it.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const blocked = [];
  page.on("console", (m) => { if (m.type() === "error" && /font/i.test(m.text())) blocked.push(m.text().slice(0, 160)); });
  try {
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => document.fonts.ready);
    const gab = await page.evaluate(() => document.fonts.check("16px Gabarito"));
    const fig = await page.evaluate(() => document.fonts.check("16px Figtree"));
    const ok = gab && fig && blocked.length === 0;
    results.push({ run: "fonts-load", ok, gabarito: gab, figtree: fig, blocked });
    ok ? pass++ : fail++;
  } catch (e) {
    results.push({ run: "fonts-load", ok: false, error: String(e).slice(0, 200), blocked });
    fail++;
  }
  await ctx.close();
}

console.log(JSON.stringify(results, null, 1));
console.log(`E2E pass=${pass} fail=${fail}`);
await browser.close();
process.exit(fail === 0 ? 0 : 1);
