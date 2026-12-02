// multi-loan (V2 Task 10; design §8.1, §8.3, C4, §12): one person, several loans, one loan per payment.
//   - Second loan: Juan's loans dashboard (nearest due first) → Pay on Demo Lender (demo) → B4 shows
//     ₱1,800.00 → Success → B8 → Go to my dashboard → Demo Lender shows "1 of 4 paid".
//   - Pending on one loan: Demo tools → pending resolution Manual → pay Sample Bank with outcome
//     Pending → B6 → All my loans → Sample Bank says "Being confirmed" and has no Pay, while Demo
//     Lender can still be paid. Tapping the pending loan opens its own screen (B6), not checkout.
//     Review R3: Demo Lender, paid above with its next installment due 12 Jan, shows "Paid for this
//     month" instead of Pay on its card, so it is paid from its own plan (B3 → Pay now → B4).
//   - Maria, one loan: Welcome says "Your payment plan is ready." with no See all my loans; after
//     paying, B8 ends with V1's Done ("Back to my arrangement", back to B3) and no Go to my dashboard.
// codeToWelcome and payOnB4 are shared with multi-loan-states.mjs.

import { openHero, latestCode, screenSel } from './borrower-happyPath.mjs';

/** From B1: send the code and type it. Lands on Welcome, which this scenario uses itself. */
export async function codeToWelcome(page, t) {
  await t.waitFor(screenSel('B1'));
  await t.click('b1-continue');
  await t.waitFor('otp-toast');
  await t.waitFor(screenSel('B2'));
  const code = await latestCode(page);
  t.assert(/^\d{6}$/.test(code || ''), `no 6-digit code in the SMS toast: ${code}`);
  await t.type('otp-0', code);
  await t.settle();
  await t.waitFor(screenSel('WELCOME'));
}

/** On B4: GCash, the given demo outcome, then Pay. */
export async function payOnB4(t, outcome) {
  await t.click('method-gcash');
  await t.click(`outcome-${outcome}`);
  await t.click('checkout-pay');
}

