// V2 borrower screens (plan Task 3, design §8.1): WELCOME, once per verified session, and LOANS, the
// loans dashboard for a person with two or more loans. Working and plainly styled with V1's kit and
// borrower parts; V2 Task 10 gives them their final design. Data comes from
// actions.borrowerScreen(state); every change goes through core actions (finishWelcome, showLoans,
// selectLoan, beginCheckout). Both screens are after the code, so creditor and amounts may show.

import { h, btn, chip, toast, formatPHP, fmtDate } from '../ui/kit.js';
import { bcard, bhead, bmark } from './parts.js';

const warn = (r) => { if (r && !r.ok) toast(r.message, { kind: 'warn', testid: 'borrower-error' }); };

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
    body: h('div', { class: 'bwelcome', testid: 'welcome', dataset: { primary: d.primary } },
      bhead({
        mark: bmark('check', 'ok'),
        title: `Welcome, ${d.firstName}. You’re verified.`,
        lead: several ? `You have ${d.loanCount} loans with MBA.` : 'Your payment plan is ready.',
      }),
      h('div', { class: 'bactions' },
        btn(primaryLabel(d), {
          variant: 'primary', size: 'lg', block: true, testid: 'welcome-primary',
          onClick: () => warn(actions.finishWelcome(store, d.primary === 'settle' ? 'settle' : 'continue')),
        }),
        several
          ? btn('See all my loans', { variant: 'secondary', size: 'lg', block: true, testid: 'welcome-loans', onClick: () => warn(actions.finishWelcome(store, 'loans')) })
          : null)),
  });
}

const LOAN_STATUS = Object.freeze({
  pending: ['pending', 'Being confirmed'],
  review: ['in_review', 'Under review'],
  completed: ['completed', 'Paid in full'],
  none: ['none', 'No payment due'],
});

function loanItem(ctx, l) {
  const { store, actions } = ctx;
  const open = () => warn(actions.selectLoan(store, l.accountId));
  const pay = () => {
    const r = actions.selectLoan(store, l.accountId);
    warn(r.ok ? actions.beginCheckout(store) : r);
  };
  const status = LOAN_STATUS[l.state];
  const rows = [
    [l.creditorName, l.canPay ? formatPHP(l.amountDue) : null, true],
    l.dueDate && l.state !== 'completed' ? ['Due', fmtDate(l.dueDate)] : null,
    l.count ? ['Progress', `${l.paidCount} of ${l.count} paid`] : null,
  ].filter(Boolean);
  return h('div', { class: 'bloan', attrs: { role: 'listitem' } },
    h('dl', { class: 'brows', testid: `loan-${l.accountId}` },
      rows.map(([k, v, strong]) => h('div', { class: ['brow', strong ? 'brow-strong' : ''] }, h('dt', {}, k), h('dd', { class: 'num' }, v ?? ''))),
      status ? h('div', { class: 'brow' }, h('dt', {}, 'Status'), h('dd', {}, chip(status[0], { label: status[1] }))) : null),
    h('div', { class: 'bactions' },
      l.canPay ? btn(`Pay ${formatPHP(l.amountDue)}`, { variant: 'primary', size: 'lg', block: true, icon: 'lock', testid: `loan-pay-${l.accountId}`, onClick: pay }) : null,
      btn('See this loan', { variant: 'secondary', block: true, testid: `loan-open-${l.accountId}`, onClick: open })));
}

function LOANS(ctx, d) {
  return bcard(ctx, {
    body: h('div', { class: 'bloans', testid: 'loans' },
      bhead({ title: `You have ${d.loans.length} loans`, lead: 'Pay each loan on its own. Your payment goes to that loan’s plan.' }),
      h('p', { class: 'btext', testid: 'loans-total' }, `${formatPHP(d.totalRemaining)} left to pay on all loans`),
      h('div', { class: 'bactions', attrs: { role: 'list', 'aria-label': 'Your loans' } }, d.loans.map((l) => loanItem(ctx, l)))),
  });
}

export const V2_SCREENS = Object.freeze({ WELCOME, LOANS });
