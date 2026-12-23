import { GIFT_PDF_URL } from "./config.js";
import { ART_W, ART_H, clamp, el, escapeHtml, lerp, quadMatrix, smooth } from "./util.js";
import { FALLBACK_CAT, FALLBACK_PAW, FALLBACK_TRAIN } from "./fallbacks.js";

// Each builder receives a Scene (see main.js) and wires up what is special about
// that page: S.art is the layer pinned to the painting (and moves with it),
// S.ui is the layer for words and buttons. S.tap runs on a debounced
// tap-anywhere, S.frame on every animation frame.

/** Artwork pixels -> the particle canvas' 1600×900 grid. */
const fxPoint = (x, y) => [(x / ART_W) * 1600, (y / ART_H) * 900];

/** A fixed quad of the artwork that an element is laid onto, on any screen. */
function layOnQuad(S, node, quad) {
  S.onResize(() => {
    const k = S.app.W / ART_W;
    node.style.transform = quadMatrix(
      node.offsetWidth, node.offsetHeight, quad.map(([x, y]) => [x * k, y * k])
    );
  });
}

/** A sprite image, or its drawn stand-in when the PNG did not load. */
function spriteNode(S, path, fallback, className) {
  const url = S.app.spriteUrl(path);
  return el("div", className, url ? `<img src="${url}" alt="" draggable="false">` : fallback);
}

/** Firelight over the hearth, flickering irregularly. */
function addFirelight(S, x, y) {
  const glow = el("div", "firelight");
  glow.style.setProperty("--x", `${(x / ART_W) * 100}%`);
  glow.style.setProperty("--y", `${(y / ART_H) * 100}%`);
  S.art.append(glow);
  S.onFrame((now) => {
    const f = Math.sin(now * 7.3) * 0.4 + Math.sin(now * 12.7 + 1) * 0.3 + Math.sin(now * 2.1) * 0.3;
    glow.style.opacity = (0.72 + f * 0.2).toFixed(3);
  });
}

/**
 * Camera for the musical opening. Drifts slowly until 0:14, then pushes in on
 * the amber window until 0:28 of the track. A page reached late still gets its
 * own unhurried push-in. The parent, not the clock, turns the page.
 */
function openingCamera(S, { x, y, drift, push }, onProgress) {
  let entered = null;
  S.onFrame((now) => {
    const t = S.app.clock();
    if (entered === null || t < entered) entered = t;
    const slow = smooth(entered, Math.max(14, entered + 8), t);
    const zoom = smooth(Math.max(14, entered), Math.max(28, entered + 12), t);
    const scale = 1.03 + drift * slow + push * zoom;
    S.art.style.transformOrigin = `${x}% ${y}%`;
    S.art.style.transform = `translate(${(Math.sin(now * 0.16) * 0.5).toFixed(3)}%,0) scale(${scale.toFixed(4)})`;
    if (onProgress) onProgress(zoom);
  });
}

// ── 1 · Title ───────────────────────────────────────────────────────────────

function title(S) {
  const { app, data } = S;
  const card = el("div", "title-card");
  const [heading, subtitle] = data.lines;
  card.append(
    el("h1", "", escapeHtml(heading)),
    el("div", "rule", "<span>✦</span>"),
    el("p", "", escapeHtml(subtitle))
  );
  const begin = S.button(data.buttonLabel, "begin", () => {
    begin.disabled = true;
    card.classList.add("begun");
    app.beginStory();
    S.showNext();
    // Brief magical swell over the first bars, then glide into the town.
    S.untilClock(1.4, () => app.goTo(2));
  });
  card.append(begin);
  S.ui.append(card);
  S.art.append(el("div", "moonlight"));
  openingCamera(S, { x: 50, y: 70, drift: 0.08, push: 0 });
  S.mood = { snow: 1 };
}

// ── 2 · The Town ────────────────────────────────────────────────────────────

