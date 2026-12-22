// What an MBA agent can do in V4: sign in, look up one reference, create a QR, and check whose payment a
// record is. No DOM. state.staff holds two kinds of things:
//   saved:       log (which agent looked up which reference, and when)
//   screen only: agentId, find (the CRM's answer), made (the QR just created), seen (a name shown in
//                Transactions). They are dropped as soon as the agent leaves the page (leavePage).

import { POLICIES } from '../../core/config.js';
import { addMinutes, msBetween } from '../../core/clock.js';
import { borrowerName, maskEmail, maskMobile } from '../../core/format.js';
import { currentArrangement, arrangementProgress, LIVE_ARRANGEMENT } from '../../core/selectors.js';
import { stamp, nowOf } from '../../core/store.js';
import { ok, fail, createRequest, ensureToken, deliveriesOf, sameDay } from '../../core/actions/util.js';
import { ensureOpenRequest } from '../../core/actions/links.js';

const EMPTY = Object.freeze({ agentId: null, find: null, made: null, seen: null, log: [] });
export const AGENT = 'ag_1'; // the demo's one sign-in
export const staffOf = (state) => state.staff || EMPTY;
export const signedIn = (state) => !!staffOf(state).agentId;

const change = (store, fn) => store.set((d) => {
  d.staff = { ...EMPTY, log: [], ...d.staff };
  return fn(d, d.staff);
});

export function signIn(store) {
  return change(store, (d, st) => { st.agentId = AGENT; return ok(); });
}

export function signOut(store) {
  return change(store, (d, st) => { Object.assign(st, { agentId: null, find: null, made: null, seen: null }); return ok(); });
}

/** The CRM's answer for one account: enough to check it is the right person. Never saved by the portal. */
export function crmDetails(state, accountId) {
  const acc = state.accounts[accountId];
  if (!acc) return null;
  const arr = currentArrangement(state, accountId);
  const live = arr && LIVE_ARRANGEMENT.includes(arr.status);
  const p = live ? arrangementProgress(state, arr.id) : null;
  const pending = Object.values(state.attempts).some((a) => a.accountId === accountId && a.status === 'pending');
  let block = null;
  if (acc.status === 'disputed') block = ['paused', 'This account is disputed, so contact is paused. No QR can be sent.'];
  else if (acc.status === 'on_hold') block = ['paused', 'This account is on hold, so contact is paused. No QR can be sent.'];
  else if (!live) block = ['no_plan', 'There is no active payment plan for this reference, so there is nothing to pay yet.'];
  else if (!p.next) block = ['nothing_due', 'Nothing is due on this payment plan.'];
  else if (pending) block = ['confirming', 'A payment for this reference is being confirmed. Wait for the result before sending another QR.'];
  return {
    ref: acc.ref,
    name: borrowerName(acc),
    mobile: maskMobile(acc.borrower.mobile),
    email: acc.borrower.email ? maskEmail(acc.borrower.email) : null,
    creditor: state.creditors[acc.creditorId]?.name ?? '',
    seq: p?.next?.seq ?? null,
    count: p?.count ?? null,
    amount: p?.next?.amount ?? null,
    dueDate: p?.next?.dueDate ?? null,
    overdue: p?.next?.status === 'overdue',
    block: block && { error: block[0], text: block[1] },
  };
}

/** Asks the CRM about one reference. The look-up is logged whether or not it finds anyone. */
export function lookUp(store, value) {
  const s = store.get();
  if (!signedIn(s)) return fail('signed_out', 'Please sign in first.');
  const ref = String(value ?? '').trim().toUpperCase();
  if (!ref) return fail('empty', 'Enter a reference number.');
  const acc = Object.values(s.accounts).find((a) => a.ref === ref) || null;
  return change(store, (d, st) => {
    const at = stamp(d);
    st.log.push({ at, agentId: st.agentId, ref, found: !!acc });
    st.made = null;
    st.find = acc ? { accountId: acc.id, at } : null;
    return acc ? ok({ accountId: acc.id }) : fail('not_found', 'MBA’s CRM has no record with this reference. Check the number and try again.');
  });
}

/**
 * Creates the QR for the payment that is due and asks the CRM to send it. The amount and the contact
 * details come from the CRM: the agent types neither. A QR that is already out for the same payment
 * is replaced, so only the newest one is valid.
 */
export function createQr(store, channel) {
  const s = store.get();
  const st0 = staffOf(s);
  if (!st0.agentId) return fail('signed_out', 'Please sign in first.');
  if (!['email', 'sms'].includes(channel)) return fail('bad_channel', 'Choose email or text message.');
  const acc = s.accounts[st0.find?.accountId];
  if (!acc) return fail('no_lookup', 'Look up a reference first.');
  const { block } = crmDetails(s, acc.id);
  if (block) return fail(block.error, block.text);
  if (channel === 'email' && !acc.borrower.email) return fail('no_email', 'The CRM has no email for this borrower. Send it by text message.');
  const by = channel === 'email' ? 'email' : 'text message';
  const now = nowOf(s);
  const prior = deliveriesOf(s, acc.id, channel);
  const last = prior[prior.length - 1];
  if (last && msBetween(last.at, now) < POLICIES.resendCooldownMin * 60000) {
    return fail('cooldown', `A QR went out by ${by} less than ${POLICIES.resendCooldownMin} minutes ago. Send it the other way, or wait before sending another.`, { retryAt: addMinutes(last.at, POLICIES.resendCooldownMin) });
  }
  if (prior.filter((x) => sameDay(x.at, now)).length >= POLICIES.resendMaxPerDay) {
    return fail('daily_limit', `This borrower already got ${POLICIES.resendMaxPerDay} by ${by} today, which is the daily limit.`);
  }
  const arrId = currentArrangement(s, acc.id).id;
  return change(store, (d, st) => {
    const at = stamp(d);
    const arr = d.arrangements[arrId];
    const { token } = ensureToken(d, arr, at);
    let req = ensureOpenRequest(d, arr, at);
    if (req.deliveries.length) {
      const next = createRequest(d, arr, d.installments[req.installmentId], at, { replacesId: req.id });
      Object.assign(req, { status: 'cancelled', cancelledAt: at, replacedById: next.id });
      req = next;
    }
    req.deliveries.push({ channel, to: channel === 'email' ? maskEmail(acc.borrower.email) : maskMobile(acc.borrower.mobile), at, by: 'agent', agentId: st.agentId });
    req.status = 'sent';
    st.made = { qr: req.id, token, channel, accountId: acc.id };
    return ok({ qr: req.id, token, channel });
  });
}

/** Transactions: whose payment is this? Asks the CRM again; logged like any look-up. */
export function showName(store, qr) {
  const s = store.get();
  if (!signedIn(s)) return fail('signed_out', 'Please sign in first.');
  const acc = s.accounts[s.requests[qr]?.accountId];
  if (!acc) return fail('not_found', 'Record not found.');
  return change(store, (d, st) => {
    const at = stamp(d);
    st.log.push({ at, agentId: st.agentId, ref: acc.ref, found: true });
    st.seen = { qr, accountId: acc.id, at };
    return ok();
  });
}

/** Drops the borrower details that were on screen. The log stays. */
export function leavePage(store) {
  const st = staffOf(store.get());
  if (!st.find && !st.made && !st.seen) return ok();
  return change(store, (d, x) => { Object.assign(x, { find: null, made: null, seen: null }); return ok(); });
}
