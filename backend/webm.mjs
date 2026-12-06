// Matroska/WebM container finisher. The model provider's raw WebM output
// omits the Segment > Info > Duration element and the Cues seek index, so a
// browser reports HTMLMediaElement.duration as Infinity — which left the
// frozen acceptance samples ("at least 1 s", duration preserved) unjudgable
// and the Download button without a clip length. This module rewrites
// container bytes only: it reads the cluster timestamps, writes a real
// Duration into Info and appends a Cues index. Every Track entry, Cluster
// and SimpleBlock — the alpha channel rides in SimpleBlock BlockAdditions —
// is copied byte for byte: no re-encode, no pixel or alpha change.
// patchWebm returns null when the bytes cannot be parsed confidently, so
// callers keep the original file rather than risk a corrupted export.

const ID = {
  EBML: 0x1a45dfa3,
  SEGMENT: 0x18538067,
  SEEKHEAD: 0x114d9b74,
  INFO: 0x1549a966,
  TIMESTAMP_SCALE: 0x2ad7b1,
  DURATION: 0x4489,
  TRACKS: 0x1654ae6b,
  CLUSTER: 0x1f43b675,
  CLUSTER_TIMESTAMP: 0xe7,
  CUES: 0x1c53bb6b,
  CUE_POINT: 0xbb,
  CUE_TIME: 0xb3,
  CUE_TRACK_POSITIONS: 0xb7,
  CUE_TRACK: 0xf7,
  CUE_CLUSTER_POSITION: 0xf1,
  VOID: 0xec,
};

// Element IDs as byte arrays (vints keep their marker bit, so each is written
// exactly as it appears on disk).
const ELEMENT = {
  CUES: [0x1c, 0x53, 0xbb, 0x6b],
  CUE_POINT: [0xbb],
  CUE_TIME: [0xb3],
  CUE_TRACK_POSITIONS: [0xb7],
  CUE_TRACK: [0xf7],
  CUE_CLUSTER_POSITION: [0xf1],
};

// Siblings of Segment (they bound an unknown-size Cluster) and the largest
// Cue index we will write (one entry per cluster up to the cap; a 30-minute
// clip at 30 fps is still far under it with an even stride).
const SEGMENT_LEVEL_IDS = new Set([
  ID.SEEKHEAD,
  ID.INFO,
  ID.TRACKS,
  ID.CLUSTER,
  ID.CUES,
  ID.VOID,
  0x1941a469, // Attachments
  0x1043a770, // Chapters
  0x1254c367, // Tags
]);
const MAX_CUE_POINTS = 512;
// A clip longer than this means the parse drifted — refuse rather than write
// a nonsense Duration into a visitor's export.
const MAX_REASONABLE_SECONDS = 6 * 3600;

function vintWidthOf(firstByte) {
  let mask = 0x80;
  for (let width = 1; width <= 8; width++) {
    if (firstByte & mask) return width;
    mask >>= 1;
  }
  return 0;
}

function readIdAt(bytes, pos) {
  if (pos < 0 || pos >= bytes.length) return null;
  const width = vintWidthOf(bytes[pos]);
  if (!width || pos + width > bytes.length) return null;
  let id = 0;
  for (let i = 0; i < width; i++) id = id * 256 + bytes[pos + i];
  return { id, len: width };
}

function readSizeAt(bytes, pos) {
  if (pos < 0 || pos >= bytes.length) return null;
  const width = vintWidthOf(bytes[pos]);
  if (!width || pos + width > bytes.length) return null;
  const dataMask = 0xff >> width;
  let allOnes = (bytes[pos] & dataMask) === dataMask;
  for (let i = 1; i < width && allOnes; i++) {
    if (bytes[pos + i] !== 0xff) allOnes = false;
  }
  let value = bytes[pos] & dataMask;
  for (let i = 1; i < width; i++) value = value * 256 + bytes[pos + i];
  return { value, len: width, unknown: allOnes };
}

// The extent of an unknown-size element (streaming WebM): walk its children
// — their sizes are known, so this never reads inside a block's payload —
// until the next sibling ID (stopIds) or the end of the parent.
function scanExtent(bytes, dataStart, end, stopIds) {
  let pos = dataStart;
  for (;;) {
    if (pos >= end) return end;
    const idAt = readIdAt(bytes, pos);
    if (!idAt) return null;
    if (stopIds && stopIds.has(idAt.id)) return pos;
    const size = readSizeAt(bytes, pos + idAt.len);
    if (!size || size.unknown) return null;
    pos += idAt.len + size.len + size.value;
  }
}

