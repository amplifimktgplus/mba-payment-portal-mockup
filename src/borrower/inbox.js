// The borrower's demo inbox (V2, design §8.2; plan Task 10): #/b/inbox?account=<id> (default ac_juan).
// - Clearly a demo: "Demo: <first name>'s email inbox", "In real life this is the borrower's own
//   email app."
// - Lists the emails this demo sent to that person (selectors.inboxEmails: email deliveries on the
//   requests of every loan of the person, newest first), and shows the chosen one (the newest by
//   default) with V1's message preview (ui/messagePreview.js): from "MBA CONSULT (demo
//   sender)", subject "Your payment arrangement", the QR and the link. Like the email it is, it shows
//   no creditor, amount or reference (design C12, V3 §9.2).
// - The email's button (inbox-open) opens the link inside the demo: #/b/t/<token>.
// - Empty: "Send one from the MBA view (Home → Send a payment QR)."
// It sits in the borrower frame, but it is not one of the borrower screens (B0–B12): it is the
// borrower's own email app, so it carries no MBA portal chrome. Styles: styles/v2-borrower.css.

import { h, btn, icon, memo, fmtDate, fmtDateTime } from '../ui/kit.js';
import { BRAND } from '../core/config.js';
import { DEMO_TODAY, phtDate } from '../core/clock.js';
import { inboxEmails } from '../core/selectors.js';
import { messagePreview } from '../ui/messagePreview.js';

const DEFAULT_ACCOUNT = 'ac_juan';
const SENDER = `${BRAND} (demo sender)`;
const SUBJECT = 'Your payment arrangement'; // V1's subject line (messagePreview)

/** Which email is open (kept across re-renders; Reset demo clears it). */
const inboxUi = () => memo('borrower.inbox', () => ({ open: null }));
const keyOf = (e) => `${e.requestId}|${e.at}`;
/** Today's emails show the time, older ones the date. */
const when = (at) => (phtDate(at) === DEMO_TODAY ? fmtDateTime(at).split(', ').pop() : fmtDate(at));

/** The open email: V1's preview, with its button made real (it opens the link in the demo). */
function openEmail(ctx, state, e) {
  const mail = messagePreview(ctx, state.accounts[e.accountId], 'email', e.token && ctx.linkFor ? ctx.linkFor(e.token) : e.url); // linkFor: a link a real phone can open
  mail.querySelector('.lp-note')?.remove(); // MBA staff's note under the preview, not part of the email
  const go = btn('View your payment arrangement', {
    variant: 'primary', testid: 'inbox-open', cls: 'binbox-open', disabled: !e.token,
    onClick: () => ctx.router.go(`#/b/t/${e.token}`),
  });
  const cta = mail.querySelector('[data-testid="preview-cta"]');
  if (cta) cta.replaceWith(go);
  else mail.appendChild(go);
  return h('article', { class: 'binbox-mail', testid: 'inbox-mail', attrs: { 'aria-label': `Email: ${SUBJECT}` } }, mail);
}

export function renderInbox(ctx, query = {}) {
  const state = ctx.store.get();
  const acc = state.accounts[query.account] || state.accounts[DEFAULT_ACCOUNT] || null;
  const first = acc ? acc.borrower.first : 'Borrower';
  const emails = acc ? inboxEmails(state, acc.id) : [];
  const ui = inboxUi();
  const current = emails.find((e) => keyOf(e) === ui.open) || emails[0] || null;

  const head = h('header', { class: 'bhead binbox-head' },
    h('h1', { class: 'bh1', attrs: { tabindex: '-1' }, testid: 'b-title' }, `Demo: ${first}’s email inbox`),
    h('p', { class: 'blead' }, 'In real life this is the borrower’s own email app.'));

  const list = h('ul', { class: 'binbox-list', attrs: { 'aria-label': 'Emails' } }, emails.map((e) => {
    const on = current !== null && keyOf(e) === keyOf(current);
    return h('li', {},
      h('button', {
        type: 'button', class: ['binbox-item', { 'is-on': on }], testid: `inbox-email-${e.requestId}`,
        attrs: { 'aria-current': on ? 'true' : null },
        on: { click: () => { ui.open = keyOf(e); ctx.rerender(); } },
      },
      h('span', { class: 'binbox-from' }, SENDER),
      h('time', { class: 'binbox-time num', attrs: { datetime: e.at } }, when(e.at)),
      h('span', { class: 'binbox-subject' }, SUBJECT),
      h('span', { class: 'binbox-snippet' }, `Hi ${e.firstName}, you can view your payment arrangement and pay securely online.`)));
  }));

  const empty = h('div', { class: 'binbox-empty', testid: 'inbox-empty' },
    icon('mail', { size: 28 }),
    h('p', { class: 'binbox-empty-title' }, 'No emails yet'),
    h('p', {}, ctx.staff ? 'Create a QR on the MBA staff side, or open Demo tools and choose Juan.' : ctx.portal ? 'Open Demo tools and choose Juan to send one.' : 'Send one from the MBA view (Home → Send a payment QR).'));

  return h('div', { class: 'binbox', testid: 'inbox', dataset: { screen: 'INBOX' } },
    head,
    h('section', { class: 'binbox-app', attrs: { 'aria-label': `${first}’s inbox` } },
      h('div', { class: 'binbox-bar' },
        icon('mail', { size: 18 }),
        h('span', { class: 'binbox-bar-title' }, 'Inbox'),
        emails.length ? h('span', { class: 'binbox-count num', attrs: { 'aria-label': `${emails.length} ${emails.length === 1 ? 'email' : 'emails'}` } }, String(emails.length)) : null),
      emails.length ? [list, openEmail(ctx, state, current)] : empty));
}
