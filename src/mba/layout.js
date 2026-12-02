// MBA back-office chrome (D§7 global chrome; V2 design §7.1, U2): the light menu, the top bar with
// global search, Help, notifications and the role switcher (C7), and, at 768 px and below, the
// phone dock. Page modules call renderMbaLayout(ctx, pageEl, activeId) and return the result.
//
// V2 Task 6: the short menu. Everyone gets Home, Borrowers, Payment plans, Payments, and More tools
// (the other seven pages): it opens on click and is open while the page shown is one of its items;
// closed, it shows the sum of its items' badges. The V1 dashboard (activeId 'dashboard', the Full
// dashboard) lights up Home. Help (?) lists what each section does, and (Task 9) takes the tour.
// Search also finds a person by mobile number and marks people with several loans.
// Styles: styles/v2-menu.css.

import { h, btn, icon, memo, select, toast, modal, borrowerName } from '../ui/kit.js';
import { ROLES, ROLE_LABELS } from '../core/permissions.js';
import { fmtDateTime } from '../core/clock.js';
import { normalizeMobile, personAccounts } from '../core/selectors.js';
import { startTour } from '../ui/tour.js';

/** The main menu (design §7.1): the four places everyone uses most. */
export const MAIN_NAV = Object.freeze([
  Object.freeze({ id: 'home', label: 'Home', icon: 'dashboard' }),
  Object.freeze({ id: 'accounts', label: 'Borrowers', icon: 'accounts' }),
  Object.freeze({ id: 'arrangements', label: 'Payment plans', icon: 'arrangements' }),
  Object.freeze({ id: 'transactions', label: 'Payments', icon: 'transactions' }),
]);

/** More tools: the other seven pages, each with its V1 icon. */
export const MORE_NAV = Object.freeze([
  Object.freeze({ id: 'requests', label: 'Payment requests', icon: 'requests' }),
  Object.freeze({ id: 'creditors', label: 'Creditors', icon: 'creditors' }),
  Object.freeze({ id: 'portfolios', label: 'Portfolios', icon: 'portfolios' }),
  Object.freeze({ id: 'reconciliation', label: 'Reconciliation', icon: 'reconciliation' }),
  Object.freeze({ id: 'reports', label: 'Reports', icon: 'reports' }),
  Object.freeze({ id: 'remittances', label: 'Remittances', icon: 'remittances' }),
  Object.freeze({ id: 'settings', label: 'Settings', icon: 'settings' }),
]);

export const NAV = Object.freeze([...MAIN_NAV, ...MORE_NAV]);

/** One line per menu item, for Help → "What each section does". */
export const SECTION_HELP = Object.freeze({
  home: 'Your tasks and what needs attention',
  accounts: 'Everyone MBA collects from, with their loans and history',
  arrangements: 'Agreed payment plans and approvals',
  transactions: 'Every payment and checkout attempt',
  requests: 'Payment links sent to borrowers',
  creditors: 'The companies MBA collects for',
  portfolios: 'Debt placements and file imports',
  reconciliation: 'Payments to check against PayMongo',
  reports: 'Downloadable reports',
  remittances: 'Paying collected money to creditors',
  settings: 'Policies the portal follows',
});

const MORE_IDS = new Set(MORE_NAV.map((x) => x.id));
const UI_DEFAULTS = Object.freeze({ notifOpen: false, helpOpen: false, navOpen: false, query: '', searchOpen: false, active: 0, moreOpen: null, moreFor: null });
const ui = memo('mba.layout', () => ({ ...UI_DEFAULTS }));

/** Badge counts shown next to menu items (computed from state, never hard-coded). */
function navCounts(state) {
  let pendingApproval = 0;
  for (const a of Object.values(state.arrangements)) if (a.status === 'pending_approval') pendingApproval++;
  let openExceptions = 0;
  for (const e of Object.values(state.exceptions)) if (e.status !== 'resolved') openExceptions++;
  return { arrangements: pendingApproval, reconciliation: openExceptions };
}

/** The sum of the badges inside More tools (shown on the More tools button while it is closed). */
export function moreCount(state) {
  const counts = navCounts(state);
  return MORE_NAV.reduce((sum, x) => sum + (counts[x.id] || 0), 0);
}

