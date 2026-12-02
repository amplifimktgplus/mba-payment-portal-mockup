// Check a payment (V2, design §7.3; plan Task 7; every role): 1 search by MBA-TXN or MBA-REQ number,
// name or mobile → 2 the answer in plain words (paid on … via …, still being confirmed, failed,
// refunded; a link sent or expired), with a link to the record. Each result already says it.

import { h, chip, dl, link, formatPHP, fmtDateTime, input, field, icon, borrowerName } from '../../ui/kit.js';
import { paymentLookup } from '../../core/tasks.js';

export const STEPS = Object.freeze(['Search', 'Answer']);

const fresh = (state, query) => ({ step: 1, q: query.q ? String(query.q) : '', pick: null });

function resultItem(r, onPick) {
  return h('li', {},
    h('button', { type: 'button', class: 'task-pick', testid: `check-result-${r.id}`, dataset: { kind: r.kind }, on: { click: () => onPick(r) } },
      h('span', { class: 'task-pick-main' },
        h('span', { class: 'task-pick-title num' }, h('strong', {}, r.label)),
        h('span', { class: 'task-pick-plain' }, r.plain)),
      icon('chevronRight', { size: 20, cls: 'task-pick-go' })));
}

export function render(ctx, query, T) {
  const state = ctx.store.get();
  const ui = T.state('check-payment', () => fresh(state, query));
  const picked = ui.pick ? paymentLookup(state, ui.pick)[0] : null; // read again: the answer follows the data
  const step = ui.step === 2 && picked?.id === ui.pick ? 2 : 1;
  const frame = (body, footer) => T.frame({
    id: 'check-payment', title: 'Check a payment', steps: STEPS, current: step, body, footer,
    fullHref: step === 2 ? picked.href : null,
  });

  if (step === 1) {
    const list = h('ul', { class: 'task-picks', attrs: { 'aria-label': 'Payments found' } });
    const status = h('p', { class: 'task-status', attrs: { role: 'status' } });
    const box = input({ type: 'search', value: ui.q, testid: 'task-search', placeholder: 'e.g. MBA-TXN-003933, Juan or 7310', attrs: { autocomplete: 'off', enterkeyhint: 'search' } });
    const onPick = (r) => { ui.pick = r.id; T.go(ui, 2); };
    const draw = () => {
      const q = ui.q.trim();
      const found = paymentLookup(ctx.store.get(), q);
      list.replaceChildren(...found.map((r) => resultItem(r, onPick)));
      status.textContent = q.length < 2 ? 'Type a payment or request number, a name, or 4 digits of a mobile number.'
        : !found.length ? 'Nothing matches. Check the number, or try the borrower’s name.'
          : found.length >= 8 ? 'Showing the 8 newest. Type more to narrow it down.'
            : `${found.length} found.`;
    };
    box.addEventListener('input', () => { ui.q = box.value; draw(); });
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const found = paymentLookup(ctx.store.get(), ui.q);
      if (found.length === 1) onPick(found[0]);
    });
    draw();
    return frame(T.body('Which payment do you want to check?', 'Search by MBA-TXN or MBA-REQ number, the borrower’s name or the last 4 digits of their mobile.',
      field({ label: 'Payment number, name or mobile', control: box, cls: 'task-search-field' }), status, list), null);
  }

  const rec = picked.kind === 'request' ? state.requests[picked.id] : state.attempts[picked.id];
  const acc = state.accounts[rec.accountId];
  const rows = [
    ['Borrower', acc ? link(`${borrowerName(acc)} · ${acc.ref}`, `#/m/accounts/${acc.id}`, { testid: 'check-borrower' }) : '—'],
    ['Amount', h('span', { class: 'num' }, formatPHP(rec.amount))],
    picked.kind === 'request'
      ? ['Installment', h('span', { class: 'num' }, `#${state.installments[rec.installmentId]?.seq ?? '—'}`)]
      : ['Method', rec.method || '—'],
    [picked.kind === 'request' ? 'Created' : 'Started', h('span', { class: 'num' }, fmtDateTime(rec.createdAt))],
    ['Status', chip(rec.status)],
  ];
  return frame(h('div', { class: 'task-body' },
    h('p', { class: 'task-kicker num' }, picked.id),
    h('h2', { class: 'task-q task-answer', id: 'task-q', testid: 'check-answer', attrs: { tabindex: '-1' } }, picked.plain),
    dl(rows, { cols: 2, testid: 'check-details' }),
    h('p', { class: 'task-hint' }, 'Status comes from PayMongo’s confirmation, never from the borrower’s screen.')),
  [T.back(() => { ui.pick = null; T.go(ui, 1); }),
    h('a', { href: picked.href, class: 'btn btn-primary', testid: 'check-open' }, h('span', { class: 'btn-label' }, 'Open the record'), icon('chevronRight', { size: 18 }))]);
}
