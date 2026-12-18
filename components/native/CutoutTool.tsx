"use client";

import { recordEvent } from "@/lib/site-events";

// The photo cutout tool: pick a photo, press once, the subject arrives on a
// checkerboard with a real alpha channel — all on this device. The model and
// the runtime are downloaded after the photo is picked (scripts/fetch-models.mjs
// puts them under dist/), and the PNG is written by canvas.toBlob at the
// photo's own pixel size.
//
// DOM hooks the build check and QA drive: the file input, the one primary
// button, [data-tool-result] with data-state ("working" | "ready" | "error"),
// [data-tool-output] inside it, [data-quote] before the run, and a download.

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  cutoutPhoto,
  decodeFile,
  fetchModel,
  warmUp,
  formatBytes,
  toPng,
  type Cutout,
  type CutProgress,
} from "@/lib/cutout/engine";
import type { UiStrings } from "@/lib/ui-strings";
import { formatMessage } from "@/lib/ui-strings";

export type SamplePhoto = { src: string; label: string; credit: string };

type Props = {
  t: UiStrings;
  /** What this page's cloud job deducts, quoted before the run. */
  quote: string;
  /** The quote shown when the visitor drops a video instead of a photo. */
  quoteVideo?: string;
  samples?: SamplePhoto[];
  /** The card (or line) a page places under the finished result. */
  resultOffer?: ReactNode;
  /** An id for the tool section so the page can link back to it. */
  id?: string;
  /** A combined arrival hint in place of the formats, quote and privacy notes. */
  emptyHint?: string;
  /** "video" scopes the tool to clips: video picker and copy, no photo samples or disabled photo action. */
  mode?: "photo" | "video";
};

type Phase = "idle" | "ready" | "working" | "result" | "error";

type Stroke = { mode: "erase" | "restore"; size: number; points: { x: number; y: number }[] };

type Loaded = { file: File; name: string; url: string; width: number; height: number };

const MAX_PIXELS = 40_000_000;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const SIZE_LIMIT_LABEL = "50 MB";
const PREVIEW_MAX = 1280;

/**
 * One still frame from a dropped clip. The single upload box on the home page
 * takes a photo or a clip; a clip's own frame is what the free, on-device cut
 * can read, so the file type decides the path instead of a task question.
 */
function frameFromVideo(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
    };
    const giveUp = (code: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(code));
    };
    const grab = () => {
      if (settled) return;
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!width || !height) {
        giveUp("format");
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        giveUp("out_of_memory");
        return;
      }
      try {
        ctx.drawImage(video, 0, 0, width, height);
      } catch {
        giveUp("format");
        return;
      }
      const base = file.name.replace(/\.[^.]+$/, "") || "clip";
      canvas.toBlob((blob) => {
        if (!blob) {
          giveUp("format");
          return;
        }
        settled = true;
        cleanup();
        resolve(new File([blob], `${base}-frame.png`, { type: "image/png" }));
      }, "image/png");
    };
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const target = duration > 2 ? Math.min(1, duration / 2) : 0;
      if (target > 0) {
        try {
          video.currentTime = target;
        } catch {
          grab();
          return;
        }
        window.setTimeout(grab, 4000);
      } else {
        grab();
      }
    };
    video.onseeked = () => grab();
    video.onerror = () => giveUp("format");
    video.src = url;
  });
}

