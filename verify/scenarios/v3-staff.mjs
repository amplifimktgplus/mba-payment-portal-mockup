// v3-staff: V4's MBA staff side (dist/v4 only), driven by clicks on one screen.
//   Presenter's switch → sign-in → Create QR (unknown, disputed, then Juan) → the borrower's inbox → code →
//   pay → back to Transactions, where the record is Paid and in the CRM → one record, name look-up, search,
//   tabs → sign out. Checks what the page shows as saved, that leaving a page drops the borrower's details,
//   and every staff screen at 1440/1024/768/375 (contrast, overflow, 44px targets).
import { screenSel, latestCode } from './borrower-happyPath.mjs';
import { payOnB4 } from './multi-loan.mjs';
import { measure } from './v3-shots.mjs';

const JUAN = 'MBA-REF-2026-004821';

/** In the page: what a card cuts off or lets out. measure() only sees the page itself scrolling sideways. */
const clipped = () => {
  const out = [];
  for (const el of document.querySelectorAll('.tbl-scroll')) if (el.scrollWidth > el.clientWidth + 1) out.push(`table ${el.scrollWidth} in ${el.clientWidth}`);
  for (const card of document.querySelectorAll('.st-card, .st-crm, .st-in, .st-never, .st-who, .st-list, .modal-quick')) {
    const cs = getComputedStyle(card);
    const right = card.getBoundingClientRect().right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) + 1;
    const n = [...card.querySelectorAll('*')].find((c) => { const b = c.getBoundingClientRect(); return b.width && b.right > right; });
    if (n) out.push(`${card.className}: ${n.className?.baseVal ?? n.className} by ${Math.round(n.getBoundingClientRect().right - right)}px`);
  }
  return out;
};

