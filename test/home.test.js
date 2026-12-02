// V2 Task 5 — Home by role (design §7.2): each role's four tasks, the "Needs your attention" items
// with counts computed from state (never typed in), and the At a glance figures.
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSeedState } from '../src/data/seed.js';
import { TASKS_BY_ROLE, attentionItems, glance } from '../src/core/home.js';
import { can, ROLES } from '../src/core/permissions.js';
import { kpis } from '../src/core/selectors.js';
import { DEMO_NOW, DEMO_TODAY, addMinutes } from '../src/core/clock.js';
import { formatPHP } from '../src/core/money.js';

const SEED = createSeedState();
const S = SEED;
const vals = (m) => Object.values(m);
const itemOf = (state, role, id) => attentionItems(state, role).find((x) => x.id === id) || null;

// The plan's exact task table (Task 5 interface).
const TASK_TABLE = {
  'send-qr': { label: 'Send a payment QR', text: 'Email it while the borrower is on the phone', icon: 'qr', href: '#/m/task/send-qr', action: 'request.send' },
  'find-borrower': { label: 'Find a borrower', text: 'See their loans, plan and history', icon: 'search', href: '#/m/task/find-borrower' },
  'setup-plan': { label: 'Set up a payment plan', text: 'Record what you agreed on the call', icon: 'arrangements', href: '#/m/task/setup-plan', action: 'arrangement.draft' },
  'check-payment': { label: 'Check a payment', text: 'See if it went through', icon: 'transactions', href: '#/m/task/check-payment' },
  approve: { label: 'Approve payment plans', text: 'Plans waiting for your sign-off', icon: 'arrangements', href: '#/m/task/approve', action: 'arrangement.approve' },
  'match-payments': { label: 'Match payments', text: 'Payments to check against PayMongo', icon: 'reconciliation', href: '#/m/reconciliation?tab=queue', action: 'recon.resolve' },
  'pay-creditors': { label: 'Pay creditors', text: 'What is owed to each creditor', icon: 'remittances', href: '#/m/remittances' },
  reports: { label: 'Reports', text: 'Download the collection reports', icon: 'reports', href: '#/m/reports' },
  'import-portfolio': { label: 'Import a portfolio', text: 'Add new accounts from a creditor file', icon: 'portfolios', href: '#/m/portfolios', action: 'portfolio.import' },
  'add-creditor': { label: 'Add a creditor', text: 'Register a company MBA collects for', icon: 'creditors', href: '#/m/creditors/new', action: 'creditor.manage' },
};
const ROLE_TASKS = {
  agent: ['send-qr', 'find-borrower', 'setup-plan', 'check-payment'],
  supervisor: ['approve', 'find-borrower', 'send-qr', 'check-payment'],
  finance: ['match-payments', 'pay-creditors', 'reports', 'check-payment'],
  admin: ['import-portfolio', 'add-creditor', 'approve', 'find-borrower'],
};

test('every role has its four tasks, in order, and may do each one', () => {
  assert.deepEqual(Object.keys(TASKS_BY_ROLE).sort(), [...ROLES].sort());
  for (const role of ROLES) {
    const tasks = TASKS_BY_ROLE[role];
    assert.deepEqual(tasks.map((t) => t.id), ROLE_TASKS[role], role);
    for (const t of tasks) {
      assert.deepEqual({ ...t }, { id: t.id, ...TASK_TABLE[t.id] }, `${role}: ${t.id}`);
      if (t.action) assert.ok(can(role, t.action), `${role} may not ${t.action} (${t.id})`);
    }
  }
});

test('each role\'s attention items come in the plan\'s order', () => {
  const ORDER = {
    agent: ['late', 'followups', 'returned', 'not-opened'],
    supervisor: ['approvals', 'escalated', 'defaulted', 'late'],
    finance: ['exceptions', 'pending-payments'],
    admin: ['approvals', 'import-errors', 'exceptions'],
  };
  for (const role of ROLES) {
    const items = attentionItems(S, role);
    assert.deepEqual(items.map((x) => x.id), ORDER[role], role); // every seeded count is above zero
    assert.ok(items.length <= 4, `${role}: at most four items`);
    for (const x of items) assert.deepEqual(Object.keys(x).sort(), ['action', 'count', 'href', 'id', 'text', 'title'], `${role}: ${x.id}`);
  }
});

test('supervisor\'s first item is approvals, with 7 plans waiting', () => {
  const first = attentionItems(S, 'supervisor')[0];
  assert.equal(first.id, 'approvals');
  assert.equal(first.count, 7);
  assert.deepEqual({ title: first.title, text: first.text, action: first.action, href: first.href }, {
    title: 'Plans waiting for approval', text: 'A supervisor needs to sign off', action: 'Review', href: '#/m/task/approve',
  });
});

test('finance\'s exceptions count is 9', () => {
  const x = itemOf(S, 'finance', 'exceptions');
  assert.equal(x.count, 9);
  assert.deepEqual({ title: x.title, text: x.text, action: x.action, href: x.href }, {
    title: 'Payments that don\'t match', text: 'Our records and PayMongo\'s differ', action: 'Check', href: '#/m/reconciliation?tab=queue',
  });
});

