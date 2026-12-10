// Beachside City (stage 5): a seafront street of pastel shops with the ocean showing between the buildings. The level
// starts in late-afternoon sun and ends in darkness: the light, the sky, the sea and the windows all change as you walk.
import * as THREE from 'three';
import { B, Ball, M, P } from './models.js';
import { rand, pick, mkTex, speckle, pool, fuse } from './kit.js';
import { makePalm } from './beach.js';

const SHOPS = [
  { name: 'ICE CREAM', wall: '#f6c8d8', awn: '#e86aa0', neon: '#ff7ac0' }, { name: 'SURF SHOP', wall: '#a8e0d8', awn: '#2aa8a0', neon: '#5ff5ee' },
  { name: 'CAFE', wall: '#f6e2b0', awn: '#d8742c', neon: '#ffb050' }, { name: 'ARCADE', wall: '#c8b8f0', awn: '#7a5ad0', neon: '#b08aff' },
  { name: 'FISH BAR', wall: '#b8d8f0', awn: '#2a6ab0', neon: '#6ab8ff' }, { name: 'HOTEL', wall: '#f2f0e6', awn: '#c0392b', neon: '#ff6a5a' },
  { name: 'GIFTS', wall: '#f8d8a8', awn: '#e0a81c', neon: '#ffe14a' }, { name: 'DIVE SHOP', wall: '#b8e8c0', awn: '#2e8b57', neon: '#7dff9a' },
];
const IRON = 0x23232c, STONE = 0xb9b6aa, STONE2 = 0x8a8478, WHT = 0xf4f1e6, RED = 0xc62828, WOOD = 0x8a5a2e, AMBER = 0xffb020, SLIME = 0x7dff6b;
const hex = (css) => parseInt(css.slice(1), 16);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const seeded = (s) => () => { s = (s * 16807 + 11) % 2147483647; return (s & 0xffff) / 0x10000; };
const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const see = (color, opacity, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, ...extra });
const egg = (sx, sy, sz, color, x, y, z, glow = false) => { const m = Ball(0.5, color, x, y, z, glow); m.scale.set(sx, sy, sz); return m; };
const rotated = (m, rx = 0, ry = 0, rz = 0) => { m.rotation.set(rx, ry, rz); return m; };
const disc = (r, color, x, y, z, opacity = 1) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 16), see(color, opacity)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1; return m; };
const own = (m, color) => { m.material = new THREE.MeshBasicMaterial({ color }); return m; };      // a part whose colour the stage changes over time
// colour that moves from afternoon to dusk to night
const C = (h) => new THREE.Color(h);
const tri = (out, k, a, b, c) => (k < 0.5 ? out.lerpColors(a, b, k * 2) : out.lerpColors(b, c, (k - 0.5) * 2));

// ---------------------------------------------------------------- textures
const roadTex = () => mkTex('sea-road', 128, 128, (g, w, h) => {
  speckle(g, w, h, '#6a6d76', 900);
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,.1)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(8, 22), rand(4, 9), 0, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1;
  for (let i = 0; i < 3; i++) { let x = rand(0, w), y = rand(0, h); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += rand(-9, 9); y += rand(-7, 7); g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = '#f2f2f2'; g.fillRect(14, 60, 60, 5);
  g.fillStyle = '#58c8c0'; g.fillRect(0, 8, 128, 3);                                              // cycle lane along the kerb
  g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(30, 61, 9, 2); g.fillRect(52, 62, 12, 2);
});

const paveTex = () => mkTex('sea-pave', 64, 64, (g) => {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#e8d8c0' : '#d8a888'; g.fillRect(x * 16, y * 16, 16, 16); }
  for (let i = 0; i < 200; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.1)'; g.fillRect((Math.random() * 64) | 0, (Math.random() * 64) | 0, 2, 1); }
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 64; i += 16) { g.fillRect(0, i, 64, 1); g.fillRect(i, 0, 1, 64); }
});

// the plaza floor: rings of tiles round a compass star
const plazaTex = () => mkTex('sea-plaza', 256, 256, (g) => {
  speckle(g, 256, 256, '#e8d8c0', 1500);
  const ring = (r, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(128, 128, r, r * 0.86, 0, 0, 7); g.stroke(); };
  ring(118, '#d8a888', 10); ring(100, '#58c8c0', 5); ring(78, '#d8a888', 14); ring(52, '#2a8a9a', 5); ring(30, '#d8a888', 8);
  g.fillStyle = '#2a8a9a'; for (let i = 0; i < 8; i++) { const a = i * 0.785; g.beginPath(); g.moveTo(128 + Math.cos(a) * 46, 128 + Math.sin(a) * 40); g.lineTo(128 + Math.cos(a + 0.2) * 12, 128 + Math.sin(a + 0.2) * 10); g.lineTo(128 + Math.cos(a - 0.2) * 12, 128 + Math.sin(a - 0.2) * 10); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,.14)'; for (let i = 0; i < 256; i += 16) { g.fillRect(0, i, 256, 1); g.fillRect(i, 0, 1, 256); }
});

function facadeTex(shop, v, lit) {
  return mkTex(`sea-shop-${shop.name}-${v}-${lit}`, 128, 128, (g) => {
    const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const rnd = seeded(v * 131 + shop.name.length * 17 + 5);                                      // both versions lay the windows out the same way
    if (lit) R('#000', 0, 0, 128, 128);
    else {
      speckle(g, 128, 128, shop.wall, 400);
      g.fillStyle = 'rgba(0,0,0,.07)'; for (let y = 0; y < 66; y += 4) g.fillRect(0, y, 128, 1);
      R('#ffffff', 0, 28, 128, 3); R('rgba(0,0,0,.15)', 0, 31, 128, 1);
    }
    for (let i = 0; i < 4; i++) {                                                                 // upstairs windows with shutters and flower boxes
      const x = 8 + i * 30, on = rnd() < 0.65, warm = ['#ffd98a', '#ffe9b0', '#9fe0ff', '#ffc070'][(rnd() * 4) | 0], who = 4 + ((rnd() * 9) | 0);
      if (lit) { if (on) { R(warm, x, 37, 20, 21); R('rgba(0,0,0,.45)', x + who, 46, 5, 12); R('#000', x + 9, 37, 2, 21); } continue; }
      R('#ffffff', x - 3, 34, 26, 27); R('#6f9fc4', x, 37, 20, 21); R('rgba(255,255,255,.35)', x, 37, 20, 2); R('#ffffff', x + 9, 37, 2, 21);
      R(shop.awn, x - 7, 36, 4, 23); R(shop.awn, x + 23, 36, 4, 23);
      R('#3a8a4a', x - 2, 59, 24, 3); for (let k = 0; k < 4; k++) R(['#e84a6a', '#ffe14a', '#ffffff'][(rnd() * 3) | 0], x + k * 6, 58, 2, 2);
    }
    if (!lit) { R(shop.awn, 0, 66, 128, 12); R('rgba(0,0,0,.2)', 0, 77, 128, 1); R('#f8f4ea', 0, 78, 128, 50); }
    if (lit) {
      const gr = g.createLinearGradient(0, 84, 0, 120); gr.addColorStop(0, '#fff2c8'); gr.addColorStop(0.6, shop.neon); gr.addColorStop(1, '#3a2a30');
      R(gr, 6, 84, 78, 36); for (let i = 0; i < 7; i++) R('rgba(0,0,0,.7)', 8 + i * 11, 100 + ((rnd() * 8) | 0), 7, 20);
      R('#000', 44, 84, 2, 36); R('#ffe9b0', 98, 86, 18, 22); R('rgba(0,0,0,.3)', 98, 96, 18, 12);
    } else {
      R('#3b4a57', 4, 82, 82, 40);
      const gr = g.createLinearGradient(0, 84, 0, 120); gr.addColorStop(0, '#b8d8ec'); gr.addColorStop(1, '#6a8ca8');
      R(gr, 6, 84, 78, 36); R('rgba(255,255,255,.35)', 6, 84, 78, 1);
      for (let i = 0; i < 7; i++) R(['#e84a6a', '#ffe14a', '#58c8c0', '#f08a1c', '#ffffff'][(rnd() * 5) | 0], 8 + i * 11, 100 + ((rnd() * 8) | 0), 7, 20);
      R('#3b4a57', 44, 84, 2, 36);
      R(shop.awn, 92, 80, 30, 48); R('#b8d8ec', 98, 86, 18, 22); R('#e0a81c', 114, 110, 3, 5); R('rgba(0,0,0,.22)', 0, 122, 128, 6);
    }
  });
}

