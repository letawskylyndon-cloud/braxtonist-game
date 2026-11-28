// The Beach (stage 4): bright midday. The surf washes in and out behind the fight, the pirate ship burns offshore, and
// the tide pulls far out before each tsunami. Crabs dig out of burrows; the boss waits on a rocky point by a beacon.
import * as THREE from 'three';
import { B, Ball, M, P } from './models.js';
import { rand, pick, mkTex, speckle, sun, fuse } from './kit.js';

const SAND = 0xecd9a0, SAND2 = 0xd9bf80, SAND3 = 0xb99a5c, ROCK = 0x74747e, ROCK2 = 0x54545e, ROCK3 = 0x9a9aa2;
const TRUNK = 0x9a7646, TRUNK2 = 0x7a5a32, LEAF = 0x2e9b4a, LEAF2 = 0x1f7a3a, LEAF3 = 0x57c466;
const WHT = 0xf4f1e6, RED = 0xd8342c, BLUE = 0x3d6fa5, WOOD = 0x8a5a2e, WOOD2 = 0x5a3a1c, STEEL = 0x8a9099, DARK = 0x2a2a30, RUST = 0x7a4a34, RUST2 = 0x4a3a34;
const BRIGHT = [0xd8342c, 0x2a8fd6, 0xf2b01c, 0x2eaa6a, 0xe86aa0];
const SHORE = -5.6;                         // where the sea meets the sand at rest
const wrap = (x, cam, span) => cam - span / 2 + ((((x - cam + span / 2) % span) + span) % span);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const see = (color, opacity, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, ...extra });
// flat circle lying on the ground: shadows, pools, tracks
const disc = (r, color, x, y, z, opacity = 1) => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 14), see(color, opacity));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1;
  return m;
};
const egg = (sx, sy, sz, color, x, y, z, glow = false) => { const m = Ball(0.5, color, x, y, z, glow); m.scale.set(sx, sy, sz); return m; };   // a ball squashed to the given size
const rotated = (m, rx = 0, ry = 0, rz = 0) => { m.rotation.set(rx, ry, rz); return m; };

// ---------------------------------------------------------------- textures
const sandTex = () => mkTex('beach-sand', 128, 128, (g, w, h) => {
  speckle(g, w, h, '#ecd9a0', 900);
  g.strokeStyle = 'rgba(160,120,60,.16)'; g.lineWidth = 1;
  for (let i = 0; i < 9; i++) { const y = 6 + i * 14 + rand(-3, 3); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(40, y - 5, 88, y + 5, 128, y); g.stroke(); }      // wind ripples
  for (let i = 0; i < 16; i++) { g.fillStyle = pick(['#fff6dc', '#c9a878', '#f2b8a0']); g.fillRect(rand(0, w) | 0, rand(0, h) | 0, 2, 1); }                           // shell fragments
  g.fillStyle = 'rgba(120,90,40,.2)';
  for (let i = 0; i < 4; i++) { const x = rand(8, 108), y = rand(8, 108); for (const [dx, dy] of [[0, 0], [8, 5]]) { g.beginPath(); g.ellipse(x + dx, y + dy, 3, 1.6, 0.3, 0, 7); g.fill(); } }   // footprints
});

// wet sand left by the tide: darker, with a sheen, fading out toward the dry sand
const wetTex = () => mkTex('beach-wet', 64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let y = 0; y < h; y++) { const a = y < 46 ? 0.85 : 0.85 * (1 - (y - 46) / 18); g.fillStyle = `rgba(168,140,92,${a})`; g.fillRect(0, y, w, 1); }
  for (let i = 0; i < 26; i++) { const y = rand(0, 44) | 0; g.fillStyle = Math.random() < 0.5 ? 'rgba(210,240,255,.2)' : 'rgba(110,86,50,.25)'; g.fillRect(rand(0, w) | 0, y, rand(6, 20) | 0, 1); }
});

const seaTex = () => mkTex('beach-sea', 64, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, h, 0, 0);
  gr.addColorStop(0, '#a6f4e6'); gr.addColorStop(0.05, '#5fe0da'); gr.addColorStop(0.2, '#2ab4e2'); gr.addColorStop(0.55, '#1f92d8'); gr.addColorStop(1, '#4aa6e0');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { const y = rand(0, h); g.fillStyle = `rgba(255,255,255,${y > h * 0.7 ? 0.3 : 0.16})`; g.fillRect(rand(0, w) | 0, y | 0, rand(3, 12) | 0, 1); }
});

// the foaming edge of the surf: a row of round scallops
const foamTex = () => mkTex('beach-foam', 64, 32, (g) => {
  g.clearRect(0, 0, 64, 32);
  for (let y = 0; y < 20; y++) { g.fillStyle = `rgba(255,255,255,${(y / 20) * 0.85})`; g.fillRect(0, y, 64, 1); }
  g.fillStyle = '#ffffff';
  for (const x of [8, 24, 40, 56]) { g.beginPath(); g.arc(x, 20, 8.5, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(190,235,245,.9)';
  for (const x of [8, 24, 40, 56]) { g.beginPath(); g.arc(x - 2, 17, 2.5, 0, 7); g.fill(); }
});

const skyTex = () => mkTex('beach-sky', 512, 64, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4aa8ee'); gr.addColorStop(0.6, '#8fd0f7'); gr.addColorStop(1, '#e4f6ff');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // round, flat-bottomed clouds sitting low over the horizon
  for (let i = 0; i < 12; i++) {
    const x = (i * 43 + rand(-8, 8) + w) % w, base = rand(40, 58), n = 3 + ((Math.random() * 3) | 0);
    for (const [col, lift] of [['#c9e6f7', 0], ['#ffffff', 2]]) {
      g.fillStyle = col;
      for (let k = 0; k < n; k++) { const r = rand(3.5, 7) * (k === ((n / 2) | 0) ? 1.3 : 1); for (const xx of [x, x - w]) { g.beginPath(); g.arc(xx + k * 6, base - r * 0.5 - lift, r, 0, 7); g.fill(); } }
    }
    g.fillStyle = gr; g.fillRect(x - 10, base, n * 6 + 20, 1);
    g.fillStyle = '#c9e6f7'; for (const xx of [x, x - w]) g.fillRect(xx - 4, base - 1, n * 6 + 6, 2);
  }
});

const rockTex = () => mkTex('beach-rock', 128, 128, (g, w, h) => {
  speckle(g, w, h, '#74747e', 900);
  for (let i = 0; i < 12; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(160,160,170,.25)' : 'rgba(40,40,50,.2)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(6, 16), rand(4, 9), rand(0, 3), 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(30,30,40,.6)'; g.lineWidth = 1;
  for (let i = 0; i < 7; i++) { let x = rand(0, w), y = rand(0, h); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += rand(-12, 12); y += rand(4, 12); g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 30; i++) { g.fillStyle = '#d8d8d0'; g.fillRect(rand(0, w) | 0, rand(0, h) | 0, 2, 2); }                                             // barnacles
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(60,130,80,.35)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(5, 10), rand(3, 6), 0, 0, 7); g.fill(); }   // algae
});

