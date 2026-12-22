// App shell (D§5.1): DEMO banner + Demo tools drawer (C4), header with logo + view toggle,
// and the render loop that maps the current route into the page.
//
// The render loop, the lockup and the borrower frame are shared with V3: ./frame.js.

import { BANNER_TEXT } from '../core/config.js';
import { DEMO_NOW, fmtDateTime } from '../core/clock.js';
import { HEROES } from '../data/seed.js';
import { h, btn, icon, segmented, toast, confirmDialog, closeAllModals, clearMemo, borrowerName } from '../ui/kit.js';
import { installLayoutListeners, resetLayoutUi } from '../mba/layout.js';
import { bui } from '../borrower/parts.js';
import { playSplash } from '../ui/splash.js';
import { startTour, stopTour, resetTourFlags } from '../ui/tour.js';
import { brandLockup, borrowerFrame, mountFrame } from './frame.js';

export { brandLockup, borrowerFrame };

const shellUi = { drawerOpen: false };

// --------------------------------------------------------------------------------------------
// Demo tools drawer

function heroAccountName(state, hero) {
  const a = state.accounts[hero.accountId];
  return a ? borrowerName(a) : hero.key;
}

/**
 * Opens a hero scenario (D§8 shortcuts). Borrower heroes start a fresh borrower session.
 * V2 Task 11 (design §8.2, §10): Juan's (entry 'inbox') starts the QR journey from his demo inbox.
 * Demo tools first send the plan's email as the agent when none has gone out for what is due
 * (demoSendEmail), then the Borrower view opens at #/b/inbox?account=<id>.
 */
export function openHero(ctx, hero) {
  const { store, actions, router } = ctx;
  shellUi.drawerOpen = false;
  closeAllModals();
  if (hero.view === 'mba') {
    router.go(hero.route || `#/m/accounts/${hero.accountId}`);
    return;
  }
  actions.exitBorrower(store);
  if (hero.entry === 'inbox') {
    const sent = actions.demoSendEmail(store, hero.accountId);
    if (!sent.ok) toast(sent.message, { kind: 'warn', testid: 'hero-toast' });
    router.go(`#/b/inbox?account=${hero.accountId}`);
    return;
  }
  if (hero.entry === 'ref') {
    // Manual path: land on B0 (reference entry) with the reference typed in; the presenter
    // presses Continue. B0 shows nothing about the account, so the privacy rule holds.
    Object.assign(bui(), { refValue: hero.ref, refError: null });
    router.go('#/b');
    return;
  }
  router.go(`#/b/t/${hero.token}`);
}

function renderDrawer(ctx) {
  const state = ctx.store.get();
  const close = () => { shellUi.drawerOpen = false; ctx.rerender(); };
  const heroes = h('ul', { class: 'heroes' });
  for (const hero of HEROES) {
    heroes.appendChild(h('li', {},
      h('button', {
        type: 'button',
        class: 'hero-btn',
        testid: `hero-${hero.key}`,
        on: { click: () => openHero(ctx, hero) },
      },
      h('span', { class: 'hero-name' }, heroAccountName(state, hero)),
      h('span', { class: 'hero-label' }, hero.label),
      h('span', { class: ['hero-view', `is-${hero.view}`] }, hero.view === 'mba' ? 'MBA view' : 'Borrower'),
      icon('chevronRight', { size: 16, cls: 'hero-go' }))));
  }

  const delay = segmented({
    label: 'Pending payment resolution',
    value: state.demo.pendingDelay,
    variant: 'dark',
    testid: 'pending-delay',
    items: [
      { value: 'auto', label: 'Auto (8 s)', testid: 'delay-auto' },
      { value: 'manual', label: 'Manual', testid: 'delay-manual' },
    ],
    onChange: (v) => {
      ctx.actions.setPendingDelay(ctx.store, v);
      toast(v === 'auto' ? 'Pending payments now resolve on their own after 8 seconds.' : 'Pending payments now wait until you resolve them in MBA view → Payments.', { kind: 'info', testid: 'delay-toast' });
    },
  });

  const panel = h('aside', {
    class: ['drawer', { 'mba-anim-rise': !shellUi.drawerShown }],
    testid: 'demo-drawer',
    attrs: { role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'drawer-title' },
    on: { click: (e) => e.stopPropagation() },
  },
  h('header', { class: 'drawer-head' },
    h('div', {}, h('div', { class: 'eyebrow eyebrow-on-dark' }, 'Presenter only'), h('h2', { class: 'drawer-title', id: 'drawer-title' }, 'Demo tools')),
    btn(null, { variant: 'on-dark', icon: 'x', title: 'Close demo tools', testid: 'demo-tools-close', onClick: close })),
  h('div', { class: 'drawer-body' },
    h('section', { class: 'drawer-sec' },
      h('h3', { class: 'drawer-label' }, 'Scenarios'),
      h('p', { class: 'drawer-help' }, 'Each shortcut opens that person’s situation. Borrower scenarios start a fresh session.'),
      heroes),
    h('section', { class: 'drawer-sec' },
      h('h3', { class: 'drawer-label' }, 'Pending payment resolution'),
      delay,
      h('p', { class: 'drawer-help' }, 'Manual: a pending payment stays pending until you simulate the webhook in MBA view.')),
    h('section', { class: 'drawer-sec' },
      h('h3', { class: 'drawer-label' }, 'Demo clock'),
      h('div', { class: 'clock', testid: 'demo-clock' }, icon('clock', { size: 18 }), h('span', { class: 'num' }, `${fmtDateTime(DEMO_NOW)} PHT`), h('span', { class: 'clock-fixed' }, 'Fixed')),
      h('p', { class: 'drawer-help' }, 'Due dates, overdue and expiry states are computed against this fixed date.')),
    h('section', { class: 'drawer-sec' },
      h('h3', { class: 'drawer-label' }, 'Intro'),
      h('p', { class: 'drawer-help' }, 'The opening animation plays once per browser session. Replay it just before you present.'),
      btn('Replay intro', { variant: 'on-dark', testid: 'replay-intro', onClick: () => { close(); playSplash({ force: true }); } })),
    // V2 Task 9 (design §10, C9): the MBA tour, on demand; focus comes back to Demo tools after it.
    h('section', { class: 'drawer-sec' },
      h('h3', { class: 'drawer-label' }, 'Tour'),
      h('p', { class: 'drawer-help' }, 'A one-minute tour of the MBA view: Home, the menu, search and roles. It opens on Home.'),
      btn('Start the MBA tour', { variant: 'on-dark', icon: 'play', testid: 'demo-start-tour', onClick: () => { close(); startTour(ctx, { returnFocus: 'demo-tools' }); } })),
    h('section', { class: 'drawer-sec' },
      h('h3', { class: 'drawer-label' }, 'Data'),
      h('p', { class: 'drawer-help', testid: 'storage-mode' }, ctx.store.persistent
        ? 'Changes are saved in this browser, so a reload keeps your place.'
        : 'This browser blocks storage, so changes last until the page reloads.'),
      btn('Reset demo', {
        variant: 'danger', icon: 'refresh', testid: 'reset-demo',
        onClick: () => confirmDialog({
          title: 'Reset the demo?',
          message: 'This restores the starting data: every payment, link and change made in this session is undone.',
          confirmLabel: 'Reset demo',
          variant: 'danger',
          testid: 'reset-confirm',
          onConfirm: () => resetDemo(ctx),
        }),
      }))));
  return h('div', { class: 'drawer-layer', on: { click: close } }, panel);
}

