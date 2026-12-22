// Send a payment QR (V2, design §7.3; plan Task 7; permission request.send):
//   1 find the borrower → 2 choose the payment plan (only a live plan with something due can be
//   chosen; the others show why, and "no plan yet" links to Set up a payment plan) → 3 check the
//   message (Email + QR, the default, or SMS link: V1's preview, with no creditor and no amount)
//   → 4 send (V1's sendPaymentLink; its cooldown and daily limit in plain words) → 5 sent (the QR,
//   the delivery log, and "Show what the borrower sees": after an email the borrower's demo inbox,
//   Task 10; after an SMS the link it carries).
// ?account=<id> opens at step 3 when that loan's plan can be sent, otherwise at step 2.

import { h, btn, permBtn, segmented, notice, qrSvg, icon, toast, dl, qtag, link, formatPHP, fmtDate, maskEmail, maskMobile, borrowerName } from '../../ui/kit.js';
import { messagePreview } from '../../ui/messagePreview.js';
import { personOf, sendableReason, newPlanReason } from '../../core/tasks.js';
import { currentArrangement, arrangementProgress } from '../../core/selectors.js';
import { arrangementRef } from '../../core/format.js';
import { fmtDateTime } from '../../core/clock.js';

export const STEPS = Object.freeze(['Find the borrower', 'Choose the payment plan', 'Check the message', 'Send', 'Sent']);

const channelOf = (acc) => (acc?.borrower?.email ? 'email' : 'sms');

function fresh(state, query) {
  const base = { step: 1, q: '', personId: null, accountId: null, channel: 'email', sent: null, error: null };
  const acc = query.account ? state.accounts[query.account] : null;
  if (!acc) return base;
  const can = sendableReason(state, acc.id) === null;
  return { ...base, q: borrowerName(acc), personId: acc.id, accountId: can ? acc.id : null, channel: channelOf(acc), step: can ? 3 : 2 };
}

const activeToken = (state, accountId) => Object.values(state.tokens).find((t) => t.accountId === accountId && t.status === 'active') || null;
const clockTime = (iso) => fmtDateTime(iso).split(', ').pop(); // 'Nov 26, 2026, 10:10 AM' → '10:10 AM'

/** V1's refusal, in plain words (design §7.3: cooldown, daily limit, no email → SMS). */
function plainError(ctx, res, channel) {
  const P = ctx.config.POLICIES;
  const one = channel === 'sms' ? 'an SMS' : 'an email';
  switch (res.error) {
    case 'cooldown': return `This borrower got ${one} from us less than ${P.resendCooldownMin} minutes ago. You can send again at ${clockTime(res.retryAt)}.`;
    case 'daily_limit': return `This borrower already got ${P.resendMaxPerDay} ${channel === 'sms' ? 'SMS messages' : 'emails'} today, the most we send in a day. Try again tomorrow${channel === 'email' ? ', or send an SMS' : ''}.`;
    case 'no_email': return 'There is no email address on file. Send an SMS instead.';
    case 'paused': return 'Collection is paused while this borrower is disputed or on hold, so nothing can be sent.';
    case 'no_arrangement': return 'This loan has no live payment plan. Set one up, or get it approved, first.';
    case 'nothing_due': return 'Nothing is due on this payment plan, so there is nothing to send.';
    default: return res.message || 'That did not work.';
  }
}

