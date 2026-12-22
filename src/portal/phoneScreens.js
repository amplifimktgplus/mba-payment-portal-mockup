// The pictures shown on the 3D phone's display, drawn on canvases (figures are made up and marked "Sample").
import qrcode from 'qrcode-generator';
import { LOGO_WHITE_URL } from '../shell/frame.js';

export const SCREEN_W = 780;
export const SCREEN_H = 1690;
/** The address in the QR code on the 'link' screen; set before that screen is first drawn. */
export const scan = { url: null };
const INK = '#14182A'; const MUTED = '#4A5163'; const PAPER = '#F1F3F7'; const BLUE = '#2B5FAF';
const M = 56; const IN = SCREEN_W - M * 2;

const logo = new Image();
const ready = Promise.all([
  new Promise((r) => { logo.onload = r; logo.onerror = r; logo.src = LOGO_WHITE_URL; }),
  ...[500, 600, 700].map((w) => document.fonts.load(`${w} 40px Montserrat`, '₱5').catch(() => {})),
]);

function kit(g) {
  const box = (x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
  const text = (s, x, y, size, { w = 500, c = INK, a = 'left' } = {}) => { g.font = `${w} ${size}px Montserrat, sans-serif`; g.fillStyle = c; g.textAlign = a; g.fillText(s, x, y); };
  const fade = (x, y, w, h, a = '#54459C', b = '#3B66A6') => { const l = g.createLinearGradient(x, y, x + w, y + h); l.addColorStop(0, a); l.addColorStop(1, b); return l; };
  const button = (s, y) => { box(M, y, IN, 116, 58, '#1E2438'); text(s, SCREEN_W / 2, y + 71, 36, { w: 700, c: '#FFFFFF', a: 'center' }); };
  const rows = (list, y) => {
    box(M, y, IN, list.length * 100 + 24, 36, '#FFFFFF');
    list.forEach(([l, v, ok], i) => {
      if (i) { g.fillStyle = '#E3E6EC'; g.fillRect(M + 36, y + 12 + i * 100, IN - 72, 2); }
      text(l, M + 36, y + 74 + i * 100, 32, { c: MUTED });
      text(v, SCREEN_W - M - 36, y + 74 + i * 100, 32, { w: 700, c: ok ? '#0A5A3C' : INK, a: 'right' });
    });
  };
  const tick = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); g.beginPath(); g.moveTo(x - r * 0.4, y + r * 0.04); g.lineTo(x - r * 0.1, y + r * 0.32); g.lineTo(x + r * 0.44, y - r * 0.3); g.lineWidth = r * 0.13; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#FFFFFF'; g.stroke(); };
  return { box, text, fade, button, rows, tick };
}

