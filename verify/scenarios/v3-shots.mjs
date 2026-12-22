// v3-shots: every V3 screen at 1440/1024/768/375: no sideways scroll, text contrast at least 4.5:1,
// tap targets at least 44px high (inline text links aside), all images drawn. Shots in verify/shots-v3.
import { openHero, screenSel, latestCode } from './borrower-happyPath.mjs';
import { payOnB4 } from './multi-loan.mjs';

export const measure = () => {
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = (c) => c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
  const low = []; const small = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!e.offsetParent || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = e.getBoundingClientRect();
    if (e.matches('button, a[href], input:not([type=radio])') && r.width > 1 && r.height < 43.5 && !e.closest('p') && !e.classList.contains('skip')) small.push(`${e.dataset.testid || e.textContent.trim().slice(0, 30)} ${Math.round(r.height)}px`);
    if (e.disabled || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    let bg = null;
    for (let x = e; x && !bg; x = x.parentElement) {
      const s = getComputedStyle(x);
      const g = s.backgroundImage.includes('gradient') ? (s.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(rgb).filter((c) => c.length === 3 || c[3] === 1) : [];
      const c = rgb(s.backgroundColor);
      if (g.length) bg = g; else if (c.length === 3) bg = [c];
    }
    const f = lum(rgb(getComputedStyle(e).color));
    for (const b of bg || [[255, 255, 255]]) {
      const l = lum(b); const k = (Math.max(f, l) + 0.05) / (Math.min(f, l) + 0.05);
      if (k < 4.5) low.push(`${e.textContent.trim().slice(0, 30)} ${k.toFixed(2)}`);
    }
  }
  return { low, small, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, img: [...document.images].filter((i) => !i.naturalWidth).length };
};

export default async function v3Shots(page, t) {
  const problems = [];
  const shoot = async (name) => {
    for (const w of [1440, 1024, 768, 375]) {
      await page.setViewport({ width: w, height: w === 375 ? 812 : 900, deviceScaleFactor: 1 });
      await t.settle();
      await t.screenshot(`${name}-${w}`, { fullPage: true });
      const m = await page.evaluate(measure);
      if (m.over > 0 || m.low.length || m.small.length || m.img) problems.push(`${name}-${w}: ${JSON.stringify(m)}`);
    }
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await t.settle();
  };
  await shoot('landing');
  await t.click('demo-tools');
  await shoot('demo-tools');
  await t.click('flow-toggle');
  await shoot('landing-flow');
  await t.click('flow-close');
  await t.click('demo-tools');
  await t.click('hero-juan');
  await shoot('inbox');
  await t.click('inbox-open');
  await t.waitFor(screenSel('B1'));
  await shoot('B1');
  await t.click('b1-continue');
  await t.waitFor(screenSel('B2'));
  await shoot('B2');
  await t.type('otp-0', await latestCode(page));
  await t.waitFor(screenSel('WELCOME'));
  await shoot('welcome');
  await t.click('welcome-primary');
  await t.waitFor(screenSel('B4'));
  await shoot('B4');
  await payOnB4(t, 'success');
  await t.waitFor(screenSel('B8'), { timeout: 6000 });
  await shoot('B8');
  await t.click('demo-tools');
  await t.click('flow-toggle');
  await shoot('B8-flow');
  await t.click('flow-close');
  await t.click('b8-dashboard');
  await shoot('loans');
  await openHero(t, 'nina');
  await shoot('B10');
  t.assert(!problems.length, problems.join('\n'));
}