// ---------------------------------------------------------------- the spawner: a crab burrow in the sand
function makeBurrow(scene, x) {
  const g = new THREE.Group();
  g.add(egg(3.5, 2.5, 2.4, SAND2, 0, -0.1, -1.0), egg(2.5, 1.3, 1.8, SAND, 0.1, 0.7, -1.05));
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.8, 14, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x070508 }));
  hole.position.set(0, 0.02, 0.2); g.add(hole);
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; g.add(Ball(0.19 + (i % 2) * 0.04, i % 3 ? SAND2 : SAND, Math.cos(a) * 0.9, Math.sin(a) * 0.9 + 0.02, 0.16)); }   // dug-out rim
  g.add(egg(1.3, 0.6, 1.0, SAND, -1.5, 0.05, 0.25), egg(1.0, 0.5, 0.9, SAND2, 1.45, 0.05, 0.35), egg(0.6, 0.34, 0.6, SAND, 1.95, 0.03, 0.75));
  for (const [ex, ey] of [[-0.25, 0.42], [0.2, 0.3]]) for (const s of [-0.07, 0.07]) g.add(B(0.06, 0.06, 0.02, 0xffd23f, ex + s, ey, 0.22, true));                 // eyes in the dark
  g.add(egg(0.3, 0.1, 0.22, 0xf2b8a0, -1.1, 0.03, 1.0), egg(0.2, 0.08, 0.16, WHT, 1.2, 0.03, 1.2));                                                             // shells
  g.position.set(x, 0, -4.3);
  scene.add(fuse(g));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) scene.add(disc(0.07, SAND3, x + s * (0.28 + (i % 2) * 0.1), 0.022, -3.95 + i * 0.24, 0.8));             // tracks leading out
  const sh = disc(1, 0x000000, x, 0.021, -3.9, 0.14); sh.scale.set(1.9, 0.5, 1); scene.add(sh);
}

// ---------------------------------------------------------------- breakables
export const BEACH_BREAK = {
  sandcastle: {
    hp: 2, r: 0.8,
    build() {
      const g = new THREE.Group();
      g.add(disc(1.05, SAND3, 0, 0.024, 0, 0.55));                                                       // damp moat
      const towers = [];
      for (const [x, z] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.45], [0.55, 0.45]]) {
        const t = new THREE.Group();
        t.add(P(0.17, 0.21, 0.62, SAND2, 0, 0.31, 0, 8), P(0.22, 0.19, 0.1, SAND, 0, 0.66, 0, 8), P(0.01, 0.17, 0.24, SAND3, 0, 0.83, 0, 8));
        t.position.set(x, 0.1, z); g.add(t); towers.push(t);
      }
      const keep = new THREE.Group();
      keep.add(P(0.74, 0.86, 0.36, SAND2, 0, 0.18, 0, 8), P(0.3, 0.37, 0.7, SAND, 0, 0.7, 0, 8), P(0.37, 0.33, 0.12, SAND2, 0, 1.1, 0, 8));
      for (let i = 0; i < 6; i++) keep.add(B(0.1, 0.1, 0.1, SAND, Math.cos(i * 1.05) * 0.31, 1.2, Math.sin(i * 1.05) * 0.31));     // battlements
      keep.add(B(0.2, 0.28, 0.04, SAND3, 0, 0.5, 0.36), B(0.03, 0.44, 0.03, 0x4a3a2a, 0, 1.4, 0), B(0.26, 0.15, 0.02, RED, 0.14, 1.54, 0));
      g.add(keep, egg(0.2, 0.08, 0.16, 0xf2b8a0, 0.2, 0.4, 0.84), egg(0.16, 0.07, 0.12, WHT, -0.3, 0.4, 0.8));
      return {
        mesh: g, colors: [SAND, SAND2, SAND3],
        half(b, fx) { g.remove(towers[1]); g.remove(towers[2]); fx.dust(b.x, b.z, 6); for (let i = 0; i < 6; i++) fx.part(b.x + rand(-0.6, 0.6), rand(0.3, 0.9), b.z, SAND2, rand(-2, 2), rand(2, 4), rand(-1, 2), 0.14, 0.6); },
        // crumbles to a heap with the flag lying on top
        wreck(b, fx) {
          for (const c of [...g.children]) g.remove(c);
          g.add(egg(1.8, 0.55, 1.6, SAND2, 0, 0.08, 0), egg(0.9, 0.4, 0.8, SAND, 0.25, 0.25, 0.1), rotated(B(0.03, 0.44, 0.03, 0x4a3a2a, -0.2, 0.42, 0.2), 0, 0, 1.2), B(0.26, 0.02, 0.15, RED, -0.5, 0.36, 0.2));
          fx.dust(b.x, b.z, 10);
          for (let i = 0; i < 12; i++) fx.part(b.x + rand(-0.6, 0.6), rand(0.2, 1.2), b.z, pick([SAND, SAND2, SAND3]), rand(-3, 3), rand(2, 6), rand(-2, 3), rand(0.12, 0.24), 0.8);
          return true;
        },
      };
    },
  },
  umbrella: {
    hp: 2, r: 0.65, back: true,
    build() {
      const g = new THREE.Group(), color = pick(BRIGHT);
      const top = new THREE.Group(); top.position.y = 2.0;
      top.add(P(0.05, 1.36, 0.5, color, 0, 0.25, 0, 8), rotated(P(0.04, 1.37, 0.5, WHT, 0, 0.255, 0, 4), 0, Math.PI / 4), Ball(0.07, WHT, 0, 0.54, 0));
      for (let i = 0; i < 8; i++) top.add(Ball(0.085, i % 2 ? WHT : color, Math.cos(i * 0.785 + 0.39) * 1.3, 0.0, Math.sin(i * 0.785 + 0.39) * 1.3));     // bobbles round the rim
      top.rotation.z = 0.14;
      const pole = P(0.04, 0.04, 2.1, WHT, 0, 1.05, 0, 6);
      const towel = pick(BRIGHT);
      g.add(pole, top, B(1.5, 0.03, 0.8, towel, 0.2, 0.02, 0.5), B(0.2, 0.035, 0.8, WHT, -0.2, 0.02, 0.5), B(0.2, 0.035, 0.8, WHT, 0.6, 0.02, 0.5));
      g.add(B(0.44, 0.34, 0.3, 0x2a8fd6, -0.75, 0.17, 0.3), B(0.46, 0.08, 0.32, WHT, -0.75, 0.38, 0.3));                                                // cooler
      return {
        mesh: g, colors: [color, WHT, towel],
        // the canopy is knocked off and the pole is left leaning
        wreck(b, fx) {
          g.remove(top); pole.rotation.z = 0.5; pole.position.set(-0.45, 0.9, 0);
          for (let i = 0; i < 12; i++) fx.part(b.x + rand(-0.8, 0.8), rand(1.6, 2.4), b.z, i % 2 ? color : WHT, rand(-4, 4), rand(2, 6), rand(-2, 3), rand(0.16, 0.3), 0.9);
          fx.dust(b.x, b.z, 4);
          return true;
        },
      };
    },
  },
};

