// Level geometry: floors, backdrops, enemy spawners, breakables and hazard props.
import * as THREE from 'three';
import { B, Ball, M } from './models.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const texCache = new Map();

function mkTex(key, w, h, draw) {
  const out = (t) => { const c = t.clone(); c.needsUpdate = true; return c; };
  if (texCache.has(key)) return out(texCache.get(key));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return out(t);
}

function speckle(g, w, h, base, n = 260) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.14)';
    g.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, 1 + ((Math.random() * 3) | 0), 1);
  }
}

const FLOORS = {
  asphalt: (g, w, h) => { speckle(g, w, h, '#34343f'); g.fillStyle = '#c9b037'; g.fillRect(8, 30, 28, 3); },
  road: (g, w, h) => { speckle(g, w, h, '#5a5d66'); g.fillStyle = '#e8e8e8'; g.fillRect(8, 30, 28, 3); },
  metal: (g, w, h) => {
    speckle(g, w, h, '#5b6068'); g.strokeStyle = '#3a3e45'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    g.fillStyle = '#8a9099'; for (const [x, y] of [[5, 5], [w - 7, 5], [5, h - 7], [w - 7, h - 7]]) g.fillRect(x, y, 2, 2);
  },
  planks: (g, w, h) => {
    speckle(g, w, h, '#8a5a2e');
    for (let y = 0; y < h; y += 8) {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, w, 1);
      g.fillRect(((y * 7) % w), y, 1, 8);
      if ((y / 8) % 3 === 0) { g.fillStyle = 'rgba(255,220,160,.08)'; g.fillRect(0, y + 1, w, 7); }
    }
  },
  sand: (g, w, h) => speckle(g, w, h, '#e3c88a', 500),
};

function floorTex(kind, rx, ry) {
  const t = mkTex('floor-' + kind, 64, 64, FLOORS[kind]);
  t.repeat.set(rx, ry);
  return t;
}

function facadeTex(night, i) {
  return mkTex(`facade-${night}-${i}`, 64, 96, (g, w, h) => {
    const bases = night ? ['#2a1f4a', '#1f2a4a', '#3a1f3f', '#22223a'] : ['#c9b79a', '#a9b8c4', '#d8a58a', '#b7c9a4'];
    speckle(g, w, h, bases[i % 4], 200);
    const neon = ['#ff3df2', '#35e0ff', '#ffe14a', '#7dff6b'];
    for (let y = 6; y < 58; y += 14) for (let x = 6; x < 58; x += 14) {
      const lit = Math.random() < 0.6;
      g.fillStyle = night ? (lit ? pick(['#ffe9a0', '#9fe8ff', '#ffb0f0']) : '#11111f') : (lit ? '#5d8fb5' : '#2f4f6b');
      g.fillRect(x, y, 9, 10);
      if (!night && Math.random() < 0.3) { g.fillStyle = '#7d8ea0'; g.fillRect(x + 2, y + 4, 5, 6); g.fillStyle = '#ff2222'; g.fillRect(x + 3, y + 5, 1, 1); g.fillRect(x + 5, y + 5, 1, 1); }
    }
    // storefront
    g.fillStyle = night ? '#0c0c18' : '#3b4a57'; g.fillRect(4, 66, 56, 30);
    g.fillStyle = night ? neon[i % 4] : '#f3efe3'; g.fillRect(4, 62, 56, 5);
    g.fillStyle = night ? '#1b2440' : '#8fb7d1'; g.fillRect(8, 72, 20, 16); g.fillRect(36, 72, 20, 24);
    if (night) { g.fillStyle = neon[(i + 1) % 4]; g.fillRect(10, 74, 16, 2); g.fillRect(38, 74, 2, 12); }
  });
}

function wallTex() {
  return mkTex('factory-wall', 64, 64, (g, w, h) => {
    speckle(g, w, h, '#4a4038');
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); g.fillRect(0, 40, w, 2);
    g.fillStyle = '#c9a227'; for (let x = 0; x < w; x += 12) { g.fillRect(x, 56, 6, 8); }
    g.fillStyle = '#6b5a4a'; g.fillRect(10, 10, 20, 16); g.fillStyle = '#ff8a2a'; g.fillRect(40, 14, 12, 8);
  });
}