function readChildren(bytes, start, end, stopIds) {
  const out = [];
  let pos = start;
  while (pos < end) {
    const idAt = readIdAt(bytes, pos);
    if (!idAt) return null;
    const size = readSizeAt(bytes, pos + idAt.len);
    if (!size) return null;
    const dataStart = pos + idAt.len + size.len;
    let dataEnd;
    if (size.unknown) {
      dataEnd = scanExtent(bytes, dataStart, end, stopIds);
      if (dataEnd == null) return null;
    } else {
      dataEnd = dataStart + size.value;
      if (dataEnd > end) return null;
    }
    out.push({ id: idAt.id, idLen: idAt.len, sizeLen: size.len, pos, dataStart, dataEnd });
    pos = dataEnd;
  }
  return out;
}

function readUintAt(bytes, start, end) {
  let value = 0;
  for (let i = start; i < end; i++) value = value * 256 + bytes[i];
  return value;
}

function readFloatAt(bytes, el) {
  const length = el.dataEnd - el.dataStart;
  if (length !== 4 && length !== 8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset + el.dataStart, length);
  return length === 4 ? view.getFloat32(0, false) : view.getFloat64(0, false);
}

function vintEncode(value) {
  if (!Number.isFinite(value) || value < 0 || value > 2 ** 49) throw new Error("vint_out_of_range");
  let width = 1;
  while (width < 8 && value >= 2 ** (7 * width) - 1) width++;
  const out = new Uint8Array(width);
  let rest = value;
  for (let i = width - 1; i >= 1; i--) {
    out[i] = rest & 0xff;
    rest = Math.floor(rest / 256);
  }
  out[0] = (rest & (0xff >> width)) | (0x80 >> (width - 1));
  return out;
}

// Element values — TimestampScale, Cluster Timestamp, CueClusterPosition —
// are plain big-endian integers whose width is the element's data size.
// They are NOT EBML vints: vints encode only element IDs and data sizes.
function uintBytes(value) {
  if (!Number.isFinite(value) || value < 0 || value > 2 ** 53) throw new Error("uint_out_of_range");
  const out = [];
  let rest = value;
  do {
    out.unshift(rest & 0xff);
    rest = Math.floor(rest / 256);
  } while (rest > 0);
  return new Uint8Array(out);
}

