// Reads the squares of the map that lie on the screen. No DOM here.
import { In } from './bytes.js'; import { inflate } from './far.js';
const zag = v => (v % 2 ? -(v + 1) / 2 : v / 2);
export class Tiles {
  constructor(read) { this.read = read; this.bytes = 0; this.requests = 0; this.kept = new Map(); }
  /** One square: { kids: where its four squares are, pages, x, y (0 to 4095 inside the square), group, lines: [from x, from y, steps right, steps down, …], names, labels: [{ x, y, r, size, level, name }] } */
  open([at, len]) {
    if (this.kept.has(at)) return this.kept.get(at); this.bytes += len; this.requests++; const p = this.read(at, at + len).then(inflate).then(b => {
      const r = new In(b), kids = [0, 1, 2, 3].map(() => { const l = r.num(); return l ? [r.num(), l] : null; }), c = r.num(), pages = []; let p = -1; for (let i = 0; i < c; i++) pages.push(p += r.num() + 1); const xy = r.raw(c * 3), x = [], y = []; for (let i = 0; i < c; i++) { x.push(xy[3 * i] | ((xy[3 * i + 1] & 15) << 8)); y.push((xy[3 * i + 1] >> 4) | (xy[3 * i + 2] << 4)); } const group = r.raw(c), lines = [];
      const step = i => { const a = zag(r.num()), b = zag(r.num()); if (a || b) lines.push(x[i], y[i], a, b); }; for (let i = 0; i < c; i++) step(i); for (let m = r.num(); m; m--) step(r.num()); const names = [], labels = []; for (let m = r.num(); m; m--) names.push(r.text()); for (let m = r.num(); m; m--) labels.push({ x: r.num(), y: r.num(), r: r.num(), size: r.num(), level: r.num(), name: r.text() }); return { kids, pages, x, y, group, lines, names, labels };
    }); this.kept.set(at, p); p.catch(() => this.kept.delete(at)); return p;
  }
  /** Calls show(square, z, x, y) for every square that a window [x0, y0, x1, y1] needs down to a depth, each as soon as it is there. */
  async walk(root, w, depth, show, z = 0, x = 0, y = 0) { const s = 2 ** -z; if (x * s > w[2] || (x + 1) * s < w[0] || y * s > w[3] || (y + 1) * s < w[1]) return; const t = await this.open(root); show(t, z, x, y); if (z < depth) await Promise.all(t.kids.map((k, i) => k && this.walk(k, w, depth, show, z + 1, x * 2 + i % 2, y * 2 + (i >> 1)))); }
  /** How many pages a window shows. */
  async view(root, w, depth) { let c = 0; await this.walk(root, w, depth, (t, z, x, y) => { const s = 2 ** -z; for (let i = 0; i < t.pages.length; i++) { const a = (x + t.x[i] / 4096) * s, b = (y + t.y[i] / 4096) * s; if (a >= w[0] && a <= w[2] && b >= w[1] && b <= w[3]) c++; } }); return c; }
}
