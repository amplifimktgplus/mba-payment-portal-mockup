// V2 Task 3 — after the code, the borrower session covers every loan of the person (design §8.1,
// §8.3, C3–C5): Welcome once per verified session, the loans list, paying any of the person's
// loans, pending blocking only its own loan, and nothing about the debt before the code.
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSeedState, HEROES } from '../src/data/seed.js';
import { createStore, nowOf } from '../src/core/store.js';
import * as A from '../src/core/actions/index.js';
import { addMinutes, addDays, DEMO_TODAY } from '../src/core/clock.js';
import { inboxEmails } from '../src/core/selectors.js';
import { QR_BASE } from '../src/core/config.js';

const SEED = createSeedState();
const seed = () => structuredClone(SEED);
const hero = (k) => HEROES.find((h) => h.key === k);
function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}
const mk = (storage = null) => createStore({ storage, seed });
const screenOf = (st) => A.borrowerScreen(st.get());

/** Opens a hero's link and passes the code (V1's test pattern). */
function verifiedHero(st, key) {
  assert.equal(A.openByToken(st, hero(key).token).ok, true);
  const sent = A.sendOtp(st);
  assert.equal(sent.ok, true, JSON.stringify(sent));
  const v = A.verifyOtp(st, sent.code);
  assert.equal(v.ok, true, JSON.stringify(v));
  return st;
}
const verifiedJuan = (st = mk()) => verifiedHero(st, 'juan');

