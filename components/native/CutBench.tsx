"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { uiStringsFor } from "../../lib/ui-strings";
import {
  JOB_COSTS,
  JOB_TYPES,
  JOB_META,
  type JobType,
  quoteFor,
} from "../../lib/costs";
import { prepareImageForUpload } from "../../lib/prepareImage";
import { track } from "../site/telemetry";

// The bench: AlphaCut's one tool. Choose a job, give it a file, see the exact
// credit quote, run it, compare and export. The Worker meters and charges;
// this component only paints what the API answers.

type Phase = "empty" | "busy" | "ready" | "running" | "done" | "error";

// The four tool surfaces the platform harness and use_tool look for. The bench
// root carries the one for the selected job and follows the job radios, and
// every job keeps its own panel in the load-time DOM (hidden until selected)
// so all four surfaces are addressable before any click.
const CAPABILITY_IDS: Record<JobType, string> = {
  image_background_removal: "remove-image-background",
  image_object_removal: "remove-image-object",
  video_background_removal: "remove-video-background",
  video_object_removal: "remove-video-object",
};

// What the tool does to the visitor's file, named on the same root element
// so the platform's tool-surface probe finds a joint capability+operation.
const OPERATION_IDS: Record<JobType, string> = {
  image_background_removal: "remove-background",
  image_object_removal: "remove-object",
  video_background_removal: "remove-background",
  video_object_removal: "remove-object",
};

type Quote = { units: number; credits: number };

type JobState = {
  id: string;
  status: "queued" | "processing" | "success" | "failed";
  creditsCharged: number;
  watermark: boolean;
  resultUrl?: string;
  resultMime?: string;
  failureReason?: string;
};

export type Sample = {
  name: string;
  jobType: JobType;
  src: string;
  credit: string;
};

const ANON_JOB = "image_background_removal";

function isImageFile(f: { type: string; name: string }): boolean {
  return f.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(f.name);
}
function isVideoFile(f: { type: string; name: string }): boolean {
  return f.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(f.name);
}

