// What every shell shares (V3, 2026-12-22: moved out of shell.js so the portal-only build,
// src/portal/shell.js, reuses it): the brand lockup, the borrower frame and the render loop.
//
// Render model: one store. Any store change or route change schedules ONE render on the next
// microtask. A render rebuilds #view from the route handler; overlays (modals, toasts, drawer)
// live outside #view so they survive. Focus and caret in a re-rendered input are restored.

import logoWhiteSvg from '../assets/mba_logo_white.svg';
import { BRAND, LEGAL_NAME } from '../core/config.js';
import { h, closeAllModals } from '../ui/kit.js';
import { logoWaves } from '../ui/logo-waves.js';

export const LOGO_WHITE_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoWhiteSvg)}`;

/** The brand lockup: logo mark + wordmark + product name. */
export function brandLockup({ product = 'Payment Portal', onClick = null } = {}) {
  return h('a', { href: '#/', class: 'lockup', attrs: { 'aria-label': `${BRAND} ${product} — home` }, on: { click: (e) => { e.preventDefault(); onClick?.(); } } },
    h('img', { class: 'lockup-logo', src: LOGO_WHITE_URL, alt: '', width: 44, height: 44 }),
    h('span', { class: 'lockup-text' },
      h('span', { class: 'lockup-brand' }, BRAND),
      h('span', { class: 'lockup-product' }, product)));
}

/** Borrower backdrop (V2: the logo's wave lines, moving; v2-depth.css) + centred ~520px column. */
export function borrowerFrame(contentEl) {
  return h('div', { class: 'bframe', testid: 'borrower-frame' },
    h('div', { class: 'bframe-deco', attrs: { 'aria-hidden': 'true' } }, logoWaves()),
    h('main', { class: 'bcol', id: 'main', attrs: { tabindex: '-1' } }, contentEl),
    h('p', { class: 'bframe-legal' }, `${LEGAL_NAME} · Demo`));
}

// --------------------------------------------------------------------------------------------
// Render loop

function focusKey(el) {
  if (!el || el === document.body) return null;
  if (el.dataset?.testid) return `[data-testid="${CSS.escape(el.dataset.testid)}"]`;
  if (el.id) return `#${CSS.escape(el.id)}`;
  return null;
}

/**
 * mountFrame(ctx, root, chrome) — wires store + router to the DOM.
 * chrome = {ui: {drawerOpen, drawerShown}, chromeKeys: testids that keep focus across a route change,
 *           renderTop(ctx, view) → [elements], renderDrawer(ctx) → element, renderAside?(ctx) → element|null}.
 * ctx.renderRoute(route) must return {view, el}; it is provided by main.js.
 */
export function mountFrame(ctx, root, { ui: shellUi, chromeKeys = [], renderTop, renderDrawer, renderAside = null }) {
  const bannerSlot = h('div', { class: 'shell-top' });
  const viewSlot = h('div', { id: 'view', class: 'view' });
  const drawerSlot = h('div', { class: 'drawer-slot' });
  const skip = h('a', { href: '#main', class: 'skip', on: { click: (e) => { e.preventDefault(); document.getElementById('main')?.focus(); } } }, 'Skip to content');
  const asideSlot = renderAside ? h('div', { class: 'aside-slot' }) : null;
  root.replaceChildren(...[skip, bannerSlot, viewSlot, asideSlot, drawerSlot].filter(Boolean));

  let scheduled = false;
  let lastPath = null;
  // ctx.entering (2026-11-26): true for the first render of a screen (route change), false for a
  // re-render of the same screen (store change). Screens run entrance motion only when it is true,
  // so a bell click or a webhook never replays it. (V2 has no look switch, so no other trigger.)
  const bannerKeys = new Set(chromeKeys.map((k) => `[data-testid="${k}"]`));

  let lastShellH = 0;
  let lastBannerH = 0;
  function measureShell() {
    // --banner-h (Task 10): lets narrow layouts keep the DEMO banner pinned (C15) while the
    // header scrolls away — see integration.css.
    const bh = bannerSlot.firstElementChild ? bannerSlot.firstElementChild.offsetHeight : 0;
    if (bh && bh !== lastBannerH) {
      lastBannerH = bh;
      document.documentElement.style.setProperty('--banner-h', `${bh}px`);
    }
    const hgt = bannerSlot.offsetHeight;
    if (hgt && hgt !== lastShellH) {
      lastShellH = hgt;
      document.documentElement.style.setProperty('--shell-h', `${hgt}px`);
    }
  }
  window.addEventListener('resize', measureShell);

  function render() {
    scheduled = false;
    const route = ctx.router.current();
    if (!route) return;
    const active = document.activeElement;
    const key = viewSlot.contains(active) || bannerSlot.contains(active) ? focusKey(active) : null;
    const sel = key && 'selectionStart' in active ? (() => { try { return [active.selectionStart, active.selectionEnd]; } catch { return null; } })() : null;

    const routeChanged = route.hash !== lastPath;
    ctx.entering = routeChanged;
    const { view, el } = ctx.renderRoute(route);
    document.documentElement.dataset.view = view;
    bannerSlot.replaceChildren(...renderTop(ctx, view));
    viewSlot.replaceChildren(el);
    viewSlot.className = `view view-${view}`;
    drawerSlot.replaceChildren(shellUi.drawerOpen ? renderDrawer(ctx) : '');
    shellUi.drawerShown = shellUi.drawerOpen;
    if (asideSlot) asideSlot.replaceChildren(renderAside(ctx) || '');

    measureShell();
    lastPath = route.hash;
    // Same screen re-rendered: put focus (and caret) back where the user was.
    // New screen: scroll to top and move focus to the page title (WCAG focus-on-route-change),
    // unless the user is in the shell chrome (toggle, banner), which keeps its focus.
    const restore = key && (!routeChanged || bannerKeys.has(key)) ? document.querySelector(key) : null;
    if (restore) {
      if (restore !== document.activeElement) {
        restore.focus({ preventScroll: true });
        if (sel && 'setSelectionRange' in restore) { try { restore.setSelectionRange(sel[0], sel[1]); } catch { /* not a text input */ } }
      }
    }
    if (routeChanged) {
      viewSlot.querySelector('.mpage, .bcol')?.classList.add('mba-anim-rise');
    }
    if (!restore && routeChanged) {
      window.scrollTo(0, 0);
      const target = viewSlot.querySelector('[data-testid="page-title"]') || document.getElementById('main');
      if (target && !document.querySelector('.modal-backdrop')) target.focus({ preventScroll: true });
    }
    document.documentElement.dataset.appReady = '1';
  }

  ctx.rerender = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(render);
  };

  ctx.store.subscribe(() => ctx.rerender());
  document.addEventListener('click', () => { if (shellUi.drawerOpen) { shellUi.drawerOpen = false; ctx.rerender(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && shellUi.drawerOpen) { shellUi.drawerOpen = false; ctx.rerender(); } });

  // A modal never sits over a different page: any real hash change (Back/Forward, a link, a
  // hero shortcut) closes every open modal. Re-running the same hash (router.go to the current
  // route) keeps them. modal.close() is idempotent, so modals that also close themselves on
  // hashchange (the payout modal) are not closed twice.
  let lastRouteHash = null;
  ctx.router.start((route) => {
    if (lastRouteHash !== null && route.hash !== lastRouteHash) closeAllModals();
    lastRouteHash = route.hash;
    ctx.onRoute?.(route);
    ctx.rerender();
  });
}
