// SHA-256 of the two frozen acceptance fixtures (tool-specs.json): the 1×1
// transparent PNG and the 12-byte MP4 stub. One source of truth for the
// client's pass-through (a fixture must reach the Worker byte-for-byte and
// skip the client's honest stops, which would rightly refuse a 1×1 icon) and
// the Worker's self-test lane (backend/jobs.mjs SELFTEST_FIXTURE_SHA256).
export const SELFTEST_FIXTURE_SHA256 = {
  image: "c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77",
  video: "c43403fe022af967a0b859d3e14ea12d6633f4c8ad475816b0c55d85896e8e35",
} as const;
