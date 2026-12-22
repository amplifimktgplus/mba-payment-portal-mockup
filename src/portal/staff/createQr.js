// Create QR (V4's staff side): look up a reference → check what the CRM says → create and send → the QR,
// shown once. The card beside it shows what the portal has saved at that moment, and what it never saves.

import { h, btn, icon, tag, dl, field, input, notice, modal, memo, qrSvg, formatPHP, fmtDate, fmtDateTime } from '../../ui/kit.js';
import { messagePreview } from '../../ui/messagePreview.js';
import * as act from './actions.js';
import { recordOf, NEVER } from './ledger.js';
import { recordRows } from './record.js';

const SAMPLES = [['MBA-REF-2026-004821', null], ['MBA-REF-2026-003156', null], ['MBA-REF-2026-002203', 'disputed']];
const WAY = { email: 'email', sms: 'text message' };
const ui = () => memo('staff.qr', () => ({ ref: '', error: null, channel: 'email', failed: null }));
/** Fills in a reference from Transactions. Not through the address, which would stay in the browser's history. */
export const prefill = (ref) => Object.assign(ui(), { ref, error: null, failed: null });

/** After a step the screen changes under the agent, so the page starts at the top and focus moves to the new heading. */
const focusOn = (testid) => requestAnimationFrame(() => {
  window.scrollTo(0, 0);
  document.querySelector(`[data-testid="${testid}"]`)?.focus({ preventScroll: true });
});