/** The design §7.2 definitions, computed here from state, independently of src/core/home.js. */
function definitions(state) {
  const latestContact = {};
  for (const c of vals(state.contactAttempts)) if (!latestContact[c.accountId] || c.at > latestContact[c.accountId].at) latestContact[c.accountId] = c;
  const lastEvent = (a) => (a.history || []).reduce((best, e) => (!best || e.at >= best.at ? e : best), null);
  const lastDelivery = (r) => (r.deliveries || []).reduce((best, d) => (!best || d.at >= best.at ? d : best), null);
  const dayAgo = addMinutes(DEMO_NOW, -24 * 60);
  const overdue = vals(state.installments).filter((i) => i.status === 'overdue');
  const batch = vals(state.importBatches).reduce((best, b) => (!best || b.at > best.at ? b : best), null);
  return {
    late: { count: overdue.length, text: `${formatPHP(overdue.reduce((s, i) => s + i.amount, 0))} to follow up` },
    followups: vals(state.accounts).filter((a) => !['settled', 'uncollectable', 'returned'].includes(a.status)
      && latestContact[a.id]?.nextAt && latestContact[a.id].nextAt <= DEMO_TODAY).length,
    returned: vals(state.arrangements).filter((a) => a.status === 'draft' && lastEvent(a)?.action === 'rejected').length,
    'not-opened': vals(state.requests).filter((r) => r.status === 'sent' && lastDelivery(r) && lastDelivery(r).at <= dayAgo).length,
    approvals: vals(state.arrangements).filter((a) => a.status === 'pending_approval').length,
    escalated: vals(state.accounts).filter((a) => a.status === 'escalated').length,
    defaulted: vals(state.arrangements).filter((a) => a.status === 'defaulted').length,
    exceptions: vals(state.exceptions).filter((e) => e.status !== 'resolved').length,
    'pending-payments': vals(state.attempts).filter((a) => a.status === 'pending').length,
    'import-errors': { count: batch ? batch.errors.length : 0, href: batch ? `#/m/portfolios/${batch.portfolioId}/import?batch=${batch.id}` : null },
  };
}
const ROLE_OF = { late: 'agent', followups: 'agent', returned: 'agent', 'not-opened': 'agent', approvals: 'supervisor', escalated: 'supervisor', defaulted: 'supervisor', exceptions: 'finance', 'pending-payments': 'finance', 'import-errors': 'admin' };

function assertCounts(state, label) {
  const want = definitions(state);
  for (const [id, def] of Object.entries(want)) {
    const count = typeof def === 'number' ? def : def.count;
    const x = itemOf(state, ROLE_OF[id], id);
    if (count === 0) {
      assert.equal(x, null, `${label}: ${id} has a zero count and must be dropped`);
      continue;
    }
    assert.ok(x, `${label}: ${id} missing`);
    assert.equal(x.count, count, `${label}: ${id}`);
    if (def.text) assert.equal(x.text, def.text, `${label}: ${id} text`);
    if (def.href) assert.equal(x.href, def.href, `${label}: ${id} href`);
  }
  return want;
}

test('each count equals its definition, computed from state', () => {
  const want = assertCounts(S, 'seed');
  // The seed's figures (also the preview's late total: 11 installments, ₱72,250.13).
  assert.deepEqual(
    Object.fromEntries(Object.entries(want).map(([k, v]) => [k, typeof v === 'number' ? v : v.count])),
    { late: 11, followups: 97, returned: 1, 'not-opened': 31, approvals: 7, escalated: 8, defaulted: 9, exceptions: 9, 'pending-payments': 3, 'import-errors': 2 },
  );
  assert.equal(itemOf(S, 'agent', 'late').text, '₱72,250.13 to follow up');
  assert.equal(itemOf(S, 'admin', 'import-errors').href, '#/m/portfolios/pf_tdb/import?batch=ib_004');
});

