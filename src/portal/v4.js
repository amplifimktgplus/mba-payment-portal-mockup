// V4, the portal demo's current design (2026-12-22; it began as concept C, from notes on A and B): A's colours toned down, B's headline style, a real 3D
// phone in MBA blue, very subtle logo waves, clickable steps that also follow the scroll, and the
// Slide button and Capsule nav bar the user picked. Styles: styles/v4.css.
import { h, btn, icon, tag } from '../ui/kit.js';
import poweredBy from '../assets/amplifi-powered-by.png';
import { refForm } from '../borrower/screens.js';
import { openSupport } from '../borrower/parts.js';
import { bootPortal } from './boot.js';
import { STEPS, LEAD, LINK_HINT, METHODS, methodMark } from './conceptParts.js';
import { calm, parallax, pinSteps, spotlight, reveal, toReference } from './conceptFx.js';
import { waveField } from './waveField.js';
import { phone3d } from './phone3d.js';
import { scan } from './phoneScreens.js';
import { staff } from './staff/staff.js';

const FEATURES = [
  ['Works on your phone', 'Open your link, check what’s due and pay from any browser.', 'phoneDevice'],
  ['Checked before anything shows', 'Your details appear only after the code sent to your mobile.', 'lock'],
  ['People when you need them', 'If something looks wrong, MBA Support can help.', 'phone'],
];
// V4 keeps payment records (the MBA staff side), so its privacy line differs from V3's and the concepts'.
const PRIVACY = 'Your loan details stay in MBA’s records and show here only after you verify. This portal keeps a payment record, with no name or contact details on it.';
// Where this version is hosted once published; the QR codes lead here when the page is opened from a file.
const PUBLIC_URL = 'https://amplifimktgplus.github.io/mba-payment-portal-mockup/v4/';
/** The main button design: pale blue, with an arrow disc that slides on hover. */
const dress = (el) => { el.classList.add('cta'); return el; };
let waves = null;
let onLanding = false;

/** A pinned section: clickable steps on one side, a 3D phone that spins to the matching screen on the other. */
function story({ id, title, items, mark, screens, pose, flip }) {
  const ph = phone3d(id, { screens, pose });
  let now = -1;
  let pick = () => {};
  const rows = items.map((it, i) => h('li', { class: 'cc-step' },
    h('button', { type: 'button', testid: `${id}-${i + 1}`, on: { click: () => pick(i) } },
      h('span', { class: 'cc-disc num', attrs: { 'aria-hidden': 'true' } }, mark(it, i)),
      h('span', { class: 'cc-step-t' }, h('b', {}, it[0]), h('span', {}, it[1])))));
  const show = (i) => {
    if (i === now) return;
    now = i;
    rows.forEach((el, n) => { el.classList.toggle('is-on', n === i); el.firstChild.setAttribute('aria-pressed', n === i ? 'true' : 'false'); });
    ph.show(i);
  };
  const track = h('section', { class: ['cc-story', { 'is-flip': flip }], id, attrs: { 'aria-labelledby': `${id}-t` } },
    h('div', { class: 'cc-pin' }, h('div', { class: 'cc-wrap cc-story-in' },
      h('div', { class: 'cc-story-text' }, h('h2', { class: 'cc-h2', id: `${id}-t` }, title), h('ol', { class: 'cc-steps' }, rows)),
      h('div', { class: 'cc-stage-2' }, h('div', { class: 'cc-moon', attrs: { 'aria-hidden': 'true' } }), ph.el))));
  show(0);
  pick = pinSteps(track, items.length, show, (p) => { track.style.setProperty('--story', p.toFixed(3)); ph.turn((p - 0.5) * (flip ? -0.7 : 0.7)); });
  return track;
}

