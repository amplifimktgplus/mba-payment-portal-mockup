// look-depth (design amendment 2026-12-03, the user's picks): soft depth and texture, hover lifts,
// the animated "Verified" Welcome and the logo-wave borrower background. Semantic: it measures
// shadows, hover transforms and animations, and checks reduced motion turns the motion off.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { latestCode, screenSel } from './borrower-happyPath.mjs';

export default async function lookDepth(page, t) {
  const problems = [];
  const report = {};
  const fail = (m) => { problems.push(m); t.log(`PROBLEM: ${m}`); };
  const section = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: crashed: ${e.message.split('\n')[0]}`); } };
  const styleOf = (sel, props) => page.evaluate((s, p) => { const el = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().height > 0); if (!el) return null; const cs = getComputedStyle(el); return Object.fromEntries(p.map((k) => [k, cs.getPropertyValue(k)])); }, sel, props);
  const ty = (transform) => { const m = /matrix\(([^)]+)\)/.exec(transform || ''); return m ? Number(m[1].split(',')[5]) : 0; };
  await t.sleep(3000); // intro splash

  // ---- Depth A: texture and resting elevation.
  await section('depth', async () => {
    await t.goto('#/m/home'); await t.sleep(250);
    const body = await styleOf('body', ['background-image']);
    report.bodyBg = body?.['background-image']?.slice(0, 160);
    if (!/data:image\/svg\+xml/.test(body?.['background-image'] || '')) fail('the canvas has no grain texture');
    const card = await styleOf('.card', ['box-shadow', 'background-image', 'background-color']);
    report.card = card;
    if (!card || card['box-shadow'] === 'none') fail('light cards have no shadow');
    else if (!/inset/.test(card['box-shadow'])) fail('light cards lack the top highlight (inset)');
    if (/data:image\/svg/.test(card?.['background-image'] || '')) fail('grain is drawn on a light card (text sits on it)');
    if (card && card['background-color'] !== 'rgb(241, 242, 245)') fail(`card colour changed: ${card['background-color']}`);
    const panel = await styleOf('.gr-panel, .home-hero', ['box-shadow', 'background-image']);
    report.panel = { shadow: panel?.['box-shadow']?.slice(0, 120), bg: panel?.['background-image']?.slice(0, 120) };
    if (!panel || panel['box-shadow'] === 'none') fail('graphite panels have no shadow');
  });

  // ---- Hover: lifts, button rise, row accent.
  const hoverLift = async (where, sel, minLift) => {
    const el = await page.$(sel);
    if (!el) { fail(`hover: no ${sel} on ${where}`); return; }
    await el.hover(); await t.sleep(300);
    const tr = await el.evaluate((n) => getComputedStyle(n).transform);
    report[`hover ${sel}`] = tr;
    if (ty(tr) > -minLift + 0.01) fail(`hover: ${sel} on ${where} is not raised (transform ${tr})`);
    await page.mouse.move(2, 2); await t.sleep(250);
  };
  await section('hover', async () => {
    await t.goto('#/m/home'); await t.sleep(250);
    await hoverLift('Home', '.home-task', 2);
    await hoverLift('Home', '.btn-primary', 1);
    await t.goto('#/m/dashboard'); await t.sleep(250);
    await hoverLift('Full dashboard', '.kpi', 2);
    await t.goto('#/m/transactions'); await t.sleep(300);
    const row = await page.$('.tbl tr.is-clickable');
    if (!row) { fail('hover: no clickable table row on Payments'); return; }
    await row.hover(); await t.sleep(250);
    const bar = await row.evaluate((r) => getComputedStyle(r.querySelector('td')).boxShadow);
    report.rowBar = bar;
    if (!/inset/.test(bar || '')) fail(`hover: a Payments row shows no left accent bar (${bar})`);
    await page.mouse.move(2, 2);
  });

  // ---- Welcome "Verified": badge, two-beat headline, entrance then idle pulse; no overflow at 375.
  await section('welcome', async () => {
    await page.setViewport({ width: 375, height: 812, deviceScaleFactor: 1 });
    await t.click('demo-tools'); await t.waitFor('demo-drawer'); await t.click('hero-juan');
    await t.settle(); await t.sleep(400);
    await page.evaluate(() => { const a = [...document.querySelectorAll('a,button')].find((x) => /^View your payment arrangement/.test(x.innerText.trim())); if (a) a.click(); });
    await t.settle(); await t.sleep(300);
    await t.click('b1-continue'); await t.waitFor('otp-toast'); await t.waitFor(screenSel('B2'));
    await t.type('otp-0', await latestCode(page));
    await t.waitFor(screenSel('WELCOME'));
    await t.sleep(250);
    const mid = await page.evaluate(() => {
      const w = document.querySelector('[data-testid="welcome"]');
      const h1 = w?.querySelector('h1');
      const kids = h1 ? [...h1.children].map((c) => Number(getComputedStyle(c).opacity)) : [];
      return { lines: kids, running: document.getAnimations().filter((a) => w && w.contains(a.effect?.target)).length };
    });
    report.welcomeMid = mid;
    await t.screenshot('depth-welcome-mid');
    await t.sleep(2600);
    const end = await page.evaluate(() => {
      const w = document.querySelector('[data-testid="welcome"]');
      const h1 = w?.querySelector('h1');
      const svg = w ? [...w.querySelectorAll('svg')].find((s) => s.getAttribute('aria-hidden') === 'true' && s.querySelectorAll('circle,path').length >= 2) : null;
      return {
        text: h1 ? h1.innerText.replace(/\s+/g, ' ').replace(/[’‘]/g, "'").trim() : null,
        lines: h1 ? [...h1.children].map((c) => ({ t: c.textContent.trim(), o: Number(getComputedStyle(c).opacity) })) : [],
        badge: !!svg,
        center: w ? getComputedStyle(w).textAlign : null,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    report.welcomeEnd = end;
    await t.screenshot('depth-welcome-end');
    if (end.text !== "Welcome, Juan. You're verified.") fail(`Welcome title reads "${end.text}"`);
    if (end.lines.length < 2) fail('Welcome headline is not split into two lines');
    if (mid.lines.length >= 2 && !(mid.lines[1] < 1)) fail('the second headline line does not come in after the first');
    if (end.lines.some((l) => l.o < 0.99)) fail(`headline not fully shown at the end: ${JSON.stringify(end.lines)}`);
    if (!end.badge) fail('Welcome has no aria-hidden check badge');
    if (end.center !== 'center') fail(`Welcome is not centred (${end.center})`);
    if (end.overflow > 0) fail(`Welcome scrolls sideways at 375 by ${end.overflow}px`);
    if (!mid.running) fail('nothing animates on Welcome');
    await t.sleep(3500);
    const idle = await page.evaluate(() => { const w = document.querySelector('[data-testid="welcome"]'); return document.getAnimations().filter((a) => a.playState === 'running' && w && w.contains(a.effect?.target)).length; });
    report.welcomeIdleRunning = idle;
    if (!idle) fail('no gentle idle pulse on Welcome after the entrance');
  });

  // ---- Borrower background: the logo's 49 wave lines behind the column, decorative, moving.
  await section('waves', async () => {
    const w = await page.evaluate(() => { const deco = document.querySelector('.bframe-deco'); const wv = deco?.querySelector('svg'); if (!wv) return null; return { hidden: deco.getAttribute('aria-hidden'), pointer: getComputedStyle(deco).pointerEvents, display: getComputedStyle(deco).display, lines: wv.querySelectorAll('path').length, running: document.getAnimations().filter((a) => a.playState === 'running' && deco.contains(a.effect?.target)).length, painted: document.getAnimations().filter((a) => wv.contains(a.effect?.target)).length }; });
    report.waves = w;
    if (!w) { fail('no wave background in the borrower frame'); return; }
    if (w.hidden !== 'true' || w.pointer !== 'none') fail(`the wave layer must be aria-hidden and ignore clicks: ${JSON.stringify(w)}`);
    if (w.display === 'none' || w.lines < 49) fail(`the wave layer is not showing the logo lines: ${JSON.stringify(w)}`);
    if (!w.running) fail('the wave lines do not move');
    // Smooth, no shimmer: nothing inside the line drawing animates (only the layers around it move).
    if (w.painted) fail(`${w.painted} animation(s) run inside the wave drawing (re-rasterising thin lines shimmers)`);
    // The glint's lighter copy sits exactly on the lines (no double image) at several moments.
    for (let k = 0; k < 4; k++) {
      const off = await page.evaluate(() => { const base = document.querySelector('.bframe-deco .wv-svg:not(.wv-bright)'); const bright = document.querySelector('.bframe-deco .wv-bright'); if (!base || !bright) return null; const a = base.getBoundingClientRect(), b = bright.getBoundingClientRect(); return [Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.width - b.width)]; });
      if (!off) { fail('the glint copy is missing'); break; }
      if (off.some((v) => v > 1)) { fail(`the glint copy is off the lines by ${off.map((v) => v.toFixed(1)).join('/')} px`); break; }
      await t.sleep(700);
    }
  });

  // ---- Reduced motion: nothing runs on Welcome or the waves; no hover lift.
  await section('reduced motion', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await t.sleep(200);
    const running = await page.evaluate(() => { const w = document.querySelector('[data-testid="welcome"]'); return w ? document.getAnimations().filter((a) => a.playState === 'running' && w.contains(a.effect?.target)).length : -1; });
    report.reducedWelcomeRunning = running;
    if (running > 0) fail(`under reduced motion ${running} animation(s) still run on Welcome`);
    const wavesRunning = await page.evaluate(() => { const deco = document.querySelector('.bframe-deco'); return deco ? document.getAnimations().filter((a) => a.playState === 'running' && deco.contains(a.effect?.target)).length : -1; });
    report.reducedWavesRunning = wavesRunning;
    if (wavesRunning > 0) fail(`under reduced motion ${wavesRunning} wave animation(s) still run`);
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.evaluate(() => { const b = [...document.querySelectorAll('.hdr a,.hdr button')].find((x) => /^MBA view$/.test(x.innerText.trim())); if (b) b.click(); });
    await t.settle();
    await t.goto('#/m/home'); await t.sleep(250);
    const tile = await page.$('.home-task');
    if (tile) { await tile.hover(); await t.sleep(250); const tr = await tile.evaluate((n) => getComputedStyle(n).transform); report.reducedHover = tr; if (Math.abs(ty(tr)) > 0.01) fail(`under reduced motion a hovered task tile still moves (${tr})`); }
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  });

  const file = join(t.url.replace('file://', '').replace(/dist\/v2\/index\.html$/, ''), 'verify', 'shots-v2', 'look-depth.json');
  writeFileSync(file, JSON.stringify({ problems, ...report }, null, 2));
  t.log(`report: ${file}`);
  t.assert(problems.length === 0, `${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
}
