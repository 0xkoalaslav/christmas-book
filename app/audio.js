import { rand } from "./util.js";

const CHIME_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]; // C5 D5 E5 G5 A5 C6

function dataUriToArrayBuffer(uri) {
  const bin = atob(uri.slice(uri.indexOf(",") + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/**
 * Everything audible: the bgm.mp3 track (whose clock drives the opening), the
 * synthesized room ambience, and the synthesized sound effects. All of it runs
 * through one master gain, which is what the mute button controls.
 */
export class AudioEngine {
  constructor(musicUrl, musicDuration) {
    this.musicUrl = musicUrl;
    this.duration = musicDuration || 40;
    this.ctx = null;
    this.muted = false;
    this.playing = false;
    this.mode = "element"; // "element" | "buffer" | "silent"
    this.loops = 0;
    this.lastTime = 0;
    this.level = 0.6;
    this.ambientName = null;
    this.ambientStop = null;

    // Created up front so the track is already buffering at the title card.
    this.track = null;
    if (musicUrl) {
      this.track = new Audio();
      this.track.preload = "auto";
      this.track.loop = true;
      this.track.setAttribute("playsinline", "");
      // Blob URLs seek and loop more reliably than data: URIs in Safari.
      this.track.src = musicUrl.startsWith("data:")
        ? URL.createObjectURL(new Blob([dataUriToArrayBuffer(musicUrl)], { type: "audio/mpeg" }))
        : musicUrl;
    }
  }

  /** Must be called from inside a click / keydown handler (iOS rule). */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try {
        this.ctx = new Ctx();
      } catch (err) {
        console.warn("No audio context:", err);
        return;
      }
      this.buildGraph();
    }
    this.wake();
  }

  wake() {
    if (this.ctx && this.ctx.state !== "running" && this.ctx.state !== "closed") {
      this.ctx.resume().catch(() => {});
    }
  }

  buildGraph() {
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(c.destination);

    this.musicBus = c.createGain();
    this.musicBus.gain.value = this.level;
    this.musicBus.connect(this.master);

    this.ambientBus = c.createGain();
    this.ambientBus.connect(this.master);

    this.sfxBus = c.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);

    // Three seconds of pink noise feeds wind, fire, steam and paper.
    const len = c.sampleRate * 3;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }

    // Small warm room so the bells ring instead of beeping.
    const rl = Math.floor(c.sampleRate * 1.8);
    const impulse = c.createBuffer(2, rl, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const r = impulse.getChannelData(ch);
      for (let i = 0; i < rl; i++) r[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3);
    }
    const reverb = c.createConvolver();
    reverb.buffer = impulse;
    const wet = c.createGain();
    wet.gain.value = 0.22;
    this.sfxBus.connect(reverb);
    reverb.connect(wet);
    wet.connect(this.master);

    if (this.track) {
      // iOS ignores element.volume, so the level has to live in a gain node.
      try {
        c.createMediaElementSource(this.track).connect(this.musicBus);
        this.routed = true;
        this.track.volume = 1; // the gain node takes over
      } catch (err) {
        this.routed = false;
      }
    }
  }

  // ── Music and the animation clock ─────────────────────────────────────────

  /** Start the track from 0. Call from the "Begin the story" click. */
  startMusic() {
    this.playing = true;
    this.loops = 0;
    this.lastTime = 0;
    this.wallStart = performance.now();
    const run = (this.runId = (this.runId || 0) + 1);

    if (!this.ctx || !this.track) {
      this.mode = "silent";
      return;
    }
    if (this.mode === "buffer" && this.buffer) {
      this.playBuffer();
      return;
    }
    this.mode = "element";
    this.track.muted = this.muted;
    if (!this.routed) this.track.volume = this.level;
    try {
      this.track.currentTime = 0;
    } catch (err) { /* not seekable yet: it is at 0 anyway */ }
    const started = this.track.play();
    if (started && started.catch) {
      started.catch((err) => {
        if (run !== this.runId || !this.playing || err.name === "AbortError") return;
        this.decodeMusic(run);
      });
    }
    // Never let a stalled download freeze the opening.
    setTimeout(() => {
      if (run === this.runId && this.playing && this.mode === "element" && this.track.currentTime === 0) {
        this.decodeMusic(run);
      }
    }, 4000);
  }

  /** Plan B when the media element is refused: decode the mp3 ourselves. */
  async decodeMusic(run) {
    this.mode = "silent"; // wall clock keeps the pictures moving meanwhile
    this.track.pause();
    try {
      const data = this.musicUrl.startsWith("data:")
        ? dataUriToArrayBuffer(this.musicUrl)
        : await (await fetch(this.musicUrl)).arrayBuffer();
      const buffer = await new Promise((ok, no) => this.ctx.decodeAudioData(data, ok, no));
      if (run !== this.runId || !this.playing) return;
      this.buffer = buffer;
      this.duration = buffer.duration;
      this.playBuffer();
    } catch (err) {
      console.warn("Background music unavailable, continuing without it:", err);
    }
  }

  playBuffer() {
    // Join at the point the wall clock has reached, so the pictures never jump.
    const elapsed = (performance.now() - this.wallStart) / 1000;
    this.stopBuffer();
    this.mode = "buffer";
    this.source = this.ctx.createBufferSource();
    this.source.buffer = this.buffer;
    this.source.loop = true;
    this.source.connect(this.musicBus);
    this.source.start(0, elapsed % this.duration);
    this.bufferStart = this.ctx.currentTime - elapsed;
  }

  stopBuffer() {
    if (!this.source) return;
    try { this.source.stop(); } catch (err) { /* already stopped */ }
    this.source = null;
  }

  stopMusic() {
    this.playing = false;
    this.stopBuffer();
    if (this.track) {
      this.track.pause();
      try { this.track.currentTime = 0; } catch (err) { /* not loaded */ }
    }
  }

  /** Seconds of music heard since Begin; keeps counting up across loops. */
  musicTime() {
    if (!this.playing) return 0;
    if (this.mode === "buffer") return this.ctx.currentTime - this.bufferStart;
    if (this.mode === "silent") return (performance.now() - this.wallStart) / 1000;
    const now = this.track.currentTime;
    if (now < this.lastTime - 5) this.loops++;
    this.lastTime = now;
    const length = Number.isFinite(this.track.duration) ? this.track.duration : this.duration;
    return this.loops * length + now;
  }

  setMusicLevel(level, seconds = 2.5) {
    if (level === this.level) return;
    this.level = level;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(level, this.ctx.currentTime, seconds / 3);
    if (this.track && !this.routed) this.track.volume = level;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.track) this.track.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.04);
  }

  setHidden(hidden) {
    if (!this.ctx) return;
    if (hidden) {
      if (this.track) this.track.pause();
      this.ctx.suspend().catch(() => {});
    } else {
      this.wake();
      if (this.playing && this.mode === "element") this.track.play().catch(() => {});
    }
  }

  // ── Ambience ──────────────────────────────────────────────────────────────

  /** @param {"wind"|"fire"|null} name */
  setAmbient(name) {
    if (!this.ctx || name === this.ambientName) return;
    if (this.ambientStop) this.ambientStop();
    this.ambientStop = null;
    this.ambientName = name;
    if (!name) return;

    const c = this.ctx;
    const out = c.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, c.currentTime, 0.9);
    out.connect(this.ambientBus);

    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = c.createBiquadFilter();
    const level = c.createGain();
    src.connect(filter).connect(level).connect(out);
    let lfo = null;
    let timer = 0;

    if (name === "wind") {
      filter.type = "bandpass";
      filter.frequency.value = 420;
      filter.Q.value = 0.8;
      level.gain.value = 0.09;
      lfo = c.createOscillator();
      lfo.frequency.value = 0.11;
      const depth = c.createGain();
      depth.gain.value = 170;
      lfo.connect(depth).connect(filter.frequency);
      lfo.start();
    } else {
      filter.type = "lowpass";
      filter.frequency.value = 260;
      level.gain.value = 0.13;
      timer = setInterval(() => {
        if (c.state === "running" && Math.random() < 0.55) this.crackle(out);
      }, 170);
    }
    src.start();

    this.ambientStop = () => {
      clearInterval(timer);
      out.gain.cancelScheduledValues(c.currentTime);
      out.gain.setTargetAtTime(0, c.currentTime, 0.5);
      src.stop(c.currentTime + 3);
      if (lfo) lfo.stop(c.currentTime + 3);
      setTimeout(() => out.disconnect(), 3500);
    };
  }

  crackle(out) {
    this.puff({ at: rand(0, 0.12), dur: rand(0.012, 0.045), type: "bandpass", freq: rand(1400, 4200), q: 1.5, gain: rand(0.03, 0.16), out });
  }

  // ── Synth building blocks ─────────────────────────────────────────────────

  /** One enveloped oscillator. `to` glides the pitch over the note. */
  tone({ freq, to = 0, at = 0, dur = 0.5, type = "sine", gain = 0.2, attack = 0.005, out = this.sfxBus, wobble = 0 }) {
    const c = this.ctx;
    const t = c.currentTime + at;
    const osc = c.createOscillator();
    const env = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.02));
    osc.connect(env).connect(out);
    if (wobble) {
      const lfo = c.createOscillator();
      const depth = c.createGain();
      lfo.frequency.value = 6.5;
      depth.gain.setValueAtTime(wobble, t);
      depth.gain.linearRampToValueAtTime(0, t + dur);
      lfo.connect(depth).connect(osc.detune);
      lfo.start(t);
      lfo.stop(t + dur + 0.05);
    }
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** One enveloped burst of filtered noise. */
  puff({ at = 0, dur = 0.1, type = "highpass", freq = 2000, q = 0.7, gain = 0.2, attack = 0.004, out = this.sfxBus }) {
    const c = this.ctx;
    const t = c.currentTime + at;
    const src = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const env = c.createGain();
    src.buffer = this.noise;
    src.loop = true;
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
    src.connect(filter).connect(env).connect(out);
    src.start(t, rand(0, 2));
    src.stop(t + dur + 0.05);
  }

  /** Celesta-like struck bar. */
  celesta(freq, at = 0, gain = 0.22, dur = 1.5) {
    this.tone({ freq, at, dur, gain });
    this.tone({ freq: freq * 2, at, dur: dur * 0.6, gain: gain * 0.35 });
    this.tone({ freq: freq * 4.02, at, dur: dur * 0.25, gain: gain * 0.18 });
  }

  // ── Sound effects ─────────────────────────────────────────────────────────

  /** Play a named effect; silently does nothing before audio is unlocked. */
  sfx(name, arg) {
    if (!this.ctx) return;
    this.wake();
    this[`sfx_${name}`](arg);
  }

  sfx_sparkle() {
    this.celesta(1568, 0, 0.05, 0.5);
    this.celesta(2093, 0.07, 0.04, 0.5);
  }

  sfx_bookOpen() {
    const scale = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
    for (let i = 0; i < 16; i++) {
      const f = 261.63 * scale[i % 5] * Math.pow(2, Math.floor(i / 5));
      this.celesta(f, i * 0.055, 0.1 + i * 0.004, 1.3);
    }
    this.puff({ dur: 0.35, type: "bandpass", freq: 1200, gain: 0.08, attack: 0.1 });
  }

  sfx_chime(i) {
    this.celesta(CHIME_NOTES[i], 0, 0.3, 1.8);
    if (i === CHIME_NOTES.length - 1) {
      [1046.5, 1318.5, 1568, 2093, 2637].forEach((f, n) => this.celesta(f, 0.18 + n * 0.09, 0.11, 1.8));
    }
  }

  sfx_brassWobble() {
    [[1, 0.2], [2.02, 0.09], [2.98, 0.06], [4.1, 0.03]].forEach(([ratio, gain]) =>
      this.tone({ freq: 523.25 * ratio, dur: 2.2, gain, wobble: 38 })
    );
    this.puff({ dur: 0.08, type: "lowpass", freq: 700, gain: 0.2 });
  }

  sfx_moon() {
    [[659.25, 0], [987.77, 0.22], [1318.5, 0.44]].forEach(([f, at]) => {
      this.tone({ freq: f, at, dur: 3, gain: 0.14 });
      this.tone({ freq: f * 2.76, at, dur: 1.4, gain: 0.035 });
      this.tone({ freq: f * 5.4, at, dur: 0.6, gain: 0.012 });
    });
  }

  sfx_whistle() {
    [[0, 0.32], [0.45, 0.85]].forEach(([at, dur]) => {
      this.tone({ freq: 466.16, to: 455, at, dur, type: "triangle", gain: 0.13, attack: 0.06 });
      this.tone({ freq: 587.33, to: 574, at, dur, type: "triangle", gain: 0.11, attack: 0.06 });
      this.puff({ at, dur, type: "bandpass", freq: 1800, gain: 0.035, attack: 0.05 });
    });
  }

  sfx_chug(gain = 0.12) {
    this.puff({ dur: 0.13, type: "bandpass", freq: 520, q: 0.9, gain, attack: 0.012 });
  }

  sfx_meow() {
    const c = this.ctx;
    this.tone({ freq: 620, to: 1150, dur: 0.14, type: "triangle", gain: 0.12, attack: 0.02 });
    const mouth = c.createBiquadFilter();
    mouth.type = "bandpass";
    mouth.Q.value = 2.2;
    const t = c.currentTime + 0.2;
    mouth.frequency.setValueAtTime(900, t);
    mouth.frequency.linearRampToValueAtTime(2100, t + 0.2);
    mouth.frequency.linearRampToValueAtTime(1000, t + 0.55);
    mouth.connect(this.sfxBus);
    this.tone({ freq: 520, to: 830, at: 0.2, dur: 0.3, type: "sawtooth", gain: 0.2, attack: 0.05, out: mouth });
    this.tone({ freq: 830, to: 560, at: 0.4, dur: 0.32, type: "sawtooth", gain: 0.17, attack: 0.08, out: mouth });
  }

  sfx_unwrap() {
    for (let i = 0; i < 11; i++) {
      this.puff({ at: i * 0.075 + rand(0, 0.04), dur: rand(0.05, 0.13), type: "highpass", freq: rand(2200, 5200), gain: rand(0.06, 0.15) });
    }
    // C major 9th, rolled upward: C G C E G B D
    [130.81, 196, 261.63, 329.63, 392, 493.88, 587.33].forEach((f, i) => {
      this.tone({ freq: f, at: 0.75 + i * 0.07, dur: 4.2, type: "triangle", gain: 0.075, attack: 0.12 });
      this.celesta(f * 2, 0.75 + i * 0.07, 0.065, 2.6);
    });
  }
}
