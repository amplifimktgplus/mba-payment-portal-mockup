// The MBA staff side of V4 (2026-12-22): sign in, Create QR, Transactions, and nothing else. v4.js passes
// this module to bootPortal({staff}); V3 and the concepts never load it. Live, it has its own address; in
// the demo the presenter switches sides from the DEMO bar, and the borrower's pages never link to it.

import { h, btn, icon, memo } from '../../ui/kit.js';
import { LEGAL_NAME } from '../../core/config.js';
import { brandLockup } from '../../shell/frame.js';
import * as act from './actions.js';
import { createPage, prefill } from './createQr.js';
import { transactionsPage, clearSearch } from './transactions.js';

const HOME = '#/staff/qr';
const PAGES = [['/staff/qr', 'Create QR', 'qr'], ['/staff/transactions', 'Transactions', 'transactions']];
const ui = () => memo('staff', () => ({ last: HOME }));
const nameOf = (state, id) => state.agents[id]?.name ?? '';

/** Every staff screen: its title straight on V4's stage, light cards under it. */
function page(ctx, { title, lead, body, testid }) {
  return h('main', { class: 'mpage staff', id: 'main', testid, attrs: { tabindex: '-1' } },
    h('header', { class: 'st-head' },
      h('h1', { class: 'st-h1', testid: 'page-title', attrs: { tabindex: '-1' } }, title),
      h('p', { class: 'st-lead' }, lead)),
    body,
    h('footer', { class: 'st-foot' }, h('span', {}, `${LEGAL_NAME} · For MBA staff · Demo`), ctx.credit?.()));
}

function signInPage(ctx) {
  const agent = nameOf(ctx.store.get(), act.AGENT);
  return h('main', { class: 'mpage staff', id: 'main', testid: 'staff-signin', attrs: { tabindex: '-1' } },
    h('section', { class: 'card st-in' },
      h('span', { class: 'st-mark' }, icon('lock', { size: 26 })),
      h('h1', { class: 'st-in-h', testid: 'page-title', attrs: { tabindex: '-1' } }, 'MBA staff sign-in'),
      h('p', {}, 'Every agent has their own login, and confirms it with a code from their phone. A password alone opens nothing.'),
      btn(`Sign in as ${agent}`, { variant: 'primary', size: 'lg', block: true, iconRight: 'arrowRight', testid: 'staff-sign-in', onClick: () => { act.signIn(ctx.store); ctx.router.go(ui().last); } }),
      h('p', { class: 'st-small' }, 'Demo: one sample agent, and no password is asked for.')),
    h('footer', { class: 'st-foot' }, h('span', {}, `${LEGAL_NAME} · For MBA staff · Demo`), ctx.credit?.()));
}

/** Also clears what was typed, so the next agent starts with empty fields. */
function signOut(ctx) {
  act.signOut(ctx.store);
  prefill('');
  clearSearch();
  ctx.router.go('#/staff');
}

const owns = (route) => !!route?.pattern?.startsWith('/staff');

export const staff = {
  owns,
  /** Where the presenter's switch leads: the last staff page, or the sign-in. */
  path: (ctx) => (act.signedIn(ctx.store.get()) ? ui().last : '#/staff'),
  /** The page to come back to after looking at the borrower's side. */
  comeBackTo: (hash) => { ui().last = hash; },

  routes(router, ctx) {
    router.on('/staff', () => signInPage(ctx));
    router.on('/staff/qr', () => page(ctx, {
      title: 'Create a payment QR', testid: 'staff-qr',
      lead: 'Look up the borrower’s reference, check the details, then send. MBA’s CRM sends the QR to them.',
      body: createPage(ctx),
    }));
    router.on('/staff/transactions', () => page(ctx, {
      title: 'Transactions', testid: 'staff-transactions',
      lead: 'Every QR and payment. There are no names here: they stay in MBA’s CRM.',
      body: transactionsPage(ctx),
    }));
  },

  /** Runs on every route change. Returns true when it sent the visitor to another page. */
  onRoute(ctx, route) {
    if (route.pattern !== '/staff/qr') act.leavePage(ctx.store);
    if (!owns(route)) return false;
    const inside = act.signedIn(ctx.store.get());
    if (!inside && route.path !== '/staff') { ctx.router.go('#/staff'); return true; }
    if (inside && route.path === '/staff') { ctx.router.go(ui().last); return true; }
    if (inside) ui().last = `#${route.path}`;
    return false;
  },

  header(ctx) {
    const s = ctx.store.get();
    const inside = act.signedIn(s);
    const here = ctx.route.path;
    const lockup = brandLockup({ product: 'Payment Portal · Staff', onClick: () => ctx.router.go(inside ? HOME : '#/staff') });
    return h('header', { class: 'hdr nv nv-staff', testid: 'app-header' },
      h('div', { class: 'hdr-inner' },
        h('div', { class: 'nv-brand' }, lockup),
        inside ? h('nav', { class: 'st-nav', attrs: { 'aria-label': 'Staff pages' } }, PAGES.map(([path, label, ic]) => h('a', {
          href: `#${path}`, class: ['st-nav-link', { 'is-on': here === path }], testid: `staff-nav-${path.split('/').pop()}`,
          attrs: { 'aria-current': here === path ? 'page' : null },
        }, icon(ic, { size: 18 }), h('span', {}, label)))) : null,
        inside ? h('div', { class: 'st-me' },
          h('span', { class: 'st-me-name', testid: 'staff-me' }, nameOf(s, act.staffOf(s).agentId)),
          btn('Sign out', { variant: 'on-dark', testid: 'staff-sign-out', onClick: () => signOut(ctx) })) : null));
  },
};
