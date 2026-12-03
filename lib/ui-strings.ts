// Words the site's own code writes for a visitor: tool labels, states, errors,
// aria-labels. Pages pass uiStringsFor(language) into client tools as props; a
// client component never imports lib/site-config.

export type UiStrings = {
  lang: string;
  // bench
  chooseFile: string;
  dropHint: string;
  fileLabel: string;
  changeFile: string;
  jobsLegend: string;
  jobLabels: {
    image_background_removal: string;
    image_object_removal: string;
    video_background_removal: string;
    video_object_removal: string;
  };
  stageUploaded: string;
  stageQueued: string;
  stageProcessing: string;
  stageDone: string;
  runStageLine: string;
  runMediaImage: string;
  runMediaVideo: string;
  compareAria: string;
  compareShow: string;
  retentionOn: string;
  retentionOff: string;
  nextStepLabels: {
    image_background_removal: string;
    image_object_removal: string;
    video_background_removal: string;
    video_object_removal: string;
  };
  quotePending: string;
  errTimeoutTitle: string;
  errTimeoutBody: string;
  quoteBefore: string;
  quoteFreeLine: string;
  quoteSignedLine: string;
  notReadyFile: string;
  notReadyMask: string;
  needFile: string;
  needReady: string;
  notReadySignIn: string;
  runImageBg: string;
  runImageObj: string;
  runVideoBg: string;
  runVideoObj: string;
  workingImageBg: string;
  workingImageObj: string;
  workingVideoBg: string;
  workingVideoObj: string;
  stageRead: string;
  stageUpload: string;
  stageQueue: string;
  stageProcess: string;
  stageSave: string;
  estimateSoon: string;
  estimateAbout: string;
  // mask brush
  brushLabel: string;
  brushSize: string;
  brushClear: string;
  brushHint: string;
  // result
  compareHint: string;
  compareKnob: string;
  compareSlider: string;
  bgLabel: string;
  bgTransparent: string;
  bgWhite: string;
  bgBlur: string;
  bgCustom: string;
  featherLabel: string;
  play: string;
  pause: string;
  videoResultLabel: string;
  imageResultLabel: string;
  downloadPng: string;
  downloadImage: string;
  downloadWebm: string;
  downloadVideo: string;
  downloadPrepared: string;
  dimsTransparent: string;
  dimsComposited: string;
  resultReady: string;
  jobFailed: string;
  // errors (human words; the reason code stays in the event)
  errTitle: string;
  errFal: string;
  errInsufficient: string;
  errAnonGone: string;
  errAnonImageOnly: string;
  errSignIn: string;
  errRate: string;
  errTooLarge: string;
  errUnsupported: string;
  errMask: string;
  errJob: string;
  retry: string;
  // chrome
  signIn: string;
  signInComingSoon: string;
  signOut: string;
  account: string;
  mainNav: string;
  skipToTool: string;
  // result extras
  compareLabel: string;
  videoHint: string;
  exportTransparent: string;
  exportWhite: string;
  exportCustom: string;
  exportAlphaWebm: string;
  watermarkFree: string;
  resultOptions: string;
  bgCustomLabel: string;
  feather: string;
  samplesLabel: string;
  samplesCredit: string;
  faqHeading: string;
  // contact form
  cfEmailLabel: string;
  cfMessageLabel: string;
  cfSend: string;
  cfSending: string;
  cfOk: string;
  cfError: string;
  cfRate: string;
  // account
  acctBalance: string;
  acctBalanceNote: string;
  acctManage: string;
  passCta: string;
  acctBuy: string;
  acctPortalNote: string;
  acctJobs: string;
  acctNoJobs: string;
  acctSignInTitle: string;
  acctSignInBody: string;
  acctWelcome: string;
  checkoutComing: string;
  checkoutAsk: string;
  thWhen: string;
  thJob: string;
  thStatus: string;
  thCredits: string;
  jobNameImageBg: string;
  jobNameImageObj: string;
  jobNameVideoBg: string;
  jobNameVideoObj: string;
  // bench errors + labels (CutBench)
  errUnsupportedTitle: string;
  errImageOnly: string;
  errVideoOnly: string;
  errCorruptTitle: string;
  errCorruptBody: string;
  errTooSmallTitle: string;
  errTooSmallBody: string;
  errNoDuration: string;
  errTooLargeTitle: string;
  errTooLargeImage: string;
  errTooLargeVideo: string;
  errUnsupportedBody: string;
  errNetworkTitle: string;
  errNetworkBody: string;
  errSignInTitle: string;
  errSignInBody: string;
  errCreditsTitle: string;
  errCreditsBody: string;
  errServiceTitle: string;
  errNotConnectedTitle: string;
  errServiceBody: string;
  announceImageDone: string;
  announceVideoDone: string;
  errNoSubjectTitle: string;
  errNoSubjectBody: string;
  errFailedTitle: string;
  errFailedBody: string;
  errExpiredBody: string;
  creditOne: string;
  creditMany: string;
  creditPerUnit: { [k: string]: string };
  benchLabel: string;
  jobLabel: { [k: string]: string };
  failedJobsFree: string;
  quoteSignedBalance: string;
  startOver: string;
  progressLabel: string;
  failedRefund: string;
  previewAlt: string;
  resultAlt: string;
  samplesSource: string;
  samplesRun: string;
  dropzoneReady: string;
  acceptHintVideo: string;
  acceptHintImage: string;
  dropHereVideo: string;
  dropHereImage: string;
  planPopular: string;
  billingMonthly: string;
  billingYearly: string;
  billingLabel: string;
};

