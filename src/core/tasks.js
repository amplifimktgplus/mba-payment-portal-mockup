// Guided tasks (V2, design §7.3; plan Task 7): the pure lookups behind #/m/task/<id>. DOM-free.
//   accountMatcher    the search rule (name, MBA reference or mobile digits), also the top bar's
//   findPeople        people found by name, MBA reference or mobile digits, grouped by person (C5)
//   sendableReason    why a loan's payment plan can't be sent yet (null: it can)
//   paymentLookup     payments, checkouts and requests by MBA-TXN / MBA-REQ number, name or mobile
//   plainPaymentStatus  a payment's state in one plain sentence
//
// Mobile digits (a choice, design §13): a run of 4 or more digits matches the END of the borrower's
// normalised mobile, so the last four digits people read off a masked number (••••7310) find that
// person and no one whose number merely contains them; a whole number, typed in any local or
// international format, matches too.

import { normalizeMobile, personKey, personAccounts, currentArrangement, arrangementProgress, LIVE_ARRANGEMENT, OPEN_REQUEST } from './selectors.js';
import { borrowerName, maskMobile } from './format.js';
import { phtDate } from './clock.js';

const vals = (m) => Object.values(m || {});
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MAX_RESULTS = 8;

/** '2026-10-04T19:12:00+08:00' → '4 Oct 2026' (PHT). */
export function fmtDayMonthYear(iso) {
  const [y, m, d] = phtDate(iso).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/**
 * 'Juan' / 'MBA-REF-…' / '0917 123 7310' → the account matcher a query stands for (null: too short):
 * a name word prefix ("ma" → Maria, Mark; not Tomas), part of an MBA reference, or 4+ mobile digits
 * (the note at the top). One rule for the guided tasks and the top-bar search (mba/layout.js).
 */
export function accountMatcher(q) {
  const s = String(q ?? '').trim().toLowerCase();
  if (s.length < 2) return null;
  const digits = /^[\d\s()+.-]+$/.test(s) ? s.replace(/\D/g, '') : '';
  const mobile = digits.length >= 4 ? normalizeMobile(digits) : null;
  return (acc) => {
    const name = borrowerName(acc).toLowerCase();
    if (name.startsWith(s) || name.split(/[\s.]+/).some((w) => w && w.startsWith(s))) return true;
    if (String(acc.ref ?? '').toLowerCase().includes(s)) return true;
    return !!mobile && (normalizeMobile(acc.borrower?.mobile) || '').endsWith(mobile);
  };
}

/** A person's key as a testid-safe slug: '639171237310|juan|d' → '639171237310-juan-d'. */
function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
const personSlug = (acc) => slug(personKey(acc) ?? `account ${acc.id}`);

const CLOSED_PAUSE = Object.freeze({ disputed: 'Collection is paused: disputed', on_hold: 'Collection is paused: on hold' });

/**
 * Why a loan's payment plan can't be sent yet, or null when it can: a live plan (active or partially
 * paid) with an installment due, on a loan that is neither disputed nor on hold. Checked in the order
 * V1's sendPaymentLink checks them.
 */
export function sendableReason(state, accountId) {
  const acc = state.accounts?.[accountId];
  if (!acc) return 'No payment plan yet';
  if (CLOSED_PAUSE[acc.status]) return CLOSED_PAUSE[acc.status];
  const arr = currentArrangement(state, accountId);
  if (arr && arr.status === 'completed') return 'Nothing is due on this plan';
  if (!arr || !LIVE_ARRANGEMENT.includes(arr.status)) return 'No payment plan yet';
  if (!arrangementProgress(state, arr.id).next) return 'Nothing is due on this plan';
  return null;
}

const CLOSED_ACCOUNT = Object.freeze(['settled', 'uncollectable', 'returned']);
const IN_PROGRESS = Object.freeze(['draft', 'pending_approval', 'active', 'partially_paid']);

/**
 * Why a loan can't take a new payment plan, or null when it can: V1's createArrangement guards
 * (closed, disputed, a plan already in progress), in plain words.
 */
export function newPlanReason(state, accountId) {
  const acc = state.accounts?.[accountId];
  if (!acc) return 'Loan not found';
  if (CLOSED_ACCOUNT.includes(acc.status)) return 'This loan is closed';
  if (acc.status === 'disputed') return 'Collection is paused: disputed';
  const cur = currentArrangement(state, accountId);
  if (!cur || !IN_PROGRESS.includes(cur.status)) return null;
  if (cur.status === 'pending_approval') return 'A payment plan is waiting for approval';
  if (cur.status === 'draft') return 'A draft payment plan is open: change it on its page';
  return 'Already has a live payment plan';
}

/** One person (findPeople's shape) built from any of their accounts. */
function personEntry(state, acc) {
  const accounts = personAccounts(state, acc.id).map((a) => {
    const reason = sendableReason(state, a.id);
    return {
      accountId: a.id,
      ref: a.ref,
      creditorName: state.creditors?.[a.creditorId]?.name ?? '',
      arrangementId: currentArrangement(state, a.id)?.id ?? null,
      sendable: reason === null,
      reason,
    };
  });
  return { key: personSlug(acc), name: borrowerName(acc), maskedMobile: maskMobile(acc.borrower?.mobile), accounts };
}

/** The person an account belongs to, in findPeople's shape; null for an unknown id. */
export function personOf(state, accountId) {
  const acc = state.accounts?.[accountId];
  return acc ? personEntry(state, acc) : null;
}

/**
 * People matching a query (2+ characters): a name word prefix, an MBA reference substring, or 4+
 * mobile digits (see the note at the top). Grouped by person (personKey), sorted by name, at most 8.
 * Each person lists every loan they have, with whether its plan can be sent.
 */
export function findPeople(state, q) {
  const hit = accountMatcher(q);
  if (!hit) return [];
  const people = new Map();
  for (const acc of vals(state.accounts)) {
    if (!hit(acc)) continue;
    const key = personSlug(acc);
    if (!people.has(key)) people.set(key, personEntry(state, acc));
  }
  return [...people.values()]
    .sort((a, b) => a.name.localeCompare(b.name) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .slice(0, MAX_RESULTS);
}

// ------------------------------------------------------------------------------------------------
// Payments

const isRequest = (r) => !!r && 'installmentId' in r && 'deliveries' in r;
const isPayment = (r) => !!r && 'attemptId' in r && 'gross' in r;
const historyAt = (r, status) => (r.history || []).find((x) => x.status === status)?.at ?? null;

/**
 * One plain sentence for a checkout attempt, a verified payment or a payment request, as stored in
 * state. A paid request may carry `method` (paymentLookup adds the method of the checkout that paid
 * it). Exact wording for the six cases the plan names; the rest (checkouts that were started,
 * cancelled or timed out; requests not sent yet or cancelled) say the same thing just as plainly.
 */
export function plainPaymentStatus(record) {
  if (!record) return 'Not found';
  if (isPayment(record)) {
    return record.refunded
      ? `Refunded on ${fmtDayMonthYear(record.refundedAt)}`
      : `Paid on ${fmtDayMonthYear(record.paidAt)} via ${record.method}`;
  }
  if (isRequest(record)) {
    switch (record.status) {
      case 'paid': return record.method ? `Paid on ${fmtDayMonthYear(record.paidAt)} via ${record.method}` : `Paid on ${fmtDayMonthYear(record.paidAt)}`;
      case 'expired': return record.replacedById ? 'Link expired; a new one was created' : 'Link expired; no new one was created';
      case 'cancelled': return 'Request cancelled: nothing is collected on it';
      // A request never has a link of its own: the borrower pays through the plan's one link.
      case 'created': return (record.deliveries || []).length ? 'Link sent, not paid yet' : 'Not sent yet: the plan\'s link hasn\'t been sent to the borrower';
      default: return OPEN_REQUEST.includes(record.status) ? 'Link sent, not paid yet' : String(record.status);
    }
  }
  switch (record.status) {
    case 'paid': return `Paid on ${fmtDayMonthYear(record.paidAt ?? historyAt(record, 'paid') ?? record.createdAt)} via ${record.method}`;
    case 'pending': return 'Still being confirmed: don\'t ask the borrower to pay again';
    case 'failed': return 'Failed: no money was taken';
    case 'refunded': return `Refunded on ${fmtDayMonthYear(record.refundedAt ?? historyAt(record, 'refunded') ?? record.createdAt)}`;
    case 'initiated': return 'Started, not finished: no money was taken';
    case 'cancelled': return 'Cancelled: no money was taken';
    case 'expired': return 'Checkout timed out: no money was taken';
    default: return String(record.status);
  }
}

const KIND_OF_ATTEMPT = (a) => (['paid', 'refunded'].includes(a.status) ? 'payment' : 'attempt');

/** A lookup result for a checkout attempt (a 'payment' once verified) or a request. */
function resultOf(state, record) {
  const acc = state.accounts?.[record.accountId];
  const who = borrowerName(acc);
  if (isRequest(record)) {
    const paidBy = record.status === 'paid' ? vals(state.attempts).find((a) => a.requestId === record.id && ['paid', 'refunded'].includes(a.status)) : null;
    return {
      kind: 'request', id: record.id, label: `${record.id} · ${who}`, href: `#/m/requests/${record.id}`,
      plain: plainPaymentStatus(paidBy ? { ...record, method: paidBy.method } : record),
      at: record.createdAt,
    };
  }
  return { kind: KIND_OF_ATTEMPT(record), id: record.id, label: `${record.id} · ${who}`, href: `#/m/transactions/${record.id}`, plain: plainPaymentStatus(record), at: record.createdAt };
}

const newestFirst = (a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1);
const strip = ({ at, ...r }) => r;

/**
 * Up to 8 results { kind: 'payment'|'attempt'|'request', id, label, href, plain }:
 *   - an MBA-TXN- / MBA-REQ- number (any case; part of one matches too), the exact one first;
 *   - otherwise a name word prefix or mobile digits (as findPeople): that person's checkouts and
 *     payments, and their requests not yet paid (a paid request is shown by its payment), newest first.
 */
export function paymentLookup(state, q) {
  const s = String(q ?? '').trim();
  if (s.length < 2) return [];
  const up = s.toUpperCase();
  if (/^MBA-(TXN|REQ)-/.test(up)) {
    const pool = up.startsWith('MBA-TXN-') ? vals(state.attempts) : vals(state.requests);
    const hits = pool.filter((r) => r.id.toUpperCase().includes(up)).map((r) => resultOf(state, r));
    hits.sort((a, b) => (b.id.toUpperCase() === up) - (a.id.toUpperCase() === up) || newestFirst(a, b));
    return hits.slice(0, MAX_RESULTS).map(strip);
  }
  const ids = new Set();
  for (const p of findPeople(state, s)) for (const a of p.accounts) ids.add(a.accountId);
  if (!ids.size) return [];
  const out = [
    ...vals(state.attempts).filter((a) => ids.has(a.accountId)),
    ...vals(state.requests).filter((r) => ids.has(r.accountId) && r.status !== 'paid'),
  ].map((r) => resultOf(state, r));
  return out.sort(newestFirst).slice(0, MAX_RESULTS).map(strip);
}
