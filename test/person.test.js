// V2 Task 2 — one person, several loans (design §9, C5). Two accounts are the same person when the
// normalised mobile AND the first name + last initial match. Juan D. gets a Demo Lender A and a
// Telco Demo B plan next to his V1 Sample Bank loan, and every V1 record stays identical.
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { createSeedState, JUAN_LOANS } from '../src/data/seed.js';
import { normalizeMobile, personKey, personAccounts, arrangementProgress, currentArrangement } from '../src/core/selectors.js';
import { resolveToken } from '../src/core/actions/links.js';

const V1_FINGERPRINT = '423acb447d81c6d20db3e781af06f7438ec30aa45a429a037f2add17ae20672a'; // tag v1, computed 2026-12-03
const COLLECTIONS = ['creditors','portfolios','accounts','arrangements','installments','tokens','requests','attempts','payments','webhookEvents','contactAttempts','attachments','importBatches','exceptions','agents','payouts'];
const canon = (v) => Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v);
// stripJuanLoans(S): drop records whose id/accountId/arrangementId is ac_juan_dl, ac_juan_tc, ar_juan_dl or ar_juan_tc.

const NEW_IDS = new Set(['ac_juan_dl', 'ac_juan_tc', 'ar_juan_dl', 'ar_juan_tc']);
const isNew = (r) => [r?.id, r?.accountId, r?.arrangementId].some((x) => NEW_IDS.has(x));
const stripJuanLoans = (S) => ({ ...S, ...Object.fromEntries(COLLECTIONS.map((k) => [k, Object.fromEntries(Object.entries(S[k]).filter(([, r]) => !isNew(r)))])) });
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

const S = createSeedState();
const ids = (accounts) => accounts.map((a) => a.id);

test('normalizeMobile', () => {
  assert.equal(normalizeMobile('+63 917 123 7310'), '639171237310');
  assert.equal(normalizeMobile('09171237310'), '639171237310');
  assert.equal(normalizeMobile(''), null);
  assert.equal(normalizeMobile(null), null);
});

test('Juan has three loans', () => {
  assert.deepEqual(personAccounts(S, 'ac_juan').map((a) => a.id), ['ac_juan', 'ac_juan_dl', 'ac_juan_tc']);
  assert.deepEqual([...JUAN_LOANS], ['ac_juan', 'ac_juan_dl', 'ac_juan_tc']);
});

test('everyone else has one loan', () => {
  const others = Object.values(S.accounts).filter((a) => !JUAN_LOANS.includes(a.id));
  assert.ok(others.length >= 400, `accounts outside Juan's loans: ${others.length}`);
  for (const a of others) assert.equal(personAccounts(S, a.id).length, 1, a.id);
});

test('same mobile, different name, different person', () => {
  const S2 = structuredClone(S);
  S2.accounts.ac_maria.borrower.mobile = S2.accounts.ac_juan.borrower.mobile;
  assert.deepEqual(ids(personAccounts(S2, 'ac_juan')), ['ac_juan', 'ac_juan_dl', 'ac_juan_tc']);
  assert.deepEqual(ids(personAccounts(S2, 'ac_maria')), ['ac_maria']);
});

test('new plans are approved, with live links', () => {
  const dl = S.arrangements.ar_juan_dl;
  const tc = S.arrangements.ar_juan_tc;
  assert.deepEqual([dl.status, tc.status], ['active', 'active']);
  assert.deepEqual([dl.count, tc.count], [4, 3]);
  assert.deepEqual([dl.total, tc.total], [720000, 270000]);
  assert.deepEqual([dl.firstDue, tc.firstDue], ['2026-12-12', '2026-12-18']);
  for (const token of ['Lm4QwT8zRv2NcX6pHs3KdA', 'Gt7VnB2xQk9WmR4sZc8LpE']) {
    assert.equal(resolveToken(S, token).status, 'active', token);
  }
});

test('Juan owes ₱19,900 across his loans', () => {
  const remaining = JUAN_LOANS.map((id) => arrangementProgress(S, currentArrangement(S, id).id).remaining);
  assert.deepEqual(remaining, [1000000, 720000, 270000]);
  assert.equal(remaining.reduce((sum, n) => sum + n, 0), 1990000);
});

test('account refs stay unique', () => {
  const refs = Object.values(S.accounts).map((a) => a.ref);
  assert.equal(new Set(refs).size, refs.length);
  assert.deepEqual([S.accounts.ac_juan_dl.ref, S.accounts.ac_juan_tc.ref], ['MBA-REF-2026-004823', 'MBA-REF-2026-004824']);
});

test('V1 records are unchanged', () => {
  assert.equal(sha256(canon(pick(stripJuanLoans(S), COLLECTIONS))), V1_FINGERPRINT);
});

// The interface edges later tasks rely on (plan Task 2 Interfaces), and design §9's "no generated
// accounts share a mobile by accident".
test('person rule edges', () => {
  assert.deepEqual(personAccounts(S, 'ac_nope'), []);
  assert.equal(personKey(S.accounts.ac_juan), '639171237310|juan|d');
  const S2 = structuredClone(S);
  S2.accounts.ac_ben.borrower.mobile = null;
  assert.equal(personKey(S2.accounts.ac_ben), null);
  assert.deepEqual(ids(personAccounts(S2, 'ac_ben')), ['ac_ben']);
  const mobiles = Object.values(S.accounts).filter((a) => !JUAN_LOANS.includes(a.id) || a.id === 'ac_juan').map((a) => normalizeMobile(a.borrower.mobile));
  assert.equal(new Set(mobiles).size, mobiles.length, 'two seeded people share a mobile');
});