function signTex(text, neon) {
  return mkTex('sea-sign-' + text, 128, 32, (g) => {
    g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, 128, 32); g.strokeStyle = neon; g.lineWidth = 3; g.strokeRect(2, 2, 124, 28);
    g.font = `bold ${text.length > 8 ? 17 : 21}px "Courier New", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#2a2a3a'; g.fillText(text, 64, 17);
  });
}
// the same sign as glowing tubes, faded in when it gets dark
function neonTex(text, neon) {
  return mkTex('sea-neon-' + text, 128, 32, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 32);
    g.font = `bold ${text.length > 8 ? 17 : 21}px "Courier New", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = neon; g.shadowBlur = 7; g.fillStyle = neon; g.fillText(text, 64, 17); g.fillText(text, 64, 17);
    g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(text, 64, 17);
    g.strokeStyle = neon; g.lineWidth = 2; g.strokeRect(2, 2, 124, 28);
  });
}

function skyTex(n) {
  return mkTex('sea-sky-' + n, 512, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    if (n === 0) { gr.addColorStop(0, '#5aa8e8'); gr.addColorStop(0.7, '#b8dcf2'); gr.addColorStop(1, '#f6ecc8'); }
    else if (n === 1) { gr.addColorStop(0, '#4a3a8a'); gr.addColorStop(0.45, '#d8587a'); gr.addColorStop(0.8, '#ff9a4a'); gr.addColorStop(1, '#ffd27a'); }
    else { gr.addColorStop(0, '#0a0a22'); gr.addColorStop(0.7, '#1c1a44'); gr.addColorStop(1, '#3a2a5a'); }
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (n === 2) for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${rand(0.3, 1)})`; g.fillRect(rand(0, w) | 0, rand(0, 56) | 0, 1, 1); }
    const cols = [['#d8ecf8', '#ffffff'], ['#b8507a', '#ffb07a'], ['#14122e', '#26224a']][n];
    for (let i = 0; i < 11; i++) {                                                                // round, flat-bottomed clouds low over the water
      const x = (i * 47 + rand(-8, 8) + w) % w, base = rand(38, 58), cnt = 3 + ((Math.random() * 3) | 0);
      cols.forEach((col, li) => { g.fillStyle = col; for (let k = 0; k < cnt; k++) { const r = rand(3.5, 7); for (const xx of [x, x - w]) { g.beginPath(); g.arc(xx + k * 6, base - r * 0.5 - li * 2, r, 0, 7); g.fill(); } } });
      g.fillStyle = cols[0]; for (const xx of [x, x - w]) g.fillRect(xx - 4, base - 1, cnt * 6 + 6, 2);
    }
  });
}

const streakTex = () => mkTex('sea-streaks', 128, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${rand(0.2, 0.7)})`; g.fillRect(rand(0, w) | 0, rand(0, h) | 0, rand(4, 16) | 0, 1); }
});

// ---------------------------------------------------------------- the spawner: an open sewer manhole on the pavement
function makeManhole(scene, x, W) {
  const z = -4.75, g = new THREE.Group();
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.66, 16), new THREE.MeshBasicMaterial({ color: 0x040806 })); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.146; g.add(hole);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.84, 16), new THREE.MeshBasicMaterial({ color: 0x4a4a52 })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.147; g.add(rim);
  g.add(rotated(P(0.66, 0.66, 0.07, 0x3a3a42, -1.15, 0.5, -0.5, 8), 1.2, 0, 0.3), rotated(P(0.5, 0.5, 0.075, 0x2a2a30, -1.15, 0.5, -0.5, 8), 1.2, 0, 0.3));   // the cover, propped against the barrier
  for (const s of [-1, 1]) {                                                                                                                             // striped work barriers
    const bx = s * 1.25;
    g.add(B(0.07, 0.95, 0.07, 0x8a9099, bx - 0.4, 0.6, -0.75), B(0.07, 0.95, 0.07, 0x8a9099, bx + 0.4, 0.6, -0.75));
    for (let i = 0; i < 5; i++) g.add(B(0.2, 0.2, 0.05, i % 2 ? 0xffffff : 0xf2701c, bx - 0.4 + i * 0.2, 0.86, -0.75));
  }
  g.add(P(0.02, 0.2, 0.55, 0xf2701c, 0.95, 0.42, 0.25, 8), P(0.24, 0.24, 0.05, 0xf2701c, 0.95, 0.165, 0.25, 8), P(0.1, 0.12, 0.1, 0xffffff, 0.95, 0.4, 0.25, 8));     // traffic cone
  const lamp = own(B(0.14, 0.14, 0.14, AMBER, -0.85, 1.14, -0.75, true), AMBER); g.add(lamp);
  g.position.set(x, 0, z);
  scene.add(fuse(g));
  const glowP = pool(scene, x, 0.16, z, 1.5, 1.2, SLIME, 0.3);
  const light = { x, y: 0.8, z: z + 0.4, color: SLIME, power: 0.5 };
  W.lights.push(light);
  W.anim.push((t) => {
    const on = (t * 1.6 + x) % 1 < 0.5;
    lamp.material.color.setHex(on ? AMBER : 0x5a3a08);
    glowP.material.opacity = 0.2 + 0.25 * W.dark + Math.sin(t * 3 + x) * 0.05;
    light.power = 0.3 + 0.7 * W.dark;
    if (W.fx && Math.abs(x - W.camX) < 11 && Math.random() < 0.06) W.fx.part(x + rand(-0.3, 0.3), 0.2, z, 0x9ad0a0, rand(-0.2, 0.2), rand(0.8, 1.6), 0, 0.3, 1.3, false, -0.05);   // sewer gas
  });
}

