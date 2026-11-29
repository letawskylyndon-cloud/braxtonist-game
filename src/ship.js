// Pirate Ship (stage 3): sunset at sea. The kraken is in the background for the whole level, its head and eye rising
// behind the ship and its tentacles wrapped round the masts. The deck rocks, and the ship burns during the last fight.
import * as THREE from 'three';
import { B, Ball, M, P } from './models.js';
import { rand, pick, mkTex, speckle, sun, pool } from './kit.js';

const WOOD = 0x8a5a2e, WOOD2 = 0x5a3a1c, WOOD3 = 0xa9793f, IRON = 0x2a2a30, GOLD = 0xe0a81c, KRAK = 0x5a2f7a, KRAK2 = 0x7a45a0, SUCK = 0xd9a0e8;
const wrap = (x, cam, span) => cam - span / 2 + ((((x - cam + span / 2) % span) + span) % span);
const shadowed = (g) => { g.traverse((o) => { if (o.isMesh && o.material.isMeshLambertMaterial) o.castShadow = true; }); return g; };

// ---------------------------------------------------------------- textures
const deckTex = () => mkTex('ship-deck', 128, 128, (g, w, h) => {
  speckle(g, w, h, '#93602f', 700);
  for (let y = 0; y < h; y += 16) {
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y, w, 1);
    g.fillStyle = 'rgba(255,220,160,.1)'; g.fillRect(0, y + 1, w, 1);
    const seam = (y * 37) % 128; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(seam, y, 1, 16);
    g.fillStyle = '#3a2410'; g.fillRect(seam + 3, y + 4, 2, 2); g.fillRect(seam + 3, y + 11, 2, 2); g.fillRect((seam + 125) % 128, y + 4, 2, 2); g.fillRect((seam + 125) % 128, y + 11, 2, 2);
    if ((y / 16) % 3 === 1) { g.fillStyle = 'rgba(60,30,10,.18)'; g.fillRect(0, y + 2, w, 13); }
    g.strokeStyle = 'rgba(60,30,10,.3)'; g.beginPath(); g.moveTo(0, y + 8); g.bezierCurveTo(40, y + 4, 80, y + 12, 128, y + 8); g.stroke();
  }
});

const seaTex = () => mkTex('ship-sea', 128, 64, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#c9763a'); gr.addColorStop(0.3, '#5a6a8a'); gr.addColorStop(1, '#1f4f78');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) { const y = rand(0, h); g.fillStyle = y < 20 ? 'rgba(255,220,160,.35)' : 'rgba(180,220,255,.22)'; g.fillRect(rand(0, w) | 0, y | 0, rand(4, 16) | 0, 1); }
});

const skyTex = () => mkTex('ship-sky', 64, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a2050'); gr.addColorStop(0.45, '#8a3a5a'); gr.addColorStop(0.75, '#f2853a'); gr.addColorStop(1, '#ffd27a');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(255,${150 + ((Math.random() * 60) | 0)},120,.35)`; g.fillRect(rand(0, w) | 0, rand(50, 110) | 0, rand(14, 34) | 0, 2); }
});

const netTex = () => mkTex('ship-net', 32, 64, (g) => {
  g.clearRect(0, 0, 32, 64); g.strokeStyle = '#3a2a1a'; g.lineWidth = 1.5;
  for (const x of [2, 16, 30]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); }
  for (let y = 4; y < 64; y += 8) { g.beginPath(); g.moveTo(2, y); g.lineTo(30, y); g.stroke(); }
});

const windowTex = () => mkTex('ship-cabin', 128, 64, (g) => {
  speckle(g, 128, 64, '#6b4522', 300);
  for (let y = 0; y < 64; y += 10) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y, 128, 1); }
  for (const x of [10, 50, 90]) {
    g.fillStyle = '#2a1a0c'; g.fillRect(x - 2, 12, 32, 30); g.fillStyle = '#ffd27a'; g.fillRect(x, 14, 28, 26);
    g.fillStyle = '#2a1a0c'; g.fillRect(x + 13, 14, 2, 26); g.fillRect(x, 26, 28, 2); for (let i = 0; i < 3; i++) g.fillRect(x + 4 + i * 9, 14, 1, 26);
  }
  g.fillStyle = '#e0a81c'; g.fillRect(0, 2, 128, 3); g.fillRect(0, 50, 128, 3);
});

