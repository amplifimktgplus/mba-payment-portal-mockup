// V2 Task 1 — own storage keys, never touching V1's, and the demo opens as Agent (design §11, C8).
// V2 Task 11 — Demo tools send Juan's email as the agent, once (demoSendEmail; design §8.2, §10).
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSeedState } from '../src/data/seed.js';
import { createStore, STORAGE_KEY, LEGACY_KEYS } from '../src/core/store.js';
import { demoSendEmail, sendPaymentLink, cancelRequest } from '../src/core/actions/links.js';
import { currentArrangement, currentOpenRequest } from '../src/core/selectors.js';

const SEED = createSeedState();
// Same helper as test/store-links-borrower.test.js (test files do not export helpers).
function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

test('v2 keeps its own storage key', () => {
  assert.equal(STORAGE_KEY, 'mba-portal-v2:state');
  assert.deepEqual([...LEGACY_KEYS], []);
});

test('v2 never touches V1 keys', () => {
  const storage = memStorage();
  storage.setItem('mba-demo-v1', 'one'); storage.setItem('mba-demo-v2', 'two'); storage.setItem('mba-look', 'midnight');
  const store = createStore({ storage, seed: () => structuredClone(SEED) });
  store.set((d) => { d.role = 'finance'; });
  store.reset();
  assert.equal(storage.getItem('mba-demo-v1'), 'one');
  assert.equal(storage.getItem('mba-demo-v2'), 'two');
  assert.equal(storage.getItem('mba-look'), 'midnight');
  assert.ok(storage.getItem('mba-portal-v2:state'));
});

test('demo opens as Agent', () => assert.equal(createSeedState().role, 'agent'));

// V2 Task 11 (design §8.2, §10): Demo tools' Juan shortcut sends the plan's link by email as the
// agent, once, so the QR journey can start from his inbox.
const juanOpenRequest = (store) => {
  const s = store.get();
  const r = currentOpenRequest(s, currentArrangement(s, 'ac_juan').id);
  return { id: r.id, status: r.status, deliveries: r.deliveries.length, emails: r.deliveries.filter((d) => d.channel === 'email').length };
};

test('demo-send', () => {
  const store = createStore({ storage: null, seed: () => structuredClone(SEED) });
  const before = juanOpenRequest(store);
  assert.equal(before.emails, 0, 'Juan\'s open request starts with no email');
  const audits = store.get().audit.length;
  const first = demoSendEmail(store, 'ac_juan');
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.notEqual(first.already, true);
  // exactly one email delivery, on Juan's open request, sent by the agent
  const after = juanOpenRequest(store);
  assert.deepEqual(after, { id: before.id, status: 'sent', deliveries: before.deliveries + 1, emails: 1 });
  assert.equal(first.requestId, before.id);
  const sent = store.get().requests[before.id].deliveries.at(-1);
  assert.deepEqual({ channel: sent.channel, to: sent.to, by: sent.by }, { channel: 'email', to: 'j•••@example.com', by: 'agent' });
  // audited as the agent's request.send
  assert.equal(store.get().audit.length, audits + 1);
  const row = store.get().audit.at(-1);
  assert.deepEqual(
    { role: row.role, action: row.action, target: row.target, accountId: row.accountId, detail: row.detail },
    { role: 'agent', action: 'request.send', target: before.id, accountId: 'ac_juan', detail: 'Demo tools sent the email as the agent' },
  );
  // the second press sends nothing
  const snapshot = JSON.stringify(store.get());
  const second = demoSendEmail(store, 'ac_juan');
  assert.equal(second.ok, true, JSON.stringify(second));
  assert.equal(second.already, true);
  assert.equal(JSON.stringify(store.get()), snapshot);
});

test('demo-send skips the role check and the cooldown, and keeps V1\'s other rules', () => {
  const store = createStore({ storage: null, seed: () => structuredClone(SEED) });
  const asRole = (role) => store.set((d) => { d.role = role; });
  // The agent emails installment 3's request; a supervisor then cancels that request.
  const sent = sendPaymentLink(store, 'ac_juan', 'email');
  assert.equal(sent.ok, true, JSON.stringify(sent));
  asRole('supervisor');
  assert.equal(cancelRequest(store, sent.requestId).ok, true);
  // V1's own send is refused: Finance by role, the agent by the 10-minute email cooldown.
  asRole('finance');
  assert.equal(sendPaymentLink(store, 'ac_juan', 'email').error, 'forbidden');
  asRole('agent');
  assert.equal(sendPaymentLink(store, 'ac_juan', 'email').error, 'cooldown');
  // Demo tools send it anyway, whoever presses the shortcut: a new open request, one email.
  asRole('finance');
  const r = demoSendEmail(store, 'ac_juan');
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.notEqual(r.requestId, sent.requestId);
  assert.deepEqual(juanOpenRequest(store), { id: r.requestId, status: 'sent', deliveries: 1, emails: 1 });
  // V1's other rules still apply: collection paused (Rosa, disputed), no plan yet (Mark), unknown.
  assert.equal(demoSendEmail(store, 'ac_rosa').error, 'paused');
  assert.equal(demoSendEmail(store, 'ac_mark').error, 'no_arrangement');
  assert.equal(demoSendEmail(store, 'ac_nobody').error, 'not_found');
});