/** Pays the next installment of one of the person's loans from its own screen (B3 → B4 → B5 → paid). */
function payLoan(st, accountId) {
  assert.equal(A.selectLoan(st, accountId).ok, true);
  assert.equal(screenOf(st).screen, 'B3');
  assert.equal(A.beginCheckout(st).ok, true);
  const r = A.startCheckout(st, { method: 'GCash', outcome: 'success' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(A.deliverWebhook(st, r.attemptId, 'paid').ok, true);
  return r.attemptId;
}
const loansById = (st) => Object.fromEntries(screenOf(st).data.loans.map((l) => [l.accountId, l]));

test('after the code Juan sees Welcome: 3 loans, settle ₱2,500', () => {
  const scr = screenOf(verifiedJuan());
  assert.equal(scr.screen, 'WELCOME');
  assert.deepEqual(scr.data, { firstName: 'Juan', loanCount: 3, primary: 'settle', amountDue: 250000, creditorName: 'Sample Bank (demo)' });
});

test('Welcome shows once per verified session', () => {
  const st = verifiedJuan();
  assert.equal(A.finishWelcome(st, 'continue').ok, true);
  assert.equal(screenOf(st).screen, 'B3');
  assert.equal(screenOf(st).screen, 'B3');
  assert.equal(st.get().borrower.welcomed, true);
  // 16 minutes later the session is past V1's 15-minute idle limit: the code screen again …
  st.set((d) => { d.borrower.verifiedAt = addMinutes(nowOf(d), -16); });
  assert.equal(screenOf(st).screen, 'B2');
  assert.equal(A.expireOtpNow(st).ok, true); // V1's demo action: lifts the resend cooldown
  const again = A.sendOtp(st);
  assert.equal(again.ok, true, JSON.stringify(again));
  assert.equal(A.verifyOtp(st, again.code).ok, true);
  // … and a new verified session starts with Welcome.
  assert.equal(screenOf(st).screen, 'WELCOME');
  assert.equal(st.get().borrower.loanId, null);
});

test('Settle payment opens checkout for the link\'s loan', () => {
  const st = verifiedJuan();
  const r = A.finishWelcome(st, 'settle');
  assert.equal(r.ok, true, JSON.stringify(r));
  const scr = screenOf(st);
  assert.equal(scr.screen, 'B4');
  assert.equal(scr.data.arrangementId, 'ar_juan');
  assert.equal(scr.data.amountDue, 250000);
});

test('the loans list is ordered by due date', () => {
  const st = verifiedJuan();
  assert.equal(A.finishWelcome(st, 'loans').ok, true);
  const scr = screenOf(st);
  assert.equal(scr.screen, 'LOANS');
  assert.deepEqual(scr.data.loans.map((l) => l.accountId), ['ac_juan', 'ac_juan_dl', 'ac_juan_tc']);
  assert.equal(scr.data.totalRemaining, 1990000);
  assert.equal(scr.data.firstName, 'Juan');
  assert.deepEqual(scr.data.loans, [
    { accountId: 'ac_juan', creditorName: 'Sample Bank (demo)', amountDue: 250000, dueDate: '2026-12-05', paidCount: 2, count: 6, state: 'due', canPay: true },
    { accountId: 'ac_juan_dl', creditorName: 'Demo Lender (demo)', amountDue: 180000, dueDate: '2026-12-12', paidCount: 0, count: 4, state: 'due', canPay: true },
    { accountId: 'ac_juan_tc', creditorName: 'Telco Demo (demo)', amountDue: 90000, dueDate: '2026-12-18', paidCount: 0, count: 3, state: 'due', canPay: true },
  ]);
});

test('pay a second loan', () => {
  const st = verifiedJuan();
  A.finishWelcome(st, 'loans');
  assert.equal(A.selectLoan(st, 'ac_juan_dl').ok, true);
  const b3 = screenOf(st);
  assert.equal(b3.screen, 'B3');
  assert.equal(b3.data.arrangementId, 'ar_juan_dl');
  assert.equal(b3.data.loanCount, 3);
  assert.equal(A.beginCheckout(st).ok, true);
  const r = A.startCheckout(st, { method: 'GCash' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const att = st.get().attempts[r.attemptId];
  assert.equal(att.accountId, 'ac_juan_dl');
  assert.equal(att.amount, 180000);
  // the webhook belongs to this borrower (any of the person's loans): the confirmation shows
  assert.equal(A.deliverWebhook(st, r.attemptId, 'paid').ok, true);
  const b8 = screenOf(st);
  assert.equal(b8.screen, 'B8');
  assert.equal(b8.data.arrangementId, 'ar_juan_dl');
  assert.equal(b8.data.attempt.attemptId, r.attemptId);
  assert.equal(b8.data.loanCount, 3);
});

test('pending blocks only its own loan', () => {
  const st = verifiedJuan();
  assert.equal(A.finishWelcome(st, 'settle').ok, true);
  const p = A.startCheckout(st, { method: 'GCash', outcome: 'pending' });
  assert.equal(p.ok, true, JSON.stringify(p));
  A.clearScreenOverride(st); // what B5 does when the provider has not confirmed yet → B6
  assert.equal(screenOf(st).screen, 'B6');
  assert.equal(A.showLoans(st).ok, true);
  const byId = Object.fromEntries(screenOf(st).data.loans.map((l) => [l.accountId, l]));
  assert.equal(byId.ac_juan.state, 'pending');
  assert.equal(byId.ac_juan.canPay, false);
  assert.equal(byId.ac_juan_dl.canPay, true);
  // and the other loan can really be paid
  assert.equal(A.selectLoan(st, 'ac_juan_dl').ok, true);
  assert.equal(screenOf(st).screen, 'B3');
  assert.equal(A.beginCheckout(st).ok, true);
  const dl = A.startCheckout(st, { method: 'Maya' });
  assert.equal(dl.ok, true, JSON.stringify(dl));
  // Review R2: when the Sample Bank payment is confirmed meanwhile, the Demo Lender payment being
  // checked stays on screen (it used to turn into Sample Bank's confirmation); its own result follows.
  assert.equal(A.deliverWebhook(st, p.attemptId, 'paid').ok, true);
  const b5 = screenOf(st);
  assert.equal(b5.screen, 'B5');
  assert.equal(b5.data.attempt.attemptId, dl.attemptId);
  assert.equal(b5.data.arrangementId, 'ar_juan_dl');
  assert.equal(A.deliverWebhook(st, dl.attemptId, 'paid').ok, true);
  const b8 = screenOf(st);
  assert.equal(b8.screen, 'B8');
  assert.equal(b8.data.attempt.attemptId, dl.attemptId);
  assert.equal(b8.data.arrangementId, 'ar_juan_dl');
});

test('a borrower cannot open someone else\'s loan', () => {
  const st = verifiedJuan();
  A.finishWelcome(st, 'continue');
  const before = JSON.stringify(st.get());
  const r = A.selectLoan(st, 'ac_maria');
  assert.equal(r.ok, false);
  assert.equal(r.error, 'not_yours');
  assert.equal(JSON.stringify(st.get()), before);
});

test('one-loan borrower: no loans screen', () => {
  const st = verifiedHero(mk(), 'maria');
  const w = screenOf(st);
  assert.equal(w.screen, 'WELCOME');
  assert.equal(w.data.loanCount, 1);
  assert.equal(A.showLoans(st).error, 'single_loan');
});

test('nothing about the debt before the code', () => {
  const st = mk();
  A.openByToken(st, hero('juan').token);
  const b1 = screenOf(st);
  assert.equal(b1.screen, 'B1');
  for (const k of ['loanCount', 'amountDue', 'creditorName']) assert.ok(!(k in b1.data), `B1 carries ${k}`);
  A.sendOtp(st);
  const b2 = screenOf(st);
  assert.equal(b2.screen, 'B2');
  for (const k of ['loanCount', 'amountDue', 'creditorName']) assert.ok(!(k in b2.data), `B2 carries ${k}`);
  assert.deepEqual(A.borrowerAccounts(st.get()), []);
  assert.equal(A.selectLoan(st, 'ac_juan_dl').error, 'not_yours');
});

test('a reload keeps the screen', () => {
  const storage = memStorage();
  const st = verifiedJuan(mk(storage));
  assert.equal(A.finishWelcome(st, 'loans').ok, true);
  const st2 = mk(storage);
  assert.equal(screenOf(st2).screen, 'LOANS');
  assert.equal(screenOf(st2).data.loans.length, 3);
});

// Design §8.1 / §12: Welcome's main button follows the borrower's state (B4 / B6 / B11 / B9).
test('Welcome\'s main button follows the state', () => {
  const welcome = (st, key) => { A.exitBorrower(st); verifiedHero(st, key); return screenOf(st); };
  const st = mk();
  // payment pending (Maria pays with outcome Pending) → 'Check my payment' → B6
  verifiedHero(st, 'maria');
  A.finishWelcome(st, 'settle');
  assert.equal(A.startCheckout(st, { method: 'GCash', outcome: 'pending' }).ok, true);
  assert.equal(welcome(st, 'maria').data.primary, 'pending');
  A.finishWelcome(st, 'continue');
  assert.equal(screenOf(st).screen, 'B6');
  // under review (Rosa, disputed) → 'See my account' → B11
  assert.equal(welcome(st, 'rosa').data.primary, 'nothing');
  A.finishWelcome(st, 'continue');
  assert.equal(screenOf(st).screen, 'B11');
  // completed (Ana pays her final installment) → 'See my confirmation' → B9
  A.exitBorrower(st);
  verifiedHero(st, 'ana');
  A.finishWelcome(st, 'settle');
  const r = A.startCheckout(st, { method: 'GCash' });
  assert.equal(A.deliverWebhook(st, r.attemptId, 'paid').ok, true);
  assert.equal(welcome(st, 'ana').data.primary, 'completed');
  A.finishWelcome(st, 'continue');
  assert.equal(screenOf(st).screen, 'B9');
  // Settle is refused (not payable) when there is nothing to settle, and Welcome still ends
  assert.equal(welcome(st, 'rosa').data.primary, 'nothing');
  assert.equal(A.finishWelcome(st, 'settle').error, 'not_payable');
  assert.equal(screenOf(st).screen, 'B11');
});

// V2 Task 10 (design §8.2): the demo inbox lists the email deliveries to the person, newest first,
// each with the link it carried.
test('the demo inbox: every email to the person, newest first, with its link', () => {
  const st = mk();
  assert.deepEqual(inboxEmails(st.get(), 'ac_juan'), []); // Juan's seeded links went by SMS
  const one = A.sendPaymentLink(st, 'ac_juan', 'email');
  assert.equal(one.ok, true, JSON.stringify(one));
  const first = inboxEmails(st.get(), 'ac_juan');
  assert.deepEqual(first, [{
    requestId: one.requestId, accountId: 'ac_juan', at: first[0]?.at, to: 'j•••@example.com', firstName: 'Juan',
    token: hero('juan').token, url: QR_BASE + hero('juan').token,
  }]);
  // A second loan's email: the same person's inbox, opened from any of their loans; SMS is not email.
  const two = A.sendPaymentLink(st, 'ac_juan_dl', 'email');
  assert.equal(two.ok, true, JSON.stringify(two));
  assert.equal(A.sendPaymentLink(st, 'ac_juan_tc', 'sms').ok, true);
  const both = inboxEmails(st.get(), 'ac_juan_tc');
  assert.deepEqual(both.map((e) => [e.requestId, e.accountId, e.token]), [
    [two.requestId, 'ac_juan_dl', 'Lm4QwT8zRv2NcX6pHs3KdA'],
    [one.requestId, 'ac_juan', hero('juan').token],
  ]);
  assert.ok(both[0].at > both[1].at, 'newest first');
  assert.equal(both[0].url, `${QR_BASE}Lm4QwT8zRv2NcX6pHs3KdA`);
  // A link revoked later stays in the email that carried it (opening it then says it is no longer
  // valid), even after a new link goes out for that plan.
  assert.equal(A.revokeLink(st, 'ac_juan_dl').ok, true);
  const fresh = A.sendPaymentLink(st, 'ac_juan_dl', 'sms');
  assert.equal(fresh.ok, true, JSON.stringify(fresh));
  assert.notEqual(fresh.token, 'Lm4QwT8zRv2NcX6pHs3KdA');
  assert.equal(inboxEmails(st.get(), 'ac_juan')[0].token, 'Lm4QwT8zRv2NcX6pHs3KdA');
  assert.equal(A.resolveToken(st.get(), 'Lm4QwT8zRv2NcX6pHs3KdA').status, 'revoked');
  // Someone else's inbox holds only their own emails; an unknown account has none.
  const maria = inboxEmails(st.get(), 'ac_maria');
  assert.ok(maria.length >= 1 && maria.every((e) => e.accountId === 'ac_maria' && e.token === hero('maria').token), JSON.stringify(maria));
  assert.deepEqual(inboxEmails(st.get(), 'ac_nobody'), []);
});

// ------------------------------------------------------------------------------------------------
// Review fixes R1–R3 (independent review of 5591fe3): the borrower journey with several loans.

// R1 (design §8.1): with two or more loans, a loan's B11 (under review, nothing due) and B9 (paid in
// full) lead back to the loans dashboard as B3 and B6 do: their data carry the loan count, and the
// screens show "All my loans" from 2. With one loan they stay as in V1.
test('review R1: B11 and B9 carry the loan count, so they lead back to the dashboard', () => {
  // MBA marks the Telco loan disputed; Juan taps its card (Under review) → B11
  const st = verifiedJuan();
  assert.equal(A.markDisputed(st, 'ac_juan_tc', 'Borrower disputes the debt').ok, true);
  assert.equal(A.finishWelcome(st, 'loans').ok, true);
  assert.equal(loansById(st).ac_juan_tc.state, 'review');
  assert.equal(A.selectLoan(st, 'ac_juan_tc').ok, true);
  const b11 = screenOf(st);
  assert.equal(b11.screen, 'B11');
  assert.deepEqual(b11.data, { reason: 'disputed', firstName: 'Juan', loanCount: 3 });
  assert.equal(A.showLoans(st).ok, true);
  assert.equal(screenOf(st).screen, 'LOANS');
  // a plan MBA cancels: its card says No payment due → B11 (nothing due), with the loan count too
  assert.equal(A.setRole(st, 'supervisor').ok, true);
  assert.equal(A.cancelArrangement(st, 'ar_juan_dl').ok, true);
  assert.equal(loansById(st).ac_juan_dl.state, 'none');
  assert.equal(A.selectLoan(st, 'ac_juan_dl').ok, true);
  assert.deepEqual(screenOf(st), { screen: 'B11', data: { reason: 'none', firstName: 'Juan', loanCount: 3 } });

  // Juan pays the Telco loan off from the dashboard (3 × ₱900) → B9, which carries the loan count
  const st2 = verifiedJuan();
  A.finishWelcome(st2, 'loans');
  const paid = [payLoan(st2, 'ac_juan_tc'), payLoan(st2, 'ac_juan_tc'), payLoan(st2, 'ac_juan_tc')];
  const b9 = screenOf(st2);
  assert.equal(b9.screen, 'B9');
  assert.equal(b9.data.arrangementId, 'ar_juan_tc');
  assert.equal(b9.data.attempt.attemptId, paid[2]);
  assert.equal(b9.data.loanCount, 3);
  assert.equal(A.showLoans(st2).ok, true);
  assert.equal(loansById(st2).ac_juan_tc.state, 'completed');
  // its card (Paid in full) opens B9 again, still with the loan count
  assert.equal(A.selectLoan(st2, 'ac_juan_tc').ok, true);
  assert.equal(screenOf(st2).screen, 'B9');
  assert.equal(screenOf(st2).data.loanCount, 3);
  assert.equal(A.showLoans(st2).ok, true);
  assert.equal(screenOf(st2).screen, 'LOANS');

  // one loan: Rosa's B11 and Ana's B9 count 1, so they show no way back to a dashboard
  const rosa = verifiedHero(mk(), 'rosa');
  A.finishWelcome(rosa, 'continue');
  assert.equal(screenOf(rosa).screen, 'B11');
  assert.equal(screenOf(rosa).data.loanCount, 1);
  const ana = verifiedHero(mk(), 'ana');
  A.finishWelcome(ana, 'settle');
  const last = A.startCheckout(ana, { method: 'GCash' });
  assert.equal(A.deliverWebhook(ana, last.attemptId, 'paid').ok, true);
  assert.equal(screenOf(ana).screen, 'B9');
  assert.equal(screenOf(ana).data.loanCount, 1);
});

// R2 (design §8.3): a payment's result moves the borrower only while they are looking at that payment:
// its checking screen (B5) or its own loan's screen (B6, or B3). A payment confirmed on another loan
// (Demo tools "Auto" keeps confirming after the borrower has left B6) leaves the screen and the loan
// on it alone; that loan's card shows the new state by itself.
test('review R2: a payment confirmed on another loan leaves the screen alone', () => {
  const st = verifiedJuan();
  A.finishWelcome(st, 'settle');
  const sb = A.startCheckout(st, { method: 'GCash', outcome: 'pending' });
  assert.equal(sb.ok, true, JSON.stringify(sb));
  A.clearScreenOverride(st); // B5 gives way to B6: Sample Bank, being confirmed
  assert.equal(A.showLoans(st).ok, true);
  // Demo Lender's checkout is open (B4) when Sample Bank's payment is confirmed
  assert.equal(A.selectLoan(st, 'ac_juan_dl').ok, true);
  assert.equal(A.beginCheckout(st).ok, true);
  assert.equal(A.deliverWebhook(st, sb.attemptId, 'paid').ok, true);
  assert.equal(st.get().attempts[sb.attemptId].status, 'paid');
  const b4 = screenOf(st);
  assert.equal(b4.screen, 'B4');
  assert.equal(b4.data.arrangementId, 'ar_juan_dl');
  assert.equal(b4.data.amountDue, 180000);
  assert.equal(st.get().borrower.loanId, 'ac_juan_dl');

  // on the dashboard, a confirmed or a failed payment changes only its own card
  const st2 = verifiedJuan();
  A.finishWelcome(st2, 'settle');
  const p2 = A.startCheckout(st2, { method: 'GCash', outcome: 'pending' });
  A.clearScreenOverride(st2);
  assert.equal(A.showLoans(st2).ok, true);
  assert.equal(loansById(st2).ac_juan.state, 'pending');
  assert.equal(A.deliverWebhook(st2, p2.attemptId, 'paid').ok, true);
  assert.equal(screenOf(st2).screen, 'LOANS');
  assert.equal(loansById(st2).ac_juan.paidCount, 3);
  assert.notEqual(loansById(st2).ac_juan.state, 'pending');
  assert.equal(A.selectLoan(st2, 'ac_juan_tc').ok, true);
  assert.equal(A.beginCheckout(st2).ok, true);
  const tc = A.startCheckout(st2, { method: 'Maya', outcome: 'pending' });
  A.clearScreenOverride(st2); // B6: Telco, being confirmed
  assert.equal(A.showLoans(st2).ok, true);
  assert.equal(A.deliverWebhook(st2, tc.attemptId, 'failed').ok, true);
  assert.equal(screenOf(st2).screen, 'LOANS');
  assert.equal(loansById(st2).ac_juan_tc.state, 'due');
  assert.equal(loansById(st2).ac_juan_tc.canPay, true);
  assert.equal(st2.get().borrower.loanId, 'ac_juan_tc'); // the last loan opened, unchanged
});

test('review R2: the borrower watching a payment still sees its result', () => {
  const st = verifiedJuan();
  A.finishWelcome(st, 'loans');
  assert.equal(A.selectLoan(st, 'ac_juan_dl').ok, true); // another loan first
  assert.equal(A.showLoans(st).ok, true);
  // on the loan's own screen while it is being confirmed (B6) → its confirmation, with its own plan
  assert.equal(A.selectLoan(st, 'ac_juan').ok, true);
  assert.equal(A.beginCheckout(st).ok, true);
  const sb = A.startCheckout(st, { method: 'GCash', outcome: 'pending' });
  A.clearScreenOverride(st);
  assert.equal(screenOf(st).screen, 'B6');
  assert.equal(A.deliverWebhook(st, sb.attemptId, 'paid').ok, true);
  const b8 = screenOf(st);
  assert.equal(b8.screen, 'B8');
  assert.equal(b8.data.attempt.attemptId, sb.attemptId);
  assert.equal(b8.data.arrangementId, 'ar_juan');
  assert.equal(b8.data.loanCount, 3);
  // on its checking screen (B5): a failed payment → B7 for that loan
  assert.equal(A.selectLoan(st, 'ac_juan_tc').ok, true);
  assert.equal(A.beginCheckout(st).ok, true);
  const tc = A.startCheckout(st, { method: 'Card', outcome: 'failed' });
  assert.equal(screenOf(st).screen, 'B5');
  assert.equal(A.deliverWebhook(st, tc.attemptId, 'failed').ok, true);
  const b7 = screenOf(st);
  assert.equal(b7.screen, 'B7');
  assert.equal(b7.data.arrangementId, 'ar_juan_tc');
  assert.equal(b7.data.attempt.attemptId, tc.attemptId);
});

// R3 (design §8.1 "paid for this month"; the rule decided for the review): on the loans dashboard a
// loan is 'paid' when at least one of its installments is paid and its next unpaid installment is due
// more than 30 days after the demo date (DEMO_TODAY). Its card keeps the amount, date and progress
// but offers no Pay; its own screen (B3) still takes the payment, as in V1. Welcome and B3 keep their
// logic, and the dashboard keeps nearest due first.
test('review R3: right after the presenter pays, Sample Bank shows paid for this month', () => {
  const st = verifiedJuan();
  assert.equal(A.finishWelcome(st, 'settle').ok, true);
  const r = A.startCheckout(st, { method: 'GCash', outcome: 'success' });
  assert.equal(A.deliverWebhook(st, r.attemptId, 'paid').ok, true); // the 5 Dec installment
  assert.equal(A.showLoans(st).ok, true);
  assert.deepEqual(screenOf(st).data.loans, [
    { accountId: 'ac_juan_dl', creditorName: 'Demo Lender (demo)', amountDue: 180000, dueDate: '2026-12-12', paidCount: 0, count: 4, state: 'due', canPay: true },
    { accountId: 'ac_juan_tc', creditorName: 'Telco Demo (demo)', amountDue: 90000, dueDate: '2026-12-18', paidCount: 0, count: 3, state: 'due', canPay: true },
    { accountId: 'ac_juan', creditorName: 'Sample Bank (demo)', amountDue: 250000, dueDate: '2027-01-05', paidCount: 3, count: 6, state: 'paid', canPay: false },
  ]);
  // Welcome keeps its logic: a new verified session still offers to settle the 5 Jan installment
  A.exitBorrower(st);
  verifiedJuan(st);
  const w = screenOf(st);
  assert.equal(w.screen, 'WELCOME');
  assert.equal(w.data.primary, 'settle');
  assert.equal(w.data.amountDue, 250000);
  // tapping the card still opens its plan (B3), where V1's Pay now still works
  assert.equal(A.finishWelcome(st, 'loans').ok, true);
  assert.equal(A.selectLoan(st, 'ac_juan').ok, true);
  const b3 = screenOf(st);
  assert.equal(b3.screen, 'B3');
  assert.equal(b3.data.installmentSeq, 4);
  assert.equal(b3.data.amountDue, 250000);
  assert.equal(A.beginCheckout(st).ok, true);
  const ahead = A.startCheckout(st, { method: 'Maya', outcome: 'pending' });
  assert.equal(ahead.ok, true, JSON.stringify(ahead));
  assert.equal(st.get().attempts[ahead.attemptId].accountId, 'ac_juan');
  assert.equal(st.get().attempts[ahead.attemptId].amount, 250000);
  // a payment being confirmed still shows as such on the card
  assert.equal(A.showLoans(st).ok, true);
  assert.equal(loansById(st).ac_juan.state, 'pending');
});

test('review R3: paid for this month needs a paid installment and the next one over 30 days out', () => {
  const st = verifiedJuan();
  assert.equal(A.finishWelcome(st, 'loans').ok, true);
  const setDue = (arrangementId, seq, date) => st.set((d) => {
    Object.values(d.installments).find((i) => i.arrangementId === arrangementId && i.seq === seq).dueDate = date;
  });
  // Sample Bank has 2 paid; its next (installment 3) due exactly 30 days after the demo date: due
  setDue('ar_juan', 3, addDays(DEMO_TODAY, 30));
  assert.equal(loansById(st).ac_juan.state, 'due');
  assert.equal(loansById(st).ac_juan.canPay, true);
  // 31 days after: paid for this month, still with its amount and date
  setDue('ar_juan', 3, addDays(DEMO_TODAY, 31));
  assert.deepEqual(loansById(st).ac_juan, { accountId: 'ac_juan', creditorName: 'Sample Bank (demo)', amountDue: 250000, dueDate: addDays(DEMO_TODAY, 31), paidCount: 2, count: 6, state: 'paid', canPay: false });
  // nothing paid yet (Telco): due, however far out its first installment is
  setDue('ar_juan_tc', 1, addDays(DEMO_TODAY, 90));
  assert.equal(loansById(st).ac_juan_tc.state, 'due');
  assert.equal(loansById(st).ac_juan_tc.canPay, true);
  // under review wins over paid for this month
  assert.equal(A.markDisputed(st, 'ac_juan', 'Borrower disputes the debt').ok, true);
  assert.equal(loansById(st).ac_juan.state, 'review');
});
