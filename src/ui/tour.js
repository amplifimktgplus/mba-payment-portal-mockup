// The one-minute MBA tour (V2, design §7.6, C9; plan Task 9). Six stops: Home's tasks → Needs your
// attention → the menu → More tools → Search → "Viewing as". It never starts on its own: Home's
// "First time here?" card, Help → Take the tour, or Demo tools → Start the MBA tour.
// - Each stop highlights its element and says one or two sentences, with Back / Next / Skip the
//   tour (Done on the last stop). It moves to Home first when started elsewhere.
// - Keyboard and screen readers: a modal dialog (Tab stays inside it; each stop's words are read out
//   as they change). Esc closes it, and focus returns to where it was started.
// - Finishing or skipping sets `taken`, so Home's card says "Take the tour again"; Home's "Not now"
//   sets `dismissed`, which hides the card. Both live in this browser under mba-portal-v2:tour
//   (V2's own key; V1's keys are never read or written). Reset demo clears them (resetTourFlags).
// - At 768 px and below the menu and More tools are the phone dock's (NARROW_TARGETS).
// Styles: styles/v2-tour.css.

import { h, btn, closeAllModals } from './kit.js';
import { safeLocalStorage } from '../core/store.js';

export const TOUR_KEY = 'mba-portal-v2:tour';

/** The six stops, in order (plan Task 9: exactly this copy). */
export const TOUR_STOPS = Object.freeze([
  Object.freeze({ id: 'tasks', target: '[data-testid="home-tasks"]', title: 'Start here', text: 'Pick what you need to do. Each task takes you through it step by step.' }),
  Object.freeze({ id: 'attention', target: '[data-testid="home-attention"]', title: 'Needs your attention', text: 'Things waiting on you, each with one button.' }),
  Object.freeze({ id: 'menu', target: '[data-testid="mba-nav"]', title: 'The menu', text: 'Borrowers, payment plans and payments: the places you\'ll use most.' }),
  Object.freeze({ id: 'more', target: '[data-testid="nav-more"]', title: 'More tools', text: 'Everything else: requests, creditors, portfolios, reconciliation, reports, remittances and settings.' }),
  Object.freeze({ id: 'search', target: '[data-testid="global-search"]', title: 'Search', text: 'Find anyone by name, reference or mobile number.' }),
  Object.freeze({ id: 'role', target: '[data-testid="role-switcher"]', title: 'Viewing as', text: 'Demo only: switch roles to see what each person at MBA can do.' }),
]);

/** At 768 px and below (where the phone dock replaces the menu) these stops point at the dock. */
export const NARROW_TARGETS = Object.freeze({ menu: '[data-testid="mba-dock"]', more: '[data-testid="dock-more"]' });
const NARROW = '(max-width: 768px)';

// ------------------------------------------------------------------------------------------------
// The browser's memory of the tour: { taken, dismissed }

const NOT_YET = Object.freeze({ taken: false, dismissed: false });
let memoryFlags = { ...NOT_YET }; // used when the browser blocks storage (and in Node without one)
let defaultStorage;
/** storage: a Storage-like object, null for none (memory only), or omitted for this browser's. */
function storageOf(storage) {
  if (storage !== undefined) return storage;
  if (defaultStorage === undefined) defaultStorage = safeLocalStorage();
  return defaultStorage;
}

/** { taken, dismissed }: false unless stored as true. */
export function tourFlags(storage) {
  const s = storageOf(storage);
  if (!s) return { ...memoryFlags };
  try {
    const v = JSON.parse(s.getItem(TOUR_KEY) || 'null');
    return { taken: v?.taken === true, dismissed: v?.dismissed === true };
  } catch {
    return { ...NOT_YET };
  }
}

/** Sets one flag ('taken' or 'dismissed') and returns the flags. */
export function setTourFlag(name, value, storage) {
  if (name !== 'taken' && name !== 'dismissed') throw new Error(`setTourFlag: use taken or dismissed, not ${name}`);
  const s = storageOf(storage);
  const next = { ...tourFlags(s), [name]: value === true };
  if (!s) {
    memoryFlags = next;
    return next;
  }
  try {
    s.setItem(TOUR_KEY, JSON.stringify(next));
  } catch {
    memoryFlags = next; // quota or access error: this session only
  }
  return next;
}

/** Forgets the tour (Reset demo): only V2's own key is removed. */
export function resetTourFlags(storage) {
  memoryFlags = { ...NOT_YET };
  const s = storageOf(storage);
  if (!s) return;
  try { s.removeItem(TOUR_KEY); } catch { /* storage blocked: memory only */ }
}

// ------------------------------------------------------------------------------------------------
// The tour on screen

