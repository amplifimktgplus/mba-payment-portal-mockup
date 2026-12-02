// parity (V2 Task 12; design U3, §5, G3, §12): no V1 function is lost in V2.
//
// ACTION_PLACES, one row per permission action (the 20 in src/core/permissions.js): as a role allowed to
// take the action, starting on #/m/home, the steps reach the action's V2 place, and the proof control
// is there, visible and enabled (not disabled, not locked). A step is a hash to open, a testid to click,
// { row: '<testid prefix>' } to click the first record of a list, or (state) => one of those, run in the
// page. account.writeoff has no V1 control: its place is the "Write off an account" row of Settings'
// permissions table (design §5), and the proof is that row saying Allowed in the role's column.
//
// V1_ROUTES, the 24 V1 route patterns, as Admin:
//   - each opens, by its hash, on that pattern's own handler, with a non-empty page title (MBA) or a
//     borrower screen (Borrower), and nothing went wrong while drawing it;
//   - each MBA route is also reached by clicks from #/m/home: a menu page in at most two clicks (More
//     tools, then the page), and a record or sub-page in one click from its record (a row of its list,
//     or the page it belongs to), which is itself reached the same way.

import { ACTIONS, can, ROLE_LABELS } from '../../src/core/permissions.js';
import { HEROES } from '../../src/data/seed.js';

const JUAN_TOKEN = HEROES.find((x) => x.key === 'juan').token;

// Places whose record comes from state (run in the page, so they must be self-contained).
const juanOpenRequest = (s) => `#/m/requests/${Object.values(s.requests).find((r) => r.accountId === 'ac_juan' && ['created', 'sent', 'opened'].includes(r.status)).id}`;
const refundablePayment = (s) => `#/m/transactions/${Object.values(s.payments).filter((p) => !p.refunded && s.attempts[p.attemptId]?.status === 'paid').sort((a, b) => (a.id < b.id ? -1 : 1))[0].attemptId}`;
const firstRequest = (s) => `#/m/requests/${Object.keys(s.requests).sort()[0]}`;
const firstPayment = (s) => `#/m/transactions/${Object.values(s.payments).sort((a, b) => (a.id < b.id ? -1 : 1))[0].attemptId}`;
const firstException = (s) => `#/m/reconciliation/${Object.keys(s.exceptions).sort()[0]}`;

/** Each permission action's V2 place, for a role allowed to take it (design §5). */
export const ACTION_PLACES = [
  { action: 'creditor.manage', role: 'admin', steps: ['home-task-add-creditor'], proof: 'cr-new-submit' },
  { action: 'portfolio.import', role: 'admin', steps: ['home-task-import-portfolio'], proof: 'pf-import-start' },
  { action: 'account.assign', role: 'supervisor', steps: ['#/m/accounts/ac_juan', 'more-actions'], proof: 'action-reassign' },
  { action: 'account.writeoff', role: 'supervisor', steps: ['nav-more', 'nav-settings'], proof: 'perm-account-writeoff', row: 'Write off an account' },
  { action: 'account.hold', role: 'supervisor', steps: ['#/m/accounts/ac_juan', 'more-actions'], proof: 'action-hold' },
  { action: 'account.escalate', role: 'agent', steps: ['#/m/accounts/ac_juan', 'more-actions'], proof: 'action-escalate' },
  { action: 'contact.log', role: 'agent', steps: ['#/m/accounts/ac_juan', 'tab-contacts'], proof: 'log-contact' },
  { action: 'arrangement.draft', role: 'agent', steps: ['nav-arrangements'], proof: 'arr-new' },
  { action: 'attachment.upload', role: 'agent', steps: ['#/m/arrangements/ar_juan'], proof: 'attachment-upload' },
  { action: 'request.send', role: 'agent', steps: ['#/m/accounts/ac_juan'], proof: 'send-qr' },
  { action: 'request.revoke', role: 'agent', steps: ['#/m/accounts/ac_juan', 'more-actions'], proof: 'action-revoke-link' },
  { action: 'arrangement.approve', role: 'supervisor', steps: ['home-task-approve'], proof: 'approve-yes' },
  { action: 'arrangement.revise', role: 'supervisor', steps: ['#/m/arrangements/ar_juan'], proof: 'arr-revise' },
  { action: 'arrangement.cancel', role: 'supervisor', steps: ['#/m/arrangements/ar_juan'], proof: 'arr-cancel' },
  { action: 'request.cancel', role: 'supervisor', steps: [juanOpenRequest], proof: 'cancel-request' },
  { action: 'request.expireDemo', role: 'agent', steps: [juanOpenRequest], proof: 'expire-now' },
  { action: 'recon.resolve', role: 'finance', steps: ['home-task-match-payments', { row: 'exc-row-' }], proof: 'resolve-exception' },
  { action: 'payment.refund', role: 'finance', steps: [refundablePayment], proof: 'refund' },
  { action: 'settings.view', role: 'agent', steps: ['nav-more', 'nav-settings'], proof: 'policy-table' },
  { action: 'remittance.view', role: 'finance', steps: ['home-task-pay-creditors'], proof: 'remittance-statement' },
];

