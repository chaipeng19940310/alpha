// The cutout engine: a U²-Net-p segmentation model run in this browser with
// onnxruntime-web's WASM build. Nothing is uploaded; the model and the runtime
// are served from this site (see scripts/fetch-models.mjs).
//
// The alpha channel is the product: the mask is computed at the model's 320 px
// input, upsampled with smoothing, and applied to the photo's own pixels at the
// photo's own size. Subject pixels keep their colour; background alpha is 0.

export type CutStage = "decode" | "model" | "infer" | "edges";

export type CutProgress = {
  stage: CutStage;
  /** 0..1 for the stage where a real fraction is known, otherwise elapsed-based. */
  progress: number;
  loadedBytes?: number;
  totalBytes?: number;
};

export type Cutout = {
  width: number;
  height: number;
  source: HTMLCanvasElement;
  mask: HTMLCanvasElement;
  result: HTMLCanvasElement;
};

const MODEL_URL = "/models/u2netp.onnx";
const MODEL_BYTES = 4574861;
const INPUT = 320;
const ORT_URL = "/ort/ort.wasm.min.js";
const WASM_URL = "/ort/ort-wasm-simd-threaded.wasm";
const ASSET_TIMEOUT = 12_000;
const IDLE_TIMEOUT = 12_000;

// A resized copy is what the model sees; the photo itself is never resized for
// the output. Mask smoothing happens on the way up.
type OrtModule = {
  env: { wasm: Record<string, unknown> };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown;
  InferenceSession: { create: (bytes: ArrayBuffer, options: Record<string, unknown>) => Promise<OrtSession> };
};
type OrtSession = { inputNames: string[]; outputNames: string[]; run: (feeds: Record<string, unknown>) => Promise<Record<string, { data: Float32Array; dims: number[] }>> };

let ortPromise: Promise<OrtModule> | null = null;
let modelPromise: Promise<ArrayBuffer> | null = null;
let sessionPromise: Promise<OrtSession> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error("model_download"));
    };
    const timeout = setTimeout(fail, ASSET_TIMEOUT);
    script.addEventListener("load", () => {
      clearTimeout(timeout);
      script.remove();
      resolve();
    }, { once: true });
    script.addEventListener("error", fail, { once: true });
    script.src = src;
    script.async = true;
    document.head.appendChild(script);
  });
}

// Keep the abort signal live through the last body read, not just headers.
// A stalled compressed runtime gets one fresh attempt with the raw asset.
async function fetchBinary(url: string, progress?: (p: CutProgress) => void): Promise<ArrayBuffer> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    let timer = setTimeout(abort, IDLE_TIMEOUT);
    const deadline = setTimeout(abort, 40_000);
    const gzip = url === WASM_URL && !attempt && typeof DecompressionStream !== "undefined";
    try {
      const response = await fetch(gzip ? url + ".gz.bin" : url, {
        signal: controller.signal, cache: attempt ? "reload" : "force-cache",
      });
      if (!response.ok || !response.body) throw new Error("model_download");
      const stream = gzip ? response.body.pipeThrough(new DecompressionStream("gzip")) : response.body;
      let loaded = 0;
      const measured = stream.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, sink) {
          clearTimeout(timer);
          timer = setTimeout(abort, IDLE_TIMEOUT);
          loaded += chunk.byteLength;
          progress?.({ stage: "model", loadedBytes: loaded, totalBytes: MODEL_BYTES,
            progress: Math.min(1, loaded / MODEL_BYTES) });
          sink.enqueue(chunk);
        },
      }));
      const bytes = await new Response(measured).arrayBuffer();
      if ((url === MODEL_URL && bytes.byteLength !== MODEL_BYTES) || (url === WASM_URL && (bytes.byteLength !== 11246032 || new DataView(bytes).getUint32(0) !== 0x0061736d))) {
        throw new Error("model_download");
      }
      return bytes;
    } catch {
      controller.abort();
    } finally {
      clearTimeout(timer);
      clearTimeout(deadline);
    }
  }
  throw new Error("model_download");
}

let runtimeAttempt = 0;
async function loadRuntimeScript() {
  const host = window as unknown as { ort?: OrtModule };
  for (let attempt = 0; attempt < 2; attempt++) {
    const src = runtimeAttempt++ ? `${ORT_URL}?retry=${Date.now()}` : ORT_URL;
    try {
      await loadScript(src);
      if (host.ort?.env?.wasm && host.ort.InferenceSession) return host.ort;
    } catch { /* Retry with a fresh script URL. */ }
  }
  throw new Error("model_download");
}

