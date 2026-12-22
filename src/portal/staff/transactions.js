// Transactions (V4's staff side): every QR and payment the portal has saved, newest first. The rows hold no
// names. Opening one shows the whole record; the borrower's name appears only after a logged CRM look-up.

import { h, btn, icon, table, tabs, input, dl, modal, timeline, memo, notice, formatPHP, fmtDateTime } from '../../ui/kit.js';
import { DEMO_NOW } from '../../core/clock.js';
import * as act from './actions.js';
import { prefill } from './createQr.js';
import { ledger, recordOf, findRecords, TABS } from './ledger.js';
import { recordRows, statusChip } from './record.js';

const ui = () => memo('staff.tx', () => ({ tab: 'all', q: '' }));
export const clearSearch = () => Object.assign(ui(), { tab: 'all', q: '' });
const PAGE = 10;

/** What happened to one QR, newest first. */
function story(r) {
  const ev = [{ at: r.createdAt, title: 'QR created and sent', detail: `By ${r.agent}`, tone: 'info' }];
  if (r.openedAt) ev.push({ at: r.openedAt, title: 'Link opened', tone: 'info' });
  for (const t of r.tries) {
    if (t.status === 'failed') ev.push({ at: t.at, title: 'Payment failed', detail: `${t.method}, ${t.receipt}. The borrower can try again with the same QR.`, tone: 'danger' });
    else if (t.status === 'pending') ev.push({ at: t.at, title: 'Waiting for PayMongo to confirm', detail: `${t.method}, ${t.receipt}`, tone: 'warn' });
  }
  if (r.paidAt) ev.push({ at: r.paidAt, title: 'Paid, confirmed by PayMongo', detail: `${formatPHP(r.amount)} with ${r.method}`, tone: 'ok' });
  if (r.crmAt) ev.push({ at: r.crmAt, title: 'Recorded in MBA’s CRM', detail: 'The CRM updated the balance.', tone: 'ok' });
  if (r.status === 'expired') ev.push({ at: r.expiresAt, title: 'Expired without a payment', tone: 'neutral' });
  return ev.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

function openRecord(ctx, qr) {
  const showName = () => {
    act.showName(ctx.store, qr);
    m.setBody(body());
    m.el.querySelector('[data-testid="record-who"]').focus();
  };
  const body = () => {
    const s = ctx.store.get();
    const r = recordOf(s, qr);
    const { seen } = act.staffOf(s);
    const d = seen?.qr === qr ? act.crmDetails(s, seen.accountId) : null;
    return [
      h('div', { class: 'st-sum' }, h('strong', { class: 'num' }, formatPHP(r.amount)), statusChip(r.status)),
      h('section', { class: 'st-who', testid: 'record-who', attrs: { tabindex: '-1' } },
        d ? [
          dl([['Borrower', d.name], ['Mobile', d.mobile]], { testid: 'record-name' }),
          h('p', { class: 'st-small' }, 'From MBA’s CRM just now. Not saved here, and gone when you close this. The look-up is in the log under your name.'),
        ] : [
          h('p', {}, 'This record doesn’t say who the borrower is.'),
          btn('Look up the name in the CRM', { variant: 'secondary', icon: 'eye', testid: 'record-show-name', onClick: showName }),
        ]),
      h('section', {}, h('h3', { class: 'st-h3' }, 'The whole record'), dl(recordRows(r), { cols: 2, testid: 'record-fields' })),
      h('section', {}, h('h3', { class: 'st-h3' }, 'What happened'), timeline(story(r), { testid: 'record-story' })),
    ];
  };
  const rec = recordOf(ctx.store.get(), qr);
  const canRenew = !['paid', 'refunded', 'confirming', 'replaced'].includes(rec.status);
  const m = modal({
    title: h('span', { class: 'num' }, qr), testid: 'record', size: 'quick', initialFocus: '[data-testid="record-close"]',
    body, onClose: () => act.leavePage(ctx.store),
    actions: canRenew ? (api) => btn('Create a new QR', { variant: 'secondary', icon: 'qr', testid: 'record-renew', onClick: () => { api.close(); prefill(rec.ref); ctx.router.go('#/staff/qr'); } }) : null,
  });
  m.open();
}

export function transactionsPage(ctx) {
  const u = ui();
  const rows = ledger(ctx.store.get());
  const list = h('div', {});
  const draw = () => list.replaceChildren(table({
    testid: 'staff-tx', stateKey: 'staff.tx', pageSize: PAGE, caption: 'QRs and payments, newest first',
    initialSort: { key: 'createdAt', dir: 'desc' },
    rows: findRecords(rows, u),
    empty: u.q ? 'No record has this number. Names can’t be searched here, because the portal doesn’t have them.' : 'No records here yet.',
    rowTestid: (r) => `tx-${r.qr}`,
    onRowClick: (r) => openRecord(ctx, r.qr),
    columns: [
      { key: 'createdAt', label: 'Created', cls: 'st-c-when', render: (r) => [fmtDateTime(r.createdAt), r.createdAt > DEMO_NOW ? h('span', { class: 'st-new' }, 'New') : null] },
      { key: 'ref', label: 'CRM reference', cls: 'st-c-ref num' },
      { key: 'amount', label: 'Amount', align: 'right', cls: 'st-c-amt num', render: (r) => formatPHP(r.amount) },
      { key: 'status', label: 'Status', cls: 'st-c-status', render: (r) => statusChip(r.status) },
      { key: 'method', label: 'Paid with', cls: 'st-c-method' },
      { key: 'agent', label: 'Created by', cls: 'st-c-agent' },
      { key: 'crmAt', label: 'In the CRM', cls: 'st-c-crm', render: (r) => (r.crmAt ? h('span', { class: 'st-incrm' }, icon('check', { size: 16 }), 'Recorded') : null) },
      { key: 'open', label: 'Details', sortable: false, cls: 'st-c-open', render: (r) => btn('Open', { variant: 'secondary', size: 'sm', testid: `open-${r.qr}`, attrs: { 'aria-label': `Open ${r.qr}` }, onClick: () => openRecord(ctx, r.qr) }) },
    ],
  }));
  const refilter = () => { memo('table:staff.tx', () => ({})).page = 0; draw(); };
  const tabBar = () => tabs({
    label: 'Which records', testid: 'staff-tabs', active: u.tab,
    items: TABS.map(([id, label]) => ({ id, label, count: findRecords(rows, { tab: id }).length })),
    onChange: (id) => { u.tab = id; const next = tabBar(); bar.replaceChildren(next); next.querySelector('.is-on').focus(); refilter(); },
  });
  const bar = h('div', { class: 'st-tabs' }, tabBar());
  const search = h('label', { class: 'st-search' }, icon('search', { size: 18 }), h('span', { class: 'sr-only' }, 'Search'),
    input({ type: 'search', value: u.q, testid: 'staff-search', placeholder: 'Reference, QR, receipt or PayMongo number', attrs: { autocomplete: 'off', spellcheck: 'false' }, on: { input: (e) => { u.q = e.target.value; refilter(); } } }));
  draw();
  return h('section', { class: 'card st-list' },
    h('div', { class: 'st-tools' }, bar, search),
    list,
    h('div', { class: 'st-list-note' }, notice('If this list ever leaked, it would show reference numbers, amounts and dates. It would not show who the borrowers are, how to reach them, or who they owe.', { tone: 'ok', icon: 'shield' })));
}
