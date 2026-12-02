// Home by role (V2, design §7.2; plan Task 5). Pure: the four tasks each role starts from, the
// "Needs your attention" items with counts computed from state (never typed in), and the At a
// glance figures. The list pages that an attention button opens use the same definitions below,
// so each count equals the rows its button shows (src/mba/home.js draws the chip and the count).
//
// Counts cover the whole team (design C11): the demo has no logins or per-user data.
// Threshold chosen here (design §13): a link is "not opened yet" once its last delivery is 24 hours
// or more before the fixed demo clock (DEMO_NOW, 26 Nov 2026 10:00 PHT).

import { DEMO_NOW, DEMO_TODAY, addMinutes } from './clock.js';
import { formatPHP } from './money.js';
import { kpis } from './selectors.js';

const vals = (m) => Object.values(m || {});
const freeze = (o) => Object.freeze(o);

// ------------------------------------------------------------------------------------------------
// Tasks

/** Task = { id, label, text, icon, href, action? }; action is the permission the task needs. */
export const TASKS = freeze({
  'send-qr': freeze({ id: 'send-qr', label: 'Send a payment QR', text: 'Email it while the borrower is on the phone', icon: 'qr', href: '#/m/task/send-qr', action: 'request.send' }),
  'find-borrower': freeze({ id: 'find-borrower', label: 'Find a borrower', text: 'See their loans, plan and history', icon: 'search', href: '#/m/task/find-borrower' }),
  'setup-plan': freeze({ id: 'setup-plan', label: 'Set up a payment plan', text: 'Record what you agreed on the call', icon: 'arrangements', href: '#/m/task/setup-plan', action: 'arrangement.draft' }),
  'check-payment': freeze({ id: 'check-payment', label: 'Check a payment', text: 'See if it went through', icon: 'transactions', href: '#/m/task/check-payment' }),
  approve: freeze({ id: 'approve', label: 'Approve payment plans', text: 'Plans waiting for your sign-off', icon: 'arrangements', href: '#/m/task/approve', action: 'arrangement.approve' }),
  'match-payments': freeze({ id: 'match-payments', label: 'Match payments', text: 'Payments to check against PayMongo', icon: 'reconciliation', href: '#/m/reconciliation?tab=queue', action: 'recon.resolve' }),
  'pay-creditors': freeze({ id: 'pay-creditors', label: 'Pay creditors', text: 'What is owed to each creditor', icon: 'remittances', href: '#/m/remittances' }),
  reports: freeze({ id: 'reports', label: 'Reports', text: 'Download the collection reports', icon: 'reports', href: '#/m/reports' }),
  'import-portfolio': freeze({ id: 'import-portfolio', label: 'Import a portfolio', text: 'Add new accounts from a creditor file', icon: 'portfolios', href: '#/m/portfolios', action: 'portfolio.import' }),
  'add-creditor': freeze({ id: 'add-creditor', label: 'Add a creditor', text: 'Register a company MBA collects for', icon: 'creditors', href: '#/m/creditors/new', action: 'creditor.manage' }),
});

const tasksOf = (...ids) => freeze(ids.map((id) => TASKS[id]));

/** Each role's four tasks, in order (design §7.2). */
export const TASKS_BY_ROLE = freeze({
  agent: tasksOf('send-qr', 'find-borrower', 'setup-plan', 'check-payment'),
  supervisor: tasksOf('approve', 'find-borrower', 'send-qr', 'check-payment'),
  finance: tasksOf('match-payments', 'pay-creditors', 'reports', 'check-payment'),
  admin: tasksOf('import-portfolio', 'add-creditor', 'approve', 'find-borrower'),
});

// ------------------------------------------------------------------------------------------------
// Definitions (design §7.2): each returns the records it counts.

const CLOSED_ACCOUNT = freeze(['settled', 'uncollectable', 'returned']);
/** The latest of a list by `at`; on a tie the later entry wins (records are appended in order). */
const latestBy = (list) => list.reduce((best, x) => (!best || x.at >= best.at ? x : best), null);

/** Late installments: installments with status overdue. */
export function lateInstallments(state) {
  return vals(state.installments).filter((i) => i.status === 'overdue');
}

/** The plans that hold a late installment (the rows "See list" opens). */
export function latePlanIds(state) {
  return new Set(lateInstallments(state).map((i) => i.arrangementId));
}

/** Follow-ups due today: accounts whose latest contact attempt has nextAt on or before the demo date, closed accounts excluded. */
export function followUpAccounts(state) {
  const latest = {};
  for (const c of vals(state.contactAttempts)) {
    const cur = latest[c.accountId];
    if (!cur || c.at >= cur.at) latest[c.accountId] = c;
  }
  return vals(state.accounts).filter((a) => !CLOSED_ACCOUNT.includes(a.status) && latest[a.id]?.nextAt && latest[a.id].nextAt <= DEMO_TODAY);
}

/** Plans sent back: plans in draft whose latest history event is "rejected" (returned to draft). */
export function sentBackPlans(state) {
  return vals(state.arrangements).filter((a) => a.status === 'draft' && latestBy(a.history || [])?.action === 'rejected');
}

/** Links not opened yet: open requests in status sent whose last delivery was 24 hours or more before the demo clock. */
export function unopenedRequests(state) {
  const dayAgo = addMinutes(DEMO_NOW, -24 * 60);
  return vals(state.requests).filter((r) => {
    if (r.status !== 'sent') return false;
    const last = latestBy(r.deliveries || []);
    return !!last && last.at <= dayAgo;
  });
}