function town(S) {
  const amber = el("div", "amber town-amber");
  const cool = el("div", "moonlight");
  S.art.append(cool, amber);
  openingCamera(S, { x: 63, y: 40, drift: 0.05, push: 0.4 }, (zoom) => {
    amber.style.opacity = (0.15 + zoom * 0.85).toFixed(3);
    cool.style.opacity = (1 - zoom * 0.6).toFixed(3);
  });
  S.mood = { snow: 1 };
  S.showNext(true);
  S.narrate(S.caption("bottom"), S.data.lines, () => S.showNext());
}

// ── 3 · The Window ──────────────────────────────────────────────────────────

function windowScene(S) {
  const frost = el("div", "frost");
  const amber = el("div", "amber window-amber");
  S.art.append(frost, amber);
  openingCamera(S, { x: 53, y: 54, drift: 0.03, push: 0.32 }, (zoom) => {
    frost.style.opacity = (0.8 * (1 - zoom)).toFixed(3);
    amber.style.opacity = (0.3 + zoom * 0.7).toFixed(3);
  });
  S.mood = { snow: 0.9 };
  S.showNext(true);
  S.narrate(S.caption("bottom"), S.data.lines, () => S.showNext());
}

// ── 4 · The Family ──────────────────────────────────────────────────────────

function family(S) {
  S.kenBurns(46, 78, 0.05);
  addFirelight(S, 555, 540);
  S.mood = { dust: 1, fire: fxPoint(555, 560) };
  S.narrate(S.caption("top"), S.data.lines, () => S.showNext());
}

// ── 5 · The Book ────────────────────────────────────────────────────────────

const BOOK5 = [[880, 317], [1028, 348], [915, 525], [778, 466]];

function book(S) {
  const { app } = S;
  S.kenBurns(67, 57, 0.05);
  addFirelight(S, 485, 385);
  const glow = el("div", "book-glow");
  const swing = el("div", "swing-book", `<div class="swing-page"></div><div class="swing-hinge"><div class="swing-cover"><span>✦</span></div></div>`);
  S.art.append(glow, swing);
  layOnQuad(S, swing, BOOK5);

  S.narrate(S.caption("bottom"), S.data.lines);
  const prompt = el("div", "prompt book-prompt", escapeHtml(S.data.tapPrompt));
  S.ui.append(prompt);
  S.after(2600, () => prompt.classList.add("on"));
  S.mood = { dust: 1, fire: fxPoint(485, 400), twinkle: 3, twinkleArea: [900, 350, 1240, 650] };

  let opened = false;
  S.tap = () => {
    if (opened) return;
    opened = true;
    app.audio.sfx("bookOpen");
    prompt.classList.remove("on");
    S.root.classList.add("opened");
    const [x, y] = fxPoint(900, 425);
    app.fx.burst(x, y, 90, 520);
    S.after(350, () => app.fx.burst(x, y, 60, 700));
    S.after(1150, () => app.goTo(6));
  };
}

// ── 6 · The Letters ─────────────────────────────────────────────────────────

const KLAUS6 = [
  [735, 325], [768, 324], [800, 350], [845, 338], [864, 380], [864, 440], [918, 500], [932, 566],
  [990, 562], [1008, 600], [1000, 640], [906, 642], [890, 618], [840, 624], [760, 612], [748, 540],
  [734, 470], [742, 430], [728, 390],
];
// Lazy starting spots (percent of the stage), upper half only.
const DRIFT6 = [[70, 34], [22, 13], [88, 24], [36, 9], [9, 30], [57, 12]];