/**
 * The 24 V1 route patterns. open: the hash that opens it. MBA routes say how they are reached from
 * #/m/home: menu (the clicks from Home, at most two) or record + click (one click on its record's
 * page; the record route is reached the same way).
 */
export const V1_ROUTES = [
  { pattern: '/m/dashboard', open: '#/m/dashboard', menu: ['nav-home', 'home-full-dashboard'] },
  { pattern: '/m/creditors', open: '#/m/creditors', menu: ['nav-more', 'nav-creditors'] },
  { pattern: '/m/creditors/new', open: '#/m/creditors/new', record: '/m/creditors', click: 'cr-add' },
  { pattern: '/m/creditors/:id', open: '#/m/creditors/cr_sb', record: '/m/creditors', click: { row: 'cr-row-' } },
  { pattern: '/m/portfolios', open: '#/m/portfolios', menu: ['nav-more', 'nav-portfolios'] },
  { pattern: '/m/portfolios/:id', open: '#/m/portfolios/pf_sbq3', record: '/m/portfolios', click: { row: 'pf-row-' } },
  { pattern: '/m/portfolios/:id/import', open: '#/m/portfolios/pf_sbq3/import', record: '/m/portfolios/:id', click: 'pf-import' },
  { pattern: '/m/accounts', open: '#/m/accounts', menu: ['nav-accounts'] },
  { pattern: '/m/accounts/:id', open: '#/m/accounts/ac_juan', record: '/m/accounts', click: { row: 'account-row-' } },
  { pattern: '/m/arrangements', open: '#/m/arrangements', menu: ['nav-arrangements'] },
  { pattern: '/m/arrangements/new', open: '#/m/arrangements/new', record: '/m/arrangements', click: 'arr-new' },
  { pattern: '/m/arrangements/:id', open: '#/m/arrangements/ar_juan', record: '/m/arrangements', click: { row: 'arr-row-' } },
  { pattern: '/m/requests', open: '#/m/requests', menu: ['nav-more', 'nav-requests'] },
  { pattern: '/m/requests/:id', open: firstRequest, record: '/m/requests', click: { row: 'rq-row-' } },
  { pattern: '/m/transactions', open: '#/m/transactions', menu: ['nav-transactions'] },
  { pattern: '/m/transactions/:id', open: firstPayment, record: '/m/transactions', click: { row: 'tx-row-' } },
  { pattern: '/m/reconciliation', open: '#/m/reconciliation', menu: ['nav-more', 'nav-reconciliation'] },
  { pattern: '/m/reconciliation/:id', open: firstException, record: '/m/reconciliation', click: { row: 'exc-row-' } },
  { pattern: '/m/reports', open: '#/m/reports', menu: ['nav-more', 'nav-reports'] },
  { pattern: '/m/remittances', open: '#/m/remittances', menu: ['nav-more', 'nav-remittances'] },
  { pattern: '/m/settings', open: '#/m/settings', menu: ['nav-more', 'nav-settings'] },
  { pattern: '/b', open: '#/b' },
  { pattern: '/b/ref', open: '#/b/ref' },
  { pattern: '/b/t/:token', open: `#/b/t/${JUAN_TOKEN}` },
];

