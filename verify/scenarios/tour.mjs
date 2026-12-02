// tour (V2 Task 9, design §7.6, §12): the one-minute MBA tour, started on demand only (C9).
//   - Home's home-tour-start → six stops in order ("n of 6", each stop's own words, its element
//     highlighted); tour-back goes back a stop; Tab stays inside the tour.
//   - Esc closes it, and focus returns to home-tour-start (Esc is not "taken").
//   - tour-done marks it taken: the card then says "Take the tour again".
//   - Help → help-tour starts it (from another page it opens Home first); tour-skip marks it taken.
//   - Demo tools → demo-start-tour starts it; at 375 px the menu stops are the phone dock, and every
//     one of the six stops has its card and its element on screen (Task 12).
//   - "Not now" hides the card, also after a reload; Reset demo brings the original card back.

import { TOUR_STOPS, NARROW_TARGETS } from '../../src/ui/tour.js';

const flags = (page) => page.evaluate(() => JSON.parse(window.localStorage.getItem('mba-portal-v2:tour') || 'null'));

/** The highlight's box contains the element's (the element is on screen and ringed). */
async function ringed(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const spot = document.querySelector('.tour-spot');
    if (!el || !spot || getComputedStyle(spot).display === 'none') return false;
    const a = el.getBoundingClientRect();
    const b = spot.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    // the part of the element on screen sits inside the highlight (which stays 2 px inside the
    // screen's edges, so its ring is always visible)
    return b.left <= Math.max(2, a.left) + 1 && b.top <= Math.max(2, a.top) + 1
      && b.right >= Math.min(vw - 2, a.right) - 1 && b.bottom >= Math.min(vh - 2, a.bottom) - 1;
  }, selector);
}

/** ringed(), once the highlight has finished gliding there (200 ms): checked for up to 2 s. */
async function ringedSoon(page, t, selector) {
  const end = Date.now() + 2000;
  while (Date.now() < end) {
    if (await ringed(page, selector)) return true;
    await t.sleep(50);
  }
  return false;
}