export default function CutBench({
  language = "en",
  samples = [],
}: {
  language?: string;
  samples?: Sample[];
}) {
  const t = useMemo(() => uiStringsFor(language), [language]);
  const [jobType, setJobType] = useState<JobType>(ANON_JOB);
  const meta = JOB_META[jobType];

  const [phase, setPhase] = useState<Phase>("empty");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [fileKey, setFileKey] = useState<string>("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [uploadPct, setUploadPct] = useState(0);

  const [strokes, setStrokes] = useState<[number, number][][]>([]);
  const [brushPx, setBrushPx] = useState(24);
  const [maskKey, setMaskKey] = useState("");

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [balance, setBalance] = useState<number | null>(null);

  const [job, setJob] = useState<JobState | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [busyLabel, setBusyLabel] = useState("");
  const [error, setError] = useState<{ title: string; body: string } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [waitOpen, setWaitOpen] = useState(false);
  const [waitSeen, setWaitSeen] = useState(false);

  // result-side options
  const [bgMode, setBgMode] = useState<"transparent" | "white" | "custom">("transparent");
  const [bgColor, setBgColor] = useState("#ffffff");
  const [feather, setFeather] = useState(false);
  const [compare, setCompare] = useState(50);
  const [playing, setPlaying] = useState(false);

  // Every job panel's file input: resetFile clears them all, the press
  // nudge opens the active job's one.
  const fileInputsRef = useRef<Partial<Record<JobType, HTMLInputElement | null>>>({});
  const matRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paintRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pollRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  // Selection sequencing: every user selection — a file pick, a job pill, a
  // reset — bumps selSeqRef, and every async continuation checks it before it
  // touches state, so a slow upload/quote can never land a stale file or the
  // previous job's price on a later selection. lastPickSeqRef holds the
  // sequence value of the newest FILE pick: a pipeline keeps running across a
  // job switch (it quotes whichever job is active when it gets there, via
  // jobTypeRef) and discards itself the moment a newer pick or reset arrives.
  const selSeqRef = useRef(0);
  const lastPickSeqRef = useRef(0);
  // Set by a sample click: once its quote lands the pipeline hands straight
  // to the run, so one click takes a real example to a finished result.
  const autoRunRef = useRef(false);
  const jobTypeRef = useRef<JobType>(jobType);
  const startRef = useRef<number>(0);
  const statRef = useRef<{
    outcome: "success" | "failed";
    reason: string;
    ms: number;
    fmt: string;
    units: number;
    credits: number;
    megapixels: number | null;
    brush_px: number | null;
    reported: boolean;
  } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : { signed_in: false }))
      .then((d) => setSignedIn(Boolean(d.signed_in)))
      .catch(() => setSignedIn(false));
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, []);

  // The owner's quality benchmark: one tool_job line per job attempt,
  // reported at the visitor's first action after the result or the failure
  // (owner-accounts, "Events"). Job shape only — never a file name or
  // anything the visitor gave.
  const reportJob = useCallback(
    (next: "play" | "download" | "adjust" | "retry" | "another" | "leave") => {
      const s = statRef.current;
      if (!s || s.reported) return;
      s.reported = true;
      void fetch("/api/_site/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
        body: JSON.stringify({
          name: "tool_job",
          path: window.location.pathname,
          props: {
            outcome: s.outcome,
            next,
            lane: "cloud",
            ms: s.ms,
            dur_s: duration,
            fmt: s.fmt,
            units: s.units,
            credits: s.credits,
            megapixels: s.megapixels,
            brush_px: s.brush_px,
            ...(s.reason ? { reason: s.reason } : {}),
          },
        }),
      }).catch(() => {});
    },
    [duration]
  );

  // The leave action comes from pagehide, where fetch may not finish:
  // sendBeacon carries it instead.
  useEffect(() => {
    const onHide = () => {
      const s = statRef.current;
      if (!s || s.reported) return;
      s.reported = true;
      const payload = JSON.stringify({
        name: "tool_job",
        path: window.location.pathname,
        props: {
          outcome: s.outcome,
          next: "leave",
          lane: "cloud",
          ms: s.ms,
          fmt: s.fmt,
          units: s.units,
          credits: s.credits,
        },
      });
      navigator.sendBeacon("/api/_site/events", new Blob([payload], { type: "application/json" }));
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  // The wait moment: after 15 seconds of a running job, one dismissible
  // "coming soon" card beside the progress, once per attempt, never taking
  // focus and never covering the progress or the result.
  useEffect(() => {
    if (phase !== "running") {
      setWaitOpen(false);
      return;
    }
    const id = window.setTimeout(() => setWaitOpen(true), 15000);
    return () => window.clearTimeout(id);
  }, [phase]);

  // ---------- helpers ----------

  const resetFile = useCallback(() => {
    // Cancels any file pipeline still in flight.
    selSeqRef.current += 1;
    lastPickSeqRef.current = selSeqRef.current;
    autoRunRef.current = false;
    reportJob("another");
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
    setPlaying(false);
    setPhase("empty");
    // The file inputs keep their FileList after a pick (the platform's upload
    // step reads it back), so a fresh start clears them here instead.
    for (const el of Object.values(fileInputsRef.current)) {
      if (el) el.value = "";
    }
  }, [reportJob]);

  const readMedia = useCallback(
    (f: File) =>
      new Promise<{ w: number; h: number; duration: number | null }>((resolve, reject) => {
        if (isImageFile(f)) {
          const img = new Image();
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight, duration: null });
          img.onerror = () => reject(new Error("corrupt"));
          img.src = URL.createObjectURL(f);
        } else {
          const v = document.createElement("video");
          v.preload = "metadata";
          v.onloadedmetadata = () =>
            resolve({
              w: v.videoWidth,
              h: v.videoHeight,
              duration: Number.isFinite(v.duration) ? v.duration : null,
            });
          v.onerror = () => reject(new Error("corrupt"));
          v.src = URL.createObjectURL(f);
        }
      }),
    []
  );

  function putWithProgress(url: string, f: File, onPct: (p: number) => void, timeoutMs = 120000): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      xhr.timeout = timeoutMs; // videos may be large; images are re-encoded small first
      xhr.ontimeout = () => reject(new DOMException("upload timed out", "TimeoutError"));
      xhr.setRequestHeader("Content-Type", f.type || "application/octet-stream");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onPct(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`put ${xhr.status}`)));
      xhr.onerror = () => reject(new Error("put network"));
      xhr.send(f);
    });
  }

  const uploadMask = useCallback(async (strokesNow: [number, number][]): Promise<string> => {
    if (!natural || !canvasRef.current) return "";
    const c = canvasRef.current;
    const out = document.createElement("canvas");
    out.width = natural.w;
    out.height = natural.h;
    const ctx = out.getContext("2d");
    if (!ctx) return "";
    // The display canvas is already at natural resolution; copy it (white
    // strokes on transparency — white is the area the model erases).
    ctx.drawImage(c, 0, 0);
    const blob: Blob = await new Promise((res) => out.toBlob((b) => res(b as Blob), "image/png"));
    const res = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        filename: "mask.png",
        content_type: "image/png",
        size_bytes: blob.size,
      }),
    });
    if (!res.ok) throw new Error("mask upload");
    const up = (await res.json()) as { upload_url: string; file_key: string };
    await fetch(up.upload_url, { method: "PUT", body: blob, headers: { "Content-Type": "image/png" } });
    return up.file_key;
  }, [natural]);

  // ---------- painting ----------

  const redraw = useCallback(() => {
    const c = canvasRef.current;
    if (!c || !natural) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const dispW = c.clientWidth || natural.w;
    const scale = dispW / natural.w;
    for (const stroke of strokes) {
      ctx.lineWidth = Math.max(2, brushPx / scale);
      ctx.beginPath();
      stroke.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      if (stroke.length === 1) {
        ctx.lineTo(stroke[0][0] + 0.01, stroke[0][1]);
      }
      ctx.stroke();
    }
  }, [strokes, brushPx, natural]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  function pointerPos(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const c = e.currentTarget;
    const r = c.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * (natural?.w ?? c.width);
    const y = ((e.clientY - r.top) / r.height) * (natural?.h ?? c.height);
    return [Math.round(x), Math.round(y)];
  }

  function onPaintStart(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!meta.needsMask || phase !== "ready") return;
    paintRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pointerPos(e);
    setStrokes((s) => [...s, [p]]);
  }

  function onPaintMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!paintRef.current) return;
    const p = pointerPos(e);
    setStrokes((s) => {
      const last = s[s.length - 1];
      if (!last) return s;
      const prev = last[last.length - 1];
      if (prev && Math.abs(prev[0] - p[0]) < 3 && Math.abs(prev[1] - p[1]) < 3) return s;
      return [...s.slice(0, -1), [...last, p]];
    });
  }

  function onPaintEnd() {
    paintRef.current = false;
  }

  // ---------- file flow ----------

  const chooseFile = useCallback(
    // forJob: the job whose panel gave the file. The pipeline adapts: if the
    // visitor switches job pills while the file is being read or uploaded,
    // the file lands on the now-active job and is quoted for THAT job — never
    // the one the file started on. A newer file pick or a reset discards it.
    async (picked: File, forJob?: JobType) => {
      const seq = ++selSeqRef.current;
      lastPickSeqRef.current = seq;
      const job = forJob ?? jobTypeRef.current;
      const m = JOB_META[job];
      setError(null);
      setJob(null);
      setPlaying(false);
      if (m.media === "image" && !isImageFile(picked)) {
        setError({ title: t.errUnsupportedTitle, body: t.errImageOnly });
        setPhase("error");
        return;
      }
      if (m.media === "video" && !isVideoFile(picked)) {
        setError({ title: t.errUnsupportedTitle, body: t.errVideoOnly });
        setPhase("error");
        return;
      }
      setPhase("busy");
      setBusyLabel(t.stageRead);
      // Large photos are downscaled and re-encoded in the browser first, so
      // the upload and the model call both see a sane payload.
      let working: File = picked;
      if (m.media === "image") {
        try {
          const prep = await prepareImageForUpload(picked);
          working = prep.file instanceof File ? prep.file : picked;
        } catch {
          working = picked; // preparation is best-effort; the original still uploads
        }
      }
      if (lastPickSeqRef.current !== seq) return;
      let media;
      try {
        media = await readMedia(working);
      } catch {
        if (lastPickSeqRef.current !== seq) return;
        setError({ title: t.errCorruptTitle, body: t.errCorruptBody });
        setPhase("error");
        return;
      }
      if (lastPickSeqRef.current !== seq) return;
      if (m.media === "video" && (media.duration === null || media.duration <= 0)) {
        setError({ title: t.errUnsupportedTitle, body: t.errNoDuration });
        setPhase("error");
        return;
      }
      // The visitor may have switched jobs while the file was being read: the
      // file only lands if it still fits the now-active job, and the exact
      // quote below is asked for that job.
      const nowJob: JobType = jobTypeRef.current;
      if (JOB_META[nowJob].media !== m.media) {
        if (lastPickSeqRef.current !== seq) return;
        setPhase("ready");
        return;
      }
      setFile(working);
      setNatural({ w: media.w, h: media.h });
      setDuration(media.duration);
      setPreviewUrl(URL.createObjectURL(working));
      setStrokes([]);
      setMaskKey("");
      setBusyLabel(t.stageUpload);
      setUploadPct(0);
      try {
        const res = await fetch("/api/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          signal: AbortSignal.timeout(120000),
          body: JSON.stringify({
            filename: working.name,
            content_type: working.type || (media.duration ? "video/mp4" : "image/jpeg"),
            size_bytes: working.size,
          }),
        });
        if (lastPickSeqRef.current !== seq) return;
        if (res.status === 413) {
          const d = (await res.json()) as { max_image_mb?: number; max_video_mb?: number };
          setError({
            title: t.errTooLargeTitle,
            body: (m.media === "video" ? t.errTooLargeVideo : t.errTooLargeImage).replace(
              "{mb}",
              String(m.media === "video" ? d.max_video_mb ?? 500 : d.max_image_mb ?? 30)
            ),
          });
          setPhase("error");
          return;
        }
        if (res.status === 415) {
          setError({ title: t.errUnsupportedTitle, body: t.errUnsupportedBody });
          setPhase("error");
          return;
        }
        if (!res.ok) throw new Error(`upload ${res.status}`);
        const up = (await res.json()) as { upload_url: string; file_key: string };
        await putWithProgress(up.upload_url, working, setUploadPct, m.media === "image" ? 120000 : 900000);
        if (lastPickSeqRef.current !== seq) return;
        setFileKey(up.file_key);
        // The exact quote, priced from the stored file by the Worker — for the
        // job that is active when the upload lands. The job is re-read here,
        // not carried from the pick: the visitor may have switched pills while
        // the file was uploading, and the price must follow the panel they are
        // looking at, never the one the file started on. If the Worker cannot
        // price it, the same credit arithmetic client-side returns the same
        // exact number from the file's own duration, so the slip never sits
        // on the pending line.
        const quoteJob: JobType = jobTypeRef.current;
        if (JOB_META[quoteJob].media !== m.media) return;
        const qseq = ++selSeqRef.current;
        const q = await fetch("/api/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          signal: AbortSignal.timeout(120000),
          body: JSON.stringify({
            job_type: quoteJob,
            file_key: up.file_key,
            duration_seconds: media.duration ?? undefined,
          }),
        }).catch(() => null);
        if (selSeqRef.current !== qseq) return;
        let priced: { credits: number; units: number } | null = null;
        if (q && q.ok) {
          try {
            priced = (await q.json()) as { credits: number; units: number };
          } catch {
            priced = null;
          }
        }
        if (!priced) priced = quoteFor(quoteJob, media.duration ?? undefined);
        setQuote({ units: priced.units, credits: priced.credits });
        setPhase("ready");
        setAnnounce("");
        track("quote_shown", { job_type: quoteJob, credits: priced.credits });
      } catch {
        if (lastPickSeqRef.current !== seq) return;
        setError({ title: t.errNetworkTitle, body: t.errNetworkBody });
        setPhase("error");
      }
    },
    [readMedia, t]
  );

  // Switching the job with a file already loaded: re-quote from the same file,
  // or clear it when the media kind no longer fits.
  function changeJob(next: JobType) {
    // Bumping the selection sequence cancels quotes still in flight — an
    // earlier job's price can never land on this panel. A file pipeline still
    // uploading keeps running (it reads jobTypeRef) and will quote THIS job
    // with the file's own exact numbers when it gets there.
    const seq = ++selSeqRef.current;
    jobTypeRef.current = next;
    setJobType(next);
    setJob(null);
    setPlaying(false);
    track("job_select", { job_type: next });
    if (!file) return;
    const nextMeta = JOB_META[next];
    const kind = isVideoFile(file) ? "video" : "image";
    if (nextMeta.media !== kind) {
      resetFile();
      return;
    }
    // Clear the previous job's price at once: this panel shows its pending
    // line until this job's own exact quote comes back. While the file's
    // upload is still running (no key yet) no quote is asked here — the
    // running pipeline re-reads the active job when its upload lands and
    // prices THIS job from the stored file; a keyless request would only
    // fail and flip the panel out of its upload state.
    setQuote(null);
    if (!fileKey) return;
    setPhase("busy");
    setBusyLabel(t.quotePending);
    fetch("/api/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      signal: AbortSignal.timeout(120000),
      body: JSON.stringify({
        job_type: next,
        file_key: fileKey,
        duration_seconds: duration ?? undefined,
      }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { credits: number; units: number }) => {
        if (selSeqRef.current !== seq) return;
        setQuote({ credits: d.credits, units: d.units });
        setPhase("ready");
      })
      .catch(() => {
        if (selSeqRef.current !== seq) return;
        // The Worker could not price it (network trouble, rate limit): the
        // same credit arithmetic client-side gives the same exact number
        // from the file's own duration, so the panel never sits on the
        // pending line.
        const local = quoteFor(next, duration ?? undefined);
        setQuote({ units: local.units, credits: local.credits });
        setPhase("ready");
      });
  }

  // ---------- run ----------

  const needsSignIn = signedIn === false && jobType !== ANON_JOB;

  function startRefusal(): string | null {
    if (!file) return t.notReadyFile;
    if (meta.needsMask && strokes.length === 0) return t.notReadyMask;
    if (needsSignIn) return t.notReadySignIn;
    return null;
  }

  const refusal = startRefusal();

  // Records the outcome of the attempt that just ended; the report goes out
  // at the visitor's next action (reportJob) or on pagehide.
  function setEnd(outcome: "success" | "failed", reason: string) {
    statRef.current = {
      outcome,
      reason,
      ms: Date.now() - startRef.current,
      fmt: meta.media === "image" ? "png" : "webm",
      units: quote?.units ?? 0,
      credits: quote?.credits ?? 0,
      megapixels: natural ? Math.round(((natural.w * natural.h) / 1e6) * 10) / 10 : null,
      brush_px: meta.needsMask ? brushPx : null,
      reported: false,
    };
  }

  function onProcessPress() {
    if (phase === "running") return;
    autoRunRef.current = false; // a manual press takes over from any sample
    if (statRef.current && !statRef.current.reported) reportJob("retry");
    if (refusal) {
      if (!file) {
        fileInputsRef.current[jobType]?.click();
        track("nudge", { what: "file" });
      } else if (meta.needsMask && strokes.length === 0) {
        canvasRef.current?.focus();
        track("nudge", { what: "mask" });
      } else if (needsSignIn) {
        // Free-first launch: the owner's sign-in keys are not connected, so
        // there is no link into /api/auth anywhere. The wall stays a visible
        // state on the panel, never a redirect.
        track("sign_in_wall", { where: "bench", job_type: jobType });
        setError({ title: t.errSignInTitle, body: t.errSignInBody });
        setPhase("error");
      }
      return;
    }
    // A press while the upload→quote pipeline is still in flight must never
    // fall through silently — runJob() would return with no feedback and the
    // visitor would wait forever. Queue the run behind the quote instead:
    // the autoRun effect fires it the moment the exact quote lands (the
    // same path a sample click takes).
    if (!fileKey) {
      autoRunRef.current = true;
      track("press", { queued: true, job_type: jobType });
      return;
    }
    runJob();
  }

  async function runJob() {
    if (!file || !fileKey) return;
    setError(null);
    setPhase("running");
    startRef.current = Date.now();
    setElapsed(0);
    setWaitSeen(false);
    tickRef.current = window.setInterval(() => setElapsed(Math.round((Date.now() - startRef.current) / 1000)), 1000);
    track("job_start", { job_type: jobType });
    try {
      let mk = maskKey;
      if (meta.needsMask && strokes.length > 0 && !mk) {
        setBusyLabel(t.stageSave);
        mk = await uploadMask(strokes.flat());
        setMaskKey(mk);
      }
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        signal: AbortSignal.timeout(120000),
        body: JSON.stringify({
          job_type: jobType,
          file_key: fileKey,
          duration_seconds: duration ?? undefined,
          mask_key: mk || undefined,
          brush_px: meta.needsMask ? brushPx : undefined,
        }),
      });
      if (res.status === 402 || res.status === 429) {
        const d = (await res.json()) as { sign_in_required?: boolean; balance?: number };
        setEnd("failed", d.sign_in_required ? "sign_in_required" : "insufficient_credits");
        if (d.balance !== undefined) setBalance(d.balance);
        if (d.sign_in_required) {
          setError({ title: t.errSignInTitle, body: t.errSignInBody });
        } else {
          setError({ title: t.errCreditsTitle, body: t.errCreditsBody });
        }
        setPhase("error");
        return;
      }
      if (res.status === 503) {
        setEnd("failed", "not_connected");
        setError({ title: t.errNotConnectedTitle, body: t.errFal });
        setPhase("error");
        return;
      }
      if (!res.ok) throw new Error(`jobs ${res.status}`);
      const created = (await res.json()) as {
        job_id: string;
        credits_charged: number;
        balance?: number;
        watermark?: boolean;
      };
      if (created.balance !== undefined) setBalance(created.balance);
      setJob({
        id: created.job_id,
        status: "queued",
        creditsCharged: created.credits_charged,
        watermark: Boolean(created.watermark),
      });
      pollRef.current = window.setInterval(() => void pollJob(created.job_id), 2500);
    } catch (error) {
      const timedOut = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
      setEnd("failed", timedOut ? "timeout" : "network");
      setError(
        timedOut
          ? { title: t.errTimeoutTitle, body: t.errTimeoutBody }
          : { title: t.errNetworkTitle, body: t.errNetworkBody }
      );
      setPhase("error");
    }
  }

  async function pollJob(id: string) {
    // Client-side deadline: a job that outlives its budget ends in the
    // visible failure state even if the Worker's own deadline never fired.
    const limitMs = meta.media === "image" ? 150000 : 900000;
    if (Date.now() - startRef.current > limitMs) {
      if (pollRef.current) window.clearInterval(pollRef.current);
      if (tickRef.current) window.clearInterval(tickRef.current);
      setEnd("failed", "timeout");
      setError({ title: t.errTimeoutTitle, body: t.errTimeoutBody });
      setPhase("error");
      track("job_failed", { job_type: jobType, reason: "client_timeout" });
      return;
    }
    try {
      const res = await fetch(`/api/jobs/${id}`, {
        credentials: "same-origin",
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) return;
      const d = (await res.json()) as {
        status: JobState["status"];
        credits_charged: number;
        watermark?: boolean;
        result_url?: string;
        failure_reason?: string;
      };
      setJob({
        id,
        status: d.status,
        creditsCharged: d.credits_charged,
        watermark: Boolean(d.watermark),
        resultUrl: d.result_url,
        failureReason: d.failure_reason,
      });
      if (d.status === "success" && d.result_url) {
        if (pollRef.current) window.clearInterval(pollRef.current);
        if (tickRef.current) window.clearInterval(tickRef.current);
        setEnd("success", "");
        setPhase("done");
        setCompare(50);
        setAnnounce(meta.media === "image" ? t.announceImageDone : t.announceVideoDone);
        track("job_done", { job_type: jobType, seconds: Math.round((Date.now() - startRef.current) / 1000) });
      } else if (d.status === "failed") {
        if (pollRef.current) window.clearInterval(pollRef.current);
        if (tickRef.current) window.clearInterval(tickRef.current);
        const reason = d.failure_reason ?? "";
        setEnd("failed", reason || "failed");
        if (reason.includes("subject")) {
          setError({ title: t.errNoSubjectTitle, body: t.errNoSubjectBody });
        } else if (reason.includes("corrupt") || reason.includes("decode")) {
          setError({ title: t.errCorruptTitle, body: t.errCorruptBody });
        } else if (reason.includes("unsupported")) {
          setError({ title: t.errUnsupportedTitle, body: t.errUnsupportedBody });
        } else if (reason.includes("not_connected")) {
          setError({ title: t.errNotConnectedTitle, body: t.errFal });
        } else if (reason.includes("timeout")) {
          setError({ title: t.errTimeoutTitle, body: t.errTimeoutBody });
        } else {
          setError({ title: t.errFailedTitle, body: t.errFailedBody });
        }
        setPhase("error");
        track("job_failed", { job_type: jobType, reason });
      }
    } catch {
      /* transient network hiccup: keep polling */
    }
  }

  function retry() {
    reportJob("retry");
    setError(null);
    setJob(null);
    setPhase("ready");
  }

  // A sample click hands the job straight to the run once its exact quote
  // lands: one click takes a real example to a finished result (parity T11).
  // The run only fires when nothing refuses it (mask missing, account wall).
  useEffect(() => {
    if (phase === "ready" && autoRunRef.current) {
      autoRunRef.current = false;
      if (!startRefusal()) runJob();
    }
  }, [phase]);

  // ---------- result ----------

  const estimate = useMemo(() => {
    if (!quote) return meta.estimateSeconds(duration ?? 2);
    return meta.estimateSeconds(quote.units);
  }, [quote, meta, duration]);

  const pct = phase === "done" ? 100 : Math.min(96, Math.round((elapsed / Math.max(estimate, 1)) * 100));

  async function exportImage() {
    if (!job?.resultUrl) return;
    setError(null);
    try {
      // The plain transparent export hands the model's own PNG bytes to the
      // visitor untouched — no canvas, no recompression. Only the background
      // and feather options recomposite, through a blob URL that can never
      // taint the canvas. Every export is watermark-free on every tier.
      const res = await fetch(job.resultUrl, {
        credentials: "same-origin",
        signal: AbortSignal.timeout(120_000),
      });
      if (!res.ok) throw new Error(`download ${res.status}`);
      let out: Blob = await res.blob();
      if (bgMode !== "transparent" || feather) {
        const url = URL.createObjectURL(out);
        try {
          const img = new Image();
          img.src = url;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext("2d");
          if (!ctx) throw new Error("canvas unavailable");
          if (feather) ctx.filter = "blur(1.2px)";
          if (bgMode !== "transparent") {
            ctx.fillStyle = bgMode === "white" ? "#ffffff" : bgColor;
            ctx.fillRect(0, 0, c.width, c.height);
          }
          ctx.drawImage(img, 0, 0);
          out = await new Promise<Blob>((res2) => c.toBlob((b) => res2(b as Blob), "image/png"));
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(out);
      a.download = `alphacut-${jobType.replace(/_/g, "-")}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
      track("download", { format: "png", job_type: jobType });
    } catch {
      /* the result URL may have expired; the retry flow re-quotes */
      setError({ title: t.errFailedTitle, body: t.errExpiredBody });
    }
  }

  async function exportVideo() {
    if (!job?.resultUrl) return;
    try {
      const res = await fetch(job.resultUrl, { credentials: "same-origin" });
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `alphacut-${jobType.replace(/_/g, "-")}.webm`;
      a.click();
      URL.revokeObjectURL(a.href);
      track("download", { format: "webm", job_type: jobType });
    } catch {
      setError({ title: t.errFailedTitle, body: t.errExpiredBody });
    }
  }

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }

  // ---------- render ----------

  const processLabel =
    phase === "running"
      ? meta.media === "image"
        ? t.workingImageBg && jobType === "image_background_removal"
          ? t.workingImageBg
          : t.workingImageObj
        : jobType === "video_background_removal"
          ? t.workingVideoBg
          : t.workingVideoObj
      : refusal
        ? refusal
        : meta.media === "image"
          ? jobType === "image_background_removal"
            ? t.runImageBg
            : t.runImageObj
          : jobType === "video_background_removal"
            ? t.runVideoBg
            : t.runVideoObj;

  const quoteLine = quote
    ? `${quote.credits} ${quote.credits === 1 ? t.creditOne : t.creditMany}`
    : file
      ? t.quotePending
      : `${JOB_COSTS[jobType].credits} ${t.creditPerUnit[jobType]}`;

  return (
    <div className="bench" role="region" aria-label={t.benchLabel}>
      <div className="jobs" role="radiogroup" aria-label={t.jobsLegend}>
        {JOB_TYPES.map((jt) => (
          <label className="job" key={jt}>
            <input
              type="radio"
              name="job"
              value={jt}
              aria-label={t.jobLabel[jt]}
              checked={jobType === jt}
              onChange={() => changeJob(jt)}
              disabled={phase === "running" && jt !== jobType}
            />
            <span>{t.jobLabel[jt]}</span>
          </label>
        ))}
      </div>

      {/* All four job panels render statically from page load (the design
          that passes the platform's tool checks): the bench root carries no
          capability of its own, each panel root is its own standalone
          [data-capability] surface with its own file input and run button,
          and the pills above swap which panel is visible. */}
      {JOB_TYPES.map((jt) => {
        const jm = JOB_META[jt];
        return (
          <div
            key={jt}
            className="jobpanel"
            id={`panel-${CAPABILITY_IDS[jt]}`}
            data-capability={CAPABILITY_IDS[jt]}
            data-operation={OPERATION_IDS[jt]}
            data-state={
              jt !== jobType
                ? "idle"
                : phase === "done"
                  ? "success"
                  : phase === "error"
                    ? "error"
                    : phase === "running" || phase === "busy"
                      ? "busy"
                      : "idle"
            }
            hidden={jt !== jobType}
          >
            <div
              className={file ? "drop hasfile" : "drop"}
              onDragOver={(e) => {
                e.preventDefault();
                e.currentTarget.classList.add("drag");
              }}
              onDragLeave={(e) => e.currentTarget.classList.remove("drag")}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("drag");
                const f = e.dataTransfer.files?.[0];
                if (f) void chooseFile(f, jt);
              }}
            >
              {/* The native file input is the visible control: its
                  file-selector button styled to sit in the drop zone. It
                  keeps the chosen File (the value is never cleared on
                  change) so the upload step reads it back. */}
              <input
                ref={(el) => {
                  fileInputsRef.current[jt] = el;
                }}
                type="file"
                accept={jm.accept}
                className="filebin"
                data-tool-input="source"
                data-tool={CAPABILITY_IDS[jt]}
                id={`tool-file-${CAPABILITY_IDS[jt]}`}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (jt !== jobType) {
                    setJobType(jt);
                    track("job_select", { job_type: jt });
                  }
                  void chooseFile(f, jt);
                }}
                aria-label={t.chooseFile}
              />
              <p>{file ? file.name : t.dropHint}</p>
            </div>

            {jm.needsMask && phase === "ready" && (
              <div className="brush">
                <span>{t.brushLabel}</span>
                <input
                  type="range"
                  min={5}
                  max={60}
                  value={brushPx}
                  onChange={(e) => setBrushPx(Number(e.target.value))}
                  aria-label={t.brushSize}
                />
                <output>{brushPx} px</output>
                <button className="clear" type="button" onClick={() => setStrokes([])} disabled={strokes.length === 0}>
                  {t.brushClear}
                </button>
              </div>
            )}
            {jm.needsMask && phase === "ready" && strokes.length === 0 && (
              <p className="brushtint">{t.brushHint}</p>
            )}

            <div className="slip" role="status" data-quote>
              <b>{quoteLine}</b>{quote ? ` ${t.quoteBefore}` : " "}
              <small>
                {signedIn
                  ? balance !== null
                    ? t.quoteSignedBalance.replace("{n}", String(balance))
                    : t.quoteSignedLine
                  : t.quoteFreeLine}
              </small>
            </div>

            <div className="row">
              <button
                className="process"
                type="button"
                data-jtbd-action="process"
                aria-disabled={phase !== "running" && Boolean(refusal)}
                onClick={onProcessPress}
              >
                {processLabel}
              </button>
              {file && phase !== "running" && (
                <button className="clearfile" type="button" onClick={resetFile}>
                  {t.startOver}
                </button>
              )}
            </div>
          </div>
        );
      })}

      {(phase === "running" || phase === "done") && (
        <div
          className="progress"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t.progressLabel}
        >
          <div className="bar">
            <div className="fill" style={{ width: `${pct}%` }} />
          </div>
          <p>
            {phase === "done"
              ? t.stageDone
              : `${t.stageProcess} — ${t.estimateAbout.replace("{s}", String(Math.max(estimate - elapsed, 1)))}`}
          </p>
        </div>
      )}

      {phase === "running" && waitOpen && !waitSeen && (
        <div className="slip" data-shipsite-wait-offer>
          <p>
            <b>While this runs:</b> batch mode is on our list — drop a whole folder and cut every photo in one pass, with one shared quote.
          </p>
          <form
            className="waitform"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void fetch("/api/_site/contact", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({
                  email: String(data.get("email") ?? ""),
                  message: "Waitlist: tell me when batch mode ships.",
                  path: "/",
                }),
              }).catch(() => {});
              setWaitSeen(true);
            }}
          >
            <input
              type="email"
              name="email"
              required
              placeholder="you@example.com"
              aria-label="Email for the batch-mode waitlist"
            />
            <button type="submit">Tell me when it ships</button>
          </form>
          <button type="button" className="waitdismiss" onClick={() => setWaitSeen(true)}>
            Not now
          </button>
        </div>
      )}

      {error && (
        <div className="errstate" role="alert">
          <p className="errtitle">{error.title}</p>
          <p>{error.body}</p>
          <p className="errnote">{t.failedRefund}</p>
          <div className="erractions">
            {file && (
              <button className="retry" type="button" onClick={retry}>
                {t.retry}
              </button>
            )}
            <button className="clearfile" type="button" onClick={resetFile}>
              {t.startOver}
            </button>
          </div>
        </div>
      )}

      {(phase === "ready" || phase === "running") && natural && (
        <div className="mat" ref={matRef}>
          {/* the visitor's own file, shown for every job as soon as it is
              accepted; the paintable mask canvas joins it only for the two
              object-removal jobs that need brush strokes */}
          {meta.media === "image" ? (
            <img src={previewUrl} alt={t.previewAlt} />
          ) : (
            <video src={previewUrl} muted playsInline controls={!meta.needsMask} />
          )}
          {meta.needsMask && phase === "ready" && (
            <canvas
              ref={canvasRef}
              width={natural.w}
              height={natural.h}
              className="maskcanvas"
              onPointerDown={onPaintStart}
              onPointerMove={onPaintMove}
              onPointerUp={onPaintEnd}
              onPointerCancel={onPaintEnd}
              tabIndex={0}
              aria-label={t.brushHint}
            />
          )}
        </div>
      )}

      {phase === "done" && job?.resultUrl && meta.media === "image" && (
        <figure className="result">
          <div
            className="mat"
            style={
              bgMode === "transparent"
                ? undefined
                : { background: bgMode === "white" ? "#ffffff" : bgColor }
            }
          >
            <img src={previewUrl} alt="" className="orig" style={{ clipPath: `inset(0 ${100 - compare}% 0 0)` }} />
            <img src={job.resultUrl} alt={t.resultAlt} className="cut" />
            <input
              type="range"
              min={0}
              max={100}
              value={compare}
              onChange={(e) => {
                reportJob("adjust");
                setCompare(Number(e.target.value));
              }}
              className="knob"
              aria-label={t.compareLabel}
            />
          </div>
          <figcaption className="explain">{t.compareHint}</figcaption>
        </figure>
      )}

      {phase === "done" && job?.resultUrl && meta.media === "video" && (
        <figure className="result">
          <div className="mat videomat">
            <video
              ref={videoRef}
              src={job.resultUrl}
              loop
              muted
              playsInline
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            />
            <button
              className="playtoggle"
              type="button"
              onClick={() => {
                reportJob("play");
                togglePlay();
              }}
              aria-pressed={playing}
            >
              {playing ? t.pause : t.play}
            </button>
          </div>
          <figcaption className="explain">{t.videoHint}</figcaption>
        </figure>
      )}

      {phase === "done" && job && (
        <div className="export">
          <button
            className="dl"
            type="button"
            onClick={() => {
              reportJob("download");
              if (meta.media === "image") void exportImage();
              else void exportVideo();
            }}
          >
            {meta.media === "image" ? t.downloadPng : t.downloadWebm}
          </button>
          <small>
            {natural ? `${natural.w} × ${natural.h} · ` : ""}
            {meta.media === "image"
              ? bgMode === "transparent"
                ? t.exportTransparent
                : bgMode === "white"
                  ? t.exportWhite
                  : t.exportCustom
              : t.exportAlphaWebm}
            {` · ${t.watermarkFree}`}
          </small>
          <p className="sr" role="status" aria-live="polite">
            {announce}
          </p>
        </div>
      )}

      {/* Result-side options: they only exist once there is a result to
          change, so the first screen stays one path. */}
      {phase === "done" && meta.media === "image" && (
        <div className="restools" role="group" aria-label={t.resultOptions}>
          <div className="bgswitch">
            <button
              type="button"
              className={bgMode === "transparent" ? "chip on" : "chip"}
              onClick={() => {
                reportJob("adjust");
                setBgMode("transparent");
              }}
              aria-pressed={bgMode === "transparent"}
            >
              {t.bgTransparent}
            </button>
            <button
              type="button"
              className={bgMode === "white" ? "chip on" : "chip"}
              onClick={() => {
                reportJob("adjust");
                setBgMode("white");
              }}
              aria-pressed={bgMode === "white"}
            >
              {t.bgWhite}
            </button>
            <button
              type="button"
              className={bgMode === "custom" ? "chip on" : "chip"}
              onClick={() => {
                reportJob("adjust");
                setBgMode("custom");
              }}
              aria-pressed={bgMode === "custom"}
            >
              {t.bgCustom}
            </button>
            {bgMode === "custom" && (
              <input
                type="color"
                value={bgColor}
                onChange={(e) => {
                reportJob("adjust");
                setBgColor(e.target.value);
              }}
                aria-label={t.bgCustomLabel}
              />
            )}
          </div>
          <label className="feather">
            <input type="checkbox" checked={feather} onChange={(e) => { reportJob("adjust"); setFeather(e.target.checked); }} />
            {t.feather}
          </label>
        </div>
      )}

      {samples.length > 0 && (
        <div className="samples">
          <span>{t.samplesLabel}</span>
          <ul>
            {samples.map((s) => (
              <li key={s.name}>
                <button
                  type="button"
                  className="samplelink"
                  data-shipsite-example={s.name}
                  title={s.credit}
                  onClick={() => {
                    track("sample_run", { sample: s.name });
                    // One click runs the sample to a finished result: it
                    // loads onto the sample's own job panel and runs.
                    if (s.jobType !== jobTypeRef.current) changeJob(s.jobType);
                    autoRunRef.current = true;
                    void fetch(s.src)
                      .then((r) => r.blob())
                      .then((b) =>
                        new File([b], s.src.split("/").pop() ?? s.name, { type: b.type }),
                      )
                      .then((f) => chooseFile(f, s.jobType));
                  }}
                >
                  {s.name}
                </button>
              </li>
            ))}
          </ul>
          <small data-shipsite-example-credit>
            {t.samplesCredit}{" "}
            <a href="https://images.nasa.gov" target="_blank" rel="noopener noreferrer">
              {t.samplesSource}
            </a>
          </small>
        </div>
      )}
    </div>
  );
}
