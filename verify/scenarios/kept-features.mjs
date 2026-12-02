// kept-features (V2 plan Task 4, design C13). Two things V1 built only in its Midnight look are kept
// in V2, always rendered and restyled in Graphite:
//   1. the Full dashboard: the daily-collections chart with its readout, and the Needs attention card;
//   2. the Payments quick view: a row's eye button (tx-quick-<id>) opens the quick-view panel.
// Count-ups are dropped (C13), so every figure shows its final text as soon as the screen draws.

export default async function keptFeatures(page, t) {
  const hash = () => page.evaluate(() => window.location.hash);
  const fmt = (c) => page.evaluate((x) => window.__MBA__.ctx.kit.formatPHP(x), c);

  // ---- 1. Full dashboard -------------------------------------------------------------------
  await t.goto('#/m/dashboard');
  await t.waitFor('dashboard');
  const want = await page.evaluate(() => {
    const { store, ctx } = window.__MBA__;
    const s = store.get();
    const { clock } = ctx;
    const k = ctx.selectors.kpis(s);
    // Daily collections this month to date: each payment on its paidAt day, less refunds on theirs.
    const month = clock.phtMonth(clock.DEMO_NOW);
    const days = [];
    for (let d = `${month}-01`; d <= clock.DEMO_TODAY; d = clock.addDays(d, 1)) days.push(d);
    const daily = Object.fromEntries(days.map((d) => [d, 0]));
    for (const p of Object.values(s.payments)) {
      const d = p.paidAt && clock.phtDate(p.paidAt);
      if (d && d in daily) daily[d] += p.gross;
      const r = p.refunded && p.refundedAt && clock.phtDate(p.refundedAt);
      if (r && r in daily) daily[r] -= p.gross;
    }
    let approvals = 0;
    for (const a of Object.values(s.arrangements)) if (a.status === 'pending_approval') approvals++;
    const exceptions = Object.values(s.exceptions).filter((e) => e.status !== 'resolved').length;
    return {
      collected: k.collectedThisMonth,
      active: k.activeArrangements,
      days: days.length,
      first: daily[days[0]],
      last: daily[days[days.length - 1]],
      sum: Object.values(daily).reduce((a, b) => a + b, 0),
      approvals,
      exceptions,
    };
  });
  t.assert(want.sum === want.collected, `the days add up to ${want.sum}, collected this month is ${want.collected}`);

  // Final figures at once (no count-up): the hero figure and a KPI tile right after the render.
  t.assert((await t.textOf('kpi-collected-value')) === await fmt(want.collected), `kpi-collected-value: ${await t.textOf('kpi-collected-value')}`);
  t.assert(!(await t.exists('.mnd-ghost')), 'a count-up copy is still drawn over the collected figure');
  const activeText = await t.text('[data-testid="kpi-active"] .kpi-value');
  t.assert(activeText === want.active.toLocaleString('en-US'), `kpi-active shows "${activeText}", want ${want.active}`);

  // The daily chart, and its readout (keyboard): one slider value per day, today last.
  await t.waitFor('hero-chart');
  t.assert(await t.exists('.mnd-chart svg.fx-area'), 'the daily chart is not drawn');
  const slider = await page.$eval('[data-testid="hero-chart"]', (el) => ({ role: el.getAttribute('role'), max: Number(el.getAttribute('aria-valuemax')), now: Number(el.getAttribute('aria-valuenow')) }));
  t.assert(slider.role === 'slider' && slider.max === want.days && slider.now === want.days, `chart slider ${JSON.stringify(slider)}, want ${want.days} days`);
  await page.focus('[data-testid="hero-chart"]');
  await t.settle();
  t.assert(await t.exists('.mnd-chart.is-scrub'), 'focusing the chart does not show its readout');
  const lastTip = await t.text('.mnd-tip-amt');
  t.assert(lastTip === await fmt(want.last), `readout for today: "${lastTip}", want ${await fmt(want.last)}`);
  t.assert((await t.text('.mnd-tip-day')).includes('(so far)'), 'today\'s readout does not say "(so far)"');
  await page.keyboard.press('Home');
  await t.settle();
  const firstTip = await t.text('.mnd-tip-amt');
  const firstValue = await page.$eval('[data-testid="hero-chart"]', (el) => ({ now: el.getAttribute('aria-valuenow'), text: el.getAttribute('aria-valuetext') }));
  t.assert(firstTip === await fmt(want.first) && firstValue.now === '1', `readout for day 1: "${firstTip}" ${JSON.stringify(firstValue)}, want ${await fmt(want.first)}`);
  t.assert(firstValue.text.endsWith(await fmt(want.first)), `aria-valuetext "${firstValue.text}"`);
  await page.keyboard.press('ArrowRight');
  await t.settle();
  t.assert((await page.$eval('[data-testid="hero-chart"]', (el) => el.getAttribute('aria-valuenow'))) === '2', 'ArrowRight does not move the readout');
  t.log(`chart: ${want.days} days, day 1 ${firstTip}, today ${lastTip}; days sum to ${await fmt(want.sum)}`);

  // Needs attention: the two queues, counted from state, each opening its screen.
  await t.waitFor('dash-attention');
  t.assert((await t.textOf('attn-approvals-count')) === String(want.approvals), `approvals ${await t.textOf('attn-approvals-count')}, state has ${want.approvals}`);
  t.assert((await t.textOf('attn-exceptions-count')) === String(want.exceptions), `exceptions ${await t.textOf('attn-exceptions-count')}, state has ${want.exceptions}`);
  await t.click('attn-exceptions');
  await t.waitUntil(() => window.location.hash === '#/m/reconciliation?tab=queue');
  await t.goto('#/m/dashboard');
  await t.click('attn-approvals');
  await t.waitUntil(() => window.location.hash === '#/m/arrangements');
  await t.waitFor('arr-table');
  // The Status column is the row's last chip (an overdue chip can sit in "Next due" before it).
  const statuses = await page.$$eval('[data-testid="arr-table"] tbody tr[data-testid]', (rs) => rs.map((r) => [...r.querySelectorAll('[data-status]')].pop()?.dataset.status));
  t.assert(statuses.length > 0 && statuses.every((st) => st === 'pending_approval'), `Review opens the plans list filtered to approvals: ${[...new Set(statuses)].join(',')}`);
  t.log(`needs attention: ${want.approvals} approvals, ${want.exceptions} exceptions`);
  await t.screenshot('kept-dashboard-1440', { fullPage: true });

  // ---- 2. Payments quick view ---------------------------------------------------------------
  await t.goto('#/m/transactions');
  await t.waitFor('tx-table');
  const id = await page.$eval('[data-testid="tx-table"] tbody tr[data-testid]', (tr) => tr.dataset.testid.replace('tx-row-', ''));
  const att = await t.state(`(s) => { const a = s.attempts['${id}']; return { status: a.status, amount: a.amount }; }`);
  await t.click(`tx-quick-${id}`);
  await t.waitFor('tx-quick-panel');
  t.assert((await hash()) === '#/m/transactions', `the eye button opened a page (${await hash()}) instead of the quick view`);
  t.assert((await t.text('[data-testid="tx-quick-panel"] .modal-title')) === id, 'quick view title is not the transaction id');
  t.assert((await page.$eval('[data-testid="tx-quick-status"]', (c) => c.dataset.status)) === att.status, 'quick view status does not match state');
  const amountText = await t.text('[data-testid="tx-quick-panel"] .mn-qv-money');
  t.assert(amountText === await fmt(att.amount), `quick view amount "${amountText}", want ${await fmt(att.amount)} at once (no count-up)`);
  t.assert(await t.exists('tx-quick-steps'), 'quick view has no status timeline');
  await t.screenshot('kept-quick-view-1440');

  // Esc closes it and focus returns to the row's eye button.
  await page.keyboard.press('Escape');
  await t.waitUntil(() => !document.querySelector('[data-testid="tx-quick-panel"]'));
  const focused = await page.evaluate(() => document.activeElement?.dataset?.testid || null);
  t.assert(focused === `tx-quick-${id}`, `after Esc focus is on ${focused}`);

  // "Open transaction" goes to the full record.
  await t.click(`tx-quick-${id}`);
  await t.waitFor('tx-quick-panel');
  await t.click('tx-quick-open');
  await t.waitUntil((x) => window.location.hash === `#/m/transactions/${x}`, { arg: id });
  await t.waitFor('transaction-detail');
  t.log(`quick view: ${id} (${att.status}, ${amountText}); Esc returns focus; Open transaction → detail`);
}
