// The 3D phone of V4: an original model built here in code (no downloaded asset, no maker's logo).
// Metal body in MBA blue, raised camera block with three lenses, side buttons, plain back.
// It floats, turns toward the pointer, can be dragged, and spins once to change its screen.
// Each named phone is built once and reused, because every render rebuilds the page around it.
import {
  ACESFilmicToneMapping, AdditiveBlending, CanvasTexture, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Scene, Shape,
  ShapeGeometry, SRGBColorSpace, TorusGeometry, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { calm, loop } from './conceptFx.js';
import { phone } from './conceptParts.js';
import { screenCanvas } from './phoneScreens.js';

const W = 7.8; const H = 16.3; const D = 0.86; const R = 1.32;
const TURN = Math.PI * 2;
const cache = new Map();

function rounded(w, h, r) {
  const s = new Shape(); const x = -w / 2; const y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
const slab = (w, h, r, depth, bevel) => {
  const g = new ExtrudeGeometry(rounded(w - bevel * 2, h - bevel * 2, r - bevel), { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 8, curveSegments: 28 });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
};
const face = (w, h, r) => {
  const g = new ShapeGeometry(rounded(w, h, r), 28);
  const p = g.attributes.position; const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
};

function buildPhone() {
  const body = new Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = body) => { const m = new Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const metal = new MeshPhysicalMaterial({ color: '#1B4384', metalness: 0.86, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const frost = new MeshPhysicalMaterial({ color: '#173B75', metalness: 0.4, roughness: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.5 });
  const trim = new MeshStandardMaterial({ color: '#34639F', metalness: 0.9, roughness: 0.36 });
  const black = new MeshPhysicalMaterial({ color: '#05070D', metalness: 0.2, roughness: 0.12, clearcoat: 1 });
  const lens = new MeshPhysicalMaterial({ color: '#0B1730', metalness: 0.6, roughness: 0.05, clearcoat: 1 });

  add(slab(W, H, R, D, 0.2), metal);
  // front
  const f = D / 2;
  add(face(W - 0.26, H - 0.26, R - 0.13), black, 0, 0, f + 0.004);
  const screenMat = new MeshBasicMaterial({ toneMapped: false });
  const sw = W - 0.62; const sh = H - 0.62;
  add(face(sw, sh, R - 0.3), screenMat, 0, 0, f + 0.012);
  add(face(2.05, 0.58, 0.29), new MeshBasicMaterial({ color: '#05070D' }), 0, sh / 2 - 0.66, f + 0.018);
  // A reflection-only sheet: it adds light and never darkens the picture.
  add(face(sw, sh, R - 0.3), new MeshPhysicalMaterial({ color: '#000000', roughness: 0.12, metalness: 0, transparent: true, blending: AdditiveBlending, depthWrite: false, envMapIntensity: 0.3 }), 0, 0, f + 0.024);

  // back (turned to face -z)
  const back = new Group(); back.rotation.y = Math.PI; body.add(back);
  add(face(W - 1.0, H - 5.4, 0.95), frost, 0, -1.95, f + 0.008, back);
  const plate = slab(W - 0.5, 3.75, 1.1, 0.5, 0.17);
  add(plate, metal, 0, H / 2 - 2.15, f + 0.1, back);
  const top = f + 0.35;
  const cyl = (r, d, seg = 48) => { const g = new CylinderGeometry(r, r, d, seg); g.rotateX(Math.PI / 2); return g; };
  for (const [x, y] of [[-2.42, 0.86], [-2.42, -0.86], [-0.72, 0]]) {
    const cy = H / 2 - 2.15 + y;
    add(cyl(0.8, 0.3), metal, x, cy, top + 0.13, back);
    add(new TorusGeometry(0.75, 0.055, 14, 56), trim, x, cy, top + 0.28, back);
    add(cyl(0.69, 0.04), black, x, cy, top + 0.28, back);
    add(new TorusGeometry(0.42, 0.035, 12, 48), trim, x, cy, top + 0.3, back);
    add(cyl(0.38, 0.05), lens, x, cy, top + 0.3, back);
    add(cyl(0.13, 0.06), new MeshStandardMaterial({ color: '#3F6FC0', metalness: 0.9, roughness: 0.1 }), x, cy, top + 0.31, back);
  }
  add(cyl(0.34, 0.04), new MeshStandardMaterial({ color: '#F2E9D2', roughness: 0.35 }), 2.5, H / 2 - 1.3, top + 0.02, back);
  add(cyl(0.34, 0.04), lens, 2.5, H / 2 - 3.0, top + 0.02, back);
  // side buttons
  const key = (h, x, y) => add(slab(0.16, h, 0.078, 0.3, 0.07), trim, x, y, 0);
  key(1.9, W / 2 + 0.01, 2.6); key(1.15, -W / 2 - 0.01, 3.4); key(1.15, -W / 2 - 0.01, 1.9); key(0.62, -W / 2 - 0.01, 5.1);
  return { body, screenMat };
}

/**
 * phone3d(name, {screens, pose: {x, y, z}, follow, intro}) → {el, show(i), turn(radians)}.
 * show(i) spins to screen i; turn() adds a scroll-driven angle. Falls back to the flat phone without WebGL.
 */
export function phone3d(name, { screens, pose = {}, follow = 0.35, intro = false }) {
  if (cache.has(name)) return cache.get(name);
  const el = document.createElement('div');
  el.className = 'p3d';
  el.dataset.phone = name;
  el.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    const flat = { link: 'link', code: 'code', due: 'due', paid: 'paid', help: 'due' };
    const css = phone(screens.map((s) => flat[s]), 'p3d-flat');
    el.append(css);
    const all = [...css.querySelectorAll('.ph-screen')];
    const api = { el, show: (i) => all.forEach((s, n) => s.classList.toggle('is-on', n === i)), turn() {} };
    cache.set(name, api);
    return api;
  }
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  el.append(renderer.domElement);
  const scene = new Scene();
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.62;
  pm.dispose();
  const keyLight = new DirectionalLight('#FFFFFF', 1.6); keyLight.position.set(-8, 12, 14); scene.add(keyLight);
  const rim = new DirectionalLight('#6FA8E8', 1.1); rim.position.set(12, 2, -8); scene.add(rim);
  const camera = new PerspectiveCamera(24, 1, 1, 120);
  const { body, screenMat } = buildPhone();
  scene.add(body);
  const maps = screens.map((s) => {
    const t = new CanvasTexture(screenCanvas(s, () => { t.needsUpdate = true; dirty = true; }));
    t.colorSpace = SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  });
  screenMat.map = maps[0];

  const still = calm();
  let dirty = true;
  let want = 0; let shown = 0; // screen index asked for / on the display
  let spin = intro && !still ? -TURN * 0.62 : 0; let spinTo = 0;
  let scroll = 0; let scrollNow = 0;
  let px = 0; let py = 0; let ax = 0; let ay = 0; // pointer: target, eased
  let dx = 0; let dy = 0; let drag = null; // drag offset
  let last = 0; let w = 0; let ht = 0;

  function size() {
    if (el.clientWidth === w && el.clientHeight === ht) return;
    w = el.clientWidth; ht = el.clientHeight;
    if (!w || !ht) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, ht, false);
    camera.aspect = w / ht;
    const fit = Math.max(H * 1.17, (W * 1.5) / camera.aspect);
    camera.position.set(0, 0, fit / 2 / Math.tan((camera.fov * Math.PI) / 360) + 1);
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function put(i) { shown = i; screenMat.map = maps[i]; dirty = true; }
  function frame(t) {
    size();
    if (!w || !ht || (still && !dirty)) return;
    const dt = Math.min(0.05, t - last || 0.016); last = t;
    const ease = (k) => 1 - Math.exp(-k * dt);
    spin += (spinTo - spin) * ease(5.2);
    ax += (px - ax) * ease(5); ay += (py - ay) * ease(5);
    scrollNow += (scroll - scrollNow) * ease(7);
    if (!drag) { dx *= 1 - ease(2.4); dy *= 1 - ease(3.4); }
    const bob = still ? 0 : Math.sin(t * 0.9);
    body.rotation.set((pose.x || 0) + ay * follow * 0.45 + dy + bob * 0.014, (pose.y || 0) + ax * follow + dx + scrollNow + spin + bob * 0.03, pose.z || 0);
    body.position.y = bob * 0.14;
    // The display changes while it faces away.
    if (shown !== want && Math.cos(body.rotation.y) < 0) put(want);
    if (shown !== want && Math.abs(spinTo - spin) < 0.05) spinTo += TURN;
    renderer.render(scene, camera);
    dirty = false;
  }
  if (!still) {
    window.addEventListener('pointermove', (e) => {
      if (drag) { dx = drag.dx + (e.clientX - drag.x) * 0.011; dy = Math.max(-0.7, Math.min(0.7, drag.dy + (e.clientY - drag.y) * 0.005)); return; }
      if (e.pointerType === 'touch') return;
      px = (e.clientX / window.innerWidth) * 2 - 1; py = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
    renderer.domElement.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, dx, dy }; el.classList.add('is-drag'); });
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => { if (drag) { drag = null; dx = Math.atan2(Math.sin(dx), Math.cos(dx)); el.classList.remove('is-drag'); } });
  }
  loop(el, frame, { keep: true });
  const api = {
    el,
    show(i) { want = i; el.dataset.screen = screens[i]; if (still) put(i); else if (shown !== want && Math.abs(spinTo - spin) < 0.6) spinTo += TURN; },
    turn(a) { scroll = a; },
    get state() { return { shown: screens[shown], angle: body.rotation.y }; },
  };
  el.__phone = api; // for the e2e scenarios
  cache.set(name, api);
  return api;
}
