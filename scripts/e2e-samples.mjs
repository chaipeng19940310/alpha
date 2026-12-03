// Plays every frozen acceptance sample from .shipsite/plan/tool-specs.json
// against a locally served build (wrangler dev --env preview), the way QA's
// use_tool runner does: upload fixture -> quote assert -> brush clicks ->
// press start -> wait [data-result][data-state=success] -> download read-back.
// Usage: node scripts/e2e-samples.mjs   (env: E2E_BASE, default 127.0.0.1:8999)
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = process.env.E2E_BASE ?? "http://127.0.0.1:8999";
const specs = JSON.parse(readFileSync(".shipsite/plan/tool-specs.json", "utf8"));
const ROUTES = {
  "alpha-image-background-removal": "/transparent-png/",
  "alpha-image-object-removal": "/remove-object-from-photo/",
  "alpha-video-background-removal": "/video-background-remover/",
  "alpha-video-object-removal": "/remove-object-from-video/",
};
const magic = (b) =>
  b[0] === 0x89 && b[1] === 0x50 ? "png"
  : b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 ? "webm"
  : "other";

let pass = 0, fail = 0;
const browser = await chromium.launch();

async function play(t, sample, { rushStart = false, label } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
  const out = { run: label ?? sample.id, tool: t.id, steps: [], consoleErrors };
  try {
    await page.goto(BASE + ROUTES[t.id], { waitUntil: "domcontentloaded", timeout: 30000 });
    out.quoteIdle = (((await page.textContent("[data-quote]").catch(() => "")) ?? "").trim().slice(0, 90));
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
        if (rushStart) await page.waitForSelector("[data-quote]", { timeout: 4000 });
        await page.click("[data-tool-primary]");
        out.steps.push("click:primary" + (rushStart ? "(rushed)" : ""));
      } else if (a.do === "click") {
        if (a.target === "[data-brush-canvas]") {
          await page.waitForFunction(
            () => document.querySelectorAll("[data-brush-canvas]").length >= 25,
            undefined, { timeout: 8000 },
          );
        }
        const els = await page.$$(a.target);
        const ns = a.nth ?? [];
        if (els.length < ns.length) throw new Error(`only ${els.length} matches for ${a.target}`);
        for (const n of ns) await els[n].click();
        out.steps.push(`click:${a.target}[${ns.join(",")}]`);
      } else if (a.do === "assert-text") {
        await page.waitForSelector(a.target, { timeout: 6000 });
        const txt = (((await page.textContent(a.target)) ?? "")).trim();
        if (!txt.includes(a.contains)) throw new Error(`"${txt.slice(0, 120)}" lacks "${a.contains}"`);
        out.steps.push(`assert:${a.target} ~ ${a.contains}`);
      } else if (a.do === "wait-for") {
        await page.waitForSelector(`${a.target}[${a.attr}="${a.value}"]`, { timeout: a.timeoutMs ?? 8000 });
        out.steps.push(`wait:${a.attr}=${a.value}`);
      } else if (a.do === "download") {
        const [dl] = await Promise.all([
          page.waitForEvent("download", { timeout: 20000 }),
          page.getByText(a.target, { exact: true }).first().click(),
        ]);
        const bytes = readFileSync(await dl.path());
        const kind = magic(bytes);
        if (a.minBytes && bytes.length < a.minBytes) throw new Error(`download ${bytes.length}B < ${a.minBytes}B`);
        if (a.type && kind !== a.type) throw new Error(`download type ${kind} != ${a.type}`);
        out.steps.push(`download:${a.target} ${bytes.length}B ${kind}`);
      } else throw new Error("unknown action " + JSON.stringify(a));
    }
    out.ok = true; pass++;
  } catch (e) {
    out.ok = false; fail++;
    out.error = String(e).slice(0, 400);
    out.quoteNow = (((await page.textContent("[data-quote]").catch(() => "")) ?? "")).trim().slice(0, 140);
    out.stateNow = await page.getAttribute("[data-result]", "data-state").catch(() => null);
    out.alertNow = (((await page.textContent(".errline").catch(() => "")) ?? "")).replace(/\s+/g, " ").slice(0, 200);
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
// file has finished preparing (QA's replay hits exactly this).
const t0 = specs.find((x) => x.id === "alpha-image-background-removal");
results.push(await play(t0, t0.acceptance[0], { rushStart: true, label: "race-transparent-png" }));

// A real photo with the model key absent must end in a VISIBLE failed state
// with the automatic-refund message — never a silent non-terminal state.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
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
    await page.waitForFunction(() => document.querySelectorAll("[data-brush-canvas]").length >= 25, undefined, { timeout: 8000 });
    await page.click("[data-brush-canvas] >> nth=12");
    await page.click("[data-tool-primary]");
    await page.waitForSelector('[data-result][data-state="error"]', { timeout: 25000 });
    const alert = (((await page.textContent(".errline")) ?? "")).replace(/\s+/g, " ");
    const refund = alert.includes("returned automatically") || alert.includes("refund");
    results.push({ run: "failed-state-probe", ok: refund, alert: alert.slice(0, 220) });
    refund ? pass++ : fail++;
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