/** Plans waiting for approval. */
export const approvalPlans = (state) => vals(state.arrangements).filter((a) => a.status === 'pending_approval');
/** Escalated borrowers. */
export const escalatedAccounts = (state) => vals(state.accounts).filter((a) => a.status === 'escalated');
/** Plans that defaulted. */
export const defaultedPlans = (state) => vals(state.arrangements).filter((a) => a.status === 'defaulted');
/** Payments that don't match: exceptions not resolved. */
export const openExceptions = (state) => vals(state.exceptions).filter((e) => e.status !== 'resolved');
/** Payments still being confirmed: attempts with status pending. */
export const pendingAttempts = (state) => vals(state.attempts).filter((a) => a.status === 'pending');

/** The latest import batch (by time; on a tie the later id), or null. */
export function latestImportBatch(state) {
  return vals(state.importBatches).reduce((best, b) => (!best || b.at > best.at || (b.at === best.at && b.id > best.id) ? b : best), null);
}

// ------------------------------------------------------------------------------------------------
// Needs your attention

/** AttentionItem = { id, count, title, text, action, href }. Static parts, by id. */
export const ATTENTION = freeze({
  late: freeze({ title: 'Late installments', action: 'See list', href: '#/m/arrangements?filter=late' }),
  followups: freeze({ title: 'Follow-ups due today', text: 'Borrowers you planned to contact by today', action: 'Open list', href: '#/m/accounts?filter=followups' }),
  returned: freeze({ title: 'Plans sent back', text: 'A supervisor asked for changes', action: 'Fix', href: '#/m/arrangements?filter=returned' }),
  'not-opened': freeze({ title: 'Links not opened yet', text: 'Sent over a day ago and not opened', action: 'See list', href: '#/m/requests?filter=not-opened' }),
  approvals: freeze({ title: 'Plans waiting for approval', text: 'A supervisor needs to sign off', action: 'Review', href: '#/m/task/approve' }),
  escalated: freeze({ title: 'Escalated borrowers', text: 'Agents asked for your help', action: 'Open list', href: '#/m/accounts?filter=escalated' }),
  defaulted: freeze({ title: 'Plans that defaulted', text: 'Missed installments ended these plans', action: 'Open list', href: '#/m/arrangements?status=defaulted' }),
  exceptions: freeze({ title: 'Payments that don\'t match', text: 'Our records and PayMongo\'s differ', action: 'Check', href: '#/m/reconciliation?tab=queue' }),
  'pending-payments': freeze({ title: 'Payments still being confirmed', text: 'Waiting for PayMongo to confirm', action: 'See list', href: '#/m/transactions?status=pending' }),
  'import-errors': freeze({ title: 'Import rows with errors', text: 'Rows in the last file that need fixing', action: 'Fix' }),
});

/** Each role's attention items, in order (design §7.2 and its 2026-12-03 amendment for Finance). */
export const ATTENTION_BY_ROLE = freeze({
  agent: freeze(['late', 'followups', 'returned', 'not-opened']),
  supervisor: freeze(['approvals', 'escalated', 'defaulted', 'late']),
  finance: freeze(['exceptions', 'pending-payments']),
  admin: freeze(['approvals', 'import-errors', 'exceptions']),
});

/** The import page showing a batch's result and its error rows. */
export const importBatchHref = (batch) => `#/m/portfolios/${batch.portfolioId}/import?batch=${batch.id}`;

/** id → { count, text?, href? } computed from state. */
const COUNTERS = {
  late: (s) => {
    const list = lateInstallments(s);
    return { count: list.length, text: `${formatPHP(list.reduce((sum, i) => sum + i.amount, 0))} to follow up` };
  },
  followups: (s) => ({ count: followUpAccounts(s).length }),
  returned: (s) => ({ count: sentBackPlans(s).length }),
  'not-opened': (s) => ({ count: unopenedRequests(s).length }),
  approvals: (s) => ({ count: approvalPlans(s).length }),
  escalated: (s) => ({ count: escalatedAccounts(s).length }),
  defaulted: (s) => ({ count: defaultedPlans(s).length }),
  exceptions: (s) => ({ count: openExceptions(s).length }),
  'pending-payments': (s) => ({ count: pendingAttempts(s).length }),
  'import-errors': (s) => {
    const batch = latestImportBatch(s);
    return batch ? { count: batch.errors.length, href: importBatchHref(batch) } : { count: 0 };
  },
};

/** The role's attention items with a count above zero, in the role's order. */
export function attentionItems(state, role) {
  const out = [];
  for (const id of ATTENTION_BY_ROLE[role] || []) {
    const c = COUNTERS[id](state);
    if (!c.count) continue;
    const a = ATTENTION[id];
    out.push({ id, count: c.count, title: a.title, text: c.text ?? a.text, action: a.action, href: c.href ?? a.href });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// At a glance, greeting

/** Collected this month, due this week ({amount, count}) and active plans: V1's dashboard figures. */
export function glance(state) {
  const k = kpis(state);
  return { collectedThisMonth: k.collectedThisMonth, dueThisWeek: k.dueThisWeek, activePlans: k.activeArrangements };
}

/** 'Good morning' / 'Good afternoon' / 'Good evening' for a PHT timestamp (the demo clock). */
export function greeting(iso = DEMO_NOW) {
  const hour = Number(String(iso).slice(11, 13));
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}
