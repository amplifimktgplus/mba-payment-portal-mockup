// Concept B's live background: the 49 lines of MBA's logo drawn on a canvas. They sway on their own, bend
// away from the pointer, ripple from a click or tap, and light up line by line as a reference is typed.
import { LOGO_WAVES, lighten } from '../ui/logo-waves.js';
import { calm, loop } from './conceptFx.js';

const POINTS = 52;
const NS = 'http://www.w3.org/2000/svg';
let sampled = null;
const sample = () => LOGO_WAVES.map(([colour, d]) => {
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  const len = p.getTotalLength();
  const pts = Array.from({ length: POINTS - 2 }, (_, i) => { const q = p.getPointAtLength((len * i) / (POINTS - 3)); return [q.x, q.y]; });
  // One more point past each end, so no line visibly stops inside the hero.
  const past = ([ax, ay], [bx, by]) => { const d = Math.hypot(ax - bx, ay - by) || 1; return [ax + ((ax - bx) / d) * 90, ay + ((ay - by) / d) * 90]; };
  pts.unshift(past(pts[0], pts[1]));
  pts.push(past(pts.at(-1), pts.at(-2)));
  return { colour: lighten(colour, 0.35), hot: lighten(colour, 0.75), pts };
});

/** Returns {el, set(0..1), pulse(clientX, clientY)}. area is the element whose pointer moves the lines. */
export function waveField(area) {
  sampled ??= sample();
  const el = document.createElement('canvas');
  el.className = 'cb-waves';
  el.setAttribute('aria-hidden', 'true');
  const g = el.getContext('2d');
  const mouse = { x: 0, y: 0, on: 0, want: 0 };
  let ripples = [];
  let level = 0;
  let want = 0;
  let W = 0; let H = 0;

  function draw(t) {
    const w = el.clientWidth; const ht = el.clientHeight;
    if (!w || !ht) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== W || ht !== H || el.width !== Math.round(w * dpr)) { W = w; H = ht; el.width = Math.round(w * dpr); el.height = Math.round(ht * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    level += (want - level) * 0.08;
    mouse.on += (mouse.want - mouse.on) * 0.08;
    ripples = ripples.filter((r) => t - r.t < 1.8);
    const k = Math.max(W * 1.25, 1150) / 222;
    const ox = W / 2 - 49 * k; const oy = H * 0.5 - 84 * k;
    sampled.forEach((ln, n) => {
      const lit = Math.min(1, Math.max(0, level * 49 - n));
      g.strokeStyle = lit > 0.5 ? ln.hot : ln.colour;
      g.globalAlpha = 0.5 + lit * 0.45;
      g.lineWidth = 1.2 + lit * 0.9;
      g.beginPath();
      let lx = 0; let ly = 0;
      for (let i = 0; i < POINTS; i += 1) {
        let x = ox + ln.pts[i][0] * k;
        let y = oy + ln.pts[i][1] * k + Math.sin(t * 0.7 + n * 0.09 + i * 0.16) * (9 + level * 7);
        if (mouse.on > 0.01) {
          const dx = x - mouse.x; const dy = y - mouse.y; const d2 = dx * dx + dy * dy;
          const f = (Math.exp(-d2 / 26000) * 62 * mouse.on) / (Math.sqrt(d2) + 12);
          x += dx * f; y += dy * f;
        }
        for (const r of ripples) {
          const dx = x - r.x; const dy = y - r.y; const d = Math.hypot(dx, dy) + 0.01; const age = t - r.t;
          const f = (Math.exp(-((d - age * 620) ** 2) / 5200) * 34 * (1 - age / 1.8)) / d;
          x += dx * f; y += dy * f;
        }
        if (i === 0) g.moveTo(x, y); else g.quadraticCurveTo(lx, ly, (lx + x) / 2, (ly + y) / 2);
        lx = x; ly = y;
      }
      g.stroke();
    });
    g.globalAlpha = 1;
  }

  const pulse = (cx, cy) => {
    if (calm()) return;
    const r = el.getBoundingClientRect();
    ripples = [...ripples.slice(-3), { x: cx - r.left, y: cy - r.top, t: performance.now() / 1000 }];
  };
  if (calm()) {
    const once = () => { if (!el.isConnected) { window.removeEventListener('resize', once); return; } level = want; draw(0); };
    requestAnimationFrame(() => { once(); window.addEventListener('resize', once); });
    return { el, set: (v) => { want = v; once(); }, pulse };
  }
  area.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.want = 1; });
  area.addEventListener('pointerleave', () => { mouse.want = 0; });
  area.addEventListener('pointerdown', (e) => pulse(e.clientX, e.clientY));
  loop(el, draw, { keep: true });
  return { el, set: (v) => { want = v; }, pulse };
}