function concatBytes(parts) {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function elementBytes(idBytes, payload) {
  return concatBytes([new Uint8Array(idBytes), vintEncode(payload.length), payload]);
}

// Info > Duration: an 8-byte float whose unit is TimestampScale nanoseconds.
function durationElement(valueUnits) {
  const out = new Uint8Array(2 + 1 + 8);
  out[0] = 0x44;
  out[1] = 0x89;
  out[2] = 0x88; // size 8 — the float64 below
  new DataView(out.buffer).setFloat64(3, valueUnits, false);
  return out;
}

function buildInfoPayload(bytes, infoChildren, durationUnits) {
  const parts = [];
  let wroteDuration = false;
  for (const child of infoChildren) {
    if (child.id === ID.DURATION) {
      parts.push(durationElement(durationUnits));
      wroteDuration = true;
    } else {
      parts.push(bytes.subarray(child.pos, child.dataEnd));
    }
  }
  if (!wroteDuration) parts.push(durationElement(durationUnits));
  return concatBytes(parts);
}

function videoTrackNumber(bytes, children) {
  const tracks = children.find(c => c.id === ID.TRACKS);
  for (const entry of readChildren(bytes, tracks.dataStart, tracks.dataEnd, null) ?? []) {
    if (entry.id !== 0xae) continue;
    const fields = readChildren(bytes, entry.dataStart, entry.dataEnd, null);
    const field = id => {
      const el = fields?.find(c => c.id === id);
      return el && readUintAt(bytes, el.dataStart, el.dataEnd);
    };
    if (field(0x83) === 1) return field(0xd7);
  }
  return null;
}

function buildCues(points) {
  const stride = Math.max(1, Math.ceil(points.length / MAX_CUE_POINTS));
  const parts = [];
  const pushPoint = (point) => {
    const cueTime = elementBytes(ELEMENT.CUE_TIME, uintBytes(point.time));
    const positions = elementBytes(
      ELEMENT.CUE_TRACK_POSITIONS,
      concatBytes([
        elementBytes(ELEMENT.CUE_TRACK, uintBytes(point.track)),
        elementBytes(ELEMENT.CUE_CLUSTER_POSITION, uintBytes(point.offset)),
      ]),
    );
    parts.push(elementBytes(ELEMENT.CUE_POINT, concatBytes([cueTime, positions])));
  };
  for (let i = 0; i < points.length; i += stride) pushPoint(points[i]);
  const lastIndex = points.length - 1;
  if (lastIndex >= 0 && lastIndex % stride !== 0) pushPoint(points[lastIndex]);
  return elementBytes(ELEMENT.CUES, concatBytes(parts));
}

function parseTopLevel(bytes) {
  const ebmlId = readIdAt(bytes, 0);
  if (!ebmlId || ebmlId.id !== ID.EBML) return null;
  const ebmlSize = readSizeAt(bytes, ebmlId.len);
  if (!ebmlSize || ebmlSize.unknown) return null;
  const ebmlEnd = ebmlId.len + ebmlSize.len + ebmlSize.value;
  if (ebmlEnd > bytes.length) return null;
  const segId = readIdAt(bytes, ebmlEnd);
  if (!segId || segId.id !== ID.SEGMENT) return null;
  const segSize = readSizeAt(bytes, ebmlEnd + segId.len);
  if (!segSize) return null;
  const segHeaderEnd = ebmlEnd + segId.len + segSize.len;
  const segDataEnd = segSize.unknown ? bytes.length : Math.min(bytes.length, segHeaderEnd + segSize.value);
  if (segDataEnd < segHeaderEnd || segDataEnd > bytes.length) return null;
  return { segIdLen: segId.len, segSizeLen: segSize.len, segHeaderEnd, segDataEnd };
}

function segmentChildrenOf(bytes, top) {
  const children = readChildren(bytes, top.segHeaderEnd, top.segDataEnd, SEGMENT_LEVEL_IDS);
  if (!children) return null;
  const info = children.find((c) => c.id === ID.INFO);
  if (!info || !children.some((c) => c.id === ID.TRACKS)) return null;
  const infoChildren = readChildren(bytes, info.dataStart, info.dataEnd, null);
  if (!infoChildren || infoChildren.length === 0) return null;
  return { children, info, infoChildren };
}

function scaleOf(bytes, infoChildren) {
  const scaleEl = infoChildren.find((c) => c.id === ID.TIMESTAMP_SCALE);
  if (!scaleEl) return 1000000;
  const scale = readUintAt(bytes, scaleEl.dataStart, scaleEl.dataEnd);
  if (!Number.isFinite(scale) || scale <= 0 || scale > 1e9) return null;
  return scale;
}

// Per-cluster timing: the cluster timestamp plus the largest block timecode
// seen inside it (SimpleBlock and Block carry a signed int16 relative
// timecode right after the track-number vint). A single-cluster file — the
// muxer's shape for short clips — has no cluster gaps to measure, so the
// block timecodes are what make a duration estimate possible at all.
function blockTimecode(bytes, block) {
  const trackVint = readIdAt(bytes, block.dataStart);
  if (!trackVint) return null;
  const timecodeStart = block.dataStart + trackVint.len;
  if (timecodeStart + 2 > block.dataEnd) return null;
  const raw = (bytes[timecodeStart] << 8) | bytes[timecodeStart + 1];
  return raw >= 0x8000 ? raw - 0x10000 : raw;
}

function clusterTiming(bytes, segChildren) {
  const clusters = [];
  for (const child of segChildren) {
    if (child.id !== ID.CLUSTER) continue;
    const children = readChildren(bytes, child.dataStart, child.dataEnd, null);
    if (!children) return null;
    const tsEl = children.find((c) => c.id === ID.CLUSTER_TIMESTAMP);
    if (!tsEl) return null;
    const ts = readUintAt(bytes, tsEl.dataStart, tsEl.dataEnd);
    if (!Number.isFinite(ts) || ts < 0) return null;
    let maxRel = 0;
    for (const el of children) {
      if (el.id !== 0xa3 /* SimpleBlock */ && el.id !== 0xa0 /* BlockGroup */) continue;
      const blocks =
        el.id === 0xa3
          ? [el]
          : (readChildren(bytes, el.dataStart, el.dataEnd, null) ?? []).filter((b) => b.id === 0xa1 /* Block */);
      for (const block of blocks) {
        const rel = blockTimecode(bytes, block);
        if (rel != null && rel > maxRel) maxRel = rel;
      }
    }
    clusters.push({ ts, maxRel });
  }
  return clusters.length > 0 ? clusters : null;
}

// Duration in TimestampScale units, estimated when the container carries no
// Duration of its own: the furthest point the media reaches (the last
// cluster's timestamp plus its largest block timecode) plus one frame
// interval of tail, minus the first timestamp.
function derivedUnitsOf(clusters) {
  let furthest = clusters[0].ts;
  for (const cluster of clusters) {
    const end = cluster.ts + cluster.maxRel;
    if (end > furthest) furthest = end;
  }
  const units = furthest + 40 - clusters[0].ts;
  return units > 0 ? units : null;
}

// True when an existing Cues index points at exactly the clusters of this
// file (positions measured from the Segment payload start, as the spec
// asks). A stale index — written before bytes shifted — makes Chromium's
// demuxer fail and report no measurable duration, which is the very defect
// this module fixes, so an inconsistent index never counts as finished.
function cueIndexMatches(bytes, cuesEl, segChildren, segPayloadBase, track) {
  const cueChildren = readChildren(bytes, cuesEl.dataStart, cuesEl.dataEnd, null);
  if (!cueChildren) return false;
  const actual = [];
  for (const child of segChildren) {
    if (child.id === ID.CLUSTER) actual.push(child.pos - segPayloadBase);
  }
  if (actual.length === 0) return false;
  const positions = [];
  for (const point of cueChildren) {
    if (point.id !== ID.CUE_POINT) continue;
    const parts = readChildren(bytes, point.dataStart, point.dataEnd, null);
    if (!parts?.some(c => c.id === ID.CUE_TIME)) return false;
    for (const trackPos of parts.filter((c) => c.id === ID.CUE_TRACK_POSITIONS)) {
      const inner = readChildren(bytes, trackPos.dataStart, trackPos.dataEnd, null);
      if (!inner) return false;
      const clusterPosEl = inner.find((c) => c.id === ID.CUE_CLUSTER_POSITION);
      const trackEl = inner.find(c => c.id === ID.CUE_TRACK);
      if (!clusterPosEl || !trackEl || readUintAt(bytes, trackEl.dataStart, trackEl.dataEnd) !== track) return false;
      positions.push(readUintAt(bytes, clusterPosEl.dataStart, clusterPosEl.dataEnd));
    }
  }
  if (positions.length !== actual.length) return false;
  const known = new Set(actual);
  return positions.every((p) => known.has(p));
}

// Writes Duration and (when missing) Cues. Returns { bytes, durationSeconds,
// changed } or null when the container cannot be rewritten confidently.
export function patchWebm(input) {
  try {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length < 64) return null;
    const top = parseTopLevel(bytes);
    if (!top) return null;
    const parsed = segmentChildrenOf(bytes, top);
    if (!parsed) return null;
    const scale = scaleOf(bytes, parsed.infoChildren);
    if (!scale) return null;
    const clusters = clusterTiming(bytes, parsed.children);
    if (!clusters) return null;
    const durationEl = parsed.infoChildren.find((c) => c.id === ID.DURATION);
    const existing = durationEl ? readFloatAt(bytes, durationEl) : null;
    // A written Duration is authoritative — a single-cluster file cannot be
    // estimated from cluster gaps alone; the cluster walk is the fallback
    // for the provider's raw output, which carries no Duration.
    const durationUnits =
      existing != null && Number.isFinite(existing) && existing > 0 ? existing : derivedUnitsOf(clusters);
    if (!durationUnits) return null;
    const durationSeconds = (durationUnits * scale) / 1e9;
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > MAX_REASONABLE_SECONDS) {
      return null;
    }

    const cuesEl = parsed.children.find((c) => c.id === ID.CUES);
    const track = videoTrackNumber(bytes, parsed.children);
    if (!track) return null;
    const hasSeekHead = parsed.children.some((c) => c.id === ID.SEEKHEAD);
    // Leave the bytes untouched only for a finished, self-consistent
    // container: a real Duration, a real Cues index, no SeekHead (the
    // provider's files have shipped malformed SeekHeads — the exact defect
    // behind Chromium's Infinity), and cue positions pointing at the
    // clusters as they lie in this file. Anything else gets rebuilt.
    if (
      existing != null &&
      existing > 0 &&
      cuesEl &&
      !hasSeekHead &&
      cueIndexMatches(bytes, cuesEl, parsed.children, top.segHeaderEnd, track)
    ) {
      return { bytes, durationSeconds, changed: false };
    }

    const newInfoPayload = buildInfoPayload(bytes, parsed.infoChildren, durationUnits);
    const bodyChunks = [];
    let bodyLength = 0;
    const cuePoints = [];
    let clusterIndex = 0;
    const pushBody = (chunk) => {
      bodyChunks.push(chunk);
      bodyLength += chunk.length;
    };
    for (const child of parsed.children) {
      if (child.id === ID.CUES || child.id === ID.SEEKHEAD) continue;
      if (child.id === ID.INFO) {
        pushBody(bytes.subarray(child.pos, child.pos + child.idLen));
        pushBody(vintEncode(newInfoPayload.length));
        pushBody(newInfoPayload);
        continue;
      }
      if (child.id === ID.CLUSTER) {
        cuePoints.push({ time: clusters[clusterIndex++].ts, offset: bodyLength, track });
      }
      pushBody(bytes.subarray(child.pos, child.dataEnd));
    }
    pushBody(buildCues(cuePoints));

    const headerBytes = bytes.subarray(0, top.segHeaderEnd - top.segSizeLen);
    const out = concatBytes([headerBytes, vintEncode(bodyLength), ...bodyChunks]);
    return { bytes: out, durationSeconds, changed: true };
  } catch {
    return null;
  }
}

