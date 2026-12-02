// guided-flows (V2 Task 7, design §7.3, §12): the guided tasks at #/m/task/<id>, driven by clicks.
//   - Send a QR, as Agent: Home → Send a payment QR → "juan" → Sample Bank → the email preview says
//     "Hi Juan" with no "₱" and no "Sample Bank" → Send → Sent; state has an email delivery on
//     Juan's open request. A second send right away is refused in plain words (V1's cooldown).
//     "Show what the borrower sees" opens the borrower's demo inbox after an email, and after an SMS
//     (review R6) the link they would tap in it (#/b/t/<token>), each with the borrower session
//     cleared: Juan, verified on that link just before, lands on the code check (B1).
//   - Set up a plan, as Agent: Mark, ₱8,800 in 4 installments from 2026-12-15 → submit → pending.
//   - Approve, as Supervisor: that plan (?account=ac_mark) → Approve → active.
//   - Denied deep link, as Agent: #/m/task/approve shows V1's reason "Requires Supervisor".
//   - Check a payment: a seeded MBA-TXN id shows a plain sentence, and its answer links the record.
//   - Find a borrower: Juan's three loans, then a loan's page. Also: Back, Cancel, the step bar, the
//     agreement file upload, and Home's "Plans waiting for approval" count = the queue it opens.

import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { verifyFromB1, screenSel } from './borrower-happyPath.mjs';

const step = (page) => page.$eval('.page-task', (n) => Number(n.dataset.step));

