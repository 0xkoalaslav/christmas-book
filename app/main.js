import { BUNDLE, MANIFEST_URL, TAP_DEBOUNCE_MS, assetUrl } from "./config.js";
import { artPolygon, el, escapeHtml } from "./util.js";
import { AudioEngine } from "./audio.js";
import { Fx, grainTile } from "./fx.js";
import { fallbackSVG } from "./fallbacks.js";
import { BUILDERS } from "./scenes.js";

const CROSSFADE_MS = 950;
const LAST_SCENE = 9;
const OPENING_LEVEL = 0.6;
const UNDERSCORE_LEVEL = 0.15;

// ── Images: load once, remember, and retry failures on the next visit ───────

const imageCache = new Map(); // path -> { state, promise }

function loadImage(path) {
  const known = imageCache.get(path);
  if (known && known.state !== "failed") return known.promise;
  const entry = { state: "loading" };
  entry.promise = new Promise((resolve) => {
    const url = assetUrl(path);
    const done = (ok) => {
      entry.state = ok ? "ok" : "failed";
      resolve(ok ? url : "");
    };
    if (!url) return done(false);
    const img = new Image();
    entry.img = img; // keeps the decoded picture warm
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = url;
  });
  imageCache.set(path, entry);
  return entry.promise;
}

// ── A page of the book ──────────────────────────────────────────────────────

class Scene {
  constructor(app, data) {
    this.app = app;
    this.data = data;
    this.id = data.id;
    this.age = 0;
    this.mood = {};
    this.timers = new Set();
    this.frames = [];
    this.resizers = [];
    this.nextButton = null;
    this.pendingNarration = null;
    this.tap = () => {
      if (this.pendingNarration) {
        this.finishNarration();
      } else if (this.nextButton && !this.nextButton.classList.contains("dim")) {
        this.app.goTo(this.id + 1);
      }
    };

    this.root = el("section", `scene scene-${data.id}`);
    this.art = el("div", "art");
    this.ui = el("div", "ui");
    this.root.append(this.art, this.ui);
    this.buildBackdrop();
    BUILDERS[data.id](this);
  }

  /** Real painting first (preloaded); drawn stand-in ONLY if an image fails. */
  buildBackdrop() {
    const { data } = this;
    const img = el("img", "backdrop painting");
    img.alt = "";
    img.draggable = false;
    this.art.append(img);

    const showFallback = () => {
      if (!this.art.querySelector(".fallback")) {
        this.art.prepend(el("div", "backdrop fallback", fallbackSVG(data.id)));
      }
    };

    const cached = imageCache.get(data.image);
    this.painting = loadImage(data.image);
    if (cached && cached.state === "ok") {
      img.style.transition = "none";
      img.classList.add("on");
      img.src = assetUrl(data.image);
    } else {
      this.painting.then((url) => {
        if (!url) {
          showFallback();
          return;
        }
        img.onload = () => img.classList.add("on");
        img.onerror = showFallback;
        img.src = url;
      });
    }

    // Scenes 6 and 7 always stay as stills so the overlays line up.
    const videoUrl = data.id === 6 || data.id === 7 ? "" : assetUrl(data.video);
    if (videoUrl) {
      const video = el("video", "backdrop painting video-layer");
      Object.assign(video, {
        muted: true, loop: true, autoplay: true, playsInline: true,
        preload: "auto", poster: assetUrl(data.image),
      });
      video.setAttribute("muted", "");
      video.setAttribute("playsinline", "");
      video.onplaying = () => video.classList.add("on");
      video.onerror = () => video.remove();
      video.src = videoUrl;
      this.art.append(video);
      const started = video.play();
      if (started) started.catch(() => {}); // the still remains underneath
    }
  }

  onFrame(fn) { this.frames.push(fn); }
  onResize(fn) { this.resizers.push(fn); }

  after(ms, fn) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  every(ms, fn) {
    this.timers.add(setInterval(fn, ms)); // clearTimeout also clears intervals
  }

  cancel(id) {
    clearTimeout(id);
    this.timers.delete(id);
  }

  /** Run once when the music clock reaches `seconds`. */
  untilClock(seconds, fn) {
    let done = false;
    this.onFrame(() => {
      if (done || this.left || this.app.clock() < seconds) return;
      done = true;
      fn();
    });
  }

