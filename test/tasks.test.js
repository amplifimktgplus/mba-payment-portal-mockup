// V2 Task 7 — guided tasks (design §7.3): the pure lookups behind them. People found by name, MBA
// reference or mobile digits and grouped by person (the C5 rule); whether a loan's payment plan can
// be sent; payment lookup by MBA-TXN / MBA-REQ number, name or mobile; and a payment's status in
// plain words.
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSeedState, JUAN_LOANS } from '../src/data/seed.js';
import { findPeople, sendableReason, paymentLookup, plainPaymentStatus } from '../src/core/tasks.js';

const SEED = createSeedState();
const S = SEED;
const vals = (m) => Object.values(m);
const peopleShape = (list) => list.map((p) => ({ key: p.key, ids: p.accounts.map((a) => a.accountId) }));

test('findPeople: Juan is one person with three loans, by name or by the last digits of his mobile', () => {
  const byName = findPeople(S, 'juan');
  assert.equal(byName.length, 1);
  assert.equal(byName[0].accounts.length, 3);
  assert.deepEqual(byName[0].accounts.map((a) => a.accountId), [...JUAN_LOANS]);
  assert.deepEqual(findPeople(S, '7310'), byName);
  const juan = byName[0];
  assert.equal(juan.name, 'Juan D.');
  assert.equal(juan.maskedMobile, '••••7310');
  assert.match(juan.key, /^[a-z0-9]+(-[a-z0-9]+)*$/, 'the key is kebab-case (it is part of a testid)');
  // every loan carries what the flows need
  const sb = juan.accounts.find((a) => a.accountId === 'ac_juan');
  assert.deepEqual(sb, { accountId: 'ac_juan', ref: 'MBA-REF-2026-004821', creditorName: 'Sample Bank (demo)', arrangementId: 'ar_juan', sendable: true, reason: null });
});

test('findPeople: references, full numbers in any format, at least 2 characters, at most 8 people', () => {
  // a loan's reference finds the person, with every loan they have
  assert.deepEqual(peopleShape(findPeople(S, 'MBA-REF-2026-004823')), peopleShape(findPeople(S, 'juan')));
  for (const q of ['09171237310', '0917 123 7310', '+63 917 123 7310', '917-123-7310']) {
    assert.deepEqual(peopleShape(findPeople(S, q)), peopleShape(findPeople(S, 'juan')), q);
  }
  assert.deepEqual(findPeople(S, 'j'), []);
  assert.deepEqual(findPeople(S, ' '), []);
  // three digits are not a mobile match (a reference can still contain them, as in V1's search)
  const three = findPeople(S, '731');
  assert.ok(!three.some((p) => p.accounts.some((a) => JUAN_LOANS.includes(a.accountId))), `'731' must not find Juan by mobile: ${three.map((p) => p.name)}`);
  assert.ok(three.every((p) => p.accounts.some((a) => a.ref.includes('731'))), 'every 3-digit hit is a reference hit');
  const many = findPeople(S, 'MBA-REF');
  assert.equal(many.length, 8);
  const names = many.map((p) => p.name);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)), 'sorted by name');
  // same mobile, different name: a different person (C5)
  const S2 = structuredClone(SEED);
  S2.accounts.ac_maria.borrower.mobile = S2.accounts.ac_juan.borrower.mobile;
  assert.deepEqual(findPeople(S2, '7310').map((p) => p.accounts.length).sort(), [1, 3]);
});

test('sendableReason: only a live plan with something due, not paused, can be sent', () => {
  assert.equal(sendableReason(S, 'ac_rosa'), 'Collection is paused: disputed');
  assert.equal(sendableReason(S, 'ac_mark'), 'No payment plan yet');
  assert.equal(sendableReason(S, 'ac_juan'), null);
  for (const id of JUAN_LOANS) assert.equal(sendableReason(S, id), null, id);
  const onHold = vals(S.accounts).find((a) => a.status === 'on_hold');
  assert.equal(sendableReason(S, onHold.id), 'Collection is paused: on hold');
  const settled = vals(S.accounts).find((a) => a.status === 'settled');
  assert.equal(sendableReason(S, settled.id), 'Nothing is due on this plan');
  assert.equal(sendableReason(S, 'ac_ben'), 'No payment plan yet', 'a defaulted plan needs a new one');
  const pending = vals(S.arrangements).find((a) => a.status === 'pending_approval');
  assert.equal(sendableReason(S, pending.accountId), 'No payment plan yet', 'a plan waiting for approval cannot be sent yet');
});

