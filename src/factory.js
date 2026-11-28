// The Factory (stage 2): hot orange light on dark steel. Furnaces along the back wall, a moving conveyor of laser
// weapons, welding arms, half-built robots riding an overhead rail into the dispensers, and Nick's control room.
import * as THREE from 'three';
import { B, Ball, M, P } from './models.js';
import { rand, pick, mkTex, speckle, plane, sun, pool } from './kit.js';

const STEEL = 0x4a4f57, DARK = 0x1c1a1a, RUST = 0x8a4a1d, HAZ = 0xe0b020, HOT = 0xff7a1a;

// ---------------------------------------------------------------- textures
const floorTex = () => mkTex('fac-floor', 128, 128, (g, w, h) => {
  speckle(g, w, h, '#45464e', 800);
  g.fillStyle = 'rgba(0,0,0,.4)'; for (const v of [0, 64]) { g.fillRect(0, v, w, 2); g.fillRect(v, 0, 2, h); }
  g.fillStyle = 'rgba(255,255,255,.07)'; for (const v of [2, 66]) { g.fillRect(0, v, w, 1); g.fillRect(v, 0, 1, h); }
  g.fillStyle = 'rgba(255,255,255,.09)';
  for (let y = 8; y < h; y += 8) for (let x = (y % 16 ? 4 : 8); x < w; x += 8) { g.fillRect(x, y, 3, 1); g.fillRect(x + 1, y - 1, 1, 3); }   // tread
  for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(10,6,4,.35)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(6, 16), rand(3, 8), 0, 0, 7); g.fill(); }
  g.fillStyle = '#8a8f96'; for (const [x, y] of [[5, 5], [59, 5], [5, 59], [59, 59], [69, 5], [123, 5], [69, 59], [123, 59], [5, 69], [59, 69], [5, 123], [59, 123], [69, 69], [123, 123]]) g.fillRect(x, y, 2, 2);
});

const wallTex = () => mkTex('fac-wall', 128, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1e1612'); gr.addColorStop(0.55, '#3c2c24'); gr.addColorStop(1, '#5a3a26');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,200,150,.05)' : 'rgba(0,0,0,.14)'; g.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, 2, 1); }
  g.fillStyle = 'rgba(0,0,0,.45)'; for (const x of [0, 64]) g.fillRect(x, 0, 2, h); for (const y of [0, 48, 96]) g.fillRect(0, y, w, 2);
  g.fillStyle = 'rgba(255,190,140,.14)'; for (const x of [2, 66]) g.fillRect(x, 0, 1, h); for (const y of [2, 50, 98]) g.fillRect(0, y, w, 1);
  g.fillStyle = '#7a5a48'; for (let y = 8; y < h; y += 16) for (const x of [6, 58, 70, 122]) g.fillRect(x, y, 2, 2);
  g.fillStyle = 'rgba(120,60,20,.35)'; for (let i = 0; i < 6; i++) g.fillRect(rand(4, 120) | 0, rand(50, 100) | 0, 2, rand(8, 24) | 0);     // rust runs
  for (let x = 0; x < w; x += 16) { g.fillStyle = '#c9a227'; g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 8, 128); g.lineTo(x + 16, 118); g.lineTo(x + 8, 118); g.fill(); }
  g.fillStyle = '#15110e'; g.fillRect(0, 116, w, 2);
});

const beltTex = () => mkTex('fac-belt', 32, 16, (g) => {
  g.fillStyle = '#1c1c20'; g.fillRect(0, 0, 32, 16);
  g.fillStyle = '#34343c'; g.beginPath(); g.moveTo(4, 2); g.lineTo(12, 8); g.lineTo(4, 14); g.lineTo(8, 14); g.lineTo(16, 8); g.lineTo(8, 2); g.fill();
  g.fillStyle = '#0e0e12'; g.fillRect(0, 0, 32, 1); g.fillRect(0, 15, 32, 1); g.fillRect(24, 0, 1, 16);
});