  kenBurns(x, y, amount) {
    this.art.classList.add("ken-burns");
    this.art.style.transformOrigin = `${x}% ${y}%`;
    this.art.style.setProperty("--zoom", String(1 + amount));
  }

  /** A piece of the painting that can move on its own. */
  cutout(points, className) {
    const piece = el("div", `cutout ${className}`);
    const shape = artPolygon(points);
    piece.style.webkitClipPath = shape;
    piece.style.clipPath = shape;
    this.painting.then((url) => {
      if (url) piece.style.backgroundImage = `url("${url}")`;
    });
    return piece;
  }

  button(label, className, onClick) {
    const b = el("button", `btn ${className}`, escapeHtml(label));
    b.type = "button";
    b.addEventListener("click", () => {
      if (!this.left && !this.app.locked()) onClick();
    });
    return b;
  }

  caption(position) {
    const box = el("div", `caption ${position}`);
    this.ui.append(box);
    return box;
  }

  /** Reveal lines word by word at reading pace, then call onDone. */
  narrate(box, lines, onDone = null, extraClass = "") {
    if (this.pendingNarration) this.cancel(this.pendingNarration.timer);
    box.classList.remove("instant");
    let at = 0.25;
    const nodes = lines.map((line) => {
      const p = el("p", `line ${extraClass}`);
      if (line === this.app.manifest.refrain) {
        p.classList.add("refrain");
        p.textContent = line;
        p.style.setProperty("--at", `${at}s`);
        at += 0.9;
      } else {
        line.split(" ").forEach((word, i) => {
          const w = el("span", "w", escapeHtml(word));
          w.style.setProperty("--at", `${at.toFixed(2)}s`);
          at += 0.09;
          p.append(i ? " " : "", w);
        });
        at += 0.3;
      }
      return p;
    });
    box.replaceChildren(...nodes);
    const finish = () => {
      this.pendingNarration = null;
      if (onDone) onDone();
    };
    this.pendingNarration = { box, finish, timer: this.after(at * 1000, finish) };
  }

  finishNarration() {
    const pending = this.pendingNarration;
    if (!pending) return;
    this.cancel(pending.timer);
    pending.box.classList.add("instant");
    pending.finish();
  }

  /** The corner Next button. `dim` shows it quietly while the words still arrive. */
  showNext(dim = false) {
    if (!this.nextButton) {
      this.nextButton = this.button("", "next", () => this.app.goTo(this.id + 1));
      this.nextButton.setAttribute("aria-label", "Next page");
      this.nextButton.innerHTML = `<span>Next</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4l8 8-8 8"/></svg>`;
      this.ui.append(this.nextButton);
    }
    this.nextButton.classList.toggle("dim", dim);
  }

  resize() { this.resizers.forEach((fn) => fn()); }

  frame(now, dt) {
    this.age += dt;
    this.frames.forEach((fn) => fn(now, dt, this.age));
  }

  leave() {
    this.left = true;
    this.timers.forEach((id) => clearTimeout(id));
    this.timers.clear();
    this.root.classList.add("leaving");
  }
}

// ── The app ─────────────────────────────────────────────────────────────────

class App {
  constructor(manifest) {
    this.manifest = manifest;
    this.stage = document.getElementById("stage");
    this.audio = new AudioEngine(
      assetUrl(manifest.backgroundMusic),
      manifest.backgroundMusicMeta && manifest.backgroundMusicMeta.durationSeconds
    );
    this.sprites = {};
    manifest.scenes.find((s) => s.id === 7).words.forEach((w) => { this.sprites[w.word] = w.sprite; });

    this.scene = null;
    this.live = new Set(); // current page plus any still fading out
    this.lockedUntil = 0;
    this.lastTap = -Infinity;
    this.clockValue = 0;
    this.wasInOpening = null; // unknown, so the first frame sets the level

    this.pages = el("div", "pages");
    const canvas = el("canvas", "fx");
    const film = el("div", "film", `<div class="vignette"></div><div class="grain"></div>`);
    film.lastChild.style.backgroundImage = `url("${grainTile()}")`;
    this.muteButton = el("button", "mute", `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="horn" d="M4 9v6h4l5 4V5L8 9z"/><path class="waves" d="M16 9q2.5 3 0 6M18.6 6.5q5 5.5 0 11"/><path class="cross" d="M16.5 9.5l5 5m0-5l-5 5"/></svg>`);
    this.muteButton.type = "button";
    this.muteButton.addEventListener("click", () => this.setMuted(!this.audio.muted));
    this.stage.append(this.pages, canvas, film, this.muteButton);
    this.fx = new Fx(canvas);
    this.setMuted(false);
  }

