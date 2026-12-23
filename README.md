# Archer and the Glowing Book — Handoff Repo (v2)

A digital, interactive animated Christmas storybook card from **Uncle Stefan** to his 3-year-old nephew, **Archer**. Designed to be read aloud by a parent with Archer on their lap, culminating in the reveal of his real Christmas present: a PDF book titled ***Little Readers, Big Steps***.

---

## Repo Map

```text
archer-glowing-book/
├── README.md                          # Project overview, 2-agent CLI contract & build modes
├── CLAUDE.md                          # Auto-loaded session rules for Claude Code
├── docs/
│   ├── story-script.md                # Locked 9-scene script, refrain & character bible
│   ├── ux-and-interactions.md         # Toddler-proof UX, tap mechanics, audio & dev scrubber
│   └── image-prompts.md               # Style bible, reference sheets, spatial layout & prompts
├── prompts/
│   ├── master-build-prompt.md         # Full build specification for Claude Code
│   └── antigravity-handoff-prompt.md  # Staged generation prompt for Gemini Antigravity CLI
├── artifact/
│   └── manifest.json                  # Machine-readable source of truth (copy, paths, status)
└── assets/
    ├── refs/                          # Step 0 reference sheets (character & living room anchor)
    ├── scenes/                        # 9 scene backdrops (scene-01-title.png ... scene-09-note.png)
    ├── sprites/                       # Transparent overlays (moon, train, Klaus, book cover)
    └── pdf/                           # Place Little_Readers_Big_Steps.pdf here
```

---

## Run, Check & Share

```bash
python3 -m http.server 8000                  # then open http://localhost:8000/
                                             # creator tools: http://localhost:8000/?dev=1
node scripts/bundle-artifact.mjs --pdf-url=https://…   # → dist/archer-card-artifact.html
```

- **App:** `index.html` + `app/` (plain ES modules, no build step). `config.js` holds `GIFT_PDF_URL`; `scenes.js` has one function per page; `main.js` runs pages, taps and the music clock; `audio.js`, `fx.js` and `fallbacks.js` hold sound, particles and the drawn stand-ins. Story copy comes from `artifact/manifest.json`.
- **Dev mode (`?dev=1`):** `1`–`9` jump to a scene, `Space` simulates a tap, `Zones` shows Scene 7's window and tree boxes.
- **Before sending:** the gift PDF must exist at `assets/pdf/Little_Readers_Big_Steps.pdf` (hosted app), or be hosted and passed as `--pdf-url` (single file).

---

## Critical Architecture Rule: Dev Mode vs. Artifact / Distribution Mode

A **Claude Artifact** (or a single-file HTML card emailed/AirDropped to parents) **cannot fetch local relative paths** like `./assets/scenes/scene-01-title.png`. To avoid broken images, this repo separates authoring from packaging:

1. **Local Dev Mode (During CLI Loop):**
   - Claude Code builds the app reading local paths from `artifact/manifest.json` (`assets/scenes/*.png`, `assets/sprites/*.png`, `assets/pdf/Little_Readers_Big_Steps.pdf`) and serves/previews via a local dev server.
   - Any missing image gracefully renders a warm 1940s Technicolor CSS/SVG fallback so the app is runnable from minute one.
2. **Artifact / Shareable Build Mode (Export):**
   - When packaging into a single-file Claude Artifact or standalone HTML card, Claude Code runs a lightweight bundle step that compresses images (WebP/JPEG, ~1600×900, <300KB each) and inlines them as data URIs (or swaps to hosted URLs).
   - **PDF Handling:** Do **not** blindly base64-inline a multi-megabyte PDF into a Claude Artifact. Either link to a hosted URL (configurable via `GIFT_PDF_URL` at the top of the app) or bundle it alongside `index.html` for local/hosted web delivery.

---

## Multi-Agent CLI Workflow (Claude Code + Gemini Antigravity CLI)

### Phase 1 — Visual Anchors First (Antigravity CLI)
Before generating all 9 scenes, generate two reference sheets to prevent character and room-layout drift:
1. `assets/refs/character-sheet.png` (Archer, Mum, Dad, Klaus)
2. `assets/refs/living-room-master.png` (establishes fixed room geometry: Window LEFT, Fireplace CENTER-LEFT, Tree RIGHT)

### Phase 2 — Scene & Sprite Generation (Antigravity CLI)
- Read `docs/image-prompts.md` and `prompts/antigravity-handoff-prompt.md`.
- Generate `assets/scenes/scene-01-title.png` through `scene-09-note.png` (16:9) using the Phase 1 references, obeying the **Scene 7 empty-stage rule** (no static moon, train, or Klaus painted into the background so animated sprites don't duplicate them).
- Generate transparent overlays in `assets/sprites/`.
- Update each scene's `"assetStatus"` in `artifact/manifest.json` from `"pending"` to `"generated"`.

### Phase 3 — Artifact Build & Sync (Claude Code)
- Read `CLAUDE.md`, `artifact/manifest.json`, and `prompts/master-build-prompt.md`.
- Scaffold the interactive app immediately with 1940s CSS/SVG fallbacks and a `?dev=1` scene-scrubber bar for fast testing.
- As Antigravity CLI drops images into `assets/scenes/` and `assets/sprites/`, bind them into the app and verify alignment (especially Scene 6's letter arc and Scene 7's window/tree hitzones).