// ---------------------------------------------------------------- the spawner: a hatch down to the hold
function makeHatch(scene, x, W) {
  const g = new THREE.Group();
  g.add(B(2.3, 1.9, 1.0, WOOD, 0, 0.95, -0.5)); const roof = B(2.5, 0.12, 1.3, WOOD2, 0, 2.0, -0.45); roof.rotation.x = 0.25; g.add(roof);
  g.add(B(1.5, 1.6, 0.1, 0x030303, 0, 0.8, 0.01, true)); g.add(B(1.7, 0.12, 0.14, WOOD2, 0, 1.66, 0.03));
  for (const s of [-1, 1]) { g.add(B(0.14, 1.7, 0.14, WOOD2, s * 0.82, 0.85, 0.03)); const d = B(0.07, 1.5, 0.72, WOOD3, s * 1.05, 0.8, 0.34); d.rotation.y = s * 0.6; g.add(d); g.add(B(0.1, 0.06, 0.3, GOLD, s * 1.12, 0.8, 0.5)); }
  g.add(B(0.2, 0.3, 0.2, 0xffd27a, 0, 2.05, 0.2, true)); g.add(B(0.26, 0.06, 0.26, IRON, 0, 2.23, 0.2));
  for (let i = 0; i < 3; i++) g.add(P(0.3 - i * 0.03, 0.3 - i * 0.03, 0.09, 0xc9b48a, 1.5, 0.05 + i * 0.09, 0.3, 8));      // coil of rope
  g.position.set(x, 0, -3.78);
  scene.add(shadowed(g));
  pool(scene, x, 0.03, -2.8, 1.7, 1.3, 0xffb050, 0.45);
  W.lights.push({ x, y: 1.8, z: -3.2, color: 0xffb050, power: 0.9 });
}

