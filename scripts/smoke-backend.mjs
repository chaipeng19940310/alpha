// Smoke-test every /api route on the deployed dev Worker, against the
// backend contract (.shipsite/plan/backend-contract.md) and the transport
// rules. Run: node scripts/smoke-backend.mjs https://<worker-url>
const BASE = (process.argv[2] ?? "").replace(/\/$/, "");
if (!BASE) { console.error("usage: node scripts/smoke-backend.mjs https://host"); process.exit(2); }

let pass = 0, fail = 0;
function ok(name, cond, detail) {
  if (cond) { pass++; console.log(`PASS ${name}${detail ? " — " + detail : ""}`); }
  else { fail++; console.log(`FAIL ${name}${detail ? " — " + detail : ""}`); }
}
async function req(path, init = {}) {
  const r = await fetch(BASE + path, init);
  let body = "";
  try { body = await r.text(); } catch {}
  return { status: r.status, body, headers: r.headers };
}
const post = (path, json, extra = {}) =>
  req(path, { method: "POST", headers: { "content-type": "application/json", ...extra }, body: JSON.stringify(json) });

// --- transport ---
{
  const sr = await fetch(BASE + "/pricing", { redirect: "manual" });
  await sr.text().catch(() => {});
  ok("slash redirect", sr.status === 308 && (sr.headers.get("location") ?? "").includes("/pricing/"), `${sr.status} ${sr.headers.get("location")}`);
  const html = await req("/");
  const ct = html.headers.get("content-type") ?? "";
  ok("GET / is html", html.status === 200 && ct.includes("text/html"), ct);
  ok("HSTS", !!(html.headers.get("strict-transport-security")), "present");
  ok("nosniff", html.headers.get("x-content-type-options") === "nosniff", "present");
  ok("preview noindex", /noindex/i.test(html.headers.get("x-robots-tag") ?? html.body), "x-robots-tag or meta");
  const asset = (html.body.match(/\/_next\/static\/[^"']+?\.(?:css|js)/) ?? [])[0];
  if (asset) {
    const a = await req(asset);
    ok("hashed asset immutable", a.status === 200 && /immutable/.test(a.headers.get("cache-control") ?? ""), a.headers.get("cache-control"));
  } else ok("hashed asset immutable", false, "no static asset link found in / html");
  const key = await req("/indexnow-key.txt");
  ok("indexnow key file", key.status === 200 && key.body.trim().length >= 16, `${key.body.trim().length} chars`);
}

// --- auth not connected states ---
{
  const c = await req("/api/auth/config");
  ok("auth/config exact body", c.status === 200 && c.body === '{"sign_in_ready":false}', c.body.slice(0, 60));
  const s409 = await fetch(BASE + "/api/auth/google/start", { headers: { accept: "application/json" }, redirect: "manual" });
  ok("start script 409", s409.status === 409 && (await s409.text()).includes("google_auth_not_configured"), `${s409.status}`);
  const s302 = await fetch(BASE + "/api/auth/google/start", { headers: { accept: "text/html" }, redirect: "manual" });
  ok("start browser 302", s302.status === 302 && (s302.headers.get("location") ?? "").includes("sign_in=google_auth_not_configured"), `${s302.status} ${s302.headers.get("location")}`);
}

// --- quote ---
{
  const fk = "up/smoke/photo.png";
  const q1 = await post("/api/quote", { job_type: "image_background_removal", file_key: fk });
  ok("quote image bg = 1", q1.status === 200 && JSON.parse(q1.body).credits === 1, q1.body.slice(0, 90));
  const qa = await post("/api/quote", { job_type: "image_bg", file_key: fk });
  ok("quote alias image_bg = 1", qa.status === 200 && JSON.parse(qa.body).credits === 1, qa.body.slice(0, 90));
  const qo = await post("/api/quote", { job_type: "image_object", file_key: fk });
  ok("quote image object = 6", qo.status === 200 && JSON.parse(qo.body).credits === 6, qo.body.slice(0, 90));
  const qv = await post("/api/quote", { job_type: "video_bg", duration_seconds: 12, file_key: fk });
  ok("quote video bg 12s = 72", qv.status === 200 && JSON.parse(qv.body).credits === 72, qv.body.slice(0, 90));
  const qv2 = await post("/api/quote", { job_type: "video_object", duration_seconds: 2, file_key: fk });
  ok("quote video object 2s = 24", qv2.status === 200 && JSON.parse(qv2.body).credits === 24, qv2.body.slice(0, 90));
  const bad = await post("/api/quote", { job_type: "image_bg" });
  ok("quote missing file_key 400", bad.status === 400, `${bad.status} ${bad.body.slice(0, 60)}`);
  const bad2 = await post("/api/quote", { job_type: "image_nope", file_key: fk });
  ok("quote bad type 400", bad2.status === 400, `${bad2.status}`);
}

// --- upload ---
{
  const up = await post("/api/upload", { filename: "photo.jpg", content_type: "image/jpeg", size_bytes: 3400000 });
  let u = {}; try { u = JSON.parse(up.body); } catch {}
  ok("upload 2xx shape", up.status >= 200 && up.status < 300 && !!u.file_key && !!u.upload_url, `${up.status} keys:${Object.keys(u).join(",")}`);
  const big = await post("/api/upload", { filename: "big.mp4", content_type: "video/mp4", size_bytes: 250000000 });
  ok("upload 201MB → 413", big.status === 413, `${big.status}`);
  const zip = await post("/api/upload", { filename: "x.zip", content_type: "application/zip", size_bytes: 1000 });
  ok("upload zip → 415", zip.status === 415, `${zip.status}`);
}

// --- jobs (no FAL key on this worker: not-connected states) ---
{
  const anonObj = await post("/api/jobs", { job_type: "image_object_removal", file_key: "up/smoke/photo.png" }, { "user-agent": "smoke-anon-obj" });
  // While FAL_KEY is missing the not-connected answer precedes everything: no job, no charge.
  ok("anon object job → 503 fal_not_connected", anonObj.status === 503 && anonObj.body.includes("fal_not_connected"), `${anonObj.status} ${anonObj.body.slice(0, 80)}`);
  const anonBg = await post("/api/jobs", { job_type: "image_background_removal", file_key: "up/smoke/photo.png" }, { "user-agent": "smoke-anon-bg" });
  ok("anon bg job without FAL → 503 fal_not_connected", anonBg.status === 503 && anonBg.body.includes("fal_not_connected"), `${anonBg.status} ${anonBg.body.slice(0, 80)}`);
  const miss = await req("/api/jobs/job_smoke_nonexistent00");
  ok("jobs/:id unknown → 404", miss.status === 404, `${miss.status}`);
}

// --- pay ---
{
  const plan = await req("/api/pay/plan");
  let p = {}; try { p = JSON.parse(plan.body); } catch {}
  ok("pay/plan catalog", plan.status === 200 && !!p.plans && Object.keys(p.plans).length >= 4, `tiers: ${Object.keys(p.plans ?? {}).join(",")}`);
  ok("pay/plan anon limits", typeof p.anonymous_remaining_today === "number", JSON.stringify(p.anonymous_remaining_today));
  const co = await fetch(BASE + "/api/pay/checkout?plan=starter", { headers: { accept: "text/html" }, redirect: "manual" });
  ok("checkout signed-out → 302 to sign-in", co.status === 302 && (co.headers.get("location") ?? "").includes("/api/auth/"), `${co.status} ${co.headers.get("location")}`);
  const wh = await post("/api/pay/webhook", { id: "evt_smoke", type: "checkout.session.completed" });
  ok("webhook not set up → 503", wh.status === 503 && wh.body.includes("payments_not_set_up"), `${wh.status}`);
  const po = await fetch(BASE + "/api/pay/portal", { headers: { accept: "application/json" }, redirect: "manual" });
  ok("portal script → 401", po.status === 401, `${po.status}`);
  const ret = await fetch(BASE + "/api/pay/return?plan=starter", { redirect: "manual" });
  ok("pay/return → 302 /account/", ret.status === 302 && (ret.headers.get("location") ?? "").includes("/account/"), `${ret.status} ${ret.headers.get("location")}`);
}

// --- contact + events ---
{
  // One stable visitor per run: previews key per-visitor counters on the QA
  // header, so the contact limit counts these sends against one bucket.
  const visitor = { "x-shipsite-qa-visit": `smoke-contact-${Date.now()}` };
  const ce = await post("/api/_site/contact", { message: "no email here" }, { "x-shipsite-qa-visit": `smoke-ce-${Date.now()}` });
  ok("contact missing email 400", ce.status === 400, `${ce.status}`);
  const c1 = await post("/api/_site/contact", { email: "smoke@example.com", message: "Smoke test message from the backend smoke script." }, visitor);
  ok("contact stores", c1.status >= 200 && c1.status < 300 && c1.body.includes("ok"), `${c1.status} ${c1.body.slice(0, 60)}`);
  const c2 = await post("/api/_site/contact", { email: "smoke2@example.com", message: "Second smoke message to approach the rate limit." }, visitor);
  const c3 = await post("/api/_site/contact", { email: "smoke3@example.com", message: "Third smoke message." }, visitor);
  const c4 = await post("/api/_site/contact", { email: "smoke4@example.com", message: "Fourth smoke message." }, visitor);
  const c5 = await post("/api/_site/contact", { email: "smoke5@example.com", message: "Fifth smoke message." }, visitor);
  const c6 = await post("/api/_site/contact", { email: "smoke6@example.com", message: "Sixth smoke message should hit the limit." }, visitor);
  ok("contact rate-limited", c6.status === 429, `${c1.status},${c2.status},${c3.status},${c4.status},${c5.status},${c6.status}`);
  const e1 = await post("/api/_site/events", { name: "task_start", attempt_id: "smoke_a1", data_state: "working" });
  ok("events accepts task_start", e1.status >= 200 && e1.status < 300, `${e1.status}`);
  const e2 = await post("/api/_site/events", { name: "purchase" });
  ok("events refuses purchase", e2.status === 400, `${e2.status}`);
  const e3 = await post("/api/_site/events", { name: "checkout_completed" });
  ok("events refuses checkout_completed", e3.status === 400, `${e3.status}`);
}

// --- quote rate limit (last: uses its own UA bucket) ---
{
  const ua = { "user-agent": `smoke-ratelimit-${Date.now()}`, "x-shipsite-qa-visit": `smoke-rl-${Date.now()}` };
  let last = 0;
  for (let i = 0; i < 61; i++) {
    const r = await fetch(BASE + "/api/quote", { method: "POST", headers: { "content-type": "application/json", ...ua }, body: JSON.stringify({ job_type: "image_bg", file_key: "up/smoke/rl.png" }) });
    last = r.status;
    if (r.status === 429) break;
    await r.text();
  }
  ok("quote 60/h rate limit", last === 429, `last status ${last}`);
}

console.log(`\nSMOKE ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
