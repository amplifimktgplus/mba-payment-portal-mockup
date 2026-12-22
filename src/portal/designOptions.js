// Presenter only: the button and nav bar designs of V4, shown side by side and applied live.
// The choice lives in memory; reloading goes back to the first of each.
import { h, btn, icon } from '../ui/kit.js';

export const CTAS = [['1', 'Glow', 'Toned gradient with a light sweep'], ['2', 'Slide', 'Pale blue, the arrow disc slides'], ['3', 'Outline', 'Dark glass with a gradient edge'], ['4', 'Press', 'Solid blue key that pushes down']];
export const NAVS = [['1', 'Full bar', 'Edge to edge with a brand line'], ['2', 'Capsule', 'One floating glass bar'], ['3', 'Islands', 'Logo and menu float apart']];
export const picked = { cta: '1', nav: '1' };

/** Gives a button the chosen (or a given) design. */
export function dress(el, n = picked.cta) { el.classList.add('cta', `cta-${n}`); return el; }

export function mountOptions(ctx) {
  let open = false;
  const root = h('div', { class: 'opts' });
  const choose = (what, n) => { picked[what] = n; ctx.rerender(); draw(); };
  const card = (what, [n, name, note], sample) => h('button', {
    type: 'button', class: ['opt', { 'is-on': picked[what] === n }], testid: `opt-${what}-${n}`,
    attrs: { 'aria-pressed': picked[what] === n ? 'true' : 'false' }, on: { click: () => choose(what, n) },
  }, h('span', { class: 'opt-sample', attrs: { 'aria-hidden': 'true' } }, sample), h('b', {}, `${n}. ${name}`), h('span', { class: 'opt-note' }, note));
  const ctaSample = (n) => h('span', { class: `btn btn-primary cta cta-${n}` }, h('span', { class: 'btn-label' }, 'Continue'), icon('arrowRight', { size: 18 }));
  const navSample = (n) => h('span', { class: `navmini navmini-${n}` }, h('i', {}), h('em', {}, h('u', {}), h('u', {}), h('u', {}), h('s', {})));
  function draw() {
    const had = document.activeElement?.dataset?.testid;
    root.replaceChildren(
      open ? h('section', { class: 'opts-panel', testid: 'opts-panel', attrs: { 'aria-labelledby': 'opts-t' } },
        h('div', { class: 'opts-head' }, h('div', {}, h('p', {}, 'Presenter only'), h('h2', { id: 'opts-t' }, 'Design options')),
          btn(null, { variant: 'secondary', icon: 'x', title: 'Close design options', testid: 'opts-close', onClick: () => { open = false; draw(); } })),
        h('h3', {}, 'Buttons'), h('div', { class: 'opts-grid' }, CTAS.map((o) => card('cta', o, ctaSample(o[0])))),
        h('h3', {}, 'Nav bar'), h('div', { class: 'opts-grid opts-navs' }, NAVS.map((o) => card('nav', o, navSample(o[0]))))) : '',
      open ? '' : h('button', { type: 'button', class: 'opts-open', testid: 'opts-open', on: { click: () => { open = true; draw(); } } }, icon('filter', { size: 18 }), 'Design options'));
    if (had) root.querySelector(`[data-testid="${had}"]`)?.focus();
  }
  draw();
  document.body.append(root);
}
