// Concept A, "Spotlight": the izPay template's idea (dark stage, tilted phone on a gradient arch, floating
// pills, slanted panels, halftone dots) in MBA's colours, type and wording. Styles: styles/concept-a.css.
import { h, btn, icon, tag } from '../ui/kit.js';
import { refForm } from '../borrower/screens.js';
import { openSupport } from '../borrower/parts.js';
import { bootPortal } from './boot.js';
import { STEPS, LEAD, PRIVACY, LINK_HINT, METHODS, methodMark, phone } from './conceptParts.js';
import { parallax, spotlight, reveal, toReference } from './conceptFx.js';

const feature = (ic, title, text) => h('li', { class: 'ca-feature', attrs: { 'data-fx': '' } },
  h('span', { class: 'ca-disc' }, icon(ic, { size: 26 })),
  h('div', {}, h('h3', { class: 'ca-h3' }, title), h('p', {}, text)));

function LANDING_A(ctx) {
  const stage = h('div', { class: 'ca-stage', attrs: { 'aria-hidden': 'true' } },
    h('div', { class: 'ca-arch' }), h('div', { class: 'ca-arch ca-arch-2' }),
    h('div', { class: 'ca-phone-hold' }, phone(['due'], 'ca-phone')),
    h('div', { class: 'ca-pill ca-pill-1' }, h('span', { class: 'ca-disc' }, icon('lock', { size: 20 })), 'Private by design'),
    h('div', { class: 'ca-pill ca-pill-2' }, h('span', { class: 'ca-disc' }, icon('check', { size: 20 })), 'No account needed'));
  const hero = h('section', { class: 'ca-hero' },
    h('div', { class: 'ca-copy' },
      h('h1', { class: 'ca-h1', attrs: { tabindex: '-1' }, testid: 'b-title' }, h('em', {}, 'Settle'), ' your payment, simply and privately'),
      h('p', { class: 'ca-lead' }, LEAD),
      h('div', { class: 'ca-form' }, refForm(ctx)),
      h('p', { class: 'ca-small' }, LINK_HINT)),
    stage);
  parallax(hero, stage);

  const root = h('div', { class: 'ca', testid: 'landing' },
    hero,
    h('section', { class: 'ca-split', attrs: { 'aria-labelledby': 'ca-why' } },
      h('div', { class: 'ca-moon', attrs: { 'data-fx': '', 'aria-hidden': 'true' } }, phone(['code'], 'ca-phone-flat')),
      h('div', {},
        h('h2', { class: 'ca-h2', id: 'ca-why', attrs: { 'data-fx': '' } }, 'Everything you need, in your hand'),
        h('ul', { class: 'ca-features' },
          feature('phoneDevice', 'Works on your phone', 'Open your link, check what’s due and pay from any browser.'),
          feature('lock', 'Checked before anything shows', 'Your details appear only after the code sent to your mobile.'),
          feature('phone', 'People when you need them', 'If something looks wrong, MBA Support can help.')))),
    h('section', { class: 'ca-how', attrs: { 'aria-labelledby': 'ca-how' } },
      h('div', { class: 'ca-dots', attrs: { 'aria-hidden': 'true' } }),
      h('h2', { class: 'ca-h2 ca-center', id: 'ca-how', attrs: { 'data-fx': '' } }, 'How it works'),
      h('ol', { class: 'ca-cards' }, STEPS.map(([title, text, ic], i) => spotlight(h('li', { class: 'ca-card', style: { '--i': i }, attrs: { 'data-fx': '' } },
        h('div', { class: 'ca-card-top' }, icon(ic, { size: 34 }), h('span', { class: 'num', attrs: { 'aria-hidden': 'true' } }, String(i + 1))),
        h('h3', { class: 'ca-h3' }, title), h('p', {}, text)))))),
    h('section', { class: 'ca-slant', testid: 'landing-privacy', attrs: { 'data-fx': '' } },
      h('span', { class: 'ca-slant-mark' }, icon('shield', { size: 38 })),
      h('h2', { class: 'ca-h2' }, 'Your details stay with MBA'),
      h('p', {}, PRIVACY),
      tag('Wording for MBA to approve', { tone: 'brand' })),
    h('section', { class: 'ca-split ca-pay', attrs: { 'aria-labelledby': 'ca-methods' } },
      h('div', {},
        h('h2', { class: 'ca-h2', id: 'ca-methods', attrs: { 'data-fx': '' } }, 'Pay the way you already do'),
        h('p', { class: 'ca-lead', attrs: { 'data-fx': '' } }, 'Choose an e-wallet, QR Ph, your bank or a card.'),
        h('ul', { class: 'ca-methods', testid: 'landing-methods', attrs: { 'data-fx': '' } }, METHODS.map((m) => h('li', {}, methodMark(m), h('span', { class: 'land-method-name' }, m))))),
      h('div', { class: 'ca-orbit', attrs: { 'data-fx': '', 'aria-hidden': 'true' } },
        h('div', { class: 'ca-plate' }, phone(['paid'], 'ca-phone-flat')),
        METHODS.slice(0, 3).map((m, i) => h('div', { class: `ca-coin ca-coin-${i + 1}` }, methodMark(m))))),
    h('section', { class: 'ca-cta', attrs: { 'data-fx': '' } },
      h('div', {}, h('h2', { class: 'ca-h2' }, 'Have your reference number ready?'), h('p', {}, 'It’s on your letter, email or text message from MBA.')),
      h('div', { class: 'ca-cta-btns' },
        btn('Enter it now', { variant: 'primary', size: 'lg', iconRight: 'arrowRight', testid: 'cta-ref', onClick: toReference }),
        btn('Contact MBA Support', { variant: 'on-dark', testid: 'support-open', onClick: () => openSupport('general') }))));
  reveal(root, ctx.entering);
  return root;
}

bootPortal({ landing: LANDING_A, concept: 'a' });
