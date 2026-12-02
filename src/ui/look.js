// Look (V2, 2026-12-03, design C7): Graphite is V2's only look. Midnight and Classic stay in V1, and
// V2 has no Look switch. Nothing here reads storage or the URL, so V1's 'mba-look' key and its
// ?look= override are never touched. V2 Task 4 resolved every V1 branch that ran only in Midnight
// (design C13) and removed the Midnight check; styles/theme-graphite.css is the look.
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
