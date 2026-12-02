// Guided tasks (V2, design §7.3, C10; plan Task 7): #/m/task/<id> for the five everyday jobs that
// Home's tiles open: Send a payment QR, Set up a payment plan, Check a payment, Find a borrower and
// Approve payment plans.
// Shared pattern: a focused page with a step bar, one question per step, Back / Next, Cancel back to
// Home, and "Open the full page". Flows call V1's actions only (no new rules); a role that may not
// do the task sees V1's reason (deniedHint, e.g. "Requires Supervisor"). ?account=<id> preselects
// the borrower.
// This file: register(), taskFrame() and the parts every flow shares (handed to each flow as `T`, so
// the flow files never import this one). One file per flow. Styles: styles/v2-tasks.css.

import { renderMbaLayout } from '../layout.js';
import { h, btn, icon, memo, notice, input, field, chip, emptyState, formatPHP, fmtDate } from '../../ui/kit.js';
import { deniedHint, ROLE_LABELS } from '../../core/permissions.js';
import { TASKS } from '../../core/home.js';
import { findPeople } from '../../core/tasks.js';
import { currentArrangement, arrangementProgress, LIVE_ARRANGEMENT } from '../../core/selectors.js';
import * as sendQr from './sendQr.js';
import * as setupPlan from './setupPlan.js';
import * as checkPayment from './checkPayment.js';
import * as findBorrower from './findBorrower.js';
import * as approvePlans from './approvePlans.js';

const FLOWS = Object.freeze({
  'send-qr': sendQr, 'setup-plan': setupPlan, 'check-payment': checkPayment, 'find-borrower': findBorrower, approve: approvePlans,
});
/** The guided task ids (the route /m/task/:id). */
export const TASK_IDS = Object.freeze(Object.keys(FLOWS));

/** "Open the full page" when a flow does not name one: the V1 page that does the same job. */
const FULL_PAGE = Object.freeze({
  'send-qr': '#/m/requests', 'setup-plan': '#/m/arrangements/new', 'check-payment': '#/m/transactions',
  'find-borrower': '#/m/accounts', approve: '#/m/arrangements',
});

export function register(router, ctx) {
  // Tasks start from Home, so Home stays lit in the menu.
  router.on('/m/task/:id', (params, query) => renderMbaLayout(ctx, renderTask(ctx, params.id, query || {}), 'home'));
}

function renderTask(ctx, id, query) {
  const flow = FLOWS[id];
  if (!flow) return notFound(id);
  const task = TASKS[id];
  if (task.action && !ctx.can(task.action)) return denied(ctx, task);
  return flow.render(ctx, query, helpers(ctx));
}

// ------------------------------------------------------------------------------------------------
// The frame

let focusQuestion = false;

/**
 * taskFrame(ctx, { id, title, steps, current, body, footer, fullHref?, final? }) → the task page:
 * crumbs, the title, "Open the full page", the step bar (task-step-<n>, n from 1), the step's card
 * and the footer: Cancel (task-cancel, "Back to Home" on a final step) and the flow's own buttons.
 */
export function taskFrame(ctx, { id, title, steps, current, body, footer = null, fullHref = null, final = false }) {
  if (focusQuestion) {
    focusQuestion = false;
    // A new step: move focus to its question, so a screen reader reads it and the page shows it.
    requestAnimationFrame(() => document.getElementById('task-q')?.focus());
  }
  const n = steps.length;
  const cur = Math.min(Math.max(1, current), n);
  const bar = h('ol', { class: 'task-steps', attrs: { 'aria-label': 'Steps' } }, steps.map((label, i) => {
    const k = i + 1;
    const st = k < cur ? 'done' : k === cur ? 'on' : 'todo';
    return h('li', { class: ['task-step', `is-${st}`], testid: `task-step-${k}`, attrs: { 'aria-current': st === 'on' ? 'step' : null } },
      h('span', { class: 'task-step-n', attrs: { 'aria-hidden': 'true' } }, st === 'done' ? icon('check', { size: 14 }) : String(k)),
      h('span', { class: 'task-step-label' }, st === 'done' ? h('span', { class: 'sr-only' }, 'Done: ') : null, label));
  }));
  const hasPrimary = Array.isArray(footer) ? footer.some((x) => x?.classList?.contains('btn-primary')) : !!footer?.classList?.contains('btn-primary');
  return h('div', { class: 'page page-task', testid: `task-${id}`, dataset: { step: cur } },
    h('header', { class: 'task-head' },
      crumbs(title),
      h('div', { class: 'task-title-row' },
        h('h1', { class: 'page-title task-title', testid: 'page-title', attrs: { tabindex: '-1' } }, title),
        h('a', { href: fullHref || FULL_PAGE[id] || '#/m/home', class: 'task-full', testid: 'task-open-full' }, 'Open the full page', icon('chevronRight', { size: 16 }))),
      h('p', { class: 'task-count' }, `Step ${cur} of ${n}`),
      bar),
    h('section', { class: 'card task-card', attrs: { 'aria-labelledby': 'task-q' } }, body),
    h('div', { class: 'task-foot' },
      h('a', {
        href: '#/m/home',
        class: ['btn', final && !hasPrimary ? 'btn-primary' : final ? 'btn-secondary' : 'btn-ghost', 'task-cancel'],
        testid: 'task-cancel',
      }, final ? 'Back to Home' : 'Cancel'),
      footer ? h('div', { class: 'task-foot-main' }, footer) : null));
}

