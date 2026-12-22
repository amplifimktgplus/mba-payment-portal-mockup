// V4's MBA staff side (2026-12-22): what an agent can do, what the portal saves and what it never saves.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSeedState } from '../src/data/seed.js';
import { createStore } from '../src/core/store.js';
import { POLICIES } from '../src/core/config.js';
import * as actions from '../src/portal/actions.js';
import * as staff from '../src/portal/staff/actions.js';
import { ledger, recordOf, findRecords, FIELDS, STATUS, TABS } from '../src/portal/staff/ledger.js';
import { createDataFlow } from '../src/portal/dataFlow.js';

const JUAN = 'MBA-REF-2026-004821';
const newStore = () => createStore({ storage: null, seed: createSeedState });
const agentStore = () => { const store = newStore(); staff.signIn(store); return store; };
const find = (store, ref) => { staff.lookUp(store, ref); return staff.staffOf(store.get()).find; };

const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/;
/** Every field of a record and the only shape its value may have. A name, number or email fits none of them. */
const SHAPE = {
  qr: (v) => /^MBA-REQ-\d{6}$/.test(v),
  ref: (v) => /^MBA-REF-2026-\d{6}$/.test(v),
  code: (v) => /^[0-9a-f]{16}$/.test(v),
  amount: (v) => Number.isInteger(v) && v > 0,
  status: (v) => v in STATUS,
  method: (v) => v === null || POLICIES.methods.includes(v),
  receipt: (v) => v === null || /^MBA-TXN-\d{6}$/.test(v),
  paymentId: (v) => v === null || /^pay_test_\d+$/.test(v),
  agent: (v, s) => Object.values(s.agents).some((a) => a.name === v),
  createdAt: (v) => TIME.test(v),
  openedAt: (v) => v === null || TIME.test(v),
  paidAt: (v) => v === null || TIME.test(v),
  expiresAt: (v) => TIME.test(v),
  crmAt: (v) => v === null || TIME.test(v),
  tries: (v) => Array.isArray(v) && v.every((t) => Object.keys(t).join() === 'receipt,method,status,at'
    && SHAPE.receipt(t.receipt) && SHAPE.method(t.method) && /^[a-z]+$/.test(t.status) && TIME.test(t.at)),
};
function checkRecords(state) {
  const rows = ledger(state);
  for (const r of rows) {
    assert.deepEqual(Object.keys(r).sort(), [...FIELDS].sort());
    for (const k of FIELDS) assert.ok(SHAPE[k](r[k], state), `${r.qr}: ${k} = ${JSON.stringify(r[k])}`);
  }
  return rows;
}

test('staff: a saved record holds payment facts only, for all the sample data', () => {
  const s = newStore().get();
  const rows = checkRecords(s);
  assert.ok(rows.length > 400);
  const text = JSON.stringify(rows);
  for (const a of Object.values(s.accounts)) {
    for (const secret of [a.borrower.mobile, a.borrower.email, a.creditorAccountNo]) if (secret) assert.ok(!text.includes(secret), secret);
  }
  for (const secret of [...Object.values(s.creditors).map((c) => c.name), ...Object.keys(s.tokens)]) assert.ok(!text.includes(secret), secret);
});

test('staff: records are dated in order, and paid ones have a receipt, a PayMongo number and a CRM time', () => {
  for (const r of ledger(newStore().get())) {
    for (const t of [r.openedAt, r.paidAt, ...r.tries.map((x) => x.at)]) assert.ok(!t || t >= r.createdAt, `${r.qr}: ${t} is before ${r.createdAt}`);
    if (r.status === 'paid') assert.ok(r.receipt && r.method && r.paymentId && r.paidAt && r.crmAt >= r.paidAt, r.qr);
    else if (r.status !== 'refunded') assert.ok(!r.paymentId && !r.paidAt && !r.crmAt, r.qr);
  }
});

