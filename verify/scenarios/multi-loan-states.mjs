// multi-loan-states (review fixes R1–R3 of 2026-12-03; design §8.1, §8.3): Juan, three loans, driven
// by clicks.
//   - R2, Demo tools on Auto (the default): pay Sample Bank with outcome Pending → B6 → All my loans →
//     Pay on Demo Lender. Sample Bank's payment confirms on its own (about 8 s after it started) while
//     Demo Lender's checkout (B4) is open: the checkout stays (it used to turn into Sample Bank's
//     confirmation). Paying it shows Demo Lender's confirmation.
//   - R3: back on the dashboard, Sample Bank (next due 5 Jan) and Demo Lender (next due 12 Jan) show
//     "Paid for this month" with their amount, date and progress and no Pay; Telco Demo (18 Dec) still
//     offers Pay; nearest due first. Tapping Sample Bank opens its plan (B3), where Pay now still works.
//   - R1: Telco Demo paid off (3 × ₱900: from its card, then twice from its plan) ends on B9 with "All
//     my loans" (b9-loans), also after a reload; its card then says "Paid in full". MBA marks Demo
//     Lender disputed: its card says "Under review" and opens B11 with "All my loans" (b11-loans), also
//     after a reload and after reopening the link from the inbox.
//   - One loan stays as in V1: Rosa's B11 and Ana's B9 have no All my loans.
// MBA's dispute is made through the core action the MBA view uses (markDisputed), as Agent.

import { openHero, screenSel, verifyFromB1 } from './borrower-happyPath.mjs';
import { codeToWelcome, payOnB4 } from './multi-loan.mjs';

const JUAN_LINK = '#/b/t/hT7qPz2KmW9vXc4RbN8sLd';

async function reload(page, t) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.appReady === '1');
  await t.settle();
}