test('paymentLookup: a paid payment by its display id comes first, in plain words', () => {
  const pay = vals(S.payments).find((p) => !p.refunded && p.accountId === 'ac_juan');
  const res = paymentLookup(S, pay.attemptId);
  assert.ok(res.length >= 1 && res.length <= 8);
  assert.equal(res[0].kind, 'payment');
  assert.equal(res[0].id, pay.attemptId);
  assert.equal(res[0].href, `#/m/transactions/${pay.attemptId}`);
  assert.ok(res[0].plain.startsWith('Paid on '), res[0].plain);
  assert.equal(res[0].plain, `Paid on 4 Oct 2026 via GCash`);
  // any case
  assert.equal(paymentLookup(S, pay.attemptId.toLowerCase())[0].id, pay.attemptId);
  // a request number
  const req = paymentLookup(S, 'mba-req-000655')[0];
  assert.deepEqual({ kind: req.kind, id: req.id, href: req.href }, { kind: 'request', id: 'MBA-REQ-000655', href: '#/m/requests/MBA-REQ-000655' });
  // a name or the last digits of a mobile: that person's payments and requests, newest first, up to 8
  const byName = paymentLookup(S, 'juan');
  assert.ok(byName.length > 0 && byName.length <= 8);
  assert.deepEqual(paymentLookup(S, '7310').map((r) => r.id), byName.map((r) => r.id));
  assert.ok(byName.some((r) => r.id === pay.attemptId));
  for (const r of byName) assert.ok(['payment', 'attempt', 'request'].includes(r.kind) && r.label && r.href && r.plain, JSON.stringify(r));
  assert.deepEqual(paymentLookup(S, 'x'), []);
});

test('plainPaymentStatus: each case in plain words', () => {
  const attempt = (status) => vals(S.attempts).find((a) => a.status === status);
  const paid = S.attempts['MBA-TXN-003933'];
  assert.equal(plainPaymentStatus(paid), 'Paid on 4 Oct 2026 via GCash');
  assert.equal(plainPaymentStatus(attempt('pending')), 'Still being confirmed: don\'t ask the borrower to pay again');
  assert.equal(plainPaymentStatus(attempt('failed')), 'Failed: no money was taken');
  assert.equal(plainPaymentStatus(attempt('refunded')), 'Refunded on 5 Nov 2026');
  assert.equal(plainPaymentStatus(vals(S.requests).find((r) => r.status === 'sent')), 'Link sent, not paid yet');
  assert.equal(plainPaymentStatus(vals(S.requests).find((r) => r.status === 'opened')), 'Link sent, not paid yet');
  assert.equal(plainPaymentStatus(vals(S.requests).find((r) => r.status === 'expired' && r.replacedById)), 'Link expired; a new one was created');
  // A request never has a link of its own (Payment requests): one not delivered yet waits on the
  // plan's link, which is live here, so the answer must not say the borrower has no link.
  const unsent = S.requests['MBA-REQ-000655'];
  assert.deepEqual([unsent.accountId, unsent.status, unsent.deliveries.length], ['ac_juan', 'created', 0]);
  assert.ok(vals(S.tokens).some((t) => t.accountId === unsent.accountId && t.status === 'active'), 'the plan’s link is live');
  assert.equal(plainPaymentStatus(unsent), 'Not sent yet: the plan\'s link hasn\'t been sent to the borrower');
  assert.equal(paymentLookup(S, 'MBA-REQ-000655')[0].plain, 'Not sent yet: the plan\'s link hasn\'t been sent to the borrower', 'Check a payment shows the same');
  // the payment record itself reads the same as its checkout
  const pm = vals(S.payments).find((p) => p.attemptId === 'MBA-TXN-003933');
  assert.equal(plainPaymentStatus(pm), 'Paid on 4 Oct 2026 via GCash');
  assert.equal(plainPaymentStatus(vals(S.payments).find((p) => p.refunded)), 'Refunded on 5 Nov 2026');
});
