// Concept B, "Live Wave": MBA's logo lines become a live surface that answers the pointer, clicks and typing;
// a phone acts out the steps as the page scrolls. Light Graphite below the hero. Styles: styles/concept-b.css.
import { h, btn, icon, tag } from '../ui/kit.js';
import { refForm } from '../borrower/screens.js';
import { openSupport } from '../borrower/parts.js';
import { bootPortal } from './boot.js';
import { STEPS, LEAD, PRIVACY, LINK_HINT, METHODS, methodMark, phone } from './conceptParts.js';
import { calm, pinSteps, parallax, spotlight, magnet, reveal, toReference } from './conceptFx.js';
import { waveField } from './waveField.js';

const REF_LENGTH = 'MBA-REF-2026-000000'.length;

function heroB(ctx) {
  const words = 'Settle your payment, simply and privately'.split(' ');
  const form = refForm(ctx);
  const input = form.querySelector('[data-testid="ref-input"]');
  const meter = h('div', { class: 'cb-meter', attrs: { 'aria-hidden': 'true' } }, h('i', {}));
  input.after(meter);
  const card = spotlight(h('section', { class: 'cb-card', attrs: { 'aria-labelledby': 'cb-form' } },
    h('h2', { class: 'cb-h3', id: 'cb-form' }, 'Start with your reference number'), form, h('p', { class: 'bsmall' }, LINK_HINT)));
  const hero = h('section', { class: 'cb-hero' },
    h('div', { class: 'cb-wrap cb-hero-in' },
      h('div', {},
        h('h1', { class: 'cb-h1', attrs: { tabindex: '-1', 'aria-label': words.join(' ') }, testid: 'b-title' },
          words.map((w, i) => [h('span', { class: 'cb-word', attrs: { 'aria-hidden': 'true' } }, h('span', { style: { '--i': i } }, w)), ' '])),
        h('p', { class: 'cb-lead' }, LEAD)),
      h('div', { class: 'cb-card-hold' }, card)));
  const waves = waveField(hero);
  hero.prepend(waves.el);
  const progress = (fromTyping) => {
    const p = Math.min(1, input.value.trim().length / REF_LENGTH);
    waves.set(p);
    card.style.setProperty('--p', p);
    card.classList.toggle('is-ready', p === 1);
    if (fromTyping && p === 1) { const r = card.getBoundingClientRect(); waves.pulse(r.left + r.width / 2, r.top + r.height / 2); }
  };
  input.addEventListener('input', () => progress(true));
  progress(false);
  parallax(hero, card);
  return hero;
}

function storyB() {
  const ph = phone(['link', 'code', 'paid'], 'cb-phone');
  const screens = [...ph.querySelectorAll('.ph-screen')];
  let now = 0;
  let pick = () => {};
  const items = STEPS.map(([title, text], i) => h('li', { class: ['cb-step', { 'is-on': i === 0 }] },
    h('button', { type: 'button', on: { click: () => pick(i) } },
      h('span', { class: 'cb-step-n num', attrs: { 'aria-hidden': 'true' } }, String(i + 1)),
      h('span', { class: 'cb-step-t' }, h('b', {}, title), h('span', {}, text)))));
  const track = h('section', { class: 'cb-story', attrs: { 'aria-labelledby': 'cb-how' } },
    h('div', { class: 'cb-story-pin' }, h('div', { class: 'cb-wrap cb-story-in' },
      h('div', {}, h('h2', { class: 'cb-h2', id: 'cb-how' }, 'How it works'), h('ol', { class: 'cb-steps' }, items)),
      h('div', { class: 'cb-phone-hold' }, h('div', { class: 'cb-halo', attrs: { 'aria-hidden': 'true' } }), ph))));
  const show = (i) => {
    if (i === now) return;
    now = i;
    items.forEach((el, n) => el.classList.toggle('is-on', n === i));
    screens.forEach((el, n) => el.classList.toggle('is-on', n === i));
  };
  pick = pinSteps(track, 3, show, (p) => track.style.setProperty('--story', p.toFixed(3)));
  return track;
}

function dockB() {
  const tiles = METHODS.map((m) => h('li', { class: 'cb-tile' }, methodMark(m), h('span', { class: 'land-method-name' }, m)));
  const list = h('ul', { class: 'cb-dock', testid: 'landing-methods', attrs: { 'data-fx': '' } }, tiles);
  if (!calm()) {
    list.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      for (const t of tiles) {
        const x = t.offsetLeft + t.offsetWidth / 2 - (e.clientX - list.getBoundingClientRect().left);
        const y = t.offsetTop + t.offsetHeight / 2 - (e.clientY - list.getBoundingClientRect().top);
        t.style.setProperty('--near', Math.exp(-(x * x + y * y) / 26000).toFixed(3));
      }
    });
    list.addEventListener('pointerleave', () => tiles.forEach((t) => t.style.setProperty('--near', 0)));
  }
  return list;
}

const node = (ic, title, text, cls) => h('div', { class: ['cb-node', cls] }, icon(ic, { size: 26 }), h('b', {}, title), h('span', {}, text));
const wire = () => h('div', { class: 'cb-wire' }, h('i', {}), h('i', {}), h('i', {}));

function LANDING_B(ctx) {
  const root = h('div', { class: 'cb', testid: 'landing' },
    heroB(ctx),
    storyB(),
    h('section', { class: 'cb-wrap cb-sec', attrs: { 'aria-labelledby': 'cb-methods' } },
      h('h2', { class: 'cb-h2', id: 'cb-methods', attrs: { 'data-fx': '' } }, 'Ways to pay'), dockB()),
    h('section', { class: 'cb-wrap cb-sec', testid: 'landing-privacy' },
      spotlight(h('div', { class: 'cb-private', attrs: { 'data-fx': '' } },
        h('div', {}, h('h2', { class: 'cb-h2' }, 'Your details stay with MBA'), h('p', {}, PRIVACY), tag('Wording for MBA to approve', { tone: 'brand' })),
        h('div', { class: 'cb-flow', attrs: { 'aria-hidden': 'true' } },
          node('creditors', 'MBA', 'Keeps your records'), wire(), node('shield', 'This portal', 'Passes them on', 'is-mid'), wire(), node('phoneDevice', 'You', 'See what’s due'))))),
    h('section', { class: 'cb-wrap cb-sec' },
      spotlight(h('div', { class: 'cb-cta', attrs: { 'data-fx': '' } },
        h('div', {}, h('h2', { class: 'cb-h2' }, 'Need a hand?'), h('p', {}, 'If you can’t find your reference number or something looks wrong, our team can help.')),
        h('div', { class: 'cb-cta-btns' },
          magnet(btn('Contact MBA Support', { variant: 'primary', size: 'lg', testid: 'support-open', onClick: () => openSupport('general') })),
          magnet(btn('Enter my reference', { variant: 'on-dark', size: 'lg', testid: 'cta-ref', onClick: toReference })))))));
  reveal(root, ctx.entering);
  return root;
}

bootPortal({ landing: LANDING_B, concept: 'b' });