test('staff: nothing works before signing in', () => {
  const store = newStore();
  assert.equal(staff.lookUp(store, JUAN).error, 'signed_out');
  assert.equal(staff.createQr(store, 'email').error, 'signed_out');
  assert.equal(staff.showName(store, ledger(store.get())[0].qr).error, 'signed_out');
  staff.signIn(store);
  assert.equal(staff.createQr(store, 'email').error, 'no_lookup');
  staff.lookUp(store, JUAN);
  staff.signOut(store);
  assert.deepEqual([staff.signedIn(store.get()), staff.staffOf(store.get()).find], [false, null]);
});

test('staff: a look-up shows masked contacts, logs itself, and leaving the page drops everything but the log', () => {
  const store = agentStore();
  const d = staff.crmDetails(store.get(), find(store, `  ${JUAN.toLowerCase()} `).accountId);
  const acc = store.get().accounts.ac_juan;
  assert.deepEqual([d.name, d.mobile, d.email, d.seq, d.count, d.amount, d.block], ['Juan D.', '••••7310', 'j•••@example.com', 3, 6, 250000, null]);
  assert.ok(!JSON.stringify(d).includes(acc.borrower.mobile) && !JSON.stringify(d).includes(acc.borrower.email));
  assert.equal(staff.lookUp(store, 'MBA-REF-2026-999999').error, 'not_found');
  assert.equal(staff.lookUp(store, '   ').error, 'empty');
  const { log } = staff.staffOf(store.get());
  assert.deepEqual(log.map((l) => [l.ref, l.found]), [[JUAN, true], ['MBA-REF-2026-999999', false]]);
  for (const l of log) assert.deepEqual(Object.keys(l).sort(), ['agentId', 'at', 'found', 'ref']);
  find(store, JUAN);
  staff.leavePage(store);
  const st = staff.staffOf(store.get());
  assert.deepEqual([st.find, st.made, st.seen, st.log.length], [null, null, null, 3]);
});

test('staff: creating a QR saves one record under the agent’s name; a second one replaces the first', () => {
  const store = agentStore();
  const before = ledger(store.get()).length;
  find(store, JUAN);
  const a = staff.createQr(store, 'email');
  assert.equal(a.ok, true);
  const first = ledger(store.get())[0];
  assert.deepEqual([first.qr, first.ref, first.status, first.amount, first.agent, first.receipt], [a.qr, JUAN, 'sent', 250000, 'Andrea L.', null]);
  assert.equal(ledger(store.get()).length, before + 1);
  assert.equal(staff.createQr(store, 'email').error, 'cooldown');
  const b = staff.createQr(store, 'sms');
  assert.equal(b.ok, true);
  assert.deepEqual([recordOf(store.get(), a.qr).status, recordOf(store.get(), b.qr).status], ['replaced', 'sent']);
  assert.notEqual(recordOf(store.get(), a.qr).code, recordOf(store.get(), b.qr).code);
  checkRecords(store.get());
});

test('staff: no QR for a disputed account, no plan, a payment being confirmed, or a missing email', () => {
  const store = agentStore();
  const tryRef = (ref, channel = 'sms') => { find(store, ref); return staff.createQr(store, channel).error; };
  assert.equal(tryRef('MBA-REF-2026-002203'), 'paused');
  assert.equal(tryRef('MBA-REF-2026-003390'), 'no_plan');
  assert.equal(tryRef('MBA-REF-2026-004407', 'email'), 'no_email');
  const pending = Object.values(store.get().attempts).find((a) => a.status === 'pending');
  assert.equal(tryRef(store.get().accounts[pending.accountId].ref), 'confirming');
  assert.equal(staff.createQr(store, 'pigeon').error, 'bad_channel');
});

