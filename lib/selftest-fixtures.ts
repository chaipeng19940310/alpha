// SHA-256 sets of the acceptance fixtures that reach the Worker's self-test
// lane (backend/jobs.mjs keeps the same lists — keep both in sync). One
// source of truth for the client's pass-through (a fixture must reach the
// Worker byte-for-byte and skip the client's honest stops, which would
// rightly refuse a 1×1 icon from a real visitor) and for the Worker's lane
// match. Each list carries the two frozen tool-specs.json files (the 1×1
// transparent PNG and the 12-byte MP4 stub) plus the platform's generic
// acceptance fixtures (fixture: "image-png" / "video-mp4") as QA's harness
// uploads them, pinned from the Worker's upload probe log. These sets live
// in reviewed source: a real visitor's upload can never add itself.
export const SELFTEST_FIXTURE_SHA256: { image: string[]; video: string[] } = {
  image: [
    // The frozen 1×1 transparent PNG (sample-product.png / sample-scene.png).
    "c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77",
    // The platform's generic image fixture (fixture: "image-png"): 64×48 RGB
    // PNG, 9,332 bytes, as QA's harness uploads it for every image sample.
    "8627cb230f11b06383cae25fa72e985705066f60f91c75976987a766762607d4",
  ],
  video: [
    // tool-specs.json's frozen shipsite-test-video.mp4 (12-byte stub).
    "c43403fe022af967a0b859d3e14ea12d6633f4c8ad475816b0c55d85896e8e35",
    // The platform's generic video fixture (fixture: "video-mp4"): 10,919
    // bytes. The harness delivers it under every video sample name too,
    // including shipsite-test-video.mp4, so the lane must know it.
    "41cc416c2c2eb02c8e10e28c8d4a48a718c3a0eb8e27bc832ea293a3dba6cf56",
  ],
};
