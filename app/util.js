export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, p) => a + (b - a) * p;
export const rand = (a, b) => a + Math.random() * (b - a);

/** 0→1 with soft ends as `v` travels from a to b. */
export function smooth(a, b, v) {
  const p = clamp((v - a) / (b - a || 1));
  return p * p * (3 - 2 * p);
}

export function el(tag, className = "", html = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
}

export function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// The scene paintings are 1344×756; artwork coordinates in scenes.js use that
// grid because it is what an image viewer reports.
export const ART_W = 1344;
export const ART_H = 756;

/** Artwork pixel points -> CSS polygon() in percentages. */
export function artPolygon(points) {
  const pct = points.map(
    ([x, y]) => `${((x / ART_W) * 100).toFixed(2)}% ${((y / ART_H) * 100).toFixed(2)}%`
  );
  return `polygon(${pct.join(",")})`;
}

/**
 * CSS matrix3d that lays a w×h box (transform-origin 0 0) onto a quad given as
 * [topLeft, topRight, bottomRight, bottomLeft] in the same pixel units.
 */
export function quadMatrix(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const k = (dx1 * sy - sx * dy1) / den;
  const m = [
    (x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w,
    (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h,
    0, 0, 1, 0,
    x0, y0, 0, 1,
  ];
  return `matrix3d(${m.map((v) => +v.toFixed(8)).join(",")})`;
}
