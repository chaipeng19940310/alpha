// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.

/** Every string the site's code uses, in the primary language. */
const primary = {
  logoReturn: "Remove a logo background",
  chunkRetry: "Part of the editor couldn’t load. Check your connection and retry the action. Your work is still here.",
  // chrome
  skipToContent: "Skip to content",
  menuLabel: "Menu",
  navLabel: "Main",
  footerPages: "Pages",
  footerTools: "Tools",
  footerLegal: "Legal",
  brandHome: "AlphaCut home",
  footerRights: "AlphaCut cuts photos in your browser.",
  // tool: choosing an input
  toolSectionLabel: "Background remover tool",
  toolDropTitle: "Drop a photo or a video",
  toolDropOr: "or paste one with Ctrl+V",
  toolChoose: "Choose a photo or video",
  toolChooseAnother: "Choose another file",
  toolFormats: "JPG, PNG or WebP · MP4, MOV or WebM. Full-video background removal and transparent video export are currently unavailable.",
  toolInputLabel: "Choose a photo or video",
  toolVideoInputLabel: "Choose a video",
  toolVideoDropTitle: "Choose a video",
  toolVideoDropOr: "or drop an MP4, MOV or WebM clip here",
  toolVideoChoose: "Choose a video",
  toolVideoChooseAnother: "Choose another video",
  toolVideoFormats: "MP4, MOV or WebM · Full-video background removal and transparent video export are currently unavailable.",
  toolVideoErrorTitle: "That is a photo, not a video",
  toolVideoErrorBody: "Choose a video here or use the photo tool on the home page.",
  toolVideoErrorNext: "Choose an MP4, MOV or WebM clip, or use the photo tool on the home page.",
  toolStart: "Remove the background",
  toolStartMissing: "Add a photo first",
  toolStartAgain: "Remove the background again",
  toolWorking: "Cutting the subject out",
  toolCancel: "Cancel",
  // tool: stages
  toolStageDecode: "Reading your photo",
  toolStageModel: "Loading the cutout model — first cut only",
  toolStageInfer: "Finding the subject",
  toolStageEdges: "Cutting the edges",
  toolStageEncode: "Writing the PNG",
  toolStagePercent: "{percent}%",
  toolStageBytes: "{loaded} of {total} MB",
  toolStageEstimate: "about {seconds}s left",
  toolWaitNote: "You can keep using the page; the cut carries on in this tab.",
  // tool: result
  toolResultHeading: "Your cutout",
  toolResultTransparent: "Transparent PNG",
  toolResultSize: "{width} × {height} px",
  toolResultDimensions: "{width} × {height} px, transparent background",
  toolResultBytes: "{size} MB PNG",
  toolDownload: "Download PNG",
  toolDownloading: "Writing the PNG…",
  toolCompareLabel: "Compare the cutout with the original",
  toolCompareHint: "Drag the handle to see the original",
  toolBackdrop: "Backdrop",
  toolBackdropTransparent: "Transparent",
  toolBackdropWhite: "White",
  toolBackdropBlack: "Black",
  toolBackdropCustom: "Custom colour",
  toolBrush: "Fix the edges",
  toolBrushOff: "Off",
  toolBrushErase: "Erase",
  toolBrushRestore: "Restore",
  toolBrushSize: "Brush size",
  toolUndo: "Undo",
  toolStartOver: "Start over",
  toolMoreOptions: "More options",
  // tool: errors — each says what happened, what to do next, and where the
  // credits went
  toolErrorHeading: "The cut did not finish",
  toolErrorNextLabel: "What to do next",
  toolErrorCreditsReturned: "The credit this task reserved was returned to your balance automatically — a failed job is never charged.",
  toolErrorCreditsNone: "No credits were reserved for this free cut, so your balance is untouched — and a cloud job that fails returns its reserved credit to your balance automatically.",
  toolErrorFormatTitle: "That file is not a format AlphaCut can read",
  toolErrorDecode: "The file could not be opened as an image; it is not a JPG, PNG or WebP.",
  toolErrorFormatNext: "Convert it to JPG, PNG or WebP (a photo) or MP4, MOV or WebM (a video) and drop it again — a converted file goes straight through.",
  toolErrorSizeTitle: "That file is bigger than the free cut handles",
  toolErrorTooLarge: "This photo is {size} megapixels and the free cut handles up to {limit}.",
  toolErrorFileSize: "This file is {size} and the free cut takes files up to {limit}.",
  toolErrorSizeNext: "Compress or resize it to under {limit} and drop it again; the cutout keeps every pixel of the smaller file.",
  toolErrorBusyTitle: "The cutout service is busy right now",
  toolErrorBusyBody: "The run could not start because the background removal service was at capacity or the model could not be fetched.",
  toolErrorLoadNext: "Check your connection and press Try again — your photo stays here, and nothing is charged for a run that does not start.",
  toolErrorEncodeBody: "The cut finished, but this browser could not encode the transparent PNG.",
  toolErrorEncodeNext: "Press Try again to encode it once more — your cut and your photo are still here.",
  toolErrorBusyNext: "Wait a moment and press Try again — your file is still here, and nothing is charged for a run that does not start.",
  toolErrorModel: "The cutout model could not be downloaded.",
  toolErrorInfer: "The background removal model stopped while reading this file.",
  toolErrorMemory: "This file is too large for this device to hold in memory.",
  toolErrorMemoryNext: "Try a smaller version of the file, or hand it to the cloud route, which does the work on a server.",
  toolErrorNoSubject: "No clear subject was found in this photo.",
  toolErrorNoSubjectNext: "Try a photo with one person or object in focus, or erase the leftovers with the brush below.",
  toolRetry: "Try again",
  toolChosen: "Photo ready. Press the button to cut it out.",
  toolClipChosen: "Selected: {name}. Full-video background removal and transparent video export are currently unavailable.",
  toolStartHint: "The free cut runs on your device; the photo is not uploaded.",
  toolSampleLead: "No photo to hand? Try one of these:",
  toolCompareOriginal: "Original",
  toolResultAnnounce: "Cutout ready: {width} × {height} pixels on a transparent background.",
  toolQuoteFree: "Free cut: 0 credits, on this device · Cloud refine: 1 credit per photo, refunded if a job fails",
  toolQuoteVideo: "Cloud video: 1 credit per video, refunded if a job fails",
  toolQuoteObject: "Cloud object removal: 1 credit per photo, refunded if a job fails",
  // tool: the video path (the file type picks it, the visitor answers no question first)
  toolVideoTitle: "That is a video — a clip is matted in the cloud",
  toolVideoBody: "Photos are cut on your device for free. A video is processed frame by frame on the server, at one credit per video job, so it needs an account only at the moment the job runs.",
  toolVideoTransparent: "Remove the video background — transparent WebM",
  toolVideoObject: "Remove an object and fill the video background",
  toolVideoCredit: "1 credit per video job, returned automatically if the job fails.",
  toolVideoKeep: "Your clip stays on your device until you start the cloud job.",
  toolVideoSignIn: "Sign in to process this video",
  toolVideoSignInBusy: "Signing in…",
  toolVideoSignInError: "Sign-in is unavailable right now",
  toolVideoSignInReturn: "You are signed in. A page cannot keep your file across sign-in — choose your video again to continue.",
  toolVideoSignInBack: "Sign-in did not finish. Choose your video again, then sign in to process it.",
  // tool: cloud refine offer
  cloudCardTitle: "Cleaner edges in the cloud",
  cloudCardBody: "The free cut runs on your device. Cloud refine runs the same photo through a stronger model for hair, fur and glass — one credit per photo, and the free download above stays free.",
  cloudCardCta: "See plans and credits",
  cloudCardTerms: "Paid plans start at $6 a month.",
  // contact page
  contactEmailLabel: "Your email — where we reply",
  contactEmailHint: "you@example.com",
  contactNameLabel: "Your name (optional)",
  contactMessageLabel: "What you need",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactSent: "Message stored. We reply to the address you gave, usually within two working days.",
  contactErrorEmail: "That email address does not look right. Check it and send again.",
  contactErrorRate: "Too many messages just now. Wait a minute and send again.",
  contactErrorGeneric: "The message could not be stored. Try again in a moment.",
  contactSideTitle: "A useful message carries",
  contactSideFiles: "The photo you tried, and what you expected to come back instead.",
  contactSideReply: "The address we should answer at, so the reply reaches you.",
  contactSideDelete: "For deletion, the address you processed files with, so we can find them.",
  // errors shared with forms
  formSending: "Sending…",
  formRequired: "Add your email and a message first.",
  formError: "The message could not be sent. Please try again.",
};

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
