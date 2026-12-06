// Unit test for backend/webm.mjs against the site's real exported WebMs.
// Run:            node scripts/webm-selftest.mjs
// Patch in place: node scripts/webm-selftest.mjs --write
//
// The two inputs are the self-test lane's static result files (the video
// acceptance samples download them). Their defects: an earlier byte-patch
// wrote a Duration but left a malformed SeekHead (SeekEntries without their
// mandatory SeekPosition) and a stale CueClusterPosition, so a browser's
// demuxer can be misled and the frozen "at least 1 s" download check goes
// unjudged. The fix rebuilds the container: drop the SeekHead, write a
// fresh Cues index with correct plain-int offsets, keep the Duration —
// copying every Track/Cluster byte unchanged (no re-encode, alpha rides in
// the blocks and passes through).
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { patchWebm, readWebmDuration, readWebmSummary } from "../backend/webm.mjs";

const writeInPlace = process.argv.includes("--write");
if (!writeInPlace) mkdirSync(".cache/out", { recursive: true });
const files = [
  "public/examples/selftest/video-background-cut.webm",
  "public/examples/selftest/video-object-clean.webm",
];
let failures = 0;
const fail = (msg) => {
  console.log(`  FAIL: ${msg}`);
  failures++;
};

for (const f of files) {
  const orig = new Uint8Array(readFileSync(f));
  const name = f.split("/").pop();
  const beforeDur = readWebmDuration(orig);
  const beforeSum = readWebmSummary(orig);
  console.log(`${name}: ${orig.length}B`);
  console.log(`  before: duration=${beforeDur} summary=${JSON.stringify(beforeSum)}`);
  if (beforeSum == null || beforeSum.clusterCount < 1) fail("original container did not parse");

  const once = patchWebm(orig);
  if (!once) {
    fail("patchWebm returned null");
    continue;
  }
  if (!once.changed) {
    // Already a finished, self-consistent container: left untouched.
    console.log("  already finished and consistent; left untouched");
    if (!(beforeDur >= 1)) fail(`finished container duration ${beforeDur} < 1s`);
    continue;
  }
  console.log(
    `  patched: ${once.bytes.length}B duration=${once.durationSeconds?.toFixed(3)}s (${once.bytes.length - orig.length}B)`,
  );
  if (once.durationSeconds == null || !(once.durationSeconds >= 1)) fail(`duration ${once.durationSeconds} < 1s`);
  const onceSum = readWebmSummary(once.bytes);
  if (beforeSum.clusterCount !== onceSum?.clusterCount) fail("cluster count changed");
  if (beforeSum.simpleBlockBytes !== onceSum?.simpleBlockBytes) fail("block bytes changed (media would be touched)");

  const reDur = readWebmDuration(once.bytes);
  if (reDur == null || Math.abs(reDur - once.durationSeconds) > 0.01) fail("re-read duration mismatch");
  if (onceSum == null) {
    fail("patched container does not re-parse");
    continue;
  }
  if (!onceSum.hasCues || onceSum.cuePointCount < 1) fail("no Cues after patch");
  if (onceSum.hasSeekHead) fail("patched file still carries a SeekHead");

  // The rebuilt container must be a fixed point: patching it again changes
  // nothing, which is what proves the written Cues carry the correct
  // plain-int cluster positions.
  const again = patchWebm(once.bytes);
  if (!again || again.changed !== false) fail(`not idempotent: ${again ? "changed=" + again.changed : "null"}`);

  const target = writeInPlace ? f : `.cache/out/${name}`;
  writeFileSync(target, once.bytes);
  console.log(`  wrote ${target}`);
}

console.log(failures ? `\n${failures} FAILURES` : "\nALL UNIT CHECKS PASSED");
process.exit(failures ? 1 : 0);
