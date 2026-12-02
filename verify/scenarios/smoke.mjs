// Smoke (plan Task 4; V2 Tasks 5–6, 11): no console errors; the short menu's four main items and the
// seven More tools pages each show a non-empty page title; More tools opens on click, stays open on
// its pages and shows its badge sum when closed; the Full dashboard lights Home; the view toggle
// switches views and restores each view's last route; role switcher, global search (also by mobile,
// with the "3 loans" chip), Help → What each section does, notifications and Demo tools work (no
// Look switch; Juan's shortcut opens his inbox with one email); the phone dock at 375 px; Reset
// demo restores the seed (role "Agent", the MBA view on #/m/home).

const MAIN = ['home', 'accounts', 'arrangements', 'transactions'];
const MORE = ['requests', 'creditors', 'portfolios', 'reconciliation', 'reports', 'remittances', 'settings'];
const BANNER = 'DEMO — no real payments · simulated PayMongo test mode';

/**
 * Opens a menu page by clicking its item (V2 Task 6): an item inside More tools is clicked after
 * More tools is opened, unless it is open already. Other scenarios import this.
 */
export async function openNav(page, t, id) {
  if (MORE.includes(id)) {
    const open = await page.$eval('[data-testid="nav-more"]', (b) => b.getAttribute('aria-expanded'));
    if (open !== 'true') await t.click('nav-more');
  }
  await t.click(`nav-${id}`);
}

/** The Full dashboard (V1's Dashboard): Home → See full dashboard. */
export async function openDashboard(page, t) {
  await t.click('nav-home');
  await t.click('home-full-dashboard');
  await t.waitUntil(() => window.location.hash === '#/m/dashboard');
}

