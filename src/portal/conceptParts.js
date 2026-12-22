// Shared pieces of the two redesign concepts: the wording, the payment logos and the phone picture.
// The phone is decoration (aria-hidden) with made-up figures marked "Sample"; it never shows a visitor's data.
import { h, icon } from '../ui/kit.js';
import { POLICIES } from '../core/config.js';
import { METHOD_MARKS, METHOD_ICONS } from '../borrower/payLogos.js';
import { LOGO_WHITE_URL } from '../shell/frame.js';

export const STEPS = [
  ['Open your link or enter your reference', 'Use the link or QR code MBA sent you, or type the reference number on your letter.', 'qr'],
  ['Confirm it’s you', 'We send a 6-digit code to the mobile number MBA has on file.', 'lock'],
  ['Review and pay', 'Check what’s due, choose how to pay, and get your payment confirmation.', 'check'],
];
export const LEAD = 'See what’s due on your arrangement with MBA and pay online in a few minutes. No account or password needed.';
export const PRIVACY = 'This portal doesn’t keep your loan details. They come from MBA’s records when you verify.';
export const LINK_HINT = 'Have a payment link from us? Open it from your email or text message to skip this step.';

export const METHODS = POLICIES.methods;
export const methodMark = (m) => h('span', { class: 'bmethod-mark', attrs: { 'aria-hidden': 'true' } },
  METHOD_MARKS[m]
    ? METHOD_MARKS[m].map((k) => h('img', { class: 'bmethod-logo', src: k.src, alt: '', attrs: { 'data-mark': k.name } }))
    : icon(METHOD_ICONS[m] || 'bank', { size: 26 }));

const line = (a, b, cls) => h('div', { class: ['ph-row', cls] }, h('span', {}, a), h('b', { class: 'num' }, b));
const SCREENS = {
  link: () => [
    h('div', { class: 'ph-title' }, 'Messages'),
    h('div', { class: 'ph-bubble' }, h('b', {}, 'MBA CONSULT'), h('span', {}, 'Your secure payment link is ready.'), h('i', {}, 'Open payment portal')),
    h('div', { class: 'ph-qr' }, icon('qr', { size: 92 }), h('span', {}, 'or scan your QR code'))],
  code: () => [
    h('div', { class: 'ph-title' }, 'Confirm it’s you'),
    h('p', { class: 'ph-text' }, 'Enter the 6-digit code we sent to your mobile.'),
    h('div', { class: 'ph-code num' }, ['4', '8', '2', '0', '1', '6'].map((d, i) => h('span', { style: { '--i': i } }, h('b', {}, d)))),
    h('div', { class: 'ph-btn' }, 'Continue')],
  due: () => [
    h('div', { class: 'ph-due' }, h('span', {}, 'Amount due'), h('strong', { class: 'num' }, '₱5,000.00'), h('span', {}, 'Payment 3 of 6'), h('div', { class: 'ph-bar' }, h('i', {}))),
    h('div', { class: 'ph-btn' }, 'Review and pay'),
    h('div', { class: 'ph-card' }, h('div', { class: 'ph-label' }, 'Your schedule'), line('Payment 1', 'Paid', 'is-ok'), line('Payment 2', 'Paid', 'is-ok'), line('Payment 3', '₱5,000.00'), line('Payment 4', '₱5,000.00'))],
  paid: () => [
    h('div', { class: 'ph-done' }, h('span', { class: 'ph-tick' }, icon('check', { size: 40 })), h('div', { class: 'ph-title' }, 'Payment confirmed'), h('strong', { class: 'num' }, '₱5,000.00')),
    h('div', { class: 'ph-card' }, line('Paid with', 'GCash'), line('Payment', '3 of 6'), line('Status', 'Completed', 'is-ok'))],
};

/** A phone showing one screen, or several stacked ones (the current one has .is-on). */
export function phone(names, cls) {
  return h('div', { class: ['ph', cls], attrs: { 'aria-hidden': 'true' } },
    h('div', { class: 'ph-top' }, h('img', { src: LOGO_WHITE_URL, alt: '' }), h('span', {}, 'Payment Portal'), h('em', {}, 'Sample')),
    h('div', { class: 'ph-view' }, names.map((n, i) => h('div', { class: ['ph-screen', { 'is-on': i === 0 }] }, SCREENS[n]()))));
}
