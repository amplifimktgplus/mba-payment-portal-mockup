// The MBA logo's 49 wave lines (src/assets/mba_logo.svg, clip removed), drawn large and faint behind the
// borrower screens (design amendment 2026-12-03: "apply the lines from their logo to the Borrower View's
// background … make the wavy lines move and colors shine"). Generated from the logo file; the unit test
// test/logo-waves.test.js keeps it identical to the logo. Each entry is [stroke colour, path data].
const NS = 'http://www.w3.org/2000/svg';

export const LOGO_WAVES = Object.freeze([
  ["#4B0096", "M136.3,98.6c-23.2,29.4-68.7,1.3-91.6,57"],
  ["#4D0D9D", "M137.7,96.1c-23.7,31.6-73,0.9-96.9,59"],
  ["#4E19A3", "M139,93.6c-24.3,33.8-77.3,0.5-102.3,61.1"],
  ["#5026AA", "M140.3,91.1c-24.8,36-81.5,0.1-107.6,63.1"],
  ["#5132B0", "M141.6,88.6c-25.3,38.2-85.8-0.2-113,65.2"],
  ["#533FB7", "M142.9,86.1c-25.8,40.4-90-0.6-118.3,67.3"],
  ["#544BBD", "M144.3,83.6c-26.3,42.5-94.3-1-123.7,69.3"],
  ["#5658C4", "M145.6,81.1c-26.8,44.7-98.5-1.4-129,71.4"],
  ["#5864CA", "M146.9,78.6c-27.3,46.9-102.8-1.8-134.4,73.5"],
  ["#5971D1", "M148.2,76.1c-27.8,49.1-107-2.2-139.7,75.5"],
  ["#5B7DD8", "M149.5,73.6c-28.4,51.3-111.3-2.6-145,77.6"],
  ["#5C8ADE", "M150.9,71.1c-28.9,53.5-115.5-3-150.4,79.6"],
  ["#5E96E5", "M152.2,68.6c-29.4,55.7-119.8-3.4-155.7,81.7"],
  ["#5FA3EB", "M153.5,66.1C123.6,124,29.5,62.3-7.6,149.9"],
  ["#61AFF2", "M154.8,63.6c-30.4,60.1-128.3-4.2-166.4,85.8"],
  ["#62BCF8", "M156.2,61.1C125.2,123.4,23.6,56.6-15.6,149"],
  ["#64C8FF", "M157.5,58.6c-31.4,64.5-136.8-4.9-177.1,90"],
  ["#64C9F8", "M156.1,56.9c-33.7,67.7-136.7-7.7-178.2,87.2"],
  ["#64CBF2", "M154.7,55.3c-36,70.8-136.7-10.5-179.2,84.5"],
  ["#64CCEB", "M153.2,53.6c-38.2,74-136.6-13.3-180.3,81.7"],
  ["#64CDE5", "M151.8,51.9c-40.5,77.2-136.5-16-181.4,79"],
  ["#64CEDE", "M150.4,50.2C107.7,130.6,14,31.4-32,126.4"],
  ["#64D0D8", "M149,48.6C104,132.1,12.7,27-34.5,122"],
  ["#64D1D1", "M147.6,46.9C100.3,133.6,11.4,22.5-37,117.6"],
  ["#64D2CA", "M146.2,45.2C96.6,135.1,10,18.1-39.4,113.2"],
  ["#64D3C4", "M144.8,43.5C93,136.6,8.7,13.6-41.9,108.7"],
  ["#64D5BD", "M143.4,41.9C89.3,138.1,7.4,9.2-44.4,104.3"],
  ["#64D6B7", "M141.9,40.2C85.6,139.6,6.1,4.7-46.9,99.9"],
  ["#64D7B0", "M140.5,38.5C81.9,141.1,4.7,0.3-49.4,95.5"],
  ["#64D8AA", "M139.1,36.8C78.2,142.6,3.4-4.2-51.8,91"],
  ["#64D9A3", "M137.7,35.2C74.6,144.1,2.1-8.6-54.3,86.6"],
  ["#64DB9D", "M136.3,33.5C70.9,145.6,0.8-13.1-56.8,82.2"],
  ["#64DC96", "M134.9,31.8C67.2,147.1-0.6-17.5-59.3,77.8"],
  ["#5ED89A", "M134.2,30.2C68.6,141.1,2.7-19.4-56.2,75"],
  ["#58D39F", "M133.6,28.5C69.9,135.2,5.9-21.2-53.1,72.3"],
  ["#51CFA3", "M132.9,26.9C71.3,129.2,9.1-23.1-50,69.6"],
  ["#4BCAA7", "M132.3,25.3c-59.6,98-120-50.2-179.2,41.6"],
  ["#45C6AC", "M131.6,23.6C74,117.3,15.5-26.8-43.8,64.1"],
  ["#3FC2B0", "M131,22C75.3,111.3,18.7-28.6-40.7,61.4"],
  ["#38BDB5", "M130.3,20.3c-53.6,85-108.4-50.8-168,38.3"],
  ["#32B9B9", "M129.7,18.7C78,99.4,25.2-32.3-34.6,55.9"],
  ["#2CB5BD", "M129,17.1C79.4,93.4,28.4-34.2-31.5,53.2"],
  ["#26B0C2", "M128.4,15.4c-47.6,72-96.8-51.5-156.7,35"],
  ["#1FACC6", "M127.7,13.8c-45.6,67.7-92.9-51.7-153,33.9"],
  ["#19A7CA", "M127.1,12.2C83.5,75.5,38-39.7-22.2,45"],
  ["#13A3CF", "M126.4,10.5c-41.6,59-85.2-52.1-145.5,31.8"],
  ["#0D9FD3", "M125.8,8.9C86.2,63.6,44.4-43.4-16,39.5"],
  ["#069AD8", "M125.1,7.2C87.5,57.6,47.7-45.3-12.9,36.8"],
  ["#0096DC", "M124.5,5.6C88.9,51.6,50.9-47.1-9.8,34.1"],
]);