function plane(w, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

// Soft additive light pools: fakes the baked coloured lighting of PS1-era stages.
let glowTex = null;
function glow(scene, x, z, r, color, opacity = 0.5, wallY = null) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#666'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    glowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  if (wallY === null) { m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.scale.y = 0.7; }
  else m.position.set(x, wallY, z);
  m.renderOrder = 1;
  scene.add(m);
}

// ---------- breakables ----------
// parts: [w,h,d,color,x,y,z,glow]
const BREAK = {
  car: { hp: 8, r: 1.7, back: true, parts: (c) => [[3.2, 0.7, 1.5, c, 0, 0.6, 0], [1.7, 0.6, 1.3, 0x1c2733, -0.1, 1.2, 0], [0.6, 0.6, 1.6, 0x111111, -1, 0.3, 0], [0.6, 0.6, 1.6, 0x111111, 1, 0.3, 0], [0.1, 0.2, 1.2, 0xfff2a8, 1.6, 0.65, 0, true]] },
  hydrant: { hp: 2, r: 0.5, parts: () => [[0.36, 0.7, 0.36, 0xd32f2f, 0, 0.35, 0], [0.46, 0.12, 0.46, 0xd32f2f, 0, 0.76, 0], [0.6, 0.14, 0.14, 0xbdbdbd, 0, 0.45, 0]] },
  tree: { back: true, hp: 4, r: 0.6, parts: () => [[0.3, 1.6, 0.3, 0x6b4a2a, 0, 0.8, 0], [1.4, 1.2, 1.4, 0x2e8b3d, 0, 2.2, 0], [0.9, 0.6, 0.9, 0x38a34a, 0, 3.0, 0]] },
  trashcan: { hp: 2, r: 0.5, parts: () => [[0.6, 0.9, 0.6, 0x7a8088, 0, 0.45, 0], [0.7, 0.1, 0.7, 0x5a6068, 0, 0.95, 0]] },
  crate: { hp: 3, r: 0.7, parts: () => [[1, 1, 1, 0xa9793f, 0, 0.5, 0], [1.04, 0.12, 1.04, 0x7a5528, 0, 0.9, 0], [1.04, 0.12, 1.04, 0x7a5528, 0, 0.1, 0]] },
  pipes: { hp: 4, r: 1.0, parts: () => [[1.9, 0.4, 0.4, 0xb5651d, 0, 0.2, -0.22], [1.9, 0.4, 0.4, 0xb5651d, 0, 0.2, 0.22], [1.9, 0.4, 0.4, 0xc9762a, 0, 0.6, 0]] },
  cannon: { hp: 6, r: 0.9, parts: () => [[1.5, 0.42, 0.42, 0x1a1a1a, 0.2, 0.7, 0], [1.0, 0.4, 0.7, 0x6b4a2a, -0.1, 0.35, 0], [0.5, 0.5, 0.9, 0x3a2a1a, -0.1, 0.25, 0]] },
  barrel: { hp: 2, r: 0.55, parts: () => [[0.7, 1.0, 0.7, 0x8a5a2e, 0, 0.5, 0], [0.74, 0.08, 0.74, 0x333333, 0, 0.8, 0], [0.74, 0.08, 0.74, 0x333333, 0, 0.2, 0]] },
  weaponrack: { hp: 3, r: 0.8, drop: 'power', parts: () => [[1.6, 0.1, 0.4, 0x6b4a2a, 0, 1.3, 0], [0.1, 1.4, 0.4, 0x6b4a2a, -0.75, 0.7, 0], [0.1, 1.4, 0.4, 0x6b4a2a, 0.75, 0.7, 0], [0.07, 1.0, 0.07, 0xd0d6dc, -0.35, 0.7, 0], [0.07, 1.0, 0.07, 0xd0d6dc, 0, 0.7, 0], [0.07, 1.0, 0.07, 0xd0d6dc, 0.35, 0.7, 0]] },
  treasure: { hp: 3, r: 0.7, drop: 'gold', parts: () => [[1.0, 0.6, 0.7, 0x6b4a2a, 0, 0.3, 0], [0.9, 0.16, 0.6, 0xffd23f, 0, 0.66, 0, true], [0.12, 0.2, 0.74, 0xc9a227, 0, 0.35, 0]] },
  sandcastle: { hp: 2, r: 0.7, parts: () => [[1.2, 0.5, 1.2, 0xd4b06a, 0, 0.25, 0], [0.7, 0.5, 0.7, 0xd4b06a, 0, 0.75, 0], [0.3, 0.4, 0.3, 0xd4b06a, 0, 1.2, 0], [0.04, 0.3, 0.04, 0x333333, 0, 1.5, 0], [0.2, 0.12, 0.02, 0xd32f2f, 0.1, 1.6, 0]] },
  umbrella: { back: true, hp: 2, r: 0.6, parts: (c) => [[0.08, 2.0, 0.08, 0xeeeeee, 0, 1, 0], [1.9, 0.14, 1.9, c, 0, 2.05, 0], [1.0, 0.14, 1.0, 0xffffff, 0, 2.15, 0]] },
  bike: { hp: 4, r: 0.9, parts: () => [[1.3, 0.35, 0.3, 0x8a1c1c, 0, 0.65, 0], [0.55, 0.55, 0.14, 0x111111, -0.6, 0.28, 0], [0.55, 0.55, 0.14, 0x111111, 0.6, 0.28, 0], [0.08, 0.5, 0.6, 0xbdbdbd, 0.5, 0.95, 0]] },
  phonebooth: { back: true, hp: 5, r: 0.6, parts: () => [[0.9, 2.2, 0.9, 0xc62828, 0, 1.1, 0], [0.92, 1.0, 0.6, 0x9fd8ff, 0, 1.4, 0, true], [1.0, 0.14, 1.0, 0x8e1c1c, 0, 2.25, 0]] },
  busstop: { back: true, hp: 5, r: 1.1, parts: () => [[2.2, 0.1, 0.9, 0x3d6fa5, 0, 2.2, 0], [0.1, 2.2, 0.1, 0x8a9099, -1, 1.1, 0], [0.1, 2.2, 0.1, 0x8a9099, 1, 1.1, 0], [1.6, 0.12, 0.4, 0x8a5a2e, 0, 0.5, 0], [2.0, 1.2, 0.05, 0x9fd8ff, 0, 1.4, -0.4]] },
};
const CAR_COLORS = [0xd32f2f, 0x1976d2, 0xf9a825, 0x7b1fa2, 0x2e7d32];

