// V2 visual gate (plan Task 4). Opens every screen V2 shows, at every screen size, and measures:
//   - the lowest text contrast on the page (every visible text node against its nearest opaque
//     background, or against each stop of a gradient: docs/v2-preview/shoot.mjs's algorithm);
//   - sideways scroll: document scrollWidth − innerWidth;
//   - console errors, page errors and blocked network requests.
//
//   node verify/v2-visual.mjs [--file dist/v2/index.html] [--sizes 1440,1024,768,375] [--only <id>[,<id>]]
//
// - Each target × size gets a FRESH incognito context under the e2e harness rules (verify/e2e.mjs):
//   offline (every request that is not file:/data:/blob:/about: is aborted and fails the check), and
//   any console error or page error fails it. The page loads, the app gets ready, fonts load, then
//   the target's role is set, its hash opens and its setup(window.__MBA__) runs.
// - --only keeps the targets whose id equals, or starts with, one of the given values
//   (--only home keeps home-agent, home-supervisor, …).
// - Screenshots: verify/shots-v2/visual/<id>-<size>.png (full page). One JSON line per check.
// - Exit code 1 if any contrast is below 4.5, any overflow is above 0, or any error occurred.
//
// TARGETS: { id, hash, role?, setup? }. hash is a string, or a function (state) => string run in the
// page. setup(mba) runs in the page with mba = window.__MBA__ ({ store, router, ctx }) and may be
// async; window.__V2V__ (installed before it) has the borrower-journey helpers below.
// Tasks 5–10 append their screens to TARGETS.

import puppeteer from 'puppeteer-core';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HEROES } from '../src/data/seed.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const argOf = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : args[i + 1] ?? null;
};
const FILE = resolve(root, argOf('--file') || 'dist/v2/index.html');
const SIZES = (argOf('--sizes') || '1440,1024,768,375').split(',').map((s) => Number(s.trim())).filter((n) => n > 0);
const ONLY = (argOf('--only') || '').split(',').map((s) => s.trim()).filter(Boolean);
const HEIGHT = 900;
const MIN_CONTRAST = 4.5;
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS = join(root, 'verify', 'shots-v2', 'visual');
const ALLOWED_SCHEMES = ['file:', 'data:', 'blob:', 'about:', 'chrome-extension:', 'devtools:'];

const link = (key) => `#/b/t/${HEROES.find((x) => x.key === key).token}`;

// ------------------------------------------------------------------------------------------------
// Targets

/** Every MBA route in design §5, on the ids the plan names (cr_sb, pf_sbq3, ac_juan, ar_juan) and
 *  the first request, payment and exception read from state. */
const MBA = [
  { id: 'dashboard', hash: '#/m/dashboard' }, // the Full dashboard (Midnight's renderer, kept by C13)
  { id: 'creditors', hash: '#/m/creditors' },
  { id: 'creditors-new', hash: '#/m/creditors/new', role: 'admin' },
  { id: 'creditors-detail', hash: '#/m/creditors/cr_sb' },
  { id: 'portfolios', hash: '#/m/portfolios' },
  { id: 'portfolios-detail', hash: '#/m/portfolios/pf_sbq3' },
  { id: 'portfolios-import', hash: '#/m/portfolios/pf_sbq3/import', role: 'admin' },
  { id: 'accounts', hash: '#/m/accounts' },
  { id: 'accounts-detail', hash: '#/m/accounts/ac_juan' },
  // Task 8 (design §7.4): the borrower page with More actions open (V1's actions; locked ones say who can).
  { id: 'accounts-detail-more', hash: '#/m/accounts/ac_juan', setup: () => window.__V2V__.click('[data-testid="more-actions"]') },
  { id: 'arrangements', hash: '#/m/arrangements' },
  { id: 'arrangements-new', hash: '#/m/arrangements/new' },
  { id: 'arrangements-detail', hash: '#/m/arrangements/ar_juan' },
  { id: 'requests', hash: '#/m/requests' },
  { id: 'requests-detail', hash: (s) => `#/m/requests/${Object.keys(s.requests).sort()[0]}` },
  { id: 'transactions', hash: '#/m/transactions' },
  { id: 'transactions-detail', hash: (s) => `#/m/transactions/${Object.values(s.payments).sort((a, b) => (a.id < b.id ? -1 : 1))[0].attemptId}` },
  {
    // The Payments quick view (C13): a row's eye button opens it.
    id: 'transactions-quick',
    hash: '#/m/transactions',
    setup: async () => {
      document.querySelector('[data-testid^="tx-quick-MBA-TXN"]').click();
      await window.__V2V__.until(() => document.querySelector('[data-testid="tx-quick-panel"]'));
    },
  },
  { id: 'reconciliation', hash: '#/m/reconciliation' },
  { id: 'reconciliation-detail', hash: (s) => `#/m/reconciliation/${Object.keys(s.exceptions).sort()[0]}`, role: 'finance' },
  { id: 'reports', hash: '#/m/reports' },
  { id: 'remittances', hash: '#/m/remittances' },
  { id: 'settings', hash: '#/m/settings' },
  {
    // The Demo tools drawer (shell chrome, restyled in Task 4).
    id: 'shell-demo-tools',
    hash: '#/m/dashboard',
    setup: async () => {
      document.querySelector('[data-testid="demo-tools"]').click();
      await window.__V2V__.until(() => document.querySelector('[data-testid="demo-drawer"]'));
    },
  },
];