test('counts follow the data, not the seed', () => {
  const S2 = structuredClone(SEED);
  // late: one more overdue installment
  const due = vals(S2.installments).find((i) => i.status === 'due');
  due.status = 'overdue';
  // follow-ups: Juan's latest contact asks for a call today; a closed account never counts
  S2.contactAttempts.ca_new = { id: 'ca_new', accountId: 'ac_juan', channel: 'call', outcome: 'no_contact', note: 'n', by: 'ag_1', at: '2026-11-26T09:30:00+08:00', nextAt: DEMO_TODAY };
  const settled = vals(S2.accounts).find((a) => a.status === 'settled');
  S2.contactAttempts.ca_old = { id: 'ca_old', accountId: settled.id, channel: 'call', outcome: 'no_contact', note: 'n', by: 'ag_1', at: '2026-11-26T09:40:00+08:00', nextAt: '2026-11-01' };
  // sent back: a second draft is rejected; the first one is submitted again (no longer "sent back")
  const drafts = vals(S2.arrangements).filter((a) => a.status === 'draft');
  const back = drafts.find((a) => a.history.at(-1).action === 'rejected');
  back.history.push({ action: 'submitted', by: 'agent', at: '2026-11-26T09:50:00+08:00' });
  const other = drafts.find((a) => a !== back);
  other.history.push({ action: 'rejected', by: 'supervisor', at: '2026-11-26T09:55:00+08:00', note: 'x' });
  // not opened: a counted link is sent again an hour ago, so it does not count yet
  const sent = vals(S2.requests).find((r) => r.status === 'sent' && r.deliveries.length && r.deliveries.every((d) => d.at <= addMinutes(DEMO_NOW, -24 * 60)));
  sent.deliveries.push({ channel: 'sms', to: '••••0000', at: '2026-11-26T09:00:00+08:00', by: 'agent' });
  // escalated, defaulted, pending, import errors
  vals(S2.accounts).find((a) => a.status === 'contacted').status = 'escalated';
  vals(S2.arrangements).find((a) => a.status === 'defaulted').status = 'cancelled';
  vals(S2.attempts).find((a) => a.status === 'pending').status = 'paid';
  S2.importBatches.ib_009 = { id: 'ib_009', portfolioId: 'pf_dla', filename: 'x.csv', status: 'partial', rows: 12, accepted: 9, errors: [{ row: 2, field: 'mobile', message: 'm' }, { row: 3, field: 'mobile', message: 'm' }, { row: 4, field: 'mobile', message: 'm' }], at: '2026-11-26T09:58:00+08:00' };
  const want = assertCounts(S2, 'changed');
  assert.deepEqual(
    Object.fromEntries(Object.entries(want).map(([k, v]) => [k, typeof v === 'number' ? v : v.count])),
    { late: 12, followups: 98, returned: 1, 'not-opened': 30, approvals: 7, escalated: 9, defaulted: 8, exceptions: 9, 'pending-payments': 2, 'import-errors': 3 },
  );
  assert.equal(itemOf(S2, 'admin', 'import-errors').href, '#/m/portfolios/pf_dla/import?batch=ib_009');
});

test('zero counts are dropped', () => {
  const S2 = structuredClone(SEED);
  for (const a of vals(S2.arrangements)) if (a.status === 'pending_approval') a.status = 'draft';
  assert.equal(itemOf(S2, 'supervisor', 'approvals'), null);
  assert.equal(itemOf(S2, 'admin', 'approvals'), null);
  assert.deepEqual(attentionItems(S2, 'supervisor').map((x) => x.id), ['escalated', 'defaulted', 'late']);
  // nothing to do at all: an empty list (Home then says "All clear")
  for (const e of vals(S2.exceptions)) e.status = 'resolved';
  for (const a of vals(S2.attempts)) if (a.status === 'pending') a.status = 'paid';
  assert.deepEqual(attentionItems(S2, 'finance'), []);
  assert.deepEqual(attentionItems(S2, 'nobody'), []);
});

test('the attention table: titles, texts, actions and links', () => {
  const table = {};
  for (const role of ROLES) for (const x of attentionItems(S, role)) table[x.id] = { title: x.title, text: x.id === 'late' ? null : x.text, action: x.action, href: x.id === 'import-errors' ? null : x.href };
  assert.deepEqual(table, {
    late: { title: 'Late installments', text: null, action: 'See list', href: '#/m/arrangements?filter=late' },
    followups: { title: 'Follow-ups due today', text: 'Borrowers you planned to contact by today', action: 'Open list', href: '#/m/accounts?filter=followups' },
    returned: { title: 'Plans sent back', text: 'A supervisor asked for changes', action: 'Fix', href: '#/m/arrangements?filter=returned' },
    'not-opened': { title: 'Links not opened yet', text: 'Sent over a day ago and not opened', action: 'See list', href: '#/m/requests?filter=not-opened' },
    approvals: { title: 'Plans waiting for approval', text: 'A supervisor needs to sign off', action: 'Review', href: '#/m/task/approve' },
    escalated: { title: 'Escalated borrowers', text: 'Agents asked for your help', action: 'Open list', href: '#/m/accounts?filter=escalated' },
    defaulted: { title: 'Plans that defaulted', text: 'Missed installments ended these plans', action: 'Open list', href: '#/m/arrangements?status=defaulted' },
    exceptions: { title: 'Payments that don\'t match', text: 'Our records and PayMongo\'s differ', action: 'Check', href: '#/m/reconciliation?tab=queue' },
    'pending-payments': { title: 'Payments still being confirmed', text: 'Waiting for PayMongo to confirm', action: 'See list', href: '#/m/transactions?status=pending' },
    'import-errors': { title: 'Import rows with errors', text: 'Rows in the last file that need fixing', action: 'Fix', href: null },
  });
});

test('At a glance comes from the dashboard figures', () => {
  const k = kpis(S);
  assert.deepEqual(glance(S), { collectedThisMonth: k.collectedThisMonth, dueThisWeek: k.dueThisWeek, activePlans: k.activeArrangements });
});