function makeBreakable(kind, x, z) {
  const def = BREAK[kind];
  const g = new THREE.Group();
  const color = pick(CAR_COLORS);
  const colors = [];
  for (const [w, h, d, c, px, py, pz, glow] of def.parts(color)) { g.add(B(w, h, d, c, px, py, pz, !!glow)); colors.push(c); }
  g.position.set(x, 0, z);
  return { kind, x, z, hp: def.hp, r: def.r, drop: def.drop, mesh: g, colors, shake: 0 };
}

// ---------- themes ----------
const THEMES = {
  city(scene, W, level) {
    const night = !!level.night;
    const sky = night ? 0x1a1030 : 0x9fd3e8;
    scene.background = new THREE.Color(sky);
    scene.fog = new THREE.Fog(sky, 26, 60);
    scene.add(new THREE.AmbientLight(night ? 0xc0b0ff : 0xfff0e0, night ? 2.0 : 1.7));
    const d = new THREE.DirectionalLight(night ? 0xffb0f0 : 0xfff4d6, night ? 2.4 : 2.0);
    d.position.set(-4, 10, 8); scene.add(d);
    const L = W.length;
    scene.add(plane(L + 60, 13, new THREE.MeshLambertMaterial({ map: floorTex(night ? 'asphalt' : 'road', (L + 60) / 5, 2.6) }), L / 2, 0, 0.5));
    scene.add(B(L + 60, 0.16, 2.4, night ? 0x4a4a5a : 0xb9b9b0, L / 2, 0.08, -5.0));
    for (let x = -20, i = 0; x < L + 20; i++) {
      const w = rand(5, 8), h = rand(7, 10);
      const t = facadeTex(night, i % 4); t.repeat.set(Math.round(w / 3.5), 1);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 3), new THREE.MeshBasicMaterial({ map: t, color: night ? 0xffffff : 0xdddddd }));
      b.position.set(x + w / 2, h / 2, -7.6);
      scene.add(b);
      x += w + (Math.random() < 0.2 ? 0.6 : 0);
    }
    for (let x = 5; x < L; x += 11) {
      scene.add(B(0.14, 3.6, 0.14, 0x30343a, x, 1.8, -4.1));
      scene.add(B(0.6, 0.12, 0.3, 0x30343a, x, 3.6, -3.9));
      scene.add(B(0.4, 0.1, 0.24, night ? 0xffe9a0 : 0xdddddd, x, 3.52, -3.85, night));
    }
    const neon = [0xff3df2, 0x35e0ff, 0xffe14a, 0x7dff6b];
    for (let x = 5, i = 0; x < L; x += 11, i++) {
      glow(scene, x, -2.2, 4.2, night ? 0xffc070 : 0xffe0a0, night ? 0.55 : 0.25);
      if (night) glow(scene, x + 5.5, -3.2, 3.6, neon[i % 4], 0.4);
      if (night) glow(scene, x + 5.5, 2.5, 4.5, neon[(i + 2) % 4], 0.16);
    }
    W.doorColor = night ? 0x3a1c4a : 0x55606a; W.signColor = night ? 0xff3df2 : 0xff3355;
  },

  factory(scene, W) {
    scene.background = new THREE.Color(0x1a1410);
    scene.fog = new THREE.Fog(0x1a1410, 24, 55);
    scene.add(new THREE.AmbientLight(0xffd0a0, 1.25));
    const d = new THREE.DirectionalLight(0xffb070, 1.8); d.position.set(3, 10, 8); scene.add(d);
    const L = W.length;
    scene.add(plane(L + 60, 13, new THREE.MeshLambertMaterial({ map: floorTex('metal', (L + 60) / 2.5, 5) }), L / 2, 0, 0.5));
    const wt = wallTex(); wt.repeat.set((L + 60) / 4.5, 2);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(L + 60, 9), new THREE.MeshBasicMaterial({ map: wt }));
    wall.position.set(L / 2, 4.5, -5.6); scene.add(wall);
    scene.add(B(L + 60, 0.5, 1.0, 0x2a2a2a, L / 2, 0.25, -5.0));
    scene.add(B(L + 60, 0.06, 0.8, 0xc9a227, L / 2, 0.52, -5.0));
    scene.add(B(L + 60, 0.3, 0.3, 0xb5651d, L / 2, 4.4, -5.3));
    scene.add(B(L + 60, 0.2, 0.2, 0x8a9099, L / 2, 3.7, -5.35));
    for (let x = 9; x < L; x += 11) {
      scene.add(B(0.5, 5, 0.5, 0x8a4a1d, x, 2.5, -5.2));
      scene.add(B(0.36, 0.36, 1.2, 0x9aa0a8, x, 0.9, -4.5));
      scene.add(B(0.5, 0.5, 0.2, 0x5a6068, x, 0.9, -3.9));
      W.steamXs.push(x);
    }
    for (let x = 3, i = 0; x < L; x += 11, i++) {
      scene.add(B(1.6, 1.0, 0.1, 0xff7a1a, x, 2.4, -5.5, true));
      glow(scene, x, -2.6, 4.5, 0xff7a1a, 0.6);
      glow(scene, x, -5.45, 3.2, 0xff7a1a, 0.5, 2.4);
      glow(scene, x + 5.5, 1.5, 4.5, i % 2 ? 0x35c0a0 : 0xc0a035, 0.22);
    }
    W.doorColor = 0x55606a; W.signColor = 0xffaa00;
  },

  ship(scene, W) {
    const sky = 0xf2a65a;
    scene.background = new THREE.Color(sky);
    scene.fog = new THREE.Fog(sky, 24, 70);
    scene.add(new THREE.AmbientLight(0xffe0c0, 1.7));
    const d = new THREE.DirectionalLight(0xffc890, 2.0); d.position.set(-6, 9, 6); scene.add(d);
    const L = W.length;
    scene.add(plane(600, 300, new THREE.MeshBasicMaterial({ color: 0x1f6f9c }), L / 2, -1.6, -60));
    const deck = new THREE.Mesh(new THREE.BoxGeometry(L + 30, 1.6, 9), [M(0x5a3a1c), M(0x5a3a1c), new THREE.MeshLambertMaterial({ map: floorTex('planks', (L + 30) / 4, 2.2) }), M(0x5a3a1c), M(0x6b4522), M(0x5a3a1c)]);
    deck.position.set(L / 2, -0.8, -0.3); scene.add(deck);
    for (const a of W.arenas) W.gaps.push([a.cx + 2, a.cx + 6]);
    const inGap = (x) => W.gaps.some(([a, b]) => x > a - 0.4 && x < b + 0.4);
    for (let x = -14; x < L + 14; x += 2) {
      scene.add(B(0.16, 1.0, 0.16, 0x6b4522, x, 0.5, -4.7));
      scene.add(B(2, 0.12, 0.12, 0x8a5a2e, x + 1, 1.0, -4.7));
      if (!inGap(x) && !inGap(x + 2)) {
        scene.add(B(0.16, 0.9, 0.16, 0x6b4522, x, 0.45, 4.1));
        scene.add(B(2, 0.12, 0.12, 0x8a5a2e, x + 1, 0.9, 4.1));
      } else if (!inGap(x)) scene.add(B(0.16, 0.9, 0.16, 0x6b4522, x, 0.45, 4.1));
    }
    for (let x = 9; x < L; x += 22) {
      scene.add(B(0.5, 14, 0.5, 0x5a3a1c, x, 7, -4.3));
      scene.add(B(7, 4.2, 0.1, 0xf3ead2, x, 5.2, -4.5));
      scene.add(B(7.4, 0.2, 0.2, 0x5a3a1c, x, 7.3, -4.5));
      scene.add(B(0.3, 0.4, 0.3, 0xffd27a, x + 0.5, 2.6, -4.2, true));  // lantern
      glow(scene, x + 0.5, -2.4, 4.5, 0xffb050, 0.55);
      glow(scene, x + 11, 1.5, 5, 0xff7040, 0.18);
    }
    W.zMin = -3.6; W.doorColor = 0x6b4522; W.signColor = 0xffd23f;
  },

  beach(scene, W) {
    const sky = 0x8fd6f5;
    scene.background = new THREE.Color(sky);
    scene.fog = new THREE.Fog(sky, 26, 75);
    scene.add(new THREE.AmbientLight(0xffffff, 2.0));
    const d = new THREE.DirectionalLight(0xfff2c0, 2.2); d.position.set(4, 10, 6); scene.add(d);
    const L = W.length;
    scene.add(plane(L + 60, 13, new THREE.MeshLambertMaterial({ map: floorTex('sand', (L + 60) / 4, 3) }), L / 2, 0, 0.5));
    scene.add(plane(600, 120, new THREE.MeshBasicMaterial({ color: 0x1e90c8 }), L / 2, 0.03, -64.3));
    scene.add(B(L + 60, 0.05, 0.4, 0xf4fbff, L / 2, 0.04, -4.2, true));
    for (let x = 4; x < L; x += 9) {
      const px = x + rand(-1.5, 1.5);
      scene.add(B(0.3, 3.6, 0.3, 0x8a6a3a, px, 1.8, -4.0));
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 0.8], [0.7, -0.6], [-0.7, 0.6]]) scene.add(B(1.5, 0.12, 0.5, 0x2e9b4a, px + dx * 0.8, 3.6 - Math.abs(dx) * 0.15, -4.0 + dz));
    }
    // boats with the propeller facing the fighters
    for (const i of [0, 1, 3, 4]) {
      const bx = W.arenas[i].cx - 5.5;
      scene.add(B(3.2, 0.9, 1.6, 0xf3efe3, bx, 0.45, -5.3));
      scene.add(B(3.3, 0.14, 1.7, 0xc62828, bx, 0.9, -5.3));
      scene.add(B(1.2, 0.8, 1.0, 0x3d6fa5, bx - 0.4, 1.35, -5.3));
      scene.add(B(0.3, 0.3, 0.9, 0x555555, bx, 0.6, -4.2));
      const prop = new THREE.Group();
      prop.add(B(1.5, 0.22, 0.06, 0xbdbdbd)); prop.add(B(0.22, 1.5, 0.06, 0xbdbdbd));
      prop.position.set(bx, 0.8, -3.7); scene.add(prop);
      W.boats.push({ x: bx, z: -3.3, prop });
      W.blocked.push(bx);
    }
    for (let x = 0; x < L; x += 14) glow(scene, x, 0.5, 6, 0xfff0b0, 0.22);
    W.doorColor = 0x3d9ad1; W.signColor = 0xffe14a;
  },
};