/** The menu item a page lights up: the Full dashboard belongs to Home. */
const litId = (activeId) => (activeId === 'dashboard' ? 'home' : activeId);

function renderNav(ctx, activeId) {
  const state = ctx.store.get();
  const counts = navCounts(state);
  // More tools follows the page (open on its seven pages, closed elsewhere) until it is toggled
  // by hand; a new page brings back that default.
  if (ui.moreFor !== activeId) { ui.moreFor = activeId; ui.moreOpen = null; }
  const inMore = MORE_IDS.has(activeId);
  const open = ui.moreOpen ?? inMore;
  const lit = litId(activeId);

  const item = (x) => {
    const on = x.id === lit;
    const count = counts[x.id];
    return h('li', {},
      h('a', {
        href: `#/m/${x.id}`,
        class: ['mnav-item', { 'is-on': on }],
        testid: `nav-${x.id}`,
        attrs: { 'aria-current': on ? (x.id === activeId ? 'page' : 'true') : null },
        on: { click: () => { ui.navOpen = false; } },
      },
      icon(x.icon, { size: 18 }),
      h('span', { class: 'mnav-label' }, x.label),
      count ? h('span', { class: 'mnav-count num', attrs: { 'aria-label': `${count} need attention` } }, String(count)) : null));
  };

  const mc = moreCount(state);
  const more = h('button', {
    type: 'button',
    class: ['mnav-item', 'mnav-more', { 'is-open': open }],
    testid: 'nav-more',
    attrs: { 'aria-expanded': open ? 'true' : 'false', 'aria-controls': 'mnav-more-list' },
    on: { click: () => { ui.moreOpen = !open; ui.moreFor = activeId; ctx.rerender(); } },
  },
  icon('tool', { size: 18 }),
  h('span', { class: 'mnav-label' }, 'More tools'),
  !open && mc ? h('span', { class: 'mnav-count num', attrs: { 'aria-label': `${mc} need attention` } }, String(mc)) : null,
  icon('chevronDown', { size: 18, cls: 'mnav-chevron' }));

  return h('nav', { class: 'mnav', id: 'mba-nav', attrs: { 'aria-label': 'Back office' }, testid: 'mba-nav' },
    h('ul', { class: 'mnav-list' }, MAIN_NAV.map(item)),
    more,
    h('ul', { class: 'mnav-list mnav-sub', id: 'mnav-more-list', hidden: !open }, MORE_NAV.map(item)),
    h('div', { class: 'mnav-foot' },
      h('div', { class: 'mnav-foot-label' }, 'Demo data only'),
      h('div', { class: 'mnav-foot-text' }, 'Every figure is computed from the seeded demo dataset.')));
}

/**
 * Accounts matching a query (top 8): a name word prefix ("ma" → Maria, Mark; not Tomas), a
 * reference substring, or (V2) a run of 4+ digits, typed with or without spaces, dashes, + or a
 * local 0, against the normalised mobile number.
 */
export function searchAccounts(state, q) {
  const s = String(q || '').trim().toLowerCase();
  if (s.length < 2) return [];
  const digits = /^[\d\s()+.-]+$/.test(s) ? s.replace(/\D/g, '') : '';
  const mobileKeys = [];
  if (digits.length >= 4) {
    mobileKeys.push(normalizeMobile(digits));
    if (digits.startsWith('0')) mobileKeys.push(`63${digits.slice(1)}`); // a local number typed in part
  }
  const out = [];
  for (const a of Object.values(state.accounts)) {
    const name = borrowerName(a).toLowerCase();
    const wordHit = name.startsWith(s) || name.split(/[\s.]+/).some((w) => w && w.startsWith(s));
    const mobile = mobileKeys.length ? normalizeMobile(a.borrower?.mobile) || '' : '';
    const mobileHit = mobileKeys.some((k) => mobile.includes(k));
    if (wordHit || String(a.ref).toLowerCase().includes(s) || mobileHit) out.push(a);
    if (out.length >= 8) break;
  }
  return out;
}

