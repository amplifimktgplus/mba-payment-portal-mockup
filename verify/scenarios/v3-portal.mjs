// v3-portal: the portal-only build (dist/v3/index.html), driven by clicks.
//   Landing → bad reference → Juan (inbox → code → Welcome → pay → receipt → 3 loans), Data flow panel,
//   nothing saved in the browser, a reload starts over; pending confirmed from Demo tools; failed then
//   retry; revoked link; lockout after 5 wrong codes; reference entry; no MBA view anywhere.
import { openHero, screenSel, latestCode } from './borrower-happyPath.mjs';
import { payOnB4 } from './multi-loan.mjs';

export default async function v3Portal(page, t) {
  await page.evaluate(() => {
    window.__writes = [];
    for (const m of ['setItem', 'getItem', 'removeItem']) {
      const o = Storage.prototype[m];
      Storage.prototype[m] = function spy(...a) { window.__writes.push(`${m} ${a[0]}`); return o.apply(this, a); };
    }
  });
  const clean = async (when) => {
    const s = await page.evaluate(async () => ({
      l: Object.keys(localStorage), s: Object.keys(sessionStorage), c: document.cookie, w: window.__writes || [],
      d: indexedDB.databases ? (await indexedDB.databases()).length : 0,
    }));
    t.assert(!s.l.length && !s.s.length && !s.c && !s.w.length && !s.d, `${when}: the browser holds ${JSON.stringify(s)}`);
    const seen = await page.evaluate(() => document.body.innerText);
    t.assert(!/MBA view|back office/i.test(seen), `${when}: back-office wording on screen`);
    t.assert(!(await t.exists('view-toggle')), `${when}: a view switch`);
  };
  const toCode = async () => {
    await t.waitFor(screenSel('B1'));
    await t.click('b1-continue');
    await t.waitFor(screenSel('B2'));
  };
  const enter = async () => { await t.type('otp-0', await latestCode(page)); await t.settle(); await t.waitFor(screenSel('WELCOME')); };

  // ---- landing
  await t.waitFor('landing');
  await clean('landing');
  await t.goto('#/m/home');
  await t.waitUntil(() => ['#/b', ''].includes(window.location.hash));
  await t.click('ref-continue');
  t.assert(await t.exists('landing'), 'an empty reference stays on the landing page');
  t.assert((await t.textOf('landing')).includes('Please enter your reference number.'), 'no error for an empty reference');
  await t.type('ref-input', 'MBA-REF-2026-999999');
  await t.click('ref-continue');
  await t.waitFor(screenSel('B2'));
  t.assert(!(await t.exists('otp-toast')), 'an unknown reference must not send a code');

  // ---- Juan, with the Data flow panel open
  await t.click('demo-tools');
  await t.click('flow-toggle');
  await t.waitFor('data-flow');
  await openHero(t, 'juan');
  await toCode();
  await enter();
  t.assert((await t.textOf('welcome')).includes('You have 3 loans'), 'Juan has 3 loans');
  await t.click('welcome-primary');
  await t.waitFor(screenSel('B4'));
  await payOnB4(t, 'success');
  await t.waitFor(screenSel('B8'), { timeout: 6000 });
  const flow = await t.textOf('data-flow');
  const kept = /[\\/]v4[\\/]/.test(t.url) ? 'Saved by the portal: payment records and a look-up log' : 'Saved by the portal: nothing'; // V4 has a staff side
  for (const w of ['Balance updated', 'Open a checkout', 'Details of 3 loans', kept]) t.assert(flow.includes(w), `Data flow is missing "${w}"`);
  for (const w of ['Juan', 'Sample Bank', 'hT7qPz2KmW9vXc4RbN8sLd']) t.assert(!flow.includes(w), `Data flow leaks "${w}"`);
  await t.click('b8-dashboard');
  await t.waitFor(screenSel('LOANS'));
  t.assert((await t.textOf('loan-ac_juan')).includes('3 of 6 paid'), 'the payment is on the loan');
  await clean('after a full payment');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.appReady === '1');
  await t.waitFor(screenSel('B1'));
  await clean('after a reload');

  // ---- pending, confirmed from Demo tools
  await t.click('demo-tools');
  await t.click('delay-manual');
  await t.click('demo-tools-close');
  await openHero(t, 'maria');
  await toCode();
  await enter();
  await t.click('welcome-primary');
  await t.waitFor(screenSel('B4'));
  await payOnB4(t, 'pending');
  await t.waitFor(screenSel('B6'), { timeout: 6000 });
  t.assert((await t.textOf('pending-demo-note')).includes('Confirm it from Demo tools.'), 'the pending note');
  await t.click('demo-tools');
  await t.click('resolve-paid');
  await t.waitFor(screenSel('B8'));

  // ---- failed, then retry
  await openHero(t, 'carlo');
  await toCode();
  await enter();
  await t.click('welcome-primary');
  await t.waitFor(screenSel('B4'));
  await payOnB4(t, 'failed');
  await t.waitFor(screenSel('B7'), { timeout: 6000 });

  // ---- revoked link, lockout, reference entry, logo goes home
  await openHero(t, 'nina');
  await t.waitFor(screenSel('B10'));
  await t.click('enter-reference');
  await t.waitFor('landing');
  await openHero(t, 'ana');
  await toCode();
  const code = await latestCode(page);
  for (let i = 0; i < 5; i++) { await t.type('otp-0', code === '000000' ? '111111' : '000000'); await t.settle(); }
  await t.waitFor(screenSel('B12'));
  await openHero(t, 'mark');
  await t.waitFor('landing');
  await t.click('ref-continue');
  await t.waitFor(screenSel('B2'));
  await enter();
  await t.click('.lockup');
  await t.waitFor('landing');
  t.assert((await t.state((s) => s.borrower.verified)) === false, 'the logo ends the session');
  await t.click('demo-tools');
  await t.click('reset-demo');
  await t.waitFor('reset-toast');
  await clean('at the end');
}
