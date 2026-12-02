// Set up a payment plan (V2, design §7.3; plan Task 7; permission arrangement.draft):
//   1 find the borrower, and which loan when they have several (a loan that can't take a new plan
//   shows why) → 2 terms: total, installments and first due date, with a live schedule
//   (previewSchedule; V1's guard: never more than is owed) → 3 the agreement file (optional; V1's
//   upload keeps the name and size only) → 4 submit (V1's create path: createArrangement, then
//   submitArrangement if that left a draft, then addAttachment) → 5 done: what happens next.
// ?account=<id> opens at step 2 when that loan can take a plan, otherwise at step 1 with its loans.

import { h, btn, permBtn, notice, input, field, dl, qtag, link, icon, toast, table, money, formatPHP, fmtDate, borrowerName } from '../../ui/kit.js';
import { personOf, newPlanReason } from '../../core/tasks.js';
import { accountBalance, installmentPlan } from '../../core/selectors.js';
import { arrangementRef, fmtSize } from '../../core/format.js';
import { parsePesos } from '../../core/money.js';
import { DEMO_TODAY, addDays } from '../../core/clock.js';
import { ROLE_LABELS } from '../../core/permissions.js';

export const STEPS = Object.freeze(['Find the borrower', 'Terms', 'Agreement file', 'Submit', 'Done']);

/** 880000 → '8800.00' (what V1's form prefills). */
const pesosInput = (c) => (Number.isFinite(c) && c > 0 ? (c / 100).toFixed(2) : '');
/** V1's prefill: the current balance (or the placed balance when nothing is owed yet). */
function prefill(state, accountId) {
  const bal = accountBalance(state, accountId);
  return pesosInput(bal.current > 0 ? bal.current : state.accounts[accountId].placedBalance);
}

function fresh(state, query) {
  const base = { step: 1, q: '', personId: null, accountId: null, total: '', count: '6', firstDue: addDays(DEMO_TODAY, 14), file: null, error: null, result: null };
  const acc = query.account ? state.accounts[query.account] : null;
  if (!acc) return base;
  const can = newPlanReason(state, acc.id) === null;
  return { ...base, q: borrowerName(acc), personId: acc.id, accountId: can ? acc.id : null, total: can ? prefill(state, acc.id) : '', step: can ? 2 : 1 };
}

const termsOf = (ui) => ({ total: parsePesos(ui.total), count: Number.parseInt(ui.count, 10), firstDue: ui.firstDue });

/** The first problem with the terms, in plain words (V1's rules), or null. */
function termsProblem(t, owed) {
  if (!Number.isInteger(t.total) || t.total <= 0) return 'Enter a total greater than zero.';
  if (t.total > owed) return `The total can't be more than the ${formatPHP(owed)} owed on this loan.`;
  if (!Number.isInteger(t.count) || t.count < 1 || t.count > 60) return 'Choose between 1 and 60 installments.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.firstDue || '') || t.firstDue < DEMO_TODAY) return `The first due date must be ${fmtDate(DEMO_TODAY)} or later.`;
  return null;
}

/** V1's refusal from createArrangement, in plain words. */
function plainError(res, owed) {
  switch (res.error) {
    case 'over_balance': return `The total can't be more than the ${formatPHP(owed)} owed on this loan.`;
    case 'closed': return 'This loan is closed, so it can’t take a new payment plan.';
    case 'paused': return 'The borrower disputes this debt. Collection is paused until a supervisor resolves it.';
    case 'exists': return 'This loan already has a payment plan in progress. Change it from the plan’s own page instead.';
    case 'bad_total': return 'Enter a total greater than zero.';
    case 'bad_count': return 'Choose between 1 and 60 installments.';
    case 'bad_first_due': return 'The first due date must be today or later.';
    default: return res.message || 'That did not work.';
  }
}

/** '4 × ₱2,200.00' or '3 × ₱2,933.33 and a last one of ₱2,933.34'. */
function shapeText(sched) {
  const p = installmentPlan(sched);
  return p.shape === 'equal' ? `${p.n} × ${formatPHP(p.per)}` : `${p.n - 1} × ${formatPHP(p.per)} and a last one of ${formatPHP(p.last)}`;
}

function schedulePreview(ctx, t, owed) {
  const problem = termsProblem(t, owed);
  const sched = problem ? [] : ctx.actions.previewSchedule(t);
  if (!sched.length) {
    return h('div', { class: 'task-sched is-empty', testid: 'plan-schedule' },
      h('p', { class: 'task-hint' }, problem || 'Enter the terms to see the schedule.'));
  }
  return h('div', { class: 'task-sched', testid: 'plan-schedule' },
    h('p', { class: 'task-sched-sum' }, h('strong', { class: 'num' }, shapeText(sched)), ' monthly, from ', h('span', { class: 'num' }, fmtDate(sched[0].dueDate))),
    table({
      testid: 'plan-schedule-table', dense: true, pageSize: 60, caption: 'Schedule',
      rows: sched,
      columns: [
        { key: 'seq', label: '#', sortable: false, render: (r) => h('span', { class: 'num' }, String(r.seq)) },
        { key: 'dueDate', label: 'Due date', sortable: false, render: (r) => h('span', { class: 'num' }, fmtDate(r.dueDate)) },
        { key: 'amount', label: 'Amount', align: 'right', sortable: false, render: (r) => money(r.amount) },
      ],
    }));
}

