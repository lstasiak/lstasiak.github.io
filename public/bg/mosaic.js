/**
 * mosaic.js: sensor streams set like tesserae into an emblema.
 *
 * A sketch of the idea behind Emblema. On the left, channels of an
 * intensive-care stay are read at their own irregular rates: heart rate many
 * times a second, glucose rarely, with occasional dropouts. Nothing is
 * resampled or interpolated: each reading is a dot on its own clock. At the
 * gate every reading becomes one token (channel, time, value) and is carried
 * into a single shared panel, the way a Roman mosaicist set tesserae into the
 * emblema, the finest central panel of a floor. When the panel is finished it
 * holds for a moment, fades, and a new motif is laid.
 *
 * Panel: a medallion of concentric rings (opus vermiculatum), corner
 * ornaments on a square grid and a braided guilloche frame, over a faint
 * sinopia, the preparatory drawing a mosaicist worked to.
 */
import { createStage, glowSprite, rgba, seeded } from './stage.js';

const TAU = Math.PI * 2;

export const TESSERAE = {
  ground: [30, 37, 48],
  groundAlt: [37, 45, 58],
  ink: [20, 24, 31],
  bone: [228, 216, 195],
  ochre: [209, 154, 70],
  terracotta: [199, 90, 60],
  vermilion: [255, 122, 89],
  slate: [96, 122, 154],
};

const CHANNELS = [
  { name: 'heart rate', rel: 1.0, color: 'vermilion', f: [1.7, 0.43] },
  { name: 'SpO₂', rel: 0.62, color: 'ochre', f: [0.31, 0.83] },
  { name: 'arterial BP', rel: 0.4, color: 'bone', f: [1.1, 0.27] },
  { name: 'resp. rate', rel: 0.24, color: 'slate', f: [0.52, 0.19] },
  { name: 'temperature', rel: 0.1, color: 'terracotta', f: [0.11, 0.37] },
  { name: 'lactate', rel: 0.045, color: 'ochre', f: [0.23, 0.07] },
  { name: 'glucose', rel: 0.03, color: 'bone', f: [0.17, 0.05] },
];

export const MOTIFS = ['rosette', 'network', 'vortex'];

export const mosaicDefaults = {
  motif: 'cycle', // one of MOTIFS, or 'cycle' to lay them in turn
  buildSeconds: 32, // time to lay the whole panel
  hold: 6, // seconds the finished panel stays before it is relaid
  layout: 'auto', // 'auto' | 'side' (streams left of the panel) | 'stack' (streams above it)
  labels: true, // channel names and the tokenise gate
  channels: null, // lane labels, top to bottom; null keeps the intensive-care channels
  scale: 1, // panel size, relative
  startFill: 0, // share of the panel already laid when the page opens
  palette: null, // overrides for TESSERAE keys; also bed (CSS colour under the panel) and light (true on a light page)
  onStats: null,
};

