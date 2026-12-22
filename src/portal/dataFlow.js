// "Data flow" (V3, presenter only): which messages would pass between the borrower, the portal, MBA's
// CRM and PayMongo at each step. Nothing is really sent: the list is derived by comparing the demo
// state before and after each change (flowEvents is pure), kept in memory only.
// Rule: no name, full mobile number, email, full token, full reference or one-time code ever appears.

import { maskMobile } from '../core/format.js';
import { formatPHP } from '../core/money.js';
import { borrowerAccount, borrowerAccounts } from '../core/actions/borrower.js';
import { resolveToken } from '../core/actions/links.js';

const MAX = 80;
const head = (s) => `${String(s).slice(0, 4)}••••`;
const tail = (s) => `••••${String(s).slice(-4)}`;
const msg = (from, to, title, detail) => ({ from, to, title, detail });

/** The messages one state change stands for, oldest first. */
export function flowEvents(prev, next) {
  const out = [];
  const a = prev.borrower;
  const b = next.borrower;

  for (const r of Object.values(next.requests)) {
    const had = prev.requests[r.id]?.deliveries?.length ?? 0;
    for (const d of (r.deliveries || []).slice(had)) {
      out.push(msg('CRM', 'Borrower', 'Payment link and QR sent', `By ${d.channel === 'sms' ? 'text message' : 'email'}. The link holds a random code only, no personal details.`));
    }
  }

  const sameContext = a.token === b.token && a.ref === b.ref;
  if (!sameContext) {
    if (b.ref) {
      out.push(msg('Portal', 'CRM', 'Look up a reference', `Reference ${tail(b.ref)}`));
      out.push(msg('CRM', 'Portal', 'Look-up answered', 'The borrower sees the same message whether or not the reference exists.'));
    } else if (b.token) {
      const { status } = resolveToken(next, b.token);
      const acc = borrowerAccount(next);
      out.push(msg('Portal', 'CRM', 'Look up a payment link', `Link code ${head(b.token)}`));
      out.push(status === 'active'
        ? msg('CRM', 'Portal', 'Link is valid', `Mobile ${maskMobile(acc.borrower.mobile)}. No name, creditor or amount yet.`)
        : msg('CRM', 'Portal', 'Link is not valid', 'Nothing else is returned.'));
    } else if (a.token || a.ref) {
      out.push(msg('Portal', 'Portal', 'Session ended', 'The borrower’s details are gone from the portal.'));
    }
  }

  const oa = sameContext ? a.otp : null;
  const ob = b.otp;
  if (ob && ob.sentAt !== oa?.sentAt && !b.verified && ob.sentAt > (oa?.sentAt ?? '')) {
    out.push(msg('Portal', 'CRM', 'Ask for a one-time code', 'The CRM creates it. The portal never gets the full mobile number.'));
    if (ob.code) out.push(msg('CRM', 'Borrower', 'Code sent by text message', 'Works once, for a few minutes.'));
  }
  if (ob && ob.attempts > (oa?.attempts ?? 0)) {
    out.push(msg('Portal', 'CRM', 'Check the code', 'Passed on, never saved.'));
    out.push(msg('CRM', 'Portal', ob.lockedUntil ? 'Too many wrong codes' : 'Code is wrong', ob.lockedUntil ? 'The CRM locks code entry for a while.' : 'No account details are returned.'));
  }
  if (b.verified && !a.verified) {
    const n = borrowerAccounts(next).length;
    out.push(msg('Portal', 'CRM', 'Check the code', 'Passed on, never saved.'));
    out.push(msg('CRM', 'Portal', 'Code is correct', 'A 15-minute session starts.'));
    out.push(msg('Portal', 'CRM', 'Ask what is due', 'For this borrower only.'));
    out.push(msg('CRM', 'Portal', `Details of ${n} ${n === 1 ? 'loan' : 'loans'}`, 'First name, creditor, amounts and due dates. Shown on screen, not saved.'));
  }

  for (const t of Object.values(next.attempts)) {
    const was = prev.attempts[t.id];
    const amount = formatPHP(t.amount);
    if (!was) {
      out.push(msg('Portal', 'PayMongo', 'Open a checkout', `${amount}, reference ${tail(t.id)}. No name, mobile or creditor.`));
      out.push(msg('Portal', 'CRM', 'Note the open checkout', 'So the same installment can’t be paid twice.'));
    } else if (was.status === 'pending' && (t.status === 'paid' || t.status === 'failed')) {
      const paid = t.status === 'paid';
      out.push(msg('PayMongo', 'Portal', paid ? 'Payment made' : 'Payment failed', 'Signature checked.'));
      out.push(msg('Portal', 'PayMongo', 'Confirm the result', `Reference ${tail(t.id)}, ${amount}`));
      out.push(msg('Portal', 'CRM', paid ? 'Record the payment' : 'Record the failed try', paid ? `${amount}, ${t.method}, reference ${tail(t.id)}` : 'The balance does not change.'));
      out.push(msg('CRM', 'Portal', paid ? 'Balance updated' : 'Noted', 'The CRM keeps the only record of the loan.'));
      out.push(msg('Portal', 'PayMongo', 'Received', 'Sent only after the CRM has accepted the result.'));
    }
  }
  return out;
}

/** Follows a store. list() is newest first. */
export function createDataFlow(store) {
  let prev = store.get();
  let list = [];
  let n = 0;
  store.subscribe((next) => {
    const add = flowEvents(prev, next).map((m) => ({ ...m, n: ++n }));
    prev = next;
    if (add.length) list = [...add.reverse(), ...list].slice(0, MAX);
  });
  return { list: () => list, clear() { prev = store.get(); list = []; n = 0; } };
}