export default async function guidedFlows(page, t) {
  const hash = () => page.evaluate(() => window.location.hash);
  const juanRequestEmails = () => t.state((s) => {
    const r = Object.values(s.requests).find((x) => x.accountId === 'ac_juan' && ['created', 'sent', 'opened'].includes(x.status));
    return { id: r.id, status: r.status, channels: r.deliveries.map((d) => d.channel) };
  });

  // ---------------------------------------------------------------- Send a QR, as Agent (from Home)
  await t.waitFor('home');
  t.assert((await t.state((s) => s.role)) === 'agent', 'the demo should open as Agent');
  const before = await juanRequestEmails();
  t.assert(before.channels.length === 0, `Juan's open request starts unsent: ${JSON.stringify(before)}`);
  await t.click('home-task-send-qr');
  await t.waitUntil(() => window.location.hash === '#/m/task/send-qr');
  await t.waitFor('task-send-qr');
  t.assert((await step(page)) === 1, 'send-qr starts at step 1');
  t.assert(await page.$eval('[data-testid="task-step-1"]', (li) => li.getAttribute('aria-current') === 'step'), 'step 1 is the current step');
  for (const id of ['task-cancel', 'task-open-full', 'task-search']) t.assert(await t.exists(id), `${id} missing`);
  await t.type('task-search', 'juan');
  const people = await page.$$eval('[data-testid^="task-person-"]', (els) => els.map((e) => ({ id: e.dataset.testid, text: e.textContent })));
  t.assert(people.length === 1 && people[0].text.includes('3 loans'), `search "juan": ${JSON.stringify(people)}`);
  await t.click(people[0].id);
  await t.waitFor('task-plan-ac_juan');
  t.assert((await step(page)) === 2, 'a person leads to step 2');
  for (const id of ['ac_juan_dl', 'ac_juan_tc']) t.assert(await t.exists(`task-plan-${id}`), `step 2 lists ${id}`);
  // Back keeps the search; the person is still one click away.
  await t.click('task-back');
  t.assert((await step(page)) === 1 && (await page.$eval('[data-testid="task-search"]', (i) => i.value)) === 'juan', 'Back returns to the search, kept');
  await t.click('task-next');
  await t.waitFor('task-plan-ac_juan');
  t.assert((await t.textOf('task-plan-ac_juan')).includes('Sample Bank'), 'the Sample Bank plan');
  await t.click('task-plan-ac_juan');
  await t.waitFor('link-preview');
  t.assert((await step(page)) === 3, 'a plan leads to step 3');
  t.assert(await page.$eval('[data-testid="task-channel-email"]', (b) => b.getAttribute('aria-pressed') === 'true'), 'Email + QR is the default');
  const preview = await t.textOf('link-preview');
  t.assert(preview.includes('Hi Juan'), `the preview greets Juan: ${preview.slice(0, 120)}`);
  for (const bad of ['₱', 'Sample Bank']) t.assert(!preview.includes(bad), `the preview leaks "${bad}"`);
  const qr = await page.$eval('[data-testid="link-qr"]', (n) => n.getAttribute('data-qr-text'));
  t.assert(qr === 'https://pay.example/t/hT7qPz2KmW9vXc4RbN8sLd', `QR encodes ${qr}`);
  // SMS link: the link only, no QR; then back to email.
  await t.click('task-channel-sms');
  const sms = await t.textOf('link-preview');
  t.assert(sms.includes('https://pay.example/t/') && !sms.includes('₱') && !(await t.exists('[data-testid="link-preview"] [data-testid="link-qr"]')), `SMS preview: ${sms.slice(0, 120)}`);
  await t.click('task-channel-email');
  await t.screenshot('guided-sendqr-preview-1440', { fullPage: true });
  await t.click('task-next');
  await t.waitFor('task-send');
  t.assert((await step(page)) === 4, 'Next leads to step 4 (send)');
  await t.click('task-send');
  await t.waitFor('task-sent');
  t.assert((await step(page)) === 5, 'sending leads to step 5 (sent)');
  const after = await juanRequestEmails();
  t.assert(after.id === before.id && after.channels.join() === 'email' && after.status === 'sent', `state after send: ${JSON.stringify(after)}`);
  t.assert((await t.textOf('task-sent')).includes(after.id), 'the sent panel names the request (delivery log)');
  t.assert(await t.exists('task-show-borrower'), 'Show what the borrower sees');
  await t.screenshot('guided-sendqr-sent-1440', { fullPage: true });
  t.log(`send-qr: Juan → Sample Bank → email to ${await t.text('[data-testid="task-sent"] h2')} (${after.id})`);

  // The same email again right away: V1's cooldown, in plain words; nothing is delivered twice.
  await t.goto('#/m/task/send-qr?account=ac_juan');
  await t.waitFor('link-preview');
  t.assert((await step(page)) === 3, '?account= with a sendable plan opens at step 3');
  await t.click('task-next');
  await t.click('task-send');
  await t.waitFor('task-send-error');
  const refused = await t.textOf('task-send-error');
  t.assert(/less than 10 minutes ago/.test(refused) && /send again at/.test(refused), `cooldown message: ${refused}`);
  t.assert((await juanRequestEmails()).channels.length === 1, 'the cooldown must stop a second email');
  // A loan that can't be sent opens at step 2, disabled, with its reason.
  await t.goto('#/m/task/send-qr?account=ac_rosa');
  await t.waitFor('task-plan-ac_rosa');
  t.assert((await step(page)) === 2, '?account= with a paused plan opens at step 2');
  t.assert(await page.$eval('[data-testid="task-plan-ac_rosa"]', (b) => b.disabled), 'Rosa\'s disputed plan is not choosable');
  t.assert((await t.text('.task-why')).includes('Collection is paused: disputed'), 'the reason is shown');
  // Show what the borrower sees → the Borrower view. After an email: the borrower's demo inbox
  // (Task 10), where that email is.
  await t.goto('#/m/task/send-qr?account=ac_juan_dl');
  await t.click('task-next');
  await t.click('task-send');
  await t.waitFor('task-show-borrower');
  await t.click('task-show-borrower');
  await t.waitUntil(() => window.location.hash.startsWith('#/b/'));
  t.assert((await hash()) === '#/b/inbox?account=ac_juan_dl', `after an email, Show what the borrower sees opened ${await hash()}`);
  await t.waitFor('inbox');
  await t.click('view-mba');
  await t.waitFor('page-title');
  // After an SMS (review R6): the inbox has no SMS, so the button opens the link the borrower would
  // tap in it. Juan is verified on that very link first: landing on B1 proves the session was cleared.
  const tcToken = await t.state((s) => Object.values(s.tokens).find((x) => x.accountId === 'ac_juan_tc' && x.status === 'active').token);
  await t.goto(`#/b/t/${tcToken}`);
  await verifyFromB1(page, t);
  t.assert(await t.state((s) => s.borrower.verified), 'Juan is verified on the Telco Demo link');
  await t.click('view-mba');
  await t.waitFor('page-title');
  await t.goto('#/m/task/send-qr?account=ac_juan_tc');
  await t.waitFor('link-preview');
  await t.click('task-channel-sms');
  await t.click('task-next');
  await t.click('task-send');
  await t.waitFor('task-sent');
  const smsSent = await t.text('[data-testid="task-sent"] h2');
  t.assert(smsSent === 'Sent by SMS to ••••7310', `SMS sent: ${smsSent}`);
  t.assert((await t.textOf('task-sent-url')) === `https://pay.example/t/${tcToken}`, `the SMS link: ${await t.textOf('task-sent-url')}`);
  await t.click('task-show-borrower');
  await t.waitUntil(() => window.location.hash.startsWith('#/b/'));
  t.assert((await hash()) === `#/b/t/${tcToken}`, `after an SMS, Show what the borrower sees opened ${await hash()}, not the link in the SMS (#/b/t/${tcToken})`);
  await t.waitFor(screenSel('B1'));
  t.assert(!(await t.state((s) => s.borrower.verified)), 'the borrower session is cleared before the link opens');
  t.assert(!(await t.exists('inbox')), 'an SMS send must not open the email inbox');
  await t.screenshot('guided-sendqr-sms-borrower-1440');
  t.log(`show borrower: email → #/b/inbox?account=ac_juan_dl; SMS → #/b/t/${tcToken} (B1, session cleared)`);
  await t.click('view-mba');
  await t.waitFor('page-title');

  // ---------------------------------------------------------------- Set up a plan, as Agent
  await t.goto('#/m/home');
  await t.click('home-task-setup-plan');
  await t.waitFor('task-setup-plan');
  await t.type('task-search', 'mark');
  const markKey = await page.$$eval('[data-testid^="task-person-"]', (els) => els.map((e) => e.dataset.testid).find((id) => id.endsWith('-mark-v')));
  t.assert(markKey, 'Mark is found');
  await t.click(markKey);
  await t.waitFor('plan-total');
  t.assert((await step(page)) === 2, 'Mark has one loan that can take a plan: straight to the terms');
  await t.type('plan-total', '8800');
  await t.type('plan-count', '4');
  await page.$eval('[data-testid="plan-first-due"]', (el) => {
    el.value = '2026-12-15';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await t.settle();
  const sched = await t.textOf('plan-schedule');
  t.assert(sched.includes('4 × ₱2,200.00') && sched.includes('Dec 15, 2026') && sched.includes('Mar 15, 2027'), `schedule preview: ${sched}`);
  // V1's guard, live: more than is owed is refused in plain words.
  await t.type('plan-total', '9000');
  t.assert((await t.textOf('plan-schedule')).includes('can\'t be more than the ₱8,800.00 owed'), `over-balance: ${await t.textOf('plan-schedule')}`);
  await t.type('plan-total', '8800');
  await t.screenshot('guided-setup-terms-1440', { fullPage: true });
  await t.click('task-next');
  await t.waitFor('plan-file-choose');
  t.assert((await step(page)) === 3, 'terms lead to the agreement file');
  // The optional agreement file: V1's upload keeps the name and size only.
  const file = join(tmpdir(), `mba-e2e-${process.pid}-signed-agreement-mark.pdf`);
  writeFileSync(file, '%PDF-1.4 demo agreement (e2e)\n');
  await (await page.$('[data-testid="plan-file"]')).uploadFile(file);
  await t.waitFor('plan-file-name');
  t.assert((await t.textOf('plan-file-name')).includes('signed-agreement-mark.pdf'), `chosen file: ${await t.textOf('plan-file-name')}`);
  rmSync(file, { force: true });
  await t.click('task-next');
  await t.waitFor('plan-submit');
  t.assert((await step(page)) === 4, 'then submit');
  t.assert((await t.textOf('plan-submit')).includes('Submit for approval'), 'an Agent submits for approval');
  await t.click('plan-submit');
  await t.waitFor('plan-done');
  const mark = await t.state((s) => {
    const a = Object.values(s.arrangements).filter((x) => x.accountId === 'ac_mark').sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1))[0];
    return a && { id: a.id, status: a.status, total: a.total, count: a.count, firstDue: a.firstDue };
  });
  t.assert(mark && mark.status === 'pending_approval' && mark.total === 880000 && mark.count === 4 && mark.firstDue === '2026-12-15', `Mark's plan: ${JSON.stringify(mark)}`);
  const files = await t.state((s) => Object.values(s.attachments).filter((f) => f.filename.endsWith('signed-agreement-mark.pdf')).map((f) => ({ arr: f.arrangementId, v: f.version })));
  t.assert(files.length === 1 && files[0].arr === mark.id && files[0].v === 1, `the agreement file is on the new plan: ${JSON.stringify(files)}`);
  t.assert((await t.textOf('plan-done')).includes('A supervisor approves it; then send the QR.'), 'done says what happens next');
  t.log(`setup-plan: ${mark.id} ₱8,800.00 × 4 from 2026-12-15 → ${mark.status}`);

  // ---------------------------------------------------------------- Denied deep link, as Agent
  await t.goto('#/m/task/approve');
  await t.waitFor('task-denied');
  const denied = await t.textOf('task-denied');
  t.assert(denied.includes('Requires Supervisor'), `denied: ${denied}`);
  t.assert(!(await t.exists('approve-item')), 'an Agent must not see the approval queue');
  await t.screenshot('guided-denied-1440');

  // ---------------------------------------------------------------- Approve, as Supervisor
  await page.select('[data-testid="role-switcher"]', 'supervisor');
  await t.waitUntil(() => window.__MBA__.store.get().role === 'supervisor');
  await t.waitFor('approve-item');
  // Home's "Plans waiting for approval" count equals the queue its Review button opens.
  await t.goto('#/m/home');
  const waiting = Number(await t.textOf('attention-approvals-count'));
  await t.click('attention-approvals-action');
  await t.waitUntil(() => window.location.hash === '#/m/task/approve');
  await t.waitFor('approve-item');
  const queueText = await t.text('.task-hint');
  t.assert(waiting === 8 && queueText.includes(`of ${waiting} waiting`), `Home says ${waiting} waiting; the queue says "${queueText}"`);
  const first = await page.$eval('[data-testid="approve-item"]', (n) => n.dataset.arrangement);
  t.assert(first !== mark.id, 'the queue is oldest first: Mark\'s new plan is not first');
  await t.click('approve-skip');
  t.assert((await page.$eval('[data-testid="approve-item"]', (n) => n.dataset.arrangement)) !== first, 'Skip for now shows the next plan');
  // Send back needs a reason of 3 characters or more.
  await t.click('approve-sendback');
  await t.waitFor('approve-error');
  await t.goto(`#/m/task/approve?account=ac_mark`);
  await t.waitFor('approve-item');
  t.assert((await page.$eval('[data-testid="approve-item"]', (n) => n.dataset.arrangement)) === mark.id, '?account=ac_mark opens Mark\'s plan');
  await t.screenshot('guided-approve-1440', { fullPage: true });
  await t.click('approve-yes');
  await t.settle();
  const approved = await t.state((s) => s.arrangements[Object.values(s.arrangements).filter((x) => x.accountId === 'ac_mark').sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1))[0].id].status);
  t.assert(approved === 'active', `Mark's plan after Approve: ${approved}`);
  t.assert((await page.$eval('[data-testid="approve-item"]', (n) => n.dataset.arrangement)) !== mark.id, 'the next plan follows');
  t.log(`approve: ${mark.id} → ${approved}; queue moves on`);

  // ---------------------------------------------------------------- Check a payment
  await t.goto('#/m/task/check-payment');
  await t.waitFor('task-search');
  await t.type('task-search', 'MBA-TXN-003933');
  await t.waitFor('check-result-MBA-TXN-003933');
  const line = await t.textOf('check-result-MBA-TXN-003933');
  t.assert(line.includes('Paid on 4 Oct 2026 via GCash'), `check result: ${line}`);
  await t.click('check-result-MBA-TXN-003933');
  await t.waitFor('check-answer');
  t.assert((await t.textOf('check-answer')) === 'Paid on 4 Oct 2026 via GCash', `answer: ${await t.textOf('check-answer')}`);
  t.assert((await page.$eval('[data-testid="check-open"]', (a) => a.getAttribute('href'))) === '#/m/transactions/MBA-TXN-003933', 'Open the record');
  t.log(`check-payment: MBA-TXN-003933 → "${await t.textOf('check-answer')}"`);

  // ---------------------------------------------------------------- Find a borrower
  await t.goto('#/m/task/find-borrower');
  await t.type('task-search', '7310');
  const juan = await page.$$eval('[data-testid^="task-person-"]', (els) => els.map((e) => e.dataset.testid));
  t.assert(juan.length === 1, `"7310" finds one person: ${juan}`);
  await t.click(juan[0]);
  await t.waitFor('task-loan-ac_juan_tc');
  await t.click('task-loan-ac_juan_tc');
  await t.waitUntil(() => window.location.hash === '#/m/accounts/ac_juan_tc');

  // Cancel goes back to Home.
  await t.goto('#/m/task/check-payment');
  await t.click('task-cancel');
  await t.waitUntil(() => window.location.hash === '#/m/home');
  t.assert((await hash()) === '#/m/home', 'Cancel → Home');
}
