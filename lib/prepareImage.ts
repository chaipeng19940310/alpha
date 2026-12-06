// Client-side preparation for image uploads. The model runs on the upload at
// its own size and its cutout comes back at that size, so the upload must keep
// the visitor's original resolution: a 4000×3000 JPEG exports at 4000×3000
// (done-criterion D27, parity T1 full-resolution export). Nothing here ever
// resizes; the only concern is the upload's byte cap, where an over-cap file
// is re-encoded at the same dimensions to fit the transport. The visitor's
// original file on disk is never touched; the returned Blob/File replaces it
// in memory only.
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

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
  if (f.size <= MAX_IMAGE_BYTES) {
    // Under the byte cap the original bytes go up untouched — the export then
    // carries the upload's own resolution, orientation and quality.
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
    // Same dimensions — the cap is about transport bytes, never resolution.
    const w = bitmap.width;
    const h = bitmap.height;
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
    if (blob.size > MAX_IMAGE_BYTES) {
      const smaller = await toBlob(canvas, "image/jpeg", 0.82);
      if (smaller) blob = smaller;
    }
    if (blob.size >= f.size) {
      // Re-encoding bought nothing; the original bytes go up instead.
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
