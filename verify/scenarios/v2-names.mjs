// v2-names (V2 Task 6, design C6): the MBA view says Borrowers, Payment plans and Payments.
// As Admin, for every MBA route in design §5 (V1's 21, on cr_sb, pf_sbq3, ac_juan, ar_juan and the
// first request, payment and exception in state) plus Home, and for the other tabs and steps those
// routes show: every text node in <main> (option text and screen-reader text included), with the
// record IDs (MBA-ARR / TXN / REQ / REF) taken out, must not say "arrangement(s)" or
// "transaction(s)". The page titles are Borrowers, Payment plans, Payments and Full dashboard, and
// the menu uses the same names.
// Text people wrote into records (contact notes, audit details, plan-history notes, exception
// texts) is also taken out, exactly as stored: it is data, not the view's wording, and V1's seeded
// records must stay unchanged (test/person.test.js pins them). Each such text is logged.

const FORBIDDEN = /\b(arrangements?|transactions?)\b/i;
const IDS = /MBA-(ARR|TXN|REQ|REF)-[\d-]+/g;

const TITLES = { '#/m/accounts': 'Borrowers', '#/m/arrangements': 'Payment plans', '#/m/transactions': 'Payments', '#/m/dashboard': 'Full dashboard' };

export default async function v2Names(page, t) {
  await page.select('[data-testid="role-switcher"]', 'admin');
  await t.waitUntil(() => window.__MBA__.store.get().role === 'admin');

  const first = await t.state((s) => ({
    request: Object.keys(s.requests).sort()[0],
    payment: Object.values(s.payments).sort((a, b) => (a.id < b.id ? -1 : 1))[0].attemptId,
    exception: Object.keys(s.exceptions).sort()[0],
  }));
  // Stored free text that uses an old name (it is shown as written).
  const stored = (await t.state((s) => {
    const out = new Set();
    for (const c of Object.values(s.contactAttempts)) if (c.note) out.add(c.note);
    for (const a of s.audit) if (a.detail) out.add(a.detail);
    for (const arr of Object.values(s.arrangements)) for (const e of arr.history || []) if (e.note) out.add(e.note);
    for (const e of Object.values(s.exceptions)) { if (e.detail) out.add(e.detail); if (e.note) out.add(e.note); }
    return [...out];
  })).filter((x) => FORBIDDEN.test(x)).sort((a, b) => b.length - a.length);
  const strippedSeen = new Set();

  /** Every view to read: [label, hash, optional testid to click after the route opens]. */
  const views = [
    ['home', '#/m/home'],
    ['dashboard', '#/m/dashboard'],
    ['creditors', '#/m/creditors'],
    ['creditors/new', '#/m/creditors/new'],
    ['creditors/:id', '#/m/creditors/cr_sb'],
    ['portfolios', '#/m/portfolios'],
    ['portfolios/:id', '#/m/portfolios/pf_sbq3'],
    ['portfolios/:id imports tab', '#/m/portfolios/pf_sbq3', 'tab-imports'],
    ['portfolios/:id recovery tab', '#/m/portfolios/pf_sbq3', 'tab-recovery'],
    ['portfolios/:id/import', '#/m/portfolios/pf_sbq3/import'],
    ['portfolios/:id/import step 2', '#/m/portfolios/pf_sbq3/import', 'import-next'],
    ['accounts', '#/m/accounts'],
    ['accounts/:id', '#/m/accounts/ac_juan'],
    ...['contacts', 'arrangement', 'requests', 'transactions', 'audit'].map((tab) => [`accounts/:id ${tab} tab`, '#/m/accounts/ac_juan', `tab-${tab}`]),
    ['arrangements', '#/m/arrangements'],
    ['arrangements/new', '#/m/arrangements/new'],
    ['arrangements/new?account', '#/m/arrangements/new?account=ac_mark'],
    ['arrangements/:id', '#/m/arrangements/ar_juan'],
    ['requests', '#/m/requests'],
    ['requests/:id', `#/m/requests/${first.request}`],
    ['transactions', '#/m/transactions'],
    ['transactions/:id', `#/m/transactions/${first.payment}`],
    ['reconciliation', '#/m/reconciliation'],
    ['reconciliation payouts tab', '#/m/reconciliation?tab=payouts'],
    ['reconciliation/:id', `#/m/reconciliation/${first.exception}`],
    ['reports', '#/m/reports'],
    ['remittances', '#/m/remittances'],
    ['settings', '#/m/settings'],
  ];

  const bad = [];
  for (const [label, hash, click] of views) {
    await t.goto(hash);
    await t.waitFor('page-title');
    if (click) await t.click(click);
    const text = await page.evaluate(() => {
      const main = document.getElementById('main');
      const parts = [];
      const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) parts.push(walk.currentNode.nodeValue);
      return parts.join(' ').replace(/\s+/g, ' ');
    });
    t.assert(text.length > 100, `${label}: main has only ${text.length} characters`);
    let clean = text.replace(IDS, '');
    for (const x of stored) {
      if (!clean.includes(x)) continue;
      strippedSeen.add(x);
      clean = clean.split(x).join(' ');
    }
    const hits = [];
    const re = new RegExp(FORBIDDEN.source, 'gi');
    for (let m; (m = re.exec(clean));) hits.push(`…${clean.slice(Math.max(0, m.index - 40), m.index + 40)}…`);
    if (hits.length) bad.push(`${label} (${hash}): ${hits.slice(0, 4).join(' | ')}${hits.length > 4 ? ` (+${hits.length - 4})` : ''}`);
    if (TITLES[hash] && !click) {
      const title = await t.textOf('page-title');
      t.assert(title === TITLES[hash], `${hash}: page title "${title}", want "${TITLES[hash]}"`);
    }
  }
  t.assert(!bad.length, `old names in the MBA view:\n  ${bad.join('\n  ')}`);

  // The menu uses the same names.
  const labels = await page.$$eval('[data-testid="mba-nav"] .mnav-label', (els) => els.map((e) => e.textContent.trim()));
  t.assert(['Home', 'Borrowers', 'Payment plans', 'Payments', 'More tools'].every((x) => labels.includes(x)), `menu labels: ${labels.join(', ')}`);
  t.log(`${views.length} views read as Admin; titles: ${Object.values(TITLES).join(', ')}`);
  t.log(`stored text shown as written (data, not the view's wording): ${[...strippedSeen].map((x) => `"${x}"`).join('; ') || 'none'}`);
}
