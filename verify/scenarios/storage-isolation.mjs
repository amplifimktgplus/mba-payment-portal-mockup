// storage-isolation (V2 Task 12; design §11, anti-goal "V2 touches V1's saved data"; plan Review Focus 2):
// V1 and V2 share one website, so they share browser storage. V2 must leave V1's keys alone.
//   - Before V2 loads (evaluateOnNewDocument): localStorage['mba-demo-v2'] = '{"v1":true}' (V1's state key),
//     localStorage['mba-look'] = 'midnight', sessionStorage['mba-splash-seen'] = '1', plus V1's older
//     'mba-demo-v1'; V2's own keys are cleared, so this is V2's first visit to a browser that has V1 data.
//     That script runs once: a later reload must not write the values again and hide a change.
//   - A spy on Storage's getItem / setItem / removeItem / clear records any call on a V1 key, on every
//     load in this scenario (design §11: V2 never reads, writes or removes them).
//   - V2 boots on its own seed (Agent, Home, Juan's extra loans) in Graphite, whatever V1 left behind.
//   - Switch role, pay once (Maria, through the borrower screens), back to the MBA view, Reset demo.
//   - V1's values are unchanged, no call touched a V1 key, mba-portal-v2:state exists, and every key in
//     storage is V1's or one of V2's own three. Then a reload (a second V2 boot) and the same checks.

import { openHero, latestCode, screenSel } from './borrower-happyPath.mjs';

const V1 = {
  local: { 'mba-demo-v2': '{"v1":true}', 'mba-look': 'midnight', 'mba-demo-v1': '{"v1":"older"}' },
  session: { 'mba-splash-seen': '1' },
};
const V2 = { local: ['mba-portal-v2:state', 'mba-portal-v2:tour'], session: ['mba-portal-v2:splash'] };
const V1_KEYS = [...Object.keys(V1.local), ...Object.keys(V1.session)];