export default function CutoutTool({ t, quote, quoteVideo, samples, resultOffer, emptyHint, mode = "photo", id = "tool" }: Props) {
  const ids = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLCanvasElement | null>(null);
  const cancelRef = useRef(false);
  const objectUrls = useRef<string[]>([]);

  const [phase, setPhase] = useState<Phase>("idle");
  const [photo, setPhoto] = useState<Loaded | null>(null);
  const [clip, setClip] = useState<{ name: string } | null>(null);
  const [progress, setProgress] = useState<{ stage: string; value: number; note?: string }>({ stage: "decode", value: 0 });
  const [cut, setCut] = useState<Cutout | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [backdrop, setBackdrop] = useState<string>("transparent");
  const [customColour, setCustomColour] = useState("#d92c1f");
  const [png, setPng] = useState<{ blob: Blob; url: string } | null>(null);
  const [compare, setCompare] = useState(0);
  const [brush, setBrush] = useState<"off" | "erase" | "restore">("off");
  const [brushSize, setBrushSize] = useState(48);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [isOver, setIsOver] = useState(false);
  const [error, setError] = useState<{ title: string; body: string; next: string; credits: string; reason: string } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [pendingStart, setPendingStart] = useState(false);
  const videoMode = mode === "video";

  const baseMask = useRef<HTMLCanvasElement | null>(null);
  const mask = useRef<HTMLCanvasElement | null>(null);

  const remember = useCallback((url: string) => {
    objectUrls.current.push(url);
    return url;
  }, []);

  useEffect(
    () => () => {
      objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrls.current = [];
    },
    [],
  );

  const stageLine = useMemo(() => {
    switch (progress.stage) {
      case "decode":
        return t.toolStageDecode;
      case "model":
        return t.toolStageModel;
      case "infer":
        return t.toolStageInfer;
      case "edges":
        return t.toolStageEdges;
      default:
        return t.toolStageEncode;
    }
  }, [progress.stage, t]);

  const fail = useCallback(
    (code: string, detail?: string) => {
      // `reason` is the code reported with task_error (lib/shipsite-steps.ts): snake_case,
      // so the next report names the cause instead of reading "unknown".
      type Failure = { title: string; body: string; next: string; reason: string };
      const limit = "40 megapixels";
      const busy: Failure = {
        title: t.toolErrorBusyTitle,
        body: t.toolErrorBusyBody,
        next: t.toolErrorBusyNext,
        reason: "service_busy",
      };
      const unreadable: Failure = {
        title: t.toolErrorFormatTitle,
        body: t.toolErrorDecode,
        next: t.toolErrorFormatNext,
        reason: "unsupported_format",
      };
      const map: Record<string, Failure> = {
        notVideo: {
          title: t.toolVideoErrorTitle,
          body: t.toolVideoErrorBody,
          next: t.toolVideoErrorNext,
          reason: "unsupported_format",
        },
        fileSize: {
          title: t.toolErrorSizeTitle,
          body: formatMessage(t.toolErrorFileSize, { size: detail ?? "", limit: SIZE_LIMIT_LABEL }),
          next: formatMessage(t.toolErrorSizeNext, { limit: SIZE_LIMIT_LABEL }),
          reason: "file_too_large",
        },
        format: unreadable,
        decode: unreadable,
        unreadable: unreadable,
        model_download: busy,
        model: busy,
        model_failed: busy,
        service_busy: busy,
        infer: { title: t.toolErrorHeading, body: t.toolErrorInfer, next: t.toolErrorBusyNext, reason: "processing_failed" },
        out_of_memory: { title: t.toolErrorHeading, body: t.toolErrorMemory, next: t.toolErrorMemoryNext, reason: "out_of_memory" },
        encode_failed: { title: t.toolErrorHeading, body: t.toolErrorMemory, next: t.toolErrorMemoryNext, reason: "encode_failed" },
        no_subject: { title: t.toolErrorHeading, body: t.toolErrorNoSubject, next: t.toolErrorNoSubjectNext, reason: "no_subject" },
        tooLarge: {
          title: t.toolErrorSizeTitle,
          body: formatMessage(t.toolErrorTooLarge, { size: detail ?? "", limit }),
          next: formatMessage(t.toolErrorSizeNext, { limit }),
          reason: "image_too_large",
        },
      };
      const failure = map[code] ?? {
        title: t.toolErrorHeading,
        body: t.toolErrorInfer,
        next: t.toolErrorBusyNext,
        reason: "processing_failed",
      };
      setError({ ...failure, credits: t.toolErrorCreditsNone });
      setPhase("error");
      setAnnounce(`${failure.title}. ${failure.body} ${failure.next} ${t.toolErrorCreditsNone}`);
    },
    [t],
  );

  /** Display copy of the current mask: transparent, a colour, or the photo. */
  const paint = useCallback(
    async (nextCut: Cutout, ground: string, maskCanvas: HTMLCanvasElement) => {
      const maxSide = Math.max(nextCut.width, nextCut.height);
      const scale = Math.min(1, PREVIEW_MAX / maxSide);
      const width = Math.max(1, Math.round(nextCut.width * scale));
      const height = Math.max(1, Math.round(nextCut.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      if (ground !== "transparent") {
        ctx.fillStyle = ground;
        ctx.fillRect(0, 0, width, height);
      }
      const layer = document.createElement("canvas");
      layer.width = width;
      layer.height = height;
      const layerCtx = layer.getContext("2d");
      if (!layerCtx) return;
      layerCtx.drawImage(nextCut.source, 0, 0, width, height);
      layerCtx.globalCompositeOperation = "destination-in";
      layerCtx.drawImage(maskCanvas, 0, 0, width, height);
      ctx.drawImage(layer, 0, 0);
      const url = canvas.toDataURL("image/png");
      setPreview(url);
    },
    [],
  );

  const encodePng = useCallback(
    async (nextCut: Cutout, ground: string, maskCanvas: HTMLCanvasElement, cancelled?: () => boolean) => {
      const canvas = document.createElement("canvas");
      canvas.width = nextCut.width;
      canvas.height = nextCut.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("encode");
      if (ground !== "transparent") {
        ctx.fillStyle = ground;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      const layer = document.createElement("canvas");
      layer.width = nextCut.width;
      layer.height = nextCut.height;
      const layerCtx = layer.getContext("2d");
      if (!layerCtx) throw new Error("encode");
      layerCtx.drawImage(nextCut.source, 0, 0);
      layerCtx.globalCompositeOperation = "destination-in";
      layerCtx.drawImage(maskCanvas, 0, 0);
      ctx.drawImage(layer, 0, 0);
      const blob = await toPng(canvas);
      if (cancelled?.()) return;
      setPng((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return { blob, url: URL.createObjectURL(blob) };
      });
    },
    [],
  );

  const rebuild = useCallback(
    async (nextCut: Cutout, ground: string, strokeList: Stroke[]) => {
      const base = baseMask.current;
      const work = mask.current;
      if (!base || !work) return;
      const ctx = work.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, work.width, work.height);
      ctx.drawImage(base, 0, 0);
      for (const stroke of strokeList) {
        ctx.globalCompositeOperation = stroke.mode === "erase" ? "destination-out" : "source-over";
        ctx.strokeStyle = stroke.mode === "erase" ? "rgba(0,0,0,1)" : "rgba(255,255,255,1)";
        ctx.lineWidth = stroke.size;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        stroke.points.forEach((point, index) => {
          if (index === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        });
        if (stroke.points.length === 1) {
          const only = stroke.points[0];
          ctx.lineTo(only.x + 0.01, only.y + 0.01);
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
      await paint(nextCut, ground, work);
    },
    [paint],
  );

  useEffect(() => {
    if (!cut) return;
    if (backdrop === "custom") return;
    void rebuild(cut, backdrop, strokes);
    void encodePng(cut, backdrop, mask.current ?? cut.mask);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backdrop, cut]);

  const start = useCallback(async () => {
    if (!photo) {
      inputRef.current?.focus();
      return;
    }
    cancelRef.current = false;
    setError(null);
    setPng(null);
    setStrokes([]);
    setProgress({ stage: "decode", value: 0.04 });
    setPhase("working");
    recordEvent("task_start", { tool: "cutout_photo" });
    try {
      const image = await decodeFile(photo.file);
      if (image.width * image.height > MAX_PIXELS) {
        fail("tooLarge", `${(image.width * image.height / 1_000_000).toFixed(1)} megapixels`);
        return;
      }
      setProgress({ stage: "model", value: 0.05 });
      warmUp();
      await fetchModel((p: CutProgress) =>
        setProgress({
          stage: "model",
          value: 0.05 + p.progress * 0.35,
          note:
            p.loadedBytes && p.totalBytes
              ? formatMessage(t.toolStageBytes, {
                  loaded: (p.loadedBytes / 1_048_576).toFixed(1),
                  total: (p.totalBytes / 1_048_576).toFixed(1),
                })
              : undefined,
        }),
      );
      if (cancelRef.current) return;
      setProgress({ stage: "infer", value: 0.45 });
      const result = await cutoutPhoto(
        image,
        (p: CutProgress) =>
          setProgress({
            stage: p.stage,
            value: p.stage === "infer" ? 0.45 + p.progress * 0.4 : 0.85 + p.progress * 0.1,
            note: p.stage === "infer" ? t.toolStageModel : undefined,
          }),
        () => cancelRef.current,
      );
      if (cancelRef.current) return;
      setProgress({ stage: "encode", value: 0.95 });
      baseMask.current = result.mask;
      const work = document.createElement("canvas");
      work.width = result.width;
      work.height = result.height;
      work.getContext("2d")?.drawImage(result.mask, 0, 0);
      mask.current = work;
      setCut(result);
      setBackdrop("transparent");
      setCompare(0);
      await paint(result, "transparent", work);
      await encodePng(result, "transparent", work, () => cancelRef.current);
      if (cancelRef.current) return;
      setPhase("result");
      recordEvent("task_complete", { width: result.width, height: result.height });
      setAnnounce(
        formatMessage(t.toolResultAnnounce, { width: result.width, height: result.height }),
      );
    } catch (caught) {
      if (cancelRef.current) {
        setPhase(photo ? "ready" : "idle");
        return;
      }
      const code = caught instanceof Error ? caught.message : "infer";
      recordEvent("task_error", { code });
      fail(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, fail, paint, encodePng, t]);

  const accept = useCallback(
    async (file: File, autoStart: boolean) => {
      const isVideo = file.type.startsWith("video/");
      if (!isVideo && !file.type.startsWith("image/")) {
        fail("format");
        return;
      }
      if (isVideo) {
        // The file type picks the path: a clip is a cloud job, so the box
        // answers with the two video exports instead of a task question.
        setPhoto(null);
        setCut(null);
        setPreview("");
        setPng(null);
        setError(null);
        setStrokes([]);
        setClip({ name: file.name || "clip" });
        setPhase("idle");
        setAnnounce(formatMessage(t.toolClipChosen, { name: file.name || "clip" }));
        return;
      }
      if (videoMode) {
        fail("notVideo");
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        fail("fileSize", formatBytes(file.size));
        return;
      }
      setClip(null);
      const url = remember(URL.createObjectURL(file));
      const image = await decodeFile(file).catch(() => null);
      if (!image) {
        fail("decode");
        return;
      }
      warmUp();
      setPhoto({ file, name: file.name || "photo", url, width: image.width, height: image.height });
      setCut(null);
      setPreview("");
      setPng(null);
      setError(null);
      setStrokes([]);
      setPhase("ready");
      setAnnounce(t.toolChosen);
      if (autoStart) {
        setPendingStart(true);
      }
    },
    [fail, remember, t, videoMode],
  );

  // A sample photo starts the job in one press: it is chosen, then run.
  useEffect(() => {
    if (!pendingStart) return;
    setPendingStart(false);
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingStart, photo]);

  const onPick = useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (file) void accept(file, false);
    },
    [accept],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (videoMode) return;
      const item = Array.from(event.clipboardData?.items ?? []).find((entry) => entry.type.startsWith("image/"));
      const file = item?.getAsFile();
      if (file) void accept(file, false);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [accept]);

  const ready = Boolean(photo) && phase !== "working";
  const working = phase === "working";
  const showResult = phase === "result" && cut && preview;

  const primaryLabel = !photo ? t.toolStartMissing : working ? t.toolWorking : phase === "result" ? t.toolStartAgain : t.toolStart;

  const dims = cut ? formatMessage(t.toolResultSize, { width: cut.width, height: cut.height }) : "";

  const brushDown = useRef<{ points: { x: number; y: number }[] } | null>(null);

  const pointOf = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = stageRef.current;
    if (!canvas || !cut) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    // The stage uses object-fit: contain and may have gutters at its height cap.
    const scale = Math.min(rect.width / cut.width, rect.height / cut.height);
    return {
      x: (event.clientX - rect.left - rect.width / 2) / scale + cut.width / 2,
      y: (event.clientY - rect.top - rect.height / 2) / scale + cut.height / 2,
    };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (brush === "off" || !cut) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    brushDown.current = { points: [pointOf(event)] };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!brushDown.current) return;
    brushDown.current.points.push(pointOf(event));
    const work = mask.current;
    const ctx = work?.getContext("2d");
    if (!work || !ctx || !cut) return;
    ctx.globalCompositeOperation = brush === "erase" ? "destination-out" : "source-over";
    ctx.strokeStyle = brush === "erase" ? "rgba(0,0,0,1)" : "rgba(255,255,255,1)";
    ctx.lineWidth = brushSize;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const points = brushDown.current.points;
    ctx.beginPath();
    ctx.moveTo(points[Math.max(0, points.length - 2)].x, points[Math.max(0, points.length - 2)].y);
    ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
    ctx.stroke();
    void paint(cut, backdrop === "custom" ? customColour : backdrop, work);
  };

  const onPointerUp = () => {
    if (!brushDown.current) return;
    const stroke: Stroke = { mode: brush === "erase" ? "erase" : "restore", size: brushSize, points: brushDown.current.points };
    brushDown.current = null;
    if (!cut || stroke.points.length === 0) return;
    const next = [...strokes, stroke];
    setStrokes(next);
    void rebuild(cut, backdrop === "custom" ? customColour : backdrop, next);
    void encodePng(cut, backdrop === "custom" ? customColour : backdrop, mask.current ?? cut.mask);
  };

  const undo = () => {
    if (!cut || strokes.length === 0) return;
    const next = strokes.slice(0, -1);
    setStrokes(next);
    void rebuild(cut, backdrop === "custom" ? customColour : backdrop, next);
    void encodePng(cut, backdrop === "custom" ? customColour : backdrop, mask.current ?? cut.mask);
  };

  const download = () => {
    recordEvent("export", { format: "png" });
    if (!png || !cut || !photo) return;
    const link = document.createElement("a");
    const base = photo.name.replace(/\.[^.]+$/, "").replace(/[^a-z0-9-_]+/gi, "-").slice(0, 40) || "cutout";
    link.href = png.url;
    link.download = `${base}-transparent.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const startOver = () => {
    setPhoto(null);
    setClip(null);
    setCut(null);
    setPreview("");
    setPng(null);
    setStrokes([]);
    setError(null);
    setPhase("idle");
    if (inputRef.current) inputRef.current.value = "";
  };

  const swatches: { key: string; value: string; label: string; className: string }[] = [
    { key: "transparent", value: "transparent", label: t.toolBackdropTransparent, className: "ac-swatch ac-swatch-transparent" },
    { key: "white", value: "#ffffff", label: t.toolBackdropWhite, className: "ac-swatch ac-swatch-white" },
    { key: "black", value: "#000000", label: t.toolBackdropBlack, className: "ac-swatch ac-swatch-black" },
  ];

  return (
    <div
      className="ac-tool-frame ss-tool"
      id={id}
      data-capability="cutout-photo"
      data-operation="cutout"
      data-state={phase}
      data-error={error ? error.reason : undefined}
    >
      <div className="ac-tool-grid">
        <div
          className={`ss-drop ac-drop${isOver ? " is-over" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setIsOver(true);
          }}
          onDragLeave={() => setIsOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsOver(false);
            onPick(event.dataTransfer?.files ?? null);
          }}
        >
          <input
            ref={inputRef}
            id={`${ids}-file`}
            className="ac-file"
            data-tool-input="photo"
            type="file"
            accept={videoMode ? "video/mp4,video/quicktime,video/webm" : "image/png,image/jpeg,image/webp,image/*,video/mp4,video/quicktime,video/webm"}
            aria-label={videoMode ? t.toolVideoInputLabel : t.toolInputLabel}
            onChange={(event) => onPick(event.target.files)}
          />
          <div className="ac-drop-body">
            {videoMode ? (
              <>
                <svg className="ac-drop-icon" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
                  <rect x="3" y="10" width="29" height="28" rx="5" />
                  <path d="M32 20l13-8v24l-13-8zM18 31V17m-6 6 6-6 6 6" />
                </svg>
                <label htmlFor={`${ids}-file`} className="ss-primary primary" data-primary data-tool-primary data-tool-start data-jtbd-action>
                  {clip ? t.toolVideoChooseAnother : t.toolVideoChoose}
                </label>
                <span className="ac-drop-sub">{t.toolVideoDropOr}</span>
              </>
            ) : (
              <>
                <svg className="ac-drop-icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
                  <rect x="3" y="7" width="42" height="34" rx="5" fill="none" stroke="currentColor" strokeWidth="3" />
                  <circle cx="16" cy="19" r="4.2" fill="currentColor" />
                  <path d="M8 36l11-12 8 9 6-6 7 9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="ac-drop-title">{photo ? t.toolChooseAnother : t.toolDropTitle}</span>
                <span className="ac-drop-sub">{t.toolDropOr}</span>
                <span className="ac-choose">{t.toolChoose}</span>
                {!emptyHint && <span className="ac-drop-formats">{t.toolFormats}</span>}
              </>
            )}
          </div>
        </div>

        <div className="ac-tool-side" data-state={phase}>
          {photo && (
            <div className="ac-picked">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="ac-picked-thumb" src={photo.url} alt="" />
              <span className="ac-picked-meta">
                <span className="ac-picked-name">{photo.name}</span>
                <span className="ac-picked-dims">
                  {formatMessage(t.toolResultSize, { width: photo.width, height: photo.height })}
                </span>
              </span>
            </div>
          )}

          <p className="ac-quote" data-quote={emptyHint && !photo && !clip ? undefined : true}>
            {clip ? (quoteVideo ?? t.toolQuoteVideo) : photo || !emptyHint ? quote : emptyHint}
          </p>

          {clip ? (
            <div className="ac-video-panel">
              <h3 className="ac-video-title">{t.toolVideoTitle}</h3>
              <p className="ac-video-body">{t.toolVideoBody}</p>
              <div className="ac-video-links">
                <Link className="ss-primary" href="/video-background-remover/">
                  {t.toolVideoTransparent}
                </Link>
                <Link className="ss-secondary" href="/remove-object-from-video/">
                  {t.toolVideoObject}
                </Link>
              </div>
              <p className="ac-hint">{t.toolVideoCredit}</p>
              <p className="ac-hint">{t.toolVideoKeep}</p>
            </div>
          ) : working ? (
            <div className="ac-working" data-tool-result data-state="working">
              <div className="ac-working-stage">
                <span>{stageLine}</span>
                <span className="ac-working-bytes">{progress.note ?? ""}</span>
              </div>
              <div
                className="ss-progress ac-progress"
                role="progressbar"
                aria-label={stageLine}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress.value * 100)}
              >
                <span style={{ width: `${Math.round(progress.value * 100)}%` }} />
              </div>
              <div className="ac-progress-notes">
                <span>{formatMessage(t.toolStagePercent, { percent: Math.round(progress.value * 100) })}</span>
                <span>{t.toolWaitNote}</span>
              </div>
              <button
                type="button"
                className="ss-secondary ac-cancel"
                onClick={() => {
                  cancelRef.current = true;
                }}
              >
                {t.toolCancel}
              </button>
            </div>
          ) : (
            <div className="ac-tool-actions">
              {!videoMode && (
                <button
                  type="button"
                  className="ss-primary primary"
                  data-primary
                  data-tool-primary
                  data-tool-start
                  data-jtbd-action
                  data-needs-input={!photo && !clip ? "" : undefined}
                  aria-disabled={ready ? undefined : "true"}
                  onClick={() => {
                    if (!ready) {
                      inputRef.current?.focus();
                      return;
                    }
                    void start();
                  }}
                >
                  {primaryLabel}
                </button>
              )}
              {!photo && !emptyHint && !videoMode && <p className="ac-tool-hint">{t.toolStartHint}</p>}
            </div>
          )}

          {error && (
            <div className="ac-error" data-tool-result data-state="error" role="alert">
              <h3>{error.title}</h3>
              <p>{error.body}</p>
              <p className="ac-error-next">
                {t.toolErrorNextLabel}: {error.next}
              </p>
              <p className="ac-error-credits">{error.credits}</p>
              <div className="ac-tool-row">
                <button type="button" className="ss-secondary" onClick={() => void start()}>
                  {t.toolRetry}
                </button>
                <button type="button" className="ss-quiet" onClick={startOver}>
                  {t.toolChooseAnother}
                </button>
              </div>
            </div>
          )}

          {samples && samples.length > 0 && (
            <div className="ac-sample">
              <span>{t.toolSampleLead}</span>
              {samples.map((sample) => (
                <button
                  key={sample.src}
                  type="button"
                  className="ss-quiet ac-sample-link"
                  onClick={async () => {
                    const response = await fetch(sample.src);
                    const blob = await response.blob();
                    const file = new File([blob], sample.src.split("/").pop() ?? "sample.png", { type: blob.type || "image/png" });
                    await accept(file, true);
                  }}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {showResult && cut && (
        <div className="ac-result" data-tool-result data-state="ready" data-tool-output style={{ marginTop: 20 }}>
          <div className="ac-stage-wrap" style={{ ["--ac-ratio" as string]: `${cut.width} / ${cut.height}` } as CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="ac-stage-original"
              src={photo?.url}
              alt=""
              aria-hidden="true"
              style={{ clipPath: `inset(0 0 0 ${100 - compare}%)`, objectFit: "contain" }}
            />
            <canvas
              ref={stageRef}
              className="ac-stage"
              width={cut.width}
              height={cut.height}
              aria-label={t.toolResultHeading}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              style={{ cursor: brush === "off" ? "default" : "crosshair", aspectRatio: `${cut.width} / ${cut.height}`, maxHeight: "58vh", width: "100%", height: "auto", objectFit: "contain" }}
            />
          </div>
          <p className="ac-sr-desc" hidden>
            {formatMessage(t.toolResultDimensions, { width: cut.width, height: cut.height })}
          </p>

          <div className="ac-result-bar">
            <span className="ss-tape ac-tape">{dims}</span>
            <span className="ac-result-meta">
              <span>{t.toolResultTransparent}</span>
              <span aria-hidden="true">·</span>
              <span>{png ? formatBytes(png.blob.size) + " PNG" : t.toolDownloading}</span>
            </span>
            <button type="button" className="ss-primary" data-download onClick={download} disabled={!png}>
              {png ? t.toolDownload : t.toolDownloading}
            </button>
            <button type="button" className="ss-secondary" onClick={startOver}>
              {t.toolStartOver}
            </button>
          </div>

          <div className="ac-compare">
            <label className="ac-compare-label" htmlFor={`${ids}-compare`}>
              {t.toolCompareLabel}
            </label>
            <input
              id={`${ids}-compare`}
              className="ss-range"
              data-compare
              type="range"
              min={0}
              max={100}
              value={compare}
              onChange={(event) => setCompare(Number(event.target.value))}
            />
            <output className="ac-compare-value" htmlFor={`${ids}-compare`}>
              {compare === 0 ? t.toolCompareOriginal : `${compare}%`}
            </output>
          </div>

          <div className="ac-swatches" role="group" aria-label={t.toolBackdrop}>
            {swatches.map((swatch) => (
              <button
                key={swatch.key}
                type="button"
                className={swatch.className}
                aria-pressed={backdrop === swatch.value}
                aria-label={swatch.label}
                title={swatch.label}
                onClick={() => {
                  setBackdrop(swatch.value);
                  if (cut) {
                    void rebuild(cut, swatch.value, strokes);
                    void encodePng(cut, swatch.value, mask.current ?? cut.mask);
                  }
                }}
              />
            ))}
            <label className="ac-colour-field">
              <span className="ac-hint">{t.toolBackdropCustom}</span>
              <input
                className="ac-color"
                type="color"
                value={customColour}
                onChange={(event) => {
                  setCustomColour(event.target.value);
                  setBackdrop("custom");
                  if (cut) {
                    void rebuild(cut, event.target.value, strokes);
                    void encodePng(cut, event.target.value, mask.current ?? cut.mask);
                  }
                }}
              />
            </label>
            <div className="ac-brush" role="group" aria-label={t.toolBrush}>
              {(["off", "erase", "restore"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className="ss-chip ac-chip"
                  aria-pressed={brush === mode}
                  onClick={() => setBrush(mode)}
                >
                  {mode === "off" ? t.toolBrushOff : mode === "erase" ? t.toolBrushErase : t.toolBrushRestore}
                </button>
              ))}
              <button type="button" className="ss-secondary" onClick={undo} disabled={strokes.length === 0}>
                {t.toolUndo}
              </button>
            </div>
          </div>

          <details className="ac-more">
            <summary>{t.toolMoreOptions}</summary>
            <div className="ac-more-body">
              <label className="ac-field" htmlFor={`${ids}-brush`}>
                <span className="ac-label">{t.toolBrushSize}</span>
                <input
                  id={`${ids}-brush`}
                  className="ss-range"
                  type="range"
                  min={8}
                  max={160}
                  step={4}
                  value={brushSize}
                  onChange={(event) => setBrushSize(Number(event.target.value))}
                />
                <output className="ac-hint" htmlFor={`${ids}-brush`}>
                  {brushSize} px
                </output>
              </label>
              <p className="ac-hint">{t.toolCompareHint}</p>
            </div>
          </details>

          {resultOffer}
        </div>
      )}

      <p className="ac-live" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