function renderSearch(ctx) {
  const state = ctx.store.get();
  const listId = 'gsearch-list';
  const label = 'Search borrowers by name, reference or mobile';
  const wrap = h('div', { class: 'gsearch', attrs: { role: 'search' } });
  const inp = h('input', {
    type: 'search',
    class: 'gsearch-input',
    value: ui.query,
    placeholder: 'Search by name, reference or mobile', // short enough for a phone; the label says borrowers
    testid: 'global-search',
    attrs: { 'aria-label': label, autocomplete: 'off', role: 'combobox', 'aria-controls': listId, 'aria-expanded': 'false' },
  });
  const panel = h('div', { class: 'gsearch-panel', id: listId, attrs: { role: 'listbox' }, testid: 'search-results' });
  wrap.append(icon('search', { size: 18, cls: 'gsearch-icon' }), inp, panel);

  const go = (a) => {
    ui.query = '';
    ui.searchOpen = false;
    ctx.router.go(`#/m/accounts/${a.id}`);
  };
  function draw() {
    const results = searchAccounts(ctx.store.get(), ui.query);
    const show = ui.searchOpen && ui.query.trim().length >= 2;
    panel.replaceChildren();
    panel.hidden = !show;
    inp.setAttribute('aria-expanded', show ? 'true' : 'false');
    if (!show) return;
    if (!results.length) {
      panel.appendChild(h('div', { class: 'gsearch-empty' }, 'No borrowers match that name, reference or mobile number.'));
      return;
    }
    if (ui.active >= results.length) ui.active = 0;
    results.forEach((a, i) => {
      const cr = state.creditors[a.creditorId];
      const loans = personAccounts(state, a.id).length;
      panel.appendChild(h('button', {
        type: 'button',
        class: ['gsearch-item', { 'is-active': i === ui.active }],
        testid: `search-result-${a.id}`,
        attrs: { role: 'option', 'aria-selected': i === ui.active ? 'true' : 'false' },
        on: { mousedown: (e) => e.preventDefault(), click: () => go(a) },
      },
      h('span', { class: 'gsearch-top' },
        h('span', { class: 'gsearch-name' }, borrowerName(a)),
        // V2 (design §7.1): a person with several loans is marked "3 loans".
        loans > 1 ? h('span', { class: 'gsearch-loans', testid: `search-loans-${a.id}` }, `${loans} loans`) : null),
      h('span', { class: 'gsearch-meta num' }, `${a.ref} · ${cr ? cr.name : ''}`)));
    });
  }
  inp.addEventListener('input', () => { ui.query = inp.value; ui.searchOpen = true; ui.active = 0; draw(); });
  inp.addEventListener('focus', () => { ui.searchOpen = true; draw(); });
  inp.addEventListener('blur', () => { ui.searchOpen = false; draw(); });
  inp.addEventListener('keydown', (e) => {
    const results = searchAccounts(ctx.store.get(), ui.query);
    if (e.key === 'ArrowDown') { e.preventDefault(); ui.active = Math.min(results.length - 1, ui.active + 1); draw(); } else if (e.key === 'ArrowUp') { e.preventDefault(); ui.active = Math.max(0, ui.active - 1); draw(); } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[ui.active]) go(results[ui.active]);
    } else if (e.key === 'Escape') { ui.query = ''; inp.value = ''; ui.searchOpen = false; draw(); }
  });
  draw();
  return wrap;
}

function renderNotifications(ctx) {
  const state = ctx.store.get();
  const unread = state.notifications.filter((n) => !n.read).length;
  const wrap = h('div', { class: 'notif' });
  const bell = h('button', {
    type: 'button',
    class: ['iconbtn', { 'is-on': ui.notifOpen }],
    testid: 'notifications',
    attrs: { 'aria-label': `Notifications, ${unread} unread`, 'aria-expanded': ui.notifOpen ? 'true' : 'false', 'aria-haspopup': 'true' },
    on: {
      click: (e) => {
        e.stopPropagation();
        ui.notifOpen = !ui.notifOpen;
        ui.helpOpen = false;
        if (ui.notifOpen) ctx.actions.markNotificationsRead(ctx.store);
        ctx.rerender();
      },
    },
  }, icon('bell', { size: 20 }),
  h('span', { class: ['notif-count', 'num', { 'is-zero': unread === 0 }], testid: 'notif-count', attrs: { 'aria-hidden': 'true' } }, String(unread)));
  wrap.appendChild(bell);
  if (ui.notifOpen) {
    const items = state.notifications.slice(0, 12);
    const panel = h('div', { class: ['notif-panel', { 'mba-anim-rise': !ui.notifShown }], testid: 'notif-panel', on: { click: (e) => e.stopPropagation() } },
      h('div', { class: 'notif-head' }, h('span', { class: 'eyebrow' }, 'Notifications'), h('span', { class: 'notif-total num' }, `${state.notifications.length} total`)));
    if (!items.length) panel.appendChild(h('p', { class: 'notif-empty' }, 'No notifications yet. Payments, approvals and exceptions appear here.'));
    const ul = h('ul', { class: 'notif-list' });
    for (const n of items) {
      const body = [h('span', { class: 'notif-text' }, n.text), h('time', { class: 'notif-time', attrs: { datetime: n.at } }, fmtDateTime(n.at))];
      ul.appendChild(h('li', { class: { 'is-unread': !n.read } },
        n.link ? h('a', { href: n.link, class: 'notif-item', on: { click: () => { ui.notifOpen = false; } } }, body) : h('div', { class: 'notif-item' }, body)));
    }
    if (items.length) panel.appendChild(ul);
    wrap.appendChild(panel);
  }
  ui.notifShown = ui.notifOpen;
  return wrap;
}

