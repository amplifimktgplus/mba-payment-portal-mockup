// V2 borrower screens (design §8.1; plan Tasks 3 and 10): WELCOME, once per verified session, and
// LOANS, the loans dashboard for a person with two or more loans. Task 10's design:
// - Welcome is the borrower welcome on the graphite glow (design §6): the logo, "Welcome, <first
//   name>. You're verified.", how many loans, one main button that follows the link's loan
//   (welcome-primary) and, for two or more loans, "See all my loans".
// - Loans has one graphite summary panel (.gr-panel: "You have N loans", what is left on all of
//   them), then one light card per loan, nearest due first: creditor, amount due, "Due <d MMM>",
//   "n of m paid", and Pay or a status chip ("Paid for this month" since review R3). Tapping a card
//   opens that loan (selectLoan → its own screen: B3, or B6 / B9 / B11).
// Data comes from actions.borrowerScreen(state); every change goes through core actions
// (finishWelcome, showLoans, selectLoan, beginCheckout). Both screens come after the code, so the
// creditor and amounts may show. Contact MBA Support stays on both (the card's help row).
// Styles: styles/v2-borrower.css.

import logoWhiteSvg from '../assets/mba_logo_white.svg';
import { h, btn, chip, progress, toast, formatPHP } from '../ui/kit.js';
import { fmtDayMonthYear } from '../core/tasks.js';
import { bcard, bhead } from './parts.js';

const LOGO_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoWhiteSvg)}`;
const warn = (r) => { if (r && !r.ok) toast(r.message, { kind: 'warn', testid: 'borrower-error' }); };
/** '2026-12-05' → '5 Dec' (the plan's "Due <d MMM>"). */
const dayMonth = (date) => fmtDayMonthYear(date).replace(/ \d{4}$/, '');

/** welcome-primary's label, by the state of the link's own loan (design §8.1). */
function primaryLabel(d) {
  if (d.primary === 'settle') return `Settle payment · ${formatPHP(d.amountDue)}`;
  if (d.primary === 'pending') return 'Check my payment';
  if (d.primary === 'completed') return 'See my confirmation';
  return 'See my account';
}

function WELCOME(ctx, d) {
  const { store, actions } = ctx;
  const several = d.loanCount >= 2;
  return bcard(ctx, {
    cls: 'bcard-welcome',
    body: h('div', { class: ['bwelcome', 'gr-panel'], testid: 'welcome', dataset: { primary: d.primary } },
      bhead({
        mark: h('img', { class: 'bwelcome-logo', src: LOGO_URL, alt: '', width: 72, height: 72 }),
        title: `Welcome, ${d.firstName}. You’re verified.`,
        lead: several ? `You have ${d.loanCount} loans with MBA.` : 'Your payment plan is ready.',
      }),
      h('div', { class: 'bactions bwelcome-actions' },
        btn(primaryLabel(d), {
          variant: 'primary', size: 'lg', block: true, testid: 'welcome-primary',
          onClick: () => warn(actions.finishWelcome(store, d.primary === 'settle' ? 'settle' : 'continue')),
        }),
        several
          ? btn('See all my loans', { variant: 'secondary', size: 'lg', block: true, testid: 'welcome-loans', onClick: () => warn(actions.finishWelcome(store, 'loans')) })
          : null)),
  });
}

/**
 * The chip a loan shows instead of Pay (design §8.1: being confirmed, paid for this month, under
 * review). Review R3: 'paid' is a loan already paid for this month (its next installment is due more
 * than 30 days out); its own plan (B3) still takes a payment.
 */
const LOAN_STATUS = Object.freeze({
  pending: ['pending', 'Being confirmed'],
  paid: ['paid', 'Paid for this month'],
  review: ['in_review', 'Under review'],
  completed: ['completed', 'Paid in full'],
  none: ['none', 'No payment due'],
});

function loanCard(ctx, l) {
  const { store, actions } = ctx;
  const open = () => warn(actions.selectLoan(store, l.accountId));
  const pay = () => {
    const r = actions.selectLoan(store, l.accountId);
    warn(r.ok ? actions.beginCheckout(store) : r);
  };
  const status = LOAN_STATUS[l.state];
  // The amount and date belong to a payment that is due now, being confirmed, or next after one
  // already paid for this month; a loan under review, paid in full or without a plan shows its chip only.
  const showDue = l.state === 'due' || l.state === 'pending' || l.state === 'paid';
  return h('li', { class: ['bloan', `is-${l.state}`], testid: `loan-${l.accountId}`, dataset: { state: l.state } },
    h('h2', { class: 'bloan-name' },
      // The card's own button: stretched over the whole card (CSS), so tapping the card opens the loan.
      h('button', {
        type: 'button', class: 'bloan-open', testid: `loan-open-${l.accountId}`,
        attrs: { 'aria-label': `${l.creditorName}: see this loan` },
        on: { click: open },
      }, l.creditorName)),
    h('div', { class: 'bloan-row' },
      showDue
        ? h('div', { class: 'bloan-due' },
          h('span', { class: 'bloan-amount num' }, formatPHP(l.amountDue)),
          l.dueDate ? h('span', { class: 'bloan-date' }, `Due ${dayMonth(l.dueDate)}`) : null)
        : null,
      l.canPay
        ? btn('Pay', {
          variant: 'primary', icon: 'lock', testid: `loan-pay-${l.accountId}`, cls: 'bloan-pay',
          attrs: { 'aria-label': `Pay ${formatPHP(l.amountDue)} to ${l.creditorName}` }, onClick: pay,
        })
        : status ? chip(status[0], { label: status[1], testid: `loan-status-${l.accountId}` }) : null),
    l.count
      ? h('div', { class: 'bloan-prog' },
        progress({ value: l.paidCount, max: l.count, label: `${l.paidCount} of ${l.count} installments paid` }),
        h('span', { class: 'bloan-paid num' }, `${l.paidCount} of ${l.count} paid`))
      : null);
}

function LOANS(ctx, d) {
  return bcard(ctx, {
    cls: 'bcard-loans',
    body: h('div', { class: 'bloans', testid: 'loans' },
      h('section', { class: ['bloans-sum', 'gr-panel'] },
        bhead({ title: `You have ${d.loans.length} loans` }),
        h('p', { class: 'bloans-total', testid: 'loans-total' },
          h('strong', { class: 'num' }, formatPHP(d.totalRemaining)), ' left to pay on all loans'),
        h('p', { class: 'bloans-note' }, 'Pay each loan on its own. Nearest due date first.')),
      h('ul', { class: 'bloans-list', attrs: { 'aria-label': 'Your loans' } }, d.loans.map((l) => loanCard(ctx, l)))),
  });
}

export const V2_SCREENS = Object.freeze({ WELCOME, LOANS });
