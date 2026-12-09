/**
 * network.js: a scale-free network growing live by preferential attachment,
 * with information flowing along its edges.
 *
 * Growth: every new node appears in the emptiest part of the canvas and
 * brings m edges. It attaches to existing node i with probability
 * P(i) ∝ k_i · exp(−d_i / ℓ): the Barabási–Albert rule (proportional to
 * degree k_i) with a spatial kernel over distance d_i. Hubs still emerge, but
 * locally, spread over the canvas, and edges stay short. (Without the kernel,
 * ℓ → ∞, a BA graph is a small world: any layout of it collapses into one
 * ball around its biggest hub.) Once the graph fills the canvas, old
 * low-degree nodes retire and new ones arrive, so it keeps evolving.
 *
 * Flow: packets random-walk from node to node (hubs emit and receive most of
 * them). Every few seconds a message-passing wave starts at one node and
 * spreads k hops: the receptive field of a k-layer graph neural network.
 * A click sends a wave from the nearest node.
 *
 * Layout: grid-binned short-range repulsion, soft springs on edges and soft
 * walls; cheap enough for a few hundred nodes on a phone.
 */
import { createStage, glowSprite, rgba } from './stage.js';

const TAU = Math.PI * 2;
const WALK = 0;
const WAVE = 1;
const BIRTH = 2;

export const networkDefaults = {
  density: 1, // nodes per screen area, relative
  maxNodes: 460,
  m: 2, // edges each new node brings
  reach: 2.4, // attachment length ℓ, in units of the mean node spacing
  growth: 12, // nodes added per second while the graph grows
  turnover: 1.2, // nodes replaced per second once grown (0 = frozen)
  startFill: 0.5, // share of the graph already grown when the page opens
  signals: 1, // random-walk packets, relative rate
  waveEvery: 8, // seconds between automatic waves (0 = off)
  waveDepth: 3, // hops a wave travels
  quiet: null, // [x0, y0, x1, y1] as fractions: an area kept sparse, e.g. behind text
  interactive: true, // pointer lens and click-to-wave
  blend: 'lighter', // how packets and glows combine: 'lighter' on dark pages, 'source-over' on light ones
  twinkle: 0, // 0..1: nodes shimmer like stars, each at its own pace
  colors: {
    edge: [132, 152, 182],
    node: [196, 208, 226],
    hub: [255, 122, 89],
    signal: [255, 150, 112],
    wave: [255, 206, 170],
  },
  onStats: null,
};