/** Help → "What each section does": one line per menu item, in menu order. */
export function openSectionsModal(ctx) {
  // Each row opens its section (a route change closes the dialog, as every hash change does).
  const row = (x) => h('li', {},
    h('a', { href: `#/m/${x.id}`, class: 'sections-row', testid: `section-help-${x.id}` },
      h('span', { class: 'sections-icon', attrs: { 'aria-hidden': 'true' } }, icon(x.icon, { size: 20 })),
      h('span', { class: 'sections-text' },
        h('span', { class: 'sections-name' }, x.label),
        h('span', { class: 'sections-line' }, SECTION_HELP[x.id]))));
  return modal({
    title: 'What each section does',
    testid: 'sections-modal',
    size: 'md',
    body: [
      h('h3', { class: 'sections-h' }, 'In the menu'),
      h('ul', { class: 'sections-list' }, MAIN_NAV.map(row)),
      h('h3', { class: 'sections-h' }, 'Under More tools'),
      h('ul', { class: 'sections-list' }, MORE_NAV.map(row)),
    ],
    actions: (api) => [btn('Close', { variant: 'secondary', testid: 'sections-close', onClick: () => api.close() })],
  }).open();
}

function renderHelp(ctx) {
  const wrap = h('div', { class: 'help' });
  const toggle = h('button', {
    type: 'button',
    class: ['iconbtn', { 'is-on': ui.helpOpen }],
    testid: 'help',
    attrs: { 'aria-label': 'Help', title: 'Help', 'aria-expanded': ui.helpOpen ? 'true' : 'false', 'aria-controls': 'help-menu' },
    on: { click: (e) => { e.stopPropagation(); ui.helpOpen = !ui.helpOpen; ui.notifOpen = false; ctx.rerender(); } },
  }, icon('help', { size: 20 }));
  wrap.appendChild(toggle);
  if (ui.helpOpen) {
    wrap.appendChild(h('div', { class: 'help-panel', id: 'help-menu', testid: 'help-menu', on: { click: (e) => e.stopPropagation() } },
      h('ul', { class: 'help-list' },
        // V2 Task 9 (design §7.6): the one-minute tour; focus comes back to Help when it closes.
        h('li', {}, h('button', {
          type: 'button', class: 'help-item', testid: 'help-tour',
          on: { click: () => { ui.helpOpen = false; ctx.rerender(); startTour(ctx, { returnFocus: 'help' }); } },
        }, icon('play', { size: 18 }), h('span', {}, 'Take the tour'))),
        h('li', {}, h('button', {
          type: 'button', class: 'help-item', testid: 'help-sections',
          on: { click: () => { ui.helpOpen = false; ctx.rerender(); openSectionsModal(ctx); } },
        }, icon('info', { size: 18 }), h('span', {}, 'What each section does'))))));
  }
  return wrap;
}