// ---------------------------------------------------------------- breakables
export const SEAFRONT_BREAK = {
  // a bicycle parked on its stand
  bike: {
    hp: 3, r: 0.85,
    build(color) {
      const g = new THREE.Group(), bike = new THREE.Group();
      const wheels = [];
      for (const x of [-0.56, 0.56]) {
        const w = new THREE.Group(); w.position.set(x, 0.38, 0);
        w.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 6, 14), M(0x15151a)), B(0.62, 0.02, 0.02, 0xb8bcc4), B(0.02, 0.62, 0.02, 0xb8bcc4));
        bike.add(w); wheels.push(w);
      }
      bike.add(rotated(B(0.72, 0.06, 0.06, color, 0.02, 0.62, 0), 0, 0, 0.42), rotated(B(0.62, 0.06, 0.06, color, -0.24, 0.58, 0), 0, 0, -0.5), B(0.7, 0.06, 0.06, color, -0.02, 0.86, 0), rotated(B(0.06, 0.6, 0.06, color, 0.46, 0.68, 0), 0, 0, -0.3));
      bike.add(B(0.3, 0.07, 0.16, 0x3a2a1a, -0.42, 0.98, 0), B(0.05, 0.16, 0.05, 0xb8bcc4, -0.4, 0.9, 0), B(0.05, 0.05, 0.56, 0xb8bcc4, 0.34, 1.06, 0), B(0.05, 0.22, 0.05, 0xb8bcc4, 0.36, 0.96, 0));
      bike.add(B(0.3, 0.24, 0.34, 0xc9a45c, 0.6, 0.98, 0), B(0.32, 0.03, 0.36, WOOD, 0.6, 1.1, 0), Ball(0.07, 0xb8bcc4, 0.05, 0.38, 0.08));                                        // basket
      bike.rotation.x = -0.12;
      g.add(bike);
      return {
        mesh: g, colors: [color, 0x15151a, 0xb8bcc4],
        // knocked flat, and the front wheel rolls away
        wreck(b, fx) {
          bike.remove(wheels[1]); bike.rotation.x = -1.45; bike.position.y = 0.1;
          fx.part(b.x + 0.6, 0.4, b.z, 0x15151a, rand(2, 4), 3, rand(-1, 2), 0.45, 1.0);
          for (let i = 0; i < 5; i++) fx.part(b.x, 0.6, b.z, pick([color, 0xb8bcc4]), rand(-3, 3), rand(2, 5), rand(-1, 2), 0.1, 0.7);
          return true;
        },
      };
    },
  },
  phonebooth: {
    hp: 5, r: 0.65, back: true,
    build() {
      const g = new THREE.Group();
      for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.4]) g.add(B(0.1, 2.2, 0.1, RED, x, 1.1, z));
      const glass = [B(0.72, 1.3, 0.04, 0x9fd8ff, 0, 1.35, 0.42, true), B(0.04, 1.3, 0.72, 0x9fd8ff, -0.42, 1.35, 0, true), B(0.04, 1.3, 0.72, 0x9fd8ff, 0.42, 1.35, 0, true)];
      const top = [B(0.96, 0.24, 0.96, RED, 0, 2.3, 0), egg(0.96, 0.4, 0.96, dim(RED, 0.85), 0, 2.42, 0), B(0.7, 0.14, 0.03, 0xfff2c8, 0, 2.3, 0.49, true)];
      g.add(...glass, ...top, B(0.9, 0.6, 0.9, RED, 0, 0.3, 0), B(0.9, 2.2, 0.06, dim(RED, 0.8), 0, 1.1, -0.42));
      g.add(B(0.3, 0.44, 0.16, 0x1c1c22, 0, 1.36, -0.32), B(0.1, 0.3, 0.1, 0x1c1c22, 0.24, 1.4, -0.3), B(0.2, 0.14, 0.02, 0x9fe0ff, 0, 1.44, -0.23, true));     // the phone
      for (const y of [1.0, 1.7]) g.add(B(0.9, 0.06, 0.06, RED, 0, y, 0.42));
      return {
        mesh: g, colors: [RED, 0x9fd8ff, 0x1c1c22],
        half(b, fx) { for (const m of glass) g.remove(m); for (let i = 0; i < 14; i++) fx.part(b.x + rand(-0.4, 0.4), rand(0.8, 1.9), b.z + 0.4, 0xbfe6ff, rand(-3, 3), rand(1, 4), rand(0, 3), 0.09, 0.6, true); },
        // the top is knocked off and the wiring sparks
        wreck(b, fx) {
          for (const m of top) g.remove(m);
          g.rotation.z = rand(-0.14, 0.14); g.scale.y = 0.62;
          fx.part(b.x, 2.2, b.z, RED, rand(-2, 2), 6, rand(0, 2), 0.6, 1.0);
          fx.emit(4, () => { if (Math.random() < 0.25) fx.part(b.x + rand(-0.2, 0.2), 1.3, b.z, 0xfff2a0, rand(-2, 2), rand(1, 4), rand(-1, 2), 0.07, 0.35, true); });
          return true;
        },
      };
    },
  },
  busstop: {
    hp: 5, r: 1.25, back: true,
    build() {
      const g = new THREE.Group(), TEAL = 0x2a8a9a;
      for (const x of [-1.1, 1.1]) g.add(P(0.06, 0.06, 2.3, 0x8a9099, x, 1.15, -0.3, 6));
      const roof = [rotated(B(2.6, 0.08, 1.2, TEAL, 0, 2.34, 0), 0.1), B(2.6, 0.12, 0.08, dim(TEAL, 0.7), 0, 2.26, 0.6)];
      const glass = [B(2.1, 1.5, 0.04, 0x9fd8ff, 0, 1.35, -0.32, true), B(0.04, 1.5, 0.8, 0x9fd8ff, -1.1, 1.35, 0.06, true)];
      g.add(...roof, ...glass, B(1.7, 0.08, 0.4, WOOD, -0.1, 0.52, 0), B(1.7, 0.3, 0.06, WOOD, -0.1, 0.8, -0.18), B(0.08, 0.5, 0.36, 0x8a9099, -0.8, 0.26, 0), B(0.08, 0.5, 0.36, 0x8a9099, 0.6, 0.26, 0));
      g.add(B(0.7, 1.2, 0.08, 0x23233a, 1.06, 1.3, 0.3), B(0.58, 1.04, 0.02, 0xffe9b0, 1.06, 1.3, 0.35, true), B(0.4, 0.3, 0.02, 0xe84a6a, 1.06, 1.5, 0.37, true));                                   // lit advert
      g.add(P(0.04, 0.04, 2.6, 0x8a9099, 1.7, 1.3, 0.3, 6), rotated(P(0.3, 0.3, 0.05, 0x2a6ab0, 1.7, 2.5, 0.3, 8), Math.PI / 2), rotated(P(0.2, 0.2, 0.06, 0xffffff, 1.7, 2.5, 0.31, 8), Math.PI / 2));   // the round bus sign
      return {
        mesh: g, colors: [TEAL, 0x9fd8ff, 0x8a9099],
        half(b, fx) { for (const m of glass) g.remove(m); for (let i = 0; i < 18; i++) fx.part(b.x + rand(-1, 1), rand(0.7, 2), b.z - 0.2, 0xbfe6ff, rand(-3, 3), rand(1, 4), rand(0, 3), 0.09, 0.6, true); },
        // the roof drops onto the bench
        wreck(b, fx) {
          roof[0].position.set(0.2, 0.95, 0.1); roof[0].rotation.set(0.5, 0, 0.3); g.remove(roof[1]);
          fx.dust(b.x, b.z, 8);
          for (let i = 0; i < 8; i++) fx.part(b.x + rand(-1, 1), rand(0.5, 2), b.z, pick([TEAL, 0x8a9099]), rand(-3, 3), rand(2, 5), rand(-1, 2), 0.14, 0.8);
          return true;
        },
      };
    },
  },
};