async function loadOrt(): Promise<OrtModule> {
  if (!ortPromise) {
    ortPromise = (async () => {
      const [ort, wasmBinary] = await Promise.all([loadRuntimeScript(), fetchBinary(WASM_URL)]);
      ort.env.wasm.wasmBinary = wasmBinary;
      ort.env.wasm.wasmPaths = "/ort/";
      // One thread keeps the tool working on ordinary hosting and on phones
      // without cross-origin isolation.
      ort.env.wasm.numThreads = 1;
      // Use the preloaded single-thread WASM runtime directly, without a proxy worker.
      ort.env.wasm.proxy = false;
      ort.env.wasm.simd = true;
      return ort;
    })();
    ortPromise.catch(() => {
      ortPromise = null;
    });
  }
  return ortPromise;
}

/** Fetch the model once, reporting the real bytes as they arrive. */
export function fetchModel(onProgress?: (p: CutProgress) => void): Promise<ArrayBuffer> {
  if (!modelPromise) {
    modelPromise = fetchBinary(MODEL_URL, onProgress);
    modelPromise.catch(() => {
      modelPromise = null;
    });
  }
  return modelPromise;
}

const listeners = new Set<(p: CutProgress) => void>();
let queue = Promise.resolve();

export function warmUp(): void {
  void getSession().catch(() => undefined);
}

async function getSession(): Promise<OrtSession> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const [ort, bytes] = await Promise.all([loadOrt(), fetchModel(p => listeners.forEach(fn => fn(p)))]);
      performance.mark("cutout:assets-ready");
      listeners.forEach(fn => fn({ stage: "model", progress: 1 }));
      const session = await ort.InferenceSession.create(bytes, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
        executionMode: "sequential",
      }).catch(() => {
        // ORT memoizes failed backend initialization inside the script instance.
        ortPromise = null;
        modelPromise = null;
        throw new Error("model_download");
      });
      performance.mark("cutout:session-ready");
      modelPromise = null;
      delete ort.env.wasm.wasmBinary;
      return session;
    })();
    sessionPromise.catch(() => {
      sessionPromise = null;
    });
  }
  return sessionPromise;
}

export type LoadedImage = { width: number; height: number; source: CanvasImageSource };

export async function decodeFile(file: Blob): Promise<LoadedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { width: bitmap.width, height: bitmap.height, source: bitmap };
    } catch {
      /* fall through to the <img> path */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("unreadable"));
      image.src = url;
    });
    return { width: image.naturalWidth, height: image.naturalHeight, source: image };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Run the model on the photo and return the photo with a real alpha channel. */
export async function cutoutPhoto(
  image: LoadedImage,
  onProgress: (p: CutProgress) => void,
  isCancelled: () => boolean = () => false,
): Promise<Cutout> {
  const previous = queue;
  let release!: () => void;
  queue = new Promise<void>(resolve => { release = resolve; });
  try {
    await previous;
    if (isCancelled()) throw new Error("cancelled");
    listeners.add(onProgress);
    const session = await getSession().catch(() => { throw new Error("model_download"); });
    if (isCancelled()) throw new Error("cancelled");
    return await processPhoto(image, session, onProgress, isCancelled);
  } finally {
    listeners.delete(onProgress);
    release();
  }
}