export function render(ctx, query, T) {
  const state = ctx.store.get();
  const ui = T.state('send-qr', () => fresh(state, query));
  const person = ui.personId ? personOf(state, ui.personId) : null;
  const acc = ui.accountId ? state.accounts[ui.accountId] : null;
  let step = ui.step;
  if (step > 1 && !person) step = 1;
  if (step > 2 && step < 5 && !acc) step = 2;
  if (step === 5 && !ui.sent) step = acc ? 4 : 1;

  const frame = (body, footer, extra = {}) => T.frame({
    id: 'send-qr', title: 'Send a payment QR', steps: STEPS, current: step, body, footer,
    fullHref: acc ? `#/m/accounts/${acc.id}` : null, ...extra,
  });

  // 1 · Find the borrower
  if (step === 1) {
    return frame(T.find(ui, { onPick: (p) => { ui.personId = p.accounts[0].accountId; ui.accountId = null; T.go(ui, 2); } }),
      person ? [T.next(() => T.go(ui, 2))] : null);
  }

  // 2 · Choose the payment plan
  if (step === 2) {
    const many = person.accounts.length > 1;
    const options = person.accounts.map((a) => T.loanChoice(state, a.accountId, {
      testid: `task-plan-${a.accountId}`,
      reason: a.reason,
      current: a.accountId === ui.accountId,
      extra: a.reason === 'No payment plan yet' && ctx.can('arrangement.draft') && newPlanReason(state, a.accountId) === null
        ? link('Set up a payment plan', `#/m/task/setup-plan?account=${a.accountId}`, { testid: `task-setup-${a.accountId}` }) : null,
      onPick: (id) => { ui.accountId = id; ui.channel = channelOf(state.accounts[id]); ui.error = null; T.go(ui, 3); },
    }));
    return frame(T.body(
      many ? `Which of ${person.name}’s ${person.accounts.length} loans is this QR for?` : `Is this ${person.name}’s payment plan?`,
      'Only a live payment plan with something due can be sent.',
      h('ul', { class: 'task-options' }, options)),
    [T.back(() => T.go(ui, 1)), acc ? T.next(() => T.go(ui, 3)) : null]);
  }

  const cr = state.creditors[acc.creditorId];

  // 3 · Check the message
  if (step === 3) {
    const tok = activeToken(state, acc.id);
    const url = tok ? ctx.config.QR_BASE + tok.token : `${ctx.config.QR_BASE}…`;
    const noEmail = ui.channel === 'email' && !acc.borrower.email;
    const chan = segmented({
      label: 'Send by', value: ui.channel, testid: 'task-channel',
      items: [
        { value: 'email', label: 'Email + QR', icon: 'mail', testid: 'task-channel-email' },
        { value: 'sms', label: 'SMS link', icon: 'phone', testid: 'task-channel-sms' },
      ],
      onChange: (v) => { ui.channel = v; ui.error = null; ctx.rerender(); },
    });
    return frame(T.body('Is this the message to send?',
      `To ${borrowerName(acc)} for the ${cr?.name ?? ''} plan. Before they enter the code we text them, the borrower sees no creditor name and no amount.`,
      h('div', { class: 'task-channel' }, h('span', { class: 'task-label', attrs: { 'aria-hidden': 'true' } }, 'Send by'), chan),
      noEmail ? notice('There is no email address on file. Send an SMS instead.', { tone: 'warn', testid: 'task-no-email' }) : messagePreview(ctx, acc, ui.channel, url)),
    [T.back(() => T.go(ui, 2)), T.next(() => T.go(ui, 4), { disabled: noEmail })]);
  }

  // 4 · Send
  if (step === 4) {
    const arr = currentArrangement(state, acc.id);
    const p = arr ? arrangementProgress(state, arr.id) : null;
    const sms = ui.channel === 'sms';
    const to = sms ? maskMobile(acc.borrower.mobile) : maskEmail(acc.borrower.email);
    const send = () => {
      const res = ctx.actions.sendPaymentLink(ctx.store, acc.id, ui.channel);
      if (!res.ok) {
        ui.error = plainError(ctx, res, ui.channel);
        ctx.rerender();
        return;
      }
      ui.sent = res;
      ui.error = null;
      toast(`Payment QR sent by ${res.channel === 'sms' ? 'SMS' : 'email'} to ${res.to}.`, { kind: 'ok', testid: 'task-toast' });
      T.go(ui, 5);
    };
    return frame(T.body('Send it now?', null,
      dl([
        ['To', `${borrowerName(acc)} · ${to}`],
        ['By', sms ? 'SMS with the link' : 'Email with the QR code and the link'],
        ['Payment plan', `${cr?.name ?? ''} · ${arr ? arrangementRef(arr.id) : '—'}`],
        ['Due now', p?.next ? h('span', { class: 'num' }, `${formatPHP(p.next.amount)} on ${fmtDate(p.next.dueDate)}`) : '—'],
      ], { cols: 2, testid: 'task-send-summary' }),
      h('p', { class: 'task-note' }, `You can send again by the same channel after ${ctx.config.POLICIES.resendCooldownMin} minutes, up to ${ctx.config.POLICIES.resendMaxPerDay} times a day `, qtag('Q-12'), '.'),
      ui.error ? notice(ui.error, { tone: 'danger', title: 'Not sent', testid: 'task-send-error' }) : null),
    [T.back(() => { ui.error = null; T.go(ui, 3); }),
      permBtn(ctx, 'request.send', sms ? 'Send SMS' : 'Send email', { variant: 'primary', icon: sms ? 'phone' : 'mail', testid: 'task-send', onClick: send })]);
  }

  // 5 · Sent
  const r = ui.sent;
  return frame(h('div', { class: 'task-body' },
    h('div', { class: 'task-done', testid: 'task-sent' },
      h('span', { class: 'task-done-icon' }, icon('check', { size: 22 })),
      h('div', { class: 'task-done-text' },
        h('h2', { class: 'task-q', id: 'task-q', attrs: { tabindex: '-1' } }, `Sent by ${r.channel === 'sms' ? 'SMS' : 'email'} to ${r.to}`),
        h('p', {}, 'It is in the delivery log of ', link(r.requestId, `#/m/requests/${r.requestId}`, { testid: 'task-delivery-log', cls: 'num' }),
          '. The same link always shows the plan’s current amount due.'))),
    h('div', { class: 'task-qr' },
      qrSvg(r.url, 132, { testid: 'task-sent-qr' }),
      h('div', { class: 'task-qr-text' },
        h('span', { class: 'task-label' }, 'Payment plan link'),
        h('span', { class: 'lp-url num', testid: 'task-sent-url' }, r.url),
        h('span', { class: 'task-note' }, 'pay.example is a reserved demo address: scanning it never reaches a live site.')))),
  [btn('Send another', { variant: 'secondary', icon: 'qr', testid: 'task-again', onClick: () => { Object.assign(ui, fresh(ctx.store.get(), {})); T.go(ui, 1); } }),
    btn('Show what the borrower sees', {
      variant: 'primary', icon: 'phoneDevice', testid: 'task-show-borrower',
      // V2 Task 10 (design §7.3 step 5, §8.2): the Borrower view with a fresh borrower session, so the
      // link starts at the code check (B1). After an email: this borrower's demo inbox, where it is.
      // After an SMS (review R6): the inbox holds emails only, so the link the SMS carries, which is
      // what the borrower taps (#/b/t/<token>).
      onClick: () => {
        ctx.actions.exitBorrower(ctx.store);
        ctx.router.go(r.channel === 'sms' ? `#/b/t/${r.token}` : `#/b/inbox?account=${acc.id}`);
      },
    })],
  { final: true });
}
