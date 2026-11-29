// Painted interface pieces: the title logo and the face portraits used by the HUD, the boss bar and character select.
import * as THREE from 'three';
import { makeRig, poseRig } from './models.js';

// ---------------------------------------------------------------- title logo
// Chunky arcade lettering drawn cell by cell, so it does not depend on any font being loaded.
const GLYPHS = {
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
};
const RAMP = ['#fffbe0', '#fff3a0', '#ffe14a', '#ffc21f', '#ff9a1a', '#f0641a', '#c8321a'];

export function paintLogo(canvas, word = 'BRAXTONIST') {
  const C = 7, GAP = 6, SH = 2, EX = 6, PAD = 6, GW = 6;
  const cols = [];                                       // every filled cell as [x, y, row]
  word.split('').forEach((ch, i) => {
    // each letter is thickened one cell to the right, so every stroke is two cells wide
    GLYPHS[ch].forEach((line, r) => { for (let c = 0; c < GW; c++) if (line[c] === '1' || line[c - 1] === '1') cols.push([PAD + i * (GW * C + GAP) + c * C + (6 - r) * SH, PAD + r * C, r]); });
  });
  canvas.width = PAD * 2 + word.length * (GW * C + GAP) - GAP + 6 * SH + EX; canvas.height = PAD * 2 + 7 * C + EX + 8;
  canvas.style.width = `calc(var(--px) * ${canvas.width})`;
  const g = canvas.getContext('2d');
  const all = (dx, dy, grow, color) => { g.fillStyle = color; for (const [x, y] of cols) g.fillRect(x + dx - grow, y + dy - grow, C + grow * 2, C + grow * 2); };
  const has = new Set(cols.map(([x, y]) => x + ',' + y));
  // drop shadow, then the block the letters stand on, then the dark outline
  all(EX + 2, EX + 3, 2, 'rgba(5,3,12,.6)');
  for (let d = EX; d >= 1; d--) all(d, d, 2, d > 3 ? '#3a0828' : d > 1 ? '#7a0f3a' : '#b01844');
  all(0, 0, 2, '#1a0626');
  // the faces: gold at the top running down to red
  for (const [x, y, r] of cols) {
    g.fillStyle = RAMP[r]; g.fillRect(x, y, C, C);
    g.fillStyle = RAMP[Math.min(6, r + 1)]; g.fillRect(x, y + C - 2, C, 2);
    if (!has.has(x + SH + ',' + (y - C))) { g.fillStyle = '#ffffff'; g.fillRect(x, y, C, 1); }                 // lit top edge
    if (!has.has(x - C + ',' + y)) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x, y, 1, C); }           // lit left edge
  }
  // a glint on the first letter and a neon rule underneath
  g.fillStyle = '#ffffff'; g.fillRect(PAD + 12, PAD - 4, 1, 9); g.fillRect(PAD + 8, PAD, 9, 1); g.fillRect(PAD + 11, PAD - 1, 3, 3);
  const y = PAD + 7 * C + EX + 4, w = canvas.width;
  g.fillStyle = '#1a0626'; g.fillRect(PAD - 2, y - 1, w - PAD * 2 + 4, 4);
  g.fillStyle = '#35e0ff'; g.fillRect(PAD, y, w * 0.55, 2);
  g.fillStyle = '#ff3df2'; g.fillRect(PAD + w * 0.55, y, w - PAD * 2 - w * 0.55, 2);
}

// ---------------------------------------------------------------- portraits
// A small render of a character's head, turned into an image the HUD can show.
const SIZE = 40;
const rt = new THREE.WebGLRenderTarget(SIZE, SIZE);
const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
const cache = new Map();
const _h = new THREE.Vector3();
// how to frame each kind of head: [lift, distance, turn]
const FIT = {
  croc: [0.1, 4.6, 0.75], crocboss: [0.1, 4.6, 0.75], shark: [0.2, 4.0, 0.6], evilshark: [0.22, 4.2, 0.6], gorilla: [0.12, 4.2, 0.5],
  crab: [-0.25, 7.2, 0.5], diver: [0.16, 5.0, 0.5], train: [0.2, 3.8, 0.5], golddevil: [0.26, 4.2, 0.5], noodle: [0.24, 4.0, 0.5], gundarax: [0.24, 5.2, 0.55],
  necro: [0.3, 5.4, 0.3], motion: [0.2, 4.2, 0.5],
};

function grab(renderer, scene, bg) {
  const prev = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
  const px = new Uint8Array(SIZE * SIZE * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, px);
  renderer.setRenderTarget(prev); renderer.setClearColor(col, alpha);
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d');
  // backdrop: the character's colour fading to dark, with a few speed lines
  const gr = g.createLinearGradient(0, 0, 0, SIZE); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]); g.fillStyle = gr; g.fillRect(0, 0, SIZE, SIZE);
  g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 5; i++) g.fillRect(0, 4 + i * 8, SIZE, 2);
  const img = g.getImageData(0, 0, SIZE, SIZE), d = img.data;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const s = ((SIZE - 1 - y) * SIZE + x) * 4, o = (y * SIZE + x) * 4, a = px[s + 3] / 255;
    if (!a) continue;
    for (let k = 0; k < 3; k++) d[o + k] = Math.round(Math.pow(px[s + k] / 255, 1 / 2.2) * 255 * a + d[o + k] * (1 - a));     // the game renders in linear light
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

const hex = (c, k = 1) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
function stage() {
  const s = new THREE.Scene();
  s.add(new THREE.AmbientLight(0xffffff, 1.7));
  const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(3, 5, 6); s.add(d);
  return s;
}

export function portrait(renderer, look, color = 0x8a93a3) {
  const key = JSON.stringify(look) + color;
  if (cache.has(key)) return cache.get(key);
  const s = stage(), rig = makeRig(look), sc = look.scale || 1;
  for (const m of rig.tags.jet || []) m.visible = false;
  for (const m of rig.tags.blade || []) m.visible = false;
  poseRig(rig, 'idle', 0, 0); poseRig(rig, 'idle', 1, 0);
  s.add(rig.root); rig.root.updateMatrixWorld(true);
  rig.head.getWorldPosition(_h);
  const [lift, dist, turn] = FIT[look.kind] || [0.18, 3.6, 0.5];
  _h.y += lift * sc;
  cam.position.set(_h.x + Math.cos(turn) * dist * 0.52 * sc, _h.y + 0.12 * sc, _h.z + Math.sin(turn) * dist * 0.52 * sc); cam.lookAt(_h); cam.updateProjectionMatrix();
  const url = grab(renderer, s, [hex(color, 0.85), hex(color, 0.22)]);
  cache.set(key, url);
  return url;
}

// the same for any other model (the shark robot): `from` is where the camera sits, relative to `at`
export function snapshot(renderer, key, object, at, from, color) {
  if (cache.has(key)) return cache.get(key);
  const s = stage(); s.add(object); object.updateMatrixWorld(true);
  cam.position.set(at[0] + from[0], at[1] + from[1], at[2] + from[2]); cam.lookAt(at[0], at[1], at[2]); cam.updateProjectionMatrix();
  const url = grab(renderer, s, [hex(color, 0.85), hex(color, 0.22)]);
  cache.set(key, url);
  return url;
}
