// V3, the portal-only build (2026-12-22): the Data flow messages, the unsaved store, no back office.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { createSeedState } from '../src/data/seed.js';
import { createStore } from '../src/core/store.js';
import * as actions from '../src/portal/actions.js';
import { createDataFlow } from '../src/portal/dataFlow.js';

const JUAN = 'hT7qPz2KmW9vXc4RbN8sLd';
const start = () => {
  const store = createStore({ storage: null, seed: createSeedState });
  return { store, flow: createDataFlow(store) };
};
const titles = (flow) => flow.list().map((m) => m.title).reverse();

function payAsJuan() {
  const { store, flow } = start();
  const codes = [];
  actions.demoSendEmail(store, 'ac_juan');
  actions.openByToken(store, JUAN);
  codes.push(actions.sendOtp(store).code);
  assert.equal(actions.verifyOtp(store, '000000' === codes[0] ? '111111' : '000000').ok, false);
  assert.equal(actions.verifyOtp(store, codes[0]).ok, true);
  assert.equal(actions.finishWelcome(store, 'settle').ok, true);
  const { attemptId } = actions.startCheckout(store, { method: 'GCash', outcome: 'success' });
  assert.equal(actions.deliverWebhook(store, attemptId, 'paid').ok, true);
  return { store, flow, codes, attemptId };
}

test('v3 data flow: link, code, details, checkout and result, in order', () => {
  const { flow } = payAsJuan();
  assert.deepEqual(titles(flow), [
    'Payment link and QR sent', 'Look up a payment link', 'Link is valid',
    'Ask for a one-time code', 'Code sent by text message', 'Check the code', 'Code is wrong',
    'Check the code', 'Code is correct', 'Ask what is due', 'Details of 3 loans',
    'Open a checkout', 'Note the open checkout',
    'Payment made', 'Confirm the result', 'Record the payment', 'Balance updated', 'Received',
  ]);
});

test('v3 data flow never shows personal details, codes or full references', () => {
  const { store, flow, codes, attemptId } = payAsJuan();
  const text = JSON.stringify(flow.list());
  const acc = store.get().accounts.ac_juan;
  const secrets = ['Juan', acc.borrower.mobile, acc.borrower.mobile.slice(3), acc.borrower.email, acc.creditorAccountNo, acc.ref, JUAN, attemptId, codes[0],
    ...Object.values(store.get().creditors).map((c) => c.name)];
  for (const s of secrets) assert.ok(!text.includes(s), `leaks ${s}`);
});

test('v3 data flow: the portal answers PayMongo only after the CRM accepted the result', () => {
  const t = titles(payAsJuan().flow);
  assert.ok(t.indexOf('Received') > t.indexOf('Balance updated'));
});

test('v3 data flow: an unknown reference looks the same and sends no code', () => {
  const { store, flow } = start();
  actions.openByRef(store, 'MBA-REF-2026-999999');
  actions.sendOtp(store);
  assert.deepEqual(titles(flow), ['Look up a reference', 'Look-up answered', 'Ask for a one-time code']);
});

test('v3 data flow: revoked link and failed payment', () => {
  const a = start();
  actions.openByToken(a.store, 'Ft6YbL3mRk8QwZ2sNc9HvE');
  assert.deepEqual(titles(a.flow), ['Look up a payment link', 'Link is not valid']);
  const { store, flow } = start();
  actions.openByToken(store, JUAN);
  actions.verifyOtp(store, actions.sendOtp(store).code);
  actions.finishWelcome(store, 'settle');
  const { attemptId } = actions.startCheckout(store, { method: 'Card', outcome: 'failed' });
  actions.deliverWebhook(store, attemptId, 'failed');
  assert.ok(titles(flow).includes('Record the failed try') && !titles(flow).includes('Balance updated'));
});

test('v3 saves nothing: the store has no storage and the portal code never names one', () => {
  assert.equal(start().store.persistent, false);
  const dir = new URL('../src/portal/', import.meta.url);
  for (const f of readdirSync(dir, { recursive: true }).filter((x) => x.endsWith('.js'))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/localStorage|sessionStorage|document\.cookie|indexedDB/.test(src), f);
    assert.ok(!/from '(?:\.\.\/)+mba\//.test(src), `${f} imports the back office`);
    if (f !== 'v4.js' && !f.startsWith('staff')) assert.ok(!/from '\.\/staff\//.test(src), `${f}: only V4 has the staff side`);
  }
});
