// V2 Task 1 — own storage keys, never touching V1's, and the demo opens as Agent (design §11, C8).
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSeedState } from '../src/data/seed.js';
import { createStore, STORAGE_KEY, LEGACY_KEYS } from '../src/core/store.js';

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