/** Restores the seed and returns to the current view's start screen. V2 Task 9: the tour is
 *  forgotten too, so Home's "First time here?" card comes back. V2 Task 11 (design §10): the seed
 *  brings back role Agent, the MBA view's route #/m/home, an empty borrower session (and so an
 *  empty demo inbox); clearMemo() drops the borrower screens' and the inbox's view state. */
export function resetDemo(ctx) {
  shellUi.drawerOpen = false;
  closeAllModals();
  clearMemo();
  resetLayoutUi();
  stopTour();
  resetTourFlags();
  ctx.store.reset();
  const s = ctx.store.get();
  const view = ctx.router.current()?.view || s.view;
  ctx.router.go(s.lastRoute[view] || '#/m/home');
  toast('Demo reset to the starting data.', { kind: 'ok', testid: 'reset-toast' });
}

// --------------------------------------------------------------------------------------------
// Banner + header

function renderBanner(ctx) {
  return h('div', { class: 'banner', testid: 'demo-banner', attrs: { role: 'note' } },
    h('div', { class: 'banner-inner' },
      icon('alert', { size: 16, cls: 'banner-icon' }),
      h('span', { class: 'banner-text', testid: 'banner-text' }, BANNER_TEXT),
      h('button', {
        type: 'button',
        class: ['banner-tools', { 'is-on': shellUi.drawerOpen }],
        testid: 'demo-tools',
        attrs: { 'aria-expanded': shellUi.drawerOpen ? 'true' : 'false' },
        on: { click: (e) => { e.stopPropagation(); shellUi.drawerOpen = !shellUi.drawerOpen; ctx.rerender(); } },
      }, icon('tool', { size: 16 }), h('span', {}, 'Demo tools'), icon(shellUi.drawerOpen ? 'chevronUp' : 'chevronDown', { size: 16 }))));
}

function renderHeader(ctx, view) {
  const toggle = segmented({
    label: 'Switch view',
    value: view,
    variant: 'dark',
    testid: 'view-toggle',
    items: [
      { value: 'borrower', label: 'Borrower view', icon: 'phoneDevice', testid: 'view-borrower' },
      { value: 'mba', label: 'MBA view', icon: 'monitor', testid: 'view-mba' },
    ],
    onChange: (v) => switchView(ctx, v),
  });
  return h('header', { class: 'hdr', testid: 'app-header' },
    h('div', { class: 'hdr-inner' },
      brandLockup({ product: view === 'mba' ? 'Collections back office' : 'Payment Portal' }),
      toggle));
}

/** Toggle: restores the last route used in that view (D§5.1). */
export function switchView(ctx, view) {
  const s = ctx.store.get();
  closeAllModals();
  ctx.router.go(s.lastRoute[view] || (view === 'mba' ? '#/m/home' : '#/b'));
}

/** mountShell(ctx, root): V2's shell (banner, header with the view toggle, Demo tools) on the shared frame. */
export function mountShell(ctx, root) {
  installLayoutListeners(ctx);
  mountFrame(ctx, root, {
    ui: shellUi,
    chromeKeys: ['view-borrower', 'view-mba', 'demo-tools'],
    renderTop: (c, view) => [renderBanner(c), renderHeader(c, view)],
    renderDrawer,
  });
}