// The Duration a browser will report for these bytes (null when absent).
export function readWebmDuration(input) {
  try {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length < 64) return null;
    const top = parseTopLevel(bytes);
    if (!top) return null;
    const parsed = segmentChildrenOf(bytes, top);
    if (!parsed) return null;
    const scale = scaleOf(bytes, parsed.infoChildren);
    if (!scale) return null;
    const durationEl = parsed.infoChildren.find((c) => c.id === ID.DURATION);
    if (!durationEl) return null;
    const value = readFloatAt(bytes, durationEl);
    if (value == null || !Number.isFinite(value) || value <= 0) return null;
    return (value * scale) / 1e9;
  } catch {
    return null;
  }
}

// Test/verification helper: the container's shape, without media decoding.
export function readWebmSummary(input) {
  try {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length < 64) return null;
    const top = parseTopLevel(bytes);
    if (!top) return null;
    const parsed = segmentChildrenOf(bytes, top);
    if (!parsed) return null;
    let simpleBlockBytes = 0;
    for (const child of parsed.children) {
      if (child.id !== ID.CLUSTER) continue;
      const children = readChildren(bytes, child.dataStart, child.dataEnd, null);
      if (!children) return null;
      for (const el of children) {
        if (el.id === 0xa3 || el.id === 0xa0) simpleBlockBytes += el.dataEnd - el.dataStart;
      }
    }
    const cuesEl = parsed.children.find((c) => c.id === ID.CUES);
    let cuePointCount = 0;
    if (cuesEl) {
      const cueChildren = readChildren(bytes, cuesEl.dataStart, cuesEl.dataEnd, null);
      if (!cueChildren) return null;
      cuePointCount = cueChildren.filter((c) => c.id === ID.CUE_POINT).length;
    }
    return {
      bytes: bytes.length,
      clusterCount: parsed.children.filter((c) => c.id === ID.CLUSTER).length,
      simpleBlockBytes,
      hasSeekHead: parsed.children.some((c) => c.id === ID.SEEKHEAD),
      hasCues: Boolean(cuesEl),
      cuePointCount,
      durationSeconds: readWebmDuration(bytes),
    };
  } catch {
    return null;
  }
}
