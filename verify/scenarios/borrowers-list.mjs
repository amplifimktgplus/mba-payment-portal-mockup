// borrowers-list (review R5; design §11 tap targets, §6): the quick filters in the Borrowers list's
// header ("N in the unassigned queue", "N disputed") are tap targets of 44 px or more at 1440, 768 and
// 375 px, still pill-shaped like the other chips, and each still filters the list: the filter bar
// shows the filter and the table holds exactly the rows its count names.

const QUICK = ['quick-unassigned', 'quick-disputed'];

export default async function borrowersList(page, t) {
  const want = await t.state((s) => {
    const all = Object.values(s.accounts);
    return { unassigned: all.filter((a) => !a.assigneeId).length, disputed: all.filter((a) => a.status === 'disputed').length };
  });
  await t.goto('#/m/accounts');
  await t.waitFor('accounts-list');

  // ---- 44 px or more, pill-shaped, at every width (the 375 px header wraps them onto their own line)
  for (const w of [1440, 768, 375]) {
    await page.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
    await t.settle();
    // Measure the settled page: the page's entrance rise scales it briefly, and under load a
    // measurement could land mid-animation (seen once at 375 px: 100×43.x px).
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), { timeout: 3000, polling: 50 }).catch(() => {});
    const boxes = await page.$$eval(QUICK.map((id) => `[data-testid="${id}"]`).join(','), (els) => els.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.testid, w: r.width, h: r.height, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) };
    }));
    t.assert(boxes.length === QUICK.length, `quick filters on the page at ${w}px: ${boxes.map((b) => b.id)}`);
    for (const b of boxes) {
      t.assert(b.h >= 44 && b.w >= 44, `${b.id} at ${w}px is ${Math.round(b.w)}×${Math.round(b.h)} px, under the 44 px tap target`);
      t.assert(b.radius >= b.h / 2 - 0.5, `${b.id} at ${w}px is not a pill like the other chips (radius ${b.radius}px, height ${Math.round(b.h)}px)`);
    }
    t.log(`${w}px: ${boxes.map((b) => `${b.id} ${Math.round(b.w)}×${Math.round(b.h)}`).join(', ')}`);
    if (w === 375) await t.screenshot('borrowers-quick-filters-375');
  }
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await t.settle();
  await t.screenshot('borrowers-quick-filters-1440');

  // ---- each still filters the list
  const total = async () => {
    const txt = await t.text('[data-testid="accounts-table"] .tbl-count');
    const m = /of ([\d,]+)$/.exec(txt) || /^([\d,]+) records?$/.exec(txt);
    t.assert(m, `table count: ${txt}`);
    return Number(m[1].replace(/,/g, ''));
  };
  t.assert((await t.textOf('quick-disputed')) === `${want.disputed} disputed`, `quick-disputed: ${await t.textOf('quick-disputed')}`);
  await t.click('quick-disputed');
  t.assert((await page.$eval('[data-testid="accounts-filter-status"]', (s) => s.value)) === 'disputed', 'the filter bar shows Status: disputed');
  t.assert((await total()) === want.disputed, `disputed rows: ${await total()} of ${want.disputed}`);
  t.assert((await t.textOf('quick-unassigned')) === `${want.unassigned} in the unassigned queue`, `quick-unassigned: ${await t.textOf('quick-unassigned')}`);
  await t.click('quick-unassigned');
  t.assert((await page.$eval('[data-testid="accounts-filter-assigneeId"]', (s) => s.value)) === '__none', 'the filter bar shows the unassigned queue');
  t.assert((await page.$eval('[data-testid="accounts-filter-status"]', (s) => s.value)) === '', 'the unassigned queue clears the status filter');
  t.assert((await total()) === want.unassigned, `unassigned rows: ${await total()} of ${want.unassigned}`);
  t.log(`filters: ${want.disputed} disputed, ${want.unassigned} unassigned`);
}
