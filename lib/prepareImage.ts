// Client-side preparation for large image uploads: a multi-megabyte photo is
// downscaled and re-encoded in the browser before it reaches the Worker's
// upload proxy, so the model gets a sensible payload and the
// upload → quote → run pipeline stays fast. The visitor's original file on
// disk is never touched; the returned Blob/File replaces it in memory only.

export const MAX_IMAGE_EDGE = 2000;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function mayHaveAlpha(type: string): boolean {
  return type === "image/png" || type === "image/webp";
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function prepareImageForUpload(
  f: File
): Promise<{ file: File | Blob; replaced: boolean }> {
  // Animated and exotic types pass through untouched.
  if (!f.type.startsWith("image/") || f.type === "image/gif") {
    return { file: f, replaced: false };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(f, { imageOrientation: "from-image" });
  } catch {
    // Undecodable in this browser: let the server-side path report it.
    return { file: f, replaced: false };
  }
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    const oversize = f.size > MAX_IMAGE_BYTES || longest > MAX_IMAGE_EDGE * 1.25;
    if (!oversize) {
      return { file: f, replaced: false };
    }
    const scale = Math.min(1, MAX_IMAGE_EDGE / longest);
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { file: f, replaced: false };
    }
    ctx.drawImage(bitmap, 0, 0, w, h);
    // Keep a possibly-transparent format when the source had one; JPEG
    // otherwise (the smallest sane re-encode for photos).
    const type = mayHaveAlpha(f.type) ? f.type : "image/jpeg";
    let blob = await toBlob(canvas, type, 0.9);
    if (!blob && type !== "image/jpeg") {
      blob = await toBlob(canvas, "image/jpeg", 0.9);
    }
    if (!blob) {
      return { file: f, replaced: false };
    }
    if (blob.size > MAX_IMAGE_BYTES && blob.type !== "image/jpeg") {
      const jpg = await toBlob(canvas, "image/jpeg", 0.88);
      if (jpg) blob = jpg;
    } else if (blob.size > MAX_IMAGE_BYTES) {
      const smaller = await toBlob(canvas, "image/jpeg", 0.8);
      if (smaller) blob = smaller;
    }
    if (blob.size >= f.size && longest <= MAX_IMAGE_EDGE) {
      // Re-encoding bought nothing and the dimensions already fit.
      return { file: f, replaced: false };
    }
    const name =
      blob.type === "image/jpeg" && !f.name.toLowerCase().endsWith(".jpg") && !f.name.toLowerCase().endsWith(".jpeg")
        ? f.name.replace(/\.[^.]+$/, "") + ".jpg"
        : f.name;
    return { file: new File([blob], name, { type: blob.type }), replaced: true };
  } finally {
    bitmap.close();
  }
}