function letters(S) {
  const { app, data } = S;
  S.kenBurns(52, 85, 0.02);
  S.art.append(el("div", "dim"), el("div", "page-light"));

  const klaus = S.cutout(KLAUS6, "klaus-reach");
  const paw = spriteNode(S, app.sprites.CAT, FALLBACK_PAW, "paw");
  S.art.append(klaus, paw);

  const [whoosh, quick, hooray] = data.beats;
  const caption = S.caption("left");
  S.narrate(caption, [whoosh, quick]);

  const n = data.sequence.length;
  const tiles = data.sequence.map((char, i) => {
    const node = el("div", "letter", `<i></i><b>${escapeHtml(char)}</b>`);
    S.ui.append(node);
    const off = i - (n - 1) / 2;
    return {
      node, x: 52, y: 80, scale: 0.1, caught: false,
      home: [50 + off * 12.2, 13 + 1.25 * off * off],
      drift: DRIFT6[i % DRIFT6.length],
    };
  });

  let caught = 0;
  let swatAt = null; // scene time at which the A sets off to tease Klaus
  let hit = false;
  let hitAt = 0;
  S.mood = { dust: 1, twinkle: 2.5, twinkleArea: [560, 560, 1080, 800] };
  app.fx.burst(...fxPoint(700, 640), 50, 420);

  S.onFrame((now, dt, age) => {
    tiles.forEach((tile, i) => {
      let tx, ty, ts = 1, rot = 0;
      if (tile.caught) {
        [tx, ty] = tile.home;
        ty += Math.sin(now * 1.2 + i * 0.7) * 0.5;
      } else {
        tx = tile.drift[0] + Math.sin(now * 0.45 + i * 2.1) * 4;
        ty = tile.drift[1] + Math.sin(now * 0.62 + i * 1.7) * 3.5;
        ts = 0.78;
        rot = Math.sin(now * 0.5 + i) * 14;
      }

      if (i === 0 && swatAt !== null) {
        const go = age - swatAt;
        if (go < 1.3) {
          // Float over Archer's head and down to within reach of Klaus.
          const p = smooth(0, 1.3, go);
          const q = 1 - p;
          tx = q * q * tile.home[0] + 2 * q * p * 50 + p * p * 50.5;
          ty = q * q * tile.home[1] + 2 * q * p * 8 + p * p * 40;
          ts = lerp(1, 0.72, p);
          tile.x = tx;
          tile.y = ty;
        } else {
          if (!hit) {
            hit = true;
            hitAt = age;
            app.audio.sfx("brassWobble");
            app.fx.burst(tile.x * 16, tile.y * 9, 26, 260);
          }
          const s = age - hitAt;
          rot = Math.sin(s * 15) * 30 * Math.exp(-s * 1.25);
        }
      }

      const follow = clamp(dt * (tile.caught ? 6 : 2.4));
      tile.x += (tx - tile.x) * follow;
      tile.y += (ty - tile.y) * follow;
      tile.scale += (ts - tile.scale) * follow;
      tile.node.style.transform =
        `translate(${((tile.x / 100) * app.W).toFixed(1)}px,${((tile.y / 100) * app.H).toFixed(1)}px) ` +
        `translate(-50%,-50%) rotate(${rot.toFixed(2)}deg) scale(${tile.scale.toFixed(3)})`;
    });
  });

  S.tap = (x, y) => {
    if (caught >= n) {
      app.audio.sfx("sparkle");
      app.fx.burst(x, y, 14, 200);
      return;
    }
    const tile = tiles[caught];
    tile.caught = true;
    tile.node.classList.add("caught");
    app.audio.sfx("chime", caught);
    app.fx.burst(tile.x * 16, tile.y * 9, 22, 240);
    caught++;
    if (caught < n) return;

    S.after(500, () => {
      S.root.classList.add("complete");
      S.narrate(caption, [hooray], null, "name-line");
      tiles.forEach((t, i) => S.after(i * 90, () => app.fx.burst(t.home[0] * 16, t.home[1] * 9, 16, 220)));
    });
    S.after(2300, () => { swatAt = S.age; });
    S.after(3200, () => S.root.classList.add("swat"));
    S.after(5300, () => S.showNext());
  };
}

// ── 7 · The Words Wake Up ───────────────────────────────────────────────────

