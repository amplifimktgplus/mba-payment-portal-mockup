// Motion helpers for the two redesign concepts. Every one is a no-op under prefers-reduced-motion, and
// every frame loop stops itself once its element leaves the page (each render rebuilds the screen).

export const calm = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const canHover = () => Boolean(window.matchMedia?.('(hover: hover)').matches);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Calls draw(seconds) each frame while el is on the page and on screen. keep: el is reused by later renders. */
export function loop(el, draw, { keep = false } = {}) {
  let seen = true;
  let id = 0;
  const io = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen && !id) id = requestAnimationFrame(tick);
  });
  function tick(ms) {
    id = 0;
    if (!el.isConnected) { if (!keep) io.disconnect(); return; }
    if (!seen) return;
    draw(ms / 1000);
    id = requestAnimationFrame(tick);
  }
  requestAnimationFrame(() => { io.observe(el); if (!id) id = requestAnimationFrame(tick); });
}

/** Eases --px / --py (-1..1) on el toward the pointer's position over area. */
export function parallax(area, el) {
  if (calm() || !canHover()) return;
  let tx = 0; let ty = 0; let x = 0; let y = 0; let id = 0;
  const step = () => {
    x += (tx - x) * 0.09; y += (ty - y) * 0.09;
    el.style.setProperty('--px', x.toFixed(4));
    el.style.setProperty('--py', y.toFixed(4));
    id = el.isConnected && Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(step) : 0;
  };
  const aim = (a, b) => { tx = a; ty = b; if (!id) id = requestAnimationFrame(step); };
  area.addEventListener('pointermove', (e) => {
    const r = area.getBoundingClientRect();
    aim(clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1));
  });
  area.addEventListener('pointerleave', () => aim(0, 0));
}

/** Keeps --mx / --my (px) on el at the pointer, for CSS spotlights. */
export function spotlight(el) {
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
    el.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
  });
  return el;
}

/** The element leans toward the pointer while it is over it. */
export function magnet(el, pull = 0.22) {
  if (calm() || !canHover()) return el;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.translate = `${((e.clientX - r.left - r.width / 2) * pull).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * pull).toFixed(1)}px`;
  });
  el.addEventListener('pointerleave', () => { el.style.translate = ''; });
  return el;
}

/** [data-fx] elements below the fold rise in as they scroll into view, on the first render only. */
export function reveal(root, entering) {
  if (!entering || calm()) return;
  root.classList.add('is-entering');
  requestAnimationFrame(() => {
    const io = new IntersectionObserver((list) => {
      for (const e of list) if (e.isIntersecting) { e.target.classList.remove('fx-wait'); io.unobserve(e.target); }
    }, { rootMargin: '100000px 0px -8% 0px' }); // anything already scrolled past counts too, so a fast scroll never leaves a gap
    for (const el of root.querySelectorAll('[data-fx]')) {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.92) continue;
      el.classList.add('fx-wait');
      io.observe(el);
    }
  });
}

/** Scrolls to the reference field and focuses it. */
export function toReference() {
  const input = document.querySelector('[data-testid="ref-input"]');
  input?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  input?.focus({ preventScroll: true });
}

/**
 * Steps chosen by scroll or by click. When CSS pins the section (it is much taller than the window) the scroll
 * position picks the step and a click scrolls there; otherwise a click picks it. Returns pick(i).
 * onScroll(0..1) runs while pinned.
 */
export function pinSteps(track, count, show, onScroll = null) {
  const pinned = () => track.offsetHeight > window.innerHeight * 1.8;
  const room = () => track.offsetHeight - window.innerHeight;
  if (!calm()) {
    loop(track, () => {
      if (!pinned()) return;
      const p = Math.min(0.999, Math.max(0, -track.getBoundingClientRect().top / room()));
      onScroll?.(p);
      show(Math.floor(p * count));
    });
  }
  return (i) => {
    if (!pinned()) { show(i); return; }
    window.scrollTo({ top: track.getBoundingClientRect().top + window.scrollY + room() * ((i + 0.5) / count), behavior: calm() ? 'auto' : 'smooth' });
  };
}
