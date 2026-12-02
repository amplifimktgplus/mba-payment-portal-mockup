// qr-journey (V2 Task 10; design §8.1, §8.2, §10, §12): the presenter's borrower story, end to end,
// driven by clicks.
//   1. MBA view, as Agent: Home → Send a payment QR → "juan" → the Sample Bank plan → Send → "Show
//      what the borrower sees" → Juan's demo inbox shows one email, with no "₱" and no "Sample Bank".
//   2. The email's button (inbox-open) → B1 → Send my code → B2: the code, read from state.
//   3. Welcome says "You have 3 loans" → Settle payment · ₱2,500.00 → B4 shows ₱2,500.00 → GCash,
//      Success → Pay → B8 → Go to my dashboard → Sample Bank shows "3 of 6 paid".
//   4. A reload keeps the loans dashboard.
//   5. MBA view → Juan's page → the Payments tab lists the new payment.

import { screenSel } from './borrower-happyPath.mjs';

const JUAN_LINK = 'https://pay.example/t/hT7qPz2KmW9vXc4RbN8sLd';

export default async function qrJourney(page, t) {
  const openRequest = () => t.state((s) => {
    const r = Object.values(s.requests).find((x) => x.accountId === 'ac_juan' && ['created', 'sent', 'opened'].includes(x.status));
    return r && { id: r.id, status: r.status, channels: r.deliveries.map((d) => d.channel) };
  });

  // ---------------------------------------------------------------- 1 · send the QR, then the inbox
  await t.waitFor('home');
  t.assert((await t.state((s) => s.role)) === 'agent', 'the demo should open as Agent');
  const before = await openRequest();
  t.assert(before && before.channels.length === 0, `Juan's open request starts unsent: ${JSON.stringify(before)}`);
  await t.click('home-task-send-qr');
  await t.waitFor('task-send-qr');
  await t.type('task-search', 'juan');
  const people = await page.$$eval('[data-testid^="task-person-"]', (els) => els.map((e) => e.dataset.testid));
  t.assert(people.length === 1, `"juan" finds one person: ${people}`);
  await t.click(people[0]);
  await t.click('task-plan-ac_juan');
  await t.waitFor('link-preview');
  await t.click('task-next');
  await t.click('task-send');
  await t.waitFor('task-sent');
  const sent = await openRequest();
  t.assert(sent.id === before.id && sent.channels.join() === 'email' && sent.status === 'sent', `after Send: ${JSON.stringify(sent)}`);

  await t.click('task-show-borrower');
  await t.waitUntil(() => window.location.hash === '#/b/inbox?account=ac_juan');
  await t.waitFor('inbox');
  t.assert(await t.exists('[data-testid="view-borrower"][aria-pressed="true"]'), 'the Borrower view is on');
  const emails = await page.$$eval('[data-testid^="inbox-email-"]', (els) => els.map((e) => e.dataset.testid));
  t.assert(emails.length === 1 && emails[0] === `inbox-email-${sent.id}`, `the inbox lists one email, for ${sent.id}: ${emails}`);
  const inbox = await t.textOf('inbox');
  t.assert(/Demo: Juan[’']s email inbox/.test(inbox), `inbox header: ${inbox.slice(0, 120)}`);
  t.assert(/In real life this is the borrower[’']s own email app\./.test(inbox), 'the inbox says it is a demo');
  for (const want of ['MBA CONSULT (demo sender)', 'Your payment arrangement', 'Hi Juan']) t.assert(inbox.includes(want), `the email is missing "${want}"`);
  for (const bad of ['₱', 'Sample Bank']) t.assert(!inbox.includes(bad), `the inbox leaks "${bad}" before the code`);
  const qr = await page.$eval('[data-testid="inbox"] [data-testid="link-qr"]', (n) => n.getAttribute('data-qr-text'));
  t.assert(qr === JUAN_LINK, `the email's QR encodes ${qr}`);
  await t.screenshot('qr-journey-inbox-1440', { fullPage: true });

  // ---------------------------------------------------------------- 2 · the link → B1 → B2 → the code
  await t.click('inbox-open');
  await t.waitUntil(() => window.location.hash === '#/b/t/hT7qPz2KmW9vXc4RbN8sLd');
  await t.waitFor(screenSel('B1'));
  await t.click('b1-continue');
  await t.waitFor(screenSel('B2'));
  const code = await t.state((s) => s.borrower.otp?.code);
  t.assert(/^\d{6}$/.test(code || ''), `no code in state: ${code}`);
  await t.type('otp-0', code);
  await t.settle();

  // ---------------------------------------------------------------- 3 · Welcome → settle → receipt → dashboard
  await t.waitFor(screenSel('WELCOME'));
  const welcome = await t.textOf('welcome');
  t.assert(welcome.includes('Welcome, Juan. You’re verified.') && welcome.includes('You have 3 loans'), `Welcome: ${welcome}`);
  t.assert((await t.textOf('welcome-primary')) === 'Settle payment · ₱2,500.00', `welcome-primary: ${await t.textOf('welcome-primary')}`);
  t.assert(await t.exists('welcome-loans'), 'Welcome offers See all my loans');
  await t.screenshot('qr-journey-welcome-1440', { fullPage: true });
  await t.click('welcome-primary');
  await t.waitFor(screenSel('B4'));
  t.assert((await t.textOf('checkout-amount')) === '₱2,500.00', `B4 amount: ${await t.textOf('checkout-amount')}`);
  await t.click('method-gcash');
  await t.click('outcome-success');
  await t.click('checkout-pay');
  await t.waitFor(screenSel('B8'), { timeout: 6000 });
  const b8 = await t.text('[data-screen]');
  t.assert(b8.includes('Payment confirmation') && b8.includes('₱2,500.00') && b8.includes('GCash'), `B8: ${b8.slice(0, 200)}`);
  t.assert(await t.exists('b8-dashboard'), 'B8 for several loans ends with Go to my dashboard');
  t.assert(!(await t.exists('back-to-arrangement')), 'B8 for several loans has no Back to my arrangement');
  t.assert((await t.textOf('b8-dashboard')) === 'Go to my dashboard', `b8-dashboard: ${await t.textOf('b8-dashboard')}`);
  await t.click('b8-dashboard');
  await t.waitFor(screenSel('LOANS'));
  const sb = await t.textOf('loan-ac_juan');
  t.assert(sb.includes('3 of 6 paid'), `Sample Bank after paying: ${sb}`);
  t.assert((await t.textOf('loans-total')) === '₱17,400.00 left to pay on all loans', `loans-total: ${await t.textOf('loans-total')}`);
  await t.screenshot('qr-journey-loans-1440', { fullPage: true });

  // ---------------------------------------------------------------- 4 · a reload keeps the dashboard
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.appReady === '1');
  await t.waitFor(screenSel('LOANS'));
  t.assert((await t.textOf('loan-ac_juan')).includes('3 of 6 paid'), 'after the reload: Sample Bank 3 of 6 paid');

  // ---------------------------------------------------------------- 5 · the MBA side shows the payment
  const txn = await t.state((s) => s.borrower.attemptId);
  t.assert(/^MBA-TXN-/.test(txn || ''), `the payment's id: ${txn}`);
  await t.click('view-mba');
  await t.waitFor('page-title');
  await t.goto('#/m/accounts/ac_juan');
  await t.click('tab-transactions');
  await t.waitFor(`acc-txn-${txn}`);
  const row = await t.textOf(`acc-txn-${txn}`);
  t.assert(row.includes('₱2,500.00') && row.includes('GCash') && /paid/i.test(row), `Juan's Payments row: ${row}`);
  t.log(`email ${sent.id} → inbox → code → Welcome → settle → ${txn} → dashboard "3 of 6 paid" → reload → MBA Payments row`);
}