export default async function multiLoanStates(page, t) {
  // ---------------------------------------------------------------- R2 · Auto: another loan's payment
  t.assert((await t.state((s) => s.demo.pendingDelay)) === 'auto', 'Demo tools start on Auto');
  await openHero(t, 'juan');
  await codeToWelcome(page, t);
  await t.click('welcome-primary'); // Settle payment · ₱2,500.00
  await t.waitFor(screenSel('B4'));
  await payOnB4(t, 'pending');
  await t.waitFor(screenSel('B6'), { timeout: 6000 });
  const sbId = await t.state((s) => Object.values(s.attempts).find((a) => a.accountId === 'ac_juan' && a.status === 'pending')?.id);
  t.assert(/^MBA-TXN-/.test(sbId || ''), `Sample Bank's pending payment: ${sbId}`);
  await t.click('b6-loans');
  await t.waitFor(screenSel('LOANS'));
  await t.click('loan-pay-ac_juan_dl');
  await t.waitFor(screenSel('B4'));
  t.assert((await t.textOf('checkout-amount')) === '₱1,800.00', `Demo Lender B4 amount: ${await t.textOf('checkout-amount')}`);
  await t.waitUntil((id) => window.__MBA__.store.get().attempts[id]?.status === 'paid', { timeout: 15000, arg: sbId });
  await t.settle();
  const onScreen = await t.state((s) => ({ loanId: s.borrower.loanId, override: s.borrower.screenOverride }));
  t.assert(await t.exists(screenSel('B4')), `Demo Lender's checkout must stay open when Sample Bank's payment confirms: now ${await t.text('[data-screen] [data-testid="b-title"]')} ${JSON.stringify(onScreen)}`);
  t.assert((await t.textOf('checkout-amount')) === '₱1,800.00', `B4 amount after Sample Bank confirmed: ${await t.textOf('checkout-amount')}`);
  t.assert((await t.textOf('payee')).includes('Demo Lender (demo)'), `B4 payee after Sample Bank confirmed: ${await t.textOf('payee')}`);
  t.assert(onScreen.loanId === 'ac_juan_dl' && onScreen.override === 'B4', `the borrower is still on Demo Lender's checkout: ${JSON.stringify(onScreen)}`);
  await payOnB4(t, 'success');
  await t.waitFor(screenSel('B8'), { timeout: 6000 });
  const b8 = await t.text('[data-screen]');
  t.assert(b8.includes('₱1,800.00') && b8.includes('Demo Lender (demo)') && !b8.includes('Sample Bank'), `B8 is Demo Lender's: ${b8.slice(0, 240)}`);
  t.log(`Auto: ${sbId} (Sample Bank) confirmed on its own while Demo Lender's checkout was open; the checkout stayed, then Demo Lender's own confirmation`);

  // ---------------------------------------------------------------- R3 · paid for this month
  await t.click('b8-dashboard');
  await t.waitFor(screenSel('LOANS'));
  const order = await page.$$eval('[data-testid^="loan-ac_"]', (els) => els.map((e) => e.dataset.testid.slice('loan-'.length)));
  t.assert(order.join() === 'ac_juan_tc,ac_juan,ac_juan_dl', `nearest due first (18 Dec, 5 Jan, 12 Jan): ${order}`);
  const cards = { ac_juan: ['Sample Bank (demo)', '₱2,500.00', 'Due 5 Jan', '3 of 6 paid'], ac_juan_dl: ['Demo Lender (demo)', '₱1,800.00', 'Due 12 Jan', '1 of 4 paid'] };
  for (const [id, want] of Object.entries(cards)) {
    const card = await t.textOf(`loan-${id}`);
    for (const w of want) t.assert(card.includes(w), `${id}'s card is missing "${w}": ${card}`);
    t.assert((await t.textOf(`loan-status-${id}`)) === 'Paid for this month', `${id}'s chip: ${await t.textOf(`loan-status-${id}`)}`);
    t.assert(!(await t.exists(`loan-pay-${id}`)), `${id}, paid for this month, must not offer Pay on its card`);
  }
  t.assert(await t.exists('loan-pay-ac_juan_tc'), 'Telco Demo (due 18 Dec) still offers Pay');
  t.assert((await t.textOf('loans-total')) === '₱15,600.00 left to pay on all loans', `loans-total: ${await t.textOf('loans-total')}`);
  await t.screenshot('multi-loan-states-paid-1440', { fullPage: true });
  await t.click('loan-open-ac_juan');
  await t.waitFor(screenSel('B3'));
  t.assert((await t.textOf('amount-due-value')) === '₱2,500.00', `Sample Bank's plan: ${await t.textOf('amount-due-value')}`);
  t.assert(await page.$eval('[data-testid="pay-now"]', (b) => !b.disabled), 'Sample Bank\'s plan still offers Pay now');
  await t.click('pay-now');
  await t.waitFor(screenSel('B4'));
  t.assert((await t.textOf('checkout-amount')) === '₱2,500.00', `Sample Bank B4 amount: ${await t.textOf('checkout-amount')}`);
  await t.click('checkout-cancel');
  await t.waitFor(screenSel('B3'));
  await t.click('b3-loans');
  await t.waitFor(screenSel('LOANS'));
  t.log('dashboard: Sample Bank and Demo Lender "Paid for this month" (no Pay), Telco Demo Pay; Sample Bank\'s plan still pays');

  // ---------------------------------------------------------------- R1 · B9: Telco Demo paid off
  await t.click('loan-pay-ac_juan_tc'); // installment 1 of 3, from the card
  await t.waitFor(screenSel('B4'));
  await payOnB4(t, 'success');
  await t.waitFor(screenSel('B8'), { timeout: 6000 });
  await t.click('b8-dashboard');
  await t.waitFor(screenSel('LOANS'));
  t.assert((await t.textOf('loan-status-ac_juan_tc')) === 'Paid for this month', `Telco after 1 of 3: ${await t.textOf('loan-ac_juan_tc')}`);
  for (const n of [2, 3]) { // installments 2 and 3, from its plan
    await t.click('loan-open-ac_juan_tc');
    await t.waitFor(screenSel('B3'));
    await t.click('pay-now');
    await t.waitFor(screenSel('B4'));
    t.assert((await t.textOf('checkout-amount')) === '₱900.00', `Telco B4 amount (${n} of 3): ${await t.textOf('checkout-amount')}`);
    await payOnB4(t, 'success');
    await t.waitFor(screenSel(n < 3 ? 'B8' : 'B9'), { timeout: 6000 });
    if (n < 3) {
      await t.click('b8-dashboard');
      await t.waitFor(screenSel('LOANS'));
    }
  }
  const b9 = await t.text('[data-screen]');
  t.assert(b9.includes('Your arrangement is complete') && b9.includes('Telco Demo (demo)'), `B9 is Telco's: ${b9.slice(0, 240)}`);
  t.assert((await t.textOf('b9-loans')) === 'All my loans', 'B9 for several loans leads back: All my loans');
  await t.screenshot('multi-loan-states-b9-1440', { fullPage: true });
  await reload(page, t);
  await t.waitFor(screenSel('B9'));
  t.assert(await t.exists('b9-loans'), 'after a reload, B9 still has All my loans');
  await t.click('b9-loans');
  await t.waitFor(screenSel('LOANS'));
  t.assert((await t.textOf('loan-status-ac_juan_tc')) === 'Paid in full', `Telco paid off: ${await t.textOf('loan-ac_juan_tc')}`);
  t.assert(!(await t.exists('loan-pay-ac_juan_tc')), 'Telco Demo, paid in full, has no Pay');
  t.log('Telco Demo 3 × ₱900.00 → B9 with All my loans (also after a reload) → dashboard "Paid in full"');

  // ---------------------------------------------------------------- R1 · B11: MBA marks Demo Lender disputed
  const disputed = await page.evaluate(() => window.__MBA__.ctx.actions.markDisputed(window.__MBA__.store, 'ac_juan_dl', 'Borrower disputes the debt'));
  t.assert(disputed?.ok, `markDisputed: ${JSON.stringify(disputed)}`);
  await t.settle();
  t.assert((await t.textOf('loan-status-ac_juan_dl')) === 'Under review', `Demo Lender after the dispute: ${await t.textOf('loan-ac_juan_dl')}`);
  await t.click('loan-open-ac_juan_dl');
  await t.waitFor(screenSel('B11'));
  t.assert((await t.text('[data-screen]')).includes('Your account is under review'), 'Demo Lender opens B11 (under review)');
  t.assert((await t.textOf('b11-loans')) === 'All my loans', 'B11 for several loans leads back: All my loans');
  await t.screenshot('multi-loan-states-b11-1440', { fullPage: true });
  await reload(page, t);
  await t.waitFor(screenSel('B11'));
  t.assert(await t.exists('b11-loans'), 'after a reload, B11 still has All my loans');
  await t.goto('#/b/inbox?account=ac_juan'); // reopening the link from the email
  await t.click('inbox-open');
  await t.waitUntil((h) => window.location.hash === h, { arg: JUAN_LINK });
  await t.waitFor(screenSel('B11'));
  t.assert(await t.exists('b11-loans'), 'reopening the link keeps B11, with All my loans');
  await t.click('b11-loans');
  await t.waitFor(screenSel('LOANS'));
  t.log('Demo Lender disputed → B11 with All my loans (also after a reload and the link reopened) → dashboard');

  // ---------------------------------------------------------------- one loan: as in V1
  await openHero(t, 'rosa');
  await verifyFromB1(page, t);
  await t.waitFor(screenSel('B11'));
  t.assert(!(await t.exists('b11-loans')), 'one loan: B11 has no All my loans');
  await openHero(t, 'ana');
  await verifyFromB1(page, t);
  await t.waitFor(screenSel('B3'));
  await t.click('pay-now');
  await t.waitFor(screenSel('B4'));
  await t.click('outcome-success');
  await t.click('checkout-pay');
  await t.waitFor(screenSel('B9'), { timeout: 6000 });
  t.assert(!(await t.exists('b9-loans')), 'one loan: B9 has no All my loans');
  t.log('one loan (Rosa B11, Ana B9): no All my loans, as in V1');
}