/** Borrower screens, reached through the hero links and the same actions the screens call. */
const BORROWER = [
  { id: 'b-B0', hash: '#/b' },
  { id: 'b-B1', hash: link('juan') },
  { id: 'b-B2', hash: link('juan'), setup: ({ store, ctx }) => { ctx.actions.sendOtp(store); } },
  { id: 'b-WELCOME', hash: link('juan'), setup: () => window.__V2V__.verify() },
  { id: 'b-LOANS', hash: link('juan'), setup: async ({ store, ctx }) => { await window.__V2V__.verify(); ctx.actions.finishWelcome(store, 'loans'); } },
  { id: 'b-B3', hash: link('juan'), setup: async ({ store, ctx }) => { await window.__V2V__.verify(); ctx.actions.finishWelcome(store, 'continue'); } },
  { id: 'b-B4', hash: link('juan'), setup: async ({ store, ctx }) => { await window.__V2V__.verify(); ctx.actions.finishWelcome(store, 'settle'); } },
  {
    // The support sheet (a kit modal), opened from B3's "Contact MBA Support".
    id: 'b-support',
    hash: link('juan'),
    setup: async ({ store, ctx }) => {
      await window.__V2V__.verify();
      ctx.actions.finishWelcome(store, 'continue');
      await window.__V2V__.until(() => document.querySelector('[data-screen="B3"] [data-testid="support-open"]'));
      document.querySelector('[data-screen="B3"] [data-testid="support-open"]').click();
      await window.__V2V__.until(() => document.querySelector('[data-testid="support"]'));
    },
  },
  {
    id: 'b-B6',
    hash: link('maria'),
    setup: async ({ store, ctx }) => {
      const a = ctx.actions;
      a.setPendingDelay(store, 'manual'); // stays pending while it is measured
      await window.__V2V__.verify();
      a.finishWelcome(store, 'settle');
      a.startCheckout(store, { method: 'GCash', outcome: 'pending' });
      a.clearScreenOverride(store); // the checking screen gives way to the live state: pending
    },
  },
  {
    id: 'b-B8',
    hash: link('juan'),
    setup: async ({ store, ctx }) => {
      const a = ctx.actions;
      await window.__V2V__.verify();
      a.finishWelcome(store, 'settle');
      const r = a.startCheckout(store, { method: 'GCash', outcome: 'success' });
      a.deliverWebhook(store, r.attemptId, 'paid');
    },
  },
  {
    id: 'b-B9',
    hash: link('ana'),
    setup: async ({ store, ctx }) => {
      const a = ctx.actions;
      await window.__V2V__.verify();
      a.finishWelcome(store, 'settle');
      const r = a.startCheckout(store, { method: 'GCash', outcome: 'success' });
      a.deliverWebhook(store, r.attemptId, 'paid'); // the final installment: settled
    },
  },
  { id: 'b-B10', hash: link('nina') },
  { id: 'b-B11', hash: link('rosa'), setup: async ({ store, ctx }) => { await window.__V2V__.verify(); ctx.actions.finishWelcome(store, 'continue'); } },
  {
    id: 'b-B12',
    hash: link('juan'),
    setup: ({ store, ctx }) => {
      const a = ctx.actions;
      a.sendOtp(store);
      for (let i = 0; i < ctx.config.POLICIES.otpMaxAttempts; i++) a.verifyOtp(store, '000000'); // locked
    },
  },
];

/** Task 5: Home by role (design §7.2), one target per role (--only home keeps all four). */
const HOME = ['agent', 'supervisor', 'finance', 'admin'].map((role) => ({ id: `home-${role}`, hash: '#/m/home', role }));

/**
 * Task 7: every step of the five guided tasks (design §7.3), reached by typing and clicking as a
 * person would (--only task keeps them all), plus a choice that is off (its reason shows), and a
 * role the task is not open to (V1's reason).
 */