function screenTex(i) {
  return mkTex('fac-screen-' + i, 64, 44, (g) => {
    g.fillStyle = '#04100c'; g.fillRect(0, 0, 64, 44);
    const c = ['#35ff9a', '#35e0ff', '#ffb035', '#ff4a4a'][i % 4];
    g.fillStyle = c; g.strokeStyle = c;
    if (i % 5 === 0) for (let y = 4; y < 40; y += 5) g.fillRect(4, y, 10 + ((Math.random() * 44) | 0), 2);                       // lines of text
    else if (i % 5 === 1) { g.beginPath(); g.arc(32, 22, 16, 0, 7); g.stroke(); g.beginPath(); g.arc(32, 22, 8, 0, 7); g.stroke(); g.fillRect(31, 6, 1, 32); g.fillRect(16, 21, 32, 1); g.fillRect(38, 14, 3, 3); }   // radar
    else if (i % 5 === 2) for (let x = 6; x < 58; x += 8) { const hgt = 6 + ((Math.random() * 28) | 0); g.fillRect(x, 40 - hgt, 5, hgt); }           // bars
    else if (i % 5 === 3) { g.beginPath(); g.moveTo(2, 30); for (let x = 2; x < 62; x += 6) g.lineTo(x, 12 + Math.random() * 22); g.stroke(); g.fillRect(2, 40, 60, 1); }   // graph
    else { g.font = 'bold 12px monospace'; g.textAlign = 'center'; g.fillText('LASERS', 32, 18); g.fillText('SHIPPED', 32, 34); }
    g.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 0; y < 44; y += 2) g.fillRect(0, y, 64, 1);
  });
}

const labelTex = () => mkTex('fac-label', 128, 96, (g) => {
  g.fillStyle = '#d8c79a'; g.fillRect(0, 0, 128, 96);
  g.strokeStyle = '#1c1410'; g.lineWidth = 4; g.strokeRect(5, 5, 118, 86);
  g.fillStyle = '#1c1410'; g.font = 'bold 26px "Courier New", monospace'; g.textAlign = 'center'; g.fillText('PIRATES', 64, 34);
  g.font = 'bold 10px monospace'; g.fillText('SHIP TO: THE FACTORY', 64, 86);
  g.beginPath(); g.arc(64, 54, 11, 0, 7); g.fill(); g.fillRect(58, 62, 12, 7);                                                   // skull
  g.fillStyle = '#d8c79a'; g.fillRect(58, 51, 4, 4); g.fillRect(66, 51, 4, 4); g.fillRect(61, 65, 1, 4); g.fillRect(64, 65, 1, 4); g.fillRect(67, 65, 1, 4);
  g.strokeStyle = '#1c1410'; g.lineWidth = 3; g.beginPath(); g.moveTo(42, 44); g.lineTo(86, 70); g.moveTo(86, 44); g.lineTo(42, 70); g.stroke();
});

// world-anchored wrap: keeps a looping row of things inside a window around the camera
const wrap = (x, cam, span) => cam - span / 2 + ((((x - cam + span / 2) % span) + span) % span);
const shadowed = (g) => { g.traverse((o) => { if (o.isMesh && o.material.isMeshLambertMaterial) o.castShadow = true; }); return g; };