export default async function parity(page, t) {
  const pattern = () => page.evaluate(() => window.__MBA__.router.current().pattern);
  // A new page rises in from opacity 0 (200 ms): read visibility once that entrance has finished.
  const motionDone = () => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), { timeout: 3000, polling: 50 }).catch(() => {});

  async function setRole(role) {
    await page.select('[data-testid="role-switcher"]', role);
    await t.settle();
    t.assert((await t.state((s) => s.role)) === role, `the role did not change to ${role}`);
  }

  /** Clicks the first record of a list: a cell without a link or button, so the row's own click runs. */
  async function clickRow(prefix) {
    await t.waitFor(`[data-testid^="${prefix}"]`);
    const cell = (await page.evaluateHandle((p) => {
      const row = document.querySelector(`[data-testid^="${p}"]`);
      return [...row.querySelectorAll('td')].find((td) => !td.querySelector('a, button, input, select, textarea, label')) || null;
    }, prefix)).asElement();
    t.assert(cell, `the first ${prefix}* row has no plain cell to click`);
    const before = await page.evaluate(() => window.location.hash);
    await cell.click();
    await t.waitUntil((h) => window.location.hash !== h, { arg: before });
    await t.settle();
  }

  /** One step: a hash, a testid, { row }, or (state) => one of those. Returns what it did. */
  async function step(st) {
    const s = typeof st === 'function' ? await t.state(st) : st;
    if (s && typeof s === 'object' && s.row) {
      await clickRow(s.row);
      return `row ${s.row}*`;
    }
    if (s.startsWith('#')) {
      await t.goto(s);
      return s;
    }
    await t.click(s);
    return s;
  }

  // ------------------------------------------------------------------ the 20 actions
  const listed = ACTION_PLACES.map((p) => p.action);
  t.assert(listed.length === 20 && ACTIONS.length === 20, `20 actions expected: places ${listed.length}, permissions ${ACTIONS.length}`);
  t.assert(JSON.stringify([...listed].sort()) === JSON.stringify([...ACTIONS].sort()), `ACTION_PLACES does not list exactly the permission actions: ${listed}`);

  for (const place of ACTION_PLACES) {
    t.assert(can(place.role, place.action), `${place.action}: ${place.role} is not allowed to take it`);
    await setRole(place.role);
    await t.goto('#/m/home');
    await t.waitFor('home-tasks');
    const did = [];
    for (const st of place.steps) did.push(await step(st));
    await t.waitFor(place.proof).catch(() => {});
    await motionDone();
    const p = await page.evaluate((id) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el) return null;
      const box = el.getBoundingClientRect();
      return {
        visible: el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && box.width > 0 && box.height > 0,
        disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true',
        locked: el.classList.contains('is-locked'),
        text: el.textContent.replace(/\s+/g, ' ').trim(),
        allowedCell: !!el.querySelector('td.set-col-on [aria-label="Allowed"]'),
      };
    }, place.proof);
    const where = `${place.action} as ${ROLE_LABELS[place.role]} (Home → ${did.join(' → ')})`;
    t.assert(p, `${where}: no ${place.proof}`);
    t.assert(p.visible, `${where}: ${place.proof} is not visible`);
    t.assert(!p.disabled && !p.locked, `${where}: ${place.proof} is ${p.locked ? 'locked' : 'disabled'} ("${p.text}")`);
    if (place.row) {
      t.assert(p.text.startsWith(place.row), `${where}: the row says "${p.text}"`);
      t.assert(p.allowedCell, `${where}: the ${ROLE_LABELS[place.role]} column does not say Allowed`);
    }
    t.log(`${place.action}: ${ROLE_LABELS[place.role]}, Home → ${did.join(' → ')} → ${place.proof} enabled`);
  }

  // ------------------------------------------------------------------ the 24 V1 routes
  await setRole('admin');
  t.assert(V1_ROUTES.length === 24, `24 V1 routes expected, listed ${V1_ROUTES.length}`);
  const registered = await page.evaluate(() => window.__MBA__.router.routes());
  for (const r of V1_ROUTES) t.assert(registered.includes(r.pattern), `${r.pattern} is not a registered route`);

  // Opens by its hash, on its own handler.
  for (const r of V1_ROUTES) {
    const hash = typeof r.open === 'function' ? await t.state(r.open) : r.open;
    await t.goto(hash);
    const got = await pattern();
    t.assert(got === r.pattern, `${hash} opened ${got}, not ${r.pattern}`);
    t.assert(!(await t.exists('render-error')), `${hash}: the screen hit an error while drawing`);
    if (r.pattern.startsWith('/m/')) {
      await t.waitFor('page-title');
      const title = await t.textOf('page-title');
      t.assert(title && !/not found/i.test(title), `${hash}: page title "${title}"`);
    } else {
      await t.waitFor('[data-screen]');
      const screen = await page.$eval('[data-screen]', (n) => n.dataset.screen);
      t.assert(/^B\d+$/.test(screen), `${hash}: borrower screen ${screen}`);
      t.log(`${r.pattern}: ${hash} → borrower screen ${screen}`);
    }
  }

  // Reached by clicks from #/m/home: a menu page in at most two clicks, a record in one from its record.
  const byPattern = Object.fromEntries(V1_ROUTES.map((r) => [r.pattern, r]));
  async function reach(r) {
    if (r.menu) {
      t.assert(r.menu.length <= 2, `${r.pattern}: ${r.menu.length} clicks from the menu`);
      await t.goto('#/m/home');
      await t.waitFor('home-tasks');
      for (const id of r.menu) await t.click(id);
      return `Home → ${r.menu.join(' → ')}`;
    }
    const via = await reach(byPattern[r.record]);
    const did = await step(r.click);
    return `${via} → ${did}`;
  }
  let mba = 0;
  for (const r of V1_ROUTES.filter((x) => x.pattern.startsWith('/m/'))) {
    t.assert(r.menu || (r.record && r.click && !Array.isArray(r.click)), `${r.pattern}: no menu path and no one-click record path`);
    const path = await reach(r);
    await t.waitUntil((want) => window.__MBA__.router.current().pattern === want, { arg: r.pattern }).catch(() => {});
    const got = await pattern();
    t.assert(got === r.pattern, `${path} reached ${got}, not ${r.pattern}`);
    await t.waitFor('page-title');
    const title = await t.textOf('page-title');
    t.assert(title && !/not found/i.test(title), `${r.pattern} via clicks: page title "${title}"`);
    t.log(`${r.pattern}: ${path} → "${title}"`);
    mba++;
  }
  t.log(`${ACTION_PLACES.length} actions enabled in their V2 places; ${V1_ROUTES.length} V1 routes open; ${mba} MBA routes reached by clicks from Home`);
}
