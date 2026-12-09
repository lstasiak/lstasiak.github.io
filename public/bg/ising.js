/**
 * ising.js: the 2D Ising model, simulated live with Metropolis dynamics.
 *
 * Each cell is a spin, up or down, that prefers to agree with its four
 * neighbours (J = 1, no external field, periodic boundaries). Above the
 * critical temperature Tc = 2 / ln(1 + sqrt 2) ≈ 2.269 thermal noise wins and
 * the lattice is static-like; near Tc domains of every size appear; below it
 * domains coarsen and one orientation slowly takes over. Locating that
 * transition with neural networks was the subject of the author's MSc thesis.
 *
 * The pointer is a heat source: hovering melts the order around it; pressing
 * aligns the spins under it, like a local magnetic field.
 */
import { createStage } from './stage.js';

export const T_CRITICAL = 2 / Math.log(1 + Math.SQRT2);

export const isingDefaults = {
  temperature: 2.6,
  cell: 5, // px per spin
  sweeps: 1, // Metropolis sweeps per frame
  heat: true, // pointer warms the lattice around it
  heatRadius: 70, // px
  colors: { up: [96, 122, 154, 0.5], down: [0, 0, 0, 0] }, // rgba, alpha 0..1
  onStats: null,
};

export function startIsing(canvas, options = {}) {
  const o = { ...isingDefaults, ...options, colors: { ...isingDefaults.colors, ...(options.colors || {}) } };
  const img = document.createElement('canvas');
  const ic = img.getContext('2d');
  let cols = 0;
  let rows = 0;
  let spins = null;
  let mag = 0;
  let data = null;
  let px = null;
  let upPx = 0;
  let downPx = 0;
  let statsTimer = 0;

  // xorshift32: the inner loop draws tens of thousands of numbers a frame.
  let seed = (Math.random() * 4294967295) >>> 0 || 1;
  function rand() {
    let x = seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    seed = x >>> 0;
    return seed / 4294967296;
  }

  const pack = ([r, g, b, a]) => ((Math.round(a * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
  function palette() {
    upPx = pack(o.colors.up);
    downPx = pack(o.colors.down);
  }
  palette();

  function lattice(st) {
    const nc = Math.max(8, Math.ceil(st.w / o.cell));
    const nr = Math.max(8, Math.ceil(st.h / o.cell));
    const old = spins;
    const oc = cols;
    const or = rows;
    cols = nc;
    rows = nr;
    spins = new Int8Array(cols * rows);
    for (let i = 0; i < spins.length; i++) spins[i] = rand() < 0.5 ? 1 : -1;
    if (old) {
      for (let y = 0; y < Math.min(rows, or); y++) {
        for (let x = 0; x < Math.min(cols, oc); x++) spins[y * cols + x] = old[y * oc + x];
      }
    }
    mag = 0;
    for (let i = 0; i < spins.length; i++) mag += spins[i];
    img.width = cols;
    img.height = rows;
    data = ic.createImageData(cols, rows);
    px = new Uint32Array(data.data.buffer);
  }

  function sweep(T) {
    const w4 = Math.exp(-4 / T);
    const w8 = Math.exp(-8 / T);
    const s = spins;
    for (let parity = 0; parity < 2; parity++) {
      for (let y = 0; y < rows; y++) {
        const row = y * cols;
        const up = ((y + rows - 1) % rows) * cols;
        const dn = ((y + 1) % rows) * cols;
        for (let x = (y + parity) & 1; x < cols; x += 2) {
          const i = row + x;
          const l = x === 0 ? row + cols - 1 : i - 1;
          const r = x === cols - 1 ? row : i + 1;
          const si = s[i];
          const dE = 2 * si * (s[l] + s[r] + s[up + x] + s[dn + x]);
          if (dE <= 0 || (dE === 4 ? rand() < w4 : rand() < w8)) {
            s[i] = -si;
            mag -= 2 * si;
          }
        }
      }
    }
  }

  function site(x, y) {
    const cx = ((x % cols) + cols) % cols;
    const cy = ((y % rows) + rows) % rows;
    return cy * cols + cx;
  }

  function brush(st) {
    const p = st.pointer;
    if (!p.inside) return;
    const R = o.heatRadius / o.cell;
    const gx = p.x / o.cell;
    const gy = p.y / o.cell;
    if (p.down) {
      // Pressing works like a local field: spins under the pointer align up.
      const r2 = (R * 0.6) ** 2;
      for (let y = Math.floor(gy - R); y <= gy + R; y++) {
        for (let x = Math.floor(gx - R); x <= gx + R; x++) {
          if ((x - gx) ** 2 + (y - gy) ** 2 > r2) continue;
          const i = site(x, y);
          if (spins[i] < 0) {
            spins[i] = 1;
            mag += 2;
          }
        }
      }
      return;
    }
    if (!o.heat) return;
    const w4 = Math.exp(-4 / 7);
    const w8 = Math.exp(-8 / 7);
    const tries = Math.round(Math.PI * R * R * 0.8);
    for (let k = 0; k < tries; k++) {
      const a = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand()) * R;
      const x = Math.floor(gx + Math.cos(a) * rr);
      const y = Math.floor(gy + Math.sin(a) * rr);
      const i = site(x, y);
      const si = spins[i];
      const dE = 2 * si * (spins[site(x - 1, y)] + spins[site(x + 1, y)] + spins[site(x, y - 1)] + spins[site(x, y + 1)]);
      if (dE <= 0 || (dE === 4 ? rand() < w4 : rand() < w8)) {
        spins[i] = -si;
        mag -= 2 * si;
      }
    }
  }

  function draw(st) {
    for (let i = 0; i < spins.length; i++) px[i] = spins[i] > 0 ? upPx : downPx;
    ic.putImageData(data, 0, 0);
    const c = st.ctx;
    c.clearRect(0, 0, st.w, st.h);
    c.imageSmoothingEnabled = false;
    c.drawImage(img, 0, 0, cols * o.cell, rows * o.cell);
  }

  const relax = (n) => {
    for (let i = 0; i < n; i++) sweep(o.temperature);
  };

  const st = createStage(canvas, {
    maxDpr: 2,
    resize(stage, prev) {
      lattice(stage);
      if (prev.w === 0 && stage.reduced) relax(150);
    },
    motion(stage) {
      if (stage.reduced) relax(150);
    },
    frame(stage, dt) {
      if (dt > 0) {
        for (let i = 0; i < o.sweeps; i++) sweep(o.temperature);
        brush(stage);
      }
      draw(stage);
      statsTimer -= dt;
      if (o.onStats && (statsTimer <= 0 || dt === 0)) {
        statsTimer = 0.25;
        o.onStats({ temperature: o.temperature, critical: T_CRITICAL, magnetisation: mag / spins.length, cols, rows });
      }
    },
  });

  return {
    options: o,
    set(key, value) {
      if (key === 'colors') {
        o.colors = { ...o.colors, ...value };
        palette();
      } else o[key] = value;
      if (key === 'cell') lattice(st);
      if (st.reduced && (key === 'temperature' || key === 'cell')) relax(80);
      st.redraw();
    },
    quench() {
      for (let i = 0; i < spins.length; i++) spins[i] = rand() < 0.5 ? 1 : -1;
      mag = 0;
      for (let i = 0; i < spins.length; i++) mag += spins[i];
      if (st.reduced) relax(80);
      st.redraw();
    },
    stop: () => st.stop(),
  };
}