/** The whole loop on one screen: the agent creates the QR, Juan opens it and pays, the record turns Paid. */
function loop(outcome = 'success') {
  const store = newStore();
  const flow = createDataFlow(store, { records: true });
  staff.signIn(store);
  staff.lookUp(store, JUAN);
  const { qr, token } = staff.createQr(store, 'email');
  staff.leavePage(store);
  actions.openByToken(store, token);
  const { code } = actions.sendOtp(store);
  actions.verifyOtp(store, code);
  actions.finishWelcome(store, 'settle');
  const { attemptId } = actions.startCheckout(store, { method: 'GCash', outcome });
  assert.equal(recordOf(store.get(), qr).status, 'confirming');
  actions.deliverWebhook(store, attemptId, outcome === 'success' ? 'paid' : 'failed');
  return { store, flow, qr, token, code, attemptId, titles: flow.list().map((m) => m.title).reverse() };
}

test('staff: the record follows the payment to Paid and to the CRM', () => {
  const { store, qr, attemptId } = loop();
  const r = recordOf(store.get(), qr);
  assert.deepEqual([r.status, r.method, r.receipt, r.agent], ['paid', 'GCash', attemptId, 'Andrea L.']);
  assert.ok(r.paymentId && r.crmAt >= r.paidAt && r.paidAt > r.createdAt);
  checkRecords(store.get());
  assert.equal(recordOf(loop('failed').store.get(), qr).status, 'failed');
});

test('staff data flow: saved first, PayMongo answered next, the CRM updated last', () => {
  assert.deepEqual(loop().titles, [
    'Signed in', 'Look up a reference', 'Details for the agent', 'Look-up logged',
    'QR record saved', 'Send this link', 'Payment link and QR sent',
    'Link is valid', 'Ask where the code will go', 'Masked mobile number',
    'Ask for a one-time code', 'Code sent by text message', 'Check the code', 'Code is correct', 'Ask what is due', 'Details of 3 loans',
    'Open a checkout', 'Open checkout noted',
    'Payment made', 'Confirm the result', 'Payment record saved', 'Received', 'Record the payment', 'Balance updated',
  ]);
});

test('staff data flow never shows personal details, codes or full references', () => {
  const { store, flow, token, code, attemptId } = loop();
  const acc = store.get().accounts.ac_juan;
  const text = JSON.stringify(flow.list());
  for (const x of ['Juan', acc.borrower.mobile.slice(3), acc.borrower.email, acc.creditorAccountNo, acc.ref, token, code, attemptId,
    ...Object.values(store.get().creditors).map((c) => c.name)]) assert.ok(!text.includes(x), `leaks ${x}`);
});

test('staff: a link that is not in force never reaches the CRM', () => {
  const store = newStore();
  const flow = createDataFlow(store, { records: true });
  actions.openByToken(store, 'Ft6YbL3mRk8QwZ2sNc9HvE');
  assert.deepEqual(flow.list().map((m) => [m.title, m.to]), [['Link is not valid', 'Portal']]);
});

test('staff: search works on the numbers a record holds, and the tabs cover every status once', () => {
  const store = agentStore();
  const rows = ledger(store.get());
  const paid = rows.find((r) => r.status === 'paid' && r.tries.length > 1);
  for (const q of [paid.qr, paid.receipt, paid.tries[0].receipt, paid.paymentId, paid.ref.toLowerCase()]) assert.ok(findRecords(rows, { q }).includes(paid), q);
  assert.equal(findRecords(rows, { q: 'Juan' }).length, 0);
  assert.deepEqual(TABS.flatMap(([, , st]) => st || []).sort(), Object.keys(STATUS).sort());
  assert.equal(TABS.slice(1).reduce((n, [tab]) => n + findRecords(rows, { tab }).length, 0), rows.length);
});

test('staff: a name shown in Transactions is a logged look-up, and is dropped on leaving', () => {
  const store = agentStore();
  const r = ledger(store.get())[0];
  assert.equal(staff.showName(store, r.qr).ok, true);
  let st = staff.staffOf(store.get());
  assert.deepEqual([st.seen.qr, st.log.length, st.log[0].ref], [r.qr, 1, r.ref]);
  staff.leavePage(store);
  st = staff.staffOf(store.get());
  assert.deepEqual([st.seen, st.log.length], [null, 1]);
});