// Glass of the top three window rows; the moon only shows through these, so it
// sits behind the glazing bars and stays within y ≤ 55%.
const PANES7 = (() => {
  const cols = [[86, 152], [161, 224], [232, 293]];
  // [top at x=86, top at x=293, bottom at x=86, bottom at x=293]
  const rows = [[109, 135, 205, 219], [212, 226, 300, 306], [317, 321, 404, 402]];
  const at = (a, b, x) => lerp(a, b, (x - 86) / 207).toFixed(1);
  return rows.flatMap(([t0, t1, b0, b1]) =>
    cols.map(([l, r]) => `${l},${at(t0, t1, l)} ${r},${at(t0, t1, r)} ${r},${at(b0, b1, r)} ${l},${at(b0, b1, l)}`)
  );
})();

const TREE7 = [
  [1005, 548], [1040, 520], [1100, 440], [1168, 400], [1240, 440], [1300, 500], [1332, 548], [1300, 570],
  [1235, 588], [1278, 626], [1262, 645], [1168, 653], [1075, 646], [1057, 628], [1102, 592], [1050, 578],
];

function words(S) {
  const { app, data } = S;
  S.kenBurns(50, 60, 0.012);
  addFirelight(S, 555, 545);

  const moonUrl = app.spriteUrl(app.sprites.MOON);
  const moon = el("div", "moon", `<svg viewBox="0 0 ${ART_W} ${ART_H}" preserveAspectRatio="none" aria-hidden="true">
    <defs><clipPath id="panes7">${PANES7.map((p) => `<polygon points="${p}"/>`).join("")}</clipPath>
    <clipPath id="disc7"><circle cx="190" cy="212" r="82"/></clipPath>
    <radialGradient id="silver7"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#C9D3E2"/></radialGradient>
    <radialGradient id="halo7"><stop offset=".35" stop-color="#DCE8FF" stop-opacity=".75"/><stop offset="1" stop-color="#DCE8FF" stop-opacity="0"/></radialGradient></defs>
    <g clip-path="url(#panes7)"><g class="moon-rise"><circle cx="190" cy="212" r="165" fill="url(#halo7)"/>
    <circle cx="190" cy="212" r="82" fill="url(#silver7)"/>${
      // The PNG's disc is 71% of its width; the disc clip drops its painted halo.
      moonUrl ? `<image href="${moonUrl}" x="74.5" y="97" width="230" height="230" clip-path="url(#disc7)"/>` : ""
    }</g></g></svg>`);
  const moonbeam = el("div", "moonbeam");
  const track = el("div", "track");
  const train = spriteNode(S, app.sprites.TRAIN, FALLBACK_TRAIN, "runner train");
  const cat = spriteNode(S, app.sprites.CAT, FALLBACK_CAT, "runner cat");
  // A copy of the painted tree foot, so runners can pass behind it.
  const treeFoot = S.cutout(TREE7, "tree-foot");
  track.append(train, cat, treeFoot);
  S.art.append(moonbeam, moon, track);

  data.words.forEach((w, i) => {
    if (i === 2) return; // the cat shares the train's zone
    const box = el("div", "zone", i === 0 ? "Window zone" : "Tree base loop zone");
    const { x, y } = w.zone;
    box.style.cssText = `left:${x[0]}%;top:${y[0]}%;width:${x[1] - x[0]}%;height:${y[1] - y[0]}%`;
    S.ui.append(box);
  });

  const card = S.caption("center");
  S.narrate(card, data.openingLines);
  S.mood = { dust: 1, fire: fxPoint(555, 565), twinkle: 1.5, twinkleArea: [620, 760, 780, 860] };

  let shown = -1; // word on the card
  let awake = 0; // words already brought to life
  let pending = 0; // timer that will bring up the next word

  function showWord(i) {
    shown = i;
    card.replaceChildren(el("div", "word", escapeHtml(data.words[i].word)), el("div", "word-caption"));
  }
  pending = S.after(5200, () => showWord(0));

  // Runners: `phase` goes round the tree; sin > 0 is the near side.
  const runners = [
    { node: train, on: false, width: 18, aspect: 900 / 262, cy: 82, rx: 12, ry: 4.4, lag: 0, hop: 0 },
    { node: cat, on: false, width: 9.5, aspect: 820 / 625, cy: 81.6, rx: 13.5, ry: 2.9, lag: 1.5, hop: 1.3 },
  ];
  let phase = 0.4;
  let puffIn = 0;

  S.onFrame((now, dt) => {
    if (!runners[0].on) return;
    phase += dt * 0.95;
    runners.forEach((r, i) => {
      if (!r.on) return;
      r.age = (r.age || 0) + dt;
      const a = phase - r.lag;
      const near = Math.sin(a);
      const facing = clamp(near * 3, -1, 1);
      const depth = lerp(0.82, 1, (near + 1) / 2);
      const hop = r.hop * Math.abs(Math.sin(now * 6));
      let x = 73.5 - r.rx * Math.cos(a);
      let y = r.cy + r.ry * near - hop;
      let size = depth;
      if (i === 1) {
        // Leap in from the middle of the rug, then settle into the chase.
        const p = smooth(0, 0.9, r.age);
        x = lerp(58, x, p);
        y = lerp(83, y, p) - Math.sin(p * Math.PI) * 1.2;
        size = depth * lerp(0.4, 1, p);
      }
      const tilt = i === 0 ? Math.sin(now * 13) * 0.5 : Math.sin(now * 6) * 5;
      r.node.style.zIndex = near > 0 ? 3 + i : 1;
      r.node.style.transform =
        `translate(${((x / 100) * app.W).toFixed(1)}px,${((y / 100) * app.H).toFixed(1)}px) translate(-50%,-50%) ` +
        `scale(${(facing * size).toFixed(3)},${size.toFixed(3)}) rotate(${tilt.toFixed(2)}deg)`;

      if (i === 0) {
        puffIn -= dt;
        if (puffIn <= 0) {
          puffIn = 0.3;
          const w = r.width * depth;
          const h = (w / r.aspect) * (16 / 9);
          app.fx.steam((x + 0.37 * w * facing) * 16, (y - h * 0.48) * 9, Math.sign(facing));
        }
      }
    });
  });

  const wake = {
    MOON() {
      S.root.classList.add("moon-on");
      app.audio.sfx("moon");
      S.after(900, () => app.fx.burst(...fxPoint(190, 212), 24, 200));
    },
    TRAIN() {
      runners[0].on = true;
      train.classList.add("on");
      app.audio.sfx("whistle");
      let beat = 0;
      S.every(290, () => {
        // Chug clearly at first, then settle beneath the reading voice.
        app.audio.sfx("chug", (beat % 4 === 0 ? 0.13 : 0.08) * (beat < 18 ? 1 : 0.35));
        beat++;
      });
    },
    CAT() {
      runners[1].on = true;
      cat.classList.add("on");
      app.audio.sfx("meow");
    },
  };

  S.tap = (tapX, tapY) => {
    if (awake >= data.words.length) {
      app.audio.sfx("sparkle");
      app.fx.burst(tapX, tapY, 14, 200);
      return;
    }
    S.cancel(pending);
    const i = awake++;
    const { word, caption } = data.words[i];
    if (shown !== i) showWord(i);
    card.firstChild.classList.add("awake");
    card.lastChild.textContent = caption.slice(caption.indexOf("—") + 1).trim();
    card.lastChild.classList.add("on");
    app.fx.burst(880, 170, 34, 340);
    wake[word]();
    // Leave time to read the caption aloud. An eager tap can still skip ahead.
    pending = S.after(4400, () => {
      if (awake < data.words.length) {
        showWord(awake);
      } else {
        S.narrate(card, [data.closingLine], () => S.showNext());
      }
    });
  };
}