const el = (name, attrs = {}) => {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};
const div = (cls, ...kids) => { const d = document.createElement('div'); d.className = cls; d.append(...kids); return d; };

/** A colour mixed toward white by t (0..1): the glint's lighter copy of each line. */
export function lighten(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c + (255 - c) * t).toString(16).padStart(2, '0');
  return `#${mix(n >> 16)}${mix((n >> 8) & 255)}${mix(n & 255)}`.toUpperCase();
}

/** The 49 lines as one static SVG (drawn once; nothing inside it animates). */
function linesSvg(cls, colour = (c) => c) {
  const svg = el('svg', { class: cls, viewBox: '-62 -4 222 164', 'aria-hidden': 'true', focusable: 'false' });
  for (const [stroke, d] of LOGO_WAVES) svg.appendChild(el('path', { fill: 'none', stroke: colour(stroke), d }));
  return svg;
}

/**
 * The borrower background. The lines are drawn once and only moved as a whole on the GPU
 * (translate/skew of HTML layers), so thin lines never re-rasterise mid-motion (no shimmer):
 *   .wv-x  slow sideways drift      .wv-y  gentle up-down sway with a slight skew (the "flow")
 *   .wv-glint  a soft window that sweeps across, holding a lighter copy of the lines; its inner
 *   layer counter-moves by exactly the same distance, so the copy stays on the lines.
 * Decorative: aria-hidden, no pointer events; motion off under prefers-reduced-motion (v2-depth.css).
 */
export function logoWaves() {
  const root = div('wv',
    div('wv-x',
      div('wv-y',
        linesSvg('wv-svg'),
        div('wv-glint', div('wv-glint-in', linesSvg('wv-svg wv-bright', (c) => lighten(c, 0.55)))))));
  root.setAttribute('aria-hidden', 'true');
  // Phase from page time, so a re-rendered frame continues the motion instead of restarting it.
  root.style.setProperty('--wv-t', `${(-performance.now() / 1000).toFixed(2)}s`);
  return root;
}
