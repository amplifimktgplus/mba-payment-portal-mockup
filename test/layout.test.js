// V2 Task 6 — the short menu (design §7.1, U2): Home, Borrowers, Payment plans, Payments and
// More tools (the other seven pages), one help line per section, the More tools count, and search
// that also finds a person by mobile number.
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createSeedState, JUAN_LOANS } from '../src/data/seed.js';
import { MAIN_NAV, MORE_NAV, NAV, SECTION_HELP, moreCount, searchAccounts } from '../src/mba/layout.js';

const SEED = createSeedState();
const S = SEED;
const ids = (list) => list.map((a) => a.id);

test('the main menu: Home, Borrowers, Payment plans, Payments', () => {
  assert.deepEqual(MAIN_NAV.map((x) => x.label), ['Home', 'Borrowers', 'Payment plans', 'Payments']);
  assert.deepEqual(MAIN_NAV.map((x) => ({ ...x })), [
    { id: 'home', label: 'Home', icon: 'dashboard' },
    { id: 'accounts', label: 'Borrowers', icon: 'accounts' },
    { id: 'arrangements', label: 'Payment plans', icon: 'arrangements' },
    { id: 'transactions', label: 'Payments', icon: 'transactions' },
  ]);
});

test('More tools holds the other seven pages, each with its V1 icon', () => {
  assert.deepEqual(MORE_NAV.map((x) => x.label), ['Payment requests', 'Creditors', 'Portfolios', 'Reconciliation', 'Reports', 'Remittances', 'Settings']);
  assert.deepEqual(MORE_NAV.map((x) => [x.id, x.icon]), [
    ['requests', 'requests'], ['creditors', 'creditors'], ['portfolios', 'portfolios'], ['reconciliation', 'reconciliation'],
    ['reports', 'reports'], ['remittances', 'remittances'], ['settings', 'settings'],
  ]);
  assert.deepEqual(NAV.map((x) => x.id), [...MAIN_NAV, ...MORE_NAV].map((x) => x.id));
  assert.equal(NAV.length, 11);
});

test('SECTION_HELP has one line for every menu item', () => {
  assert.deepEqual(Object.keys(SECTION_HELP).sort(), NAV.map((x) => x.id).sort());
  assert.deepEqual({ ...SECTION_HELP }, {
    home: 'Your tasks and what needs attention',
    accounts: 'Everyone MBA collects from, with their loans and history',
    arrangements: 'Agreed payment plans and approvals',
    transactions: 'Every payment and checkout attempt',
    requests: 'Payment links sent to borrowers',
    creditors: 'The companies MBA collects for',
    portfolios: 'Debt placements and file imports',
    reconciliation: 'Payments to check against PayMongo',
    reports: 'Downloadable reports',
    remittances: 'Paying collected money to creditors',
    settings: 'Policies the portal follows',
  });
});

test('More tools shows the sum of its pages\' badges: 9', () => {
  assert.equal(moreCount(S), 9); // Reconciliation's open exceptions; Payment plans' 7 approvals sit in the main menu
  const S2 = structuredClone(SEED);
  for (const e of Object.values(S2.exceptions)) e.status = 'resolved';
  assert.equal(moreCount(S2), 0);
});

test('search finds a person by mobile number', () => {
  const hit = ids(searchAccounts(S, '7310'));
  for (const id of JUAN_LOANS) assert.ok(hit.includes(id), `'7310' should find ${id}: ${hit}`);
  // the number as people type it: local or international format, with spaces or dashes
  for (const q of ['09171237310', '0917 123 7310', '+63 917 123 7310', '917-123-7310']) {
    assert.deepEqual(ids(searchAccounts(S, q)), [...JUAN_LOANS], q);
  }
  // three digits are not enough for a mobile match (references still match any part, as in V1)
  const three = ids(searchAccounts(S, '731'));
  for (const id of JUAN_LOANS) assert.ok(!three.includes(id), `'731' must not match ${id} by mobile: ${three}`);
  // names and references still work as in V1
  assert.ok(ids(searchAccounts(S, 'juan')).includes('ac_juan'));
  assert.deepEqual(ids(searchAccounts(S, 'MBA-REF-2026-004823')), ['ac_juan_dl']);
});