function LANDING_C(ctx) {
  onLanding = true;
  const token = Object.values(ctx.store.get().tokens).find((t) => t.accountId === 'ac_juan' && t.status === 'active')?.token;
  if (token) scan.url = ctx.linkFor(token); // the QR on the 3D phone opens Juan's demo link
  waves ??= waveField(document.documentElement);
  const form = refForm(ctx);
  dress(form.querySelector('[data-testid="ref-continue"]'));
  const input = form.querySelector('[data-testid="ref-input"]');
  const typed = () => waves.set(Math.min(1, input.value.trim().length / 19));
  input.addEventListener('input', typed);
  typed();

  const stage = h('div', { class: 'ca-stage', attrs: { 'aria-hidden': 'true' } },
    h('div', { class: 'ca-arch' }), h('div', { class: 'ca-arch ca-arch-2' }),
    phone3d('hero', { screens: ['due'], pose: { x: 0.1, y: -0.5, z: 0.2 }, follow: 0.5, intro: true }).el,
    h('div', { class: 'ca-pill ca-pill-1' }, h('span', { class: 'ca-disc' }, icon('lock', { size: 20 })), 'Private by design'),
    h('div', { class: 'ca-pill ca-pill-2' }, h('span', { class: 'ca-disc' }, icon('check', { size: 20 })), 'No account needed'));
  const hero = h('section', { class: 'ca-hero' },
    h('div', { class: 'ca-copy' },
      h('h1', { class: 'cc-h1', attrs: { tabindex: '-1' }, testid: 'b-title' }, 'Settle your payment, simply and privately'),
      h('p', { class: 'ca-lead' }, LEAD),
      h('div', { class: 'ca-form' }, form),
      h('p', { class: 'ca-small' }, LINK_HINT)),
    stage);
  parallax(hero, stage);

  const root = h('div', { class: 'ca cc', testid: 'landing' },
    h('div', { class: 'cc-waves', attrs: { 'aria-hidden': 'true' } }, waves.el),
    hero,
    story({ id: 'how', title: 'How it works', items: STEPS, mark: (_, i) => String(i + 1), screens: ['link', 'code', 'paid'], pose: { x: 0.06, y: -0.3, z: 0.04 } }),
    story({ id: 'why', title: 'Everything you need, in your hand', items: FEATURES, mark: (it) => icon(it[2], { size: 24 }), screens: ['due', 'code', 'help'], pose: { x: 0.06, y: 0.34, z: -0.05 }, flip: true }),
    h('section', { class: 'ca-slant', id: 'privacy', testid: 'landing-privacy', attrs: { 'data-fx': '' } },
      h('span', { class: 'ca-slant-mark' }, icon('shield', { size: 38 })),
      h('h2', { class: 'cc-h2' }, 'Your details stay with MBA'),
      h('p', {}, PRIVACY),
      tag('Wording for MBA to approve', { tone: 'brand' })),
    h('section', { class: 'ca-split ca-pay', id: 'pay', attrs: { 'aria-labelledby': 'cc-methods' } },
      h('div', {},
        h('h2', { class: 'cc-h2', id: 'cc-methods', attrs: { 'data-fx': '' } }, 'Pay the way you already do'),
        h('p', { class: 'ca-lead', attrs: { 'data-fx': '' } }, 'Choose an e-wallet, QR Ph, your bank or a card.'),
        h('ul', { class: 'ca-methods', testid: 'landing-methods', attrs: { 'data-fx': '' } }, METHODS.map((m) => h('li', {}, methodMark(m), h('span', { class: 'land-method-name' }, m))))),
      h('div', { class: 'ca-orbit', attrs: { 'data-fx': '', 'aria-hidden': 'true' } },
        h('div', { class: 'ca-plate' }), phone3d('paid', { screens: ['paid'], pose: { x: 0.05, y: -0.42, z: 0.1 } }).el,
        METHODS.slice(0, 3).map((m, i) => h('div', { class: `ca-coin ca-coin-${i + 1}` }, methodMark(m))))),
    spotlight(h('section', { class: 'ca-cta', attrs: { 'data-fx': '' } },
      h('div', {}, h('h2', { class: 'cc-h2' }, 'Have your reference number ready?'), h('p', {}, 'It’s on your letter, email or text message from MBA.')),
      h('div', { class: 'ca-cta-btns' },
        dress(btn('Enter it now', { variant: 'primary', size: 'lg', iconRight: 'arrowRight', testid: 'cta-ref', onClick: toReference })),
        btn('Contact MBA Support', { variant: 'on-dark', size: 'lg', testid: 'support-open', onClick: () => openSupport('general') })))));
  reveal(root, ctx.entering);
  return root;
}

/** The nav bar: one floating glass capsule. The menu and "Pay now" show on the landing page only. */
function header({ lockup, help }) {
  const here = onLanding;
  onLanding = false; // renderRoute runs before the header, so the landing page sets it again each time
  const go = (id) => (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); };
  const links = here ? h('nav', { class: 'nv-links', attrs: { 'aria-label': 'On this page' } },
    [['how', 'How it works'], ['privacy', 'Your details'], ['pay', 'Ways to pay']].map(([id, t]) => h('a', { href: '#/b', class: 'nv-link', testid: `nav-to-${id}`, on: { click: go(id) } }, t))) : null;
  const pay = here ? dress(btn('Pay now', { variant: 'primary', iconRight: 'arrowRight', testid: 'nav-pay', onClick: toReference })) : null;
  return h('header', { class: 'hdr nv', testid: 'app-header' },
    h('div', { class: 'hdr-inner' }, h('div', { class: 'nv-brand' }, lockup), h('div', { class: 'nv-menu' }, links, help, pay)));
}

const credit = () => h('img', { class: 'cc-credit', testid: 'powered-by', src: poweredBy, alt: 'Powered by Amplifi+, Amplifi Marketing Plus', width: 695, height: 49 });

bootPortal({ landing: LANDING_C, concept: 'v4', header, credit, publicUrl: PUBLIC_URL, cleanHome: true, staff });