// ---------------------------------------------------------------- the spawner: a robot dispenser
function makeDispenser(scene, x, W) {
  const g = new THREE.Group();
  g.add(B(2.8, 3.3, 1.9, STEEL, 0, 1.65, -0.95)); g.add(B(2.9, 0.3, 2.0, 0x34383e, 0, 3.4, -0.95));
  g.add(B(1.7, 2.3, 0.1, 0x030303, 0, 1.15, 0.01, true));
  for (const s of [-1, 1]) { g.add(B(0.2, 2.5, 0.12, HAZ, s * 0.96, 1.25, 0.04)); for (let i = 0; i < 4; i++) g.add(B(0.21, 0.2, 0.13, DARK, s * 0.96, 0.4 + i * 0.6, 0.045)); }
  g.add(B(2.12, 0.22, 0.12, HAZ, 0, 2.45, 0.04)); for (let i = 0; i < 4; i++) g.add(B(0.2, 0.23, 0.13, DARK, -0.75 + i * 0.5, 2.45, 0.045));
  g.add(B(1.7, 0.6, 1.3, 0x2a2d33, 0, 3.8, -0.9)); g.add(B(1.4, 0.1, 1.0, 0x030303, 0, 4.11, -0.9, true));                   // hopper the robot shells drop into
  const lamp = Ball(0.16, HOT, 1.15, 2.95, 0.05, true); lamp.material = new THREE.MeshBasicMaterial({ color: HOT }); g.add(lamp);
  g.add(P(0.5, 0.5, 0.5, 0x34383e, -1.0, 0.25, 0.3, 8)); g.add(B(0.5, 0.6, 0.5, 0x34383e, 1.05, 0.3, 0.3));
  g.position.set(x, 0, -4.35);
  scene.add(shadowed(g));
  pool(scene, x, 0.03, -3.2, 1.8, 1.5, HOT, 0.4);
  W.lights.push({ x, y: 2, z: -3.7, color: HOT, power: 0.8 });
  W.anim.push((t) => lamp.material.color.setHex(Math.floor(t * 2.5 + x) % 2 ? HOT : 0x4a2208));
}

// ---------------------------------------------------------------- breakables
export const FACTORY_BREAK = {
  crate: {
    hp: 3, r: 0.75,
    build() {
      const g = new THREE.Group(), wood = 0xa9793f, band = 0x5a5f66;
      g.add(B(1.0, 1.0, 1.0, wood, 0, 0.5, 0), B(1.06, 0.1, 1.06, band, 0, 0.95, 0), B(1.06, 0.1, 1.06, band, 0, 0.05, 0));
      for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) g.add(B(0.1, 1.0, 0.1, band, x, 0.5, z));
      g.add(B(0.9, 0.08, 1.02, 0x8a6030, 0, 0.5, 0)); g.add(B(0.3, 0.22, 0.02, 0x1c1410, 0.2, 0.7, 0.51)); g.add(B(0.14, 0.14, 0.02, 0xff3df2, -0.25, 0.3, 0.51, true));
      return {
        mesh: g, colors: [wood, band, 0x8a6030],
        wreck(b, fx) { for (let i = 0; i < 8; i++) fx.part(b.x + rand(-0.4, 0.4), rand(0.3, 1), b.z, pick([wood, 0x8a6030]), rand(-4, 4), rand(2, 6), rand(-2, 3), rand(0.2, 0.34), 0.8); return false; },
      };
    },
  },
  pipes: {
    hp: 4, r: 1.0,
    build() {
      const g = new THREE.Group(), c = 0xb5651d;
      const pipes = [[0.21, -0.22], [0.21, 0.22], [0.58, 0]].map(([y, z]) => { const p = P(0.2, 0.2, 2.0, c, 0, y, z, 8).rotateZ(Math.PI / 2); g.add(p); return p; });
      const straps = [B(0.08, 0.84, 0.92, 0x5a5f66, -0.6, 0.4, 0), B(0.08, 0.84, 0.92, 0x5a5f66, 0.6, 0.4, 0)];
      g.add(...straps);
      return {
        mesh: g, colors: [c, 0x8a4a1d, 0x5a5f66],
        // the straps snap and the pipes roll apart
        wreck(b, fx) {
          for (const s of straps) g.remove(s);
          pipes.forEach((p, i) => { p.position.set(rand(-0.4, 0.4), 0.2, (i - 1) * 0.75); p.rotation.y = rand(-0.5, 0.5); });
          fx.dust(b.x, b.z, 5);
          return true;
        },
      };
    },
  },
};

