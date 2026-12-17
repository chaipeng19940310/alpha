import { gzipSync } from "node:zlib";
import * as assets from "node:fs/promises";
// Runtime files the cutout tool loads after the visitor picks a photo. They are
// never part of the source tree: this runs after `next build` and writes them
// into dist/, where the Worker serves them beside the exported pages.
//
//   dist/models/u2netp.onnx         the segmentation model (pinned URL + sha256)
//   dist/ort/ort.wasm.min.js             onnxruntime-web, the WASM build
//   dist/ort/ort-wasm-simd-threaded.wasm
//   dist/ort/ort-wasm-simd-threaded.mjs
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const MODEL_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx";
const MODEL_SHA256 = "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8";
const MODEL_BYTES = 4574861;

const root = process.cwd();
const outDir = path.join(root, "dist");

async function exists(file) {
  try {
    const info = await stat(file);
    return info.size;
  } catch {
    return 0;
  }
}

async function fetchModel() {
  const dest = path.join(outDir, "models", "u2netp.onnx");
  if ((await exists(dest)) === MODEL_BYTES) {
    const digest = createHash("sha256").update(await readFile(dest)).digest("hex");
    if (digest === MODEL_SHA256) return;
  }
  await mkdir(path.dirname(dest), { recursive: true });
  let lastError;
  // The live site serves the same pinned model if the upstream release is unavailable.
  for (const url of [MODEL_URL, "https://alphacutonline.com/models/u2netp.onnx"]) {
    try {
      const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      const digest = createHash("sha256").update(bytes).digest("hex");
      if (digest !== MODEL_SHA256) throw new Error(`sha256 ${digest} does not match`);
      await writeFile(dest, bytes);
      console.log(`fetch-models: u2netp.onnx ${bytes.length} bytes`);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`fetch-models: the cutout model could not be downloaded (${lastError?.message})`);
}

async function copyOrt() {
  const dist = path.join(root, "node_modules", "onnxruntime-web", "dist");
  const files = ["ort.wasm.min.js", "ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"];
  const out = path.join(outDir, "ort");
  await mkdir(out, { recursive: true });
  for (const file of files) {
    const from = path.join(dist, file);
    if (!(await exists(from))) {
      console.warn(`fetch-models: onnxruntime-web/dist/${file} is missing`);
      continue;
    }
    await copyFile(from, path.join(out, file));
    if (file.endsWith(".wasm")) {
      const compressed = gzipSync(await assets.readFile(from), { level: 9 });
      await assets.writeFile(path.join(out, file + ".gz.bin"), compressed);
    }
  }
  console.log("fetch-models: onnxruntime-web runtime copied to dist/ort");
}

await fetchModel().catch((error) => {
  console.error(String(error?.message ?? error));
  process.exitCode = 1;
});
if (!process.exitCode) await copyOrt();
