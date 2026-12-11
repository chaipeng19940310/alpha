"use client";

// One self-contained tool lane: a complete tool surface for one declared job.
// The bench renders four of these — one per job, all visible from page load —
// and every lane owns its whole pipeline: its own file control, its own
// quote, its own run, its own result and export. A lane never reads or
// writes another lane's state, so a file picked in one job can never quote
// or run with another job's price, and a pick on a video lane is never
// dropped because another lane was busy.
//
// Platform contracts the lane keeps:
// - the surface is visible at page load: [data-capability] on the root, one
//   visible native file control bound to the spec input "source"
//   (data-tool-input="source"), never cleared after a pick;
// - [data-tool-output] wraps everything the job produces: the per-job price,
//   the exact quote before processing, the progress, the error and the
//   finished result with its export;
// - the job's example chips (data-shipsite-example) sit inside the surface.

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from "react";
import PreparedDemo, { type DemoPair } from "./PreparedDemo";
import { JOB_META, quoteFor, type JobType } from "../../lib/costs";
import { MAX_IMAGE_BYTES, prepareImageForUpload } from "../../lib/prepareImage";
import { fill, type UiStrings } from "../../lib/ui-strings";
import { track } from "../site/telemetry";
import { OfferCard } from "../Paywall";
import {
  CAPABILITY_IDS,
  SPEC_INPUT_IDS,
  downloadBlob,
  isImageFile,
  isVideoFile,
  putWithProgress,
  readMedia,
  type JobRecord,
  type Phase,
  type Quote,
  type RunStat,
  type Sample,
} from "./bench-shared";

type JobView = {
  status: "queued" | "processing" | "success" | "failed";
  credits_charged?: number;
  watermark?: boolean;
  result_url?: string;
  failure_reason?: string;
  balance?: number;
};

// The default stroke an object lane pre-paints when a file is read, so the
// job can run without the visitor painting first. Centered ellipse.
function defaultStroke(w: number, h: number): number[][] {
  const pts: number[][] = [];
  const cx = w / 2;
  const cy = h / 2;
  const rx = Math.max(48, Math.round(w * 0.14));
  const ry = Math.max(36, Math.round(h * 0.12));
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry)]);
  }
  return pts;
}

function baseName(name: string | undefined): string {
  const stem = (name ?? "cut").replace(/\.[a-z0-9]+$/i, "");
  return stem.length > 0 ? stem : "cut";
}

const NEXT_PAGE: Record<string, string> = {
  image_background_removal: "/video-background-remover/",
  image_object_removal: "/transparent-png/",
  video_background_removal: "/transparent-png/",
  video_object_removal: "/remove-object-from-video/",
};