const crumbs = (title) => h('nav', { class: 'crumbs', attrs: { 'aria-label': 'Breadcrumb' } },
  h('ol', {}, h('li', {}, h('a', { href: '#/m/home' }, 'Home')), h('li', {}, h('span', { attrs: { 'aria-current': 'page' } }, title))));

/** A role that may not do the task: V1's reason, and the way back. */
function denied(ctx, task) {
  const role = ROLE_LABELS[ctx.store.get().role] || ctx.store.get().role;
  return h('div', { class: 'page page-task', testid: `task-${task.id}`, dataset: { denied: '1' } },
    h('header', { class: 'task-head' }, crumbs(task.label),
      h('div', { class: 'task-title-row' }, h('h1', { class: 'page-title task-title', testid: 'page-title', attrs: { tabindex: '-1' } }, task.label))),
    h('section', { class: 'card task-card' },
      h('div', { class: 'task-body' },
        notice(`${task.label} is not part of the ${role} role. Switch “Viewing as” to a role that can, or go back to Home.`,
          { tone: 'warn', title: deniedHint(task.action), testid: 'task-denied', icon: 'lock' }))),
    h('div', { class: 'task-foot' }, h('a', { href: '#/m/home', class: 'btn btn-primary task-cancel', testid: 'task-cancel' }, 'Back to Home')));
}

function notFound(id) {
  return h('div', { class: 'page page-task' },
    h('header', { class: 'task-head' }, crumbs('Task not found'),
      h('div', { class: 'task-title-row' }, h('h1', { class: 'page-title task-title', testid: 'page-title', attrs: { tabindex: '-1' } }, 'Task not found'))),
    h('section', { class: 'card task-card' },
      emptyState(`There is no task called “${id}”. Home lists the tasks for your role.`, {
        title: 'Nothing here', action: h('a', { href: '#/m/home', class: 'btn btn-primary', testid: 'task-cancel' }, 'Back to Home'),
      })));
}

// ------------------------------------------------------------------------------------------------
// Shared parts (T)

/** The flow's memory: kept across re-renders, started fresh (from the route's query) on arrival. */
function taskState(ctx, id, fresh) {
  const ui = memo(`task.${id}`, fresh);
  if (ctx.entering) {
    for (const k of Object.keys(ui)) delete ui[k];
    Object.assign(ui, fresh());
    focusQuestion = false;
  }
  return ui;
}

/** Moves the flow to a step and re-renders; focus goes to the new step's question. */
function goStep(ctx, ui, step) {
  ui.step = step;
  focusQuestion = true;
  ctx.rerender();
}

/** A step: its one question (#task-q, focused on arrival), an optional plain hint, then the content. */
function stepBody(question, hint, ...content) {
  return h('div', { class: 'task-body' },
    h('h2', { class: 'task-q', id: 'task-q', attrs: { tabindex: '-1' } }, question),
    hint ? h('p', { class: 'task-hint' }, hint) : null,
    content);
}

const backBtn = (onClick) => btn('Back', { variant: 'secondary', icon: 'chevronLeft', testid: 'task-back', onClick });
const nextBtn = (onClick, { label = 'Next', disabled = false } = {}) => btn(label, { variant: 'primary', iconRight: 'chevronRight', testid: 'task-next', disabled, onClick });

/** A person in the results: name, "N loans", masked mobile and their creditors. */
function personItem(p, onPick) {
  const creditors = [...new Set(p.accounts.map((a) => a.creditorName))].join(', ');
  return h('li', {},
    h('button', { type: 'button', class: 'task-pick', testid: `task-person-${p.key}`, on: { click: () => onPick(p) } },
      h('span', { class: 'task-pick-main' },
        h('span', { class: 'task-pick-title' },
          h('strong', {}, p.name),
          p.accounts.length > 1 ? h('span', { class: 'task-loans' }, `${p.accounts.length} loans`) : null),
        h('span', { class: 'task-pick-sub' }, h('span', { class: 'num' }, p.maskedMobile), ` · ${creditors}`)),
      icon('chevronRight', { size: 20, cls: 'task-pick-go' })));
}

