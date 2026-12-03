// The borrower background uses the MBA logo's own wave lines (design amendment 2026-12-03).
// src/ui/logo-waves.js is generated from src/assets/mba_logo.svg; this keeps the two identical:
// the same 49 stroked lines, in the same order, with the same colours and path data.
// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { LOGO_WAVES } from '../src/ui/logo-waves.js';

const svg = readFileSync(new URL('../src/assets/mba_logo.svg', import.meta.url), 'utf8');
const strokeOf = Object.fromEntries([...svg.matchAll(/\.(st\d+)\{[^}]*stroke:(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
const logoLines = [...svg.matchAll(/<path class="(st\d+)" d="([^"]+)"/g)]
  .filter((m) => strokeOf[m[1]])
  .map((m) => [strokeOf[m[1]], m[2]]);

test('the background lines are the logo lines', () => {
  assert.equal(logoLines.length, 49);
  assert.deepEqual(LOGO_WAVES.map((l) => [...l]), logoLines);
});

test('the lines run from the logo purple through blue to green', () => {
  assert.equal(LOGO_WAVES[0][0], '#4B0096');
  assert.ok(LOGO_WAVES.some(([c]) => c === '#64C8FF'), 'the light blue line');
  assert.ok(LOGO_WAVES.some(([c]) => /^#[0-9A-F]{2}D9A3$/i.test(c)), 'a green line');
});