  async start() {
    this.resize();
    this.listen();
    // Wait for Scene 1's painting to decode before first paint so no placeholder flashes.
    await loadImage(this.manifest.scenes[0].image);
    this.goTo(1);
    this.preload();
    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  async preload() {
    const { scenes } = this.manifest;
    // Warm all scene stills + sprites in parallel so page turns are instant.
    Object.values(this.sprites).forEach(loadImage);
    loadImage(scenes[LAST_SCENE - 1].bookCoverSprite);
    scenes.forEach((s) => {
      loadImage(s.image);
      const vUrl = s.id === 6 || s.id === 7 ? "" : assetUrl(s.video);
      if (vUrl) {
        const v = document.createElement("video");
        v.preload = "auto";
        v.muted = true;
        v.src = vUrl;
      }
    });
  }

  /** URL of a sprite, or "" once it is known to be missing. */
  spriteUrl(path) {
    if (!path) return "";
    const known = imageCache.get(path);
    const missing = known && known.state === "failed";
    loadImage(path); // starts it, or retries a miss ready for the next reading
    return missing ? "" : assetUrl(path);
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  goTo(n) {
    const data = this.manifest.scenes.find((s) => s.id === n);
    if (!data) return;
    const old = this.scene;
    if (old) {
      old.leave();
      setTimeout(() => {
        old.root.remove();
        this.live.delete(old);
      }, CROSSFADE_MS + 100);
    }
    this.lockedUntil = performance.now() + (old ? CROSSFADE_MS * 0.6 : 0);
    const scene = new Scene(this, data);
    this.scene = scene;
    this.live.add(scene);
    this.pages.append(scene.root);
    scene.resize();
    scene.root.getBoundingClientRect(); // commit opacity 0 so the fade runs
    scene.root.classList.add("on");
    this.updateAmbience();
    if (this.onScene) this.onScene(n);
  }

  /** While pages cross-fade, stray taps and double-clicks do nothing. */
  locked() {
    return performance.now() < this.lockedUntil;
  }

  beginStory() {
    this.audio.unlock();
    this.audio.startMusic();
    this.clockValue = 0;
    this.updateAmbience();
  }

  /** "Read again": everything back to how it was at the title card. */
  restart() {
    this.audio.stopMusic();
    this.clockValue = 0;
    this.fx.clear();
    this.goTo(1);
  }

  updateAmbience() {
    const { id } = this.scene;
    this.audio.setAmbient(!this.audio.playing || id === LAST_SCENE ? null : id <= 3 ? "wind" : "fire");
  }

  setMuted(muted) {
    this.audio.setMuted(muted);
    this.muteButton.classList.toggle("off", muted);
    this.muteButton.setAttribute("aria-label", muted ? "Turn sound on" : "Turn sound off");
    this.muteButton.setAttribute("aria-pressed", String(muted));
  }

  // ── Taps ──────────────────────────────────────────────────────────────────

  /** Coordinates are on the 1600×900 particle grid. */
  tapAt(x, y) {
    const now = performance.now();
    if (this.locked() || now - this.lastTap < TAP_DEBOUNCE_MS) return;
    this.lastTap = now;
    this.fx.sparkle(x, y, 34);
    this.scene.tap(x, y);
  }

  tapFromButton() {
    this.tapAt(800, 700);
  }

  listen() {
    // pointerdown, on the whole viewport: a small hand that presses, drags or
    // holds still counts, letterbox bars included.
    window.addEventListener("pointerdown", (e) => {
      if (e.button > 0 || e.target.closest("button, a, .devbar")) return;
      const r = this.stage.getBoundingClientRect();
      this.tapAt(((e.clientX - r.left) / r.width) * 1600, ((e.clientY - r.top) / r.height) * 900);
    });
    // iOS only lets audio resume from a completed touch.
    window.addEventListener("click", () => this.audio.wake());

    const block = (e) => e.preventDefault();
    ["gesturestart", "gesturechange", "touchmove"].forEach((type) =>
      document.addEventListener(type, block, { passive: false })
    );
    ["dblclick", "contextmenu", "selectstart", "dragstart"].forEach((type) =>
      document.addEventListener(type, block)
    );

    window.addEventListener("resize", () => this.resize());
    window.addEventListener("orientationchange", () => setTimeout(() => this.resize(), 300));
    document.addEventListener("visibilitychange", () => this.audio.setHidden(document.hidden));
  }

  resize() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.W = Math.floor(Math.min(vw, (vh * 16) / 9));
    this.H = Math.round((this.W * 9) / 16);
    this.stage.style.width = `${this.W}px`;
    this.stage.style.height = `${this.H}px`;
    // 1rem = 1% of the stage width, so type scales with the artwork.
    document.documentElement.style.fontSize = `${this.W / 100}px`;
    this.fx.resize(this.W, this.H);
    this.live.forEach((s) => s.resize());
  }

  // ── Clock and frame loop ──────────────────────────────────────────────────

  /** Seconds of music since Begin. Smoothed: Safari reports it in steps. */
  clock() {
    return this.clockValue;
  }

  loop(t) {
    const dt = Math.min(0.1, Math.max(0, (t - this.lastFrame) / 1000));
    this.lastFrame = t;
    const now = t / 1000;

    if (this.audio.playing) {
      const heard = this.audio.musicTime();
      const guess = this.clockValue + dt;
      const error = heard - guess;
      this.clockValue = Math.abs(error) > 0.35 ? heard : guess + error * 0.1;
    }

    this.live.forEach((s) => s.frame(now, dt));
    this.fx.setMood(this.scoreMood());
    this.fx.frame(dt, now);
    requestAnimationFrame((next) => this.loop(next));
  }

  /** Lay the beats of the song's first pass over the page's own atmosphere. */
  scoreMood() {
    const { mood, id } = this.scene;
    const s = this.clockValue;
    const inOpening = this.audio.playing && id <= 3 && s < 40;
    if (inOpening !== this.wasInOpening) {
      this.wasInOpening = inOpening;
      this.audio.setMusicLevel(inOpening ? OPENING_LEVEL : UNDERSCORE_LEVEL, inOpening ? 0.3 : 3);
    }
    // 0:28 "treetops glisten" · 0:36 lettering shimmer as the excerpt fades
    this.stage.classList.toggle("shimmer", inOpening && s >= 36);
    if (inOpening && s >= 28 && s < 36) {
      return { ...mood, twinkle: 13, twinkleArea: [60, 60, 1540, 620] };
    }
    return mood;
  }
}

// ── Creator tools (?dev=1) ──────────────────────────────────────────────────

function installDevTools(app) {
  const bar = el("div", "devbar");
  const jump = (n) => {
    if (n === 1) {
      app.restart();
      return;
    }
    app.audio.unlock();
    if (!app.audio.playing) app.beginStory();
    app.goTo(n);
    app.lockedUntil = 0;
  };
  const buttons = [];
  for (let n = 1; n <= LAST_SCENE; n++) {
    const b = el("button", "", String(n));
    b.title = app.manifest.scenes[n - 1].title;
    b.addEventListener("click", () => jump(n));
    buttons.push(b);
    bar.append(b);
  }
  const zones = el("button", "", "Zones");
  zones.title = "Show the Scene 7 window / tree alignment boxes";
  zones.addEventListener("click", () => {
    zones.classList.toggle("on", app.stage.classList.toggle("zones"));
  });
  const readout = el("span", "", "0.0s");
  setInterval(() => { readout.textContent = `♪ ${app.clock().toFixed(1)}s`; }, 200);
  bar.append(zones, readout);
  document.body.append(bar);

  app.onScene = (n) => buttons.forEach((b, i) => b.classList.toggle("on", i + 1 === n));
  window.addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key)) {
      jump(Number(e.key));
    } else if (e.code === "Space") {
      e.preventDefault(); // otherwise Space also presses a focused button
      app.audio.wake();
      app.tapAt(800, 450);
    }
  });
  window.archerCard = app;
}

async function boot() {
  let manifest;
  if (BUNDLE) {
    manifest = BUNDLE.manifest;
  } else {
    const response = await fetch(MANIFEST_URL, { cache: "no-cache" });
    if (!response.ok) throw new Error(`${MANIFEST_URL}: HTTP ${response.status}`);
    manifest = await response.json();
  }
  const app = new App(manifest);
  if (new URLSearchParams(location.search).get("dev") === "1") installDevTools(app);
  app.start();
}

boot().catch((err) => {
  console.error("The storybook could not start:", err);
  document.getElementById("stage").textContent = "The storybook could not be opened. Please reload the page.";
});