export default async function multiLoan(page, t) {
  // ---------------------------------------------------------------- Second loan
  await openHero(t, 'juan');
  await codeToWelcome(page, t);
  t.assert(await t.exists('welcome-loans'), 'Juan\'s Welcome offers See all my loans');
  await t.click('welcome-loans');
  await t.waitFor(screenSel('LOANS'));
  const order = await page.$$eval('[data-testid^="loan-ac_"]', (els) => els.map((e) => e.dataset.testid.slice('loan-'.length)));
  t.assert(order.join() === 'ac_juan,ac_juan_dl,ac_juan_tc', `nearest due date first: ${order}`);
  for (const id of order) t.assert(await t.exists(`loan-pay-${id}`), `${id} can be paid`);
  t.assert((await t.textOf('loans-total')) === '₱19,900.00 left to pay on all loans', `loans-total: ${await t.textOf('loans-total')}`);
  const dl0 = await t.textOf('loan-ac_juan_dl');
  for (const want of ['Demo Lender (demo)', '₱1,800.00', 'Due 12 Dec', '0 of 4 paid']) t.assert(dl0.includes(want), `Demo Lender card is missing "${want}": ${dl0}`);
  await t.screenshot('multi-loan-dashboard-1440', { fullPage: true });

  await t.click('loan-pay-ac_juan_dl');
  await t.waitFor(screenSel('B4'));
  t.assert((await t.textOf('checkout-amount')) === '₱1,800.00', `B4 amount: ${await t.textOf('checkout-amount')}`);
  t.assert((await t.textOf('payee')).includes('Demo Lender (demo)'), `B4 payee: ${await t.textOf('payee')}`);
  await payOnB4(t, 'success');
  await t.waitFor(screenSel('B8'), { timeout: 6000 });
  const b8 = await t.text('[data-screen]');
  t.assert(b8.includes('₱1,800.00') && b8.includes('Demo Lender (demo)'), `B8 is for the Demo Lender loan: ${b8.slice(0, 200)}`);
  t.assert(await t.exists('b8-dashboard') && !(await t.exists('back-to-arrangement')), 'B8 for several loans ends with Go to my dashboard');
  await t.click('b8-dashboard');
  await t.waitFor(screenSel('LOANS'));
  const dl1 = await t.textOf('loan-ac_juan_dl');
  t.assert(dl1.includes('1 of 4 paid'), `Demo Lender after paying: ${dl1}`);
  const paid = await t.state((s) => Object.values(s.attempts).filter((a) => a.accountId === 'ac_juan_dl' && a.status === 'paid').map((a) => a.amount));
  t.assert(paid.join() === '180000', `one ₱1,800.00 payment on ac_juan_dl: ${paid}`);
  t.assert((await t.textOf('loan-ac_juan')).includes('2 of 6 paid'), 'Sample Bank is untouched by the Demo Lender payment');
  t.log(`second loan: Demo Lender ₱1,800.00 → B8 → dashboard "1 of 4 paid"`);

  // ---------------------------------------------------------------- Pending on one loan
  await t.click('demo-tools');
  await t.waitFor('demo-drawer');
  await t.click('delay-manual');
  t.assert((await t.state((s) => s.demo.pendingDelay)) === 'manual', 'pending resolution is Manual');
  await t.click('demo-tools-close');
  await t.click('loan-pay-ac_juan');
  await t.waitFor(screenSel('B4'));
  t.assert((await t.textOf('checkout-amount')) === '₱2,500.00', `Sample Bank B4 amount: ${await t.textOf('checkout-amount')}`);
  await payOnB4(t, 'pending');
  await t.waitFor(screenSel('B6'), { timeout: 6000 });
  await t.click('b6-loans');
  await t.waitFor(screenSel('LOANS'));
  const sb = await t.textOf('loan-ac_juan');
  t.assert(sb.includes('Being confirmed'), `Sample Bank while pending: ${sb}`);
  t.assert(!(await t.exists('loan-pay-ac_juan')), 'Sample Bank must not offer Pay while its payment is being confirmed');
  t.assert(await t.exists('loan-pay-ac_juan_tc'), 'Telco Demo can still be paid');
  // Review R3: Demo Lender was paid for this month above (next due 12 Jan): a chip, not Pay, on its
  // card; Sample Bank's pending payment does not block it, so its own plan still takes a payment.
  t.assert((await t.textOf('loan-status-ac_juan_dl')) === 'Paid for this month', `Demo Lender's chip: ${await t.textOf('loan-status-ac_juan_dl')}`);
  t.assert(!(await t.exists('loan-pay-ac_juan_dl')), 'Demo Lender, paid for this month, has no Pay on its card');
  await t.screenshot('multi-loan-pending-1440', { fullPage: true });
  await t.click('loan-open-ac_juan_dl');
  await t.waitFor(screenSel('B3'));
  t.assert(await page.$eval('[data-testid="pay-now"]', (b) => !b.disabled), 'Demo Lender can still be paid: Pay now is on its plan');
  await t.click('pay-now');
  await t.waitFor(screenSel('B4'));
  t.assert((await t.textOf('checkout-amount')) === '₱1,800.00', `Demo Lender B4 amount: ${await t.textOf('checkout-amount')}`);
  await t.click('checkout-cancel');
  await t.waitFor(screenSel('B3'));
  await t.click('b3-loans');
  await t.waitFor(screenSel('LOANS'));
  await t.click('loan-open-ac_juan');
  await t.waitFor(screenSel('B6'));
  t.log('pending on Sample Bank: no Pay there; Demo Lender (paid for this month) and Telco Demo still payable');

  // ---------------------------------------------------------------- Maria, one loan
  await openHero(t, 'maria');
  await codeToWelcome(page, t);
  const welcome = await t.textOf('welcome');
  t.assert(welcome.includes('Welcome, Maria. You’re verified.') && welcome.includes('Your payment plan is ready.'), `Maria's Welcome: ${welcome}`);
  t.assert(!(await t.exists('welcome-loans')), 'one loan: no See all my loans');
  await t.click('welcome-primary');
  await t.waitFor(screenSel('B4'));
  await payOnB4(t, 'success');
  await t.waitFor(screenSel('B8'), { timeout: 6000 });
  t.assert(await t.exists('back-to-arrangement'), 'one loan: B8 ends with V1\'s Done (Back to my arrangement)');
  t.assert(!(await t.exists('b8-dashboard')), 'one loan: no Go to my dashboard');
  await t.click('back-to-arrangement');
  await t.waitFor(screenSel('B3'));
  t.assert(!(await t.exists('b3-loans')), 'one loan: B3 has no All my loans');
  t.log('Maria (one loan): no See all my loans; B8 → Back to my arrangement → B3');
}