// ── 8 · The Present ─────────────────────────────────────────────────────────

const GIFT8 = [
  [658, 428], [745, 412], [700, 398], [752, 385], [752, 345], [800, 336], [845, 385], [900, 340], [948, 342],
  [945, 395], [962, 408], [1030, 430], [1022, 626], [846, 700], [664, 630],
];

function present(S) {
  const { app, data } = S;
  S.kenBurns(63, 68, 0.05);
  addFirelight(S, 340, 285);
  const gift = S.cutout(GIFT8, "gift");
  const rays = el("div", "gift-rays");
  const ribbon = el("div", "ribbon", `<svg viewBox="0 0 ${ART_W} ${ART_H}" preserveAspectRatio="none" aria-hidden="true">
    <g fill="none" stroke="#F5C469" stroke-width="22" stroke-linecap="round">
    <path class="r1" d="M845 405Q760 310 752 385Q770 425 845 405"/><path class="r2" d="M845 405Q930 310 948 375Q930 425 845 405"/>
    <path class="r3" d="M755 450Q735 550 752 650"/><path class="r4" d="M945 450Q965 550 938 650"/></g></svg>`);
  S.art.append(rays, gift, ribbon, el("div", "gift-flash"));

  const panel = S.caption("low-left");
  S.narrate(panel, data.lines);
  const open = S.button(data.buttonLabel, "open-gift", () => app.tapFromButton());
  S.ui.append(open);
  S.mood = { dust: 1, fire: fxPoint(340, 310), twinkle: 5, twinkleArea: [760, 380, 1260, 800] };

  let opened = false;
  S.tap = () => {
    if (opened) return;
    opened = true;
    open.disabled = true;
    app.audio.sfx("unwrap");
    S.root.classList.add("opened");
    const [x, y] = fxPoint(845, 530);
    S.after(450, () => {
      app.fx.paper(x, y, 400, 280, 80);
      app.fx.burst(x, y, 90, 560);
    });
    S.after(900, () => app.fx.burst(x, y, 70, 760));
    S.after(1700, () => app.goTo(9));
  };
}