// ---------------------------------------------------------------- breakables
export const SHIP_BREAK = {
  cannon: {
    hp: 6, r: 0.95,
    build(color, z) {
      const g = new THREE.Group();
      const barrel = new THREE.Group();
      barrel.add(P(0.19, 0.27, 1.5, IRON, 0, 0, 0, 8).rotateZ(Math.PI / 2)); barrel.add(P(0.24, 0.24, 0.1, 0x3a3a42, 0.72, 0, 0, 8).rotateZ(Math.PI / 2)); barrel.add(Ball(0.14, IRON, -0.82, 0, 0)); barrel.add(P(0.29, 0.29, 0.08, 0x3a3a42, -0.3, 0, 0, 8).rotateZ(Math.PI / 2));
      barrel.position.set(0.15, 0.68, 0); barrel.rotation.z = 0.12;
      const cheeks = [B(1.1, 0.42, 0.1, WOOD, -0.05, 0.42, 0.3), B(1.1, 0.42, 0.1, WOOD, -0.05, 0.42, -0.3)];
      g.add(barrel, ...cheeks, B(1.2, 0.2, 0.74, WOOD2, -0.05, 0.2, 0));
      for (const x of [-0.42, 0.34]) for (const zz of [-0.42, 0.42]) g.add(P(0.17, 0.17, 0.1, WOOD2, x, 0.17, zz, 8).rotateX(Math.PI / 2));
      g.rotation.y = z < 0 ? Math.PI / 2 : -Math.PI / 2;          // points out to sea
      return {
        mesh: g, colors: [IRON, WOOD, WOOD2],
        wreck(b, fx) {
          for (const c of cheeks) g.remove(c);
          barrel.position.set(0.3, 0.2, 0.5); barrel.rotation.set(0, 0.6, 0);
          fx.dust(b.x, b.z, 6); fx.part(b.x, 0.8, b.z, 0x3a3640, 0, 1.5, 0, 0.4, 1.2, false, -0.1);
          return true;
        },
      };
    },
  },
  barrel: {
    hp: 2, r: 0.55,
    build() {
      const g = new THREE.Group();
      g.add(P(0.3, 0.38, 0.5, WOOD, 0, 0.75, 0, 8), P(0.38, 0.3, 0.5, WOOD, 0, 0.25, 0, 8), P(0.3, 0.3, 0.04, WOOD2, 0, 1.0, 0, 8));
      for (const y of [0.14, 0.5, 0.86]) g.add(P(y === 0.5 ? 0.385 : 0.345, y === 0.5 ? 0.385 : 0.345, 0.06, IRON, 0, y, 0, 8));
      return {
        mesh: g, colors: [WOOD, WOOD2, IRON],
        wreck(b, fx) { for (let i = 0; i < 8; i++) fx.part(b.x + rand(-0.3, 0.3), rand(0.2, 0.9), b.z, pick([WOOD, WOOD2]), rand(-4, 4), rand(2, 6), rand(-2, 3), rand(0.16, 0.3), 0.8); fx.ring(b.x, b.z, 0x9fe0ff, 1.6); return false; },
      };
    },
  },
  weaponrack: {
    hp: 3, r: 0.85, drop: 'power', back: true,
    build() {
      const g = new THREE.Group();
      g.add(B(1.7, 0.1, 0.36, WOOD2, 0, 1.25, 0), B(1.7, 0.1, 0.36, WOOD2, 0, 0.3, 0));
      for (const x of [-0.8, 0.8]) g.add(B(0.1, 1.4, 0.36, WOOD, x, 0.7, 0));
      for (const x of [-0.5, -0.17, 0.17]) { g.add(B(0.07, 0.9, 0.04, 0xd0d6dc, x, 0.9, 0.1)); g.add(B(0.2, 0.05, 0.08, GOLD, x, 0.42, 0.1)); g.add(B(0.06, 0.18, 0.06, WOOD2, x, 0.3, 0.1)); }
      g.add(B(0.07, 1.1, 0.07, WOOD2, 0.52, 0.8, 0.1), B(0.05, 0.5, 0.05, IRON, 0.52, 1.4, 0.1));                                // musket
      return { mesh: g, colors: [WOOD, WOOD2, 0xd0d6dc] };
    },
  },
  treasure: {
    hp: 3, r: 0.75, drop: 'gold',
    build() {
      const g = new THREE.Group();
      g.add(B(1.0, 0.5, 0.7, WOOD, 0, 0.25, 0));
      for (const x of [-0.38, 0.38]) g.add(B(0.1, 0.54, 0.74, GOLD, x, 0.26, 0));
      g.add(B(0.14, 0.18, 0.04, GOLD, 0, 0.36, 0.37));
      const lid = new THREE.Group(); lid.position.set(0, 0.5, -0.35);
      lid.add(P(0.35, 0.35, 1.0, WOOD2, 0, 0, 0.35, 8).rotateZ(Math.PI / 2)); for (const x of [-0.38, 0.38]) lid.add(P(0.37, 0.37, 0.1, GOLD, x, 0, 0.35, 8).rotateZ(Math.PI / 2));
      lid.rotation.x = -0.25;                                       // ajar, gold glinting inside
      const gold = B(0.86, 0.16, 0.56, 0xffd23f, 0, 0.5, 0, true);
      g.add(lid, gold);
      return {
        mesh: g, colors: [WOOD, GOLD, 0xffd23f],
        // the lid is thrown back and the gold spills out
        wreck(b, fx) {
          lid.rotation.x = -1.9;
          for (let i = 0; i < 16; i++) fx.part(b.x + rand(-0.3, 0.3), 0.6, b.z, 0xffd23f, rand(-4, 4), rand(3, 8), rand(-2, 3), 0.1, 0.9, true);
          for (let i = 0; i < 6; i++) { const c = B(0.14, 0.04, 0.14, 0xffd23f, rand(-0.9, 0.9), 0.02, rand(0.4, 1.0), true); g.add(c); }
          return true;
        },
      };
    },
  },
};

