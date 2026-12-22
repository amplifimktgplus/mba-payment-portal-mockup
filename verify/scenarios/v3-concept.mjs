// v3-concept: the landing page of V4 or a redesign concept (dist/v4, v3-a, v3-b) with its motion running.
// Scrolls through it at four widths: every section shows, text contrast is at least 4.5:1, no sideways
// scroll, 44px targets. Then it drives the reactive parts and repeats the page with reduced motion.
import { measure } from './v3-shots.mjs';

const walk = (page) => page.evaluate(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const step = window.innerHeight * 0.6;
  for (let y = 0; y < document.documentElement.scrollHeight; y += step) { window.scrollTo({ top: y, behavior: 'instant' }); await wait(60); }
  await wait(1000);
});

export default async function v3Concept(page, t) {
  if (!/[\\/](?:v3-[ab]|v4)[\\/]/.test(t.url)) return; // V3's own landing page has no such parts
  const problems = [];
  await t.waitFor('landing');
  const concept = await page.evaluate(() => document.documentElement.dataset.concept);
  const check = async (name) => {
    await walk(page);
    const m = await page.evaluate(measure);
    const hidden = await page.evaluate(() => document.querySelectorAll('.fx-wait').length);
    if (m.over > 0 || m.low.length || m.small.length || m.img || hidden) problems.push(`${name}: ${JSON.stringify({ ...m, hidden })}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await t.settle();
    await t.screenshot(name, { fullPage: true });
  };
  for (const w of [1440, 1024, 768, 375]) {
    await page.setViewport({ width: w, height: w === 375 ? 812 : 900, deviceScaleFactor: 1 });
    await check(`concept-${w}`);
  }
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await t.settle();

  const varOf = (s, v) => page.evaluate((q, k) => document.querySelector(q).style.getPropertyValue(k), s, v);
  await page.mouse.move(1150, 300);
  await t.sleep(500);
  t.assert(Number(await varOf(concept === 'b' ? '.cb-card' : '.ca-stage', '--px')) > 0.2, 'the hero does not follow the pointer');
  await t.screenshot('concept-pointer');
  await t.click('cta-ref');
  await t.waitUntil(() => document.activeElement?.dataset.testid === 'ref-input');
  await t.sleep(900); // the smooth scroll to the field
  t.assert(await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return document.elementFromPoint(r.x + 30, r.y + r.height / 2) === document.activeElement; }), 'the reference field is covered after the jump to it');
  await t.screenshot('concept-jump');
  if (concept === 'b') {
    await t.type('ref-input', 'MBA-REF-2026-000000');
    t.assert(await page.evaluate(() => document.querySelector('.cb-card').classList.contains('is-ready')), 'a full reference does not light the card');
    await t.sleep(700);
    await t.screenshot('concept-typed');
    for (const i of [2, 0, 1]) {
      await page.evaluate((n) => document.querySelectorAll('.cb-step button')[n].click(), i);
      await t.waitUntil((n) => document.querySelectorAll('.cb-step')[n].classList.contains('is-on') && document.querySelectorAll('.cb-phone .ph-screen')[n].classList.contains('is-on'), { arg: i });
      await t.sleep(1300);
      await t.screenshot(`concept-step-${i + 1}`);
    }
  }
  if (concept === 'v4') {
    // The 3D phone: a click picks the step, and the phone turns round to the matching screen.
    for (const [id, i, want] of [['how', 3, 'paid'], ['how', 1, 'link'], ['how', 2, 'code'], ['why', 1, 'due'], ['why', 3, 'help']]) {
      await page.evaluate((x) => document.querySelector(`[data-testid="${x}"]`).click(), `${id}-${i}`);
      await page.waitForFunction((x, n, w) => document.querySelector(`[data-testid="${x}-${n}"]`).getAttribute('aria-pressed') === 'true' && document.querySelector(`[data-phone="${x}"]`).__phone.state.shown === w, { timeout: 9000 }, id, i, want);
    }
    // QR codes carry an address a real phone can open (hosted page → itself; opened from a file → the published page).
    const qr = await page.evaluate(() => globalThis.__MBA__.ctx.linkFor('TOKEN'));
    t.assert(/^https?:\/\/[^/]+\/.*#\/b\/t\/TOKEN$/.test(qr) && !qr.includes('pay.example'), `QR address: ${qr}`);
    // The landing page keeps a plain address, also after leaving it, going Back, and opening an old #/b link.
    const at = () => page.evaluate(() => window.location.hash);
    t.assert(await at() === '', `landing address: ${await at()}`);
    const token = await page.evaluate(() => Object.values(globalThis.__MBA__.store.get().tokens).find((x) => x.accountId === 'ac_juan').token);
    await page.evaluate((x) => { window.location.hash = `#/b/t/${x}`; }, token);
    await t.waitUntil(() => document.querySelector('[data-screen="B1"]'));
    await page.evaluate(() => window.history.back());
    await t.waitUntil(() => window.location.hash === '');
    await page.evaluate(() => document.querySelector('.lockup').click());
    await t.waitFor('landing');
    await page.evaluate(() => { window.location.hash = '#/b'; });
    await t.waitUntil(() => window.location.hash === '' && document.querySelector('[data-testid="landing"]'));
    // Scrolling alone moves the steps too.
    await page.evaluate(() => { const s = document.getElementById('how'); window.scrollTo({ top: s.offsetTop + s.offsetHeight - window.innerHeight - 40, behavior: 'instant' }); });
    await t.waitUntil(() => document.querySelector('[data-testid="how-3"]').getAttribute('aria-pressed') === 'true');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    t.assert(await page.evaluate(() => !document.querySelector('.opts') && document.querySelector('[data-testid="ref-continue"]').classList.contains('cta')), 'presenter panel gone, Slide button on');
    await t.click('nav-pay');
    await t.waitUntil(() => document.activeElement?.dataset.testid === 'ref-input');
  }
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.reload();
  await t.waitFor('landing');
  t.assert(await page.evaluate(() => !document.querySelector('.fx-wait, .is-entering')), 'reduced motion still animates the entrance');
  await check('concept-reduced');
  await page.emulateMediaFeatures([]);
  t.assert(!problems.length, problems.join('\n'));
}