// ---------------------------------------------------------------- the stage
export function buildFactory(scene, W) {
  const L = W.length;
  W.spawner = makeDispenser;
  W.doorColor = STEEL; W.signColor = HAZ;
  scene.background = new THREE.Color(0x140e0a);
  scene.fog = new THREE.Fog(0x140e0a, 28, 62);
  scene.add(new THREE.AmbientLight(0xffc8a0, 1.45));
  sun(scene, W, 0xffb070, 1.6, 6, 12, 2.5);
  const boss = W.arenas.find((a) => a.type === 'boss'), mid = W.arenas.find((a) => a.type === 'mid');

  // floor and back wall
  const ft = floorTex(); ft.repeat.set((L + 60) / 5, 2.6);
  scene.add(plane(L + 60, 13, new THREE.MeshLambertMaterial({ map: ft }), L / 2, 0, 0.5));
  const wt = wallTex(); wt.repeat.set((L + 60) / 6, 1);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(L + 60, 7), new THREE.MeshBasicMaterial({ map: wt, fog: false }));
  wall.position.set(L / 2, 3.5, -6.6); scene.add(wall);
  scene.add(B(L + 60, 0.06, 0.5, HAZ, L / 2, 0.03, -4.05)); for (let x = -20; x < L + 20; x += 1.2) scene.add(B(0.5, 0.065, 0.5, DARK, x, 0.03, -4.05));

  // the conveyor along the back, carrying crates of laser weapons
  const bt = beltTex(); bt.repeat.set((L + 60) / 1.2, 1);
  const beltMat = new THREE.MeshBasicMaterial({ map: bt });
  const side = M(0x2a2d33);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(L + 60, 0.75, 1.3), [side, side, beltMat, side, side, side]);
  belt.position.set(L / 2, 0.375, -5.35); scene.add(belt);
  scene.add(B(L + 60, 0.12, 0.08, HAZ, L / 2, 0.69, -4.69));
  for (let x = -20; x < L + 20; x += 2.4) scene.add(P(0.13, 0.13, 0.1, 0x6a6f78, x, 0.36, -4.68, 8).rotateX(Math.PI / 2));
  const items = [];
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    if (i % 3) { g.add(B(0.7, 0.14, 0.2, 0x2a2d33, 0, 0.1, 0)); g.add(B(0.5, 0.08, 0.1, 0xff3df2, 0.1, 0.21, 0, true)); g.add(B(0.14, 0.24, 0.14, 0x2a2d33, -0.22, 0.02, 0)); }   // laser gun
    else { g.add(B(0.7, 0.6, 0.7, 0xa9793f, 0, 0.3, 0)); g.add(B(0.74, 0.08, 0.74, 0x5a5f66, 0, 0.56, 0)); }
    g.position.set(0, 0.76, -5.35 + (i % 2 ? 0.2 : -0.2)); scene.add(g); items.push(g);
  }

  // pipes along the wall, furnaces between them
  scene.add(P(0.17, 0.17, L + 60, RUST, L / 2, 4.05, -6.35, 8).rotateZ(Math.PI / 2));
  scene.add(P(0.11, 0.11, L + 60, 0x8a9099, L / 2, 3.55, -6.4, 8).rotateZ(Math.PI / 2));
  const fires = [];
  for (let x = 3; x < L; x += 11) {
    if (Math.abs(x - boss.cx) < 7.5) continue;
    scene.add(B(2.6, 2.5, 0.4, 0x2a2420, x, 2.35, -6.4)); scene.add(B(2.8, 0.26, 0.5, 0x3a322c, x, 3.7, -6.4)); scene.add(B(2.8, 0.26, 0.5, 0x3a322c, x, 1.0, -6.4));
    const fire = B(1.9, 1.6, 0.1, HOT, x, 2.35, -6.18, true); fire.material = new THREE.MeshBasicMaterial({ color: HOT }); scene.add(fire);
    for (let i = -2; i <= 2; i++) scene.add(B(0.1, 1.7, 0.12, 0x15110e, x + i * 0.42, 2.35, -6.14));
    for (const s of [-1, 1]) scene.add(B(0.16, 0.16, 0.16, 0x7a5a48, x + s * 1.15, 3.45, -6.16));
    fires.push({ m: fire.material, seed: x, wallGlow: pool(scene, x, 2.35, -6.1, 2.6, 2.2, HOT, 0.45, true), floorGlow: pool(scene, x, 0.03, -2.6, 4.2, 3.2, HOT, 0.5) });
    W.lights.push({ x, y: 2.4, z: -4.6, color: HOT, power: 1.5 });
    for (const s of [-1, 1]) scene.add(B(0.1, 0.5, 0.1, 0x3a322c, x + s * 2.4, 3.9, -6.3));
  }

  // steam pipes that come out over the conveyor; they rattle before they blow
  for (let x = 9; x < L; x += 11) {
    if (Math.abs(x - boss.cx) < 7.5) continue;
    const g = new THREE.Group();
    g.add(P(0.2, 0.2, 3.4, RUST, 0, 2.8, -6.2, 8)); g.add(Ball(0.24, RUST, 0, 1.05, -6.2));
    g.add(P(0.19, 0.19, 2.1, 0x9aa0a8, 0, 1.05, -5.15, 8).rotateX(Math.PI / 2)); g.add(P(0.26, 0.22, 0.24, 0x5a6068, 0, 1.05, -4.05, 8).rotateX(Math.PI / 2));
    g.add(P(0.2, 0.2, 0.05, 0xc0392b, 0.24, 2.0, -6.05, 8).rotateZ(Math.PI / 2));                                             // valve wheel
    g.position.x = x; scene.add(shadowed(g));
    W.steamXs.push(x); W.steamPipes.push({ x, g, shake: 0 });
  }

  // welding arms working over the belt
  const arms = [];
  for (let x = 14.5; x < L; x += 11) {
    if (Math.abs(x - boss.cx) < 7.5 || Math.abs(x - mid.cx) < 4) continue;
    scene.add(B(0.7, 0.5, 0.7, 0x34383e, x, 1.0, -6.15));
    const sh = new THREE.Group(); sh.position.set(x, 1.25, -6.15);
    sh.add(B(0.26, 1.5, 0.26, HAZ, 0, 0.75, 0)); sh.add(Ball(0.22, 0x34383e, 0, 1.5, 0));
    const el = new THREE.Group(); el.position.y = 1.5;
    el.add(B(0.2, 1.3, 0.2, 0x9aa0a8, 0, -0.65, 0)); el.add(B(0.12, 0.3, 0.12, 0x34383e, 0, -1.4, 0));
    const tip = Ball(0.07, 0xfff2a8, 0, -1.58, 0, true); el.add(tip);
    sh.add(el); scene.add(shadowed(sh));
    arms.push({ sh, el, tip, seed: x * 0.7, glow: pool(scene, x, 0.9, -5.2, 0.9, 0.9, 0xfff2a8, 0, true) });
  }

  // overhead rail: half-built robots ride along it and dip into the dispensers
  scene.add(B(L + 60, 0.12, 0.14, 0x34383e, L / 2, 4.5, -5.25));
  const shells = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    g.add(B(0.05, 0.6, 0.05, 0x8a9099, 0, -0.3, 0)); g.add(B(0.3, 0.12, 0.2, 0x34383e, 0, 0, 0));
    g.add(B(0.6, 0.7, 0.45, 0x6f7f78, 0, -0.95, 0)); g.add(B(0.38, 0.34, 0.36, 0x6f7f78, 0, -1.48 + 0.9, 0));
    g.add(B(0.38, 0.34, 0.36, 0x7f8f88, 0, -0.42, 0)); g.add(Ball(0.06, 0xffe14a, 0, -0.42, 0.19, true));
    for (const s of [-1, 1]) g.add(B(0.04, 0.3, 0.04, 0x1c1a1a, s * 0.2, -1.42, 0));                                           // loose wires where the legs will go
    scene.add(g); shells.push(g);
  }
  const dispensers = W.arenas.filter((a) => a.spawnX !== null).map((a) => a.spawnX);

  // hanging chains
  const chains = [];
  for (let x = 1; x < L; x += rand(3.5, 6)) {
    if (Math.abs(x - boss.cx) < 7) continue;
    const g = new THREE.Group(), len = rand(0.9, 1.9);
    for (let i = 0; i < len / 0.16; i++) g.add(B(i % 2 ? 0.05 : 0.09, 0.14, i % 2 ? 0.09 : 0.05, 0x2a2622, 0, -0.08 - i * 0.16, 0));
    g.add(B(0.14, 0.2, 0.06, 0x5a5f66, 0, -len - 0.1, 0));
    g.position.set(x, 4.75, rand(-5.9, -4.6)); scene.add(g); chains.push({ g, seed: rand(0, 9) });
  }

  // mid boss arena: Proberman's specimen tanks
  for (const dx of [-3.2, 0, 3.2]) {
    const x = mid.cx + dx;
    scene.add(P(0.5, 0.56, 0.3, 0x34383e, x, 0.15, -4.35, 8)); scene.add(P(0.5, 0.5, 0.2, 0x34383e, x, 2.0, -4.35, 8));
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 1.7, 8), new THREE.MeshBasicMaterial({ color: 0x35ff9a, transparent: true, opacity: 0.4, depthWrite: false }));
    glass.position.set(x, 1.1, -4.35); scene.add(glass);
    scene.add(B(0.3, 0.9, 0.24, 0x0c2a1a, x, 1.05, -4.35, true)); scene.add(Ball(0.18, 0x0c2a1a, x, 1.62, -4.35, true));
    pool(scene, x, 0.03, -3.4, 1.4, 1.2, 0x35ff9a, 0.35);
  }
  W.lights.push({ x: mid.cx, y: 1.6, z: -3.6, color: 0x35ff9a, power: 1.1 });

  // boss arena: Nick's control room, with a wall of screens and the crate that gives the pirates away
  const bx = boss.cx;
  scene.add(B(13.4, 4.2, 0.3, 0x15131a, bx, 2.6, -6.5));
  const screens = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
    const mat = new THREE.MeshBasicMaterial({ map: screenTex(r * 5 + c), fog: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.55), mat);
    m.position.set(bx - 5.0 + c * 2.5, 3.65 - r * 1.75, -6.32); scene.add(m);
    scene.add(B(2.44, 1.7, 0.1, 0x2a2d33, bx - 5.0 + c * 2.5, 3.65 - r * 1.75, -6.4));
    screens.push({ mat, seed: rand(0, 9) });
  }
  scene.add(B(11.5, 0.9, 0.8, 0x2a2d33, bx, 1.2, -5.0)); const desk = B(11.5, 0.1, 0.9, 0x3a3f47, bx, 1.72, -4.85); desk.rotation.x = 0.35; scene.add(desk);
  const buttons = [];
  for (let i = 0; i < 26; i++) { const b = B(0.16, 0.06, 0.12, 0xffffff, bx - 5.3 + i * 0.42, 1.8 - (i % 2) * 0.08, -4.7 + (i % 2) * 0.22, true); b.material = new THREE.MeshBasicMaterial({ color: 0xffffff }); scene.add(b); buttons.push(b.material); }
  pool(scene, bx, 0.03, -2.6, 6.5, 3.4, 0x35ff9a, 0.3);
  W.lights.push({ x: bx - 3, y: 2.6, z: -4.2, color: 0x35ff9a, power: 1.3 }, { x: bx + 3, y: 2.6, z: -4.2, color: 0x35e0ff, power: 1.3 });
  for (const [dx, y, s] of [[6.4, 0.8, 1.6], [6.6, 2.15, 1.1], [-6.5, 0.7, 1.4]]) {
    const cr = B(s, s, s, 0xa9793f, bx + dx, y, -4.5); cr.castShadow = true; scene.add(cr);
    scene.add(B(s + 0.06, 0.1, s + 0.06, 0x5a5f66, bx + dx, y + s / 2 - 0.06, -4.5)); scene.add(B(s + 0.06, 0.1, s + 0.06, 0x5a5f66, bx + dx, y - s / 2 + 0.06, -4.5));
    if (dx === 6.4) { const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.94), new THREE.MeshBasicMaterial({ map: labelTex() })); lab.position.set(bx + dx, y, -4.5 + s / 2 + 0.01); scene.add(lab); }
  }

  // near layer: low hazard rails at the bottom edge of the screen
  for (const a of W.arenas) for (const s of [-1, 1]) {
    const rx = a.cx + s * 11;
    scene.add(B(5, 0.08, 0.08, 0x3a2f08, rx, 1.2, 4.95, true)); scene.add(B(5, 0.08, 0.08, 0x0a0806, rx, 0.75, 4.95, true));
    for (let i = -2; i <= 2; i++) scene.add(B(0.1, 1.25, 0.1, 0x0a0806, rx + i * 1.25, 0.62, 4.95, true));
  }

  W.anim.push((t, dt) => {
    bt.offset.x = -(t * 1.0) % 1;
    items.forEach((g, i) => { g.position.x = wrap(i * 3.1 + t * 1.2, W.camX, 43.4); });
    for (const f of fires) { const k = 0.8 + 0.2 * Math.sin(t * 9 + f.seed) * Math.sin(t * 23 + f.seed * 2); f.m.color.setHex(HOT).multiplyScalar(k); f.wallGlow.material.opacity = 0.45 * k; f.floorGlow.material.opacity = 0.5 * k; }
    for (const a of arms) {
      const ph = (t * 0.7 + a.seed) % 4, weld = ph > 2.4 && ph < 3.6;
      a.sh.rotation.x = 0.45 + Math.sin(t * 0.7 + a.seed) * 0.12; a.el.rotation.x = 1.7 + Math.sin(t * 1.4 + a.seed) * 0.15 + (weld ? 0.2 : 0);
      a.tip.visible = weld; a.glow.material.opacity = weld ? 0.5 + Math.random() * 0.3 : 0;
      if (weld && W.fx && Math.abs(a.sh.position.x - W.camX) < 12 && Math.random() < 0.5) W.fx.part(a.sh.position.x + rand(-0.1, 0.1), 0.95, -5.2, 0xffe9a0, rand(-3, 3), rand(1, 4), rand(0, 3), 0.05, 0.4, true);
    }
    shells.forEach((g, i) => {
      const x = wrap(i * 11 - t * 1.6, W.camX, 66);
      let dip = 0; for (const d of dispensers) dip = Math.max(dip, 1 - Math.abs(x - d) / 1.1);
      g.position.set(x, 4.45 - Math.max(0, dip) * 1.5, -5.25); g.rotation.z = Math.sin(t * 2 + i) * 0.05;
    });
    for (const c of chains) c.g.rotation.z = Math.sin(t * 1.3 + c.seed) * 0.07;
    for (const sp of W.steamPipes) {
      if (sp.shake > 0) { sp.shake -= dt; sp.g.position.x = sp.x + Math.sin(t * 90) * 0.04; sp.g.rotation.z = Math.sin(t * 70) * 0.012; if (W.fx && Math.random() < 0.3) W.fx.part(sp.x, 1.05, -3.9, 0xf2f2f2, rand(-0.3, 0.3), rand(0.5, 1.5), rand(0.5, 1.5), 0.1, 0.3); }
      else { sp.g.position.x = sp.x; sp.g.rotation.z = 0; }
    }
    for (const s of screens) s.mat.color.setScalar(Math.sin(t * 7 + s.seed) * Math.sin(t * 17 + s.seed * 3) > 0.92 ? 0.4 : 0.9 + 0.1 * Math.sin(t * 30 + s.seed));
    buttons.forEach((m, i) => m.color.setHex((Math.floor(t * 3 + i * 1.7) % 5 === 0) ? [0xff4a4a, 0x35ff9a, 0xffb035, 0x35e0ff][i % 4] : 0x2a2d33));
  });
}