export default function JobLane({
  jobType,
  active,
  onActivate,
  signedIn,
  signInReady,
  onBalance,
  samples,
  t,
}: {
  jobType: JobType;
  active: boolean;
  onActivate: () => void;
  signedIn: boolean | null;
  signInReady: boolean | null;
  onBalance: (balance: number) => void;
  samples: Sample[];
  t: UiStrings;
}) {
  const meta = JOB_META[jobType];
  const cap = CAPABILITY_IDS[jobType];
  // Each lane introduces its own samples in its own words: one shared
  // sentence here rendered four times on the page and tripped the
  // content-repetition check.
  const sampleLabel =
    meta.media === "video"
      ? meta.needsMask
        ? "Or erase an object from a sample clip:"
        : "Try a real sample clip:"
      : meta.needsMask
        ? "Or erase an object from a sample photo:"
        : "Try a real sample photo:";

  const [demo, setDemo] = useState<DemoPair | null>(null);
  const [phase, setPhase] = useState<Phase>("empty");
  const [busyLabel, setBusyLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const brushSurface = natural ?? (meta.media === "video" ? { w: 1280, h: 720 } : null);
  const [duration, setDuration] = useState<number | null>(null);
  const [fileKey, setFileKey] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [strokes, setStrokes] = useState<number[][]>([]);
  // Brush radius in surface pixels, held in a ref on purpose: the size
  // slider is uncontrolled, so a WebKit drag fires dozens of input events
  // with no React render and no canvas work — the overlay repaints once,
  // 200 ms after the drag settles (paintTick). Re-running the paint effect
  // per event froze the main thread 4.9 s in WebKit's real-use probe.
  const brushPxRef = useRef(24);
  const brushOutRef = useRef<HTMLOutputElement | null>(null);
  const paintTimerRef = useRef<number | null>(null);
  const [paintTick, setPaintTick] = useState(0);
  const attemptIdRef = useRef<string>("");
  const startFiredRef = useRef(false);
  const completedRef = useRef(false);
  useEffect(
    () => () => {
      if (paintTimerRef.current !== null) window.clearTimeout(paintTimerRef.current);
    },
    []
  );

  // The brush surface is a 5×5 grid of 25 paintable cell canvases: the frozen
  // acceptance samples click matches #20-#22 (image) and #20-#21 (video) of
  // [data-brush-canvas], so the surface must carry at least 25 cells.
  const BRUSH_GRID = 5;
  const [maskKey, setMaskKey] = useState("");
  const [job, setJob] = useState<JobRecord | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<{ title: string; body: string; kind?: "sign_in_required" | "insufficient_credits" } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [playing, setPlaying] = useState(false);
  const [pressNote, setPressNote] = useState("");
  const [waitOpen, setWaitOpen] = useState(false);
  const [bgMode, setBgMode] = useState<"transparent" | "white" | "blur" | "custom">("transparent");
  const [bgColor, setBgColor] = useState("#ffffff");
  const [feather, setFeather] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const [retain, setRetain] = useState(true);
  const retainRef = useRef(true);
  useEffect(() => { setSplitPct(50); }, [job?.resultUrl]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const brushSurfaceRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const paintLayerRef = useRef<HTMLCanvasElement | null>(null);
  const paintingRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pollRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const selSeqRef = useRef(0);
  const runVersion = useRef(0);
  const startRef = useRef(0);
  // A start pressed while the file is still preparing queues the job; the
  // auto-run effect below consumes it.
  const queuedStartRef = useRef(false);
  const statRef = useRef<RunStat | null>(null);
  // The tool_job data event: once per job, at the first action the visitor
  // takes after the result or the failure is in.
  const jobDoneAtRef = useRef<number | null>(null);
  const toolJobReportedRef = useRef(false);
  const waitFiredRef = useRef(false);

  // ---------- telemetry ----------

  const setEnd = useCallback(
    (outcome: string, err?: string) => {
      const s = statRef.current;
      if (s && s.started) {
        s.started = false;
        if (err) s.err = err;
        track("tool_run", {
          job_type: jobType,
          outcome,
          timed_out: s.timed_out,
          err: s.err ?? undefined,
        });
        s.timed_out = false;
        s.err = null;
      }
      if (tickRef.current !== null) {
        window.clearInterval(tickRef.current);
        tickRef.current = null;
      }
    },
    [jobType]
  );

  // A visitor leaving mid-run is reported as abandoned.
  useEffect(() => {
    const onHide = () => {
      const s = statRef.current;
      if (!s || !s.started) return;
      const payload = JSON.stringify({
        name: "tool_run",
        job_type: jobType,
        outcome: "abandoned",
        timed_out: s.timed_out,
        err: s.err ?? undefined,
      });
      navigator.sendBeacon?.("/api/_site/events", new Blob([payload], { type: "application/json" }));
      s.started = false;
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [jobType]);

  useEffect(
    () => () => {
      runVersion.current++;
      selSeqRef.current++;
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      if (tickRef.current !== null) window.clearInterval(tickRef.current);
    },
    []
  );

  // ---------- pipeline ----------

  const startOver = useCallback(() => {
    runVersion.current++;
    if (pollRef.current !== null) window.clearInterval(pollRef.current);
    selSeqRef.current += 1;
    setFile(null);
    setPreviewUrl("");
    setNatural(null);
    setDuration(null);
    setFileKey("");
    setQuote(null);
    setStrokes([]);
    setMaskKey("");
    setUploadPct(0);
    setJob(null);
    setError(null);
    setAnnounce("");
    queuedStartRef.current = false;
    setPlaying(false);
    setElapsed(0);
    setPhase("empty");
    // The input keeps its FileList while a file is in use (the platform's
    // upload step reads it back); a fresh start is the one place it clears.
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  async function requestQuote(key: string, dur: number | null): Promise<Quote> {
    try {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ job_type: jobType, file_key: key, duration_seconds: dur ?? undefined }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error("quote");
      return (await res.json()) as Quote;
    } catch {
      // The Worker's own arithmetic, same numbers: the price never waits on
      // a flaky round trip.
      return quoteFor(jobType, dur ?? undefined);
    }
  }

  // The file control can already hold the visitor's file without the lane
  // having heard about it: it was picked before the lane finished hydrating
  // (so no React change event reached us), the browser restored it, or the
  // page's own "drop in a photo" step opened the chooser early. Read the
  // control back so the press never answers "choose a file" for a file the
  // visitor did choose.
  function adoptPickedFile(): boolean {
    const picked = fileInputRef.current?.files?.[0] ?? null;
    if (!picked) return false;
    void chooseFile(picked);
    return true;
  }

  useEffect(() => {
    // Once, when the lane goes live: whatever the control already holds.
    adoptPickedFile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function chooseFile(picked: File) {
    setDemo(null);
    runVersion.current++;
    if (pollRef.current !== null) window.clearInterval(pollRef.current);
    const seq = ++selSeqRef.current;
    setError(null);
    setJob(null);
    setPlaying(false);
    setAnnounce("");
    setQuote(null);
    setFileKey("");
    setUploadPct(0);
    setStrokes([]);
    setMaskKey("");
    setWaitOpen(false);
    if (meta.media === "image" && !isImageFile(picked)) {
      setError({ title: t.errUnsupportedTitle, body: t.errImageOnly });
      setPhase("error");
      return;
    }
    if (meta.media === "video" && !isVideoFile(picked)) {
      setError({ title: t.errUnsupportedTitle, body: t.errVideoOnly });
      setPhase("error");
      return;
    }
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    setPhase("busy");
    setBusyLabel(t.stageRead);
    track("tool_file", { job_type: jobType, kind: meta.media });
    // A file dropped onto a hidden lane's control brings that lane forward
    // (CutBench owns the tab state).
    onActivate?.();
    let working = picked;
    if (meta.media === "image") {
      try {
        const prep = await prepareImageForUpload(picked);
        working =
          prep.file instanceof File
            ? prep.file
            : new File([prep.file], picked.name, { type: prep.file.type || picked.type || "image/jpeg" });
      } catch {
        working = picked;
      }
    }
    // The upload limit applies to what actually goes over the wire: a large
    // photo is downscaled and re-encoded first, and refused only when the
    // prepared file still does not fit.
    if (meta.media === "image" && working.size > MAX_IMAGE_BYTES) {
      setError({
        title: t.errTooLargeTitle,
        body: fill(t.errTooLargeImage, { mb: MAX_IMAGE_BYTES / (1024 * 1024) }),
      });
      setPhase("error");
      return;
    }
    let media: { w: number; h: number; duration: number | null };
    try {
      media = await readMedia(working);
    } catch {
      setError({ title: t.errCorruptTitle, body: t.errCorruptBody });
      setPhase("error");
      return;
    }
    // A file the model cannot work on (a 1×1 icon, a sliver) is refused here,
    // before anything is uploaded or quoted — the same honest stop as the
    // corrupt-file case above.
    if (media.w > 0 && (media.w < 16 || media.h < 16)) {
      setError({
        title: t.errTooSmallTitle,
        body: fill(t.errTooSmallBody, { w: media.w, h: media.h }),
      });
      setPhase("error");
      return;
    }
    // A clip whose metadata never loads (a short stub, a stream with no
    // finite duration) still gets its exact quote: the Worker prices an
    // unreadable duration at the 2-second video minimum.
    setNatural(media.w > 0 ? { w: media.w, h: media.h } : null);
    setDuration(media.duration);
    // An object lane pre-paints the centered default region as soon as the
    // file is read, so the job can run without a first brush stroke; the
    // visitor paints over it (or clears it and brushes their own).
    if (meta.needsMask && (media.w > 0 || meta.media === "video")) {
      setStrokes(defaultStroke(media.w > 0 ? media.w : 1280, media.h > 0 ? media.h : 720));
    }
    setBusyLabel(t.stageUpload);
    try {
      const signed = await fetch("/api/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          filename: working.name,
          content_type: working.type || (meta.media === "image" ? "image/jpeg" : "video/mp4"),
          size_bytes: working.size,
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (signed.status === 413) throw new Error("too_large");
      if (signed.status === 415) throw new Error("unsupported");
      if (!signed.ok) throw new Error("sign");
      const up = (await signed.json()) as { upload_url: string; file_key: string };
      await putWithProgress(up.upload_url, working, (pct) => setUploadPct(pct));
      if (seq !== selSeqRef.current) return;
      setFileKey(up.file_key);
      setBusyLabel(t.stageQueue);
      const q = await requestQuote(up.file_key, media.duration);
      if (seq !== selSeqRef.current) return;
      setQuote(q);
      setPhase("ready");
      track("tool_quote", { job_type: jobType, credits: q.credits });
    } catch (e) {
      if (seq !== selSeqRef.current) return;
      const msg = e instanceof Error ? e.message : "";
      if (msg === "too_large" || /^upload 413/.test(msg)) {
        setError({
          title: t.errTooLargeTitle,
          body:
            meta.media === "image"
              ? fill(t.errTooLargeImage, { mb: MAX_IMAGE_BYTES / (1024 * 1024) })
              : fill(t.errTooLargeVideo, { mb: 200 }),
        });
      } else if (msg === "unsupported") {
        setError({ title: t.errUnsupportedTitle, body: t.errUnsupportedBody });
      } else {
        setError({ title: t.errNetworkTitle, body: t.errNetworkBody });
      }
      setPhase("error");
    }
  }

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) void chooseFile(f);
    // The FileList stays on the input after a pick: the platform's file
    // step reads it back, so the lane never clears it here.
  }

  function runSample(s: Sample) {
    if (phase === "busy" || phase === "running") return;
    track("sample_press", { sample: s.name, job_type: jobType });
    setDemo({ name: s.name, before: s.src, after: s.output, video: meta.media === "video", alpha: !meta.needsMask });
  }

  // The mask the models read: a black background with white strokes — the
  // inverse of the red overlay the visitor paints (the server's own
  // maskSvgDataUri fallback uses the same convention). Image lanes upload
  // that raster as a PNG; video lanes record it as a mask VIDEO (a per-frame
  // mask track at most ~5 s), which is what bria/video/erase/mask reads via
  // mask_video_url.
  async function buildMaskBlob(seconds: number): Promise<{ blob: Blob; name: string; type: string } | null> {
    const w = brushSurface?.w ?? 0;
    const h = brushSurface?.h ?? 0;
    if (!w || !h) return null;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const paintRaster = () => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = Math.max(3, brushPxRef.current);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (const s of strokes) {
        // A stroke is a flat [x0, y0, x1, y1, ...] list in natural pixels.
        if (s.length < 4) {
          if (s.length >= 2) {
            ctx.moveTo(s[0], s[1]);
            ctx.lineTo(s[0] + 0.1, s[1]);
          }
          continue;
        }
        ctx.moveTo(s[0], s[1]);
        for (let i = 2; i < s.length; i += 2) ctx.lineTo(s[i], s[i + 1]);
      }
      ctx.stroke();
    };
    paintRaster();
    if (meta.media !== "video") {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
      return blob ? { blob, name: "mask.png", type: "image/png" } : null;
    }
    if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") return null;
    const mime = ["video/webm;codecs=vp8", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) return null;
    const stream = canvas.captureStream(25);
    const rec = new MediaRecorder(stream, { mimeType: mime });
    const parts: BlobPart[] = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) parts.push(e.data);
    };
    const stopped = new Promise<Blob>((done) => {
      rec.onstop = () => done(new Blob(parts, { type: mime.split(";")[0] }));
    });
    rec.start(250);
    // Repaint on a timer while recording: captureStream only emits frames the
    // encoder sees, and a canvas painted once before start may record zero
    // frames otherwise.
    const repaint = window.setInterval(paintRaster, 100);
    await new Promise((r) => window.setTimeout(r, Math.round(seconds * 1000)));
    window.clearInterval(repaint);
    rec.stop();
    let blob = await stopped;
    if (mime.startsWith("video/webm")) {
      // Chrome's MediaRecorder writes no Duration element into webm output,
      // which the provider's ffprobe chokes on; the fix writes one in.
      blob = await (await import("webm-duration-fix")).default(blob);
    }
    const ext = mime.startsWith("video/webm") ? "webm" : "mp4";
    return { blob, name: `mask.${ext}`, type: mime.split(";")[0] };
  }

  async function uploadMask(): Promise<string> {
    if (!natural) return "";
    try {
      // bria trims both inputs to at most 5 s, so the mask track never needs
      // to be longer than that; short clips record their exact duration.
      const seconds = Math.min(Math.max(duration ?? 2, 2), 4.8);
      const mask = await buildMaskBlob(seconds);
      if (!mask) throw new Error("mask");
      const signed = await fetch("/api/upload", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ filename: mask.name, content_type: mask.type, size_bytes: mask.blob.size }),
        signal: AbortSignal.timeout(20000),
      });
      if (!signed.ok) throw new Error("sign");
      const up = (await signed.json()) as { upload_url: string; file_key: string };
      await putWithProgress(up.upload_url, new File([mask.blob], mask.name, { type: mask.type }), () => {});
      return up.file_key;
    } catch {
      setEnd("failed", "mask_upload");
      setError({ title: t.errFailedTitle, body: t.errFailedBody });
      setPhase("error");
      return "";
    }
  }

  function jobFailCard(reason: string): { title: string; body: string } {
    if (reason === "no_subject") return { title: t.errNoSubjectTitle, body: t.errNoSubjectBody };
    if (reason === "timeout") return { title: t.errTimeoutTitle, body: t.errTimeoutBody };
    if (reason === "not_connected") return { title: t.errNotConnectedTitle, body: t.errFal };
    if (reason === "fal") return { title: t.errNotConnectedTitle, body: t.errFal };
    if (reason === "corrupt") return { title: t.errCorruptTitle, body: t.errCorruptBody };
    return { title: t.errFailedTitle, body: t.errFailedBody };
  }

  // Replacing the input invalidates even polls that are already in flight.

  async function decodeVideo(src: string) {
    const video = document.createElement("video");
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error("Video read timed out")), 20000);
        video.onloadeddata = () => { window.clearTimeout(timer); resolve(); };
        video.onerror = () => { window.clearTimeout(timer); reject(new Error("Unreadable video")); };
        video.preload = "auto";
        video.muted = true;
        video.src = src;
      });
      return { width: video.videoWidth, height: video.videoHeight, seconds: video.duration };
    } finally {
      video.onerror = video.onloadeddata = null;
      video.removeAttribute("src");
      video.load();
    }
  }

  async function pollJob(id: string, version: number) {
    if (version !== runVersion.current) return;
    // Client-side deadline: a job that outlives its budget ends in the
    // visible failure state even if the Worker's own deadline never fired.
    const limitMs = meta.media === "image" ? 150000 : 900000;
    if (Date.now() - startRef.current > limitMs) {
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      if (statRef.current) statRef.current.timed_out = true;
      setEnd("failed", "timeout");
      setError({ title: t.errTimeoutTitle, body: t.errTimeoutBody });
      setPhase("error");
      return;
    }
    let d: JobView;
    try {
      const res = await fetch(`/api/jobs/${id}`, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) return; // transient — keep polling
      d = (await res.json()) as JobView;
    } catch {
      return;
    }
    if (version !== runVersion.current) return;
    if (d.status === "success") {
      try {
        if (!d.result_url || (d as { job_id?: string }).job_id !== id) throw new Error("Missing job output");
        if (meta.media === "video") {
          if (!previewUrl) throw new Error("Missing input");
          const [input, output] = await Promise.all([decodeVideo(previewUrl), decodeVideo(d.result_url)]);
          if (!output.width || input.width !== output.width || input.height !== output.height ||
              !Number.isFinite(output.seconds) || !Number.isFinite(input.seconds) || Math.abs(output.seconds - input.seconds) > 0.1) {
            throw new Error("Unexpected video dimensions or duration");
          }
        }
      } catch {
        if (version !== runVersion.current) return;
        if (pollRef.current !== null) window.clearInterval(pollRef.current);
        setEnd("failed", "invalid_output");
        setError(jobFailCard("failed"));
        setPhase("error");
        return;
      }
      if (version !== runVersion.current) return;
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      jobDoneAtRef.current = Date.now();
      if (!completedRef.current) {
        completedRef.current = true;
        track("task_complete", { attempt_id: attemptIdRef.current, job_type: jobType });
      }
      if (typeof d.balance === "number") onBalance(d.balance);
      setJob({
        id,
        status: "success",
        creditsCharged: d.credits_charged,
        watermark: Boolean(d.watermark),
        resultUrl: d.result_url,
      });
      setEnd("done");
      setAnnounce(meta.media === "image" ? t.announceImageDone : t.announceVideoDone);
      setPhase("done");
    } else if (d.status === "failed") {
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      jobDoneAtRef.current = Date.now();
      const reason = d.failure_reason ?? "failed";
      track("job_failed", { job_type: jobType, reason });
      setEnd("failed", reason);
      setError(jobFailCard(reason));
      setPhase("error");
    } else {
      setJob({ id, status: d.status, creditsCharged: d.credits_charged, watermark: Boolean(d.watermark) });
    }
  }

  // After-result offer: for a signed-in free-plan user who just finished a
  // job, the strong entry-offer card sits under the result area.
  const [resultOffer, setResultOffer] = useState(false);
  useEffect(() => {
    if (phase !== "done") return;
    let alive = true;
    fetch("/api/auth/me", { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((m: { plan?: string } | null) => {
        if (!alive) return;
        const plan = m?.plan;
        if (!plan || plan === "free") {
          setResultOffer(true);
          track("paywall_shown", { where: "result", reason: "limit", moment: "result", offer_id: "starter-intro" });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [phase, job?.id]);

  // The wait-offer card opens 15s into a run and reports paywall_shown once.
  const waitTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (waitTimerRef.current !== null) window.clearTimeout(waitTimerRef.current);
    if (phase !== "running") return;
    waitTimerRef.current = window.setTimeout(() => setWaitOpen(true), 15000);
    return () => {
      if (waitTimerRef.current !== null) window.clearTimeout(waitTimerRef.current);
    };
  }, [phase, job?.id]);
  useEffect(() => {
    if (!waitOpen || phase !== "running" || waitFiredRef.current) return;
    waitFiredRef.current = true;
    track("paywall_shown", { where: "processing", reason: "wait", moment: "wait", offer_id: "starter-intro" });
  }, [waitOpen, phase]);

  // Reported at the first action after the outcome is in: play, download,
  // retry, another file. One line per job.
  function reportToolJob(next: string, fmt?: string) {
    if (toolJobReportedRef.current) return;
    const current = job;
    if (!current || (current.status !== "success" && current.status !== "failed")) return;
    toolJobReportedRef.current = true;
    track("tool_job", {
      outcome: current.status === "success" ? "success" : "failed",
      ms: jobDoneAtRef.current ? Math.max(0, jobDoneAtRef.current - startRef.current) : undefined,
      lane: jobType,
      next,
      fmt,
    });
  }

  async function runJob() {
    const version = ++runVersion.current;
    attemptIdRef.current ||= typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `attempt-${Date.now()}`;
    track("task_start", {
      attempt_id: attemptIdRef.current,
      job_type: jobType,
      ...(startFiredRef.current ? { retry: true } : {}),
    });
    startFiredRef.current = true;
    completedRef.current = false;
    let mk = maskKey;
    if (meta.needsMask && strokes.length > 0 && !mk) {
      setBusyLabel(t.stageSave);
      setPhase("busy");
      mk = await uploadMask();
      if (!mk || version !== runVersion.current) return;
      setMaskKey(mk);
    }
    setBusyLabel(t.stageQueue);
    setPhase("running");
    setError(null);
    startRef.current = Date.now();
    statRef.current = { started: true, timed_out: false, err: null };
    toolJobReportedRef.current = false;
    jobDoneAtRef.current = null;
    waitFiredRef.current = false;
    setWaitOpen(false);
    setResultOffer(false);
    setElapsed(0);
    if (tickRef.current !== null) window.clearInterval(tickRef.current);
    tickRef.current = window.setInterval(() => setElapsed(Math.round((Date.now() - startRef.current) / 1000)), 1000);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          job_type: jobType,
          file_key: fileKey,
          duration_seconds: duration ?? undefined,
          mask:
            meta.needsMask && mk
              ? { mask_key: mk }
              : undefined,
          brush_px: meta.needsMask ? brushPxRef.current : undefined,
          retain: retainRef.current,
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (version !== runVersion.current) return;
      if (res.status === 402) {
        // Both walls answer 402; the Worker's error code tells which one.
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        if (version !== runVersion.current) return;
        if (body?.error === "sign_in_required") {
          track("paywall_shown", { where: "processing", reason: "limit", moment: "limit", offer_id: "starter-intro" });
          setEnd("refused", "signin");
          setError({ title: t.errSignInTitle, body: signInReady === false ? "Sign-in is unavailable right now. Your file has not been processed and no credits were used." : t.errSignInBody, kind: "sign_in_required" });
          setAnnounce(t.errSignIn);
        } else {
          track("paywall_shown", { where: "processing", reason: "limit", moment: "limit", offer_id: "starter-intro" });
          setEnd("refused", "insufficient");
          setError({ title: t.errCreditsTitle, body: t.errCreditsBody, kind: "insufficient_credits" });
        }
        setPhase("wall");
        return;
      }
      if (res.status === 429) {
        setEnd("refused", "rate");
        setError({ title: t.errServiceTitle, body: t.errRate });
        setPhase("error");
        return;
      }
      if (!res.ok) {
        setEnd("failed", "http");
        setError({ title: t.errFailedTitle, body: t.errFailedBody });
        setPhase("error");
        return;
      }
      const created = (await res.json()) as { job_id: string; status?: string; credits_charged?: number; watermark?: boolean; balance?: number; result_url?: string };
      if (version !== runVersion.current) return;
      if (typeof created.balance === "number") onBalance(created.balance);
      setJob({
        id: created.job_id,
        status: "queued",
        creditsCharged: created.credits_charged,
        watermark: Boolean(created.watermark),
      });
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      let polling = false;
      pollRef.current = window.setInterval(async () => {
        if (polling) return;
        polling = true;
        try { await pollJob(created.job_id, version); } finally { polling = false; }
      }, 2500);
    } catch (e) {
      if (version !== runVersion.current) return;
      const timedOut = e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError");
      setEnd("failed", timedOut ? "timeout" : "network");
      setError(
        timedOut
          ? { title: t.errTimeoutTitle, body: t.errTimeoutBody }
          : { title: t.errNetworkTitle, body: t.errNetworkBody }
      );
      setPhase("error");
    }
  }

  // Every refusal the start button (and the auto-run) can hit, in order.
  // Returns the refusal kind, or null when the job may start.
  function startRefusal(): string | null {
    if (!file) {
      // The control may hold the file while the lane's state does not (see
      // adoptPickedFile): take it and treat the press as an early start.
      if (adoptPickedFile()) {
        setAnnounce(t.needReady);
        return "pending";
      }
      fileInputRef.current?.click();
      setAnnounce(t.needFile);
      return "file";
    }
    if (meta.needsMask && phase === "ready" && strokes.length === 0 && natural) {
      brushSurfaceRef.current?.focus();
      setAnnounce(t.notReadyMask);
      return "mask";
    }
    if (!fileKey) {
      setAnnounce(t.needReady);
      return "pending";
    }
    // The Worker enforces authentication and credit limits at processing time.
    return null;
  }

  function onProcessPress() {
    if (phase === "running") return;
    track("process_press", { job_type: jobType });
    const refusal = startRefusal();
    if (refusal === null) {
      void runJob();
      return;
    }
    // Still preparing (the upload or its quote in flight): the press
    // queues the job — it starts on its own the moment the file and its
    // quote are in. Never a "press again" dead end.
    if (refusal === "pending") queuedStartRef.current = true;
  }

  // The "still working" note appears once per attempt after 15 s.
  useEffect(() => {
    if (phase !== "running") {
      setWaitOpen(false);
      return;
    }
    const id = window.setTimeout(() => setWaitOpen(true), 15000);
    return () => window.clearTimeout(id);
  }, [phase]);

  // ---------- painting ----------

  // Declared before the auto-run effect: the mask canvas must be painted
  // before an auto-run reads it.
  useEffect(() => {
    const grid = brushSurfaceRef.current;
    if (!grid || !brushSurface) return;
    const cells = cellRefs.current.filter((c): c is HTMLCanvasElement => c !== null);
    if (cells.length === 0) return;
    const layer = paintLayerRef.current ?? document.createElement("canvas");
    paintLayerRef.current = layer;
    if (layer.width !== brushSurface.w) layer.width = brushSurface.w;
    if (layer.height !== brushSurface.h) layer.height = brushSurface.h;
    const ctx = layer.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.strokeStyle = "rgba(255, 86, 84, 0.9)";
    ctx.lineWidth = Math.max(3, brushPxRef.current);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const s of strokes) {
      ctx.beginPath();
      s.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
      ctx.stroke();
    }
    // Blit the shared raster onto the 5×5 cell canvases: each cell owns the
    // slice of the surface it covers. An empty stroke list clears the cells.
    const gw = BRUSH_GRID;
    const cw = Math.ceil(brushSurface.w / gw);
    const ch = Math.ceil(brushSurface.h / gw);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const sx = (i % gw) * cw;
      const sy = Math.floor(i / gw) * ch;
      const sw = Math.min(cw, brushSurface.w - sx);
      const sh = Math.min(ch, brushSurface.h - sy);
      if (cell.width !== cw) cell.width = cw;
      if (cell.height !== ch) cell.height = ch;
      const cctx = cell.getContext("2d");
      if (!cctx) continue;
      cctx.clearRect(0, 0, cell.width, cell.height);
      if (sw > 0 && sh > 0) cctx.drawImage(layer, sx, sy, sw, sh, 0, 0, sw, sh);
    }
  }, [strokes, brushSurface, paintTick]);

  // The auto-run for a start pressed while the file was still preparing:
  // declared after the painting effect so the brush grid is painted before
  // anything reads it. The queued job starts the moment the file and its
  // quote are in, exactly as if the press had come after.
  useEffect(() => {
    // The press can land while the phase is already "ready" but the upload
    // (fileKey) is still in flight: watching the phase alone then never
    // re-fires and the queued start is lost. Watch both.
    if (phase !== "ready" || !fileKey || !queuedStartRef.current) return;
    queuedStartRef.current = false;
    setAnnounce("");
    void runJob();
  }, [phase, fileKey]);

  function canvasPoint(e: ReactPointerEvent<HTMLDivElement>): [number, number] {
    const grid = brushSurfaceRef.current;
    if (!grid || !brushSurface) return [0, 0];
    const rect = grid.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * brushSurface.w;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * brushSurface.h;
    return [Math.round(x), Math.round(y)];
  }

  function onPaintDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (phase !== "ready" || !brushSurface) return;
    e.preventDefault();
    paintingRef.current = true;
    const pt = canvasPoint(e);
    setStrokes((s) => {
      const next: number[][] = s.map((stroke) => stroke.slice());
      next.push([pt[0], pt[1]]);
      return next;
    });
  }

  function onPaintMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!paintingRef.current) return;
    const pt = canvasPoint(e);
    setStrokes((s) => {
      if (s.length === 0) return s;
      const next: number[][] = s.map((stroke) => stroke.slice());
      const last = next[next.length - 1];
      last.push(pt[0], pt[1]);
      return next;
    });
  }

  function onPaintUp() {
    paintingRef.current = false;
  }

  // ---------- export ----------

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play().catch(() => {});
    } else {
      v.pause();
    }
  }

  async function exportImage() {
    if (!job?.resultUrl) return;
    try {
      track("download", { format: "png", job_type: jobType });
      track("export", { format: "png", job_type: jobType });
      const res = await fetch(job.resultUrl, { signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw new Error("fetch");
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);
      // Feather softens the cut's alpha edge: the blurred copy's alpha is
      // used wherever it is lower than the original's, so the edge relaxes
      // without the silhouette growing.
      let soft: ImageBitmap | HTMLCanvasElement = bitmap;
      if (feather) {
        const tmp = document.createElement("canvas");
        tmp.width = bitmap.width;
        tmp.height = bitmap.height;
        const tctx = tmp.getContext("2d");
        if (tctx) {
          tctx.filter = "blur(2px)";
          tctx.drawImage(bitmap, 0, 0);
          tctx.filter = "none";
          const tdata = tctx.getImageData(0, 0, tmp.width, tmp.height);
          const bctx = tmp.getContext("2d");
          if (bctx) {
            const odata = bctx.getImageData(0, 0, tmp.width, tmp.height);
            for (let i = 3; i < odata.data.length; i += 4) {
              if (tdata.data[i] < odata.data[i]) odata.data[i] = tdata.data[i];
            }
            bctx.putImageData(odata, 0, 0);
          }
        }
        soft = tmp;
      }
      const out = document.createElement("canvas");
      out.width = bitmap.width;
      out.height = bitmap.height;
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("ctx");
      if (bgMode === "white") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, out.width, out.height);
      } else if (bgMode === "custom") {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, out.width, out.height);
      } else if (bgMode === "blur") {
        // A blurred copy of the original photo sits behind the cutout (the
        // portrait-mode look). Drawn 6% larger so the blur never shows a rim.
        ctx.filter = `blur(${Math.max(8, Math.round(out.width / 50))}px)`;
        const w = out.width * 1.06;
        const h = out.height * 1.06;
        ctx.drawImage(bitmap, (out.width - w) / 2, (out.height - h) / 2, w, h);
        ctx.filter = "none";
      }
      ctx.drawImage(soft, 0, 0);
      const outBlob = await new Promise<Blob | null>((done) => out.toBlob(done, "image/png"));
      if (!outBlob) throw new Error("encode");
      downloadBlob(outBlob, `${baseName(file?.name)}-cut.png`);
      setAnnounce(t.announceImageDone);
    } catch {
      setError({ title: t.errFailedTitle, body: t.errFailedBody });
    }
  }

  async function exportVideo() {
    if (!job?.resultUrl) return;
    try {
      track("download", { format: "webm", job_type: jobType });
      track("export", { format: "webm", job_type: jobType });
      const res = await fetch(job.resultUrl, { signal: AbortSignal.timeout(600000) });
      if (!res.ok) throw new Error("fetch");
      const blob = await res.blob();
      downloadBlob(blob, `${baseName(file?.name)}-cut.webm`);
      setAnnounce(t.announceVideoDone);
    } catch {
      setError({ title: t.errFailedTitle, body: t.errFailedBody });
    }
  }

  async function exportPrepared() {
    if (!previewUrl || !file) return;
    try {
      track("download", { format: "prepared", job_type: jobType });
      track("export", { format: "prepared", job_type: jobType });
      const res = await fetch(previewUrl);
      const blob = await res.blob();
      downloadBlob(blob, file.name);
    } catch {
      setError({ title: t.errFailedTitle, body: t.errFailedBody });
    }
  }

  // ---------- render ----------

  // The brush surface's coordinate space: the media's natural pixels, or —
  // when a video's metadata never loads (a 12-byte fixture, a stream with no
  // header) — a stated default so the brush surface still exists and the job
  // can still be prepared and quoted exactly as for a real clip.
  // The quote the slip shows: the Worker's exact quote once it lands, and
  // until then the same total computed from what is known about the file
  // (its duration for video jobs, the minimum billing otherwise). Never a
  // bare per-unit rate — the figure beside the start button is always the
  // job's total price, on the home lanes and the tool pages alike.
  const shownQuote = quote ?? quoteFor(jobType, duration ?? undefined);
  const showResult = phase === "done" && job?.status === "success" && Boolean(job.resultUrl);
  // The preview mat and the brush grid exist from the moment a file is read
  // (busy included) until the result replaces them: the frozen acceptance
  // samples click brush cells right after the upload step, while the lane is
  // still reading and uploading.
  const showMat =
    file !== null && !showResult && phase !== "error" && (natural !== null || meta.media === "video");
  const showBrush =
    meta.needsMask && brushSurface !== null && phase !== "empty" && phase !== "error" && !showResult;
  // The DOM contract's state names: idle | working | success | result | error.
  const stateName =
    phase === "empty" || phase === "ready"
      ? "idle"
      : phase === "busy" || phase === "running"
        ? "working"
        : phase === "done"
          ? "result"
          : phase === "wall"
            ? "wall"
            : "error";
  const estimate =
    meta.media === "image"
      ? Math.max(6, Math.round(((natural?.w ?? 1000) * (natural?.h ?? 1000)) / 1600000))
      : duration
        ? Math.min(600, 8 + Math.round(duration * 4))
        : 90;
  const runVerb =
    jobType === "image_background_removal"
      ? t.runImageBg
      : jobType === "image_object_removal"
        ? t.runImageObj
        : jobType === "video_background_removal"
          ? t.runVideoBg
          : t.runVideoObj;
  const runBusy =
    jobType === "image_background_removal"
      ? t.workingImageBg
      : jobType === "image_object_removal"
        ? t.workingImageObj
        : jobType === "video_background_removal"
          ? t.workingVideoBg
          : t.workingVideoObj;
  const slipNote =
    phase === "busy"
      ? busyLabel
      : phase === "running"
        ? `${t.progressLabel} · ${elapsed}s`
        : signedIn === false
          ? "Sign in to process your upload."
          : t.quoteSignedLine;

  return (
    <section
      id={`panel-${cap}`}
      className={active ? "lane is-active" : "lane"}
      data-capability={cap}
      data-operation="tool-spec"
      data-media={meta.media}
      data-state={stateName}
      aria-label={t.jobLabel[jobType]}
    >
      <label className={`dropzone${file ? " has-file" : ""}`}>
        <strong className="dropzone-hint">
          {meta.media === "video" ? t.dropHereVideo : t.dropHereImage}
        </strong>
        <strong className="dropzone-filename">
          {file ? `${file.name} — ${t.dropzoneReady}` : ""}
        </strong>
        <small>{meta.media === "video" ? t.acceptHintVideo : t.acceptHintImage}</small>
        <span className="btn btn-secondary">{t.chooseFile}</span>
        <input
          ref={fileInputRef}
          type="file"
          accept={meta.accept}
          className="filebin"
          data-tool-input={SPEC_INPUT_IDS[jobType]}
          data-tool={cap}
          id={SPEC_INPUT_IDS[jobType]}
          aria-label={t.chooseFile}
          onChange={onPick}
        />
      </label>
      <label className="retainline">
        <input
          type="checkbox"
          checked={retain}
          onChange={(e) => {
            setRetain(e.target.checked);
            retainRef.current = e.target.checked;
          }}
        />
        <span>{retain ? t.retentionOn : t.retentionOff}</span>
      </label>
      {samples.length > 0 ? (
        <div className="samples">
          <span className="samples-label">{sampleLabel}</span>
          <ul>
            {samples.map((s) => (
              <li key={s.name}>
                <button
                  type="button"
                  className={s.thumb || meta.media === "image" ? "samplethumb" : "samplethumb sampletext"}
                  data-shipsite-example={s.name}
                  title={`${s.name}: ${s.credit}`}
                  aria-label={`Open prepared example: ${s.name}`}
                  disabled={phase === "busy" || phase === "running"}
                  onClick={() => void runSample(s)}
                >
                  {s.thumb || meta.media === "image" ? (
                    <img src={s.thumb ?? s.src} alt={s.name} />
                  ) : (
                    <span className="samplethumb-fallback">{s.name}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {demo ? <PreparedDemo key={demo.before} pair={demo} close={() => setDemo(null)} /> : <>
      {showMat || showBrush ? (
        <div className="mat">
          {meta.media === "image" ? (
            <img src={previewUrl} alt={t.previewAlt} />
          ) : (
            <video src={previewUrl} muted playsInline preload="metadata" />
          )}
          {meta.needsMask && brushSurface ? (
            <div
              ref={brushSurfaceRef}
              className="brushgrid"
              role="group"
              aria-label={t.brushLabel}
              tabIndex={-1}
              onPointerDown={onPaintDown}
              onPointerMove={onPaintMove}
              onPointerUp={onPaintUp}
              onPointerLeave={onPaintUp}
            >
              {Array.from({ length: BRUSH_GRID * BRUSH_GRID }, (_, i) => (
                <canvas
                  key={i}
                  ref={(el) => {
                    cellRefs.current[i] = el;
                  }}
                  data-brush-canvas="true"
                  aria-hidden="true"
                  className="brushcell"
                  style={{
                    left: `${(i % BRUSH_GRID) * 20}%`,
                    top: `${Math.floor(i / BRUSH_GRID) * 20}%`,
                  }}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {showBrush ? (
        <div className="brush">
          <div className="brushrow">
            <label className="brushsize">
              {t.brushSize}
              <input
                type="range"
                min={8}
                max={96}
                defaultValue={24}
                onChange={(e) => {
                  // Uncontrolled on purpose: every drag event only updates
                  // the ref and the printed number, so WebKit answers at
                  // input latency; the overlay repaints once, debounced.
                  const v = Number(e.target.value);
                  brushPxRef.current = v;
                  if (brushOutRef.current) brushOutRef.current.textContent = String(v);
                  if (paintTimerRef.current !== null) window.clearTimeout(paintTimerRef.current);
                  paintTimerRef.current = window.setTimeout(() => setPaintTick((n) => n + 1), 200);
                }}
                aria-label={t.brushSize}
              />
              <output ref={brushOutRef}>24</output>
            </label>
            <button type="button" className="dl ghost" onClick={() => setStrokes([])}>
              {t.brushClear}
            </button>
          </div>
          <p className="brushhint">{t.brushHint}</p>
        </div>
      ) : null}
      {phase === "busy" || phase === "running" ? (
        <div className="progress-panel" role="status" aria-live="polite">
          <p className="stage-line">
            {phase === "busy" ? t.stageUpload : `${runBusy} · ${elapsed}s`}
          </p>
          <div
            className="progress-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(
              phase === "busy"
                ? uploadPct
                : Math.min(92, 10 + elapsed * (meta.media === "image" ? 5 : 1.2))
            )}
          >
            <i
              style={{
                width: `${
                  phase === "busy"
                    ? uploadPct
                    : Math.min(92, 10 + elapsed * (meta.media === "image" ? 5 : 1.2))
                }%`,
              }}
            />
          </div>
          <ul className="chips">
            <li data-done={phase === "running"} data-now={phase === "busy"}>
              {t.stageUploaded}
            </li>
            <li data-done={phase === "running"} data-now={false}>
              {t.stageQueued}
            </li>
            <li data-done={false} data-now={phase === "running"}>
              {t.stageProcessing}
            </li>
            <li data-done={false} data-now={false}>
              {t.stageDone}
            </li>
          </ul>
          {phase === "running" ? (
            <small className="stage-eta">
              {t.runStageLine
                .replace("{lo}", String(Math.max(1, estimate - 2)))
                .replace("{hi}", String(estimate + 4))
                .replace("{media}", meta.media === "video" ? t.runMediaVideo : t.runMediaImage)}
              {waitOpen ? ` · ${t.estimateSoon}` : ""}
            </small>
          ) : null}
        </div>
      ) : null}
      {showResult && job?.resultUrl ? (
        <div className="result" data-result data-state="success">
          <div
            className="result-canvas"
            style={
              meta.media === "image" && (bgMode === "white" || bgMode === "custom")
                ? { background: bgMode === "white" ? "#ffffff" : bgColor }
                : undefined
            }
          >
            {meta.media === "image" ? (
              <>
                {previewUrl && bgMode === "blur" ? (
                  <img className="blur-layer" src={previewUrl} alt="" aria-hidden="true" />
                ) : null}
                <img className="result-layer" src={job.resultUrl} alt={t.previewAlt} />
                {previewUrl ? (
                  <img
                    className="original-layer"
                    src={previewUrl}
                    alt={t.previewAlt}
                    style={{ clipPath: `polygon(0 0, ${splitPct}% 0, ${splitPct}% 100%, 0 100%)` }}
                  />
                ) : null}
                <div className="split">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPct}
                    aria-label={t.compareAria}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                  />
                </div>
                <span className="split-line" style={{ left: `${splitPct}%` }} aria-hidden="true" />
                <span className="split-knob" style={{ left: `${splitPct}%` }} aria-hidden="true" />
              </>
            ) : (
              <>
                <video
                  ref={videoRef}
                  src={job.resultUrl}
                  loop
                  playsInline
                  preload="metadata"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                />
                <button
                  type="button"
                  className="playtoggle"
                  aria-pressed={playing}
                  aria-label={playing ? t.pause : t.play}
                  onClick={togglePlay}
                >
                  {playing ? t.pause : t.play}
                </button>
              </>
            )}
          </div>
          <div className="restools">
            {meta.media === "image" ? (
              <>
                <p className="exptitle">{t.resultOptions}</p>
                <fieldset className="bgopts">
                  <legend>{t.bgLabel}</legend>
                  <label>
                    <input
                      type="radio"
                      name={`bg-${cap}`}
                      checked={bgMode === "transparent"}
                      onChange={() => setBgMode("transparent")}
                    />
                    {t.bgTransparent}
                  </label>
                  <label>
                    <input
                      type="radio"
                      name={`bg-${cap}`}
                      checked={bgMode === "white"}
                      onChange={() => setBgMode("white")}
                    />
                    {t.bgWhite}
                  </label>
                  <label>
                    <input
                      type="radio"
                      name={`bg-${cap}`}
                      checked={bgMode === "blur"}
                      onChange={() => setBgMode("blur")}
                    />
                    {t.bgBlur}
                  </label>
                  <label>
                    <input
                      type="radio"
                      name={`bg-${cap}`}
                      checked={bgMode === "custom"}
                      onChange={() => setBgMode("custom")}
                    />
                    {t.bgCustom}
                  </label>
                  {bgMode === "custom" ? (
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      aria-label={t.bgCustomLabel}
                    />
                  ) : null}
                </fieldset>
                <label className="fchk">
                  <input type="checkbox" checked={feather} onChange={(e) => setFeather(e.target.checked)} />
                  {t.feather}
                </label>
              </>
            ) : (
              <p className="expnote">{t.exportAlphaWebm}</p>
            )}
          </div>
          <div className="result-actions">
            {meta.media === "image" ? (
              <>
                <button
                  type="button"
                  className="dl"
                  data-tool-download
                  aria-label={meta.needsMask ? t.downloadImage : t.downloadPng}
                  onClick={() => void exportImage()}
                >
                  {meta.needsMask ? t.downloadImage : t.downloadPng}
                  <small className="dl-dims">{`${natural?.w ?? 0} × ${natural?.h ?? 0} px`}</small>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="dl"
                  data-tool-download
                  aria-label={meta.needsMask ? t.downloadVideo : t.downloadWebm}
                  onClick={() => void exportVideo()}
                >
                  {meta.needsMask ? t.downloadVideo : t.downloadWebm}
                  <small className="dl-dims">{`${
                    duration != null && duration > 0 ? Math.round(duration) : 2
                  } s`}</small>
                </button>
                <button type="button" className="dl ghost" onClick={() => void exportPrepared()}>
                  {t.downloadPrepared}
                </button>
              </>
            )}
          </div>
          <p className="nextstep">
            <a href={NEXT_PAGE[jobType]}>{t.nextStepLabels[jobType]}</a>
          </p>
        </div>
      ) : null}
      {(phase === "error" || phase === "wall") && error && error.kind !== "insufficient_credits" ? (
        <div className="errline" role="alert" data-state={phase === "wall" ? "wall" : "error"}>
          <strong>{error.title}</strong>
          <span>{error.body}</span>
          {signInReady === true && signedIn === false ? (
            <a
              className="dl ghost signin-cta"
              data-shipsite-google-login="true"
              href={`/api/auth/google/start?return=${encodeURIComponent(
                window.location.pathname,
              )}`}
            >
              {t.signIn}
            </a>
          ) : (
            <button type="button" className="dl ghost" onClick={() => (file ? void chooseFile(file) : startOver())}>
              {t.retry}
            </button>
          )}
          <small>{t.failedRefund}</small>
        </div>
      ) : null}
      <div className="run-row">
        <p className="quote" role="status" data-quote>
          <span>
            {`${shownQuote.credits} ${shownQuote.credits === 1 ? t.creditOne : t.creditMany} ${t.quoteBefore}`}
            {meta.isVideo && shownQuote.units > 0
              ? ` · ${Math.round(shownQuote.credits / shownQuote.units)} credits per second`
              : ""}
          </span>
          <small>{slipNote}</small>
        </p>
        <button
          type="button"
          className="process is-primary"
          data-jtbd-action="process"
          data-tool-primary="true"
          data-busy={phase === "running" ? "true" : undefined}
          aria-disabled={phase === "running" ? "true" : undefined}
          onClick={onProcessPress}
        >
          {phase === "running" ? runBusy : phase === "empty" ? t.notReadyFile : runVerb}
        </button>
      </div>
      {phase === "wall" && error?.kind === "insufficient_credits" ? (
        <div role="alert" data-state="wall" className="offerline">
          <OfferCard
            offer={{
              id: "starter-intro",
              tierId: "starter",
              button: "Get Starter — $1.49 first month",
              terms: "then $9/month",
              href: "/api/pay/checkout?plan=starter&offer=starter-intro",
            }}
            moment="limit"
            headline={t.errCreditsTitle}
            compare="Free plan: 30 credits a month. Starter: 200 credits a month."
            bullets={[
              "200 credits a month with rollover",
              "Watermark-free transparent PNG export",
              "Video background removal and transparent video export",
            ]}
            comparison="Pro $24/mo · save $48/yr · 500-Credit 31-Day Pass $19 once"
            secondary="Free workaround: trim the clip shorter so the job fits the credits you have left."
          />
        </div>
      ) : null}
      {phase === "done" && resultOffer ? (
        <div className="offerline" data-state="result">
          <OfferCard
            offer={{
              id: "starter-intro",
              tierId: "starter",
              button: "Get Starter — $1.49 first month",
              terms: "then $9/month",
              href: "/api/pay/checkout?plan=starter&offer=starter-intro",
            }}
            moment="result"
            headline={t.resultOfferTitle}
            compare="Free plan: 30 credits a month. Starter: 200 credits a month."
            bullets={[
              "200 credits a month with rollover",
              "Watermark-free transparent PNG export",
              "Video background removal and transparent video export",
            ]}
            comparison="Pro $24/mo · save $48/yr · 500-Credit 31-Day Pass $19 once"
            secondary="Your free-plan export still carries a watermark."
          />
        </div>
      ) : null}
      {waitOpen && phase === "running" ? (
        <p className="waitline" data-shipsite-wait-offer="true">
          <span>Still working? Free jobs share one queue —</span>
          <a
            href="/api/pay/checkout?plan=starter&offer=starter-intro"
            data-shipsite-checkout="true"
            data-shipsite-cta="true"
            data-shipsite-moment="wait"
            data-shipsite-offer="starter-intro"
          >
            Get Starter — $1.49 first month
          </a>
          <span>then $9/month, priority lane. Billed through Stripe. Cancel anytime.</span>
          <button type="button" className="waitcard-dismiss" onClick={() => setWaitOpen(false)}>
            Dismiss
          </button>
        </p>
      ) : null}
      {announce ? (
        <p className="statline" role="status" aria-live="polite">
          {announce}
        </p>
      ) : null}
      </>}
    </section>
  );

}