export default async function smoke(page, t) {
  const hash = () => page.evaluate(() => window.location.hash);
  const expanded = () => page.$eval('[data-testid="nav-more"]', (b) => b.getAttribute('aria-expanded'));

  // Boot: default route (V2 Task 5: Home, design §7.1), banner, header.
  await t.waitFor('page-title');
  t.assert((await hash()) === '#/m/home', `boot route is ${await hash()}`);
  t.assert((await t.textOf('banner-text')) === BANNER, `banner text: ${await t.textOf('banner-text')}`);
  t.assert(await t.exists('img.lockup-logo'), 'logo missing');

  // The four main items render a titled page, mark themselves current and change the hash; More
  // tools stays closed on them.
  for (const id of MAIN) {
    await t.click(`nav-${id}`);
    await t.waitUntil((want) => window.location.hash === want, { arg: `#/m/${id}` });
    const title = await t.textOf('page-title');
    t.assert(title && title.length > 0, `nav-${id}: empty page title`);
    const current = await page.$eval(`[data-testid="nav-${id}"]`, (a) => a.getAttribute('aria-current'));
    t.assert(current === 'page', `nav-${id}: aria-current=${current}`);
    t.assert((await expanded()) === 'false', `More tools is open on ${id}`);
    t.log(`nav-${id} → "${title}"`);
  }

  // More tools, closed: its badge is the sum of its pages' badges (Reconciliation's open exceptions).
  const openExc = await t.state((s) => Object.values(s.exceptions).filter((e) => e.status !== 'resolved').length);
  t.assert((await t.text('[data-testid="nav-more"] .mnav-count')) === String(openExc), `More tools badge ${await t.text('[data-testid="nav-more"] .mnav-count')}, want ${openExc}`);
  t.assert(!(await page.$eval('[data-testid="nav-settings"]', (a) => a.offsetParent !== null)), 'More tools pages are visible while it is closed');

  // More tools opens on click; each of its seven pages renders a titled page and keeps it open.
  for (const id of MORE) {
    await openNav(page, t, id);
    await t.waitUntil((want) => window.location.hash === want, { arg: `#/m/${id}` });
    const title = await t.textOf('page-title');
    t.assert(title && title.length > 0, `nav-${id}: empty page title`);
    const current = await page.$eval(`[data-testid="nav-${id}"]`, (a) => a.getAttribute('aria-current'));
    t.assert(current === 'page', `nav-${id}: aria-current=${current}`);
    t.assert((await expanded()) === 'true', `More tools is closed on ${id}`);
    t.log(`More tools → nav-${id} → "${title}"`);
  }
  // It can still be closed by hand, and opened again.
  await t.click('nav-more');
  t.assert((await expanded()) === 'false', 'More tools did not close on click');
  await t.click('nav-more');
  t.assert((await expanded()) === 'true', 'More tools did not open on click');

  // Home → See full dashboard; the Full dashboard lights Home.
  await openDashboard(page, t);
  t.assert((await t.textOf('page-title')) === 'Full dashboard', `dashboard title: ${await t.textOf('page-title')}`);
  t.assert(await page.$eval('[data-testid="nav-home"]', (a) => a.classList.contains('is-on')), 'Home is not lit on the Full dashboard');
  await t.screenshot('shell-mba-1440');

  // Toggle to Borrower: lands on #/b, shows a borrower screen root with data-screen.
  await t.click('view-borrower');
  await t.waitFor('[data-screen]');
  t.assert((await hash()).startsWith('#/b'), `borrower hash ${await hash()}`);
  t.assert(await t.exists('[data-testid="view-borrower"][aria-pressed="true"]'), 'borrower toggle not pressed');
  await t.screenshot('shell-borrower-1440');

  // Toggle back: restores the MBA view's last route.
  await t.click('view-mba');
  await t.waitUntil(() => window.location.hash === '#/m/dashboard');
  await openNav(page, t, 'settings');
  await t.click('view-borrower');
  await t.click('view-mba');
  await t.waitUntil(() => window.location.hash === '#/m/settings');
  t.log('toggle restores lastRoute.mba = #/m/settings');

  // Unknown route → redirected to a real one.
  await t.goto('#/nowhere');
  await t.waitUntil(() => window.location.hash === '#/m/settings');

  // Help → What each section does: one line per menu item.
  await t.click('help');
  await t.waitFor('help-menu');
  await t.click('help-sections');
  await t.waitFor('sections-modal');
  const rows = await page.$$eval('[data-testid^="section-help-"]', (els) => els.map((e) => e.dataset.testid.slice('section-help-'.length)));
  t.assert(JSON.stringify(rows) === JSON.stringify([...MAIN, ...MORE]), `sections listed: ${rows}`);
  t.assert((await t.textOf('section-help-accounts')).includes('Everyone MBA collects from, with their loans and history'), 'Borrowers help line');
  await page.keyboard.press('Escape');
  await t.settle();
  t.assert(!(await t.exists('sections-modal')), 'Escape did not close What each section does');

  // Role switcher.
  await page.select('[data-testid="role-switcher"]', 'supervisor');
  await t.settle();
  t.assert((await t.state((s) => s.role)) === 'supervisor', 'role did not change to supervisor');
  await t.waitFor('role-toast');

  // Global search by mobile number: Juan's three loans, each marked "3 loans".
  await t.type('global-search', '0917 123 7310');
  for (const id of ['ac_juan', 'ac_juan_dl', 'ac_juan_tc']) {
    t.assert((await t.textOf(`search-loans-${id}`)) === '3 loans', `search-loans-${id}: ${await t.textOf(`search-loans-${id}`)}`);
  }
  // … and by name → account route.
  await t.type('global-search', 'Juan');
  await t.click('search-result-ac_juan');
  await t.waitUntil(() => window.location.hash === '#/m/accounts/ac_juan');
  t.assert((await t.textOf('page-title')).length > 0, 'account page title empty');

  // Notifications dropdown.
  const before = await t.state((s) => s.notifications.filter((n) => !n.read).length);
  await t.click('notifications');
  await t.waitFor('notif-panel');
  const after = await t.state((s) => s.notifications.filter((n) => !n.read).length);
  t.assert(after === 0, `opening notifications should mark read (before ${before}, after ${after})`);
  await page.mouse.click(700, 600);
  await t.settle();
  t.assert(!(await t.exists('notif-panel')), 'notifications panel did not close on outside click');

  // The phone dock (768 px and below): the four main places and More, which opens the menu drawer.
  t.assert(!(await page.$eval('[data-testid="mba-dock"]', (n) => n.offsetParent !== null || getComputedStyle(n).display !== 'none')), 'the dock shows at 1440');
  await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1 });
  await t.settle();
  await t.click('dock-arrangements');
  await t.waitUntil(() => window.location.hash === '#/m/arrangements');
  t.assert(await page.$eval('[data-testid="dock-arrangements"]', (a) => a.classList.contains('is-on')), 'dock-arrangements is not lit');
  await t.click('dock-more');
  await t.waitUntil(() => document.querySelector('[data-testid="mba-layout"]').classList.contains('nav-open'));
  t.assert((await expanded()) === 'true', 'dock More did not open More tools');
  await t.click('nav-reports');
  await t.waitUntil(() => window.location.hash === '#/m/reports');
  t.assert(!(await page.$eval('[data-testid="mba-layout"]', (n) => n.classList.contains('nav-open'))), 'the drawer stayed open after choosing a page');
  await t.screenshot('shell-mba-dock-375');
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await t.settle();

  // Demo tools (V2 Task 11): no Look switch (design C7, one look); Start the MBA tour (Task 9).
  await t.click('demo-tools');
  await t.waitFor('demo-drawer');
  t.assert(!(await t.exists('look-switch')), 'Demo tools must not offer the Look switch');
  t.assert(await t.exists('demo-start-tour'), 'Demo tools: Start the MBA tour is missing');
  t.assert((await t.textOf('demo-clock')).includes('Nov 26, 2026, 10:00 AM'), 'demo clock text');
  // Juan's shortcut, "QR journey · 3 loans": Demo tools send his email as the agent (whatever the
  // role: Supervisor here), then his demo inbox opens with that one email. A second press sends
  // nothing more. The email's link opens a fresh borrower session (B1).
  const demoSends = () => t.state((st) => st.audit.filter((a) => a.action === 'request.send' && a.role === 'agent' && a.detail === 'Demo tools sent the email as the agent').length);
  const inboxEmails = () => page.$$eval('[data-testid^="inbox-email-"]', (els) => els.length);
  t.assert((await t.textOf('hero-juan')).includes('QR journey · 3 loans'), `hero-juan: ${await t.textOf('hero-juan')}`);
  await t.click('hero-juan');
  await t.waitUntil(() => window.location.hash === '#/b/inbox?account=ac_juan');
  await t.waitFor('inbox');
  t.assert(!(await t.exists('demo-drawer')), 'drawer should close after picking a hero');
  t.assert((await inboxEmails()) === 1, `Juan's inbox should hold one email, has ${await inboxEmails()}`);
  t.assert((await demoSends()) === 1, `one email sent by Demo tools as the agent, got ${await demoSends()}`);
  await t.click('demo-tools');
  await t.click('hero-juan');
  await t.waitFor('inbox');
  t.assert((await inboxEmails()) === 1 && (await demoSends()) === 1, 'a second press must not send a second email');
  await t.click('inbox-open');
  await t.waitUntil(() => window.location.hash.startsWith('#/b/t/'));
  await t.waitFor('[data-screen="B1"]');

  // Ben is an MBA-view scenario.
  await t.click('demo-tools');
  await t.click('hero-ben');
  await t.waitUntil(() => window.location.hash === '#/m/accounts/ac_ben');

  // Reset demo: change things, reset, confirm the seed is back. V2 (design C8, §10; Task 11): role
  // "Agent" (V1: Admin), the MBA view on Home, no borrower session, and Juan's inbox empty again.
  t.assert((await t.state((s) => s.role)) === 'supervisor', 'the role before Reset demo should still be Supervisor');
  await t.click('demo-tools');
  await t.click('delay-manual');
  t.assert((await t.state((s) => s.demo.pendingDelay)) === 'manual', 'pending delay did not switch to manual');
  await t.click('reset-demo');
  await t.waitFor('reset-confirm');
  await t.click('reset-confirm-ok');
  await t.waitFor('reset-toast');
  await t.waitUntil(() => window.location.hash === '#/m/home');
  const s = await t.state((st) => ({
    role: st.role, delay: st.demo.pendingDelay, token: st.borrower.token, verified: st.borrower.verified, mbaRoute: st.lastRoute.mba,
    tick: st.seq.tick, unread: st.notifications.filter((n) => !n.read).length,
    juanEmails: Object.values(st.requests).filter((r) => r.accountId.startsWith('ac_juan')).flatMap((r) => r.deliveries).filter((d) => d.channel === 'email').length,
  }));
  t.assert(s.role === 'agent' && s.delay === 'auto' && s.token === null && !s.verified, `reset did not restore seed: ${JSON.stringify(s)}`);
  t.assert(s.mbaRoute === '#/m/home' && s.juanEmails === 0, `reset: MBA route ${s.mbaRoute}, Juan's emails ${s.juanEmails}`);
  const shown = await page.$eval('[data-testid="role-switcher"]', (sel) => sel.options[sel.selectedIndex].textContent.trim());
  t.assert(shown === 'Agent', `the role switcher shows "${shown}" after Reset demo`);
  t.assert(s.unread === before, `reset did not restore notifications: ${s.unread} vs ${before}`);
  t.log(`reset → ${JSON.stringify(s)}; role switcher "${shown}"`);

  // Reload keeps the place (persistence).
  await t.click('nav-transactions');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.appReady === '1');
  t.assert((await hash()) === '#/m/transactions', `after reload: ${await hash()}`);
}