function refStep(ctx) {
  const u = ui();
  const ref = input({
    name: 'ref', value: u.ref, placeholder: 'MBA-REF-2026-000000', testid: 'staff-ref', cls: 'num st-ref',
    attrs: { autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters' },
    on: { input: (e) => { u.ref = e.target.value; } },
  });
  const look = () => {
    const r = act.lookUp(ctx.store, u.ref);
    u.error = r.ok ? null : r.message;
    u.failed = null;
    focusOn(r.ok ? 'crm-title' : 'staff-ref');
    ctx.rerender();
  };
  const form = h('form', { class: 'st-look', attrs: { novalidate: true } },
    field({ label: 'Reference number', control: ref, error: u.error, hint: 'From MBA’s CRM. Every look-up is logged under your name.' }),
    btn('Look up', { variant: 'primary', size: 'lg', type: 'submit', icon: 'search', testid: 'staff-look-up' }));
  form.addEventListener('submit', (e) => { e.preventDefault(); look(); });
  return h('section', { class: 'card st-card', testid: 'step-ref' }, form,
    h('div', { class: 'st-samples' },
      h('span', { class: 'st-small' }, 'Sample references for the demo'),
      h('div', { class: 'st-sample-row' }, SAMPLES.map(([v, note]) => h('button', {
        type: 'button', class: 'st-sample num', testid: `sample-${v.slice(-6)}`,
        on: { click: () => { u.ref = v; look(); } },
      }, v, note ? h('span', {}, note) : null)))));
}

function crmStep(ctx, accountId) {
  const u = ui();
  const d = act.crmDetails(ctx.store.get(), accountId);
  const channels = d.email ? ['email', 'sms'] : ['sms'];
  if (!channels.includes(u.channel)) u.channel = channels[0];
  const again = () => { act.leavePage(ctx.store); Object.assign(u, { error: null, failed: null }); focusOn('staff-ref'); };
  const create = () => {
    const r = act.createQr(ctx.store, u.channel);
    u.failed = r.ok ? null : r.message;
    if (r.ok) { u.ref = ''; focusOn('made-title'); }
    ctx.rerender();
  };
  return h('section', { class: 'card st-card', testid: 'step-crm' },
    h('header', { class: 'st-card-head' },
      h('div', {},
        h('h2', { class: 'st-h2', testid: 'crm-title', attrs: { tabindex: '-1' } }, 'Is this the right borrower?'),
        h('p', { class: 'st-small num' }, d.ref)),
      btn('Change', { variant: 'secondary', testid: 'staff-change', onClick: again })),
    h('div', { class: 'st-crm', testid: 'crm-details' },
      h('div', { class: 'st-crm-top' }, h('span', {}, 'From MBA’s CRM'), tag('On screen only, not saved', { tone: 'ok' })),
      dl([
        ['Borrower', d.name], ['Creditor', d.creditor], ['Mobile', d.mobile], ['Email', d.email ?? 'None on file'],
        d.amount ? ['Payment', `${d.seq} of ${d.count}`] : null,
        d.amount ? ['Due', [fmtDate(d.dueDate), d.overdue ? ' (overdue)' : '']] : null,
      ]),
      d.amount ? h('div', { class: 'st-amount' }, h('span', {}, 'Amount to pay'), h('strong', { class: 'num', testid: 'crm-amount' }, formatPHP(d.amount))) : null),
    d.block
      ? notice(d.block.text, { tone: 'warn', testid: 'crm-block' })
      : [
        h('fieldset', { class: 'st-ways' },
          h('legend', {}, 'How should the CRM send it?'),
          channels.map((c) => h('button', {
            type: 'button', class: ['st-way', { 'is-on': u.channel === c }], testid: `way-${c}`,
            attrs: { 'aria-pressed': u.channel === c ? 'true' : 'false' },
            on: { click: () => { u.channel = c; u.failed = null; ctx.rerender(); } },
          }, icon(c === 'email' ? 'mail' : 'phone', { size: 20 }),
          h('span', {}, h('b', {}, c === 'email' ? 'Email' : 'Text message'), h('span', {}, c === 'email' ? `QR and link to ${d.email}` : `Link only to ${d.mobile}`))))),
        u.failed ? notice(u.failed, { tone: 'warn', testid: 'create-failed' }) : null,
        btn('Create and send QR', { variant: 'primary', size: 'lg', block: true, iconRight: 'arrowRight', testid: 'staff-create', onClick: create }),
      ]);
}

function madeStep(ctx, made) {
  const s = ctx.store.get();
  const acc = s.accounts[made.accountId];
  const rec = recordOf(s, made.qr);
  const url = ctx.linkFor ? ctx.linkFor(made.token) : `https://pay.example/t/${made.token}`;
  const d = act.crmDetails(s, made.accountId);
  const toBorrower = () => {
    ctx.staff.comeBackTo('#/staff/transactions'); // so switching back shows the payment arriving
    if (made.channel === 'email') { ctx.router.go(`#/b/inbox?account=${acc.id}`); return; }
    modal({
      title: 'What the borrower gets', testid: 'sms-preview', size: 'sm',
      body: messagePreview(ctx, acc, 'sms', url),
      actions: (api) => btn('Open the link as the borrower', { variant: 'primary', testid: 'sms-open', onClick: () => { api.close(); ctx.router.go(`#/b/t/${made.token}`); } }),
    }).open();
  };
  return h('section', { class: 'card st-card', testid: 'step-made' },
    h('div', { class: 'st-made' },
      h('div', { class: 'st-qr' }, qrSvg(url, 216, { testid: 'staff-qr-code' })),
      h('div', { class: 'st-made-text' },
        h('span', { class: 'st-done' }, icon('check', { size: 18 }), 'Sent'),
        h('h2', { class: 'st-h2', testid: 'made-title', attrs: { tabindex: '-1' } }, `QR for ${formatPHP(rec.amount)}`),
        h('p', {}, `MBA’s CRM is sending it by ${WAY[made.channel]} to ${made.channel === 'email' ? d.email : d.mobile}. It works until ${fmtDate(rec.expiresAt)}.`),
        h('p', { class: 'st-url num', testid: 'staff-link' }, url))),
    notice('This QR is shown once. The portal keeps only a scrambled copy of its code, so nobody can open it again from here. If the borrower loses it, create a new one.', { tone: 'info' }),
    h('div', { class: 'st-actions' },
      btn('See what the borrower gets', { variant: 'primary', size: 'lg', iconRight: 'arrowRight', testid: 'staff-see', onClick: toBorrower }),
      btn('Create another', { variant: 'secondary', size: 'lg', testid: 'staff-another', onClick: () => { act.leavePage(ctx.store); focusOn('staff-ref'); } })),
    h('p', { class: 'st-small' }, 'Demo: a phone that scans this opens its own copy of the demo. To watch the payment arrive in Transactions, continue on this screen.'));
}

/** Presenter's aid: what is in the portal's database right now. */
function savedCard(ctx, st) {
  const s = ctx.store.get();
  const line = st.log[st.log.length - 1];
  const rec = st.made ? recordOf(s, st.made.qr) : null;
  return h('aside', { class: 'card st-card st-saved', testid: 'saved-card', attrs: { 'aria-labelledby': 'st-saved-t' } },
    h('div', { class: 'st-saved-top' },
      h('span', { class: 'st-mark' }, icon('shield', { size: 22 })),
      h('div', {}, h('h2', { class: 'st-h2', id: 'st-saved-t' }, 'Saved by the portal'), h('p', { class: 'st-small' }, 'Shown for the demo. Agents won’t see this card.'))),
    rec ? [h('p', { class: 'st-saved-what' }, 'One payment record, and the look-up in a log'), dl(recordRows(rec), { cols: 2, testid: 'saved-record' })]
      : line ? [h('p', { class: 'st-saved-what' }, 'A line in the look-up log'), dl([
        ['Agent', s.agents[line.agentId].name], ['Time', fmtDateTime(line.at)],
        ['Reference', h('span', { class: 'num' }, line.ref)], ['Result', line.found ? 'Found' : 'No match'],
      ], { cols: 2, testid: 'saved-log' })]
        : h('p', { class: 'st-saved-none', testid: 'saved-none' }, 'Nothing yet. A look-up saves one line in a log. Creating a QR saves one payment record.'),
    h('div', { class: 'st-never' },
      h('h3', {}, 'Never saved'),
      h('ul', {}, NEVER.map((x) => h('li', {}, icon('x', { size: 14 }), x)))));
}

export function createPage(ctx) {
  const st = act.staffOf(ctx.store.get());
  return h('div', { class: 'st-grid' },
    h('div', { class: 'st-main' }, st.made ? madeStep(ctx, st.made) : st.find ? crmStep(ctx, st.find.accountId) : refStep(ctx)),
    savedCard(ctx, st));
}
