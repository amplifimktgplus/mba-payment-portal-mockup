// V2 plain names (design C6) reach the bell and the refusal messages, not only the pages: what the
// plan actions write into notifications and say when they refuse uses "payment plan", never V1's
// "arrangement". Records (audit details) and the borrower's message template keep their words.
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import { createSeedState } from '../src/data/seed.js';
import { createStore } from '../src/core/store.js';
import * as A from '../src/core/actions/index.js';

const SEED = createSeedState();
const mk = () => createStore({ storage: null, seed: () => structuredClone(SEED) });
const vals = (m) => Object.values(m);
const texts = (st) => st.get().notifications.map((n) => n.text);
const OLD = /\barrangement\b/i;

test('seeded notifications say payment plan', () => {
  for (const n of SEED.notifications) assert.doesNotMatch(n.text, OLD, n.text);
  assert.ok(SEED.notifications.some((n) => n.text.startsWith('Payment plan waiting for approval: ')));
});

test('submit, approve and send back notify in plain words', () => {
  const st = mk();
  A.setRole(st, 'agent');
  const r = A.createArrangement(st, 'ac_mark', { total: 820000, count: 3, firstDue: '2026-12-10' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(texts(st).some((t) => t.startsWith('Payment plan waiting for approval: ')), texts(st).join(' | '));
  A.setRole(st, 'supervisor');
  assert.equal(A.approveArrangement(st, r.arrangementId).ok, true);
  assert.ok(texts(st).some((t) => t.startsWith('Payment plan approved: ')), texts(st).join(' | '));

  const pending = vals(st.get().arrangements).find((a) => a.status === 'pending_approval');
  assert.equal(A.rejectArrangement(st, pending.id, 'Installment below the creditor minimum').ok, true);
  assert.ok(texts(st).some((t) => t.startsWith('Payment plan sent back: ')), texts(st).join(' | '));
  for (const t of texts(st)) assert.doesNotMatch(t, OLD, t);
});

test('demo hints name MBA pages by their V2 names', () => {
  // A hint like "MBA view → Transactions → …" sends the presenter to a menu item that no longer exists.
  const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js'));
  const stale = [];
  for (const f of files) {
    // What people see, so code comments (lines starting with // or *) are skipped.
    const lines = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
    for (const l of lines) for (const m of l.matchAll(/MBA view → (Transactions|Accounts|Arrangements|Dashboard)\b/g)) stale.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(stale, []);
});

test('refusals say payment plan', () => {
  const st = mk();
  A.setRole(st, 'supervisor');
  const active = vals(st.get().arrangements).find((a) => a.status === 'active');
  const notFound = A.approveArrangement(st, 'ar_nope');
  assert.deepEqual([notFound.error, notFound.message], ['not_found', 'Payment plan not found.']);
  const notPending = A.approveArrangement(st, active.id);
  assert.deepEqual([notPending.error, notPending.message], ['not_pending', 'Only a payment plan waiting for approval can be approved.']);
  const notPendingReject = A.rejectArrangement(st, active.id, 'x');
  assert.deepEqual([notPendingReject.error, notPendingReject.message], ['not_pending', 'Only a payment plan waiting for approval can be sent back.']);
  for (const r of [notFound, notPending, notPendingReject]) assert.doesNotMatch(r.message, OLD, r.message);
});

test('MBA page headers: a title and one plain sentence (design §7.5)', () => {
  // Every subtitle the MBA pages write as a string literal (the data lines of detail pages, such as
  // "Juan D. · ₱2,500.00", included). A full stop, ! or ? followed by a capital starts a 2nd sentence.
  const dir = new URL('../src/mba/', import.meta.url);
  const subs = [];
  for (const f of readdirSync(dir, { recursive: true }).filter((x) => x.endsWith('.js'))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const m of src.matchAll(/subtitle:\s*(['`])((?:\\.|(?!\1)[^\\])*)\1/g)) subs.push({ f, text: m[2].replace(/\\(.)/g, '$1') });
  }
  assert.ok(subs.length >= 12, `subtitles found: ${subs.length}`);
  assert.deepEqual(subs.filter((s) => /[.!?]\s+[A-Z]/.test(s.text)).map((s) => `${s.f}: ${s.text}`), []);
  // Borrowers says what you can do from it in V2's words: a payment QR, not V1's payment link.
  const borrowers = subs.find((s) => s.f === 'accounts.js' && s.text.startsWith('Everyone MBA collects from'));
  assert.ok(borrowers, 'the Borrowers subtitle');
  assert.match(borrowers.text, /send a payment QR/);
  assert.doesNotMatch(borrowers.text, /payment link/);
});
