// The message a borrower receives (V1's preview). Moved out of src/mba/accounts.js in V3 (2026-12-22)
// so the portal-only build can show the email without any back-office code.
import { h, icon, qrSvg, maskMobile, maskEmail } from './kit.js';

/**
 * What the borrower will receive. Pure content; no creditor name and no amount (C11, V3 §17).
 * Exported for V2's guided "Send a payment QR" (src/mba/tasks/sendQr.js, plan Task 7).
 */
export function messagePreview(ctx, acc, channel, url) {
  const { SUPPORT, BRAND } = ctx.config;
  if (channel === 'sms') {
    return h('div', { class: 'lp lp-sms', testid: 'link-preview' },
      h('div', { class: 'lp-head' }, icon('phone', { size: 16 }), h('span', {}, `SMS to ${maskMobile(acc.borrower.mobile)}`)),
      h('div', { class: 'lp-bubble' },
        `${BRAND}: Hi ${acc.borrower.first}, you can view your payment arrangement securely here: `,
        h('span', { class: 'lp-url', testid: 'preview-url' }, url),
        ` Questions? Call ${SUPPORT.phone}.`),
      h('p', { class: 'lp-note' }, 'Link only. No creditor name or amount, because a phone’s lock screen can be read by others.'));
  }
  return h('div', { class: 'lp lp-email', testid: 'link-preview' },
    h('div', { class: 'lp-head' }, icon('mail', { size: 16 }), h('span', {}, `Email to ${maskEmail(acc.borrower.email)}`)),
    h('div', { class: 'lp-mail' },
      h('div', { class: 'lp-mail-meta' },
        h('div', {}, h('span', { class: 'lp-k' }, 'From'), `${BRAND} (demo sender)`),
        h('div', {}, h('span', { class: 'lp-k' }, 'Subject'), 'Your payment arrangement')),
      h('div', { class: 'lp-mail-body' },
        h('div', { class: 'lp-bar', attrs: { 'aria-hidden': 'true' } }),
        h('p', { class: 'lp-hello' }, `Hi ${acc.borrower.first},`),
        h('p', {}, 'You can view your payment arrangement and pay securely online. To protect your privacy, we will first send a 6-digit code to your registered mobile.'),
        h('span', { class: 'lp-cta', testid: 'preview-cta' }, 'View your payment arrangement'),
        h('div', { class: 'lp-qr' },
          url ? qrSvg(url, 132, { testid: 'link-qr' }) : h('div', { class: 'lp-qr-empty' }, 'QR is created when you send'),
          h('div', { class: 'lp-qr-text' },
            h('span', {}, 'Or scan this code with your phone camera.'),
            h('span', { class: 'lp-url', testid: 'preview-url' }, url))),
        h('p', { class: 'lp-help' }, `Questions? We’re here to help: ${SUPPORT.phone} · ${SUPPORT.email}`))),
    h('p', { class: 'lp-note' }, 'No creditor name or amount appears before the borrower verifies with the code (V3 §9.2).'));
}