/**
 * Find the borrower (shared by four flows): a search box (task-search) and the people it finds
 * (task-person-<key>), drawn as you type. Enter picks the only match.
 */
function findStep(ctx, ui, { question = 'Who is the borrower?', hint = 'Search by name, MBA reference or the last 4 digits of their mobile.', onPick }) {
  const list = h('ul', { class: 'task-picks', attrs: { 'aria-label': 'People found' } });
  const status = h('p', { class: 'task-status', attrs: { role: 'status' } });
  const box = input({
    type: 'search', value: ui.q || '', testid: 'task-search',
    placeholder: 'e.g. Juan, MBA-REF-2026-004821 or 7310', attrs: { autocomplete: 'off', enterkeyhint: 'search' },
  });
  const draw = () => {
    const q = String(ui.q || '').trim();
    const people = findPeople(ctx.store.get(), q);
    list.replaceChildren(...people.map((p) => personItem(p, onPick)));
    status.textContent = q.length < 2 ? 'Type at least 2 letters, or 4 digits of a mobile number.'
      : !people.length ? 'No one matches. Try a first name, an MBA reference or the last 4 digits of their mobile.'
        : people.length >= 8 ? 'Showing the first 8 people. Type more to narrow it down.'
          : `${people.length} ${people.length === 1 ? 'person' : 'people'} found.`;
  };
  box.addEventListener('input', () => { ui.q = box.value; draw(); });
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const people = findPeople(ctx.store.get(), ui.q);
    if (people.length === 1) onPick(people[0]);
  });
  draw();
  return stepBody(question, hint, field({ label: 'Name, MBA reference or mobile number', control: box, cls: 'task-search-field' }), status, list);
}

/** What a loan shows wherever it is listed: creditor, reference, plan status and what is due now. */
function loanFacts(state, accountId) {
  const acc = state.accounts[accountId];
  const arr = currentArrangement(state, accountId);
  const p = arr ? arrangementProgress(state, arr.id) : null;
  const live = arr && LIVE_ARRANGEMENT.includes(arr.status);
  return {
    acc, arr,
    creditorName: state.creditors[acc.creditorId]?.name ?? '',
    status: arr ? chip(arr.status, { size: 'sm' }) : chip('none', { label: 'No payment plan', tone: 'neutral', size: 'sm' }),
    due: live && p?.next ? `${formatPHP(p.next.amount)} due ${fmtDate(p.next.dueDate)}` : null,
  };
}

/** The inside of a loan row: creditor and reference, then plan status and amount due. */
function loanLines(f) {
  return [
    h('span', { class: 'task-pick-main' },
      h('span', { class: 'task-pick-title' }, h('strong', {}, f.creditorName)),
      h('span', { class: 'task-pick-sub num' }, f.acc.ref)),
    h('span', { class: 'task-pick-side' }, f.status, f.due ? h('span', { class: 'task-pick-due num' }, f.due) : null),
  ];
}

/**
 * A loan to choose (a button). When it can't be chosen it is shown disabled, with the reason under
 * it (and `extra`, e.g. a link to the task that fixes it).
 */
function loanChoice(ctx, state, accountId, { testid, reason = null, extra = null, current = false, onPick }) {
  const f = loanFacts(state, accountId);
  const whyId = reason ? `${testid}-why` : null;
  return h('li', { class: ['task-option', { 'is-off': !!reason, 'is-current': current }] },
    h('button', {
      type: 'button', class: 'task-pick', testid, disabled: !!reason,
      attrs: { 'aria-describedby': whyId, 'aria-current': current ? 'true' : null },
      on: { click: () => { if (!reason) onPick(accountId); } },
    }, loanLines(f), reason ? null : icon('chevronRight', { size: 20, cls: 'task-pick-go' })),
    reason ? h('p', { class: 'task-why', id: whyId }, icon('lock', { size: 16 }), h('span', {}, reason), extra ? h('span', { class: 'task-why-extra' }, extra) : null) : null);
}

/** A loan as a link (Find a borrower: open its page). */
function loanLink(state, accountId, { testid }) {
  const f = loanFacts(state, accountId);
  return h('li', { class: 'task-option' },
    h('a', { href: `#/m/accounts/${accountId}`, class: 'task-pick', testid }, loanLines(f), icon('chevronRight', { size: 20, cls: 'task-pick-go' })));
}

function helpers(ctx) {
  return {
    frame: (opts) => taskFrame(ctx, opts),
    state: (id, fresh) => taskState(ctx, id, fresh),
    go: (ui, step) => goStep(ctx, ui, step),
    body: stepBody,
    back: backBtn,
    next: nextBtn,
    find: (ui, opts) => findStep(ctx, ui, opts),
    loanChoice: (state, accountId, opts) => loanChoice(ctx, state, accountId, opts),
    loanLink,
    loanFacts,
  };
}