const DRAW = {
  link(g, k) {
    k.text('Messages', M, 400, 54, { w: 700 });
    k.box(M, 450, IN, 330, 44, '#FFFFFF');
    k.text('MBA CONSULT', M + 40, 524, 34, { w: 700 });
    k.text('Your secure payment', M + 40, 588, 34, { c: MUTED });
    k.text('link is ready.', M + 40, 634, 34, { c: MUTED });
    k.text('Open payment portal', M + 40, 716, 36, { w: 700, c: BLUE });
    // A real QR code (plain black on white, with its quiet zone, so cameras read it off the turned phone).
    k.box(M, 810, IN, 780, 44, '#FFFFFF');
    const q = qrcode(0, 'L');
    q.addData(scan.url || 'MBA CONSULT'); q.make();
    const n = q.getModuleCount(); const s = Math.floor(600 / n); const o = (SCREEN_W - n * s) / 2;
    g.fillStyle = '#0B0F1A';
    for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) if (q.isDark(r, c)) g.fillRect(o + c * s, 850 + r * s, s, s);
    k.text('Scan to open the demo', SCREEN_W / 2, 1540, 34, { w: 600, c: '#23457C', a: 'center' });
  },
  code(g, k) {
    k.text('Confirm it’s you', M, 400, 54, { w: 700 });
    k.text('Enter the 6-digit code', M, 474, 34, { c: MUTED });
    k.text('we sent to your mobile.', M, 520, 34, { c: MUTED });
    [...'482016'].forEach((d, i) => {
      const w = 98; const x = M + i * ((IN - w) / 5);
      k.box(x, 580, w, 136, 24, '#8089A0'); k.box(x + 4, 584, w - 8, 128, 20, '#FFFFFF');
      k.text(d, x + w / 2, 668, 54, { w: 700, a: 'center' });
    });
    k.button('Continue', 776);
    k.box(M, 960, IN, 220, 40, '#DCEBE4'); k.tick(M + 88, 1070, 42, '#0A5A3C');
    k.text('Your details stay hidden', M + 160, 1058, 32, { w: 700, c: '#0A4630' });
    k.text('until the code is checked.', M + 160, 1106, 32, { c: '#0A4630' });
  },
  due(g, k) {
    k.box(M, 330, IN, 390, 48, k.fade(M, 330, IN, 390));
    k.text('Amount due', M + 44, 412, 34, { c: '#FFFFFF' });
    k.text('₱5,000.00', M + 44, 512, 84, { w: 700, c: '#FFFFFF' });
    k.text('Payment 3 of 6', M + 44, 584, 34, { c: '#FFFFFF' });
    k.box(M + 44, 634, IN - 88, 16, 8, 'rgba(255,255,255,0.3)'); k.box(M + 44, 634, (IN - 88) / 3, 16, 8, '#BFE0F5');
    k.button('Review and pay', 764);
    k.text('Your schedule', M, 978, 38, { w: 700 });
    k.rows([['Payment 1', 'Paid', 1], ['Payment 2', 'Paid', 1], ['Payment 3', '₱5,000.00'], ['Payment 4', '₱5,000.00'], ['Payment 5', '₱5,000.00']], 1020);
  },
  paid(g, k) {
    k.tick(SCREEN_W / 2, 510, 120, '#0A5A3C');
    k.text('Payment confirmed', SCREEN_W / 2, 726, 52, { w: 700, a: 'center' });
    k.text('₱5,000.00', SCREEN_W / 2, 826, 80, { w: 700, a: 'center' });
    k.rows([['Paid with', 'GCash'], ['Payment', '3 of 6'], ['Status', 'Completed', 1]], 900);
    k.button('Save receipt', 1280);
  },
  help(g, k) {
    k.text('We’re here to help', M, 400, 54, { w: 700 });
    k.text('Talk to the MBA Support team.', M, 474, 34, { c: MUTED });
    ['Call MBA Support', 'Email MBA Support'].forEach((s, i) => {
      const y = 540 + i * 190;
      k.box(M, y, IN, 160, 40, '#FFFFFF');
      g.beginPath(); g.arc(M + 90, y + 80, 48, 0, 7); g.fillStyle = k.fade(M + 42, y + 32, 96, 96); g.fill();
      g.strokeStyle = '#FFFFFF'; g.lineWidth = 6; g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath();
      if (i) { g.roundRect(M + 64, y + 62, 52, 38, 5); g.moveTo(M + 66, y + 66); g.lineTo(M + 90, y + 84); g.lineTo(M + 114, y + 66); } else { g.roundRect(M + 74, y + 54, 32, 52, 7); g.moveTo(M + 86, y + 96); g.lineTo(M + 94, y + 96); }
      g.stroke();
      k.text(s, M + 166, y + 92, 35, { w: 700 });
    });
    k.box(M, 950, IN, 210, 40, '#DFE7F3');
    k.text('Something looks wrong?', M + 40, 1034, 34, { w: 700, c: '#23457C' });
    k.text('Tell us before you pay.', M + 40, 1088, 34, { c: '#23457C' });
  },
};

/** A canvas with the named screen; onReady runs once the font and logo are in. */
export function screenCanvas(name, onReady) {
  const el = document.createElement('canvas');
  el.width = SCREEN_W; el.height = SCREEN_H;
  const g = el.getContext('2d');
  const k = kit(g);
  const draw = () => {
    g.fillStyle = PAPER; g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    g.fillStyle = '#1B2036'; g.fillRect(0, 0, SCREEN_W, 270);
    if (logo.naturalWidth) g.drawImage(logo, M, 150, 84, 84);
    k.text('Payment Portal', M + 106, 204, 36, { w: 600, c: '#FFFFFF' });
    k.box(SCREEN_W - M - 142, 160, 142, 58, 29, '#3B4560');
    k.text('Sample', SCREEN_W - M - 71, 199, 28, { w: 600, c: '#FFFFFF', a: 'center' });
    DRAW[name](g, k);
    k.box(SCREEN_W / 2 - 130, SCREEN_H - 34, 260, 10, 5, '#14182A');
  };
  draw();
  ready.then(() => { draw(); onReady?.(); });
  return el;
}