const en: UiStrings = {
  lang: "en",
  chooseFile: "Choose file",
  dropHereImage: "Drop a photo here",
  dropHereVideo: "Drop a clip here",
  acceptHintImage: "JPG, PNG or WebP",
  acceptHintVideo: "MP4 or WebM",
  dropzoneReady: "ready",
  samplesRun: "Run sample:",
  notReadyFile: "Choose a file to start",
  dropHint: "or drop a photo or clip here",
  fileLabel: "Your file",
  changeFile: "Change file",
  jobsLegend: "Pick the task",
  jobLabels: {
    image_background_removal: "Image: remove background",
    image_object_removal: "Image: remove object",
    video_background_removal: "Video: remove background",
    video_object_removal: "Video: remove object",
  },
  stageUploaded: "Uploaded",
  stageQueued: "Queued",
  stageProcessing: "Processing",
  stageDone: "Done",
  runStageLine: "Running on AlphaCut's server — usually {lo}–{hi}s for {media}.",
  runMediaImage: "an image",
  runMediaVideo: "a video",
  compareAria: "Compare original and result: drag the handle or use the arrow keys",
  compareShow: "Compare before and after",
  retentionOn: "Keep this file for up to 7 days to help improve AlphaCut (auto-deleted after)",
  retentionOff: "Delete my file as soon as the job finishes",
  nextStepLabels: {
    image_background_removal: "Next: cut the background out of a video",
    image_object_removal: "Next: make a transparent PNG from a photo",
    video_background_removal: "Next: erase an object from your footage",
    video_object_removal: "Next: remove a video background",
  },
  quotePending: "Getting this job's exact quote…",
  errTimeoutTitle: "This job took too long",
  errTimeoutBody: "This job failed — you were not charged. Try again or use a smaller file.",
  quoteBefore: "— this job, quoted before it runs",
  quoteFreeLine: "Failed jobs never cost credits. Free launch — this job runs free, with no account.",
  quoteSignedLine: "Failed jobs are refunded automatically.",
  notReadyMask: "Brush over the object to remove",
  needFile: "Choose a file first — the job starts from your file.",
  needReady: "Your file is still preparing — the job will start on its own the moment it's ready.",
  notReadySignIn: "Needs an account — accounts open soon",
  runImageBg: "Remove the background",
  runImageObj: "Remove the object",
  runVideoBg: "Cut the background out",
  runVideoObj: "Remove the object",
  workingImageBg: "Removing the background…",
  workingImageObj: "Removing the object and rebuilding the background…",
  workingVideoBg: "Cutting the background out of your clip…",
  workingVideoObj: "Removing the object from your clip…",
  stageRead: "Reading your file",
  stageUpload: "Uploading",
  stageQueue: "Queued at the model",
  stageProcess: "Processing",
  stageSave: "Saving the result",
  estimateSoon: "This usually takes under a minute for images.",
  estimateAbout: "Estimated total: about {s} seconds. The page stays usable while it runs.",
  brushLabel: "Brush over the object to remove",
  brushSize: "Brush size",
  brushClear: "Clear mask",
  brushHint: "Paint over everything that should disappear. The background behind it is rebuilt.",
  compareHint: "Drag the handle to compare with your original.",
  compareKnob: "Drag to compare with the original",
  compareSlider: "Original on the left, cutout on the right",
  bgLabel: "Result background",
  bgTransparent: "Transparent",
  bgWhite: "White",
  bgBlur: "Blur",
  bgCustom: "Custom colour",
  featherLabel: "Edge feather",
  play: "Play",
  pause: "Pause",
  videoResultLabel: "Result video with its transparency shown against the checkerboard",
  imageResultLabel: "Cutout result shown against the checkerboard",
  downloadPng: "Download PNG",
  downloadImage: "Download image",
  downloadWebm: "Download WebM",
  downloadVideo: "Download video",
  downloadPrepared: "Preparing your download…",
  dimsTransparent: "{w} × {h} · transparent · watermark-free",
  dimsComposited: "{w} × {h} · {bg} background · watermark-free",
  resultReady: "Your result is ready. Download it below.",
  jobFailed: "This job failed. Nothing was charged.",
  errTitle: "The job did not run",
  errFal: "The model API isn't connected yet — the site owner finishes this step. Your file is fine; nothing was charged. Check back soon.",
  errInsufficient: "This job needs {needed} credits and your balance is {balance}. Top up on the pricing page and run it again — nothing was charged.",
  errAnonGone: "Today's free jobs are used up — they reset tomorrow (UTC). Failed jobs never cost credits, and the exact quote on every job stays free.",
  errAnonImageOnly: "The free daily cuts cover image background removal only. The other jobs need an account — sign in with Google (new accounts start with 35 credits) and they run.",
  errSignIn: "This job runs on your AlphaCut account. Sign in with Google — new accounts start with 35 credits — and run it. Uploading and the exact quote stay free.",
  errRate: "Too many attempts in a row — wait a minute and try again.",
  errTooLarge: "That file is over the 200 MB limit.",
  errUnsupported: "That file type isn't supported. Use a photo (JPEG, PNG, WebP) or a clip (MP4, WebM).",
  errMask: "Brush over the object to remove first — the model needs to know what to take out.",
  errJob: "Something went wrong starting the job. Nothing was charged.",
  retry: "Try again",
  signIn: "Sign in",
  signInComingSoon: "Sign-in coming soon",
  signOut: "Sign out",
  account: "Account",
  mainNav: "Main",
  skipToTool: "Skip to the tool",
  compareLabel: "Compare with the original",
  videoHint: "Your cut-out video, playing with its transparency against the checkerboard. Editors that read alpha drop it straight onto new footage.",
  exportTransparent: "PNG with a real alpha channel",
  exportWhite: "composited on white",
  exportCustom: "composited on your colour",
  exportAlphaWebm: "WebM with a real alpha channel",
  watermarkFree: "watermark-free",
  resultOptions: "Result options",
  bgCustomLabel: "Custom background colour",
  feather: "Feather the edges",
  samplesLabel: "Try one:",
  samplesCredit: "Licenced for commercial use (CC0 / public domain) — a sample run uses credits like your own file.",
  faqHeading: "Common questions",
  cfEmailLabel: "Your email",
  cfMessageLabel: "Message",
  cfSend: "Send message",
  cfSending: "Sending…",
  cfOk: "Thanks — your message reached us. We reply by email.",
  cfError: "That didn't reach us. Please try again in a moment.",
  cfRate: "You've sent a few messages today — please try again tomorrow.",
  acctBalance: "Credit balance",
  acctBalanceNote: "1 credit = one image background removal. Video jobs bill per second; the exact quote always shows before a run.",
  acctManage: "Manage billing",
  passCta: "Get the 500-Credit Pass",
  acctBuy: "Buy credits",
  acctPortalNote: "Billing, invoices and cancellation open your payment provider's customer portal.",
  acctJobs: "Recent jobs",
  acctNoJobs: "No jobs yet — your runs appear here with their credit cost.",
  acctSignInTitle: "Sign in to see your credits",
  acctSignInBody: "Your balance, welcome grant and job history live behind a Google sign-in; nothing is kept on this device.",
  acctWelcome: "New accounts start with 5 welcome credits; the Free plan adds 30 credits a month.",
  checkoutComing: "Checkout opens soon",
  checkoutAsk: "Questions? Write us",
  thWhen: "When",
  thJob: "Job",
  thStatus: "Status",
  thCredits: "Credits",
  jobNameImageBg: "Image background removal",
  jobNameImageObj: "Image object removal",
  jobNameVideoBg: "Video background removal",
  jobNameVideoObj: "Video object removal",
  errUnsupportedTitle: "That file doesn't fit this job",
  errImageOnly: "This lane cuts photos only. Pick a video lane for a clip.",
  errVideoOnly: "This lane cuts clips only. Pick an image lane for a photo.",
  errCorruptTitle: "That file looks damaged",
  errCorruptBody: "It didn't open as a readable photo or clip. Re-export it, or try another file — nothing has been charged.",
  errTooSmallTitle: "That image is too small",
  errTooSmallBody: "This file is {w} × {h} px — the model needs at least 16 × 16 to work on. Nothing was uploaded or charged.",
  errNoDuration: "We couldn't read that clip's length. Re-export it as MP4 or WebM and try again.",
  errTooLargeTitle: "That file is over the upload limit",
  errTooLargeImage: "Photos can be up to {mb} MB — export a smaller file and retry.",
  errTooLargeVideo: "Clips can be up to {mb} MB — trim or compress this one and retry.",
  errUnsupportedBody: "Use a photo (JPEG, PNG or WebP) for an image lane, or a clip (MP4 or WebM) for a video lane.",
  errNetworkTitle: "The upload didn't finish",
  errNetworkBody: "The connection dropped before the file landed. Nothing has been charged — check your network and try again.",
  errSignInTitle: "This job needs an account",
  errSignInBody: "Processing runs on paid model APIs, so this job runs on an account. Sign in with Google — new accounts start with 35 credits. Meanwhile the 1-credit photo background cut runs free every day, and every exact quote stays free.",
  errCreditsTitle: "Not enough credits for this job",
  errCreditsBody: "This job costs more than your current balance holds. Top up with a plan or a one-time pack on the pricing page — failed jobs never cost credits.",
  errServiceTitle: "The model service didn't answer",
  errNotConnectedTitle: "The model API isn't connected yet",
  errServiceBody: "Our processing provider is unreachable right now. Nothing was charged — try again in a minute.",
  announceImageDone: "Your cut-out image is ready below.",
  announceVideoDone: "Your cut-out video is ready below.",
  errNoSubjectTitle: "No subject found",
  errNoSubjectBody: "The model couldn't find a clear subject to separate. Try a shot where the subject stands out from its background — nothing was charged.",
  errFailedTitle: "That job failed",
  errFailedBody: "The model couldn't finish this file. Your credits were returned automatically — you can retry the same file.",
  errExpiredBody: "This result's 24-hour download link has expired. Run the job again for a fresh export.",
  creditOne: "credit",
  creditMany: "credits",
  creditPerUnit: {
    image_background_removal: "credit · one image",
    image_object_removal: "credits · one image",
    video_background_removal: "credits · per second",
    video_object_removal: "credits · per second",
  },
  benchLabel: "Background removal tool",
  jobLabel: {
    image_background_removal: "Photo: cut background",
    image_object_removal: "Photo: erase an object",
    video_background_removal: "Video: cut background",
    video_object_removal: "Video: erase an object",
  },
  failedJobsFree: "Failed jobs cost nothing.",
  quoteSignedBalance: "Balance after this job: {balance} credits.",
  startOver: "Start over with a different file",
  progressLabel: "Progress",
  failedRefund: "Credits for a failed job are returned automatically.",
  previewAlt: "Your uploaded file, shown before processing",
  resultAlt: "Your cut-out result",
  samplesSource: "NASA Image Library, public domain",
  planPopular: "Most popular",
  billingMonthly: "Monthly",
  billingYearly: "Yearly",
  billingLabel: "Billing period",
};

export function uiStringsFor(language: string | undefined): UiStrings {
  return en; // the site ships English-only (owner decision)
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    values[key] === undefined ? `{${key}}` : String(values[key]),
  );
}
