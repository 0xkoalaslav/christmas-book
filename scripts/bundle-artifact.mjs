#!/usr/bin/env node
// Builds dist/archer-card-artifact.html: the whole card in one file, with
// nothing left to fetch. No npm packages; images are compressed with ffmpeg,
// or with python3 + Pillow when ffmpeg is not installed.
//
//   node scripts/bundle-artifact.mjs
//   node scripts/bundle-artifact.mjs --pdf-url=https://example.com/book.pdf
//   node scripts/bundle-artifact.mjs --no-audio      (smaller file, no music)

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "dist", "archer-card-artifact.html");
const MAX_SCENE_BYTES = 300 * 1000;
const MAX_TOTAL_BYTES = 15 * 1000 * 1000;
const ENTRY = "app/main.js";

const kb = (n) => `${Math.round(n / 1000)} KB`;
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const dataUri = (mime, bytes) => `data:${mime};base64,${bytes.toString("base64")}`;
const warnings = [];
const warn = (message) => warnings.push(message);

// ── Arguments ───────────────────────────────────────────────────────────────

let pdfUrl = "";
let includeAudio = true;
for (const arg of process.argv.slice(2)) {
  if (arg.startsWith("--pdf-url=")) pdfUrl = arg.slice("--pdf-url=".length);
  else if (arg === "--no-audio") includeAudio = false;
  else fail(`Unknown option: ${arg}`);
}
if (pdfUrl && !/^https:\/\//.test(pdfUrl)) fail("--pdf-url must be an https:// link");

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

// ── Image compression ───────────────────────────────────────────────────────

function works(command, args) {
  try {
    return execFileSync(command, args, { stdio: ["ignore", "pipe", "ignore"] }).toString();
  } catch {
    return "";
  }
}

const PILLOW = `
import sys
from PIL import Image
src, dst, width, quality = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im = Image.open(src)
im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
if im.width > width:
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
im.save(dst, "WEBP", quality=quality, method=6)
`;

const encoder = works("ffmpeg", ["-hide_banner", "-encoders"]).includes("libwebp")
  ? "ffmpeg"
  : works("python3", ["-c", "from PIL import features; print(features.check('webp'))"]).includes("True")
    ? "pillow"
    : fail("Need ffmpeg (with libwebp) or python3 with Pillow to compress the images.");

const temp = mkdtempSync(join(tmpdir(), "archer-card-"));
process.on("exit", () => rmSync(temp, { recursive: true, force: true }));

function encodeWebp(path, width, quality, alpha) {
  const src = join(ROOT, path);
  const dst = join(temp, "out.webp");
  if (encoder === "ffmpeg") {
    execFileSync("ffmpeg", [
      "-v", "error", "-y", "-i", src, "-frames:v", "1",
      "-vf", `scale='min(${width},iw)':-2:flags=lanczos`,
      "-c:v", "libwebp", "-pix_fmt", alpha ? "yuva420p" : "yuv420p",
      "-quality", String(quality), "-compression_level", "6", dst,
    ], { stdio: ["ignore", "ignore", "inherit"] });
  } else {
    execFileSync("python3", ["-c", PILLOW, src, dst, String(width), String(quality)], { stdio: "inherit" });
  }
  return readFileSync(dst);
}

/** Best quality that fits the budget. */
function compress(path, { width, alpha }) {
  for (const quality of [88, 82, 76, 70, 62, 54, 44, 34]) {
    const bytes = encodeWebp(path, width, quality, alpha);
    if (bytes.length < MAX_SCENE_BYTES) {
      console.log(`  ${path}  ${kb(statSync(join(ROOT, path)).size)} → ${kb(bytes.length)} (q${quality})`);
      return dataUri("image/webp", bytes);
    }
  }
  return fail(`${path} will not fit in ${kb(MAX_SCENE_BYTES)}`);
}

// ── JavaScript: flatten the ES modules into one scope ───────────────────────

const IMPORT = /^import\s+\{[^}]*\}\s+from\s+["'](\.\/[^"']+)["'];[ \t]*$/gm;

function collectModules(path, seen = new Map()) {
  if (seen.has(path)) return seen;
  const source = read(path);
  seen.set(path, null); // reserves the slot, so import cycles terminate
  for (const [, target] of source.matchAll(IMPORT)) {
    collectModules(join(dirname(path), target), seen);
  }
  seen.delete(path); // re-insert after its dependencies
  seen.set(path, source.replace(IMPORT, "").replace(/^export\s+(?=const|let|class|function|async)/gm, ""));
  return seen;
}

