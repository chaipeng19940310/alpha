"use client";

// Types and small helpers shared by the bench's four self-contained job
// lanes. Each lane owns its whole pipeline (file -> upload -> exact quote ->
// run -> result -> export); nothing here carries per-job state.

import type { JobType } from "../../lib/costs";

export type Phase = "empty" | "busy" | "ready" | "running" | "done" | "error" | "wall";

export type Quote = { units: number; credits: number };

export type JobRecord = {
  id: string;
  status: "queued" | "processing" | "success" | "failed";
  creditsCharged?: number;
  watermark?: boolean;
  resultUrl?: string;
  failureReason?: string;
};

export type RunStat = { started: boolean; timed_out: boolean; err: string | null };

export type Sample = {
  thumb?: string; name: string; jobType: JobType; src: string; output: string; credit: string };

// The four declared tool surfaces, keyed by job, with their capability ids
// (data-capability on each surface — this plan's tool ids).
export const CAPABILITY_IDS: Record<JobType, string> = {
  image_background_removal: "alpha-image-background-removal",
  image_object_removal: "alpha-image-object-removal",
  video_background_removal: "alpha-video-background-removal",
  video_object_removal: "alpha-video-object-removal",
};

// This plan's spec input ids (tool-specs.json): the native file control in
// each lane binds to its spec input id (data-tool-input).
export const SPEC_INPUT_IDS: Record<JobType, string> = {
  image_background_removal: "ibg-file",
  image_object_removal: "iob-file",
  video_background_removal: "vbg-file",
  video_object_removal: "vob-file",
};

// The page each tool lives on (this plan's routes): the lanes' cross-links
// and each result's next-step line point here.
export const TOOL_PAGES: Record<JobType, string> = {
  image_background_removal: "/transparent-png/",
  image_object_removal: "/remove-object-from-photo/",
  video_background_removal: "/video-background-remover/",
  video_object_removal: "/remove-object-from-video/",
};

// The job a signed-out visitor can run; the other three quote freely and
// ask for an account only at the run.
export const ANON_JOB: JobType = "image_background_removal";

export const JOB_TYPES = Object.keys(CAPABILITY_IDS) as JobType[];

// The bench owns the lanes. Anything else on a page that promises an upload —
// the home's hero proof, the "drop in a photo" links — asks the bench to open
// that lane's file chooser by dispatching this event on window, so the tap
// lands in an uploader instead of on a dead anchor.
export const OPEN_LANE_EVENT = "alphacut:open-lane";

export function openLanePicker(jobType: JobType = ANON_JOB): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_LANE_EVENT, { detail: { jobType } }));
}

export function isImageFile(f: File): boolean {
  return f.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(f.name);
}

export function isVideoFile(f: File): boolean {
  return f.type.startsWith("video/") || /\.(mp4|m4v|mov|webm)$/i.test(f.name);
}

// Reads a media file's dimensions and duration. Images reject when the
// browser cannot decode them (a corrupt file truly cannot be processed).
// Videos are tolerant: a clip whose metadata never loads (a short stub the
// platform's samples bind, a stream with no finite duration) resolves with
// zero dimensions and duration null, and the Worker prices it at the
// 2-second video minimum; the run itself decides whether the file is usable.
export function readMedia(
  f: File
): Promise<{ w: number; h: number; duration: number | null }> {
  return new Promise((resolve, reject) => {
    if (isImageFile(f)) {
      const img = new Image();
      const url = URL.createObjectURL(f);
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        URL.revokeObjectURL(url);
        resolve({ w, h, duration: null });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("corrupt"));
      };
      img.src = url;
      return;
    }
    const v = document.createElement("video");
    v.preload = "metadata";
    const url = URL.createObjectURL(f);
    let settled = false;
    const finish = (w: number, h: number, duration: number | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve({ w, h, duration });
    };
    v.onloadedmetadata = () => {
      const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null;
      finish(v.videoWidth, v.videoHeight, d);
    };
    v.onerror = () => finish(0, 0, null);
    window.setTimeout(() => finish(0, 0, null), 8000);
    v.src = url;
  });
}

// PUT a file to the upload URL the Worker signed, reporting progress 0-100.
export function putWithProgress(
  url: string,
  file: File,
  onPct: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onPct(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`upload ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(file);
  });
}

// The default demo stroke for an object-removal example: a closed ellipse
// around the centre, in natural pixel coordinates, so a sample run has a
// region to erase (the visitor can repaint it freely).
export function defaultStroke(w: number, h: number): number[][] {
  const pts: number[][] = [];
  const cx = w / 2;
  const cy = h / 2;
  const rx = Math.max(48, w * 0.14);
  const ry = Math.max(36, h * 0.12);
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry)]);
  }
  return pts;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function baseName(name: string | undefined): string {
  const base = (name ?? "clip").replace(/\.[a-z0-9]+$/i, "");
  return base.length > 0 ? base : "clip";
}
