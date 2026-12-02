// V2 Task 3 — after the code, the borrower session covers every loan of the person (design §8.1,
// §8.3, C3–C5): Welcome once per verified session, the loans list, paying any of the person's
// loans, pending blocking only its own loan, and nothing about the debt before the code.
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSeedState, HEROES } from '../src/data/seed.js';
import { createStore, nowOf } from '../src/core/store.js';
import * as A from '../src/core/actions/index.js';
import { addMinutes } from '../src/core/clock.js';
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
  assert.equal(A.startCheckout(st, { method: 'Maya' }).ok, true);
  // when the Sample Bank payment is confirmed meanwhile, its confirmation shows Sample Bank's plan
  assert.equal(A.deliverWebhook(st, p.attemptId, 'paid').ok, true);
  const b8 = screenOf(st);
  assert.equal(b8.screen, 'B8');
  assert.equal(b8.data.attempt.attemptId, p.attemptId);
  assert.equal(b8.data.arrangementId, 'ar_juan');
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