const TASKS = [
  { id: 'task-send-qr-1', hash: '#/m/task/send-qr', setup: () => window.__V2V__.type('task-search', 'juan') },
  { id: 'task-send-qr-2', hash: '#/m/task/send-qr', setup: async () => { await window.__V2V__.type('task-search', 'juan'); await window.__V2V__.click('[data-testid^="task-person-"]'); } },
  { id: 'task-send-qr-2-paused', hash: '#/m/task/send-qr?account=ac_rosa' },
  { id: 'task-send-qr-3', hash: '#/m/task/send-qr?account=ac_juan' },
  { id: 'task-send-qr-4', hash: '#/m/task/send-qr?account=ac_juan', setup: () => window.__V2V__.click('[data-testid="task-next"]') },
  {
    id: 'task-send-qr-5',
    hash: '#/m/task/send-qr?account=ac_juan',
    setup: async () => { await window.__V2V__.click('[data-testid="task-next"]'); await window.__V2V__.click('[data-testid="task-send"]'); },
  },
  { id: 'task-setup-plan-1', hash: '#/m/task/setup-plan', setup: () => window.__V2V__.type('task-search', 'ma') },
  { id: 'task-setup-plan-1-loans', hash: '#/m/task/setup-plan?account=ac_juan' }, // none of Juan's loans can take a new plan: each says why
  { id: 'task-setup-plan-2', hash: '#/m/task/setup-plan?account=ac_mark' },
  { id: 'task-setup-plan-3', hash: '#/m/task/setup-plan?account=ac_mark', setup: () => window.__V2V__.click('[data-testid="task-next"]') },
  {
    id: 'task-setup-plan-4',
    hash: '#/m/task/setup-plan?account=ac_mark',
    setup: async () => { await window.__V2V__.click('[data-testid="task-next"]'); await window.__V2V__.click('[data-testid="task-next"]'); },
  },
  {
    id: 'task-setup-plan-5',
    hash: '#/m/task/setup-plan?account=ac_mark',
    setup: async () => {
      await window.__V2V__.click('[data-testid="task-next"]');
      await window.__V2V__.click('[data-testid="task-next"]');
      await window.__V2V__.click('[data-testid="plan-submit"]');
    },
  },
  { id: 'task-check-payment-1', hash: '#/m/task/check-payment', setup: () => window.__V2V__.type('task-search', 'juan') },
  {
    id: 'task-check-payment-2',
    hash: '#/m/task/check-payment',
    setup: async () => { await window.__V2V__.type('task-search', 'MBA-TXN-003933'); await window.__V2V__.click('[data-testid="check-result-MBA-TXN-003933"]'); },
  },
  { id: 'task-find-borrower-1', hash: '#/m/task/find-borrower', setup: () => window.__V2V__.type('task-search', 'juan') },
  { id: 'task-find-borrower-2', hash: '#/m/task/find-borrower?account=ac_juan' },
  { id: 'task-approve-1', hash: '#/m/task/approve', role: 'supervisor' },
  {
    id: 'task-approve-2',
    hash: '#/m/task/approve',
    role: 'supervisor',
    setup: ({ store, ctx }) => { for (const a of Object.values(store.get().arrangements)) if (a.status === 'pending_approval') ctx.actions.approveArrangement(store, a.id); },
  },
  { id: 'task-denied', hash: '#/m/task/approve' }, // as Agent: "Requires Supervisor"
];

/**
 * Task 10 (design §8): the borrower's demo inbox (one email; empty), Welcome for one loan (Maria), the
 * loans dashboard with a payment being confirmed, and B3 / B6 / B8 for one loan and for several
 * (b-WELCOME, b-LOANS, b-B3 and b-B8 above are Juan's: three loans). --only b- keeps every borrower
 * target.
 */