function renderRoleSwitcher(ctx) {
  const role = ctx.store.get().role;
  const sel = select({
    value: role,
    testid: 'role-switcher',
    cls: 'role-select',
    options: ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })),
    attrs: { 'aria-label': 'Viewing as role' },
  });
  sel.addEventListener('change', () => {
    const res = ctx.actions.setRole(ctx.store, sel.value);
    if (res.ok) toast(`Now viewing as ${ROLE_LABELS[sel.value]}. Actions this role can't take are locked.`, { kind: 'info', testid: 'role-toast' });
  });
  return h('label', { class: 'role' },
    h('span', { class: 'role-label' }, 'Viewing as'),
    sel);
}

/**
 * The phone dock (design §7.1): Home, Borrowers, Payment plans, Payments and More, which opens the
 * menu drawer with More tools open. Always in the page; styles/v2-menu.css shows it at 768 px and
 * below. It replaces V1's Midnight glass dock (dropped in V2 Task 4, design C13).
 */
function renderDock(ctx, activeId) {
  const lit = litId(activeId);
  return h('nav', { class: 'mdock', testid: 'mba-dock', attrs: { 'aria-label': 'Quick menu' } },
    MAIN_NAV.map((x) => h('a', {
      href: `#/m/${x.id}`,
      class: ['mdock-item', { 'is-on': x.id === lit }],
      testid: `dock-${x.id}`,
      attrs: { 'aria-current': x.id === lit ? (x.id === activeId ? 'page' : 'true') : null },
    }, icon(x.icon, { size: 22 }), h('span', { class: 'mdock-label' }, x.label))),
    h('button', {
      type: 'button',
      class: ['mdock-item', { 'is-on': MORE_IDS.has(activeId) }],
      testid: 'dock-more',
      attrs: { 'aria-expanded': ui.navOpen ? 'true' : 'false', 'aria-controls': 'mba-nav' },
      on: { click: (e) => { e.stopPropagation(); ui.navOpen = true; ui.moreOpen = true; ui.moreFor = activeId; ctx.rerender(); } },
    }, icon('menu', { size: 22 }), h('span', { class: 'mdock-label' }, 'More')));
}

/** Wraps a page element in the MBA chrome. activeId is a NAV id, or 'dashboard' (lights Home). */
export function renderMbaLayout(ctx, pageEl, activeId) {
  const role = ctx.store.get().role;
  const top = h('div', { class: 'mtop', testid: 'mba-topbar' },
    btn(null, { variant: 'ghost', icon: 'menu', title: 'Menu', cls: 'mtop-menu', testid: 'nav-toggle', attrs: { 'aria-expanded': ui.navOpen ? 'true' : 'false' }, onClick: () => { ui.navOpen = !ui.navOpen; ctx.rerender(); } }),
    renderSearch(ctx),
    h('div', { class: 'mtop-right' },
      renderHelp(ctx),
      renderNotifications(ctx),
      renderRoleSwitcher(ctx),
      h('div', { class: 'avatar', attrs: { title: `Demo user · ${ROLE_LABELS[role]}`, 'aria-hidden': 'true' } }, ROLE_LABELS[role].slice(0, 1))));

  const main = h('main', { class: 'mmain', id: 'main', attrs: { tabindex: '-1' }, testid: `mba-page-${activeId}` },
    h('div', { class: 'mpage' }, pageEl));

  return h('div', { class: ['mlayout', { 'nav-open': ui.navOpen }], testid: 'mba-layout', dataset: { active: activeId } },
    renderNav(ctx, activeId),
    h('div', { class: 'mscrim', on: { click: () => { ui.navOpen = false; ctx.rerender(); } } }),
    h('div', { class: 'mcol' }, top, main),
    renderDock(ctx, activeId));
}

/** Closes the notifications and Help dropdowns on outside click / Escape. Installed once by the shell. */
export function installLayoutListeners(ctx) {
  document.addEventListener('click', () => {
    if (ui.notifOpen || ui.helpOpen) { ui.notifOpen = false; ui.helpOpen = false; ctx.rerender(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (ui.notifOpen || ui.helpOpen || ui.navOpen)) {
      const fromHelp = ui.helpOpen;
      ui.notifOpen = false; ui.helpOpen = false; ui.navOpen = false;
      ctx.rerender();
      if (fromHelp) requestAnimationFrame(() => document.querySelector('[data-testid="help"]')?.focus({ preventScroll: true }));
    }
  });
}

/** Clears layout memory (Reset demo). */
export function resetLayoutUi() {
  Object.assign(ui, UI_DEFAULTS);
}
