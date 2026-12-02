// Find a borrower (V2, design §7.3; plan Task 7; every role): 1 search by name, MBA reference or
// mobile, results grouped by person with a "3 loans" chip → the borrower page. A person with several
// loans first chooses which loan's page to open (2). ?account=<id> starts at that person's loans.

import { h } from '../../ui/kit.js';
import { personOf } from '../../core/tasks.js';
import { borrowerName } from '../../core/format.js';

export const STEPS = Object.freeze(['Find the borrower', 'Choose the loan']);

function fresh(state, query) {
  const acc = query.account ? state.accounts[query.account] : null;
  return acc ? { step: 2, q: borrowerName(acc), personId: acc.id } : { step: 1, q: '', personId: null };
}

export function render(ctx, query, T) {
  const state = ctx.store.get();
  const ui = T.state('find-borrower', () => fresh(state, query));
  const person = ui.personId ? personOf(state, ui.personId) : null;
  const step = ui.step === 2 && person ? 2 : 1;
  const frame = (body, footer) => T.frame({ id: 'find-borrower', title: 'Find a borrower', steps: STEPS, current: step, body, footer });

  if (step === 1) {
    return frame(T.find(ui, {
      onPick: (p) => {
        if (p.accounts.length === 1) { ctx.router.go(`#/m/accounts/${p.accounts[0].accountId}`); return; }
        ui.personId = p.accounts[0].accountId;
        T.go(ui, 2);
      },
    }), null);
  }

  return frame(T.body(`Which of ${person.name}’s ${person.accounts.length} loans do you want to open?`,
    'Each loan has its own creditor, payment plan and history.',
    h('ul', { class: 'task-options' }, person.accounts.map((a) => T.loanLink(state, a.accountId, { testid: `task-loan-${a.accountId}` })))),
  [T.back(() => { ui.personId = null; T.go(ui, 1); })]);
}
