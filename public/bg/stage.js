/**
 * stage.js: shared plumbing for the animated backgrounds.
 *
 * Sizes a <canvas> for HiDPI screens, runs a requestAnimationFrame loop that
 * pauses while the canvas is off-screen or the tab is hidden, tracks the
 * pointer in canvas coordinates (also while the page scrolls) and honours
 * prefers-reduced-motion by drawing one still frame instead of animating.
 *
 * hooks = {
 *   resize(stage, prev)   canvas got a new size (prev.w === 0 on the first call)
 *   frame(stage, dt)      draw; dt === 0 means "redraw only, do not advance"
 *   motion(stage)         prefers-reduced-motion changed
 *   pointerdown(stage, p, event)
 * }
 */
export function createStage(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = {
    canvas,
    ctx,
    w: 0,
    h: 0,
    dpr: 1,
    time: 0,
    reduced: motionQuery.matches,
    pointer: { x: -1e4, y: -1e4, inside: false, down: false },
    redraw,
    stop,
  };

  let raf = 0;
  let last = 0;
  let onScreen = true;
  let stopped = false;
  let clientX = -1e4;
  let clientY = -1e4;
  let pointerSeen = false;

  function locate() {
    const r = canvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    stage.pointer.x = x;
    stage.pointer.y = y;
    stage.pointer.inside = pointerSeen && x >= 0 && y >= 0 && x <= r.width && y <= r.height;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, hooks.maxDpr ?? 2);
    if (w === stage.w && h === stage.h && dpr === stage.dpr) return;
    const prev = { w: stage.w, h: stage.h };
    stage.w = w;
    stage.h = h;
    stage.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hooks.resize?.(stage, prev);
    // Setting canvas.width clears it; paint now so a resize never flashes blank.
    hooks.frame(stage, 0);
  }

  function redraw() {
    if (stopped || stage.w === 0) return;
    hooks.frame(stage, 0);
  }

  function tick(now) {
    raf = 0;
    if (stopped) return;
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
    last = now;
    stage.time += dt;
    locate();
    hooks.frame(stage, dt);
    schedule();
  }

  function schedule() {
    if (raf || stopped) return;
    if (stage.reduced || !onScreen || document.hidden) {
      last = 0;
      return;
    }
    raf = requestAnimationFrame(tick);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    schedule();
  });
  io.observe(canvas);

  const onVisibility = () => schedule();
  const onMotion = () => {
    stage.reduced = motionQuery.matches;
    hooks.motion?.(stage);
    redraw();
    schedule();
  };
  const onMove = (e) => {
    clientX = e.clientX;
    clientY = e.clientY;
    pointerSeen = true;
  };
  const onLeave = () => {
    pointerSeen = false;
    stage.pointer.inside = false;
    stage.pointer.down = false;
  };
  const onUp = (e) => {
    stage.pointer.down = false;
    if (e.pointerType && e.pointerType !== 'mouse') onLeave();
  };
  const onDown = (e) => {
    onMove(e);
    locate();
    if (!stage.pointer.inside) return;
    const interactive = e.target?.closest?.('a,button,input,select,textarea,label,summary,[data-no-bg]');
    if (interactive && interactive !== canvas) return;
    stage.pointer.down = true;
    hooks.pointerdown?.(stage, { x: stage.pointer.x, y: stage.pointer.y }, e);
    if (stage.reduced) redraw();
  };

  document.addEventListener('visibilitychange', onVisibility);
  motionQuery.addEventListener('change', onMotion);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  document.documentElement.addEventListener('pointerleave', onLeave);

  function stop() {
    if (stopped) return;
    stopped = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    io.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    motionQuery.removeEventListener('change', onMotion);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    document.documentElement.removeEventListener('pointerleave', onLeave);
  }

  resize();
  schedule();
  return stage;
}

/** Small seeded PRNG (mulberry32) so layouts are reproducible across resizes. */
export function seeded(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pre-rendered soft glow, drawn with drawImage, far cheaper than shadowBlur. */
export function glowSprite(rgb, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`);
  grad.addColorStop(0.35, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.35)`);
  grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