function makeSpawner(scene, x, W) {
  const z = -4.9;
  scene.add(B(2.6, 3.0, 1.0, W.doorColor, x, 1.5, z));
  scene.add(B(1.7, 2.3, 1.04, 0x050505, x, 1.15, z));
  scene.add(B(2.8, 0.3, 1.1, W.signColor, x, 3.15, z, true));
  scene.add(B(0.3, 0.3, 0.1, 0xff2222, x - 1.05, 2.6, z + 0.52, true));
  scene.add(B(0.3, 0.3, 0.1, 0xff2222, x + 1.05, 2.6, z + 0.52, true));
}

export function buildWorld(scene, level) {
  const W = {
    length: 142, zMin: -3.4, zMax: 3.6, doorZ: -4.4,
    gaps: [], steamXs: [], boats: [], blocked: [], arenas: [], breakables: [],
    doorColor: 0x555555, signColor: 0xffffff,
  };
  for (let i = 0; i < 6; i++) {
    const cx = 20 + 22 * i;
    const type = i === 2 ? 'mid' : i === 5 ? 'boss' : 'mook';
    W.arenas.push({ cx, type, spawnX: type === 'mook' ? cx + rand(-4, 4) : null });
  }
  THEMES[level.theme](scene, W, level);

  // the "4 spawners" that bring the enemies in
  for (const a of W.arenas) if (a.spawnX !== null) { makeSpawner(scene, a.spawnX, W); W.blocked.push(a.spawnX); }

  // breakables
  const used = [];
  const free = (x, z, r) => used.every((u) => Math.abs(u.x - x) > r + u.r + 0.4 || Math.abs(u.z - z) > 1.2)
    && W.blocked.every((b) => Math.abs(b - x) > r + 1.6 || z > -1.5)
    && !W.gaps.some(([a, b]) => x > a - 1 && x < b + 1 && z > 1);
  for (const a of W.arenas) {
    const n = a.type === 'mook' ? 4 : 2;
    for (let i = 0, tries = 0; i < n && tries < 40; tries++) {
      const kind = pick(level.breakables);
      const def = BREAK[kind];
      const x = a.cx + rand(-9.5, 9.5);
      const z = def.back || Math.random() < 0.7 ? rand(-3.1, -2.2) : rand(2.4, 3.2);
      if (!free(x, z, def.r)) continue;
      used.push({ x, z, r: def.r });
      const b = makeBreakable(kind, x, z);
      scene.add(b.mesh);
      W.breakables.push(b);
      i++;
    }
  }

  W.zMaxAt = (x) => (W.gaps.some(([a, b]) => x > a && x < b) ? 4.8 : W.zMax);
  W.update = (dt) => { for (const b of W.boats) b.prop.rotation.z += dt * 18; };
  return W;
}

export { Ball };
