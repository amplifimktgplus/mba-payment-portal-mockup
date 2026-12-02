// Approve payment plans (V2, design §7.3; plan Task 7; permission arrangement.approve): a queue of
// the plans waiting for approval, oldest first, one at a time: the borrower, creditor, terms,
// schedule, agreement file and who drafted it. Approve (V1's approveArrangement) or Send back with a
// reason of at least 3 characters (rejectArrangement), then the next plan, until the queue is empty.
// "Skip for now" moves on without deciding. ?account=<id> opens that borrower's waiting plan first.

import { h, btn, permBtn, notice, textarea, field, dl, link, table, money, toast, formatPHP, fmtDate, fmtDateTime, humanize, borrowerName } from '../../ui/kit.js';
import { installmentsOf, attachmentsFor } from '../../core/selectors.js';
import { arrangementRef } from '../../core/format.js';
import { ROLE_LABELS } from '../../core/permissions.js';
import { openDocViewer } from '../docViewer.js';

export const STEPS = Object.freeze(['Review the plan', 'All done']);

/** The plans waiting for approval, oldest first. */
export function approvalQueue(state) {
  return Object.values(state.arrangements).filter((a) => a.status === 'pending_approval')
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
}

function fresh(state, query) {
  const queue = approvalQueue(state);
  const at = query.account ? queue.findIndex((a) => a.accountId === query.account) : -1;
  return { index: Math.max(0, at), reason: '', error: null, approved: 0, sentBack: 0 };
}

/** 'ag_3' → 'Bea R.'; 'agent' → 'Agent'. */
const who = (state, by) => state.agents?.[by]?.name || ROLE_LABELS[by] || humanize(by || '—');

export function render(ctx, query, T) {
  const state = ctx.store.get();
  const ui = T.state('approve', () => fresh(state, query));
  const queue = approvalQueue(state);
  const frame = (current, body, footer, extra = {}) => T.frame({ id: 'approve', title: 'Approve payment plans', steps: STEPS, current, body, footer, ...extra });

  if (!queue.length) {
    const done = [ui.approved ? `approved ${ui.approved}` : null, ui.sentBack ? `sent back ${ui.sentBack}` : null].filter(Boolean).join(' and ');
    return frame(2, h('div', { class: 'task-body' },
      h('div', { class: 'task-done', testid: 'approve-empty' },
        h('div', { class: 'task-done-text' },
          h('h2', { class: 'task-q', id: 'task-q', attrs: { tabindex: '-1' } }, 'No plans are waiting for approval'),
          h('p', {}, done ? `You ${done} in this visit. New plans appear here when an agent submits one.` : 'New plans appear here when an agent submits one.')))),
    null, { final: true });
  }

  if (ui.index >= queue.length) ui.index = 0;
  const a = queue[ui.index];
  const acc = state.accounts[a.accountId];
  const cr = state.creditors[acc?.creditorId];
  const insts = installmentsOf(state, a.id);
  const files = attachmentsFor(state, a.id);

  const reason = textarea({ testid: 'approve-reason', value: ui.reason, rows: 2, placeholder: 'e.g. Move the first due date to the 15th, after payday.' });
  reason.addEventListener('input', () => { ui.reason = reason.value; });
  const next = () => { ui.reason = ''; ui.error = null; T.go(ui, 1); };

  const approve = () => {
    const res = ctx.actions.approveArrangement(ctx.store, a.id);
    if (!res.ok) { ui.error = res.message; ctx.rerender(); return; }
    ui.approved += 1;
    toast(`Approved: ${borrowerName(acc)}’s payment plan is active. The borrower link and the first payment request are ready.`, { kind: 'ok', testid: 'task-toast' });
    next();
  };
  const sendBack = () => {
    const text = String(ui.reason || '').trim();
    if (text.length < 3) {
      ui.error = 'Write at least 3 characters, so the agent knows what to change.';
      ctx.rerender();
      requestAnimationFrame(() => document.querySelector('[data-testid="approve-reason"]')?.focus());
      return;
    }
    const res = ctx.actions.rejectArrangement(ctx.store, a.id, text);
    if (!res.ok) { ui.error = res.message; ctx.rerender(); return; }
    ui.sentBack += 1;
    toast(`Sent back to the agent as a draft, with your reason.`, { kind: 'ok', testid: 'task-toast' });
    next();
  };

  const fileList = files.length
    ? h('ul', { class: 'task-files' }, files.map((f) => h('li', {},
      h('button', { type: 'button', class: 'task-file-link', testid: `approve-file-${f.id}`, on: { click: () => openDocViewer(ctx, f.id) } }, f.filename))))
    : 'None attached';

  const item = h('div', { class: 'task-approve', testid: 'approve-item', dataset: { arrangement: a.id } },
    dl([
      ['Borrower', acc ? link(`${borrowerName(acc)} · ${acc.ref}`, `#/m/accounts/${acc.id}`, { testid: 'approve-borrower' }) : '—'],
      ['Creditor', cr?.name ?? '—'],
      ['Terms', h('span', { class: 'num' }, `${formatPHP(a.total)} in ${a.count} monthly installments`)],
      ['First due', h('span', { class: 'num' }, fmtDate(a.firstDue))],
      ['Drafted by', `${who(state, a.createdBy)} · ${fmtDateTime(a.createdAt)}`],
      ['Agreement file', fileList],
    ], { cols: 2, testid: 'approve-terms' }),
    h('details', { class: 'task-sched-more', attrs: { open: true } },
      h('summary', {}, `Schedule: ${insts.length} installments`),
      table({
        testid: 'approve-schedule', dense: true, pageSize: 60, caption: 'Installment schedule',
        rows: insts,
        columns: [
          { key: 'seq', label: '#', sortable: false, render: (r) => h('span', { class: 'num' }, String(r.seq)) },
          { key: 'dueDate', label: 'Due date', sortable: false, render: (r) => h('span', { class: 'num' }, fmtDate(r.dueDate)) },
          { key: 'amount', label: 'Amount', align: 'right', sortable: false, render: (r) => money(r.amount) },
        ],
      })),
    link(`Open ${arrangementRef(a.id)}`, `#/m/arrangements/${a.id}`, { testid: 'approve-open', cls: 'task-more-link' }));

  return frame(1, T.body(`Approve ${borrowerName(acc)}’s payment plan?`,
    `Plan ${ui.index + 1} of ${queue.length} waiting for approval, oldest first.`,
    item,
    field({ label: 'Reason, if you send it back', control: reason, hint: 'The agent sees it on the plan, which goes back to them as a draft.', cls: 'task-reason' }),
    ui.error ? notice(ui.error, { tone: 'danger', testid: 'approve-error' }) : null),
  [queue.length > 1 ? btn('Skip for now', { variant: 'ghost', testid: 'approve-skip', onClick: () => { ui.index = (ui.index + 1) % queue.length; next(); } }) : null,
    permBtn(ctx, 'arrangement.approve', 'Send back', { variant: 'secondary', icon: 'arrowLeft', testid: 'approve-sendback', onClick: sendBack }),
    permBtn(ctx, 'arrangement.approve', 'Approve', { variant: 'primary', icon: 'check', testid: 'approve-yes', onClick: approve })],
  { fullHref: `#/m/arrangements/${a.id}` });
}