// ---------------------------------------------------------------- the stage
export function buildSeafront(scene, W) {
  const L = W.length;
  W.spawner = makeManhole; W.doorZ = -4.75; W.doorRise = true; W.dark = 0;
  W.doorColor = 0x55606a; W.signColor = 0xff3355;
  W.bossClear = 7;                                              // nothing parked in the middle of the plaza
  W.breakFor = (a) => (a.type === 'boss' ? ['hydrant', 'trashcan', 'bike', 'phonebooth'] : null);     // no cars or bus stops on the plaza
  const boss = W.arenas.find((a) => a.type === 'boss'), mid = W.arenas.find((a) => a.type === 'mid');
  scene.background = new THREE.Color(0xbfe0ee);
  scene.fog = new THREE.Fog(0xbfe0ee, 34, 110);
  const amb = new THREE.AmbientLight(0xfff0e0, 1.7); scene.add(amb);
  const sunL = new THREE.DirectionalLight(0xfff0d0, 2.1); sunL.position.set(-6, 12, 2.5); scene.add(sunL);
  const fillL = new THREE.DirectionalLight(0xfff0d0, 0.8); fillL.position.set(6, 6, 9); scene.add(fillL);
  W.sunOff = [-6, 12, 2.5];
  const S = new THREE.Group();                                             // everything that never moves, merged at the end
  const taken = [];
  const claim = (x, r) => taken.push([x - r, x + r]);
  const isFree = (x, r) => taken.every(([a, b]) => x + r < a || x - r > b);
  for (const a of W.arenas) if (a.spawnX !== null) claim(a.spawnX, 2.3);

  // ---- road, kerb and the promenade pavement
  const rt = roadTex(); rt.repeat.set((L + 60) / 8, 2);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(L + 60, 13), new THREE.MeshLambertMaterial({ map: rt }));
  road.rotation.x = -Math.PI / 2; road.position.set(L / 2, 0, 0.5); road.receiveShadow = true; scene.add(road);
  const pvT = paveTex(); pvT.repeat.set((L + 60) / 2.4, 2.8);
  const pave = new THREE.Mesh(new THREE.BoxGeometry(L + 60, 0.14, 6.8), [M(STONE2), M(STONE2), new THREE.MeshLambertMaterial({ map: pvT }), M(STONE2), M(STONE), M(STONE2)]);
  pave.position.set(L / 2, 0.07, -7.3); pave.receiveShadow = true; scene.add(pave);

  // ---- far layer: three skies that fade into each other, the sun going down, the moon, and the sea
  const far = new THREE.Group(); scene.add(far);
  const skies = [0, 1, 2].map((n) => {
    const t = skyTex(n); t.repeat.set(0.45, 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(130, 9), new THREE.MeshBasicMaterial({ map: t, fog: false, transparent: n > 0, opacity: n ? 0 : 1, depthWrite: n === 0 }));
    m.position.set(0, 4.2, -47 + n * 0.05); m.renderOrder = n - 3; far.add(m);
    return { m, t };
  });
  const sunD = new THREE.Mesh(new THREE.CircleGeometry(1.7, 20), new THREE.MeshBasicMaterial({ color: 0xfff6d0, fog: false })); sunD.position.set(-9, 2.6, -46.8); far.add(sunD);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.75, 16), see(0xf2f0ff, 0, { fog: false })); moon.position.set(12, 2.2, -46.7); far.add(moon);
  const seaM = new THREE.MeshBasicMaterial({ color: 0x2a9ad0, fog: false });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(L + 180, 52), seaM); sea.rotation.x = -Math.PI / 2; sea.position.set(L / 2, -0.6, -36.6); scene.add(sea);
  const skT = streakTex(); skT.repeat.set(16, 4);
  const streaks = new THREE.Mesh(new THREE.PlaneGeometry(L + 180, 52), see(0xffffff, 0.3, { map: skT, fog: false })); streaks.rotation.x = -Math.PI / 2; streaks.position.set(L / 2, -0.58, -36.6); scene.add(streaks);
  const glint = pool(scene, 0, -0.56, -30, 5, 20, 0xffe9a0, 0.5);
  const boats = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(), sm = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false });
    g.add(own(B(2.2, 0.4, 0.8, 0xffffff, 0, 0.2, 0, true), 0xf4f1e6), own(B(0.08, 2.4, 0.08, 0x8a6a4a, 0, 1.5, 0, true), 0x8a6a4a));
    g.add(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.1, 0.6, 0), new THREE.Vector3(1.5, 0.6, 0), new THREE.Vector3(0.1, 2.8, 0)]), sm));
    const lamp = own(B(0.14, 0.14, 0.14, 0xffe9a0, 0, 2.8, 0, true), 0xffe9a0); g.add(lamp);
    scene.add(g); boats.push({ g, sm, lamp, off: i * 40 - 20, z: -22 - i * 7, sp: 0.2 + i * 0.07 });
  }

  // ---- the buildings, with gaps where the promenade opens onto the sea
  const gaps = [[boss.cx - 8.5, boss.cx + 8.5]];
  for (let x = 14 + rand(0, 4); x < boss.cx - 16; x += rand(19, 24)) gaps.push([x, x + rand(4.6, 5.6)]);
  gaps.sort((p, q) => p[0] - q[0]);
  const faces = [], lits = [], neons = [], spots = [];
  let count = 0;
  const building = (x0, w) => {
    const shop = SHOPS[count % SHOPS.length], v = count++, cx = x0 + w / 2, plain = w < 4.2;
    const side = M(dim(hex(shop.wall), 0.7));
    const face = new THREE.MeshBasicMaterial({ map: facadeTex(shop, v % 5, false) });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 6.4, 4), [side, side, side, side, face, side]);
    m.position.set(cx, 3.2, -8.3); scene.add(m); faces.push(face);
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(w, 6.4), see(0xffffff, 0, { map: facadeTex(shop, v % 5, true), blending: THREE.AdditiveBlending }));
    lit.position.set(cx, 3.2, -6.29); scene.add(lit); lits.push(lit.material);
    for (let i = 0; i < 4; i++) spots.push(x0 + (w * (18 + i * 30)) / 128);                        // upstairs windows a sniper can lean out of
    if (plain) return;
    const wx = x0 + w * 0.35, n = hex(shop.neon), aw = hex(shop.awn), sw = w * 0.64, slats = 7;
    for (let i = 0; i < slats; i++) S.add(rotated(B(sw / slats + 0.01, 0.07, 1.0, i % 2 ? 0xffffff : aw, wx - sw / 2 + (i + 0.5) * (sw / slats), 2.62, -5.85), 0.32));     // striped awning
    for (let i = 0; i < slats; i++) S.add(Ball(0.09, i % 2 ? 0xffffff : aw, wx - sw / 2 + (i + 0.5) * (sw / slats), 2.4, -5.36));
    S.add(B(w * 0.6, 0.62, 0.12, 0x3b4a57, wx, 3.12, -6.22));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.56, 0.52), new THREE.MeshBasicMaterial({ map: signTex(shop.name, shop.awn) })); sign.position.set(wx, 3.12, -6.15); scene.add(sign); faces.push(sign.material);
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.56, 0.52), see(0xffffff, 0, { map: neonTex(shop.name, shop.neon), blending: THREE.AdditiveBlending })); neon.position.set(wx, 3.12, -6.14); scene.add(neon);
    const light = { x: wx, y: 2.6, z: -4.6, color: n, power: 0 };
    W.lights.push(light);
    neons.push({ mat: neon.material, seed: rand(0, 9), flick: Math.random() < 0.25, spill: pool(scene, wx, 0.16, -5.0, w * 0.4, 1.3, n, 0), streak: pool(scene, wx, 0.03, -1.4, w * 0.3, 3.2, n, 0), light });
    // things outside the shop
    const k = v % 4, px = x0 + w - 1.3;
    if (k === 0) { S.add(P(0.5, 0.5, 0.05, 0xffffff, px, 0.86, -5.2, 8), P(0.04, 0.04, 0.72, IRON, px, 0.5, -5.2, 6), P(0.04, 0.04, 1.5, 0xffffff, px, 1.6, -5.2, 6), P(0.04, 1.0, 0.36, aw, px, 2.5, -5.2, 8)); for (const s of [-1, 1]) S.add(B(0.34, 0.05, 0.34, aw, px + s * 0.75, 0.56, -5.1), B(0.04, 0.44, 0.04, IRON, px + s * 0.75, 0.34, -5.1)); }   // cafe table and parasol
    else if (k === 1) { S.add(B(0.9, 0.7, 0.6, 0xffffff, px, 0.6, -5.3), B(0.94, 0.1, 0.64, aw, px, 0.98, -5.3), rotated(P(0.3, 0.3, 0.08, IRON, px - 0.3, 0.36, -4.98, 8), Math.PI / 2), P(0.03, 0.03, 1.0, 0xffffff, px + 0.3, 1.5, -5.3, 6), P(0.03, 0.6, 0.26, aw, px + 0.3, 2.1, -5.3, 8)); for (const [dx, c] of [[-0.2, 0xf6c8d8], [0.05, 0xfff2c8], [0.3, 0xb8e8c0]]) S.add(Ball(0.1, c, px + dx, 1.12, -5.3)); }   // ice cream cart
    else if (k === 2) { for (const [dx, c, tilt] of [[-0.3, 0xf2b01c, 0.1], [0.15, 0x2a8fd6, -0.08], [0.55, 0xe86aa0, 0.14]]) S.add(rotated(egg(0.46, 2.1, 0.1, c, px + dx, 1.2, -6.1), 0, 0, tilt), rotated(B(0.05, 1.7, 0.11, 0xffffff, px + dx, 1.2, -6.1), 0, 0, tilt)); }   // surfboards
    else { S.add(B(1.3, 0.34, 0.44, STONE2, px - 0.2, 0.31, -5.5), B(1.2, 0.08, 0.36, 0x3a2a1a, px - 0.2, 0.5, -5.5)); for (let i = 0; i < 5; i++) S.add(Ball(0.16, pick([0xe84a6a, 0xffe14a, 0xffffff, 0xe86aa0]), px - 0.7 + i * 0.25, 0.64, -5.5 + rand(-0.08, 0.08)), Ball(0.2, 0x3a8a4a, px - 0.7 + i * 0.25, 0.54, -5.5)); }   // flower planter
    for (let i = 0; i < 2; i++) { const bx = x0 + (w * (18 + (i * 2 + 0.5) * 30)) / 128; S.add(B(1.3, 0.08, 0.5, 0xffffff, bx, 3.32, -6.06)); for (let j = 0; j < 5; j++) S.add(B(0.04, 0.34, 0.04, IRON, bx - 0.6 + j * 0.3, 3.52, -5.84)); S.add(B(1.3, 0.04, 0.04, IRON, bx, 3.7, -5.84)); }   // balconies
  };
  const fill = (a, b) => { let x = a; while (b - x > 0.5) { let w = Math.min(rand(6, 8.5), b - x); if (b - x - w < 4.2) w = b - x; building(x, w); x += w; } };
  let bxx = -26;
  const bulbs = [];
  for (const [a, b] of gaps) {
    fill(bxx, a); bxx = b;
    const wide = b - a > 8, cx = (a + b) / 2;
    // the sea view: a balustrade at the edge of the promenade, a bench facing the water, bunting strung across
    for (let x = a + 0.3; x < b; x += 0.62) S.add(P(0.07, 0.09, 0.8, WHT, x, 0.55, -10.5, 6));
    S.add(B(b - a, 0.12, 0.26, WHT, cx, 0.98, -10.5), B(b - a, 0.14, 0.3, STONE, cx, 0.2, -10.5));
    if (!wide) {
      S.add(B(1.7, 0.08, 0.44, WOOD, cx, 0.62, -9.4), B(1.7, 0.4, 0.07, WOOD, cx, 0.9, -9.2), B(0.08, 0.5, 0.4, IRON, cx - 0.7, 0.38, -9.4), B(0.08, 0.5, 0.4, IRON, cx + 0.7, 0.38, -9.4));
      for (let i = 0; i <= 8; i++) { const u = i / 8, bulb = own(Ball(0.09, 0xffffff, a + u * (b - a), 4.1 - Math.sin(u * Math.PI) * 0.55, -6.4, true), 0x888888); scene.add(bulb); bulbs.push({ m: bulb.material, c: pick([0xff5a5a, 0xffe14a, 0x5ff5ee, 0x7dff6b, 0xff7ac0]) }); }
    }
  }
  fill(bxx, L + 28);

  // ---- along the kerb: lamp posts and palms in round planters
  const lamps = [];
  for (let lx = 5; lx < L + 10; lx += 11) {
    if (Math.abs(lx - boss.cx) < 8.5 || !isFree(lx, 0.2)) continue;
    S.add(P(0.07, 0.1, 3.6, IRON, lx, 1.94, -4.15, 8), P(0.2, 0.24, 0.3, IRON, lx, 0.29, -4.15, 8), B(0.1, 0.08, 0.8, IRON, lx, 3.7, -3.8), P(0.2, 0.08, 0.14, IRON, lx, 3.66, -3.45, 8));
    const globe = own(Ball(0.19, 0xffffff, lx, 3.5, -3.45, true), 0xdddddd); scene.add(globe);
    const light = { x: lx, y: 3.3, z: -2.8, color: 0xffc070, power: 0 };
    W.lights.push(light);
    lamps.push({ globe: globe.material, light, floor: pool(scene, lx, 0.03, -2.4, 3.6, 2.6, 0xffc070, 0), halo: pool(scene, lx, 3.5, -3.43, 0.75, 0.75, 0xffd9a0, 0, true) });
  }
  const palms = [];
  for (let x = 10.5; x < L + 12; x += 11) {
    if (!isFree(x, 1.4) || Math.abs(x - boss.cx) < 8.5 || Math.abs(x - mid.cx) < 5) continue;
    const p = makePalm(rand(3.2, 3.8), rand(-0.35, 0.35), rand(0, 6));
    p.g.position.set(x, 0.3, -4.5); scene.add(p.g); palms.push(p);
    S.add(P(0.62, 0.52, 0.5, STONE, x, 0.39, -4.5, 8), P(0.66, 0.66, 0.08, WHT, x, 0.66, -4.5, 8), P(0.5, 0.5, 0.06, 0x3a2a1a, x, 0.68, -4.5, 8));
  }

  // ---- the fight with The Croc Bot: road works, with the manhole it bursts out of
  {
    const cx = mid.cx;
    for (const [px, py] of [[-1.7, 0.75], [0, 0.75], [-0.85, 2.05]]) {                             // stacked concrete pipes, open ends toward the street
      S.add(rotated(P(0.74, 0.74, 1.7, 0xa8a8a0, cx - 5 + px, py + 0.14, -5.4, 8), Math.PI / 2));
      const inner = new THREE.Mesh(new THREE.CircleGeometry(0.58, 14), new THREE.MeshBasicMaterial({ color: 0x0c0e0c })); inner.position.set(cx - 5 + px, py + 0.14, -4.54); scene.add(inner);
    }
    for (const bx of [cx - 1.6, cx + 0.6, cx + 5.4]) { S.add(B(0.07, 1.0, 0.07, 0x8a9099, bx - 0.7, 0.64, -4.4), B(0.07, 1.0, 0.07, 0x8a9099, bx + 0.7, 0.64, -4.4)); for (let i = 0; i < 7; i++) S.add(B(0.2, 0.22, 0.05, i % 2 ? 0xffffff : 0xf2701c, bx - 0.6 + i * 0.2, 0.92, -4.4)); }
    S.add(B(1.1, 0.8, 0.8, 0xe0a81c, cx + 3, 0.6, -5.3), B(0.9, 0.3, 0.6, 0x2a2a30, cx + 3, 1.15, -5.3), P(0.3, 0.3, 0.12, 0x15151a, cx + 2.6, 0.34, -4.86, 8).rotateX(Math.PI / 2), P(0.3, 0.3, 0.12, 0x15151a, cx + 3.4, 0.34, -4.86, 8).rotateX(Math.PI / 2));   // generator
    S.add(B(0.06, 1.5, 0.06, 0x8a9099, cx + 6.4, 0.9, -4.6), rotated(B(0.8, 0.8, 0.04, 0xf2b01c, cx + 6.4, 1.8, -4.58), 0, 0, Math.PI / 4), B(0.1, 0.36, 0.02, 0x1c1c22, cx + 6.4, 1.86, -4.55), B(0.1, 0.1, 0.02, 0x1c1c22, cx + 6.4, 1.56, -4.55));                   // warning sign
    for (const [x, z] of [[cx - 2.8, -3.6], [cx + 1.8, -3.5], [cx + 4.4, -3.6]]) S.add(P(0.02, 0.2, 0.55, 0xf2701c, x, 0.3, z, 8), P(0.24, 0.24, 0.05, 0xf2701c, x, 0.03, z, 8));
    claim(cx, 7.5);
    const mx = cx + 2.5, mz = -0.6;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.74, 16), new THREE.MeshBasicMaterial({ color: 0x040806 })); hole.rotation.x = -Math.PI / 2; hole.position.set(mx, 0.012, mz); scene.add(hole);
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.74, 0.92, 16), new THREE.MeshBasicMaterial({ color: 0x4a4a52 })); rim.rotation.x = -Math.PI / 2; rim.position.set(mx, 0.013, mz); scene.add(rim);
    const cover = new THREE.Group(); cover.add(P(0.78, 0.78, 0.07, 0x3a3a42, 0, 0, 0, 8), P(0.6, 0.6, 0.075, 0x2a2a30, 0, 0, 0, 8), B(1.0, 0.08, 0.1, 0x3a3a42), B(0.1, 0.08, 1.0, 0x3a3a42));
    cover.position.set(mx, 0.05, mz); scene.add(cover);
    W.manhole = { x: mx, z: mz, cover };
  }

  // ---- the boss arena: a round plaza open to the sea, with a fountain and an open storm drain
  {
    const cx = boss.cx;
    const pzT = plazaTex();
    // one pattern across two levels: the part on the pavement, and the part painted over the road
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(19, 6.8), new THREE.MeshLambertMaterial({ map: pzT })); plaza.rotation.x = -Math.PI / 2; plaza.position.set(cx, 0.148, -7.3); plaza.receiveShadow = true;
    const flat = new THREE.Mesh(new THREE.PlaneGeometry(19, 8.4), new THREE.MeshLambertMaterial({ map: pzT })); flat.rotation.x = -Math.PI / 2; flat.position.set(cx, 0.008, 0.3); flat.receiveShadow = true;
    const uv = plaza.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 0.553 + uv.getY(i) * 0.447);
    const uv2 = flat.geometry.attributes.uv; for (let i = 0; i < uv2.count; i++) uv2.setY(i, uv2.getY(i) * 0.553);
    scene.add(plaza, flat);
    // fountain
    // kept apart from the rest of the street so it can be flattened when the robot lands on it
    const fount = new THREE.Group();
    fount.add(P(1.35, 1.45, 0.5, STONE, cx + 0.5, 0.39, -8.8, 8), P(1.4, 1.4, 0.1, WHT, cx + 0.5, 0.66, -8.8, 8), P(0.26, 0.34, 1.1, STONE, cx + 0.5, 1.0, -8.8, 8), P(0.7, 0.3, 0.2, WHT, cx + 0.5, 1.6, -8.8, 8));
    scene.add(fuse(fount));
    const water = disc(1.25, 0x58c8d8, cx + 0.5, 0.72, -8.8, 0.9); scene.add(water);
    W.fountain = [cx + 0.5, -8.8];
    W.smashFountain = () => {
      fount.visible = water.visible = false; W.fountain = null;
      if (!W.fx) return;
      for (let i = 0; i < 16; i++) W.fx.part(cx + 0.5 + rand(-1.2, 1.2), 0.5, -8.2, i % 2 ? 0xb9b2a6 : 0xf2f2f2, rand(-5, 5), rand(4, 10), rand(1, 6), rand(0.2, 0.45), 1.5);
      for (let i = 0; i < 20; i++) W.fx.part(cx + 0.5 + rand(-1.5, 1.5), 0.4, -7.4, i % 2 ? 0xdff4ff : 0x9fe0ff, rand(-4, 4), rand(5, 11), rand(1, 5), 0.1, 1.0, true);
    };
    for (const s of [-1, 1]) {                                                                     // tall lamps with three globes
      const lx = cx + s * 7.6;
      S.add(P(0.08, 0.12, 3.4, IRON, lx, 1.84, -5.2, 8), P(0.24, 0.28, 0.34, IRON, lx, 0.31, -5.2, 8), B(1.1, 0.07, 0.07, IRON, lx, 3.3, -5.2));
      for (const dx of [-0.5, 0, 0.5]) { const globe = own(Ball(0.17, 0xffffff, lx + dx, 3.5 + (dx ? 0 : 0.2), -5.2, true), 0xdddddd); scene.add(globe); lamps.push({ globe: globe.material, light: null, floor: null, halo: dx ? null : pool(scene, lx, 3.6, -5.18, 1.0, 0.8, 0xffd9a0, 0, true) }); }
      const light = { x: lx, y: 3.2, z: -3.6, color: 0xffc070, power: 0 }; W.lights.push(light);
      lamps.push({ globe: null, light, floor: pool(scene, lx - s * 1.5, 0.03, -2.2, 4.4, 3.2, 0xffc070, 0), halo: null });
      S.add(B(1.7, 0.08, 0.44, WOOD, cx + s * 4.6, 0.62, -9.6), B(1.7, 0.4, 0.07, WOOD, cx + s * 4.6, 0.9, -9.4));
    }
    // the storm drain Evil Shark's gang came up through: grate thrown open, green light from below
    const dx = cx - 5.6, dz = -5.2;
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.5), new THREE.MeshBasicMaterial({ color: 0x030604 })); hole.rotation.x = -Math.PI / 2; hole.position.set(dx, 0.152, dz); scene.add(hole);
    S.add(B(2.6, 0.12, 0.16, STONE2, dx, 0.2, dz - 0.8), B(2.6, 0.12, 0.16, STONE2, dx, 0.2, dz + 0.8), B(0.16, 0.12, 1.7, STONE2, dx - 1.22, 0.2, dz), B(0.16, 0.12, 1.7, STONE2, dx + 1.22, 0.2, dz));
    const grate = new THREE.Group(); for (let i = 0; i < 8; i++) grate.add(B(0.07, 0.06, 1.5, IRON, -1.05 + i * 0.3, 0, 0)); grate.add(B(2.3, 0.07, 0.08, IRON, 0, 0, -0.72), B(2.3, 0.07, 0.08, IRON, 0, 0, 0.72));
    grate.position.set(dx, 0.85, dz - 1.25); grate.rotation.x = -1.15; S.add(grate);
    W.sewer = { x: dx, z: dz, glow: pool(scene, dx, 0.16, dz, 2.0, 1.4, SLIME, 0.35), light: { x: dx, y: 0.9, z: dz + 0.6, color: SLIME, power: 0.6 } };
    W.lights.push(W.sewer.light);
  }

  // ---- foreground: bollards and planters along the near kerb, low enough not to hide the fight
  for (let x = -2; x < L + 12; x += rand(3.2, 5.5)) {
    if (Math.random() < 0.45) { S.add(P(0.14, 0.16, 0.9, 0x15151a, x, 0.45, 4.9, 8), Ball(0.17, 0x15151a, x, 0.92, 4.9)); continue; }
    S.add(B(1.5, 0.6, 0.5, 0x2a2a30, x, 0.3, 4.95)); for (let i = 0; i < 5; i++) S.add(Ball(0.2, i % 2 ? 0x1f5a2e : 0x2a6a3a, x - 0.56 + i * 0.28, 0.72, 4.95));
  }

  scene.add(fuse(S));

  // ---- shark snipers: they lean out of an upstairs window to aim, fire, and duck back in
  const snipers = [];
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const fin = P(0.01, 0.22, 0.4, 0xe0a81c, 0, 0.42, 0.05, 4); fin.scale.x = 0.2;
    g.add(egg(0.56, 0.54, 0.64, 0xf2f2f2, 0, 0, 0.2), rotated(P(0.02, 0.16, 0.4, 0x6a6470, 0, -0.06, 0.62, 4), Math.PI / 2), fin, B(0.9, 0.34, 0.5, 0xf2f2f2, 0, -0.42, 0), B(0.94, 0.08, 0.54, 0xe0a81c, 0, -0.28, 0));
    g.add(own(B(0.4, 0.09, 0.06, 0xff2a2a, 0, 0.06, 0.49, true), 0xff2a2a));
    g.add(rotated(B(0.1, 0.12, 1.2, 0x23232c, 0.34, 0.08, 0.5), 0.41), rotated(B(0.14, 0.2, 0.3, 0x3a3a42, 0.34, 0.18, 0.2), 0.41), B(0.2, 0.2, 0.3, 0xf2f2f2, 0.34, -0.1, 0.3));     // rifle held up beside the head
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), see(0xff2a2a, 0.9, { blending: THREE.AdditiveBlending })); dot.position.set(0.34, -0.16, 1.07); g.add(dot);
    g.scale.setScalar(1.45); g.visible = false; scene.add(g);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ color: 0x0c0c14 })); back.visible = false; scene.add(back);      // the dark open window behind them
    snipers.push({ g, back, dot, t: 9, hold: 0 });
  }
  W.sniperAt = (x, hold) => {
    const sx = spots.reduce((best, s) => (Math.abs(s - x) < Math.abs(best - x) ? s : best), spots[0]);
    const sn = snipers.find((s) => !s.g.visible) || snipers[0];
    sn.t = 0; sn.hold = hold; sn.g.position.set(sx - 0.49, 3.8, -6.9); sn.g.visible = true;
    sn.back.position.set(sx - 0.49, 3.85, -6.27); sn.back.visible = true;
    return sx;
  };

  // ---- the Flying Evil Shark Robot passes overhead now and then: all you see is its shadow
  const sh = new THREE.Shape();
  sh.moveTo(4.6, 0); sh.quadraticCurveTo(2.5, 1.5, 0.6, 1.3); sh.lineTo(-0.4, 3.4); sh.lineTo(-1.2, 1.2); sh.quadraticCurveTo(-3, 0.9, -4.2, 0.4); sh.lineTo(-5.6, 2.0); sh.lineTo(-5.0, 0);
  sh.lineTo(-5.6, -2.0); sh.lineTo(-4.2, -0.4); sh.quadraticCurveTo(-3, -0.9, -1.2, -1.2); sh.lineTo(-0.4, -3.4); sh.lineTo(0.6, -1.3); sh.quadraticCurveTo(2.5, -1.5, 4.6, 0);
  const shadow = new THREE.Mesh(new THREE.ShapeGeometry(sh), see(0x000000, 0.3)); shadow.rotation.x = -Math.PI / 2; shadow.rotation.z = Math.PI; shadow.position.y = 0.2; shadow.visible = false; shadow.renderOrder = 2; scene.add(shadow);
  let flyT = 9, flyX = 0;

  // ---- time of day and everything that moves
  const K = {
    bg: [C(0xbfe0ee), C(0xf0a070), C(0x161230)], amb: [C(0xfff0e0), C(0xffc8a0), C(0xa8a4ff)], sun: [C(0xfff0d0), C(0xff9a50), C(0xb8b0ff)],
    face: [C(0xffffff), C(0xf2b890), C(0x4a4868)], sea: [C(0x2a9ad0), C(0xd87a58), C(0x141a3a)], disc: [C(0xfff6d0), C(0xffb040), C(0xff5a2a)], sail: [C(0xffffff), C(0xffc8a0), C(0x4a4868)],
  };
  const tmp = new THREE.Color();
  W.anim.push((t, dt) => {
    const k = smooth(0, 1, clamp((W.camX - 10) / (boss.cx - 26), 0, 1));                           // 0 afternoon, 0.5 dusk, 1 night
    const dark = smooth(0.42, 0.8, k);
    W.dark = dark;
    tri(scene.background, k, ...K.bg); scene.fog.color.copy(scene.background);
    tri(amb.color, k, ...K.amb); amb.intensity = 1.7 - 0.3 * k;
    const low = smooth(0, 0.62, k);                                                                 // how far the sun has dropped
    W.sunOff = [-6 - 6 * low, 12 - 8.6 * low, 2.5]; W.sunMoves = true; W.shadowK = 1 - 0.6 * smooth(0.6, 1, k);
    sunL.position.set(W.sunOff[0], W.sunOff[1], W.sunOff[2]);
    tri(sunL.color, k, ...K.sun); sunL.intensity = 2.1 - 0.9 * k; fillL.color.copy(sunL.color); fillL.intensity = sunL.intensity * 0.4;
    tri(tmp, k, ...K.face); for (const f of faces) f.color.copy(tmp);
    tri(seaM.color, k, ...K.sea); streaks.material.opacity = 0.3 - 0.18 * k; skT.offset.x = t * 0.006;
    skies[1].m.material.opacity = clamp(k * 2, 0, 1); skies[2].m.material.opacity = clamp((k - 0.5) * 2, 0, 1);
    far.position.x = W.camX; for (const s of skies) s.t.offset.x = W.camX * 0.0012 + t * 0.0005;
    sunD.position.y = 2.6 - 5.6 * k; tri(sunD.material.color, k, ...K.disc);
    moon.material.opacity = clamp((k - 0.6) * 2.5, 0, 1);
    glint.position.x = W.camX - 9; glint.material.opacity = 0.5 * Math.sin(Math.min(1, k * 1.5) * Math.PI) + 0.12;
    tri(tmp, k, ...K.sail);
    for (const b of boats) { b.g.position.set(W.camX * 0.75 + b.off + ((t * b.sp) % 40), -0.6 + Math.sin(t * 1.2 + b.off) * 0.06, b.z); b.g.rotation.z = Math.sin(t + b.off) * 0.04; b.sm.color.copy(tmp); b.lamp.material.color.setHex(dark > 0.5 ? 0xffe9a0 : 0x8a6a4a); }
    for (const m of lits) m.opacity = dark;
    for (const n of neons) {
      let f = 0.92 + 0.08 * Math.sin(t * 30 + n.seed);
      if (n.flick) f *= Math.sin(t * 9 + n.seed) * Math.sin(t * 23 + n.seed * 2) > 0.3 ? 0.15 : 1;
      n.mat.opacity = dark * f; n.spill.material.opacity = 0.45 * dark * f; n.streak.material.opacity = 0.16 * dark * f; n.light.power = dark * f;
    }
    for (const l of lamps) {
      if (l.globe) l.globe.color.setHex(dark > 0.3 ? 0xfff2c0 : 0xdddddd);
      if (l.light) l.light.power = 1.3 * dark;
      if (l.floor) l.floor.material.opacity = 0.5 * dark;
      if (l.halo) l.halo.material.opacity = 0.5 * dark;
    }
    bulbs.forEach((b, i) => b.m.color.setHex(dark > 0.3 ? ((i + Math.floor(t * 3)) % 4 ? b.c : 0xffffff) : 0x9a9a92));
    for (const p of palms) { p.crown.rotation.z = Math.sin(t * 1.3 + p.seed) * 0.06; p.crown.rotation.x = Math.cos(t * 0.9 + p.seed) * 0.05; }
    W.sewer.glow.material.opacity = 0.3 + 0.3 * dark + Math.sin(t * 3) * 0.06; W.sewer.light.power = 0.4 + 0.8 * dark;
    for (const s of snipers) {
      if (!s.g.visible) continue;
      s.t += dt;
      const out = s.t < s.hold + 0.45 ? clamp(s.t / 0.25, 0, 1) : clamp(1 - (s.t - s.hold - 0.45) / 0.25, 0, 1);
      s.g.position.z = -6.9 + 0.85 * out; s.g.rotation.z = Math.sin(s.t * 20) * 0.02;
      s.dot.scale.setScalar(0.7 + Math.abs(Math.sin(s.t * 14)) * 0.8);
      if (s.t > s.hold + 0.75) { s.g.visible = false; s.back.visible = false; }
    }
    // the shadow of the robot crossing the street
    flyT -= dt;
    if (flyT <= 0 && !shadow.visible && W.camX < boss.cx - 15) { shadow.visible = true; flyX = W.camX + 19; W.flyover = true; }
    if (shadow.visible) {
      flyX -= dt * 17;
      shadow.position.set(flyX, 0.16, 0.3 + Math.sin(flyX * 0.3) * 0.8); shadow.scale.setScalar(1.25);
      if (flyX < W.camX - 20) { shadow.visible = false; flyT = rand(20, 30); }
    }
    if (W.fx && W.fountain && Math.abs(W.fountain[0] - W.camX) < 13) for (let i = 0; i < 2; i++) W.fx.part(W.fountain[0] + rand(-0.1, 0.1), 1.7, W.fountain[1], i ? 0xdff4ff : 0x9fe0ff, rand(-1.1, 1.1), rand(2.5, 4), rand(-0.6, 0.6), 0.07, 0.6, true);
  });
}