export function startMosaic(canvas, options = {}) {
  const o = { ...mosaicDefaults, ...options };
  let P = { ...TESSERAE, ...(o.palette || {}) };
  const layer = document.createElement('canvas');
  const lc = layer.getContext('2d');
  let flashSprite = glowSprite(P.light ? P.ochre : P.bone);
  const fg = () => (P.light ? P.ink : P.bone); // colour of lines and labels against the page
  // A bone-white channel would vanish on a light page, so there it is read in ink instead.
  const laneColour = (ln) => (P.light && ln.color === 'bone' ? P.ink : P[ln.color]);

  let g = null; // geometry
  let tiles = [];
  let lanes = [];
  let tokens = [];
  let flashes = [];
  let cursor = 0; // next tile to hand to a token
  let placed = 0; // tiles already set in the layer
  let cycle = 0;
  let state = 'build';
  let timer = 0;
  let layerAlpha = 1;
  let statsTimer = 0;

  const motifName = () => (o.motif === 'cycle' ? MOTIFS[cycle % MOTIFS.length] : o.motif);

  // ---- geometry ----------------------------------------------------------

  function geometry(st) {
    const side = o.layout === 'side' || (o.layout === 'auto' && st.w / st.h >= 1.1);
    let S = (side ? Math.min(st.h * 0.34, st.w * 0.23) : Math.min(st.w * 0.36, st.h * 0.25)) * o.scale;
    const p = Math.max(7, Math.min(17, (2 * S) / 38));
    const N = Math.max(6, Math.floor((2 * S) / p));
    S = (N * p) / 2;
    const F0 = S + 0.5 * p;
    const B = 3 * p;
    const E = F0 + B;
    let cx;
    let cy;
    let x0;
    let gate;
    let y0;
    let y1;
    if (side) {
      cx = st.w - E - Math.max(20, st.w * 0.06);
      cy = st.h / 2;
      x0 = Math.max(12, st.w * 0.03);
      gate = Math.max(x0 + 80, cx - E - Math.max(48, st.w * 0.06));
      y0 = cy - S * 0.92;
      y1 = cy + S * 0.92;
    } else {
      cx = st.w / 2;
      cy = st.h - E - Math.max(20, st.h * 0.05);
      x0 = Math.max(12, st.w * 0.05);
      gate = st.w * 0.72;
      y0 = Math.max(28, st.h * 0.06);
      y1 = Math.max(y0 + 60, cy - E - Math.max(44, st.h * 0.05));
    }
    const laneCount = Math.max(3, Math.min(CHANNELS.length, Math.floor((y1 - y0) / 24) + 1));
    const laneGap = (y1 - y0) / Math.max(1, laneCount - 1);
    return { side, S, p, N, F0, B, E, cx, cy, x0, gate, y0, y1, laneCount, laneGap, Rm: S - 0.55 * p };
  }

  // ---- motifs: (rho, theta) inside the medallion -> palette key ----------

  function paintMedallion(motif, rho, th) {
    if (motif === 'rosette') {
      if (rho < 0.09) return 'vermilion';
      if (rho < 0.16) return 'bone';
      const b = 0.22 + 0.46 * Math.pow(Math.abs(Math.cos(4 * th)), 0.7);
      if (rho < b) {
        if (b - rho < 0.07) return 'bone';
        return Math.round(th / (TAU / 8)) % 2 ? 'terracotta' : 'ochre';
      }
      if (rho > 0.76 && rho < 0.9) return Math.sin(16 * th) > 0 ? 'slate' : 'ink';
      return 'ground';
    }
    if (motif === 'network') {
      const X = rho * Math.cos(th);
      const Y = rho * Math.sin(th);
      for (const [x, y, r, key] of NET.nodes) if ((X - x) ** 2 + (Y - y) ** 2 < r * r) return key;
      for (const [a, b] of NET.edges) if (segDist(X, Y, NET.nodes[a], NET.nodes[b]) < 0.042) return 'bone';
      return 'ground';
    }
    // vortex: a logarithmic spiral, five arms
    if (rho < 0.08) return 'bone';
    const s = Math.cos(5 * (th + 2.6 * Math.log(rho)));
    if (s > 0.35) return rho < 0.36 ? 'vermilion' : rho < 0.66 ? 'terracotta' : 'ochre';
    if (s < -0.86) return 'slate';
    return 'ground';
  }

  function makeTiles(st) {
    const rand = seeded(1000 + cycle * 7919);
    const motif = motifName();
    const { cx, cy, S, p, N, F0, B, E, Rm } = g;
    const out = [];
    const add = (x, y, a, key, order, size = p * 0.84) => {
      if (key === 'ground') key = rand() < 0.35 ? 'groundAlt' : 'ground';
      const base = P[key];
      const j = 0.9 + rand() * 0.2;
      const rgb = [Math.min(255, base[0] * j) | 0, Math.min(255, base[1] * j) | 0, Math.min(255, base[2] * j) | 0];
      out.push({ x: cx + x, y: cy + y, a, s: size, rgb, fill: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`, order });
    };

    // Frame: a two-strand guilloche on a dark band, solid blocks at the corners.
    const frame = () => {
      const M = N + 7;
      for (let i = 0; i < M; i++) {
        for (let j = 0; j < M; j++) {
          const x = -E + (i + 0.5) * p;
          const y = -E + (j + 0.5) * p;
          const ax = Math.abs(x);
          const ay = Math.abs(y);
          const m = Math.max(ax, ay);
          if (m < F0) continue;
          let key;
          if (ax > F0 && ay > F0) key = 'terracotta';
          else {
            const q = (m - F0) / B;
            const along = ax >= ay ? y : x;
            const wave = Math.sin((along / p) * (TAU / 8));
            if (Math.abs(q - (0.5 + 0.34 * wave)) < 0.17) key = 'bone';
            else if (Math.abs(q - (0.5 - 0.34 * wave)) < 0.17) key = 'ochre';
            else key = 'ink';
          }
          add(x, y, 0, key, 2000 + (Math.atan2(y, x) + Math.PI) / TAU + rand() * 0.04);
        }
      }
    };

    // Medallion: concentric rings, outlined by a bone ring.
    const kmax = Math.floor((Rm - p * 0.45) / p);
    const inner = Math.max(p, (kmax - 1.5) * p);
    add(0, 0, 0, paintMedallion(motif, 0, 0), 0);
    for (let k = 1; k <= kmax; k++) {
      const r = k * p;
      const n = Math.max(6, Math.round((TAU * r) / p));
      const off = rand() * TAU;
      for (let i = 0; i < n; i++) {
        const th = (off + (i / n) * TAU) % TAU;
        const key = k === kmax ? 'bone' : k === kmax - 1 ? 'ink' : paintMedallion(motif, r / inner, th);
        add(Math.cos(th) * r, Math.sin(th) * r, th + Math.PI / 2, key, k + rand() * 1.8);
      }
    }

    // Corners: square grid around the medallion, with an ornament pointing into each corner.
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const x = -S + (i + 0.5) * p;
        const y = -S + (j + 0.5) * p;
        if (Math.hypot(x, y) < Rm + p * 0.55) continue;
        const d = Math.abs(Math.abs(x) / S - 0.84) + Math.abs(Math.abs(y) / S - 0.84);
        const key = d < 0.06 ? 'bone' : d < 0.16 ? 'terracotta' : 'ground';
        add(x, y, 0, key, 1000 + rand());
      }
    }

    frame();
    out.sort((a, b) => a.order - b.order);
    return out;
  }

  // ---- streams -----------------------------------------------------------

  function makeLanes(st, keep) {
    const total = tiles.length / Math.max(4, o.buildSeconds);
    const chosen = CHANNELS.slice(0, g.laneCount);
    const relSum = chosen.reduce((s, c) => s + c.rel, 0);
    lanes = chosen.map((ch, i) => {
      const prev = keep?.[i];
      return {
        ...ch,
        name: o.channels?.[i] ?? ch.name,
        y: g.laneCount === 1 ? (g.y0 + g.y1) / 2 : g.y0 + i * g.laneGap,
        rate: (total * ch.rel) / relSum,
        phase: prev?.phase ?? Math.random() * TAU,
        pts: prev?.pts ?? [],
        next: prev?.next ?? st.time - travel(),
        gapUntil: prev?.gapUntil ?? -Infinity,
      };
    });
  }

  const travel = () => 5.5;
  const speed = () => (g.gate - g.x0) / travel();
  const signal = (ln, t) =>
    Math.max(-1, Math.min(1, 0.62 * Math.sin(ln.f[0] * t + ln.phase) + 0.3 * Math.sin(ln.f[1] * t * 2.3 + ln.phase * 1.7) + 0.12 * (Math.random() - 0.5)));

  function emit(st) {
    for (const ln of lanes) {
      while (ln.next <= st.time) {
        const t = ln.next;
        if (t >= ln.gapUntil) ln.pts.push({ t, v: signal(ln, t) });
        // Sensors go quiet now and then: a dropout leaves a gap, not a made-up value.
        if (Math.random() < 0.6 / Math.max(1, ln.rate * 6)) ln.gapUntil = t + 0.6 + Math.random() * 2.2;
        ln.next = t - Math.log(1 - Math.random()) / ln.rate;
      }
    }
  }

  function gateReadings(st) {
    const v = speed();
    const amp = g.laneGap * 0.3;
    for (const ln of lanes) {
      while (ln.pts.length && g.x0 + (st.time - ln.pts[0].t) * v >= g.gate) {
        const pt = ln.pts.shift();
        if (state !== 'build' || cursor >= tiles.length) continue;
        const tile = tiles[cursor++];
        const dist = Math.hypot(tile.x - g.gate, tile.y - ln.y);
        tokens.push({
          tile,
          x0: g.gate,
          y0: ln.y - pt.v * amp,
          t: 0,
          dur: 0.7 + dist / 520 + Math.random() * 0.35,
          rgb0: laneColour(ln),
        });
      }
    }
  }

  // ---- laying ------------------------------------------------------------

  function setTile(st, t) {
    const s = t.s;
    const d = st.dpr;
    const cos = Math.cos(t.a);
    const sin = Math.sin(t.a);
    lc.setTransform(d * cos, d * sin, -d * sin, d * cos, d * t.x, d * t.y);
    lc.fillStyle = t.fill;
    lc.fillRect(-s / 2, -s / 2, s, s);
    lc.setTransform(1, 0, 0, 1, 0, 0);
  }

  function relayLayer(st) {
    layer.width = Math.round(st.w * st.dpr);
    layer.height = Math.round(st.h * st.dpr);
    for (let i = 0; i < placed; i++) setTile(st, tiles[i]);
  }

  function startCycle(st, fill) {
    tiles = makeTiles(st);
    placed = cursor = Math.round(tiles.length * fill);
    tokens = [];
    flashes = [];
    state = placed >= tiles.length ? 'hold' : 'build';
    timer = o.hold;
    layerAlpha = 1;
    relayLayer(st);
    makeLanes(st, lanes.length ? lanes : null);
  }

  function advance(st, dt) {
    emit(st);
    gateReadings(st);
    let w = 0;
    for (const tk of tokens) {
      tk.t += dt / tk.dur;
      if (tk.t >= 1) {
        setTile(st, tk.tile);
        placed++;
        if (flashes.length < 40) flashes.push({ x: tk.tile.x, y: tk.tile.y, t0: st.time });
      } else tokens[w++] = tk;
    }
    tokens.length = w;
    flashes = flashes.filter((f) => st.time - f.t0 < 0.45);

    if (state === 'build' && cursor >= tiles.length && tokens.length === 0) {
      state = 'hold';
      timer = o.hold;
    } else if (state === 'hold') {
      timer -= dt;
      if (timer <= 0) {
        state = 'fade';
        timer = 1.6;
      }
    } else if (state === 'fade') {
      timer -= dt;
      layerAlpha = Math.max(0, timer / 1.6);
      if (timer <= 0) {
        cycle++;
        startCycle(st, 0);
      }
    }
  }

  // ---- drawing -----------------------------------------------------------

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

  function draw(st) {
    const c = st.ctx;
    const { cx, cy, S, p, E, Rm, F0, gate, x0 } = g;
    c.clearRect(0, 0, st.w, st.h);

    // Setting bed and sinopia.
    c.fillStyle = P.bed ?? 'rgba(6,8,11,0.55)';
    c.fillRect(cx - E - p * 0.4, cy - E - p * 0.4, 2 * E + p * 0.8, 2 * E + p * 0.8);
    c.strokeStyle = rgba(P.ochre, P.light ? 0.3 : 0.14);
    c.lineWidth = 1;
    c.setLineDash([3, 5]);
    c.beginPath();
    c.arc(cx, cy, Rm, 0, TAU);
    c.rect(cx - S, cy - S, 2 * S, 2 * S);
    c.rect(cx - F0, cy - F0, 2 * F0, 2 * F0);
    c.rect(cx - E, cy - E, 2 * E, 2 * E);
    c.stroke();
    c.setLineDash([]);

    if (placed > 0) {
      c.globalAlpha = layerAlpha;
      c.drawImage(layer, 0, 0, st.w, st.h);
      c.globalAlpha = 1;
    }

    // Streams: one dot per reading on its own clock, a stem to the baseline, no interpolation.
    const v = speed();
    const amp = g.laneGap * 0.3;
    c.lineWidth = 1;
    for (const ln of lanes) {
      c.strokeStyle = rgba(fg(), P.light ? 0.12 : 0.06);
      c.beginPath();
      c.moveTo(x0, ln.y);
      c.lineTo(gate, ln.y);
      c.stroke();
      const col = laneColour(ln);
      c.strokeStyle = rgba(col, 0.2);
      c.beginPath();
      for (const pt of ln.pts) {
        const x = x0 + (st.time - pt.t) * v;
        c.moveTo(x, ln.y);
        c.lineTo(x, ln.y - pt.v * amp);
      }
      c.stroke();
      c.fillStyle = rgba(col, 0.9);
      c.beginPath();
      for (const pt of ln.pts) {
        const x = x0 + (st.time - pt.t) * v;
        const y = ln.y - pt.v * amp;
        c.moveTo(x + 1.7, y);
        c.arc(x, y, 1.7, 0, TAU);
      }
      c.fill();
    }

    // The gate where readings become tokens.
    const top = lanes[0].y - g.laneGap * 0.5;
    const bottom = lanes[lanes.length - 1].y + g.laneGap * 0.5;
    c.strokeStyle = rgba(fg(), P.light ? 0.35 : 0.22);
    c.setLineDash([2, 4]);
    c.beginPath();
    c.moveTo(gate, top);
    c.lineTo(gate, bottom);
    c.stroke();
    c.setLineDash([]);

    if (o.labels && g.laneGap >= 18) {
      c.font = '10px "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';
      c.textBaseline = 'bottom';
      c.fillStyle = rgba(fg(), P.light ? 0.6 : 0.42);
      for (const ln of lanes) c.fillText(ln.name, x0, ln.y - amp - 3);
      c.textAlign = 'center';
      c.fillText('tokenise', gate, top - 4);
      c.textAlign = 'start';
    }

    // Tokens in flight: shrink-wrapped readings turning into tesserae.
    const d = st.dpr;
    for (const tk of tokens) {
      const e = ease(Math.min(1, tk.t));
      const T = tk.tile;
      const dx = T.x - tk.x0;
      const dy = T.y - tk.y0;
      const c1x = tk.x0 + dx * 0.45;
      const c1y = tk.y0;
      const c2x = g.side ? T.x - dx * 0.2 : T.x;
      const c2y = g.side ? T.y : T.y - dy * 0.4;
      const u = 1 - e;
      const x = u * u * u * tk.x0 + 3 * u * u * e * c1x + 3 * u * e * e * c2x + e * e * e * T.x;
      const y = u * u * u * tk.y0 + 3 * u * u * e * c1y + 3 * u * e * e * c2y + e * e * e * T.y;
      let a = T.a % TAU;
      if (a > Math.PI) a -= TAU;
      a *= e;
      const s = 3.2 + (T.s - 3.2) * e;
      const k = Math.pow(e, 1.5);
      const r = (tk.rgb0[0] + (T.rgb[0] - tk.rgb0[0]) * k) | 0;
      const gg = (tk.rgb0[1] + (T.rgb[1] - tk.rgb0[1]) * k) | 0;
      const b = (tk.rgb0[2] + (T.rgb[2] - tk.rgb0[2]) * k) | 0;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      c.setTransform(d * cos, d * sin, -d * sin, d * cos, d * x, d * y);
      c.fillStyle = `rgb(${r},${gg},${b})`;
      c.fillRect(-s / 2, -s / 2, s, s);
    }
    c.setTransform(d, 0, 0, d, 0, 0);

    if (flashes.length) {
      c.globalCompositeOperation = P.light ? 'source-over' : 'lighter';
      for (const f of flashes) {
        const age = (st.time - f.t0) / 0.45;
        const s = p * (1.6 + age * 1.2);
        c.globalAlpha = (P.light ? 0.18 : 0.3) * (1 - age);
        c.drawImage(flashSprite, f.x - s / 2, f.y - s / 2, s, s);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
  }

  function report() {
    o.onStats?.({ motif: motifName(), placed, total: tiles.length, inFlight: tokens.length, state });
  }

  const st = createStage(canvas, {
    resize(stage, prev) {
      g = geometry(stage);
      if (prev.w === 0) {
        startCycle(stage, stage.reduced ? 1 : o.startFill);
        // Fill the streams with the last few seconds of readings so they look alive from the first frame.
        emit(stage);
        return;
      }
      const keep = placed;
      tiles = makeTiles(stage);
      placed = cursor = Math.min(keep, tiles.length);
      tokens = [];
      relayLayer(stage);
      makeLanes(stage, lanes);
    },
    motion(stage) {
      if (stage.reduced) startCycle(stage, 1);
    },
    frame(stage, dt) {
      if (dt > 0) advance(stage, dt);
      draw(stage);
      statsTimer -= dt;
      if (statsTimer <= 0 || dt === 0) {
        statsTimer = 0.25;
        report();
      }
    },
  });

  return {
    options: o,
    set(key, value) {
      o[key] = value;
      if (key === 'motif') {
        cycle = 0;
        startCycle(st, st.reduced ? 1 : 0);
      } else if (key === 'scale' || key === 'layout') {
        g = geometry(st);
        const share = tiles.length ? placed / tiles.length : 0;
        startCycle(st, share);
      } else if (key === 'buildSeconds') {
        makeLanes(st, lanes);
      } else if (key === 'palette') {
        P = { ...TESSERAE, ...(value || {}) };
        flashSprite = glowSprite(P.light ? P.ochre : P.bone);
        const keep = placed;
        tiles = makeTiles(st);
        placed = cursor = Math.min(keep, tiles.length);
        tokens = [];
        relayLayer(st);
      }
      st.redraw();
    },
    relay() {
      startCycle(st, st.reduced ? 1 : 0);
      st.redraw();
    },
    stop: () => st.stop(),
  };
}

// A small graph for the 'network' motif, in medallion units (radius 1).
const NET = (() => {
  const nodes = [[0, 0, 0.13, 'vermilion']];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - Math.PI / 2;
    nodes.push([0.38 * Math.cos(a), 0.38 * Math.sin(a), 0.085, 'terracotta']);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2 + Math.PI / 10;
    nodes.push([0.74 * Math.cos(a), 0.74 * Math.sin(a), 0.065, 'ochre']);
  }
  const edges = [];
  for (let i = 1; i <= 5; i++) edges.push([0, i]);
  for (let i = 0; i < 5; i++) {
    edges.push([1 + i, 6 + ((2 * i + 9) % 10)]);
    edges.push([1 + i, 6 + 2 * i]);
  }
  for (let i = 0; i < 10; i += 2) edges.push([6 + i, 6 + ((i + 1) % 10)]);
  return { nodes, edges };
})();

function segDist(px, py, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}