let active = null;

/** True while the tour is on screen. */
export const isTourOpen = () => !!active;

/** What to focus when the tour closes: an element, or a testid to find again after a re-render. */
function focusRef(returnFocus) {
  if (typeof returnFocus === 'string') return { el: null, testid: returnFocus };
  const el = returnFocus || document.activeElement;
  return { el: el && el !== document.body ? el : null, testid: el?.dataset?.testid || null };
}
function restoreFocus(ref) {
  const el = ref.el && document.contains(ref.el) ? ref.el : ref.testid ? document.querySelector(`[data-testid="${ref.testid}"]`) : null;
  el?.focus({ preventScroll: true });
}

/** Runs then() once fn() is truthy (checked every frame, up to 3 s). */
function whenReady(fn, then) {
  const end = Date.now() + 3000;
  const tick = () => {
    if (fn()) then();
    else if (Date.now() < end) requestAnimationFrame(tick);
  };
  tick();
}

/**
 * Starts the tour (on Home: it goes there first when needed). returnFocus: where focus goes when it
 * closes, as an element or a testid (default: the element focused now).
 */
export function startTour(ctx, { returnFocus = null } = {}) {
  stopTour();
  closeAllModals();
  const back = focusRef(returnFocus);
  const ready = () => document.querySelector(TOUR_STOPS[0].target);
  if (ctx.router.current()?.path !== '/m/home' || !ready()) ctx.router.go('#/m/home');
  whenReady(ready, () => openTour(ctx, back));
}

/** Removes the tour from the screen (no flag changes). */
export function stopTour() {
  if (!active) return;
  cancelAnimationFrame(active.raf);
  active.layer.remove();
  active = null;
}

function targetOf(stop) {
  const narrow = window.matchMedia?.(NARROW).matches;
  return document.querySelector((narrow && NARROW_TARGETS[stop.id]) || stop.target);
}

/** The bottom edge of the pinned chrome (banner, header, top bar) that covers the page as it scrolls.
 *  At 720 px and below only the DEMO banner is pinned (integration.css); the header and top bar scroll. */
function chromeBottom() {
  let bottom = 0;
  for (const q of ['.shell-top', '.shell-top > .banner', '.mtop']) {
    const n = document.querySelector(q);
    if (!n) continue;
    const pos = getComputedStyle(n).position;
    if (pos === 'sticky' || pos === 'fixed') bottom = Math.max(bottom, n.getBoundingClientRect().bottom);
  }
  return bottom;
}

/** True when the element sits in chrome that stays on screen (a sticky or fixed ancestor-or-self). */
function pinned(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const pos = getComputedStyle(n).position;
    if (pos === 'sticky' || pos === 'fixed') return true;
  }
  return false;
}

/** Scrolls the page (instantly) so a stop's element sits clear of the pinned chrome, when it can.
 *  Task 12: pinned chrome is never scrolled to; on a phone the top bar (Search, Viewing as) is not
 *  pinned, so after the first stops scroll down it is brought back on screen like any element. */
function bringIntoView(el) {
  if (pinned(el)) return;
  const r = el.getBoundingClientRect();
  const top = chromeBottom() + 16;
  const bottom = window.innerHeight - 16;
  if (r.top < top) window.scrollBy(0, r.top - top);
  else if (r.bottom > bottom) window.scrollBy(0, Math.min(r.top - top, r.bottom - bottom));
}

function openTour(ctx, back) {
  const stepEl = h('p', { class: 'tour-step', testid: 'tour-step' });
  const titleEl = h('h2', { class: 'tour-title', id: 'tour-title', testid: 'tour-title' });
  const textEl = h('p', { class: 'tour-text', id: 'tour-text', testid: 'tour-text' });
  const actions = h('div', { class: 'tour-actions' });
  const card = h('div', {
    class: 'tour', testid: 'tour',
    attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tour-title', 'aria-describedby': 'tour-text' },
  },
  h('div', { class: 'tour-words', attrs: { 'aria-live': 'polite' } }, stepEl, titleEl, textEl),
  actions);
  const spot = h('div', { class: 'tour-spot', attrs: { 'aria-hidden': 'true' } });
  // is-entering: the first placement appears in place (no glide in from the corner).
  const layer = h('div', { class: 'tour-layer is-entering', testid: 'tour-layer' }, spot, card);
  // The page under the tour can't be used until it closes (Esc, Skip or Done).
  layer.addEventListener('mousedown', (e) => { if (!card.contains(e.target)) e.preventDefault(); });
  layer.addEventListener('keydown', onKey);
  document.body.appendChild(layer);
  active = { ctx, back, index: 0, layer, card, spot, stepEl, titleEl, textEl, actions, raf: 0, last: '' };
  show(0, 'next');
  follow();
  requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.remove('is-entering')));
}