// ---------------------------------------------------------------- the stage
export function buildShip(scene, W) {
  const L = W.length;
  W.spawner = makeHatch; W.zMin = -3.6; W.doorZ = -4.3;
  W.doorColor = WOOD; W.signColor = GOLD;
  const horizon = 0xf2a05a;
  scene.background = new THREE.Color(horizon);
  scene.fog = new THREE.Fog(horizon, 34, 110);
  scene.add(new THREE.AmbientLight(0xffd4b0, 1.5));
  sun(scene, W, 0xffb070, 2.0, -9, 7, 2.5);                       // low sun: long shadows across the deck
  const boss = W.arenas.find((a) => a.type === 'boss'), mid = W.arenas.find((a) => a.type === 'mid');

  // far layer: sunset sky, the sun on the water, a second ship on the horizon
  const far = new THREE.Group(); scene.add(far);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(420, 90), new THREE.MeshBasicMaterial({ map: skyTex(), fog: false })); sky.position.set(0, 28, -110); far.add(sky);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(7, 20), new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false })); disc.position.set(-24, 3, -108); far.add(disc);
  const other = new THREE.Group();
  other.add(B(13, 2.4, 3, 0x2a1c18, 0, 0.4, 0, true), B(3, 1.6, 3, 0x2a1c18, 5.5, 2.2, 0, true));
  for (const [x, hgt] of [[-4, 9], [0, 11], [4, 8]]) { other.add(B(0.3, hgt, 0.3, 0x2a1c18, x, hgt / 2 + 1.4, 0, true)); other.add(B(3.2, hgt * 0.5, 0.1, 0x6a4a40, x, hgt * 0.62 + 1.4, 0.2, true)); }
  other.position.set(26, -1.4, -70); far.add(other);

  // the sea
  const st = seaTex(); st.repeat.set(10, 3);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 190), new THREE.MeshBasicMaterial({ map: st, fog: false }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(L / 2, -1.6, -80); scene.add(sea);
  const glint = pool(scene, 0, -1.55, -50, 10, 46, 0xffd27a, 0.45);
  const crests = [];
  for (const [z, n] of [[-7.5, 9], [-11, 8], [-17, 7]]) for (let i = 0; i < n; i++) { const c = B(rand(2.5, 5), 0.12, 0.5, 0xeaf2ff, 0, -1.5, z, true); scene.add(c); crests.push({ m: c, z, i, n, seed: rand(0, 9) }); }

  // deck, bulwarks and rails; the broken stretches of the near rail are where fighters can go overboard
  const dt = deckTex(); dt.repeat.set((L + 30) / 6, 1.5);
  const side = M(WOOD2);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(L + 30, 1.6, 9.2), [side, side, new THREE.MeshLambertMaterial({ map: dt }), side, side, side]);
  deck.position.set(L / 2, -0.8, -0.3); deck.receiveShadow = true; scene.add(deck);
  for (const a of W.arenas) W.gaps.push([a.cx + 2, a.cx + 6]);
  scene.add(B(L + 30, 0.55, 0.18, WOOD2, L / 2, 0.275, -4.78)); scene.add(B(L + 30, 0.1, 0.3, WOOD3, L / 2, 1.0, -4.78));
  for (let x = -14; x < L + 14; x += 2) scene.add(B(0.14, 0.5, 0.14, WOOD, x, 0.75, -4.78));
  let x0 = -15;
  for (const [a, b] of [...W.gaps, [L + 15, L + 15]]) {
    const len = a - x0;
    scene.add(B(len, 0.5, 0.18, 0x120c08, x0 + len / 2, 0.25, 4.16, true)); scene.add(B(len, 0.1, 0.28, 0x1c120a, x0 + len / 2, 0.92, 4.16, true));
    for (let x = x0 + 0.4; x < a; x += 2) scene.add(B(0.14, 0.45, 0.14, 0x120c08, x, 0.7, 4.16, true));
    if (b < L + 14) {                                              // splintered wood marks the gap
      for (const [ex, s] of [[a, 1], [b, -1]]) for (let i = 0; i < 4; i++) { const sp = B(rand(0.5, 1.1), 0.09, 0.1, pick([WOOD, WOOD3, 0x120c08]), ex + s * rand(0.1, 0.5), rand(0.25, 0.95), 4.16 + rand(-0.1, 0.1)); sp.rotation.z = s * rand(0.2, 0.9); scene.add(sp); }
      for (let i = 0; i < 4; i++) { const pl = B(0.3, 0.06, rand(0.5, 1.0), WOOD3, a + 0.5 + i * ((b - a - 1) / 3), 0.02, 4.3); pl.rotation.x = rand(-0.3, 0.1); scene.add(pl); }
    }
    x0 = b;
  }

  // masts with furled sails, rope ladders and lanterns; the kraken has coiled round some of them
  const coils = [];
  for (let mx = 9, i = 0; mx < L; mx += 22, i++) {
    scene.add(shadowed(P(0.27, 0.34, 15, WOOD2, mx, 7.5, -4.3, 8))); scene.add(P(0.42, 0.42, 0.3, IRON, mx, 0.15, -4.3, 8));
    scene.add(B(7.6, 0.2, 0.2, WOOD2, mx, 4.25, -4.45)); scene.add(P(0.34, 0.34, 7.0, 0xe8dcc0, mx, 3.95, -4.45, 8).rotateZ(Math.PI / 2));
    for (let k = -3; k <= 3; k++) scene.add(B(0.08, 0.76, 0.74, 0x8a6a4a, mx + k * 1.05, 3.95, -4.45));
    const nt = netTex(); nt.repeat.set(1, 1.6);
    for (const s of [-1, 1]) { const net = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 4.6), new THREE.MeshBasicMaterial({ map: nt, transparent: true, depthWrite: false, side: THREE.DoubleSide })); net.position.set(mx + s * 1.35, 3.0, -4.6); net.rotation.z = s * 0.4; scene.add(net); }
    scene.add(B(0.6, 0.06, 0.06, IRON, mx + 0.45, 2.75, -4.2)); scene.add(B(0.24, 0.34, 0.24, 0xffd27a, mx + 0.7, 2.5, -4.2, true)); scene.add(B(0.3, 0.06, 0.3, IRON, mx + 0.7, 2.7, -4.2));
    pool(scene, mx + 0.7, 0.03, -2.5, 4.2, 3.0, 0xffb050, 0.5); pool(scene, mx + 0.7, 2.5, -4.1, 0.8, 0.8, 0xffd9a0, 0.5, true);
    W.lights.push({ x: mx + 0.7, y: 2.4, z: -3, color: 0xffb050, power: 1.3 });
    if (i % 2 === 1) for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.17, 6, 10), M(k % 2 ? KRAK2 : KRAK)); c.rotation.x = Math.PI / 2 + 0.25; c.position.set(mx, 1.3 + k * 0.42, -4.3); scene.add(c); coils.push(c); }
  }

  // THE KRAKEN: a huge head and one eye behind the ship, and tentacles rising from the water
  const kraken = new THREE.Group(); scene.add(kraken);
  const headM = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), M(KRAK)); headM.scale.set(6.5, 5.6, 4.5); headM.position.y = -1.2; kraken.add(headM);
  for (let i = 0; i < 7; i++) { const bump = Ball(rand(0.5, 0.9), KRAK2, rand(-4.5, 4.5), rand(0.5, 3.6), rand(2.4, 3.6)); kraken.add(bump); }
  const eyeW = new THREE.Mesh(new THREE.CircleGeometry(1.25, 16), new THREE.MeshBasicMaterial({ color: 0xffe14a, fog: false })); eyeW.position.set(-1.2, 1.6, 4.3); kraken.add(eyeW);
  const pupil = new THREE.Mesh(new THREE.CircleGeometry(1, 12), new THREE.MeshBasicMaterial({ color: 0x120818, fog: false })); pupil.scale.set(0.32, 1.0, 1); pupil.position.set(-1.2, 1.6, 4.32); kraken.add(pupil);
  const lid = new THREE.Mesh(new THREE.CircleGeometry(1.4, 16, 0, Math.PI), M(KRAK2)); lid.position.set(-1.2, 1.75, 4.34); kraken.add(lid);
  kraken.position.set(0, 0, -17);
  const tentacles = [];
  for (let i = 0; i < 5; i++) {
    const root = new THREE.Group(); const segs = []; let parent = root;
    for (let k = 0; k < 7; k++) {
      const s = new THREE.Group(); s.position.y = k ? 1.0 : 0;
      const r0 = 0.52 - k * 0.06, r1 = 0.46 - k * 0.06;
      s.add(P(r1, r0, 1.0, k % 2 ? KRAK2 : KRAK, 0, 0.5, 0, 8)); s.add(Ball(0.09, SUCK, 0, 0.3, r0 * 0.9)); s.add(Ball(0.09, SUCK, 0, 0.7, r1 * 0.95));
      parent.add(s); parent = s; segs.push(s);
    }
    root.position.set(0, -1.9, -7 - (i % 3) * 2.2); scene.add(root);
    tentacles.push({ root, segs, i, seed: rand(0, 9), lift: 0 });
  }

  // loose barrels that slide as the ship rocks, and a few crates lashed to the back rail
  const loose = [];
  for (const a of W.arenas) { const g = new THREE.Group(); g.add(P(0.26, 0.26, 0.6, WOOD, 0, 0, 0, 8).rotateX(Math.PI / 2)); g.add(P(0.27, 0.27, 0.06, IRON, 0, 0, 0.18, 8).rotateX(Math.PI / 2)); g.add(P(0.27, 0.27, 0.06, IRON, 0, 0, -0.18, 8).rotateX(Math.PI / 2)); g.position.set(a.cx - 8.5, 0.27, -4.1); scene.add(shadowed(g)); loose.push({ g, x: a.cx - 8.5 }); }

  // mid boss arena: The Noodle's steaming pot
  scene.add(shadowed(P(0.7, 0.55, 0.8, IRON, mid.cx, 0.55, -4.15, 8))); scene.add(P(0.74, 0.74, 0.08, 0x3a3a42, mid.cx, 0.95, -4.15, 8)); scene.add(P(0.64, 0.64, 0.04, 0xf2d16b, mid.cx, 0.97, -4.15, 8));
  for (const s of [-1, 1]) scene.add(B(0.1, 0.5, 0.1, IRON, mid.cx + s * 0.6, 0.1, -4.15));
  pool(scene, mid.cx, 0.03, -3.4, 1.5, 1.2, 0xff7a1a, 0.45);

  // boss arena: the captain's cabin, with the quarterdeck and the ship's wheel above it
  const bx = boss.cx;
  const ct = windowTex(); ct.repeat.set(4, 1);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(15, 2.9, 1.2), [side, side, M(WOOD3), side, new THREE.MeshBasicMaterial({ map: ct, fog: false }), side]);
  cabin.position.set(bx, 1.45, -5.2); scene.add(cabin);
  scene.add(B(15.4, 0.14, 1.6, WOOD3, bx, 2.95, -5.1)); for (let x = bx - 7.5; x <= bx + 7.5; x += 1.25) scene.add(B(0.12, 0.7, 0.12, WOOD, x, 3.35, -4.4)); scene.add(B(15.4, 0.1, 0.2, WOOD2, bx, 3.72, -4.4));
  scene.add(B(1.3, 2.2, 0.1, 0x2a1a0c, bx, 1.1, -4.58)); scene.add(B(0.1, 0.1, 0.06, GOLD, bx + 0.45, 1.1, -4.52));
  const wheel = new THREE.Group();
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 6, 14), M(WOOD2)));
  for (let i = 0; i < 4; i++) { const sp = B(1.6, 0.07, 0.07, WOOD3, 0, 0, 0); sp.rotation.z = (i * Math.PI) / 4; wheel.add(sp); }
  wheel.add(Ball(0.12, GOLD)); wheel.position.set(bx, 4.05, -5.0); scene.add(wheel); scene.add(B(0.2, 1.0, 0.2, WOOD2, bx, 3.45, -5.1));
  for (const s of [-1, 1]) { scene.add(B(0.3, 0.44, 0.3, 0xffd27a, bx + s * 6.4, 2.3, -4.5, true)); pool(scene, bx + s * 6.4, 0.03, -3.0, 3.4, 2.6, 0xffb050, 0.5); W.lights.push({ x: bx + s * 6.4, y: 2.2, z: -3.4, color: 0xffb050, power: 1.3 }); }
  scene.add(B(0.08, 2.4, 0.08, WOOD2, bx - 5, 4.9, -5.2)); const flag = B(1.5, 0.9, 0.04, 0x15131a, bx - 4.2, 5.5, -5.2); scene.add(flag); scene.add(Ball(0.16, 0xf2f2f2, bx - 4.2, 5.55, -5.17));

  // the fire that spreads through the last fight
  const fires = [[bx - 6, 3.1, -5.0], [bx + 5.5, 3.1, -5.0], [bx - 2.5, 3.0, -4.9], [bx + 2, 3.9, -5.0], [bx - 8.5, 0.3, -4.2], [bx + 8.5, 0.3, -4.2], [bx, 3.0, -4.9]];
  const fireGlow = pool(scene, bx, 0.03, -2.4, 9, 4, 0xff5a1a, 0);
  const fireLight = { x: bx, y: 3, z: -3.6, color: 0xff5a1a, power: 0 };
  W.lights.push(fireLight);
  W.burn = 0; W.roll = 0; W.krakenAlert = 0; W.krakenX = 0;

  W.anim.push((t, dt) => {
    W.roll = Math.sin(t * 0.55) * 0.014;                           // the deck rocks; the game tilts the camera with it
    far.position.x = W.camX; other.position.y = -1.4 + Math.sin(t * 0.7) * 0.25; other.rotation.z = Math.sin(t * 0.5) * 0.03;
    st.offset.x = t * 0.012; st.offset.y = Math.sin(t * 0.3) * 0.01; glint.position.x = W.camX - 14;
    for (const c of crests) { c.m.position.x = wrap(c.i * (70 / c.n) + t * (1.2 + c.seed * 0.1) + c.seed * 3, W.camX, 70); c.m.position.y = -1.52 + Math.sin(t * 1.4 + c.seed) * 0.1; c.m.scale.y = 0.6 + Math.sin(t * 1.4 + c.seed) * 0.4; }
    for (const b of loose) b.g.position.z = -4.1 + (Math.sin(t * 0.55) + 1) * 0.28;
    coils.forEach((c, i) => c.scale.setScalar(1 + Math.sin(t * 2 + i) * 0.05));
    // the kraken drifts along with the ship, always in view; its eye follows the hero
    if (W.krakenAlert > 0) W.krakenAlert -= dt;
    const alert = W.krakenAlert > 0;
    kraken.position.set(W.camX + 4 + Math.sin(t * 0.17) * 3, Math.sin(t * 0.6) * 0.35 + (alert ? 0.5 : 0), -17);
    kraken.rotation.z = Math.sin(t * 0.4) * 0.03;
    const look = alert ? (W.krakenX - kraken.position.x) : (W.heroX ?? W.camX) - kraken.position.x;
    pupil.position.x = -1.2 + Math.max(-0.7, Math.min(0.7, look * 0.09));
    pupil.scale.set(alert ? 0.18 : 0.32, 1.0, 1); eyeW.material.color.setHex(alert ? 0xff5a2a : 0xffe14a);
    lid.rotation.z = 0; lid.scale.y = alert ? 0.25 : 0.55 + Math.sin(t * 0.9) * 0.1 + (Math.sin(t * 0.35) > 0.97 ? 0.9 : 0);
    tentacles.forEach((tn) => {
      const x = wrap(tn.i * 9 + 4, W.camX, 45);
      const mine = alert && Math.abs(x - W.krakenX) < 4.6;
      tn.lift += ((mine ? 1 : 0) - tn.lift) * Math.min(1, dt * 5);
      tn.root.position.x = x; tn.root.position.y = -1.9 + tn.lift * 1.6;
      tn.segs.forEach((s, k) => { const sway = Math.sin(t * 1.3 + tn.seed + k * 0.5) * (0.22 - tn.lift * 0.14); s.rotation.z = k ? sway + (tn.i % 2 ? 0.12 : -0.12) * (1 - tn.lift) : sway * 0.5; s.rotation.x = k ? Math.cos(t * 0.9 + tn.seed + k * 0.6) * 0.12 + tn.lift * 0.1 : 0; });
    });
    // fire
    const burn = W.burn;
    fireGlow.material.opacity = burn * (0.45 + Math.sin(t * 12) * 0.08); fireLight.power = burn * 2.2;
    if (W.fx && burn > 0.05) for (let i = 0; i < fires.length; i++) {
      if (burn < 0.12 + i * 0.12 || Math.random() > 0.6) continue;
      const [fx, fy, fz] = fires[i];
      W.fx.part(fx + rand(-0.5, 0.5), fy + rand(0, 0.3), fz + rand(-0.2, 0.2), Math.random() < 0.5 ? 0xff7a1a : 0xffd23f, rand(-0.4, 0.4), rand(2, 5), 0, rand(0.14, 0.3), 0.5, true, 0);
      if (Math.random() < 0.15) W.fx.part(fx, fy + 0.8, fz, 0x2a2428, rand(-0.3, 0.3), rand(1.5, 3), 0, 0.4, 1.4, false, -0.05);
    }
    flag.rotation.y = Math.sin(t * 3) * 0.25; wheel.rotation.z = Math.sin(t * 0.55) * 0.6;
  });
}
