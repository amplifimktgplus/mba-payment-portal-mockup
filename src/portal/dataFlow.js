// "Data flow" (V3, presenter only): which messages would pass between the borrower, the portal, MBA's
// CRM and PayMongo at each step. Nothing is really sent: the list is derived by comparing the demo
// state before and after each change (flowEvents is pure), kept in memory only.
// Rule: no name, full mobile number, email, full token, full reference or one-time code ever appears.
// records (V4): the portal has a staff side and saves payment records, so it saves the result, answers
// PayMongo at once and then updates the CRM. Without it (V3, the concepts) nothing is saved, so the portal
// answers PayMongo only after the CRM has accepted the result.

import { maskMobile } from '../core/format.js';
import { formatPHP } from '../core/money.js';
import { borrowerAccount, borrowerAccounts } from '../core/actions/borrower.js';
import { resolveToken } from '../core/actions/links.js';

const MAX = 80;
const head = (s) => `${String(s).slice(0, 4)}••••`;
const tail = (s) => `••••${String(s).slice(-4)}`;
const msg = (from, to, title, detail) => ({ from, to, title, detail });

/** What the MBA agent's clicks stand for (V4's staff side, src/portal/staff/actions.js). */
function staffEvents(prev, next) {
  const out = [];
  const a = prev.staff;
  const b = next.staff;
  if (!b) return out;
  if (b.agentId && !a?.agentId) out.push(msg('Agent', 'Portal', 'Signed in', 'With their own login and a code from their phone.'));
  for (const l of b.log.slice(a?.log.length ?? 0)) {
    out.push(msg('Portal', 'CRM', 'Look up a reference', `Reference ${tail(l.ref)}, for a signed-in agent.`));
    out.push(l.found
      ? msg('CRM', 'Portal', 'Details for the agent', 'Name, masked mobile and email, creditor, amount and due date. On screen only, not saved.')
      : msg('CRM', 'Portal', 'No match', 'Nothing else is returned.'));
    out.push(msg('Portal', 'Portal', 'Look-up logged', 'Which agent, which reference and when.'));
  }
  if (a?.agentId && !b.agentId) out.push(msg('Portal', 'Portal', 'Agent signed out', 'Nothing about a borrower stays on the screen.'));
  return out;
}

/** The messages one state change stands for, oldest first. */
export function flowEvents(prev, next, { records = false } = {}) {
  const out = staffEvents(prev, next);
  const a = prev.borrower;
  const b = next.borrower;

  for (const r of Object.values(next.requests)) {
    const had = prev.requests[r.id]?.deliveries?.length ?? 0;
    for (const d of (r.deliveries || []).slice(had)) {
      const by = d.channel === 'sms' ? 'text message' : 'email';
      if (records) {
        out.push(msg('Portal', 'Portal', 'QR record saved', `${formatPHP(r.amount)}, reference ${tail(next.accounts[r.accountId].ref)}, the agent and the time. No name or contact details.`));
        out.push(msg('Portal', 'CRM', 'Send this link', `By ${by}. The CRM holds the contact details, so the portal never gets them in full.`));
      }
      out.push(msg('CRM', 'Borrower', 'Payment link and QR sent', `By ${by}. The link holds a random code only, no personal details.`));
    }
  }

  const sameContext = a.token === b.token && a.ref === b.ref;
  if (!sameContext) {
    if (b.ref) {
      out.push(msg('Portal', 'CRM', 'Look up a reference', `Reference ${tail(b.ref)}`));
      out.push(msg('CRM', 'Portal', 'Look-up answered', 'The borrower sees the same message whether or not the reference exists.'));
    } else if (b.token) {
      const active = resolveToken(next, b.token).status === 'active';
      const acc = borrowerAccount(next);
      if (records && active) {
        out.push(msg('Portal', 'Portal', 'Link is valid', 'Its code matches a saved QR record.'));
        out.push(msg('Portal', 'CRM', 'Ask where the code will go', `Reference ${tail(acc.ref)}`));
        out.push(msg('CRM', 'Portal', 'Masked mobile number', `Mobile ${maskMobile(acc.borrower.mobile)}. No name, creditor or amount yet.`));
      } else if (records) {
        out.push(msg('Portal', 'Portal', 'Link is not valid', 'No QR record in force has this code. The CRM isn’t asked anything.'));
      } else {
        out.push(msg('Portal', 'CRM', 'Look up a payment link', `Link code ${head(b.token)}`));
        out.push(active
          ? msg('CRM', 'Portal', 'Link is valid', `Mobile ${maskMobile(acc.borrower.mobile)}. No name, creditor or amount yet.`)
          : msg('CRM', 'Portal', 'Link is not valid', 'Nothing else is returned.'));
      }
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
      out.push(records
        ? msg('Portal', 'Portal', 'Open checkout noted', 'So the same payment can’t be made twice.')
        : msg('Portal', 'CRM', 'Note the open checkout', 'So the same installment can’t be paid twice.'));
    } else if (was.status === 'pending' && (t.status === 'paid' || t.status === 'failed')) {
      const paid = t.status === 'paid';
      out.push(msg('PayMongo', 'Portal', paid ? 'Payment made' : 'Payment failed', records ? 'Signature checked. A payer name or email in the message is dropped, not saved.' : 'Signature checked.'));
      out.push(msg('Portal', 'PayMongo', 'Confirm the result', `Reference ${tail(t.id)}, ${amount}`));
      if (records) {
        out.push(msg('Portal', 'Portal', paid ? 'Payment record saved' : 'Failed try saved', `${amount}, ${t.method}, receipt ${tail(t.id)}. No name or contact details.`));
        out.push(msg('Portal', 'PayMongo', 'Received', 'Sent as soon as the record is saved.'));
      }
      out.push(msg('Portal', 'CRM', paid ? 'Record the payment' : 'Record the failed try', paid ? `${amount}, ${t.method}, reference ${tail(t.id)}` : 'The balance does not change.'));
      out.push(msg('CRM', 'Portal', paid ? 'Balance updated' : 'Noted', records ? 'If the CRM is down, the portal keeps trying until it accepts.' : 'The CRM keeps the only record of the loan.'));
      if (!records) out.push(msg('Portal', 'PayMongo', 'Received', 'Sent only after the CRM has accepted the result.'));
    }
  }
  return out;
}

/** Follows a store. list() is newest first. */
export function createDataFlow(store, opts = {}) {
  let prev = store.get();
  let list = [];
  let n = 0;
  store.subscribe((next) => {
    const add = flowEvents(prev, next, opts).map((m) => ({ ...m, n: ++n }));
    prev = next;
    if (add.length) list = [...add.reverse(), ...list].slice(0, MAX);
  });
  return { list: () => list, clear() { prev = store.get(); list = []; n = 0; } };
}