export default async function v3Staff(page, t) {
  if (!/[\\/]v4[\\/]/.test(t.url)) { t.assert(!(await t.exists('side')), 'only V4 has a staff side'); return; }
  const problems = [];
  const shoot = async (name) => {
    for (const w of [1440, 1200, 1024, 900, 768, 375]) {
      await page.setViewport({ width: w, height: w === 375 ? 812 : 900, deviceScaleFactor: 1 });
      await t.settle();
      await t.screenshot(`staff-${name}-${w}`, { fullPage: true });
      const m = await page.evaluate(measure);
      if (m.over > 0 || m.low.length || m.small.length || m.img) problems.push(`${name}-${w}: ${JSON.stringify(m)}`);
      const cut = await page.evaluate(clipped);
      if (cut.length) problems.push(`${name}-${w} cut off: ${cut.join('; ')}`);
    }
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await t.settle();
  };
  const hash = () => page.evaluate(() => window.location.hash);
  const focused = (id) => t.waitUntil((x) => document.activeElement?.dataset.testid === x, { arg: id });
  const noNames = async (id, when) => {
    const text = await t.textOf(id);
    for (const w of ['Juan', '7310', 'example.com', 'Sample Bank', 'hT7qPz2KmW9vXc4RbN8sLd']) t.assert(!text.includes(w), `${when}: "${w}" in ${id}`);
  };

  // ---- the borrower's pages never lead here; the presenter's switch does
  await t.waitFor('landing');
  t.assert(!(await page.evaluate(() => /#\/staff/.test(document.getElementById('view').innerHTML))), 'the landing page links to the staff side');
  await t.goto('#/staff/transactions');
  t.assert(await hash() === '#/staff', `not signed in, yet at ${await hash()}`);
  await t.goto('#/b');
  await t.click('side-staff');
  await t.waitFor('staff-signin');
  t.assert(!(await page.evaluate(() => document.querySelector('main input'))), 'the demo sign-in must not ask for anything');
  await shoot('signin');
  await t.click('staff-sign-in');
  await t.waitFor('step-ref');
  t.assert((await t.textOf('saved-none')).startsWith('Nothing yet'), 'nothing is saved at the start');
  await shoot('ref');

  // ---- look-ups that lead nowhere
  await t.click('staff-look-up');
  t.assert((await t.textOf('step-ref')).includes('Enter a reference number.'), 'no error for an empty reference');
  t.assert(await t.exists('saved-none'), 'an empty look-up is not logged');
  await t.type('staff-ref', 'MBA-REF-2026-999999');
  await t.click('staff-look-up');
  t.assert((await t.textOf('step-ref')).includes('no record with this reference'), 'no error for an unknown reference');
  t.assert((await t.textOf('saved-log')).includes('No match'), 'the failed look-up is not in the log');
  await focused('staff-ref');
  await t.click('sample-002203');
  t.assert((await t.textOf('crm-block')).includes('disputed'), 'the disputed account is not blocked');
  t.assert(!(await t.exists('staff-create')), 'a disputed account can get a QR');
  await shoot('blocked');
  await t.click('staff-change');
  await focused('staff-ref');

  // ---- Juan, with the Data flow panel open
  await t.click('demo-tools');
  await t.click('flow-toggle');
  await t.waitFor('data-flow');
  await t.type('staff-ref', JUAN.toLowerCase());
  await page.keyboard.press('Enter');
  await t.waitFor('crm-details');
  await focused('crm-title');
  const crm = await t.textOf('crm-details');
  for (const w of ['Juan D.', '••••7310', 'j•••@example.com', 'Sample Bank', '3 of 6', '₱2,500.00', 'On screen only, not saved']) t.assert(crm.includes(w), `the CRM's answer lacks "${w}"`);
  await noNames('saved-card', 'after the look-up');
  await shoot('flow');
  await t.click('flow-close');
  await shoot('crm');
  await t.click('way-sms');
  await t.click('way-email');
  await t.click('staff-create');
  await t.waitFor('step-made');
  await focused('made-title');
  const link = await page.evaluate(() => document.querySelector('[data-testid="staff-qr-code"]').dataset.qrText);
  t.assert(/^https:\/\/.+\/v4\/#\/b\/t\/hT7qPz2KmW9vXc4RbN8sLd$/.test(link), `the QR holds ${link}`);
  const saved = await t.textOf('saved-record');
  for (const w of ['MBA-REQ-000655', JUAN, '₱2,500.00', 'Sent', 'Andrea L.']) t.assert(saved.includes(w), `the saved record lacks "${w}"`);
  await noNames('saved-card', 'after creating');
  await shoot('made');

  // ---- the borrower's side of the same screen
  await t.click('staff-see');
  await t.waitFor('inbox-open');
  t.assert((await t.state((s) => s.staff.find === null && s.staff.made === null)) === true, 'leaving the page keeps the borrower’s details');
  await t.click('inbox-open');
  await t.waitFor(screenSel('B1'));
  await t.click('b1-continue');
  await t.waitFor(screenSel('B2'));
  await t.type('otp-0', await latestCode(page));
  await t.waitFor(screenSel('WELCOME'));
  await t.click('welcome-primary');
  await t.waitFor(screenSel('B4'));
  await payOnB4(t, 'success');
  await t.waitFor(screenSel('B8'), { timeout: 6000 });

  // ---- back: the record is Paid and in the CRM, still without a name
  await t.click('side-staff');
  await t.waitFor('staff-tx');
  t.assert(await hash() === '#/staff/transactions', `the switch leads to ${await hash()}`);
  const top = await page.evaluate(() => document.querySelector('[data-testid="staff-tx"] tbody tr').innerText.replace(/\s+/g, ' '));
  for (const w of [JUAN, '₱2,500.00', 'Paid', 'GCash', 'Andrea L.', 'Recorded', 'New']) t.assert(top.includes(w), `the first row lacks "${w}": ${top}`);
  await noNames('staff-transactions', 'in the list');
  await shoot('transactions');
  await t.click('tx-MBA-REQ-000655');
  await t.waitFor('record');
  await noNames('record', 'in the record');
  t.assert((await t.textOf('record-story')).includes('Recorded in MBA’s CRM'), 'the story lacks the CRM step');
  await shoot('record');
  const logged = await t.state((s) => s.staff.log.length);
  await t.click('record-show-name');
  await t.waitFor('record-name');
  t.assert((await t.textOf('record-name')).includes('Juan D.'), 'the name look-up shows no name');
  t.assert((await t.state((s) => s.staff.log.length)) === logged + 1, 'the name look-up is not logged');
  await shoot('record-name');
  await page.keyboard.press('Escape');
  await t.waitUntil(() => !document.querySelector('[data-testid="record"]'));
  t.assert((await t.state((s) => s.staff.seen)) === null, 'closing the record keeps the name');

  // ---- search and tabs
  const rows = () => page.evaluate(() => document.querySelectorAll('[data-testid="staff-tx"] tbody tr').length);
  await t.type('staff-search', 'Juan');
  t.assert((await rows()) === 0 && (await t.textOf('staff-tx-empty')).includes('Names can’t be searched'), 'a name finds something');
  await t.type('staff-search', '004821');
  t.assert((await rows()) === 3, `Juan's reference finds ${await rows()} records`);
  t.assert(await page.evaluate(() => document.activeElement?.dataset.testid === 'staff-search'), 'typing loses the search field');
  await t.type('staff-search', ' ');
  await t.click('tab-over');
  t.assert(await page.evaluate(() => [...document.querySelectorAll('[data-testid="staff-tx"] .chip')].every((c) => /Expired|Replaced|Cancelled/.test(c.textContent))), 'the last tab shows other statuses');
  const old = await page.evaluate(() => document.querySelector('[data-testid^="open-"]').dataset.testid);
  await t.click(old);
  await t.click('record-renew');
  await t.waitFor('step-ref');
  t.assert(/^MBA-REF-2026-\d{6}$/.test(await page.evaluate(() => document.querySelector('[data-testid="staff-ref"]').value)), 'the reference is not filled in');
  t.assert(await hash() === '#/staff/qr', `the reference is in the address: ${await hash()}`);

  // ---- by text message, and signing out
  await t.click('sample-003156');
  await t.click('way-sms');
  await t.click('staff-create');
  await t.waitFor('step-made');
  await t.click('staff-see');
  await t.waitFor('sms-preview');
  t.assert(!/creditor|₱|Demo Lender/i.test(await t.text('[data-testid="sms-preview"] .lp-bubble')), 'the text message says too much');
  await t.click('sms-open');
  await t.waitFor(screenSel('B1'));
  await t.click('side-staff');
  await t.waitFor('staff-tx');
  await t.type('staff-search', '004821');
  await t.click('staff-nav-qr');
  await t.type('staff-ref', 'MBA-REF-2026-001229');
  await t.click('staff-sign-out');
  await t.waitFor('staff-signin');
  await page.evaluate(() => window.history.back());
  await t.settle();
  await t.waitFor('staff-signin');
  const typed = (id) => page.evaluate((x) => document.querySelector(`[data-testid="${x}"]`).value, id);
  await t.click('staff-sign-in');
  await t.click('staff-nav-transactions');
  t.assert((await typed('staff-search')) === '', 'the next agent sees the last search');
  await t.click('staff-nav-qr');
  t.assert((await typed('staff-ref')) === '', 'the next agent sees the last reference typed');
  await t.click('staff-sign-out');
  const stored = await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
  t.assert(!stored[0] && !stored[1] && !stored[2], `the browser holds ${JSON.stringify(stored)}`);

  // ---- narrow screens switch sides from Demo tools
  await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1 });
  await t.click('demo-tools');
  await t.click('side-tools-borrower');
  await t.waitFor(screenSel('B1'));
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  t.assert(!problems.length, problems.join('\n'));
}