// ── 9 · The Note ────────────────────────────────────────────────────────────

const BOOK9 = [[200, 372], [432, 334], [627, 560], [360, 628]];
const PANES9 = [125, 247, 362].flatMap((x, i) => {
  const w = [108, 103, 98][i];
  return [[x, 0, w, 70], [x, 92, w, 134], [x, 236, w, i === 2 ? 95 : 112]];
}).map(([x, y, w, h]) => [...fxPoint(x, y), ...fxPoint(w, h)]);

function note(S) {
  const { app, data } = S;
  const { gift } = app.manifest;
  S.kenBurns(30, 65, 0.02);

  const coverUrl = app.spriteUrl(data.bookCoverSprite);
  const cover = el("div", "gift-book" + (coverUrl ? "" : " plain"),
    (coverUrl ? `<img src="${coverUrl}" alt="" draggable="false">` : "") +
    `<div class="book-title">${escapeHtml(gift.title)}</div>`);
  S.art.append(el("div", "gift-book-glow"), cover);
  layOnQuad(S, cover, BOOK9);

  const bold = (s) => escapeHtml(s).split(escapeHtml(gift.title)).join(`<strong>${escapeHtml(gift.title)}</strong>`);
  const paper = el("article", "stationery", data.note.map((p) => `<p>${bold(p)}</p>`).join(""));
  const actions = el("div", "actions");
  const link = el("a", "btn open-book", escapeHtml(data.buttonLabel));
  link.href = gift.hostedPdfUrl || GIFT_PDF_URL;
  link.target = "_blank";
  link.rel = "noopener";
  actions.append(link, S.button(data.secondaryLabel, "again", () => app.restart()));
  paper.append(actions);
  S.ui.append(paper);
  S.mood = { snow: 0.8, snowClip: PANES9, dust: 0.35 };
}

export const BUILDERS = {
  1: title, 2: town, 3: windowScene, 4: family, 5: book, 6: letters, 7: words, 8: present, 9: note,
};
