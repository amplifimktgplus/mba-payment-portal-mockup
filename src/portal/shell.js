// The portal-only shell (V3): DEMO banner, a header with no view switch, Demo tools, and the
// presenter's Data flow panel. The render loop, lockup and borrower frame are V2's (shell/frame.js).
// V4 has an MBA staff side (ctx.staff): the presenter switches sides in the DEMO bar or in Demo tools.

import { DEMO_NOW, fmtDateTime } from '../core/clock.js';
import { HEROES } from '../data/seed.js';
import { h, btn, icon, segmented, toast, closeAllModals, clearMemo, borrowerName } from '../ui/kit.js';
import { bui } from '../borrower/parts.js';
import { closeSmsToast } from '../borrower/screens.js';
import { playSplash } from '../ui/splash.js';
import { brandLockup, mountFrame } from '../shell/frame.js';

const BANNER = 'DEMO: no real payments. PayMongo and MBA’s CRM are simulated.';
const ui = { drawerOpen: false, flowOpen: false };
export const PORTAL_HEROES = HEROES.filter((x) => x.view === 'borrower');
export const intro = (force = false) => playSplash({ force, remember: false, tagline: 'Payment Portal' });

const setDrawer = (ctx, on) => { ui.drawerOpen = on; ctx.rerender(); };
const setFlow = (ctx, on) => { ui.flowOpen = on; ui.drawerOpen = false; ctx.rerender(); };

/** Ends the session and shows the landing page. */
function goHome(ctx) {
  closeAllModals();
  closeSmsToast();
  clearMemo();
  ctx.actions.exitBorrower(ctx.store);
  ctx.router.go('#/b');
}

function openHero(ctx, hero) {
  const { store, actions, router } = ctx;
  goHome(ctx);
  ui.drawerOpen = false;
  if (hero.entry === 'inbox') {
    const sent = actions.demoSendEmail(store, hero.accountId);
    if (!sent.ok) toast(sent.message, { kind: 'warn', testid: 'hero-toast' });
    router.go(`#/b/inbox?account=${hero.accountId}`);
  } else if (hero.entry === 'ref') {
    Object.assign(bui(), { refValue: hero.ref, refError: null });
    router.go('#/b');
  } else {
    router.go(`#/b/t/${hero.token}`);
  }
}

/** The payment on this borrower's loans that PayMongo has not confirmed yet, or null. */
function pendingAttempt(ctx) {
  const s = ctx.store.get();
  const mine = ctx.actions.borrowerAccounts(s).map((a) => a.id);
  return Object.values(s.attempts).find((a) => a.status === 'pending' && mine.includes(a.accountId)) || null;
}

/** Presenter only: whose screen is showing. Leaving a side keeps what is under way on it. */
function sideSwitch(ctx, key) {
  return segmented({
    label: 'Whose screen', testid: key, value: ctx.staff.owns(ctx.route) ? 'staff' : 'borrower',
    items: [{ value: 'borrower', label: 'Borrower', testid: `${key}-borrower` }, { value: 'staff', label: 'MBA staff', testid: `${key}-staff` }],
    onChange: (v) => { ui.drawerOpen = false; ctx.router.go(v === 'staff' ? ctx.staff.path(ctx) : '#/b'); },
  });
}

function renderHeader(ctx) {
  if (ctx.staff?.owns(ctx.route)) return ctx.staff.header(ctx);
  const lockup = brandLockup({ product: 'Payment Portal', onClick: () => goHome(ctx) });
  const help = btn('Get help', { variant: 'on-dark', icon: 'phone', testid: 'header-help', onClick: () => ctx.openSupport('general') });
  if (ctx.header) return ctx.header({ lockup, help });
  return h('header', { class: 'hdr', testid: 'app-header' }, h('div', { class: 'hdr-inner' }, lockup, help));
}

function renderTop(ctx) {
  return [
    h('div', { class: 'banner', testid: 'demo-banner', attrs: { role: 'note' } },
      h('div', { class: 'banner-inner' },
        icon('alert', { size: 16, cls: 'banner-icon' }),
        h('span', { class: 'banner-text', testid: 'banner-text' }, BANNER),
        ctx.staff ? h('div', { class: 'banner-side' }, sideSwitch(ctx, 'side')) : null,
        h('button', {
          type: 'button', class: ['banner-tools', { 'is-on': ui.drawerOpen }], testid: 'demo-tools',
          attrs: { 'aria-expanded': ui.drawerOpen ? 'true' : 'false' },
          on: { click: (e) => { e.stopPropagation(); setDrawer(ctx, !ui.drawerOpen); } },
        }, icon('tool', { size: 16 }), h('span', {}, 'Demo tools'), icon(ui.drawerOpen ? 'chevronUp' : 'chevronDown', { size: 16 })))),
    renderHeader(ctx),
  ];
}

const section = (title, ...kids) => h('section', { class: 'drawer-sec' }, h('h3', { class: 'drawer-label' }, title), kids);
const help = (text) => h('p', { class: 'drawer-help' }, text);

