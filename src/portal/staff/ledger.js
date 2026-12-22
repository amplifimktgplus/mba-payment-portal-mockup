// What the portal itself saves once it has a staff side (V4, 2026-12-22): one record per QR, payment
// facts only. Pure, no DOM. The demo reads the records out of its sample data; FIELDS is the whole list,
// and test/portal-staff.test.js fails if a record ever carries anything else.

import { hashStr } from '../../core/rng.js';

export const FIELDS = Object.freeze([
  'qr', 'ref', 'code', 'amount', 'status', 'method', 'receipt', 'paymentId', 'agent',
  'createdAt', 'openedAt', 'paidAt', 'expiresAt', 'crmAt', 'tries',
]);
export const NEVER = Object.freeze([
  'Name', 'Mobile number', 'Email', 'Creditor', 'Loan balance and schedule', 'One-time codes', 'Card or e-wallet details',
]);

/** status → [label, tone] for the chips. */
export const STATUS = Object.freeze({
  created: ['Created', 'info'],
  sent: ['Sent', 'info'],
  opened: ['Opened', 'info'],
  confirming: ['Confirming', 'warn'],
  failed: ['Payment failed', 'danger'],
  paid: ['Paid', 'ok'],
  refunded: ['Refunded', 'neutral'],
  expired: ['Expired', 'neutral'],
  replaced: ['Replaced', 'neutral'],
  cancelled: ['Cancelled', 'neutral'],
});
export const TABS = Object.freeze([
  ['all', 'All', null],
  ['waiting', 'Waiting', ['created', 'sent', 'opened', 'confirming', 'failed']],
  ['paid', 'Paid', ['paid', 'refunded']],
  ['over', 'Expired or replaced', ['expired', 'replaced', 'cancelled']],
]);

/** The link's code is kept scrambled, so a copied record cannot open anyone's page. (Demo hash; live: SHA-256.) */
const scramble = (code) => [0, 1].map((i) => hashStr(`${i}|${code}`).toString(16).padStart(8, '0')).join('');

const byTime = (a, b) => (a.createdAt < b.createdAt ? -1 : 1);

function statusOf(r, tries, paid) {
  if (paid) return paid.status; // paid | refunded
  const last = tries[tries.length - 1];
  if (last?.status === 'pending') return 'confirming';
  if (r.status === 'cancelled') return r.replacedById ? 'replaced' : 'cancelled';
  if (r.status === 'expired') return 'expired';
  return last?.status === 'failed' ? 'failed' : r.status; // created | sent | opened
}

const cache = new WeakMap(); // the store replaces the whole state on every change

/** Every record, newest first. A payment that is due but has no QR yet is not a record. */
export function ledger(state) {
  if (cache.has(state)) return cache.get(state);
  const group = (coll, key) => {
    const m = new Map();
    for (const x of Object.values(coll)) m.set(x[key], [...(m.get(x[key]) || []), x]);
    return m;
  };
  const attempts = group(state.attempts, 'requestId');
  const events = group(state.webhookEvents, 'attemptId');
  const tokens = group(state.tokens, 'accountId');
  const rows = [];
  for (const r of Object.values(state.requests)) {
    const tries = (attempts.get(r.id) || []).slice().sort(byTime);
    const sent = r.deliveries?.[0];
    if (!sent && !tries.length) continue;
    // In the sample data some borrowers paid through an earlier link before this one was sent.
    const early = !sent || (tries.length > 0 && tries[0].createdAt < sent.at);
    const acc = state.accounts[r.accountId];
    const paid = tries.find((a) => a.status === 'paid' || a.status === 'refunded') || null;
    const shown = paid || tries[tries.length - 1] || null;
    const paidAt = paid ? paid.history.find((x) => x.status === 'paid')?.at ?? r.paidAt ?? null : null;
    const posted = paid ? (events.get(paid.id) || []).flatMap((e) => e.steps).find((x) => x.name === 'posted')?.at : null;
    rows.push({
      qr: r.id,
      ref: acc.ref,
      code: scramble(`${r.id}|${tokens.get(r.accountId)?.[0]?.token ?? ''}`),
      amount: r.amount,
      status: statusOf(r, tries, paid),
      method: shown?.method ?? null,
      receipt: shown?.id ?? null,
      paymentId: paid?.provider?.paymentId ?? null,
      agent: state.agents[sent?.agentId || acc.assigneeId]?.name ?? null,
      createdAt: early ? r.createdAt : sent.at,
      openedAt: r.openedAt ?? null,
      paidAt,
      expiresAt: r.expiresAt,
      crmAt: paid ? posted ?? paidAt : null,
      tries: tries.map((a) => ({ receipt: a.id, method: a.method, status: a.status, at: a.createdAt })),
    });
  }
  rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  cache.set(state, rows);
  return rows;
}

export const recordOf = (state, qr) => ledger(state).find((r) => r.qr === qr) || null;

/** Search over the numbers a record holds. There is no name to search by. */
export function findRecords(rows, { tab = 'all', q = '' } = {}) {
  const want = TABS.find(([id]) => id === tab)?.[2];
  const text = q.trim().toUpperCase();
  return rows.filter((r) => (!want || want.includes(r.status))
    && (!text || [r.qr, r.ref, r.paymentId, ...r.tries.map((t) => t.receipt)].some((v) => v && v.toUpperCase().includes(text))));
}