export default async function tour(page, t) {
  const focused = () => page.evaluate(() => document.activeElement?.dataset?.testid || document.activeElement?.tagName);

  // Never on its own: Home opens with the card, and no tour.
  await t.waitFor('home-tour-card');
  t.assert(!(await t.exists('tour')), 'the tour must not start on its own');
  t.assert((await t.textOf('home-tour-card')).includes('First time here?'), `card: ${await t.textOf('home-tour-card')}`);

  // ---- six stops, in order -----------------------------------------------------------------------
  await page.focus('[data-testid="home-tour-start"]');
  await t.click('home-tour-start');
  await t.waitFor('tour');
  t.assert(await page.$eval('[data-testid="tour"]', (n) => n.getAttribute('role') === 'dialog' && n.getAttribute('aria-modal') === 'true'), 'the tour is a modal dialog');
  for (let i = 0; i < TOUR_STOPS.length; i++) {
    const stop = TOUR_STOPS[i];
    await t.waitForText('tour-step', `${i + 1} of 6`);
    t.assert((await t.textOf('tour-title')) === stop.title, `stop ${i + 1} title: ${await t.textOf('tour-title')}`);
    t.assert((await t.textOf('tour-text')) === stop.text, `stop ${i + 1} text: ${await t.textOf('tour-text')}`);
    t.assert(await ringedSoon(page, t, stop.target), `stop ${i + 1} (${stop.id}) does not highlight ${stop.target}`);
    if (i === 0) {
      t.assert(!(await t.exists('tour-back')), 'no Back on the first stop');
      // Tab stays in the tour.
      for (let k = 0; k < 4; k++) await page.keyboard.press('Tab');
      t.assert(await page.evaluate(() => document.querySelector('[data-testid="tour"]').contains(document.activeElement)), `Tab left the tour: ${await focused()}`);
      await t.screenshot('tour-stop1-1440');
    }
    if (i === 2) {
      // Back works, then on again.
      await t.click('tour-back');
      await t.waitForText('tour-step', '2 of 6');
      t.assert((await t.textOf('tour-title')) === TOUR_STOPS[1].title, 'Back shows the previous stop');
      await t.click('tour-next');
      await t.waitForText('tour-step', '3 of 6');
      await t.screenshot('tour-stop3-1440');
    }
    if (i < TOUR_STOPS.length - 1) {
      t.assert(await t.exists('tour-skip'), `stop ${i + 1} has Skip`);
      await t.click('tour-next');
    }
  }
  t.assert(!(await t.exists('tour-next')) && await t.exists('tour-done'), 'the last stop ends with Done');
  await t.screenshot('tour-stop6-1440');
  await t.click('tour-done');
  t.assert(!(await t.exists('tour')), 'Done closes the tour');
  t.assert(JSON.stringify(await flags(page)) === '{"taken":true,"dismissed":false}', `flags after Done: ${JSON.stringify(await flags(page))}`);
  await t.waitForText('home-tour-card', 'again');
  t.assert((await t.textOf('home-tour-start')) === 'Take the tour again', `start button after Done: ${await t.textOf('home-tour-start')}`);
  await t.waitUntil(() => document.activeElement?.dataset?.testid === 'home-tour-start');

  // ---- Esc closes it, focus returns to the button that started it ---------------------------------
  await t.click('home-tour-start');
  await t.waitFor('tour');
  await t.click('tour-next');
  await page.keyboard.press('Escape');
  await t.settle();
  t.assert(!(await t.exists('tour')), 'Esc closes the tour');
  await t.waitUntil(() => document.activeElement?.dataset?.testid === 'home-tour-start');
  t.log(`Esc → focus on ${await focused()}`);

  // ---- Help → Take the tour (from another page: Home first); Skip marks it taken ------------------
  await t.goto('#/m/transactions');
  await t.waitFor('page-title');
  await t.click('help');
  await t.waitFor('help-menu');
  await t.click('help-tour');
  await t.waitFor('tour');
  t.assert((await page.evaluate(() => window.location.hash)) === '#/m/home', 'the tour opens on Home');
  t.assert((await t.textOf('tour-step')) === '1 of 6', 'Help starts at the first stop');
  await t.click('tour-skip');
  t.assert(!(await t.exists('tour')), 'Skip closes the tour');
  await t.waitUntil(() => document.activeElement?.dataset?.testid === 'help');

  // ---- Demo tools → Start the MBA tour; at 375 px the menu stop is the phone dock ----------------
  await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1 });
  await t.settle();
  await t.click('demo-tools');
  await t.waitFor('demo-drawer');
  await t.click('demo-start-tour');
  await t.waitFor('tour');
  t.assert(!(await t.exists('demo-drawer')), 'the drawer closes when the tour starts');
  // Task 12: all six stops at 375 px. On a phone the top bar scrolls with the page, so after the
  // first stops scroll down, Search and Viewing as must be brought back on screen; each stop's card
  // (with its Next / Back) and its element must be on screen, or a phone has no way on (no Esc key).
  const onScreen = (sel) => page.$eval(sel, (n) => { const r = n.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
  for (let i = 0; i < TOUR_STOPS.length; i++) {
    const stop = TOUR_STOPS[i];
    const target = NARROW_TARGETS[stop.id] || stop.target;
    await t.waitForText('tour-step', `${i + 1} of 6`);
    t.assert(await ringedSoon(page, t, target), `at 375 px stop ${i + 1} (${stop.id}) does not highlight ${target}`);
    const card = await onScreen('[data-testid="tour"]');
    t.assert(card.left >= 0 && card.right <= 375 && card.top >= 0 && card.bottom <= 812, `at 375 px the stop ${i + 1} card is off screen: ${JSON.stringify(card)}`);
    const el = await onScreen(target);
    t.assert(el.bottom > 0 && el.top < 812, `at 375 px the stop ${i + 1} element ${target} is off screen: ${JSON.stringify(el)}`);
    if (i === 0) await t.screenshot('tour-stop1-375');
    if (i === 2) await t.screenshot('tour-stop3-375');
    if (i === 4) await t.screenshot('tour-stop5-375');
    if (i < TOUR_STOPS.length - 1) await t.click('tour-next');
  }
  t.assert(NARROW_TARGETS.menu === '[data-testid="mba-dock"]' && NARROW_TARGETS.more === '[data-testid="dock-more"]', 'at 375 px the menu stops are the phone dock');
  await t.screenshot('tour-stop6-375');
  await page.keyboard.press('Escape');
  await t.settle();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await t.settle();

  // ---- Not now hides the card (also after a reload); Reset demo brings the original card back ---
  await t.goto('#/m/home');
  await t.click('home-tour-dismiss');
  t.assert(!(await t.exists('home-tour-card')), 'Not now hides the card');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.appReady === '1');
  await t.waitFor('home');
  t.assert(!(await t.exists('home-tour-card')), 'the card stays hidden after a reload');
  await t.click('demo-tools');
  await t.click('reset-demo');
  await t.waitFor('reset-confirm');
  await t.click('reset-confirm-ok');
  await t.waitFor('reset-toast');
  await t.waitFor('home-tour-card');
  t.assert((await t.textOf('home-tour-card')).includes('First time here?'), `after Reset demo: ${await t.textOf('home-tour-card')}`);
  t.assert((await t.textOf('home-tour-start')) === 'Start the tour', `start button after Reset demo: ${await t.textOf('home-tour-start')}`);
  t.assert((await flags(page)) === null, 'Reset demo forgets the tour');
  t.log('6 stops; Back; Esc → home-tour-start; Done → "again"; Help → tour (Skip → help); Demo tools → tour (375: dock); Not now; Reset demo → card back');
}