function renderDrawer(ctx) {
  const s = ctx.store.get();
  const close = () => setDrawer(ctx, false);
  const pending = pendingAttempt(ctx);
  const resolve = (kind) => {
    const r = ctx.actions.deliverWebhook(ctx.store, pending.id, kind);
    toast(r.ok ? (kind === 'paid' ? 'Payment confirmed.' : 'Payment marked as failed.') : r.message, { kind: r.ok ? 'ok' : 'warn', testid: 'resolve-toast' });
    close();
  };
  const heroes = h('ul', { class: 'heroes' }, PORTAL_HEROES.map((x) => h('li', {},
    h('button', { type: 'button', class: 'hero-btn', testid: `hero-${x.key}`, on: { click: () => openHero(ctx, x) } },
      h('span', { class: 'hero-name' }, s.accounts[x.accountId] ? borrowerName(s.accounts[x.accountId]) : x.key),
      h('span', { class: 'hero-label' }, x.label),
      icon('chevronRight', { size: 16, cls: 'hero-go' })))));
  const panel = h('aside', {
    class: ['drawer', { 'mba-anim-rise': !ui.drawerShown }], testid: 'demo-drawer',
    attrs: { role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'drawer-title' },
    on: { click: (e) => e.stopPropagation() },
  },
  h('header', { class: 'drawer-head' },
    h('div', {}, h('div', { class: 'eyebrow eyebrow-on-dark' }, 'Presenter only'), h('h2', { class: 'drawer-title', id: 'drawer-title' }, 'Demo tools')),
    btn(null, { variant: 'on-dark', icon: 'x', title: 'Close demo tools', testid: 'demo-tools-close', onClick: close })),
  h('div', { class: 'drawer-body' },
    ctx.staff ? section('Whose screen', help('The borrower’s portal, or the side MBA’s agents use to create QRs and see payments.'), sideSwitch(ctx, 'side-tools')) : null,
    section('Data flow',
      help('Shows what would pass between the portal, MBA’s CRM and PayMongo as you click through.'),
      btn(ui.flowOpen ? 'Hide data flow' : 'Show data flow', { variant: 'on-dark', icon: 'eye', testid: 'flow-toggle', onClick: () => setFlow(ctx, !ui.flowOpen) })),
    section('Scenarios', help('Each one opens that person’s situation in a fresh session.'), heroes),
    section('Pending payments',
      segmented({
        label: 'Pending payments', value: s.demo.pendingDelay, variant: 'dark', testid: 'pending-delay',
        items: [{ value: 'auto', label: 'Auto (8 s)', testid: 'delay-auto' }, { value: 'manual', label: 'Manual', testid: 'delay-manual' }],
        onChange: (v) => ctx.actions.setPendingDelay(ctx.store, v),
      }),
      pending
        ? h('div', { class: 'flow-resolve' },
          btn('Confirm payment', { variant: 'on-dark', testid: 'resolve-paid', onClick: () => resolve('paid') }),
          btn('Mark as failed', { variant: 'on-dark', testid: 'resolve-failed', onClick: () => resolve('failed') }))
        : help('On Manual, buttons to confirm or fail a pending payment appear here.')),
    section('Demo clock',
      h('div', { class: 'clock' }, icon('clock', { size: 18 }), h('span', { class: 'num' }, `${fmtDateTime(DEMO_NOW)} PHT`), h('span', { class: 'clock-fixed' }, 'Fixed'))),
    section('Start over',
      help('Nothing is saved in this browser. Reloading the page also starts over.'),
      h('div', { class: 'flow-resolve' },
        btn('Replay intro', { variant: 'on-dark', testid: 'replay-intro', onClick: () => { close(); intro(true); } }),
        btn('Reset demo', { variant: 'danger', icon: 'refresh', testid: 'reset-demo', onClick: () => {
          ui.drawerOpen = false;
          goHome(ctx);
          ctx.store.reset();
          ctx.flow.clear();
          toast('Demo reset to the starting data.', { kind: 'ok', testid: 'reset-toast' });
        } })))));
  return h('div', { class: 'drawer-layer', on: { click: close } }, panel);
}

function renderFlow(ctx) {
  document.documentElement.classList.toggle('flow-open', ui.flowOpen);
  if (!ui.flowOpen) return null;
  const list = ctx.flow.list();
  return h('aside', { class: 'flow', testid: 'data-flow', attrs: { 'aria-labelledby': 'flow-title' } },
    h('header', { class: 'flow-head' },
      h('div', {}, h('div', { class: 'eyebrow' }, 'Presenter only · simulated'), h('h2', { class: 'flow-title', id: 'flow-title' }, 'Data flow')),
      btn(null, { variant: 'secondary', icon: 'x', title: 'Close data flow', testid: 'flow-close', onClick: () => setFlow(ctx, false) })),
    h('p', { class: 'flow-saved', testid: 'flow-saved' }, icon('shield', { size: 18 }), h('span', {}, 'Saved by the portal: ', h('strong', {}, ctx.staff ? 'payment records and a look-up log. No names or contact details' : 'nothing'))),
    list.length
      ? h('ol', { class: 'flow-list', testid: 'flow-list', attrs: { reversed: true } }, list.map((m) => h('li', { class: 'flow-item' },
        h('div', { class: 'flow-route' }, m.from === m.to ? m.from : [m.from, icon('arrowRight', { size: 14 }), h('span', { class: 'sr-only' }, ' to '), m.to]),
        h('div', { class: 'flow-name' }, m.title),
        h('p', { class: 'flow-detail' }, m.detail))))
      : h('p', { class: 'flow-empty' }, ctx.staff ? 'Create a QR, open a payment link or enter a reference number, and each message appears here.' : 'Open a payment link or enter a reference number, and each message appears here.'));
}

export function mountPortalShell(ctx, root) {
  mountFrame(ctx, root, { ui, chromeKeys: ['demo-tools', 'side-borrower', 'side-staff'], renderTop, renderDrawer, renderAside: renderFlow });
}