async function processPhoto(image: LoadedImage, session: OrtSession, onProgress: (p: CutProgress) => void, isCancelled: () => boolean): Promise<Cutout> {
  const { width, height } = image;

  const small = canvasOf(INPUT, INPUT);
  const smallCtx = small.getContext("2d", { willReadFrequently: true });
  if (!smallCtx) throw new Error("out_of_memory");
  smallCtx.drawImage(image.source, 0, 0, INPUT, INPUT);
  const pixels = smallCtx.getImageData(0, 0, INPUT, INPUT).data;

  small.width = 0;
  const plan = new Float32Array(3 * INPUT * INPUT);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let i = 0, p = 0; i < pixels.length; i += 4, p += 1) {
    for (let c = 0; c < 3; c += 1) plan[c * INPUT * INPUT + p] = (pixels[i + c] / 255 - mean[c]) / std[c];
  }

  const started = performance.now();
  const timer = setInterval(() => {
    const seconds = (performance.now() - started) / 1000;
    // The model has no progress of its own; the crawl is honest about elapsed time
    // and never reaches 1 before the result exists.
    onProgress({ stage: "infer", progress: Math.min(0.9, 0.08 + seconds / 12) });
  }, 220);
  onProgress({ stage: "infer", progress: 0.05 });

  let maskData: Float32Array;
  try {
    performance.mark("cutout:run");
    if (isCancelled()) throw new Error("cancelled");
    const ort = await loadOrt();
    const tensor = new ort.Tensor("float32", plan, [1, 3, INPUT, INPUT]);
    const output = await session.run({ [session.inputNames[0]]: tensor });
    if (isCancelled()) throw new Error("cancelled");
    const first = output[session.outputNames[0]];
    if (!first?.data) throw new Error("model_failed");
    maskData = first.data;
    performance.mark("cutout:run-done");
  } finally {
    clearInterval(timer);
  }

  onProgress({ stage: "edges", progress: 0.3 });
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < maskData.length; i += 1) {
    const v = maskData[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;

  const smallMask = canvasOf(INPUT, INPUT);
  const smallMaskCtx = smallMask.getContext("2d");
  if (!smallMaskCtx) throw new Error("out_of_memory");
  const maskImage = smallMaskCtx.createImageData(INPUT, INPUT);
  for (let i = 0; i < INPUT * INPUT; i += 1) {
    const v = Math.max(0, Math.min(1, (maskData[i] - min) / span));
    const at = i * 4;
    maskImage.data[at] = 255;
    maskImage.data[at + 1] = 255;
    maskImage.data[at + 2] = 255;
    maskImage.data[at + 3] = Math.round(v * 255);
  }
  smallMaskCtx.putImageData(maskImage, 0, 0);

  const mask = canvasOf(width, height);
  const maskCtx = mask.getContext("2d", { willReadFrequently: true });
  if (!maskCtx) throw new Error("out_of_memory");
  maskCtx.imageSmoothingEnabled = true;
  maskCtx.imageSmoothingQuality = "high";
  maskCtx.drawImage(smallMask, 0, 0, width, height);
  smallMask.width = 0;
  onProgress({ stage: "edges", progress: 0.6 });

  const source = canvasOf(width, height);
  const sourceCtx = source.getContext("2d", { willReadFrequently: true });
  if (!sourceCtx) throw new Error("out_of_memory");
  sourceCtx.drawImage(image.source, 0, 0, width, height);

  const result = composite(source, mask);
  onProgress({ stage: "edges", progress: 1 });
  return { width, height, source, mask, result };
}

/** The photo with the mask's alpha applied (the mask is white with alpha). */
export function composite(source: HTMLCanvasElement, mask: HTMLCanvasElement): HTMLCanvasElement {
  const width = source.width;
  const height = source.height;
  const result = canvasOf(width, height);
  const ctx = result.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("out_of_memory");
  ctx.drawImage(source, 0, 0);
  let pixels: ImageData;
  try {
    pixels = ctx.getImageData(0, 0, width, height);
  } catch {
    throw new Error("out_of_memory");
  }
  const maskCtx = mask.getContext("2d", { willReadFrequently: true });
  if (!maskCtx) throw new Error("out_of_memory");
  const maskPixels = maskCtx.getImageData(0, 0, width, height).data;
  const data = pixels.data;
  let subject = 0;
  for (let i = 0, p = 3; i < data.length; i += 4, p += 4) {
    const a = maskPixels[p];
    data[i + 3] = Math.round((data[i + 3] * a) / 255);
    if (a > 128) subject += 1;
  }
  if (subject === 0) throw new Error("no_subject");
  ctx.putImageData(pixels, 0, 0);
  return result;
}

/** Flatten onto a solid colour, or keep the alpha channel. */
export function exportCanvas(result: HTMLCanvasElement, background: string | null): HTMLCanvasElement {
  if (!background) return result;
  const canvas = canvasOf(result.width, result.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("out_of_memory");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(result, 0, 0);
  return canvas;
}

export function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("encode_failed"));
      }, "image/png");
    } catch {
      reject(new Error("out_of_memory"));
    }
  });
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
