// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.

/** Every string the site's code uses, in the primary language. */
const primary = {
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
  toolDropTitle: "Drop a photo here",
  toolDropOr: "or paste one with Ctrl+V",
  toolChoose: "Choose a photo",
  toolChooseAnother: "Choose another photo",
  toolFormats: "JPG, PNG or WebP · the photo stays on your device",
  toolInputLabel: "Choose a photo to cut out",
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
  // tool: errors
  toolErrorHeading: "The cut did not finish",
  toolErrorDecode: "That file could not be read. Try a JPG, PNG or WebP under 24 megapixels.",
  toolErrorModel: "The cutout model could not be downloaded. Check your connection and try again.",
  toolErrorInfer: "The cutout model stopped while reading this photo. Try again, or use a smaller version of the photo.",
  toolErrorMemory: "This photo is too large for this device to hold in memory. Try a smaller version.",
  toolErrorNoSubject: "No clear subject was found. Try a photo with one person or object in focus.",
  toolRetry: "Try again",
  toolErrorTooLarge: "This photo is {size} megapixels; the free cut handles up to {limit}. Resize it and try again.",
  toolChosen: "Photo ready. Press the button to cut it out.",
  toolStartHint: "The free cut runs on your device; the photo is not uploaded.",
  toolSampleLead: "No photo to hand? Try one of these:",
  toolCompareOriginal: "Original",
  toolResultAnnounce: "Cutout ready: {width} × {height} pixels on a transparent background.",
  toolQuoteFree: "Free cut: 0 credits, on this device · Cloud refine: 1 credit per photo, refunded if a job fails",
  toolQuoteVideo: "Cloud video: 4 credits per video, refunded if a job fails",
  toolQuoteObject: "Cloud object removal: 1 credit per photo, refunded if a job fails",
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
