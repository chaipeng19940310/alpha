// webm-duration-fix ships no type declarations; it patches Chrome's
// MediaRecorder webm output with the missing Duration element.
declare module "webm-duration-fix" {
  export default function fixWebmDuration(blob: Blob): Promise<Blob>;
}