export function startNetwork(canvas, options = {}) {
  const o = { ...networkDefaults, ...options, colors: { ...networkDefaults.colors, ...(options.colors || {}) } };
  let nodes = [];
  let edges = [];
  let packets = [];
  let growAcc = 0;
  let turnAcc = 0;
  let sigAcc = 0;
  let waveTimer = 0;
  let statsTimer = 0;
  let L = 40; // mean node spacing in px, from canvas area and node count
  let sprites = makeSprites();

  function makeSprites() {
    return { hub: glowSprite(o.colors.hub), signal: glowSprite(o.colors.signal) };
  }

  const targetCount = (st) =>
    Math.round(Math.max(24, Math.min(o.maxNodes, ((st.w * st.h) / 3200) * o.density)));
  const alive = (n) => n.dying < 0;
  const spacing = (st) => {
    L = Math.sqrt((st.w * st.h) / targetCount(st));
  };

  // ---- graph -------------------------------------------------------------

  function makeNode(st, x, y) {
    const n = { x, y, vx: 0, vy: 0, fx: 0, fy: 0, adj: [], born: st.time, dying: -1, gone: false, act: 0, gx: 0, gy: 0, ph: Math.random() * TAU, tw: 0.6 + Math.random() * 1.8 };
    nodes.push(n);
    return n;
  }

  function link(st, a, b) {
    a.adj.push(b);
    b.adj.push(a);
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    edges.push({ a, b, born: st.time, rest: Math.max(L * 0.8, d * 0.85) });
  }

  /** Mitchell's best candidate: of a few random spots, take the one farthest from any node. */
  function emptySpot(st) {
    const pad = Math.min(L * 0.6, 24);
    const q = o.quiet;
    let best = null;
    let bestScore = -1;
    for (let c = 0; c < 10; c++) {
      const x = pad + Math.random() * (st.w - 2 * pad);
      const y = pad + Math.random() * (st.h - 2 * pad);
      let near = Infinity;
      for (const n of nodes) {
        const d = (n.x - x) ** 2 + (n.y - y) ** 2;
        if (d < near) near = d;
      }
      let score = Math.sqrt(near);
      if (q && x > q[0] * st.w && x < q[2] * st.w && y > q[1] * st.h && y < q[3] * st.h) score *= 0.45;
      if (score > bestScore) {
        bestScore = score;
        best = [x, y];
      }
    }
    return best;
  }

  /** P(i) ∝ k_i · exp(−d_i / ℓ), sampled without replacement. */
  function pickTargets(x, y, k) {
    const ell = o.reach * L;
    const pool = [];
    const weights = [];
    for (const n of nodes) {
      if (!alive(n) || !n.adj.length) continue;
      pool.push(n);
      weights.push(n.adj.length * Math.exp(-Math.hypot(n.x - x, n.y - y) / ell));
    }
    const chosen = [];
    for (let c = 0; c < k && pool.length; c++) {
      let total = 0;
      for (const w of weights) total += w;
      if (total <= 0) break;
      let r = Math.random() * total;
      let i = 0;
      for (; i < pool.length - 1; i++) {
        r -= weights[i];
        if (r <= 0) break;
      }
      chosen.push(pool[i]);
      pool.splice(i, 1);
      weights.splice(i, 1);
    }
    return chosen;
  }

  function seed(st, x, y) {
    const core = [];
    for (let i = 0; i <= o.m; i++) {
      const a = (i / (o.m + 1)) * TAU;
      core.push(makeNode(st, x + Math.cos(a) * L * 0.7, y + Math.sin(a) * L * 0.7));
    }
    for (let i = 0; i < core.length; i++) for (let j = i + 1; j < core.length; j++) link(st, core[i], core[j]);
  }

  function addNode(st, announce) {
    const [x, y] = emptySpot(st);
    const targets = pickTargets(x, y, o.m);
    if (!targets.length) return null;
    const n = makeNode(st, x, y);
    for (const t of targets) {
      link(st, n, t);
      if (announce) send(n, t, BIRTH, 0, null, 0);
    }
    return n;
  }

  function retireOne(st) {
    const pool = nodes.filter((n) => alive(n) && n.adj.length <= o.m && st.time - n.born > 6);
    if (!pool.length) return false;
    kill(st, pool[(Math.random() * pool.length) | 0]);
    return true;
  }

  function kill(st, n) {
    if (n.dying < 0) n.dying = st.time;
  }

  function sweepDead(st) {
    let removed = false;
    for (const n of nodes) {
      if (n.dying >= 0 && st.time - n.dying > 0.9) {
        n.gone = true;
        removed = true;
        for (const nb of n.adj) {
          nb.adj.splice(nb.adj.indexOf(n), 1);
          if (nb.adj.length === 0) kill(st, nb);
        }
        n.adj.length = 0;
      }
    }
    if (removed) {
      nodes = nodes.filter((n) => !n.gone);
      edges = edges.filter((e) => !e.a.gone && !e.b.gone);
      packets = packets.filter((p) => !p.a.gone && !p.b.gone);
    }
  }

  function build(st, fill) {
    nodes = [];
    edges = [];
    packets = [];
    growAcc = turnAcc = sigAcc = 0;
    waveTimer = o.waveEvery * 0.35;
    spacing(st);
    // A few seeds spread over the canvas, so growth starts everywhere at once.
    const seeds = Math.max(2, Math.round(targetCount(st) / 70));
    for (let s = 0; s < seeds; s++) {
      const [x, y] = emptySpot(st);
      seed(st, x, y);
    }
    const goal = Math.round(targetCount(st) * fill);
    while (nodes.length < goal) if (!addNode(st, false)) break;
    for (let s = 0; s < 60; s++) physics(st, 1);
    // The prebuilt part counts as old, so it appears at once rather than node by node.
    for (const n of nodes) n.born = st.time - 10;
    for (const e of edges) e.born = st.time - 10;
  }

  // ---- layout ------------------------------------------------------------

  function physics(st, k) {
    const n = nodes.length;
    if (!n) return;
    const Rc = L * 0.9;
    const Rc2 = Rc * Rc;
    const cols = Math.ceil(st.w / Rc) + 2;
    const rows = Math.ceil(st.h / Rc) + 2;
    const head = new Int32Array(cols * rows).fill(-1);
    const next = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      a.fx = 0;
      a.fy = 0;
      a.gx = Math.min(cols - 1, Math.max(0, Math.floor(a.x / Rc) + 1));
      a.gy = Math.min(rows - 1, Math.max(0, Math.floor(a.y / Rc) + 1));
      const c = a.gy * cols + a.gx;
      next[i] = head[c];
      head[c] = i;
    }

    const kr = 0.5;
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      for (let dy = -1; dy <= 1; dy++) {
        const yy = a.gy + dy;
        if (yy < 0 || yy >= rows) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = a.gx + dx;
          if (xx < 0 || xx >= cols) continue;
          for (let j = head[yy * cols + xx]; j !== -1; j = next[j]) {
            if (j <= i) continue;
            const b = nodes[j];
            let ddx = a.x - b.x;
            let ddy = a.y - b.y;
            let d2 = ddx * ddx + ddy * ddy;
            if (d2 >= Rc2) continue;
            if (d2 < 0.01) {
              ddx = Math.random() - 0.5;
              ddy = Math.random() - 0.5;
              d2 = ddx * ddx + ddy * ddy;
            }
            const d = Math.sqrt(d2);
            const q = 1 - d / Rc;
            const f = (kr * q * q) / d;
            a.fx += ddx * f;
            a.fy += ddy * f;
            b.fx -= ddx * f;
            b.fy -= ddy * f;
          }
        }
      }
    }

    const ks = 0.006;
    for (const e of edges) {
      const dx = e.b.x - e.a.x;
      const dy = e.b.y - e.a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const f = (ks * (d - e.rest)) / d;
      e.a.fx += dx * f;
      e.a.fy += dy * f;
      e.b.fx -= dx * f;
      e.b.fy -= dy * f;
    }

    const margin = Math.min(L * 0.5, 20);
    const damp = Math.pow(0.85, k);
    const p = st.pointer;
    const lens = o.interactive && p.inside;
    const R = Math.max(110, L * 2.4);
    const t = st.time;
    for (const a of nodes) {
      // A slow private drift per node keeps the settled graph breathing.
      let fx = a.fx + 0.012 * Math.sin(t * 0.37 + a.ph);
      let fy = a.fy + 0.012 * Math.cos(t * 0.29 + a.ph * 1.3);
      if (a.x < margin) fx += (margin - a.x) * 0.04;
      else if (a.x > st.w - margin) fx -= (a.x - st.w + margin) * 0.04;
      if (a.y < margin) fy += (margin - a.y) * 0.04;
      else if (a.y > st.h - margin) fy -= (a.y - st.h + margin) * 0.04;
      if (lens) {
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < R * R && d2 > 1) {
          const d = Math.sqrt(d2);
          const f = (0.35 * (1 - d / R)) / d;
          fx += dx * f;
          fy += dy * f;
        }
      }
      const mass = 1 + a.adj.length * 0.25;
      a.vx = (a.vx + (fx / mass) * k) * damp;
      a.vy = (a.vy + (fy / mass) * k) * damp;
      const v2 = a.vx * a.vx + a.vy * a.vy;
      if (v2 > 4) {
        const s = 2 / Math.sqrt(v2);
        a.vx *= s;
        a.vy *= s;
      }
      a.x += a.vx * k;
      a.y += a.vy * k;
    }
  }

  // ---- signals -----------------------------------------------------------

  function send(a, b, kind, ttl, wave, depth) {
    if (packets.length > 900) return;
    const speed = kind === WAVE ? 230 : kind === BIRTH ? 110 : 120 + Math.random() * 70;
    packets.push({ a, b, t: 0, kind, ttl, wave, depth, speed });
  }

  function degreeWeighted() {
    let total = 0;
    for (const n of nodes) if (alive(n)) total += n.adj.length;
    let r = Math.random() * total;
    for (const n of nodes) {
      if (!alive(n)) continue;
      r -= n.adj.length;
      if (r <= 0) return n;
    }
    return null;
  }

  function nextHop(node, from) {
    const options = node.adj.filter((nb) => nb !== from && alive(nb));
    return options.length ? options[(Math.random() * options.length) | 0] : null;
  }

  function startWave(src) {
    if (!src || !alive(src)) return;
    src.act = 1;
    const seen = new Set([src]);
    for (const nb of src.adj) {
      if (!alive(nb) || seen.has(nb)) continue;
      seen.add(nb);
      send(src, nb, WAVE, 0, seen, 1);
    }
  }

  function nearest(x, y) {
    let best = null;
    let bd = Infinity;
    for (const n of nodes) {
      if (!alive(n)) continue;
      const d = (n.x - x) ** 2 + (n.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }

  function flow(st, dt) {
    sigAcc += dt * o.signals * (nodes.length / 35);
    while (sigAcc >= 1) {
      sigAcc -= 1;
      const src = degreeWeighted();
      const to = src && nextHop(src, null);
      if (to) send(src, to, WALK, 3 + ((Math.random() * 6) | 0), null, 0);
    }
    if (o.waveEvery > 0) {
      waveTimer -= dt;
      if (waveTimer <= 0) {
        waveTimer = o.waveEvery * (0.8 + Math.random() * 0.4);
        const pool = nodes.filter(alive);
        startWave(pool[(Math.random() * pool.length) | 0]);
      }
    }

    const arrived = [];
    let w = 0;
    for (let i = 0; i < packets.length; i++) {
      const p = packets[i];
      if (p.a.gone || p.b.gone) continue;
      const len = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) || 1;
      p.t += (p.speed * dt) / len;
      if (p.t >= 1) arrived.push(p);
      else packets[w++] = p;
    }
    packets.length = w;
    for (const p of arrived) {
      const b = p.b;
      if (p.kind === WALK) {
        b.act = Math.min(1, b.act + 0.45);
        if (p.ttl > 0) {
          const nb = nextHop(b, p.a);
          if (nb) send(b, nb, WALK, p.ttl - 1, null, 0);
        }
      } else if (p.kind === WAVE) {
        b.act = 1;
        if (p.depth < o.waveDepth) {
          for (const nb of b.adj) {
            if (!alive(nb) || p.wave.has(nb)) continue;
            p.wave.add(nb);
            send(b, nb, WAVE, 0, p.wave, p.depth + 1);
          }
        }
      } else {
        b.act = Math.min(1, b.act + 0.25);
      }
    }
    const decay = Math.exp(-dt * 2.2);
    for (const n of nodes) n.act *= decay;
  }

  // ---- drawing -----------------------------------------------------------

  function nodeAlpha(st, n) {
    const fadeIn = Math.min(1, (st.time - n.born) / 0.6);
    const fadeOut = n.dying >= 0 ? Math.max(0, 1 - (st.time - n.dying) / 0.9) : 1;
    return fadeIn * fadeOut;
  }

  const radius = (k) => 0.9 + 0.75 * Math.sqrt(k);

  function draw(st) {
    const c = st.ctx;
    const C = o.colors;
    c.clearRect(0, 0, st.w, st.h);
    const p = st.pointer;
    const lens = o.interactive && p.inside;
    const R = Math.max(110, L * 2.4);
    const R2 = R * R;

    // Edges: the settled bulk in one path; growing, fading and lit ones apart.
    c.lineWidth = 1;
    c.strokeStyle = rgba(C.edge, 0.2);
    c.beginPath();
    const special = [];
    const lit = [];
    for (const e of edges) {
      const grow = Math.min(1, (st.time - e.born) / 0.5);
      const a = Math.min(nodeAlpha(st, e.a), nodeAlpha(st, e.b));
      if (grow < 1 || a < 0.999) {
        special.push([e, grow, a]);
        continue;
      }
      if (lens) {
        const mx = (e.a.x + e.b.x) / 2 - p.x;
        const my = (e.a.y + e.b.y) / 2 - p.y;
        if (mx * mx + my * my < R2) {
          lit.push(e);
          continue;
        }
      }
      c.moveTo(e.a.x, e.a.y);
      c.lineTo(e.b.x, e.b.y);
    }
    c.stroke();
    if (lit.length) {
      c.strokeStyle = rgba(C.edge, 0.48);
      c.beginPath();
      for (const e of lit) {
        c.moveTo(e.a.x, e.a.y);
        c.lineTo(e.b.x, e.b.y);
      }
      c.stroke();
    }
    for (const [e, grow, a] of special) {
      // A new edge is drawn out from its new node (e.a) towards the node it chose.
      c.strokeStyle = rgba(C.edge, 0.2 * a + (grow < 1 ? 0.3 * (1 - grow) : 0));
      c.beginPath();
      c.moveTo(e.a.x, e.a.y);
      c.lineTo(e.a.x + (e.b.x - e.a.x) * grow, e.a.y + (e.b.y - e.a.y) * grow);
      c.stroke();
    }

    // Packets, additive so crossings glow.
    c.globalCompositeOperation = o.blend;
    for (const kind of [WALK, WAVE, BIRTH]) {
      const col = kind === WALK ? C.signal : kind === WAVE ? C.wave : C.node;
      const tails = [];
      c.beginPath();
      for (const pk of packets) {
        if (pk.kind !== kind) continue;
        const dx = pk.b.x - pk.a.x;
        const dy = pk.b.y - pk.a.y;
        const len = Math.hypot(dx, dy) || 1;
        const t0 = Math.max(0, pk.t - 16 / len);
        const x = pk.a.x + dx * pk.t;
        const y = pk.a.y + dy * pk.t;
        tails.push(pk.a.x + dx * t0, pk.a.y + dy * t0, x, y);
        c.moveTo(x + 1.7, y);
        c.arc(x, y, kind === WAVE ? 1.8 : 1.5, 0, TAU);
      }
      c.fillStyle = rgba(col, kind === BIRTH ? 0.5 : 0.95);
      c.fill();
      c.strokeStyle = rgba(col, kind === BIRTH ? 0.2 : 0.45);
      c.lineWidth = 1.3;
      c.beginPath();
      for (let i = 0; i < tails.length; i += 4) {
        c.moveTo(tails[i], tails[i + 1]);
        c.lineTo(tails[i + 2], tails[i + 3]);
      }
      c.stroke();
    }

    // Glows: hubs, and nodes a signal has just reached.
    let kmax = 0;
    for (const n of nodes) if (n.adj.length > kmax) kmax = n.adj.length;
    const hubDeg = Math.max(7, kmax * 0.45);
    for (const n of nodes) {
      const k = n.adj.length;
      const r = radius(k);
      const a = nodeAlpha(st, n);
      if (k >= hubDeg) {
        const s = r * 9;
        c.globalAlpha = 0.22 * a;
        c.drawImage(sprites.hub, n.x - s / 2, n.y - s / 2, s, s);
      }
      if (n.act > 0.03) {
        const s = 10 + r * 5;
        c.globalAlpha = Math.min(1, n.act) * 0.75 * a;
        c.drawImage(sprites.signal, n.x - s / 2, n.y - s / 2, s, s);
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';

    // Nodes, sized by degree.
    c.fillStyle = rgba(C.node, 0.85);
    c.beginPath();
    const odd = [];
    const shimmer = (n) => 1 - o.twinkle * 0.65 * (0.5 + 0.5 * Math.sin(st.time * n.tw + n.ph));
    for (const n of nodes) {
      const k = n.adj.length;
      if (o.twinkle > 0 || k >= hubDeg || nodeAlpha(st, n) < 0.999) {
        odd.push(n);
        continue;
      }
      const r = radius(k);
      c.moveTo(n.x + r, n.y);
      c.arc(n.x, n.y, r, 0, TAU);
    }
    c.fill();
    for (const n of odd) {
      const k = n.adj.length;
      c.globalAlpha = nodeAlpha(st, n) * (k >= hubDeg ? 1 : shimmer(n));
      c.fillStyle = k >= hubDeg ? rgba(C.hub, 0.95) : rgba(C.node, 0.85);
      c.beginPath();
      c.arc(n.x, n.y, radius(k), 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
    return kmax;
  }

  // ---- loop --------------------------------------------------------------

  function report(st, kmax) {
    if (!o.onStats) return;
    const live = nodes.filter(alive).length;
    o.onStats({
      nodes: live,
      edges: edges.length,
      meanDegree: nodes.length ? (2 * edges.length) / nodes.length : 0,
      maxDegree: kmax,
      packets: packets.length,
      target: targetCount(st),
    });
  }

  const st = createStage(canvas, {
    resize(stage, prev) {
      spacing(stage);
      if (prev.w === 0) {
        build(stage, stage.reduced ? 1 : o.startFill);
        return;
      }
      const sx = stage.w / prev.w;
      const sy = stage.h / prev.h;
      for (const n of nodes) {
        n.x *= sx;
        n.y *= sy;
      }
      for (const e of edges) e.rest *= Math.sqrt(sx * sy);
    },
    motion(stage) {
      if (stage.reduced && nodes.length < targetCount(stage) * 0.9) build(stage, 1);
    },
    pointerdown(stage, pt) {
      if (o.interactive) startWave(nearest(pt.x, pt.y));
    },
    frame(stage, dt) {
      if (dt > 0) {
        const k = Math.min(dt * 60, 2.5);
        const target = targetCount(stage);
        const live = nodes.filter(alive).length;
        if (live < target) {
          growAcc += dt * o.growth;
          while (growAcc >= 1) {
            growAcc -= 1;
            addNode(stage, true);
          }
        } else if (o.turnover > 0) {
          turnAcc += dt * o.turnover;
          while (turnAcc >= 1) {
            turnAcc -= 1;
            if (retireOne(stage) && live <= target) addNode(stage, true);
          }
        }
        physics(stage, k);
        flow(stage, dt);
        sweepDead(stage);
      }
      const kmax = draw(stage);
      statsTimer -= dt;
      if (statsTimer <= 0 || dt === 0) {
        statsTimer = 0.4;
        report(stage, kmax);
      }
    },
  });

  return {
    options: o,
    set(key, value) {
      if (key === 'colors') {
        o.colors = { ...o.colors, ...value };
        sprites = makeSprites();
      } else {
        o[key] = value;
      }
      if (key === 'density' || key === 'maxNodes') spacing(st);
      if (key === 'm' || key === 'reach') build(st, st.reduced ? 1 : Math.max(0.3, nodes.length / targetCount(st)));
      if (st.reduced) {
        if (key === 'density' || key === 'maxNodes') build(st, 1);
        st.redraw();
      }
    },
    wave() {
      const pool = nodes.filter(alive);
      startWave(pool[(Math.random() * pool.length) | 0]);
    },
    regrow(fill = 0) {
      build(st, st.reduced ? 1 : fill);
      st.redraw();
    },
    stop: () => st.stop(),
  };
}