export function render(ctx, query, T) {
  const state = ctx.store.get();
  const role = state.role;
  const ui = T.state('setup-plan', () => fresh(state, query));
  const person = ui.personId ? personOf(state, ui.personId) : null;
  const acc = ui.accountId ? state.accounts[ui.accountId] : null;
  let step = ui.step;
  if (step > 1 && step < 5 && !acc) step = 1;
  if (step === 5 && !ui.result) step = acc ? 4 : 1;
  const frame = (body, footer, extra = {}) => T.frame({
    id: 'setup-plan', title: 'Set up a payment plan', steps: STEPS, current: step, body, footer,
    fullHref: acc ? `#/m/arrangements/new?account=${acc.id}` : null, ...extra,
  });
  const pickLoan = (id) => {
    ui.accountId = id;
    ui.total = prefill(ctx.store.get(), id);
    ui.error = null;
    T.go(ui, 2);
  };

  // 1 · Find the borrower (and which loan)
  if (step === 1) {
    if (!person) {
      return frame(T.find(ui, {
        onPick: (p) => {
          ui.personId = p.accounts[0].accountId;
          if (p.accounts.length === 1 && newPlanReason(ctx.store.get(), p.accounts[0].accountId) === null) pickLoan(p.accounts[0].accountId);
          else T.go(ui, 1); // same step, now asking which loan
        },
      }), null);
    }
    const options = person.accounts.map((a) => {
      const reason = newPlanReason(state, a.accountId);
      const f = T.loanFacts(state, a.accountId);
      return T.loanChoice(state, a.accountId, {
        testid: `task-loan-${a.accountId}`,
        reason,
        extra: reason && f.arr && ['draft', 'pending_approval', 'active', 'partially_paid'].includes(f.arr.status)
          ? link('Open the plan', `#/m/arrangements/${f.arr.id}`, { testid: `task-loan-plan-${a.accountId}` }) : null,
        onPick: pickLoan,
      });
    });
    const many = person.accounts.length > 1;
    return frame(T.body(many ? `Which of ${person.name}’s ${person.accounts.length} loans is this plan for?` : `Set up a plan for ${person.name}?`,
      'A loan can take a new plan when it has none in progress and is not disputed or closed.',
      h('ul', { class: 'task-options' }, options)),
    [T.back(() => { ui.personId = null; T.go(ui, 1); })]);
  }

  const bal = accountBalance(state, acc.id);
  const owed = bal.current;
  const cr = state.creditors[acc.creditorId];
  const t = termsOf(ui);

  // 2 · Terms
  if (step === 2) {
    const slot = h('div', { class: 'task-sched-slot' }, schedulePreview(ctx, t, owed));
    const redraw = () => slot.replaceChildren(schedulePreview(ctx, termsOf(ui), owed));
    const bind = (key) => ({ input: (e) => { ui[key] = e.target.value; ui.error = null; redraw(); }, change: (e) => { ui[key] = e.target.value; redraw(); } });
    const total = input({ testid: 'plan-total', value: ui.total, placeholder: '0.00', attrs: { inputmode: 'decimal', autocomplete: 'off' }, on: bind('total') });
    const count = input({ type: 'number', testid: 'plan-count', value: ui.count, attrs: { min: 1, max: 60, step: 1, inputmode: 'numeric' }, on: bind('count') });
    const due = input({ type: 'date', testid: 'plan-first-due', value: ui.firstDue, attrs: { min: DEMO_TODAY }, on: bind('firstDue') });
    return frame(T.body('What did you agree with the borrower?',
      `${borrowerName(acc)} · ${cr?.name ?? ''} · ${acc.ref}. Equal monthly installments; the last one takes any centavo rounding.`,
      h('div', { class: 'task-fields' },
        field({ label: 'Total to collect (₱)', control: total, required: true, hint: `Owed now: ${formatPHP(owed)}` }),
        field({ label: 'Number of installments', control: count, required: true, hint: '1 to 60, monthly' }),
        field({ label: 'First due date', control: due, required: true, hint: `Today is ${fmtDate(DEMO_TODAY)}` })),
      slot,
      ui.error ? notice(ui.error, { tone: 'danger', title: 'Check the terms', testid: 'plan-error' }) : null),
    [T.back(() => { ui.accountId = null; T.go(ui, 1); }),
      T.next(() => {
        const problem = termsProblem(termsOf(ui), owed);
        if (problem) { ui.error = problem; ctx.rerender(); return; }
        ui.error = null;
        T.go(ui, 3);
      })]);
  }

  // 3 · Agreement file (optional)
  if (step === 3) {
    const picker = h('input', {
      type: 'file', class: 'sr-only', testid: 'plan-file', attrs: { 'aria-label': 'Choose the signed agreement file', tabindex: '-1' },
      on: {
        change: (e) => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          ui.file = { filename: f.name, size: f.size };
          ctx.rerender();
        },
      },
    });
    return frame(T.body('Do you have the signed agreement?',
      h('span', {}, 'Optional: attach it now, or later from the payment plan’s page. The demo keeps only the file name and size. ', qtag('Q-08')),
      h('div', { class: 'task-file' },
        btn(ui.file ? 'Choose another file' : 'Choose a file', { variant: 'secondary', icon: 'upload', testid: 'plan-file-choose', onClick: () => picker.click() }),
        picker,
        ui.file
          ? h('span', { class: 'task-file-name', testid: 'plan-file-name' }, icon('file', { size: 18 }), h('span', {}, ui.file.filename), h('span', { class: 'task-hint num' }, fmtSize(ui.file.size)),
            btn('Remove', { variant: 'ghost', size: 'sm', testid: 'plan-file-remove', onClick: () => { ui.file = null; ctx.rerender(); } }))
          : h('span', { class: 'task-hint' }, 'No file chosen.'))),
    [T.back(() => T.go(ui, 2)), T.next(() => T.go(ui, 4), { label: ui.file ? 'Next' : 'Next, without a file' })]);
  }

  // 4 · Submit
  if (step === 4) {
    const sched = ctx.actions.previewSchedule(t);
    const agent = role === 'agent';
    const submit = () => {
      const res = ctx.actions.createArrangement(ctx.store, acc.id, termsOf(ui));
      if (!res.ok) { ui.error = plainError(res, owed); ctx.rerender(); return; }
      let status = res.status;
      // V1's create path: an Agent's plan is submitted on create; a draft would be submitted here.
      if (status === 'draft' && ctx.actions.submitArrangement(ctx.store, res.arrangementId).ok) status = 'pending_approval';
      let file = null;
      if (ui.file) {
        const up = ctx.actions.addAttachment(ctx.store, res.arrangementId, ui.file);
        file = up.ok ? { name: ui.file.filename, version: up.version } : { error: up.message };
      }
      ui.result = { arrangementId: res.arrangementId, accountId: acc.id, status, file };
      ui.error = null;
      toast(status === 'pending_approval' ? 'Payment plan sent to a supervisor for approval.' : 'Payment plan active. The borrower link and the first payment request are ready.', { kind: 'ok', testid: 'task-toast' });
      T.go(ui, 5);
    };
    return frame(T.body(agent ? 'Send it for approval?' : 'Set it up now?',
      agent ? 'A supervisor approves it before the borrower can pay.'
        : `As ${ROLE_LABELS[role]}, the plan is active as soon as you set it up: the borrower link and the first payment request are created.`,
      dl([
        ['Borrower', `${borrowerName(acc)} · ${acc.ref}`],
        ['Creditor', cr?.name ?? '—'],
        ['Total', h('span', { class: 'num' }, formatPHP(t.total))],
        ['Installments', h('span', { class: 'num' }, sched.length ? `${shapeText(sched)}, monthly` : '—')],
        ['First due', h('span', { class: 'num' }, fmtDate(t.firstDue))],
        ['Agreement file', ui.file ? ui.file.filename : 'None yet'],
      ], { cols: 2, testid: 'plan-summary' }),
      ui.error ? notice(ui.error, { tone: 'danger', title: 'Not set up', testid: 'plan-error' }) : null),
    [T.back(() => { ui.error = null; T.go(ui, 3); }),
      permBtn(ctx, 'arrangement.draft', agent ? 'Submit for approval' : 'Set up the payment plan', { variant: 'primary', icon: 'check', testid: 'plan-submit', onClick: submit })]);
  }

  // 5 · Done
  const r = ui.result;
  const pending = r.status === 'pending_approval';
  return frame(h('div', { class: 'task-body' },
    h('div', { class: 'task-done', testid: 'plan-done', dataset: { status: r.status } },
      h('span', { class: 'task-done-icon' }, icon('check', { size: 22 })),
      h('div', { class: 'task-done-text' },
        h('h2', { class: 'task-q', id: 'task-q', attrs: { tabindex: '-1' } }, pending ? 'Sent for approval' : 'The payment plan is active'),
        h('p', {}, pending ? 'A supervisor approves it; then send the QR.' : 'The borrower link and the first payment request are ready. Next: send the QR.'),
        h('p', {}, 'Payment plan ', link(arrangementRef(r.arrangementId), `#/m/arrangements/${r.arrangementId}`, { testid: 'plan-open', cls: 'num' }),
          r.file?.name ? ` · agreement file ${r.file.name} attached (version ${r.file.version})` : ''),
        r.file?.error ? notice(`The plan was set up, but the file was not attached: ${r.file.error}`, { tone: 'warn' }) : null))),
  pending
    ? [btn('Set up another', { variant: 'secondary', icon: 'plus', testid: 'task-again', onClick: () => { Object.assign(ui, fresh(ctx.store.get(), {})); T.go(ui, 1); } })]
    : [h('a', { href: `#/m/task/send-qr?account=${r.accountId}`, class: 'btn btn-primary', testid: 'plan-send-qr' }, icon('qr', { size: 18 }), h('span', { class: 'btn-label' }, 'Send the payment QR'))],
  { final: true });
}
