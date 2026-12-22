// V3's landing page: the borrower screen B0 (reference entry) grown into a proper front page.
// Generic by design: nothing here depends on who is visiting, so it can't reveal a debt.
// The form is V1's own (screens.js refForm). Styles: src/styles/v3-portal.css.

import { h, btn, icon, tag } from '../ui/kit.js';
import { POLICIES } from '../core/config.js';
import { refForm } from '../borrower/screens.js';
import { openSupport } from '../borrower/parts.js';
import { METHOD_MARKS, METHOD_ICONS } from '../borrower/payLogos.js';

const STEPS = [
  ['Open your link or enter your reference', 'Use the link or QR code MBA sent you, or type the reference number on your letter.'],
  ['Confirm it’s you', 'We send a 6-digit code to the mobile number MBA has on file.'],
  ['Review and pay', 'Check what’s due, choose how to pay, and get your payment confirmation.'],
];

export function LANDING(ctx) {
  return h('div', { class: 'land', testid: 'landing' },
    h('div', { class: 'land-top' },
      h('header', { class: 'land-hero' },
        h('h1', { class: 'land-h1', attrs: { tabindex: '-1' }, testid: 'b-title' }, 'Settle your payment, simply and privately'),
        h('p', { class: 'land-lead' }, 'See what’s due on your arrangement with MBA and pay online in a few minutes. No account or password needed.')),
      h('section', { class: 'bcard land-card', attrs: { 'aria-labelledby': 'land-form-title' } },
        h('div', { class: 'bcard-body' },
          h('h2', { class: 'land-h2', id: 'land-form-title' }, 'Start with your reference number'),
          refForm(ctx),
          h('p', { class: 'bsmall' }, 'Have a payment link from us? Open it from your email or text message to skip this step.')))),
    h('section', { class: 'land-steps', attrs: { 'aria-labelledby': 'land-how' } },
      h('h2', { class: 'land-h2', id: 'land-how' }, 'How it works'),
      h('ol', { class: 'land-steplist' }, STEPS.map(([title, text], i) => h('li', { class: 'land-step' },
        h('span', { class: 'land-num num', attrs: { 'aria-hidden': 'true' } }, String(i + 1)),
        h('h3', { class: 'land-h3' }, title),
        h('p', {}, text))))),
    h('section', { class: 'land-pay', attrs: { 'aria-labelledby': 'land-methods' } },
      h('h2', { class: 'land-h2', id: 'land-methods' }, 'Ways to pay'),
      h('ul', { class: 'land-methods', testid: 'landing-methods' }, POLICIES.methods.map((m) => h('li', { class: 'land-method' },
        h('span', { class: 'bmethod-mark', attrs: { 'aria-hidden': 'true' } },
          METHOD_MARKS[m]
            ? METHOD_MARKS[m].map((k) => h('img', { class: 'bmethod-logo', src: k.src, alt: '', attrs: { 'data-mark': k.name } }))
            : icon(METHOD_ICONS[m] || 'bank', { size: 26 })),
        h('span', { class: 'land-method-name' }, m))))),
    h('div', { class: 'land-foot' },
      h('section', { class: 'land-note', testid: 'landing-privacy' },
        icon('shield', { size: 24 }),
        h('div', {},
          h('h2', { class: 'land-h3' }, 'Your details stay with MBA'),
          h('p', {}, 'This portal doesn’t keep your loan details. They come from MBA’s records when you verify.'),
          tag('Wording for MBA to approve', { tone: 'brand' }))),
      h('section', { class: 'land-note' },
        icon('phone', { size: 24 }),
        h('div', {},
          h('h2', { class: 'land-h3' }, 'Need a hand?'),
          h('p', {}, 'If you can’t find your reference number or something looks wrong, our team can help.'),
          btn('Contact MBA Support', { variant: 'secondary', testid: 'support-open', onClick: () => openSupport('general') })))));
}