const JOURNEY = [
  {
    id: 'b-inbox',
    hash: '#/b/inbox?account=ac_juan',
    setup: ({ store, ctx }) => {
      const r = ctx.actions.sendPaymentLink(store, 'ac_juan', 'email'); // as Agent, the demo's role
      if (!r.ok) throw new Error(`v2-visual: sendPaymentLink ${r.error}`);
    },
  },
  { id: 'b-inbox-empty', hash: '#/b/inbox?account=ac_juan' },
  { id: 'b-WELCOME-maria', hash: link('maria'), setup: () => window.__V2V__.verify() },
  {
    id: 'b-LOANS-pending',
    hash: link('juan'),
    setup: async ({ store, ctx }) => {
      const a = ctx.actions;
      a.setPendingDelay(store, 'manual'); // stays pending while it is measured
      await window.__V2V__.verify();
      a.finishWelcome(store, 'settle');
      a.startCheckout(store, { method: 'GCash', outcome: 'pending' });
      a.showLoans(store); // Sample Bank: Being confirmed; the other two can be paid
    },
  },
  { id: 'b-B3-maria', hash: link('maria'), setup: async ({ store, ctx }) => { await window.__V2V__.verify(); ctx.actions.finishWelcome(store, 'continue'); } },
  {
    id: 'b-B6-juan',
    hash: link('juan'),
    setup: async ({ store, ctx }) => {
      const a = ctx.actions;
      a.setPendingDelay(store, 'manual');
      await window.__V2V__.verify();
      a.finishWelcome(store, 'settle');
      a.startCheckout(store, { method: 'GCash', outcome: 'pending' });
      a.clearScreenOverride(store); // B6, with All my loans
    },
  },
  {
    id: 'b-B8-maria',
    hash: link('maria'),
    setup: async ({ store, ctx }) => {
      const a = ctx.actions;
      await window.__V2V__.verify();
      a.finishWelcome(store, 'settle');
      const r = a.startCheckout(store, { method: 'GCash', outcome: 'success' });
      a.deliverWebhook(store, r.attemptId, 'paid'); // one loan: V1's Back to my arrangement
    },
  },
];

const TARGETS = [...MBA, ...BORROWER, ...HOME, ...TASKS, ...JOURNEY];

// ------------------------------------------------------------------------------------------------
// In-page helpers (installed before each setup)

function installHelpers() {
  const { store, ctx } = window.__MBA__;
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__V2V__ = {
    frame,
    /** Resolves once fn() is truthy (checked every frame, up to 4 s). */
    async until(fn, ms = 4000) {
      const end = Date.now() + ms;
      while (!fn()) {
        if (Date.now() > end) throw new Error(`v2-visual: timed out waiting for ${fn}`);
        await frame();
      }
    },
    /** Types into [data-testid=testid] as a person would (an input event), then waits a frame. */
    async type(testid, value) {
      const el = document.querySelector(`[data-testid="${testid}"]`);
      if (!el) throw new Error(`v2-visual: no ${testid} to type into`);
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await frame();
    },
    /** Clicks the first match of a CSS selector once it is there, then lets the app re-render. */
    async click(selector) {
      await window.__V2V__.until(() => document.querySelector(selector));
      document.querySelector(selector).click();
      await frame();
      await frame();
    },
    /** Sends and enters the code for the open link: the borrower is verified (Welcome). */
    async verify() {
      const r = ctx.actions.sendOtp(store);
      if (!r.ok) throw new Error(`v2-visual: sendOtp ${r.error}`);
      const v = ctx.actions.verifyOtp(store, r.code);
      if (!v.ok) throw new Error(`v2-visual: verifyOtp ${v.error}`);
      await frame();
    },
  };
}

// ------------------------------------------------------------------------------------------------
// Measurement (runs in the page). Contrast follows docs/v2-preview/shoot.mjs: every element with
// layout (offsetParent) and its own non-empty text node; its background is the nearest ancestor-or-
// self with a gradient (every rgba?(…) stop counts) or an opaque background colour; none → white.