export default async function storageIsolation(page, t) {
  // ---------------------------------------------------------------- a browser that already has V1's data
  const seeded = await page.evaluateOnNewDocument((v1, v2) => {
    for (const k of v2.local) localStorage.removeItem(k);
    for (const k of v2.session) sessionStorage.removeItem(k);
    for (const [k, v] of Object.entries(v1.local)) localStorage.setItem(k, v);
    for (const [k, v] of Object.entries(v1.session)) sessionStorage.setItem(k, v);
  }, V1, V2);
  await page.evaluateOnNewDocument((keys) => {
    const touches = [];
    window.__v1Touches = touches;
    const P = Storage.prototype;
    for (const m of ['getItem', 'setItem', 'removeItem']) {
      const orig = P[m];
      P[m] = function spy(k, ...rest) {
        if (keys.includes(String(k))) touches.push(`${this === window.sessionStorage ? 'sessionStorage' : 'localStorage'}.${m}('${k}')`);
        return orig.call(this, k, ...rest);
      };
    }
    const clear = P.clear;
    P.clear = function spyClear() {
      touches.push(`${this === window.sessionStorage ? 'sessionStorage' : 'localStorage'}.clear()`);
      return clear.call(this);
    };
  }, V1_KEYS);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.appReady === '1', { timeout: 8000 });
  await page.removeScriptToEvaluateOnNewDocument(seeded.identifier);

  /** What storage holds now. Values are read as named properties, so the spy (getItem) logs nothing. */
  const snapshot = () => page.evaluate(() => {
    const read = (s) => Object.fromEntries(Object.keys(s).map((k) => [k, s[k]]));
    return { touches: [...(window.__v1Touches || [])], local: read(window.localStorage), session: read(window.sessionStorage) };
  });

  async function checkStorage(when) {
    const s = await snapshot();
    t.assert(s.touches.length === 0, `${when}: V2 called Storage on a V1 key: ${s.touches.join(', ')}`);
    for (const [k, v] of Object.entries(V1.local)) t.assert(s.local[k] === v, `${when}: localStorage['${k}'] is ${JSON.stringify(s.local[k])}, was ${JSON.stringify(v)}`);
    for (const [k, v] of Object.entries(V1.session)) t.assert(s.session[k] === v, `${when}: sessionStorage['${k}'] is ${JSON.stringify(s.session[k])}, was ${JSON.stringify(v)}`);
    const strayLocal = Object.keys(s.local).filter((k) => !(k in V1.local) && !V2.local.includes(k));
    const straySession = Object.keys(s.session).filter((k) => !(k in V1.session) && !V2.session.includes(k));
    t.assert(!strayLocal.length && !straySession.length, `${when}: keys that are neither V1's nor V2's: ${[...strayLocal, ...straySession].join(', ')}`);
    t.assert(typeof s.local['mba-portal-v2:state'] === 'string', `${when}: mba-portal-v2:state does not exist`);
    const saved = JSON.parse(s.local['mba-portal-v2:state']);
    t.assert(saved.accounts?.ac_juan_dl && saved.accounts?.ac_juan_tc, `${when}: mba-portal-v2:state is not V2's data`);
    return { saved, keys: [...Object.keys(s.local).map((k) => `local:${k}`), ...Object.keys(s.session).map((k) => `session:${k}`)].sort() };
  }

  // ---------------------------------------------------------------- V2's first boot, next to V1's data
  const boot = await t.state((s) => ({ role: s.role, juanLoans: ['ac_juan', 'ac_juan_dl', 'ac_juan_tc'].every((id) => !!s.accounts[id]) }));
  t.assert(boot.role === 'agent' && boot.juanLoans, `V2 did not boot on its own seed: ${JSON.stringify(boot)}`);
  t.assert((await page.evaluate(() => window.location.hash)) === '#/m/home', 'V2 did not open on Home');
  t.assert((await page.evaluate(() => document.documentElement.dataset.look)) === 'graphite', 'V1\'s mba-look = midnight changed V2\'s look');
  t.assert(!(await t.exists('.splash')), 'the intro played');
  await t.waitFor('home');
  await checkStorage('after V2\'s first load');

  // ---------------------------------------------------------------- switch role
  await page.select('[data-testid="role-switcher"]', 'finance');
  await t.settle();
  t.assert((await t.state((s) => s.role)) === 'finance', 'the role did not change to Finance');

  // ---------------------------------------------------------------- pay once: Maria, through the borrower screens
  await openHero(t, 'maria');
  await t.waitFor(screenSel('B1'));
  await t.click('b1-continue');
  await t.waitFor('otp-toast');
  await t.waitFor(screenSel('B2'));
  const code = await latestCode(page);
  t.assert(/^\d{6}$/.test(code || ''), `no 6-digit code in the SMS toast: ${code}`);
  await t.type('otp-0', code);
  await t.settle();
  await t.waitFor(screenSel('WELCOME'));
  t.assert((await page.$eval('[data-testid="welcome"]', (el) => el.dataset.primary)) === 'settle', 'Maria has nothing to settle');
  await t.click('welcome-primary');
  await t.waitFor(screenSel('B4'));
  await t.click('method-gcash');
  await t.click('outcome-success');
  await t.click('checkout-pay');
  await t.waitFor(screenSel('B8'), { timeout: 6000 });
  const paid = await t.state((s) => {
    const a = s.attempts[s.borrower.attemptId];
    return a && { id: a.id, accountId: a.accountId, status: a.status };
  });
  t.assert(paid && paid.accountId === 'ac_maria' && paid.status === 'paid', `the payment: ${JSON.stringify(paid)}`);
  await checkStorage('after the payment');

  // ---------------------------------------------------------------- Reset demo, from the MBA view (Reset
  // demo returns to the current view's start screen: Home here)
  await t.click('view-mba');
  await t.waitFor('page-title');
  await t.click('demo-tools');
  await t.click('reset-demo');
  await t.waitFor('reset-confirm');
  await t.click('reset-confirm-ok');
  await t.waitFor('reset-toast');
  await t.waitUntil(() => window.location.hash === '#/m/home');
  const after = await checkStorage('after Reset demo');
  t.assert(after.saved.role === 'agent' && !after.saved.attempts[paid.id], `Reset demo did not restore V2's seed: role ${after.saved.role}`);

  // ---------------------------------------------------------------- a second V2 boot
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.appReady === '1', { timeout: 8000 });
  await t.waitFor('home');
  const again = await checkStorage('after a reload');
  t.assert(again.saved.role === 'agent', `after a reload: role ${again.saved.role}`);
  t.log(`V1's values unchanged and untouched (${V1_KEYS.join(', ')}); V2 paid ${paid.id} as Maria, switched role and reset; storage holds ${again.keys.join(', ')}`);
}
