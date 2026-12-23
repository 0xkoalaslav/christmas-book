// ─────────────────────────────────────────────────────────────────────────────
// UNCLE STEFAN: this is the link behind the "Open my book" button.
// Before sending the card, either put the PDF at the path below, or replace the
// whole string with a hosted link (Google Drive / Cloudflare Pages / Netlify),
// e.g. "https://example.com/Little_Readers_Big_Steps.pdf".
// The single-file artifact cannot see files on your disk, so it NEEDS a hosted
// link: change it here, or run
//   node scripts/bundle-artifact.mjs --pdf-url=https://...
// ─────────────────────────────────────────────────────────────────────────────
export const GIFT_PDF_URL = "https://drive.google.com/file/d/1ZcTrXmGie0naftsAZSke1btcUMSCJOn1/view?usp=sharing";

export const MANIFEST_URL = "./artifact/manifest.json";
export const TAP_DEBOUNCE_MS = 350;

// Filled in by scripts/bundle-artifact.mjs; absent during local development.
export const BUNDLE = window.__ARCHER_BUNDLE__ || null;

/** Manifest path -> something loadable (a data URI when bundled). */
export function assetUrl(path) {
  if (!path) return "";
  if (BUNDLE) return BUNDLE.assets[path] || "";
  return "./" + path.replace(/^\.\//, "");
}