// ---------------------------------------------------------------- props
export function makePalm(hgt, lean, seed) {
  const g = new THREE.Group(), n = 6, segH = hgt / n;
  let cur = g;
  for (let i = 0; i < n; i++) {
    const j = new THREE.Group(); j.position.y = i ? segH : 0; j.rotation.z = (lean / n) * (i < 3 ? 1.5 : 0.5);
    const r = 0.21 - i * 0.014;
    j.add(P(r - 0.025, r, segH + 0.04, i % 2 ? TRUNK : TRUNK2, 0, segH / 2, 0, 6), P(r + 0.02, r + 0.02, 0.06, TRUNK2, 0, 0.03, 0, 6));
    cur.add(j); cur = j;
  }
  const crown = new THREE.Group(); crown.position.y = segH; cur.add(crown);
  for (let i = 0; i < 8; i++) {
    const f = new THREE.Group(); f.rotation.y = (i / 8) * 6.283 + seed;
    const s1 = new THREE.Group(); s1.rotation.z = 0.32 - (i % 3) * 0.12; f.add(s1);
    s1.add(B(1.15, 0.05, 0.46, i % 2 ? LEAF : LEAF3, 0.58, 0, 0));
    const s2 = new THREE.Group(); s2.position.x = 1.15; s2.rotation.z = -0.8; s1.add(s2);
    s2.add(B(1.05, 0.05, 0.36, i % 2 ? LEAF2 : LEAF, 0.52, 0, 0));
    const s3 = new THREE.Group(); s3.position.x = 1.05; s3.rotation.z = -0.5; s2.add(s3);
    s3.add(B(0.6, 0.04, 0.2, LEAF2, 0.3, 0, 0));
    crown.add(f);
  }
  for (const [x, z] of [[0.16, 0.1], [-0.14, 0.12], [0.02, -0.18]]) crown.add(Ball(0.14, 0x5a3a1c, x, -0.16, z));     // coconuts
  crown.add(Ball(0.2, LEAF2, 0, 0.02, 0));
  fuse(crown); fuse(g);
  return { g, crown, seed };
}

function makeBoat() {
  const g = new THREE.Group();
  g.add(B(1.9, 0.8, 3.0, WHT, 0, 0.56, -1.7), rotated(B(1.34, 0.8, 1.34, WHT, 0, 0.56, -3.2), 0, Math.PI / 4));                        // hull and pointed bow, facing out to sea
  g.add(B(1.94, 0.16, 3.04, RED, 0, 0.84, -1.7), rotated(B(1.38, 0.16, 1.38, RED, 0, 0.84, -3.2), 0, Math.PI / 4));
  g.add(B(2.0, 0.08, 3.1, BLUE, 0, 0.99, -1.7), B(1.6, 0.5, 0.1, BLUE, 0, 0.5, -0.19), B(1.0, 0.16, 0.02, WHT, 0, 0.56, -0.13));
  g.add(B(1.3, 0.8, 1.2, WHT, 0, 1.42, -2.2), B(1.5, 0.1, 1.4, BLUE, 0, 1.87, -2.2), B(1.34, 0.36, 0.9, 0x9fd8ff, 0, 1.52, -2.2, true), B(0.06, 0.5, 0.06, STEEL, 0.5, 2.15, -2.5), B(0.3, 0.2, 0.02, RED, 0.66, 2.3, -2.5));
  g.add(B(0.5, 0.56, 0.44, DARK, 0, 1.12, -0.02), egg(0.52, 0.3, 0.46, 0x3a3a42, 0, 1.4, -0.02), B(0.52, 0.06, 0.46, RED, 0, 1.2, -0.02), B(0.16, 0.5, 0.16, STEEL, 0, 0.95, 0.12), B(0.2, 0.2, 0.42, DARK, 0, 0.8, 0.1));   // outboard motor
  for (const x of [-0.6, 0.6]) g.add(B(0.3, 0.16, 0.9, WOOD2, x, 0.08, -1.2), B(0.3, 0.16, 0.9, WOOD2, x, 0.08, -2.6));                  // chocks
  return g;
}

function makeProp() {
  const p = new THREE.Group();
  for (let i = 0; i < 3; i++) { const bl = new THREE.Group(); bl.rotation.z = i * 2.094; bl.add(B(0.22, 0.72, 0.05, 0xc8ccd2, 0, 0.4, 0)); p.add(bl); }
  p.add(Ball(0.12, DARK, 0, 0, 0.02));
  const blur = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16), see(0xffffff, 0.2)); blur.position.z = 0.03; p.add(blur);
  return p;
}

function makeRock(x, z, s, tall = 1) {
  const g = new THREE.Group();
  g.add(egg(s * 1.6, s * 1.2 * tall, s * 1.3, ROCK2, 0, s * 0.2 * tall, 0), egg(s * 1.2, s * 0.8 * tall, s * 1.0, ROCK, s * 0.1, s * 0.5 * tall, 0.05), egg(s * 0.6, s * 0.3, s * 0.5, ROCK3, -s * 0.1, s * 0.86 * tall, 0.1));
  g.rotation.y = rand(0, 3); g.position.set(x, 0, z);
  return g;
}

