// V2 Task 9 — the one-minute MBA tour (design §7.6, C9): its six stops, in order, with the plan's
// exact copy; and the browser memory of it (mba-portal-v2:tour = { taken, dismissed }), which Reset
// demo clears without touching V1's keys.
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TOUR_STOPS, NARROW_TARGETS, TOUR_KEY, tourFlags, setTourFlag, resetTourFlags } from '../src/ui/tour.js';

// Same helper as test/store-links-borrower.test.js (test files do not export helpers).
function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

test('TOUR_STOPS: six stops, in order, with the plan\'s copy', () => {
  assert.deepEqual(TOUR_STOPS.map((s) => s.id), ['tasks', 'attention', 'menu', 'more', 'search', 'role']);
  assert.deepEqual(TOUR_STOPS.map((s) => ({ ...s })), [
    { id: 'tasks', target: '[data-testid="home-tasks"]', title: 'Start here', text: 'Pick what you need to do. Each task takes you through it step by step.' },
    { id: 'attention', target: '[data-testid="home-attention"]', title: 'Needs your attention', text: 'Things waiting on you, each with one button.' },
    { id: 'menu', target: '[data-testid="mba-nav"]', title: 'The menu', text: 'Borrowers, payment plans and payments: the places you\'ll use most.' },
    { id: 'more', target: '[data-testid="nav-more"]', title: 'More tools', text: 'Everything else: requests, creditors, portfolios, reconciliation, reports, remittances and settings.' },
    { id: 'search', target: '[data-testid="global-search"]', title: 'Search', text: 'Find anyone by name, reference or mobile number.' },
    { id: 'role', target: '[data-testid="role-switcher"]', title: 'Viewing as', text: 'Demo only: switch roles to see what each person at MBA can do.' },
  ]);
  // at 768 px and below the menu and More tools are the phone dock's
  assert.deepEqual({ ...NARROW_TARGETS }, { menu: '[data-testid="mba-dock"]', more: '[data-testid="dock-more"]' });
});

test('tour flags round-trip through storage', () => {
  const storage = memStorage();
  assert.equal(TOUR_KEY, 'mba-portal-v2:tour');
  assert.deepEqual(tourFlags(storage), { taken: false, dismissed: false });
  setTourFlag('taken', true, storage);
  assert.deepEqual(tourFlags(storage), { taken: true, dismissed: false });
  setTourFlag('dismissed', true, storage);
  assert.deepEqual(tourFlags(storage), { taken: true, dismissed: true });
  assert.deepEqual(JSON.parse(storage.getItem(TOUR_KEY)), { taken: true, dismissed: true });
  setTourFlag('taken', false, storage);
  assert.deepEqual(tourFlags(storage), { taken: false, dismissed: true });
  assert.throws(() => setTourFlag('seen', true, storage), /taken or dismissed/);
  // unreadable or odd stored values read as "not yet"
  storage.setItem(TOUR_KEY, '{not json');
  assert.deepEqual(tourFlags(storage), { taken: false, dismissed: false });
  storage.setItem(TOUR_KEY, '{"taken":"yes","dismissed":1}');
  assert.deepEqual(tourFlags(storage), { taken: false, dismissed: false });
});

test('resetTourFlags clears both flags and leaves V1\'s keys alone', () => {
  const storage = memStorage();
  const v1 = { 'mba-demo-v1': 'one', 'mba-demo-v2': '{"v1":true}', 'mba-look': 'midnight', 'mba-splash-seen': '1' };
  for (const [k, v] of Object.entries(v1)) storage.setItem(k, v);
  storage.setItem('mba-portal-v2:state', '{"keep":true}');
  setTourFlag('taken', true, storage);
  setTourFlag('dismissed', true, storage);
  resetTourFlags(storage);
  assert.deepEqual(tourFlags(storage), { taken: false, dismissed: false });
  for (const [k, v] of Object.entries(v1)) assert.equal(storage.getItem(k), v, k);
  assert.equal(storage.getItem('mba-portal-v2:state'), '{"keep":true}');
  assert.deepEqual([...storage._m.keys()].sort(), [...Object.keys(v1), 'mba-portal-v2:state'].sort());
});

test('without usable storage the flags still work for the session', () => {
  assert.doesNotThrow(() => resetTourFlags(null));
  assert.deepEqual(tourFlags(null), { taken: false, dismissed: false });
  setTourFlag('dismissed', true, null);
  assert.deepEqual(tourFlags(null), { taken: false, dismissed: true });
  resetTourFlags(null);
  assert.deepEqual(tourFlags(null), { taken: false, dismissed: false });
});