/** Shows stop i; focus goes to its Next (Done) button, or to Back when Back was used. */
function show(i, focus) {
  const a = active;
  if (!a) return;
  a.index = i;
  a.last = '';
  const stop = TOUR_STOPS[i];
  const last = i === TOUR_STOPS.length - 1;
  a.stepEl.textContent = `${i + 1} of ${TOUR_STOPS.length}`;
  a.titleEl.textContent = stop.title;
  a.textEl.textContent = stop.text;
  const backBtn = i > 0 ? btn('Back', { variant: 'secondary', size: 'sm', icon: 'chevronLeft', testid: 'tour-back', onClick: () => show(i - 1, 'back') }) : null;
  const nextBtn = last
    ? btn('Done', { variant: 'primary', size: 'sm', testid: 'tour-done', onClick: () => close(true) })
    : btn('Next', { variant: 'primary', size: 'sm', iconRight: 'chevronRight', testid: 'tour-next', onClick: () => show(i + 1, 'next') });
  const skipBtn = last ? null : btn('Skip the tour', { variant: 'ghost', size: 'sm', testid: 'tour-skip', onClick: () => close(true) });
  a.actions.replaceChildren(...[skipBtn, h('span', { class: 'tour-nav' }, backBtn, nextBtn)].filter(Boolean));
  const el = targetOf(stop);
  if (el) bringIntoView(el);
  place(a);
  (focus === 'back' && backBtn ? backBtn : nextBtn).focus({ preventScroll: true });
}

/** Esc closes; Tab and Shift+Tab stay inside the tour. */
function onKey(e) {
  if (!active) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    close(false);
    return;
  }
  if (e.key !== 'Tab') return;
  const items = [...active.card.querySelectorAll('button:not([disabled])')];
  if (!items.length) return;
  const first = items[0];
  const lastItem = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastItem.focus(); } else if (!e.shiftKey && document.activeElement === lastItem) { e.preventDefault(); first.focus(); } else if (!active.card.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
}

/** Closes the tour. Skip and Done mark it taken (Home's card then offers it again); Esc does not. */
function close(taken) {
  const a = active;
  if (!a) return;
  if (taken) setTourFlag('taken', true);
  stopTour();
  a.ctx.rerender();
  // After the re-render (Home's card may have changed): back to where the tour was started.
  requestAnimationFrame(() => requestAnimationFrame(() => restoreFocus(a.back)));
}

/** Keeps the highlight and the card on the stop's element while the tour is open (re-renders,
 *  resizing and scrolling move it). */
function follow() {
  const a = active;
  if (!a) return;
  place(a);
  a.raf = requestAnimationFrame(follow);
}

/** The highlight around the stop's element, and the card beside it: below, above, to the right,
 *  or at the foot of the screen when the element fills it. */
function place(a) {
  const el = targetOf(TOUR_STOPS[a.index]);
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const r = el ? el.getBoundingClientRect() : null;
  const key = r ? [a.index, r.top, r.left, r.width, r.height, vw, vh, a.card.offsetHeight].map(Math.round).join(',') : `none,${vw},${vh}`;
  if (key === a.last) return;
  a.last = key;
  const m = 16;
  const cw = a.card.offsetWidth;
  const ch = a.card.offsetHeight;
  if (!r || r.width === 0 || r.height === 0) {
    a.layer.classList.add('no-spot');
    Object.assign(a.card.style, { left: `${Math.round((vw - cw) / 2)}px`, top: `${Math.round(Math.max(m, (vh - ch) / 2))}px` });
    return;
  }
  a.layer.classList.remove('no-spot');
  const pad = 6;
  const top = Math.max(2, r.top - pad);
  const left = Math.max(2, r.left - pad);
  const right = Math.min(vw - 2, r.right + pad);
  const bottom = Math.min(vh - 2, r.bottom + pad);
  Object.assign(a.spot.style, { top: `${top}px`, left: `${left}px`, width: `${Math.max(0, right - left)}px`, height: `${Math.max(0, bottom - top)}px` });
  let x = Math.min(Math.max(m, left), vw - cw - m);
  let y;
  if (bottom + 12 + ch <= vh - m) y = bottom + 12; // below
  else if (top - 12 - ch >= m) y = top - 12 - ch; // above
  else if (vw - right - 12 >= cw + m) { x = right + 12; y = Math.min(Math.max(m, top), vh - ch - m); } // to the right
  else y = vh - ch - m; // at the foot of the screen, over the element
  Object.assign(a.card.style, { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` });
}