function flattenJs() {
  const owners = new Map();
  const parts = [];
  for (const [path, code] of collectModules(ENTRY)) {
    if (/^(import|export)\b/m.test(code)) fail(`${path}: unsupported import/export form`);
    for (const [, name] of code.matchAll(/^(?:const|let|class|(?:async )?function)\s+([\w$]+)/gm)) {
      if (owners.has(name)) fail(`"${name}" is declared in both ${owners.get(name)} and ${path}`);
      owners.set(name, path);
    }
    parts.push(`// ${path}\n${code.trim()}`);
  }
  const js = `(() => {\n"use strict";\n${parts.join("\n\n")}\n})();`;
  new vm.Script(js, { filename: "bundle.js" }); // throws on a syntax error
  return js;
}

// ── Build ───────────────────────────────────────────────────────────────────

const manifest = JSON.parse(read("artifact/manifest.json"));
const assets = {};

function addImage(path, options) {
  if (!path || assets[path]) return;
  if (!existsSync(join(ROOT, path))) {
    warn(`${path} is missing; the drawn stand-in will be used.`);
    return;
  }
  assets[path] = compress(path, options);
}

console.log(`Compressing images with ${encoder}:`);
for (const scene of manifest.scenes) {
  addImage(scene.image, { width: 1600, alpha: false });
  (scene.words || []).forEach((w) => addImage(w.sprite, { width: 640, alpha: true }));
  addImage(scene.bookCoverSprite, { width: 640, alpha: true });
  if (scene.video) {
    warn(`Scene ${scene.id}: video left out of the single file; its still is used.`);
    delete scene.video;
  }
}

const js = flattenJs();
const css = read("app/styles.css");
if (/url\(|@import/.test(css)) fail("app/styles.css references an external file");

if (pdfUrl) manifest.gift.hostedPdfUrl = pdfUrl;
const configured = read("app/config.js").match(/GIFT_PDF_URL = "([^"]*)"/);
const giftUrl = manifest.gift.hostedPdfUrl || (configured ? configured[1] : "");
if (!/^https:\/\//.test(giftUrl)) {
  warn(`"Open my book" points at ${giftUrl || "nothing"}, which a single file cannot reach. Re-run with --pdf-url=https://…`);
}

function render() {
  // "<" is escaped so no string in the data can close the script element.
  const bundle = JSON.stringify({ manifest, assets }).replace(/</g, "\\u003c");
  const script = `<script>window.__ARCHER_BUNDLE__=${bundle};</script>\n<script>\n${js.replace(/<\/script/gi, "<\\/script")}\n</script>`;
  const swap = (html, pattern, replacement) => {
    if (!pattern.test(html)) fail(`index.html: nothing matches ${pattern}`);
    return html.replace(pattern, () => replacement);
  };
  let html = read("index.html");
  html = swap(html, /<link rel="stylesheet"[^>]*>/, `<style>\n${css}\n</style>`);
  return swap(html, /<script type="module"[^>]*><\/script>/, script);
}

const music = manifest.backgroundMusic;
if (includeAudio && music && existsSync(join(ROOT, music))) {
  const bytes = readFileSync(join(ROOT, music));
  assets[music] = dataUri("audio/mpeg", bytes);
  console.log(`  ${music}  ${kb(bytes.length)}`);
} else {
  warn("Built without background music.");
}

let html = render();
if (Buffer.byteLength(html) > MAX_TOTAL_BYTES && assets[music]) {
  delete assets[music];
  warn(`Music left out to stay under ${kb(MAX_TOTAL_BYTES)}.`);
  html = render();
}

const size = Buffer.byteLength(html);
if (size > MAX_TOTAL_BYTES) fail(`Output is ${kb(size)}, over the ${kb(MAX_TOTAL_BYTES)} limit`);
// Everything the browser would load by itself must be inline.
const markup = html.replace(/<(script|style)>[\s\S]*?<\/\1>/g, "");
const external = markup.match(/(?:src|href)="(?!data:)[^"]*"/);
if (external) fail(`Output still loads an outside file: ${external[0]}`);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, html);
console.log(`\n✓ dist/archer-card-artifact.html  ${(size / 1e6).toFixed(2)} MB`);
warnings.forEach((w) => console.warn(`! ${w}`));
