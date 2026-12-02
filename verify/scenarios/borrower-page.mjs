// borrower-page (V2 Task 8, design §7.4): the borrower page (V1's account page) has one main action,
// Send payment QR, which opens the guided task; everything else is under More actions, each item
// running V1's own handler or dialog with V1's permission rule (disabled, with the reason); and a
// card lists the person's other loans.
//   - #/m/accounts/ac_juan shows other-loans with other-loan-ac_juan_dl and other-loan-ac_juan_tc;
//     each shows creditor, plan status and amount due, and opens that loan.
//   - #/m/accounts/ac_maria has no other-loans.
//   - send-qr lands on task-send-qr at step 3 (Juan's plan can be sent).
//   - more-actions → action-hold opens V1's hold dialog (as Supervisor; as Agent it is locked with
//     "Requires Supervisor", as in V1). Escape closes the menu; Open as borrower opens the link.

const ITEMS = ['action-reassign', 'action-hold', 'action-escalate', 'action-dispute', 'action-offline-payment', 'action-revoke-link', 'action-open-as-borrower'];

export default async function borrowerPage(page, t) {
  const hash = () => page.evaluate(() => window.location.hash);

  // ---- Juan: other loans for this person ------------------------------------------------------
  await t.goto('#/m/accounts/ac_juan');
  await t.waitFor('account-detail');
  await t.waitFor('other-loans');
  t.assert((await t.text('[data-testid="other-loans"] .card-title')) === 'Other loans for this person (2)', `card title: ${await t.text('[data-testid="other-loans"] .card-title')}`);
  const rows = await page.$$eval('[data-testid^="other-loan-"]', (els) => els.map((e) => ({ id: e.dataset.testid, href: e.getAttribute('href'), text: e.textContent.replace(/\s+/g, ' ').trim() })));
  t.assert(JSON.stringify(rows.map((r) => r.id)) === JSON.stringify(['other-loan-ac_juan_dl', 'other-loan-ac_juan_tc']), `rows: ${JSON.stringify(rows.map((r) => r.id))}`);
  const dl = rows[0];
  t.assert(dl.href === '#/m/accounts/ac_juan_dl', `row link: ${dl.href}`);
  for (const want of ['Demo Lender (demo)', 'Active', '₱1,800.00']) t.assert(dl.text.includes(want), `Demo Lender row lacks "${want}": ${dl.text}`);
  t.assert(rows[1].text.includes('Telco Demo (demo)') && rows[1].text.includes('₱900.00'), `Telco row: ${rows[1].text}`);

  // ---- one main action; the V1 action bar is gone (its buttons moved into More actions) --------
  const primaries = await page.$$eval('.page-account .page-head .btn-primary', (els) => els.map((e) => e.dataset.testid));
  t.assert(JSON.stringify(primaries) === '["send-qr"]', `header primary buttons: ${JSON.stringify(primaries)}`);
  t.assert((await t.textOf('send-qr')) === 'Send payment QR', `send-qr label: ${await t.textOf('send-qr')}`);
  for (const old of ['account-actions', 'send-link', 'revoke-link', 'act-hold']) t.assert(!(await t.exists(old)), `${old} is still on the page`);
  await t.screenshot('borrower-page-juan-1440', { fullPage: true });

  // ---- More actions: every V1 action, with V1's permission rule (Agent) ------------------------
  t.assert((await page.$eval('[data-testid="more-actions"]', (b) => b.getAttribute('aria-expanded'))) === 'false', 'More actions starts closed');
  await t.click('more-actions');
  await t.waitFor('more-actions-menu');
  t.assert((await page.$eval('[data-testid="more-actions"]', (b) => b.getAttribute('aria-expanded'))) === 'true', 'More actions is open');
  for (const id of ITEMS) t.assert(await t.exists(id), `${id} missing from More actions`);
  const hold = await page.$eval('[data-testid="action-hold"]', (b) => ({ disabled: b.disabled, hint: b.dataset.hint }));
  t.assert(hold.disabled && hold.hint === 'Requires Supervisor', `as Agent, Put on hold: ${JSON.stringify(hold)}`);
  t.assert(!(await page.$eval('[data-testid="action-escalate"]', (b) => b.disabled)), 'an Agent may escalate');
  await t.screenshot('borrower-page-more-actions-1440');
  await page.keyboard.press('Escape');
  await t.settle();
  t.assert(!(await t.exists('more-actions-menu')), 'Escape closes More actions');
  t.assert(await page.evaluate(() => document.activeElement?.dataset.testid === 'more-actions'), 'focus returns to More actions');

  // ---- as Supervisor: Put on hold opens V1's hold dialog --------------------------------------
  await page.select('[data-testid="role-switcher"]', 'supervisor');
  await t.waitUntil(() => window.__MBA__.store.get().role === 'supervisor');
  await t.click('more-actions');
  await t.click('action-hold');
  await t.waitFor('hold-modal');
  t.assert(!(await t.exists('more-actions-menu')), 'choosing an item closes the menu');
  t.assert((await t.text('[data-testid="hold-modal"] .modal-title')) === 'Put the borrower on hold', 'V1\'s hold dialog');
  await t.click('hold-modal-close');
  t.assert(!(await t.exists('hold-modal')), 'the hold dialog closes');

  // ---- Send payment QR → the guided task at step 3 --------------------------------------------
  await t.click('send-qr');
  await t.waitUntil(() => window.location.hash === '#/m/task/send-qr?account=ac_juan');
  await t.waitFor('task-send-qr');
  t.assert((await page.$eval('.page-task', (n) => n.dataset.step)) === '3', 'send-qr opens the task at step 3');
  t.assert(await page.$eval('[data-testid="task-step-3"]', (li) => li.getAttribute('aria-current') === 'step'), 'step 3 is current');

  // ---- another loan's page lists the others -----------------------------------------------------
  await t.goto('#/m/accounts/ac_juan');
  await t.click('other-loan-ac_juan_dl');
  await t.waitUntil(() => window.location.hash === '#/m/accounts/ac_juan_dl');
  await t.waitFor('other-loans');
  const others = await page.$$eval('[data-testid^="other-loan-"]', (els) => els.map((e) => e.dataset.testid));
  t.assert(JSON.stringify(others) === JSON.stringify(['other-loan-ac_juan', 'other-loan-ac_juan_tc']), `Demo Lender's page lists ${others}`);

  // ---- Maria: one loan, no card ------------------------------------------------------------------
  await t.goto('#/m/accounts/ac_maria');
  await t.waitFor('account-detail');
  t.assert(!(await t.exists('other-loans')), 'Maria has one loan: no other-loans card');

  // ---- Open as borrower: a fresh visit to the loan's link --------------------------------------
  await t.click('more-actions');
  await t.click('action-open-as-borrower');
  const token = await t.state((s) => Object.values(s.tokens).find((x) => x.accountId === 'ac_maria' && x.status === 'active').token);
  await t.waitUntil((tok) => window.location.hash === `#/b/t/${tok}`, { arg: token });
  await t.waitFor('[data-screen="B1"]');
  t.log(`Juan: 2 other loans; Maria: none; send-qr → step 3; hold dialog as Supervisor; open as borrower → ${await hash()}`);
}
