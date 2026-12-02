// Look (V2, 2026-12-03, design C7): Graphite is V2's only look. Midnight and Classic stay in V1, and
// V2 has no Look switch. Nothing here reads storage or the URL, so V1's 'mba-look' key and its
// ?look= override are never touched. Every V1 branch guarded by isMidnight() now takes its Classic
// path; the Graphite CSS (V2 Task 4) styles that markup.
export const LOOKS = Object.freeze(['graphite']);

export function getLook() {
  return 'graphite';
}

/** Marks the page as Graphite: html[data-look="graphite"]. */
export function applyLook() {
  document.documentElement.dataset.look = 'graphite';
}

/** Does nothing: V2 has one look. Kept so existing callers need no change. */
export function setLook() {}

export const isMidnight = () => false;