function measure() {
  const lum = (c) => {
    const a = c.map((x) => {
      x /= 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  };
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const hex = (c) => `#${c.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  const path = (e) => {
    const parts = [];
    for (let n = e; n && n !== document.body && parts.length < 4; n = n.parentElement) {
      const id = n.dataset?.testid ? `[${n.dataset.testid}]` : '';
      const cls = typeof n.className === 'string' && n.className.trim() ? `.${n.className.trim().split(/\s+/)[0]}` : '';
      parts.unshift(`${n.tagName.toLowerCase()}${id || cls}`);
    }
    return parts.join('>');
  };
  let min = 99;
  let worst = null;
  const low = new Map();
  for (const e of document.querySelectorAll('body *')) {
    if (!e.offsetParent || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    let x = e;
    let bgs = null;
    while (x && !bgs) {
      const s = getComputedStyle(x);
      if (s.backgroundImage.includes('gradient')) {
        const st = (s.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map((c) => rgb(c).slice(0, 3));
        if (st.length) bgs = st;
      } else {
        const c = rgb(s.backgroundColor);
        if (c.length === 3) bgs = [c];
      }
      x = x.parentElement;
    }
    const fg = rgb(getComputedStyle(e).color);
    const f = lum(fg);
    for (const g of bgs || [[255, 255, 255]]) {
      const l = lum(g);
      const k = (Math.max(f, l) + 0.05) / (Math.min(f, l) + 0.05);
      const text = e.textContent.replace(/\s+/g, ' ').trim().slice(0, 40);
      if (k < min) {
        min = k;
        worst = { ratio: +k.toFixed(2), text, fg: hex(fg), bg: hex(g), path: path(e) };
      }
      if (k < 4.5) {
        const key = `${text}|${hex(fg)}|${hex(g)}`;
        if (!low.has(key)) low.set(key, { ratio: +k.toFixed(2), text, fg: hex(fg), bg: hex(g), path: path(e) });
      }
    }
  }
  return {
    minContrast: +min.toFixed(2),
    worst,
    low: [...low.values()].sort((a, b) => a.ratio - b.ratio).slice(0, 12),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  };
}

// ------------------------------------------------------------------------------------------------
// Runner

async function check(browser, target, width) {
  const errors = [];
  const blocked = [];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const out = { id: target.id, size: width };
  try {
    await page.setViewport({ width, height: HEIGHT, deviceScaleFactor: 1 });
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const u = req.url();
      if (ALLOWED_SCHEMES.some((s) => u.startsWith(s))) req.continue().catch(() => {});
      else {
        blocked.push(u);
        req.abort('blockedbyclient').catch(() => {});
      }
    });
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`); });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

    await page.goto(pathToFileURL(FILE).href, { waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.dataset.appReady === '1', { timeout: 8000 });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(`(${installHelpers})()`);
    if (target.role) {
      const r = await page.evaluate((role) => window.__MBA__.ctx.actions.setRole(window.__MBA__.store, role), target.role);
      if (!r?.ok) throw new Error(`setRole(${target.role}) failed`);
    }
    const hash = typeof target.hash === 'function'
      ? await page.evaluate(`(${target.hash})(window.__MBA__.store.get())`)
      : target.hash;
    out.hash = hash;
    await page.evaluate((hh) => { window.location.hash = hh; }, hash);
    await page.evaluate(() => window.__V2V__.frame());
    if (target.setup) await page.evaluate(`(${target.setup})(window.__MBA__)`);
    await page.evaluate(() => window.__V2V__.frame());
    await page.evaluate(() => window.__V2V__.frame());
    // Let entrance motion finish so the measurement and the shot show the settled screen.
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), { timeout: 3000, polling: 50 }).catch(() => {});

    Object.assign(out, await page.evaluate(measure));
    // [data-screen]: a borrower screen (B0–B12, WELCOME, LOANS) or the demo inbox (INBOX, Task 10).
    out.screen = await page.evaluate(() => document.querySelector('[data-screen]')?.dataset.screen || document.querySelector('[data-testid="page-title"]')?.textContent.trim() || null);
    const shot = join(SHOTS, `${target.id}-${width}.png`);
    await page.screenshot({ path: shot, fullPage: true });
    out.shot = shot.slice(root.length + 1);
  } catch (err) {
    errors.push(`${err.name}: ${err.message}`);
  } finally {
    await context.close().catch(() => {});
  }
  if (blocked.length) errors.push(`network requests blocked (offline guarantee): ${blocked.join(', ')}`);
  out.errors = errors;
  const fails = [];
  if (!(out.minContrast >= MIN_CONTRAST)) fails.push(`contrast ${out.minContrast ?? 'unmeasured'} < ${MIN_CONTRAST}`);
  if (!(out.overflow <= 0)) fails.push(`overflow ${out.overflow ?? 'unmeasured'}px`);
  if (errors.length) fails.push(`${errors.length} error(s)`);
  out.ok = fails.length === 0;
  if (!out.ok) out.fails = fails;
  return out;
}

if (!existsSync(FILE)) {
  console.error(`v2-visual: ${FILE} does not exist; run: node build.mjs`);
  process.exit(2);
}
const targets = TARGETS.filter((t) => !ONLY.length || ONLY.some((o) => t.id === o || t.id.startsWith(o)));
if (!targets.length) {
  console.error(`v2-visual: no target matches --only ${ONLY.join(',')}`);
  process.exit(2);
}
mkdirSync(SHOTS, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-first-run', '--no-default-browser-check', '--allow-file-access-from-files'],
});
let failures = 0;
let checks = 0;
try {
  for (const target of targets) {
    for (const width of SIZES) {
      const res = await check(browser, target, width);
      checks++;
      if (!res.ok) failures++;
      console.log(JSON.stringify(res));
    }
  }
} finally {
  await browser.close();
}
console.log(`v2-visual: ${checks} checks (${targets.length} targets × ${SIZES.join('/')} px at ${HEIGHT} high), ${failures} failures`);
process.exit(failures ? 1 : 0);
