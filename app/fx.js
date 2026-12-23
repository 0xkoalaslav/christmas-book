import { clamp, rand } from "./util.js";

// All particle coordinates are on a fixed 1600×900 grid, whatever the screen.
const GRID_W = 1600;
const GRID_H = 900;
const MAX_PARTICLES = 420;

function dotSprite(rgb) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(0.35, `rgba(${rgb},.55)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function starSprite() {
  const c = dotSprite("247,208,112");
  const g = c.getContext("2d");
  g.fillStyle = "#FFF6D8";
  g.beginPath();
  g.moveTo(32, 0);
  g.quadraticCurveTo(33.5, 30.5, 64, 32);
  g.quadraticCurveTo(33.5, 33.5, 32, 64);
  g.quadraticCurveTo(30.5, 33.5, 0, 32);
  g.quadraticCurveTo(30.5, 30.5, 32, 0);
  g.fill();
  return c;
}

/** One canvas over the artwork: snow, dust motes, embers, sparkles, steam. */
export class Fx {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.sprites = {
      snow: dotSprite("255,255,255"),
      warm: dotSprite("255,196,105"),
      star: starSprite(),
    };
    this.particles = [];
    this.snowLevel = 0;
    this.dustLevel = 0;
    this.twinkleDebt = 0;
    this.emberDebt = 0;
    this.setMood({});
    this.flakes = Array.from({ length: 110 }, () => ({
      x: rand(0, GRID_W), y: rand(0, GRID_H), z: rand(0.35, 1), p: rand(0, 6.3),
    }));
    this.motes = Array.from({ length: 34 }, () => ({
      x: rand(0, GRID_W), y: rand(0, GRID_H), z: rand(0.4, 1), p: rand(0, 6.3),
    }));
  }

  /**
   * snow / dust: 0–1 amount · snowClip: [[x,y,w,h]…] panes to snow inside
   * twinkle: sparkles per second · twinkleArea: [x0,y0,x1,y1]
   * fire: [x,y] ember source
   */
  setMood({ snow = 0, dust = 0, twinkle = 0, twinkleArea = [0, 0, GRID_W, GRID_H * 0.7], fire = null, snowClip = null }) {
    this.mood = { snow, dust, twinkle, twinkleArea, fire, snowClip };
  }

  resize(cssW, cssH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
  }

  clear() {
    this.particles.length = 0;
  }

  add(p) {
    if (this.particles.length < MAX_PARTICLES) {
      this.particles.push({ vx: 0, vy: 0, gravity: 0, drag: 0, grow: 0, age: 0, spin: 0, angle: 0, alpha: 1, ...p });
    }
  }

  sparkle(x, y, size = rand(12, 30)) {
    this.add({ kind: "star", x, y, size, life: rand(0.8, 1.7), vy: rand(-12, 6) });
  }

  /** Golden firework of stars and embers. */
  burst(x, y, count = 60, speed = 420) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const v = speed * rand(0.15, 1);
      this.add({
        kind: Math.random() < 0.45 ? "star" : "warm", x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.2,
        gravity: 160, drag: 1.6, size: rand(8, 30), life: rand(0.8, 2.1),
      });
    }
  }

  /** Little squares of wrapping paper. */
  paper(x, y, w, h, count = 60) {
    for (let i = 0; i < count; i++) {
      this.add({
        kind: "paper", color: Math.random() < 0.7 ? "#B8322A" : "#F5C469",
        x: x + rand(-w, w) / 2, y: y + rand(-h, h) / 2,
        vx: rand(-260, 260), vy: rand(-420, -60),
        gravity: 320, drag: 1.2, size: rand(8, 20), life: rand(0.9, 1.8),
        angle: rand(0, 6), spin: rand(-7, 7),
      });
    }
  }

  steam(x, y, dir) {
    this.add({ kind: "snow", x, y, vx: -dir * rand(10, 30), vy: rand(-46, -26), size: rand(14, 22), grow: 30, life: rand(1, 1.6), alpha: 0.6 });
  }

  frame(dt, now) {
    const { g, mood } = this;
    const k = this.canvas.width / GRID_W;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(k, 0, 0, k, 0, 0);

    const ease = clamp(dt * 1.6);
    this.snowLevel += (mood.snow - this.snowLevel) * ease;
    this.dustLevel += (mood.dust - this.dustLevel) * ease;

    if (this.snowLevel > 0.01) this.drawSnow(dt, now);
    if (this.dustLevel > 0.01) this.drawDust(dt, now);

    this.twinkleDebt += mood.twinkle * dt;
    while (this.twinkleDebt >= 1) {
      this.twinkleDebt--;
      const [x0, y0, x1, y1] = mood.twinkleArea;
      this.sparkle(rand(x0, x1), rand(y0, y1));
    }
    if (mood.fire) {
      this.emberDebt += dt * 3;
      while (this.emberDebt >= 1) {
        this.emberDebt--;
        this.add({
          kind: "warm", x: mood.fire[0] + rand(-45, 45), y: mood.fire[1],
          vx: rand(-14, 14), vy: rand(-95, -45), size: rand(4, 9), life: rand(0.8, 1.8),
        });
      }
    }
    this.drawParticles(dt);
    g.globalAlpha = 1;
  }

  drawSnow(dt, now) {
    const { g, mood } = this;
    g.save();
    if (mood.snowClip) {
      g.beginPath();
      mood.snowClip.forEach(([x, y, w, h]) => g.rect(x, y, w, h));
      g.clip();
    }
    const slow = mood.snowClip ? 0.55 : 1;
    for (const f of this.flakes) {
      f.y += (24 + 50 * f.z) * dt * slow;
      f.x += Math.sin(now * 0.6 + f.p) * 14 * f.z * dt;
      if (f.y > GRID_H + 10) {
        f.y = -10;
        f.x = rand(0, GRID_W);
      }
      const s = 4 + 11 * f.z;
      g.globalAlpha = this.snowLevel * (0.3 + 0.6 * f.z);
      g.drawImage(this.sprites.snow, f.x - s / 2, f.y - s / 2, s, s);
    }
    g.restore();
  }

  drawDust(dt, now) {
    const { g } = this;
    for (const m of this.motes) {
      m.y -= 7 * m.z * dt;
      m.x += Math.sin(now * 0.35 + m.p) * 9 * dt;
      if (m.y < -10) {
        m.y = GRID_H + 10;
        m.x = rand(0, GRID_W);
      }
      const s = 5 + 9 * m.z;
      g.globalAlpha = this.dustLevel * (0.25 + 0.25 * Math.sin(now * 1.1 + m.p * 3));
      g.drawImage(this.sprites.warm, m.x - s / 2, m.y - s / 2, s, s);
    }
  }

  drawParticles(dt) {
    const { g } = this;
    this.particles = this.particles.filter((p) => (p.age += dt) < p.life);
    for (const p of this.particles) {
      const slow = Math.max(0, 1 - p.drag * dt);
      p.vx *= slow;
      p.vy = p.vy * slow + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += p.grow * dt;
      const q = p.age / p.life;
      g.globalAlpha = p.alpha * Math.min(1, q * 8) * (1 - q);
      if (p.kind === "paper") {
        p.angle += p.spin * dt;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.angle);
        g.scale(1, Math.cos(p.angle * 1.7));
        g.fillStyle = p.color;
        g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        g.restore();
      } else {
        g.drawImage(this.sprites[p.kind], p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
  }
}

/** A small tile of film grain as a data URI. */
export function grainTile() {
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const g = c.getContext("2d");
  const img = g.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255;
    img.data[i] = v;
    img.data[i + 1] = v * 0.96;
    img.data[i + 2] = v * 0.86;
    img.data[i + 3] = Math.random() * 70;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL("image/png");
}