// ---------------------------------------------------------------- the stage
export function buildBeach(scene, W) {
  const L = W.length;
  W.spawner = makeBurrow; W.doorZ = -4.3; W.doorColor = SAND2; W.signColor = 0xffe14a;
  W.tide = 0; W.tideWant = 0;
  W.breakFor = (a) => (a.type === 'boss' ? [] : null);                     // nothing built of sand out on the rocks
  const sky = 0xcdeefb;
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(sky, 45, 160);
  scene.add(new THREE.AmbientLight(0xffffff, 1.9));
  sun(scene, W, 0xfff2c8, 2.3, 5, 13, 3);                                  // high midday sun: short shadows
  const boss = W.arenas.find((a) => a.type === 'boss'), mid = W.arenas.find((a) => a.type === 'mid');
  const S = new THREE.Group();                                             // everything that never moves, merged into one mesh at the end
  const taken = [];                                                        // stretches of the back of the beach that are already used
  const claim = (x, r) => taken.push([x - r, x + r]);
  const isFree = (x, r) => taken.every(([a, b]) => x + r < a || x - r > b);
  const blob = (x, z, rx, rz = rx * 0.55) => { const m = disc(1, 0x000000, x, 0.02, z, 0.15); m.scale.set(rx, rz, 1); scene.add(m); };

  // ---- far layer: sky, clouds and islands on the horizon
  const far = new THREE.Group(); scene.add(far);
  const skyT = skyTex(); skyT.repeat.set(0.45, 1);
  const skyM = new THREE.Mesh(new THREE.PlaneGeometry(130, 9), new THREE.MeshBasicMaterial({ map: skyT, fog: false })); skyM.position.set(0, 4.3, -47); far.add(skyM);
  const isles = new THREE.Group(); scene.add(isles);
  for (const [x, w, hgt] of [[-30, 15, 2.6], [-21, 8, 1.6], [24, 18, 2.2], [36, 9, 2.9], [70, 12, 2.0]]) {
    const isl = egg(w, hgt * 2, 3, 0x3f9a6a, x, -0.1, -46, true); isl.material = new THREE.MeshBasicMaterial({ color: 0x4f9f86, fog: false }); isles.add(isl);
    const beach = egg(w * 1.05, 0.5, 3.2, 0xe8dcae, x, 0, -45.6, true); beach.material = new THREE.MeshBasicMaterial({ color: 0xe6e0c0, fog: false }); isles.add(beach);
  }
  const sail = new THREE.Group();
  sail.add(B(2.2, 0.4, 0.8, WHT, 0, 0.2, 0, true), B(0.08, 2.6, 0.08, 0x8a6a4a, 0, 1.6, 0, true));
  const sheet = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.1, 0.6, 0), new THREE.Vector3(1.5, 0.6, 0), new THREE.Vector3(0.1, 2.9, 0)]), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false }));
  const jib = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.1, 0.6, 0), new THREE.Vector3(-1.1, 0.6, 0), new THREE.Vector3(-0.1, 2.4, 0)]), new THREE.MeshBasicMaterial({ color: 0xf2b01c, side: THREE.DoubleSide, fog: false }));
  sail.add(sheet, jib); sail.position.set(0, 0, -34); scene.add(sail);

  // ---- the sea, the wet sand it leaves, and the foaming edge of the surf
  const sdT = sandTex(); sdT.repeat.set((L + 70) / 6, 4);
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(L + 70, 24), new THREE.MeshLambertMaterial({ map: sdT }));
  sand.rotation.x = -Math.PI / 2; sand.position.set(L / 2, 0, -3); sand.receiveShadow = true; scene.add(sand);
  const wtT = wetTex(); wtT.repeat.set((L + 70) / 5, 1);
  const wet = new THREE.Mesh(new THREE.PlaneGeometry(L + 70, 12), new THREE.MeshBasicMaterial({ map: wtT, transparent: true, depthWrite: false }));
  wet.rotation.x = -Math.PI / 2; wet.position.set(L / 2, 0.012, -9.7); scene.add(wet);
  const seaT = seaTex(); seaT.repeat.set(14, 1);
  const SEA_D = 56;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(L + 160, SEA_D), new THREE.MeshBasicMaterial({ map: seaT, fog: false }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(L / 2, 0.035, SHORE - SEA_D / 2); scene.add(sea);
  const fmT = foamTex(); fmT.repeat.set((L + 160) / 1.6, 1);
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(L + 160, 1.0), new THREE.MeshBasicMaterial({ map: fmT, transparent: true, depthWrite: false, fog: false }));
  foam.rotation.x = -Math.PI / 2; foam.renderOrder = 2; scene.add(foam);
  const fm2 = foamTex(); fm2.repeat.set((L + 160) / 2.3, 1);
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(L + 160, 0.45), new THREE.MeshBasicMaterial({ map: fm2, transparent: true, opacity: 0.5, depthWrite: false, fog: false }));
  wash.rotation.x = -Math.PI / 2; wash.renderOrder = 2; scene.add(wash);
  // lines of swell rolling in toward the shore
  const swells = [];
  for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), see(0xffffff, 0.5, { fog: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; scene.add(m); swells.push({ m, ph: i / 8, x: i * 13.7, len: rand(7, 15) }); }

  // ---- the pirate ship, still burning offshore, with the kraken finishing it off
  const wreck = new THREE.Group(); scene.add(wreck);
  const hull = new THREE.Group();
  hull.add(rotated(B(7, 2.6, 2.8, 0x4a2c1c, -3, 0.5, 0), 0, 0, 0.22), rotated(B(4, 2.2, 2.6, 0x3a2216, 4.4, 0.1, 0.3), 0, 0, -0.4), rotated(B(2.6, 1.5, 2.6, 0x5a3a22, -6.2, 1.9, 0), 0, 0, 0.22));
  hull.add(rotated(B(0.32, 6, 0.32, 0x2a1a10, -2.2, 3.2, 0), 0, 0, 0.5), rotated(B(0.28, 4, 0.28, 0x2a1a10, 3.6, 1.6, 0.2), 0, 0, -0.9), rotated(B(2.6, 1.6, 0.08, 0x8a7a6a, -3.3, 3.6, 0.1), 0, 0, 0.5));
  for (const [x, y] of [[-4.8, 1.0], [-3.4, 0.7], [-2.0, 0.4]]) hull.add(B(0.5, 0.5, 0.1, 0xffb040, x, y, 1.42, true));                  // cabin windows, lit by the fire inside
  wreck.add(fuse(hull));
  const flames = [];
  for (const [x, y, s] of [[-4.6, 2.6, 1.3], [-2.6, 2.0, 1.6], [-0.6, 1.6, 1.1], [3.4, 1.3, 1.2], [-5.8, 3.0, 0.9], [1.4, 0.9, 0.8]]) {
    const f = new THREE.Group();
    f.add(egg(1.3, 1.5, 0.6, 0xff5a14, 0, 0.6, 0, true), egg(0.95, 1.4, 0.6, 0xff8a1a, 0.1, 1.2, 0.05, true), egg(0.6, 1.1, 0.5, 0xffc23a, -0.05, 1.7, 0.1, true), egg(0.5, 0.8, 0.5, 0xffe27a, 0, 0.6, 0.2, true));   // rounded tongues of fire
    f.children.forEach((m) => { m.material = new THREE.MeshBasicMaterial({ color: m.material.color, fog: false }); });
    f.position.set(x, y, 0.4); f.scale.setScalar(s); wreck.add(f); flames.push({ f, s, seed: rand(0, 9) });
  }
  const puffs = [];
  for (let i = 0; i < 9; i++) { const m = Ball(0.5, 0x2a2a30, 0, 0, 0, true); m.material = see(0x35333a, 0.6, { fog: false }); wreck.add(m); puffs.push({ m, ph: i / 9, dx: rand(-1, 1) }); }
  const arms = [];
  for (const [x, z, n] of [[7.5, 1.5, 7], [-9, -1, 6]]) {
    const root = new THREE.Group(); root.position.set(x, -0.6, z); wreck.add(root);
    let cur = root; const segs = [];
    for (let i = 0; i < n; i++) { const j = new THREE.Group(); j.position.y = i ? 0.9 : 0; const w = 0.8 - i * 0.09; j.add(B(w, 0.95, w, i % 2 ? 0x7a45a0 : 0x5a2f7a, 0, 0.45, 0), B(w * 0.4, 0.3, 0.1, 0xd9a0e8, 0, 0.45, w / 2)); fuse(j); cur.add(j); cur = j; segs.push(j); }
    arms.push({ segs, seed: rand(0, 9) });
  }
  for (let i = 0; i < 5; i++) { const d = B(rand(0.8, 1.6), 0.14, 0.4, 0x5a3a22, rand(-11, 11), 0.05, rand(2, 5)); d.rotation.y = rand(0, 3); wreck.add(d); }   // planks adrift

  // ---- gulls wheeling over the water
  const gulls = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group(), wings = [];
    for (const s of [-1, 1]) { const w = new THREE.Group(); w.add(B(0.46, 0.04, 0.16, 0xffffff, s * 0.23, 0, 0, true)); g.add(w); wings.push(w); }
    g.add(B(0.12, 0.08, 0.3, 0xffffff, 0, 0, 0, true), B(0.06, 0.05, 0.08, 0xf2b01c, 0, 0, 0.18, true));
    scene.add(g); gulls.push({ g, wings, seed: rand(0, 9), off: rand(-9, 9), r: rand(3, 6) });
  }

  // ---- the back of the beach: boats, burrows, palms and beach furniture
  for (const a of W.arenas) if (a.spawnX !== null) { a.spawnX = Math.max(a.spawnX, a.cx - 2.0); claim(a.spawnX, 2.6); }
  const sprays = [];
  for (const i of [0, 1, 3, 4]) {
    const bx = W.arenas[i].cx - 5.8;
    const boat = makeBoat(); boat.position.set(bx, 0, -4.0); boat.rotation.z = i % 2 ? 0.05 : -0.06; S.add(boat);
    const prop = makeProp(); prop.position.set(bx, 0.8, -3.66); scene.add(prop);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 20), see(0xff3322, 0.5)); ring.rotation.x = -Math.PI / 2; ring.position.set(bx, 0.026, -3.3); scene.add(ring);
    blob(bx, -4.9, 1.6, 2.0);
    W.boats.push({ x: bx, z: -3.3, prop }); W.blocked.push(bx); claim(bx, 1.9); sprays.push({ x: bx, ring });
  }
  // the fight with Deep Sea: an old anchor, its chain running into the water, a lost diving bell and a broken groyne
  {
    const an = new THREE.Group();
    an.add(B(0.24, 2.9, 0.24, RUST2, 0, 1.45, 0), B(1.4, 0.18, 0.18, RUST, 0, 2.5, 0), rotated(B(0.22, 1.1, 0.22, RUST2, -0.5, 0.3, 0), 0, 0, -1.0), rotated(B(0.22, 1.1, 0.22, RUST2, 0.5, 0.3, 0), 0, 0, 1.0));
    an.add(rotated(P(0.02, 0.26, 0.5, RUST, -1.0, 0.72, 0, 4), 0, 0, 0.3), rotated(P(0.02, 0.26, 0.5, RUST, 1.0, 0.72, 0, 4), 0, 0, -0.3));
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 12), M(RUST)); ringM.position.y = 3.1; an.add(ringM);
    an.rotation.z = 0.3; an.position.set(mid.cx - 5.5, -0.3, -4.6); S.add(an);
    for (let i = 0; i < 9; i++) S.add(rotated(B(0.34, 0.1, 0.2, i % 2 ? RUST : RUST2, mid.cx - 4.9 + i * 0.3, 0.06, -4.9 - i * 0.36), 0, 0.7 + (i % 2) * 0.6, 0));
    const bell = new THREE.Group();
    bell.add(P(0.85, 1.05, 1.5, 0xb8863a, 0, 0.75, 0, 8), egg(1.7, 1.0, 1.7, 0xc89a4a, 0, 1.5, 0), P(1.1, 1.1, 0.12, 0x8a6a2a, 0, 0.1, 0, 8), P(0.9, 0.9, 0.1, 0x8a6a2a, 0, 1.45, 0, 8));
    bell.add(rotated(P(0.3, 0.3, 0.1, 0x8a6a2a, 0, 0.9, 0.98, 8), Math.PI / 2), rotated(P(0.22, 0.22, 0.12, 0x9ff5ee, 0, 0.9, 1.0, 8, true), Math.PI / 2));
    const br = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 10), M(0x8a6a2a)); br.position.y = 2.1; bell.add(br);
    bell.rotation.z = -0.22; bell.position.set(mid.cx + 8.2, -0.2, -6.3); S.add(bell);
    for (let i = 0; i < 7; i++) { const hgt = 2.2 - i * 0.22; S.add(P(0.16, 0.19, hgt, i % 2 ? WOOD : WOOD2, mid.cx - 9.5, hgt / 2 - 0.2, -4.3 - i * 1.1, 6)); }
    claim(mid.cx - 5.5, 2); claim(mid.cx + 8.2, 1.6); claim(mid.cx - 9.5, 0.8); claim(mid.cx + 2.5, 2.4);               // keep the stretch Deep Sea wades out of clear
    blob(mid.cx - 5.3, -4.5, 1.5); blob(mid.cx + 8.2, -5.9, 1.5);
  }
  // a lifeguard tower
  {
    const x = W.arenas[1].cx + 7.6, t = new THREE.Group();
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.7, 0.7]) t.add(B(0.14, 1.7, 0.14, WOOD, sx, 0.85, sz));
    t.add(B(2.3, 0.12, 1.9, WOOD2, 0, 1.7, 0), B(1.8, 1.2, 1.3, WHT, 0, 2.36, -0.15), B(1.84, 0.2, 1.34, RED, 0, 2.2, -0.15), rotated(B(2.4, 0.12, 2.0, RED, 0, 3.08, -0.1), 0.12), B(0.9, 0.6, 0.04, 0x9fd8ff, 0, 2.5, 0.51, true));
    for (const sx of [-1.1, 1.1]) t.add(B(0.06, 0.5, 0.06, WOOD, sx, 2.0, 0.9)); t.add(B(2.3, 0.06, 0.06, WOOD, 0, 2.24, 0.9));
    const lr = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 6, 12), M(0xf2701c)); lr.position.set(-0.6, 2.3, 0.56); t.add(lr);
    t.add(rotated(B(0.5, 0.08, 2.0, WOOD2, 1.5, 0.85, 0.3), 0.72), B(0.05, 1.3, 0.05, STEEL, -0.8, 3.7, -0.6), B(0.5, 0.3, 0.02, 0xf2b01c, -0.52, 4.15, -0.6));
    t.position.set(x, 0, -5.1); S.add(t); claim(x, 2.0); blob(x, -4.9, 1.7, 1.2);
  }
  // a thatched beach bar with surfboards
  {
    const x = W.arenas[3].cx + 8.4, t = new THREE.Group();
    for (const sx of [-1.2, 1.2]) for (const sz of [-0.5, 0.5]) t.add(P(0.08, 0.08, 2.1, WOOD, sx, 1.05, sz, 6));
    t.add(B(2.7, 1.0, 0.9, WOOD, 0, 0.5, 0.1), B(2.9, 0.1, 1.1, WOOD2, 0, 1.03, 0.1), P(0.4, 2.3, 0.9, 0xd4b06a, 0, 2.6, 0, 8), P(0.1, 1.5, 0.6, 0xc09a52, 0, 3.0, 0, 8));
    for (let i = 0; i < 3; i++) { t.add(P(0.12, 0.12, 0.32, pick(BRIGHT), -0.8 + i * 0.5, 1.24, 0.3, 6)); t.add(B(0.03, 0.2, 0.03, WHT, -0.76 + i * 0.5, 1.46, 0.3)); }
    for (const sx of [-0.8, 0.5]) t.add(P(0.2, 0.2, 0.06, WOOD2, sx, 0.72, 1.0, 8), P(0.04, 0.04, 0.7, WOOD, sx, 0.36, 1.0, 6));
    [[-2.0, 0xf2b01c, 0.14], [-2.5, 0x2a8fd6, -0.1], [2.1, 0xe86aa0, -0.16]].forEach(([sx, c, tilt]) => { t.add(rotated(egg(0.52, 2.3, 0.1, c, sx, 1.05, 0.2), 0, 0, tilt), rotated(B(0.06, 1.9, 0.11, WHT, sx, 1.05, 0.2), 0, 0, tilt)); });
    t.position.set(x, 0, -5.0); S.add(t); claim(x, 3.0); blob(x, -4.8, 2.6, 1.2);
  }
  // rows of deck chairs
  for (const x of [W.arenas[0].cx + 8.2, W.arenas[4].cx + 7.4]) {
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Group(), col = pick(BRIGHT);
      c.add(rotated(B(0.06, 1.3, 0.06, WOOD, -0.3, 0.5, 0), 0.9), rotated(B(0.06, 1.3, 0.06, WOOD, 0.3, 0.5, 0), 0.9), rotated(B(0.6, 1.0, 0.03, col, 0, 0.56, 0.02), 0.9), rotated(B(0.2, 1.0, 0.035, WHT, 0, 0.56, 0.02), 0.9));
      c.add(rotated(B(0.06, 0.8, 0.06, WOOD, -0.3, 0.3, -0.25), -0.5), rotated(B(0.06, 0.8, 0.06, WOOD, 0.3, 0.3, -0.25), -0.5));
      c.position.set(x - 1.3 + i * 1.3, 0, -4.5); c.rotation.y = rand(-0.2, 0.2); S.add(c);
    }
    claim(x, 2.4);
  }
  // palms wherever the back of the beach is still free
  const palms = [];
  for (let x = 3; x < L + 12; x += rand(5.5, 8)) {
    if (!isFree(x, 1.2) || (x > boss.cx - 9 && x < boss.cx + 14)) continue;
    const p = makePalm(rand(3.3, 4.1), rand(-0.5, 0.5), rand(0, 6));
    p.g.position.set(x, 0, rand(-4.7, -4.2)); scene.add(p.g); palms.push(p);
    blob(x - 0.8, p.g.position.z - 0.3, 1.5, 0.9);
    S.add(egg(0.8, 0.3, 0.7, SAND2, x, 0.02, p.g.position.z));
  }

  // ---- the play area: things washed up or left lying on the sand
  const star = (x, z, c) => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) g.add(rotated(B(0.34, 0.035, 0.1, c, 0.13, 0, 0), 0, i * 1.257, 0)); g.position.set(x, 0.02, z); g.rotation.y = rand(0, 6); S.add(g); };
  for (let x = 2; x < L + 8; x += rand(2.2, 4.2)) {
    const z = rand(-3.3, 3.6), k = Math.random();
    if (x > boss.cx - 10) continue;
    if (k < 0.3) star(x, z, pick([0xf2701c, 0xe84a6a, 0xf2b01c]));
    else if (k < 0.6) S.add(egg(0.28, 0.1, 0.22, pick([0xf2b8a0, WHT, 0xc9a878]), x, 0.03, z));
    else if (k < 0.78) { for (let i = 0; i < 3; i++) S.add(rotated(B(rand(0.5, 0.9), 0.03, 0.12, i % 2 ? 0x2a6a3a : 0x3a7a4a, x + rand(-0.2, 0.2), 0.02, z + rand(-0.2, 0.2)), 0, rand(0, 3), 0)); }   // seaweed
    else if (k < 0.9) S.add(rotated(B(rand(0.9, 1.6), 0.1, 0.16, 0x9a8468, x, 0.05, z), 0, rand(0, 3), 0));                                                                                 // driftwood
    else { S.add(Ball(0.3, WHT, x, 0.3, -3.6), B(0.62, 0.2, 0.1, pick(BRIGHT), x, 0.3, -3.6)); blob(x, -3.6, 0.4); }                                                                        // beach ball
  }
  // exposed only when the tide pulls out: starfish and stranded fish on the sea bed
  const fish = [];
  for (let x = 4; x < L + 10; x += rand(3, 6)) {
    star(x, rand(-12, -6.6), 0xe84a6a);
    const f = new THREE.Group(); f.add(egg(0.5, 0.2, 0.12, pick([0xf2701c, 0x9ad0e8, 0xf2d21c]), 0, 0, 0), rotated(B(0.2, 0.2, 0.04, 0xd0d6dc, -0.3, 0, 0), 0, 0, 0.785));
    f.position.set(x + rand(0.5, 2), 0.1, rand(-12, -6.5)); f.visible = false; scene.add(f); fish.push({ f, seed: rand(0, 9) });
  }
  // wreckage from the ship, washed up where the heroes came ashore
  S.add(rotated(P(0.2, 0.24, 4.6, WOOD2, 3.5, 0.2, -3.4, 8), 0, 0.2, Math.PI / 2), rotated(B(1.8, 1.1, 0.05, 0x8a7a6a, 4.6, 0.3, -3.3), -1.2, 0.2, 0));
  for (const [x, z, r] of [[1.5, 2.6, 0.4], [6.5, 3.2, 1.2], [8.2, -3.0, 2.2], [0.5, -2.2, 0.9]]) S.add(rotated(B(1.5, 0.08, 0.32, WOOD, x, 0.04, z), 0, r, 0));
  S.add(rotated(P(0.38, 0.3, 1.0, WOOD, 9.6, 0.3, 3.0, 8), 0.4, 0, 1.2), egg(1.2, 0.3, 1.0, SAND2, 9.5, 0.02, 3.1));

  // ---- foreground: dune grass and rocks along the bottom of the screen
  for (let x = -4; x < L + 12; x += rand(2.4, 5)) {
    if (Math.random() < 0.3) { S.add(egg(rand(0.9, 1.5), rand(0.7, 1.0), 0.8, 0x4c4c56, x, 0.2, rand(4.8, 5.3))); continue; }
    for (let i = 0; i < 6; i++) S.add(rotated(B(0.07, rand(0.8, 1.25), 0.05, i % 2 ? 0x3a7a3a : 0x5a9a4a, x + rand(-0.4, 0.4), 0.5, rand(4.7, 5.2)), 0, 0, rand(-0.4, 0.4)));
  }

  // ---- the boss arena: a rocky point with tide pools and a beacon
  {
    const cx = boss.cx;
    const rkT = rockTex(); rkT.repeat.set(5, 2.2);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(31, 13), new THREE.MeshLambertMaterial({ map: rkT }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx + 5.5, 0.018, -1.2); floor.receiveShadow = true; scene.add(floor);
    for (let z = -7.5; z < 5.4; z += rand(0.7, 1.2)) S.add(egg(rand(1.2, 2.2), rand(0.1, 0.22), rand(0.9, 1.6), pick([ROCK, ROCK2, ROCK3]), cx - 10 + rand(-0.6, 0.6), 0.03, z));     // ragged edge where the rock meets the sand
    for (const [px, pz, r] of [[-5, 2.4, 0.9], [2.5, -2.2, 1.2], [7.5, 2.8, 0.8], [-1.5, -3.0, 0.6], [11, 0, 1.0]]) {
      const pl = disc(r, 0x58dcd8, cx + px, 0.03, pz, 0.9); pl.scale.y = 0.7; scene.add(pl);
      const rim = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.14, 16), see(ROCK2, 0.9)); rim.rotation.x = -Math.PI / 2; rim.scale.y = 0.7; rim.position.set(cx + px, 0.031, pz); scene.add(rim);
      scene.add(disc(r * 0.4, 0xd8fbf6, cx + px - r * 0.2, 0.032, pz - r * 0.15, 0.6));
    }
    for (const [x, z, s, tall] of [[-8, -5.0, 1.5, 1.2], [-5, -5.6, 2.1, 1.5], [-1.5, -5.2, 1.6, 1.1], [5.5, -5.6, 1.9, 1.3], [9, -5.0, 2.4, 1.5], [12.5, -4.4, 1.8, 1.6], [14, -1.5, 2.2, 1.7], [14.5, 2.0, 1.9, 1.4], [-10.5, -6.5, 1.3, 1]]) S.add(makeRock(cx + x, z, s, tall));
    for (const [x, z, s] of [[-7, 4.9, 1.0], [3, 5.1, 1.3], [10, 4.9, 1.1]]) S.add(makeRock(cx + x, z, s, 0.7));
    // the beacon, on its own rock out in the surf
    const bc = new THREE.Group();
    bc.add(egg(4.4, 1.6, 3.4, ROCK2, 0, 0.1, 0), egg(3.2, 1.0, 2.6, ROCK, 0.2, 0.6, 0.1), P(0.62, 0.85, 2.5, WHT, 0, 2.1, 0, 8), P(0.7, 0.76, 0.5, RED, 0, 1.5, 0, 8), P(0.64, 0.68, 0.5, RED, 0, 2.6, 0, 8));
    bc.add(P(0.86, 0.86, 0.1, DARK, 0, 3.4, 0, 8), P(0.44, 0.44, 0.6, 0xfff2a0, 0, 3.75, 0, 8, true), P(0.05, 0.6, 0.5, RED, 0, 4.3, 0, 8), B(0.3, 0.5, 0.04, DARK, 0, 1.2, 0.84));
    for (let i = 0; i < 8; i++) bc.add(B(0.04, 0.3, 0.04, DARK, Math.cos(i * 0.785) * 0.82, 3.6, Math.sin(i * 0.785) * 0.82));
    bc.position.set(cx + 1.8, 0, -9.4); S.add(bc);
    W.surfRocks = [[cx - 5, -6.6], [cx + 5.5, -6.8], [cx + 9, -6.4], [cx + 1.8, -7.8], [cx + 13.5, -5.6]];
  }
  const beam = new THREE.Group(); beam.position.set(boss.cx + 1.8, 3.75, -9.4); scene.add(beam);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.8), see(0xfff2a0, 0.22, { side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending })); m.position.x = s * 4.9; beam.add(m); }

  scene.add(fuse(S));

  // ---- everything that moves
  let washZ = SHORE, sprayT = 0, crashT = 0;
  W.anim.push((t, dt) => {
    // the tide eases out quickly and creeps back in
    W.tide += clamp(W.tideWant - W.tide, -dt * 0.45, dt * 0.8);
    const shore = SHORE + Math.sin(t * 0.9) * 0.55 + Math.sin(t * 0.37) * 0.2 - W.tide * 7.5;
    sea.position.z = shore - SEA_D / 2; seaT.offset.x = t * 0.01;
    foam.position.set(L / 2, 0.05, shore + 0.3); fmT.offset.x = Math.sin(t * 0.6) * 0.05;
    washZ = Math.max(shore + 0.3, washZ - dt * 0.3);                                   // the line of foam the last wave left behind
    wash.position.set(L / 2 + 0.8, 0.045, washZ + 0.25); wash.material.opacity = clamp(0.55 - (washZ - shore) * 0.4, 0, 0.55);
    for (const s of swells) {
      const ph = (s.ph + t * 0.085) % 1;
      s.m.position.set(wrap(s.x + ph * 5, W.camX, 104), 0.04, shore - 26 * (1 - ph) - 0.6);
      s.m.scale.set(s.len * (0.6 + ph * 0.6), 0.16 + ph * 0.4, 1); s.m.material.opacity = Math.sin(ph * Math.PI) * 0.6;
    }
    far.position.x = W.camX; skyT.offset.x = W.camX * 0.0012 + t * 0.0006;
    isles.position.x = W.camX * 0.82; sail.position.set(W.camX * 0.7 + 28 - t * 0.25, Math.sin(t * 1.3) * 0.08, -34); sail.rotation.z = Math.sin(t * 1.1) * 0.04;
    // the wreck drifts across the view as the level goes on
    wreck.position.set(W.camX + 13 - 26 * (W.camX / L), -0.5 + Math.sin(t * 0.8) * 0.15, -26); wreck.rotation.z = Math.sin(t * 0.6) * 0.03;
    for (const fl of flames) { const k = 0.8 + Math.sin(t * 13 + fl.seed) * 0.2 + Math.sin(t * 7.3 + fl.seed * 2) * 0.15; fl.f.scale.set(fl.s * (1.1 - k * 0.15), fl.s * k, fl.s); fl.f.rotation.z = Math.sin(t * 5 + fl.seed) * 0.12; }
    for (const pf of puffs) { const ph = (pf.ph + t * 0.11) % 1; pf.m.position.set(-2.5 + pf.dx + ph * 5, 2.5 + ph * 9, 0); pf.m.scale.setScalar(1.4 + ph * 4.5); pf.m.material.opacity = 0.62 * (1 - ph) * Math.min(1, ph * 8); }
    for (const a of arms) a.segs.forEach((j, i) => { j.rotation.z = Math.sin(t * 1.1 + a.seed + i * 0.55) * 0.24; j.rotation.x = Math.cos(t * 0.8 + a.seed + i * 0.4) * 0.12; });
    for (const g of gulls) {
      const a = t * 0.5 + g.seed;
      g.g.position.set(W.camX + g.off + Math.cos(a) * g.r, 2.8 + Math.sin(t * 0.7 + g.seed) * 0.6, -9 + Math.sin(a) * 3);
      g.g.rotation.y = -a; const flap = Math.sin(t * 9 + g.seed) * 0.5;
      g.wings[0].rotation.z = -flap; g.wings[1].rotation.z = flap;
    }
    for (const p of palms) { p.crown.rotation.z = Math.sin(t * 1.3 + p.seed) * 0.06; p.crown.rotation.x = Math.cos(t * 0.9 + p.seed) * 0.05; }
    for (const f of fish) { f.f.visible = W.tide > 0.5 && f.f.position.z > shore + 0.6; if (f.f.visible) { const h = Math.abs(Math.sin(t * 9 + f.seed)); f.f.position.y = 0.1 + h * 0.3; f.f.rotation.z = Math.sin(t * 18 + f.seed) * 0.6; } }
    beam.rotation.y = t * 1.4;
    for (const s of sprays) s.ring.material.opacity = 0.35 + Math.sin(t * 6) * 0.2;
    if (!W.fx) return;
    sprayT -= dt;
    if (sprayT <= 0) {                                                                // the propellers kick up sand
      sprayT = 0.07;
      for (const s of sprays) if (Math.abs(s.x - W.camX) < 11) W.fx.part(s.x + rand(-0.5, 0.5), 0.1, -3.4, SAND2, rand(-1.5, 1.5), rand(1, 3.5), rand(0.5, 2.5), 0.09, 0.4);
    }
    crashT -= dt;
    if (crashT <= 0 && W.surfRocks) {                                                 // waves breaking on the rocks of the point
      crashT = rand(0.5, 1.1);
      const [x, z] = pick(W.surfRocks);
      if (Math.abs(x - W.camX) < 14 && W.tide < 0.3) for (let i = 0; i < 8; i++) W.fx.part(x + rand(-0.8, 0.8), 0.3, z, i % 2 ? 0xffffff : 0xbfe9ff, rand(-1.5, 1.5), rand(4, 8), rand(-0.5, 1), rand(0.1, 0.2), 0.7, true);
    }
  });
}
