// role-homes (V2 Task 5, design §7.2, §12): Home's tiles and counts for all four roles.
// For each role, switched through the role-switcher select:
//   - the home-task-* tiles are the role's four tasks, in order (TASKS_BY_ROLE);
//   - the attention items and counts are the ones src/core/home.js computes from the seed;
//   - each list-type item's button opens its list, filtered: the chip names the item and
//     list-count (every matching row, not the page size) equals the item's count.
//     #/m/task/... links are skipped here: Task 7 builds those routes.
// Also: See full dashboard, the tour card (Task 9 wired its start button; Not now hides it), removing a
// filter chip, and "All clear" when nothing needs the role.

import { TASKS_BY_ROLE, attentionItems } from '../../src/core/home.js';
import { createSeedState } from '../../src/data/seed.js';

const ROLES = ['agent', 'supervisor', 'finance', 'admin'];
const SEED = createSeedState(); // the scenario changes no data until the last step

const num = (text) => Number.parseInt(String(text).replace(/,/g, ''), 10);

export default async function roleHomes(page, t) {
  const hash = () => page.evaluate(() => window.location.hash);
  const testids = (prefix) => page.$$eval(`[data-testid^="${prefix}"]`, (els, p) => els.map((e) => e.dataset.testid)
    .filter((id) => /^[a-z0-9-]+$/.test(id.slice(p.length)) && !id.endsWith('-count') && !id.endsWith('-action')), prefix);

  // The demo opens on Home, as Agent (design C8, §7.1).
  await t.waitFor('home');
  t.assert((await hash()) === '#/m/home', `boot route ${await hash()}`);

  for (const role of ROLES) {
    await page.select('[data-testid="role-switcher"]', role);
    await t.settle();
    t.assert((await t.state((s) => s.role)) === role, `role is not ${role}`);
    await t.goto('#/m/home');
    await t.waitFor('home-tasks');

    // Tiles: the role's four tasks, in order.
    const tiles = await testids('home-task-');
    const want = TASKS_BY_ROLE[role].map((x) => `home-task-${x.id}`);
    t.assert(JSON.stringify(tiles) === JSON.stringify(want), `${role} tiles ${JSON.stringify(tiles)}, want ${JSON.stringify(want)}`);
    for (const task of TASKS_BY_ROLE[role]) {
      const href = await page.$eval(`[data-testid="home-task-${task.id}"]`, (a) => a.getAttribute('href'));
      t.assert(href === task.href, `${role} ${task.id} href ${href}`);
    }

    // Attention: the items and counts computed from state.
    const items = attentionItems(SEED, role);
    const shown = await testids('attention-');
    t.assert(JSON.stringify(shown) === JSON.stringify(items.map((x) => `attention-${x.id}`)), `${role} attention ${JSON.stringify(shown)}`);
    t.assert(items.length >= 1 && items.length <= 4, `${role}: ${items.length} items`);
    const primaries = await page.$$eval('[data-testid="home-attention"] .btn-primary', (els) => els.length);
    t.assert(primaries === 1, `${role}: ${primaries} primary buttons in Needs your attention`);

    const checked = [];
    for (const x of items) {
      const count = num(await t.textOf(`attention-${x.id}-count`));
      t.assert(count === x.count, `${role} ${x.id}: shows ${count}, state says ${x.count}`);
      const href = await page.$eval(`[data-testid="attention-${x.id}-action"]`, (a) => a.getAttribute('href'));
      t.assert(href === x.href, `${role} ${x.id}: href ${href}, want ${x.href}`);
      if (href.startsWith('#/m/task/')) { checked.push(`${x.id} ${count} (task link, Task 7)`); continue; }

      await t.click(`attention-${x.id}-action`);
      await t.waitUntil((h) => window.location.hash === h, { arg: href });
      await t.waitFor('list-count');
      const rows = num(await t.textOf('list-count'));
      t.assert(rows === count, `${role} ${x.id}: Home says ${count}, the list shows ${rows} (${await t.textOf('list-count')})`);
      if (x.id !== 'exceptions') { // the reconciliation queue is the page's own view: a count, no chip
        const chip = await t.textOf('filter-chip');
        t.assert(chip === x.title, `${role} ${x.id}: chip "${chip}"`);
      }
      checked.push(`${x.id} ${count} = ${await t.textOf('list-count')}`);
      await t.goto('#/m/home');
      await t.waitFor('home-attention');
    }
    t.log(`${role}: ${tiles.length} tiles; ${checked.join(' · ')}`);
  }

  // Removing the chip opens the whole list (as Agent: the loop above ended as Admin, who has no
  // late-installments item).
  await page.select('[data-testid="role-switcher"]', 'agent');
  await t.goto('#/m/home');
  await t.click('attention-late-action');
  await t.waitFor('filter-chip');
  await t.click('filter-chip-remove');
  await t.waitUntil(() => window.location.hash === '#/m/arrangements');
  t.assert(!(await t.exists('filter-chip')), 'the chip is still there after removing it');
  const all = await t.state((s) => Object.keys(s.arrangements).length);
  t.assert((await t.textOf('arr-table')).includes(`of ${all.toLocaleString('en-US')}`), `the unfiltered list does not show all ${all} plans`);

  // At a glance → Full dashboard; the tour card.
  await t.goto('#/m/home');
  await t.click('home-full-dashboard');
  await t.waitUntil(() => window.location.hash === '#/m/dashboard');
  await t.waitFor('kpi-collected-value');
  await t.goto('#/m/home');
  await t.waitFor('home-tour-card');
  t.assert(await page.$eval('[data-testid="home-tour-start"]', (b) => b.offsetParent !== null), 'the tour start button shows (Task 9 wired it)');
  await t.click('home-tour-dismiss');
  t.assert(!(await t.exists('home-tour-card')), 'Not now did not hide the tour card');

  // All clear: with nothing to do, Finance's card says so.
  await page.select('[data-testid="role-switcher"]', 'finance');
  await page.evaluate(() => window.__MBA__.store.set((d) => {
    for (const e of Object.values(d.exceptions)) e.status = 'resolved';
    for (const a of Object.values(d.attempts)) if (a.status === 'pending') a.status = 'paid';
  }));
  await t.settle();
  await t.waitFor('home-all-clear');
  t.assert((await t.textOf('home-all-clear')) === 'All clear: nothing needs you right now.', `all clear text: ${await t.textOf('home-all-clear')}`);
  t.assert(await t.exists('home-attention'), 'home-attention must stay (the tour points at it)');
  await t.screenshot('home-finance-all-clear-1440');
}
