// Pets: small buddies that trail the hero. When the hero uses their super attack, the pet joins in with a move of its own.
// The models are built from the same simple shapes as everything else and baked into outlined meshes.
import * as THREE from 'three';
import { B, Ball, P, bakeBones } from './models.js';

const at = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => 1 - (1 - clamp(k, 0, 1)) ** 2;
const DISC = new THREE.CircleGeometry(0.5, 12);
const SHADE = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });

// ---------------------------------------------------------------- models (all face +x and stand on y = 0)
// a four-legged pet about 1 long: cats, dogs and Chip's wolf form
function quad(o) {
  const cat = o.kind === 'cat', wolf = o.kind === 'wolf';
  const L = o.leg ?? (cat ? 0.24 : 0.34), w = o.wide ?? (cat ? 0.32 : 0.36), h = o.tall ?? (cat ? 0.3 : 0.34), len = o.long ?? 0.84;
  const fur = o.fur, bel = o.belly ?? fur, sock = o.sock ?? fur;
  const root = new THREE.Group(), body = at(0, L, 0), head = at(len / 2 - 0.02, h * 0.75, 0), tail = at(-len / 2 + 0.03, h * 0.8, 0);
  root.add(body); body.add(head, tail);
  body.add(B(len, h, w, fur, 0, h / 2, 0));
  if (o.belly) body.add(B(len * 0.7, 0.07, w * 0.8, bel, 0.02, 0.02, 0), B(0.1, h * 0.75, w * 0.86, bel, len / 2 - 0.03, h * 0.42, 0));
  if (o.back) body.add(B(len * 0.62, 0.06, w * 1.04, o.back, -0.06, h - 0.02, 0));                       // a darker saddle
  if (o.stripes) for (let i = 0; i < 4; i++) body.add(B(0.06, 0.05, w * 1.04, o.stripes, -0.3 + i * 0.19, h - 0.015, 0));
  if (o.patches) body.add(B(0.28, 0.05, w * 0.62, o.patches, 0.18, h - 0.015, 0.07), B(0.24, h * 0.5, 0.05, o.patches, -0.2, h * 0.6, w / 2), B(0.2, h * 0.45, 0.05, o.patches, 0.12, h * 0.5, -w / 2), B(0.2, 0.05, w * 0.5, o.patches, -0.26, h - 0.015, -0.08));
  if (wolf) {
    body.add(B(0.42, h * 1.25, w * 1.2, fur, len / 2 - 0.24, h * 0.62, 0));                                // heavy shoulders
    for (let i = 0; i < 6; i++) body.add(P(0, 0.07, 0.22, o.spike, -0.36 + i * 0.15, h + 0.1 + (i > 3 ? 0.08 : 0), 0, 4));
  }
  const hs = o.head ?? (cat ? 0.34 : 0.32), hx = hs * 0.4;
  head.add(B(hs, hs * 0.88, hs * 1.06, o.face ?? fur, hx, hs * 0.3, 0));
  const mz = cat ? 0.07 : wolf ? 0.26 : 0.19, snout = o.muzzle ?? bel;
  head.add(B(mz, hs * 0.42, hs * (cat ? 0.6 : 0.56), snout, hx + hs / 2 + mz / 2 - 0.01, hs * 0.1, 0));
  head.add(B(0.05, 0.05, 0.08, o.nose ?? (cat ? 0xe89aa0 : 0x121012), hx + hs / 2 + mz, hs * 0.26, 0));
  if (o.blaze) head.add(B(0.03, hs * 0.5, 0.08, o.blaze, hx + hs / 2 + 0.002, hs * 0.5, 0));              // a white stripe between the eyes
  for (const s of [-1, 1]) {
    head.add(B(0.03, 0.075, 0.075, o.eye ?? 0x121012, hx + hs / 2 + 0.006, hs * 0.46, s * hs * 0.27, !!o.glow));
    if (o.ears === 'flop') head.add(B(0.1, 0.2, 0.05, o.ear ?? fur, hx - 0.02, hs * 0.52, s * (hs * 0.53 + 0.02)));
    else head.add(P(0, cat ? 0.085 : 0.075, cat ? 0.16 : 0.2, o.ear ?? fur, hx - 0.02, hs * 0.74 + (cat ? 0.07 : 0.09), s * hs * 0.34, 4));
    if (wolf) head.add(B(0.035, 0.09, 0.035, 0xffffff, hx + hs / 2 + mz - 0.05, -hs * 0.11 - 0.035, s * hs * 0.2));     // fangs
  }
  const tl = o.tailLen ?? (cat ? 0.46 : 0.3), tw = cat ? 0.075 : o.fluffy ? 0.13 : 0.085;
  tail.add(B(tw, tl, tw, o.tailCol ?? fur, 0, tl / 2, 0));
  if (o.tip) tail.add(B(tw + 0.012, 0.1, tw + 0.012, o.tip, 0, tl - 0.04, 0));
  tail.rotation.z = cat ? 0.35 : 0.8;
  const legs = [];
  for (const [lx, lz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const g = at(lx * (len / 2 - 0.12), 0.02, lz * (w / 2 - 0.07)), lw = wolf ? 0.15 : 0.11;
    g.add(B(lw, L, lw, fur, 0, -L / 2 + 0.01, 0), B(lw + 0.02, 0.07, lw + 0.03, sock, 0.01, -L + 0.045, 0));
    body.add(g); legs.push(g);
  }
  const bones = [body, head, tail, ...legs];
  let cape = null, rope = null;
  if (o.cape) {                                    // Koda's cape: only shown while he is being a hero
    cape = at(len / 2 - 0.12, h + 0.02, 0);
    const flap = B(0.36, 0.035, w * 1.4, o.cape, -0.66, -0.05, 0); flap.rotation.z = 0.3;
    cape.add(B(0.52, 0.035, w * 1.28, o.cape, -0.25, 0, 0), flap, B(0.08, 0.09, w * 1.12, 0xffd23f, 0.02, -0.01, 0));
    body.add(cape); bones.push(cape); cape.visible = false;
  }
  if (o.rope) {                                    // the tug rope, held in the mouth
    rope = at(hx + hs / 2 + mz, hs * 0.05, 0);
    rope.add(B(0.08, 0.08, 1.3, 0xe8d8a8, 0, 0, 0), B(0.15, 0.15, 0.13, 0xd03a3a, 0, 0, 0.66), B(0.15, 0.15, 0.13, 0x3a6ad0, 0, 0, -0.66));
    head.add(rope); bones.push(rope); rope.visible = false;
  }
  bakeBones(bones);
  return { kind: 'quad', cat, root, body, head, tail, legs, cape, rope, L, top: L + h };
}

function fishy(o) {
  const root = new THREE.Group(), body = at(), tail = at(-0.3, 0, 0);
  root.add(body); body.add(tail);
  const oval = (m, sx, sy, sz) => { m.scale.set(sx, sy, sz); body.add(m); };
  oval(Ball(0.5, o.fur), 0.74, 0.36, 0.2);
  if (o.belly) oval(Ball(0.5, o.belly, 0.03, -0.05, 0), 0.58, 0.27, 0.205);
  const big = !!o.betta;
  body.add(B(big ? 0.36 : 0.2, big ? 0.22 : 0.1, 0.03, o.fin, -0.05, big ? 0.24 : 0.2, 0), B(big ? 0.3 : 0.12, big ? 0.2 : 0.08, 0.03, o.fin, -0.03, big ? -0.24 : -0.19, 0));
  for (const s of [-1, 1]) body.add(Ball(0.042, 0xffffff, 0.24, 0.04, s * 0.082), Ball(0.022, 0x101014, 0.262, 0.04, s * 0.1), B(0.13, 0.07, 0.02, o.fin, 0.04, -0.07, s * 0.11));
  tail.add(B(big ? 0.4 : 0.2, big ? 0.52 : 0.26, 0.03, o.fin, big ? -0.2 : -0.11, 0, 0));
  bakeBones([body, tail]);
  return { kind: 'fish', root, body, tail, top: 0.3 };
}

// the bearded dragon as he really is: low, flat and spiky
function lizard(o) {
  const root = new THREE.Group(), body = at(0, 0.1, 0), head = at(0.36, 0.05, 0), tail = at(-0.38, 0.05, 0);
  root.add(body); body.add(head, tail);
  body.add(B(0.78, 0.15, 0.4, o.fur, 0, 0.07, 0), B(0.6, 0.05, 0.3, o.belly, 0, -0.01, 0), B(0.6, 0.04, 0.2, o.back, -0.02, 0.15, 0));
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) body.add(P(0, 0.035, 0.09, o.spike, -0.28 + i * 0.14, 0.07, s * 0.22, 4).rotateX(s * 1.3));
  head.add(B(0.28, 0.15, 0.32, o.fur, 0.14, 0.04, 0), B(0.12, 0.1, 0.22, o.fur, 0.33, 0.02, 0), B(0.3, 0.07, 0.38, o.beard, 0.1, -0.06, 0));
  for (const s of [-1, 1]) {
    head.add(B(0.05, 0.05, 0.03, 0x101014, 0.22, 0.09, s * 0.16));
    for (let i = 0; i < 3; i++) head.add(P(0, 0.03, 0.08, o.beard, i * 0.1, -0.06, s * 0.2, 4).rotateX(s * 1.5));
  }
  tail.add(P(0.015, 0.075, 0.62, o.fur, -0.31, 0, 0, 4).rotateZ(Math.PI / 2));
  const legs = [];
  for (const [lx, lz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const g = at(lx * 0.26, 0.04, lz * 0.18);
    g.add(B(0.09, 0.08, 0.2, o.fur, 0, -0.02, lz * 0.1), B(0.13, 0.05, 0.1, o.fur, 0.02, -0.09, lz * 0.2));
    body.add(g); legs.push(g);
  }
  bakeBones([body, head, tail, ...legs]);
  return { kind: 'lizard', root, body, head, tail, legs, top: 0.3 };
}

// and as he becomes: horns, wings and fire
function dragon(o) {
  const root = new THREE.Group(), body = at(0, 0.5, 0), head = at(0.66, 0.5, 0), tail = at(-0.6, 0.12, 0);
  root.add(body); body.add(head, tail);
  const neck = B(0.3, 0.56, 0.3, o.fur, 0.56, 0.36, 0); neck.rotation.z = -0.5;
  body.add(B(1.2, 0.42, 0.46, o.fur, 0, 0.12, 0), B(1.0, 0.1, 0.36, o.belly, 0, -0.1, 0), neck);
  for (let i = 0; i < 6; i++) body.add(P(0, 0.07, 0.2, o.spike, -0.5 + i * 0.2, 0.42, 0, 4));
  for (const [lx, lz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) body.add(B(0.15, 0.34, 0.15, o.fur, lx * 0.4, -0.22, lz * 0.17), B(0.2, 0.07, 0.2, o.spike, lx * 0.4 + 0.03, -0.4, lz * 0.17));
  head.add(B(0.4, 0.26, 0.34, o.fur, 0.14, 0.06, 0), B(0.3, 0.16, 0.26, o.fur, 0.46, 0.03, 0), B(0.3, 0.06, 0.24, o.belly, 0.44, -0.09, 0), B(0.34, 0.07, 0.4, o.beard, 0.1, -0.1, 0));
  for (const s of [-1, 1]) {
    head.add(P(0, 0.05, 0.3, 0xf2e6c8, -0.06, 0.3, s * 0.11, 4).rotateZ(0.6));
    head.add(B(0.07, 0.07, 0.03, 0xffe14a, 0.24, 0.11, s * 0.172, true), B(0.04, 0.05, 0.04, 0x101014, 0.6, 0.1, s * 0.08));
  }
  tail.add(P(0.02, 0.14, 1.0, o.fur, -0.5, 0, 0, 4).rotateZ(Math.PI / 2), B(0.22, 0.04, 0.24, o.spike, -1.04, 0, 0));
  const wings = [1, -1].map((s) => {
    const g = at(0.12, 0.34, s * 0.2);
    g.add(B(0.14, 0.07, 0.95, o.fur, 0.2, 0, s * 0.47), B(0.85, 0.03, 0.9, o.wing, -0.2, -0.01, s * 0.5), B(0.5, 0.03, 0.4, o.wing, -0.38, -0.01, s * 1.1));
    body.add(g); return g;
  });
  bakeBones([body, head, tail, ...wings]);
  return { kind: 'dragon', root, body, head, tail, wings, top: 1.0 };
}

function animate(m, t, moving, nod) {
  if (m.kind === 'quad') {
    const sw = moving ? Math.sin(t * 15) * 0.75 : 0;
    m.legs[0].rotation.z = m.legs[3].rotation.z = sw; m.legs[1].rotation.z = m.legs[2].rotation.z = -sw;
    m.body.position.y = m.L + (moving ? Math.abs(Math.sin(t * 15)) * 0.04 : Math.sin(t * 2.4) * 0.008);
    m.tail.rotation.x = Math.sin(t * (m.cat ? 2.6 : 11)) * (m.cat ? 0.3 : 0.5);
    m.head.rotation.z = nod ? -0.5 : moving ? 0 : Math.sin(t * 1.7) * 0.06;
  } else if (m.kind === 'fish') {
    m.tail.rotation.y = Math.sin(t * 14) * 0.6; m.body.rotation.y = Math.sin(t * 14 - 1) * 0.12;
  } else if (m.kind === 'lizard') {
    const sw = moving ? Math.sin(t * 18) * 0.5 : 0;
    m.legs[0].rotation.y = m.legs[3].rotation.y = sw; m.legs[1].rotation.y = m.legs[2].rotation.y = -sw;
    m.tail.rotation.y = Math.sin(t * (moving ? 16 : 3)) * 0.35; m.head.rotation.z = Math.sin(t * 1.5) * 0.08 + 0.1;
  } else {
    const a = Math.sin(t * 11) * 0.7 + 0.15;
    m.wings[0].rotation.x = -a; m.wings[1].rotation.x = a; m.tail.rotation.y = Math.sin(t * 5) * 0.25; m.head.rotation.z = nod ? -0.4 : 0.1;
  }
}

// what each pet looks like
const LOOK = {
  tortie: () => quad({ kind: 'cat', fur: 0x2a2019, patches: 0xc8742a, belly: 0x4a3526, sock: 0xc8742a, tip: 0xc8742a, eye: 0xd9c23a }),
  chip: () => quad({ fur: 0x17171b, belly: 0xf2f0ea, sock: 0xf2f0ea, muzzle: 0xf2f0ea, blaze: 0xf2f0ea, tip: 0xf2f0ea, fluffy: true, ears: 'flop' }),
  wolf: () => quad({ kind: 'wolf', fur: 0x17171b, belly: 0xe6e4de, sock: 0xe6e4de, muzzle: 0xe6e4de, blaze: 0xe6e4de, tip: 0xe6e4de, fluffy: true, spike: 0x0a0a0e, eye: 0xffe14a, glow: true, head: 0.4, tall: 0.4, wide: 0.42, tailLen: 0.42 }),
  kodaCat: () => quad({ kind: 'cat', fur: 0x7d8088, belly: 0xa9abb2, eye: 0x7ad03a, cape: 0x7a2fd0 }),
  kaiser: () => quad({ kind: 'cat', fur: 0xf4f2ee, ear: 0xf0b8c0, eye: 0x3a8cff }),
  marley: () => quad({ kind: 'cat', fur: 0x868990, belly: 0xf2f0ea, sock: 0xf2f0ea, muzzle: 0xf2f0ea, wide: 0.46, tall: 0.38, leg: 0.18, head: 0.36, tailLen: 0.4 }),
  magic: () => fishy({ fur: 0xe0202a, fin: 0xb0101e, betta: true }),
  jim: () => fishy({ fur: 0x3a8cff, belly: 0xcfe6ff, fin: 0x1f5fd0 }),
  neo: () => fishy({ fur: 0x3a8cff, belly: 0xcfe6ff, fin: 0x1f5fd0 }),
  // the black dog is the one who raises the spikes, the brown one jumps, the tan and black one has the rope
  kodaDog: () => quad({ fur: 0xb8843c, back: 0x241c16, muzzle: 0x241c16, belly: 0xd9b070, sock: 0xd9b070, tailCol: 0x241c16, fluffy: true, rope: true }),
  roxy: () => quad({ fur: 0x9a6a3a, belly: 0xe0c090, sock: 0xe0c090, muzzle: 0xe0c090, ears: 'flop' }),
  jade: () => quad({ fur: 0x15151a, eye: 0x6a4a2a, ears: 'flop' }),
  jadeGem: () => quad({ fur: 0x2fbf8f, belly: 0x8affd0, sock: 0x8affd0, muzzle: 0x8affd0, ears: 'flop', eye: 0xffffff, glow: true }),
  sadie: () => quad({ fur: 0x121216, eye: 0x7a5a3a, leg: 0.24, long: 0.7, head: 0.3 }),
  valcore: () => lizard({ fur: 0xc9a86a, belly: 0xe8d8a8, back: 0xa07c40, spike: 0x8a6a36, beard: 0x5a4428 }),
  dragon: () => dragon({ fur: 0xd98a2a, belly: 0xf2d28a, spike: 0x7a3a12, beard: 0x5a2a12, wing: 0xb02a1a }),
  ozzie: () => quad({ kind: 'cat', fur: 0x4a3c30, stripes: 0x1e1712, belly: 0x6a5846, tip: 0x1e1712, eye: 0xd9c23a }),
  milo: () => quad({ kind: 'cat', fur: 0xe08a3a, belly: 0xf4f2ee, sock: 0xf4f2ee, muzzle: 0xf4f2ee, stripes: 0xc06a22, eye: 0x6aa83a }),
};

function unit(look, s, o = {}) {
  const root = new THREE.Group(), m = LOOK[look]();
  root.add(m.root);
  const u = { root, m, s: s * 1.12, k: 1, x: 0, y: 0, z: 0, face: 1, yaw: 0, t: rand(0, 6), moving: false, busy: false, float: 0, ...o, alt: null, altOn: false };
  if (o.alt) { u.alt = LOOK[o.alt](); u.alt.root.visible = false; root.add(u.alt.root); }
  u.sh = new THREE.Mesh(DISC, SHADE); u.sh.rotation.x = -Math.PI / 2;
  return u;
}

// who is in each team
const TEAM = {
  cat: () => [unit('tortie', 0.6)],
  chip: () => [unit('chip', 0.62, { alt: 'wolf' })],
  cats2: () => [unit('kodaCat', 0.58), unit('kaiser', 0.58)],
  marley: () => [unit('marley', 0.68)],
  fish3: () => [unit('magic', 0.62, { float: 0.95 }), unit('jim', 0.5, { float: 1.25 }), unit('neo', 0.5, { float: 0.7 })],
  dogs3: () => [unit('kodaDog', 0.56), unit('roxy', 0.52, { stack: 1 }), unit('jade', 0.48, { stack: 2, alt: 'jadeGem' })],
  sadie: () => [unit('sadie', 0.46)],
  valcore: () => [unit('valcore', 0.85, { alt: 'dragon' })],
  ozzie: () => [unit('ozzie', 0.58)],
  milo: () => [unit('milo', 0.58)],
};

// a little group posed for a portrait, and where to point the camera: { object, at, from }
export function petPose(id) {
  const g = new THREE.Group(), us = (TEAM[id] || TEAM.cat)();
  const spots = { cats2: [[-0.24, 0, -0.16], [0.22, 0, 0.2]], fish3: [[0, 0.42, 0], [-0.3, 0.78, -0.1], [0.3, 0.08, 0.1]], dogs3: [[0, 0, 0], [0, 0.38, 0], [0, 0.73, 0]] }[id] || [[0, 0, 0]];
  us.forEach((u, i) => { u.root.position.set(...spots[i]); u.root.scale.setScalar(u.s); u.root.rotation.y = -0.55; animate(u.m, 0.4, false); g.add(u.root); });
  const [cy, d] = { cats2: [0.2, 2.5], fish3: [0.44, 2.4], dogs3: [0.52, 3.0], valcore: [0.1, 2.1], sadie: [0.14, 1.25], marley: [0.2, 1.9], chip: [0.24, 1.9] }[id] || [0.2, 1.7];
  return { object: g, at: [0.05, cy, 0], from: [0.25 * d, 0.16 * d, 0.95 * d] };
}

// ---------------------------------------------------------------- the pets in play
// `api` is what the game lends us: G, scene, VIEW, damage, isTarget, flash, part, burst, groundRing, dust, sfx
export function initPets(api) {
  const { G, scene, VIEW, damage, isTarget, flash, part, burst, groundRing, dust, sfx } = api;
  let units = [], id = null, ab = null, fx = [];

  const foes = () => G.fighters.filter((f) => f.team === 'enemy' && isTarget(f) && !f.entering);
  const leader = () => G.players.find(isTarget) || G.player;
  const headY = (f) => f.y + 1.85 * (f.scale || 1);
  const zLo = () => G.world.zMin + 0.2, zHi = () => G.world.zMax - 0.2;
  function near(x, z, skip) {
    let best = null, bd = 1e9;
    for (const f of foes()) { if (skip && skip(f)) continue; const d = Math.hypot(f.x - x, (f.z - z) * 1.4); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  // hurt every enemy in a box around a point; `seen` stops the same sweep hitting one enemy twice
  function hitNear(x, z, rx, rz, dmg, o = {}, seen) {
    let n = 0;
    for (const f of foes()) {
      if (seen && seen.has(f)) continue;
      if (Math.abs(f.x - x) > rx + (f.radius || 0.4) || Math.abs(f.z - z) > rz) continue;
      if (seen) seen.add(f);
      if (damage(f, dmg, o.dir || Math.sign(f.x - x) || 1, o)) n++;
    }
    return n;
  }
  const poof = (x, y, z, color = 0xffffff, size = 1.2) => { flash(x, y, z, color, size, { tex: 'soft', life: 0.25, grow: 1.8 }); burst(x, y, z, color, 5, 3, 0.07, true); };
  const swap = (u, on) => { u.altOn = on; u.m.root.visible = !on; u.alt.root.visible = on; };
  // a short-lived mesh of our own (trails, spikes): tick(k, mesh) runs with k going 0 -> 1
  function addFx(mesh, life, tick) { scene.add(mesh); fx.push({ mesh, life, max: life, tick }); }
  const streak = (x, y, z, len, thick, color, life = 0.3) => addFx(B(len, thick, 0.05, color, x, y, z, true), life, (k, m) => { m.scale.y = thick * (1 - k); });
  function run(dur, tick, end) { ab = { t: 0, dur, tick, end }; }
  function stepTo(u, x, z, speed, dt) {
    const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { u.moving = false; return true; }
    const st = Math.min(d, speed * dt);
    u.x += dx / d * st; u.z += dz / d * st; u.moving = true;
    if (Math.abs(dx) > 0.08) u.face = Math.sign(dx);
    return d - st < 0.05;
  }
  const beside = (h, i = 0) => [h.x - h.face * (1.0 + i * 0.65), clamp(h.z + (i ? (i % 2 ? 0.55 : -0.5) : -0.25), zLo(), zHi())];
  const stackY = (n) => units.slice(0, n).reduce((a, q) => a + q.m.top * q.s, 0);

  // ---- the moves, one per pet. Each gets the hero who used their super.
  const MOVES = {
    // Chip swells into a giant wolf and hunts enemies down
    chip(p) {
      const u = units[0], cd = new Map(); let big = false;
      run(4.3, (t, dt) => {
        u.nod = false;
        if (t < 0.5) {
          u.k = 1 + ease(t / 0.5) * 2.3; u.moving = false;
          if (t > 0.25 && !u.altOn) { swap(u, true); flash(u.x, 0.8, u.z, 0xffffff, 3, { tex: 'soft', life: 0.25 }); }
          return;
        }
        if (t > 3.85) {
          if (u.altOn) { swap(u, false); poof(u.x, 0.6, u.z, 0xffffff, 2.2); }
          u.k = 1 + (1 - ease((t - 3.85) / 0.45)) * 2.3; u.moving = false; return;
        }
        if (!big) { big = true; sfx('roar'); G.shake = Math.max(G.shake, 0.35); groundRing(u.x, u.z, 0xffffff, 5, 0.45); dust(u.x, u.z, 8); }
        u.k = 3.3;
        const f = near(u.x, u.z, (q) => (cd.get(q) || 0) > t) || near(u.x, u.z);
        if (f) { if (Math.hypot(f.x - u.x, f.z - u.z) > 0.9) stepTo(u, f.x, f.z, 10.5, dt); else u.moving = false; }
        else stepTo(u, p.x + p.face * 2, p.z, 7, dt);
        if (u.moving && Math.random() < 0.3) dust(u.x - u.face * 0.8, u.z, 1);
        for (const q of foes()) {
          if ((cd.get(q) || 0) > t || Math.abs(q.x - u.x) > 1.5 + (q.radius || 0.4) || Math.abs(q.z - u.z) > 1.1) continue;
          cd.set(q, t + 0.75); u.biteT = t + 0.16;
          damage(q, 11, Math.sign(q.x - u.x) || u.face, { down: true, knock: 6 }); G.shake = Math.max(G.shake, 0.15);
        }
        u.nod = (u.biteT || 0) > t;
      }, () => { if (u.altOn) swap(u, false); u.nod = false; });
    },

    // Koda puts on his cape and bites from on top of a head; Kaiser turns invisible and goes for ankles
    cats2() {
      const [ko, ka] = units;
      ko.m.cape.visible = true; poof(ko.x, 0.4, ko.z, 0xb060ff);
      poof(ka.x, 0.3, ka.z, 0xffffff);
      let kt = null, leap = 0, from = null, tick = 0;
      let at2 = null, show = 0, puff = 0, rest = 0; const bit = new Set();
      run(3.4, (t, dt) => {
        ko.k = ka.k = 1.35;
        // Koda
        if (!kt || !isTarget(kt)) { kt = near(ko.x, ko.z); leap = 0; from = [ko.x, ko.y, ko.z]; }
        if (kt) {
          const hy = headY(kt);
          if (leap < 1) {
            leap = Math.min(1, leap + dt / 0.32);
            ko.x = lerp(from[0], kt.x, leap); ko.z = lerp(from[2], kt.z + 0.05, leap); ko.y = lerp(from[1], hy, leap) + Math.sin(leap * Math.PI) * 1.1;
            ko.face = Math.sign(kt.x - from[0]) || ko.face; ko.moving = true;
            if (leap >= 1) tick = 0;
          } else {
            ko.x = kt.x; ko.z = kt.z + 0.05; ko.y = hy; ko.face = kt.face || 1; ko.moving = false;
            tick -= dt;
            if (tick <= 0) { tick = 0.36; damage(kt, 3, 0.01, {}); flash(kt.x, hy + 0.1, kt.z + 0.2, 0xb060ff, 0.9, { life: 0.14 }); }
          }
          ko.nod = leap >= 1 && tick > 0.2;
        } else { ko.y = Math.max(0, ko.y - dt * 9); ko.moving = false; ko.nod = false; }
        // Kaiser
        show -= dt; puff -= dt;
        ka.root.visible = show > 0;
        rest -= dt;
        if (rest <= 0 && (!at2 || !isTarget(at2))) { at2 = near(ka.x, ka.z, (q) => bit.has(q)); if (!at2 && bit.size) { bit.clear(); at2 = near(ka.x, ka.z); } }
        if (at2 && rest <= 0) {
          if (stepTo(ka, at2.x - (Math.sign(at2.x - ka.x) || 1) * 0.3, at2.z + 0.1, 15, dt) || Math.hypot(at2.x - ka.x, at2.z - ka.z) < 0.6) {
            damage(at2, 6, Math.sign(at2.x - ka.x) || 1, { down: true, knock: 2.5, launch: 4.5 });
            flash(ka.x, 0.3, ka.z + 0.2, 0xffffff, 1.0, { life: 0.16 }); show = 0.3; bit.add(at2); at2 = null; rest = 0.55;      // a breath between bites
          }
        } else ka.moving = false;
        if (show <= 0 && puff <= 0) { puff = 0.07; dust(ka.x, ka.z, 1); }
      }, () => { ko.m.cape.visible = false; ko.nod = false; ko.y = 0; poof(ko.x, 0.4, ko.z, 0xb060ff); ka.root.visible = true; poof(ka.x, 0.3, ka.z, 0xffffff); });
    },

    // Marley swells until she fills half the stage, and bowls over anything that touches her
    marley(p) {
      const u = units[0], cd = new Map(), BIG = 6.5;
      const x0 = u.x, z0 = u.z, cx = clamp(p.x + p.face * 3.4, G.minX + 2.5, G.camX + VIEW - 2.5), cz = -0.9;
      let landed = false;
      run(3.1, (t, dt) => {
        const g = t < 0.7 ? ease(t / 0.7) : t > 2.7 ? 1 - ease((t - 2.7) / 0.4) : 1;
        u.k = 1 + g * (BIG - 1) * (t < 0.9 ? 1 + Math.sin(t * 22) * 0.04 * (1 - t / 0.9) : 1);
        u.x = lerp(x0, cx, Math.min(1, t / 0.5)); u.z = lerp(z0, cz, Math.min(1, t / 0.5)); u.face = p.face; u.moving = false;
        if (!landed && t >= 0.7) { landed = true; sfx('boom'); G.shake = Math.max(G.shake, 0.5); groundRing(cx, 0.4, 0xffffff, 9, 0.5); dust(cx - 3, 1, 5); dust(cx + 3, 1, 5); }
        const half = 0.52 * u.s * u.k;                 // how far she reaches each way
        if (g > 0.3) for (const q of foes()) {
          if ((cd.get(q) || 0) > t || Math.abs(q.x - cx) > half + (q.radius || 0.4)) continue;
          cd.set(q, t + 0.9);
          damage(q, 16, Math.sign(q.x - cx) || 1, { down: true, knock: 8, launch: 6 });
        }
      }, () => { poof(u.x, 0.4, u.z, 0xffffff, 2); });
    },

    // the three fish race across the screen and back, each in a lane of its own
    fish3(p) {
      const dir = p.face, L = G.camX - VIEW - 3, R = G.camX + VIEW + 3, lanes = [0.1, zLo() + 0.8, zHi() - 0.8];
      const cols = [0xff3040, 0x4aa8ff, 0x4aa8ff], seen = units.map(() => [new Set(), new Set()]);
      units.forEach((u) => poof(u.x, u.y, u.z, 0x9fe0ff));
      sfx('splash');
      run(2.5, (t, dt) => {
        units.forEach((u, i) => {
          const t0 = 0.25 + i * 0.12, span = 0.72, t1 = t0 + span + 0.3;       // out, a breath, and back
          const pass = t >= t1 ? 1 : 0, k = pass ? (t - t1) / span : (t - t0) / span;
          u.root.visible = k >= 0 && k <= 1;
          if (!u.root.visible) return;
          const d = pass ? -dir : dir, from = d > 0 ? L : R, to = d > 0 ? R : L, px = u.x;
          u.x = lerp(from, to, k); u.z = lanes[i]; u.y = 0.9; u.face = d; u.yaw = d > 0 ? 0 : Math.PI; u.k = 2.4;
          const step = Math.abs(u.x - px) < 3 ? Math.abs(u.x - px) : 0.6;
          if (i === 0) {                                // Magic leaves a magical red trail
            streak(u.x - d * (0.6 + step / 2), 0.9, u.z, step + 0.3, 0.2, 0xff3040, 0.45);
            if (Math.random() < 0.8) flash(u.x - d * rand(0.4, 1.4), 0.9 + rand(-0.4, 0.4), u.z, Math.random() < 0.5 ? 0xff8090 : 0xffe0a0, rand(0.4, 0.8), { life: 0.35, vy: rand(0.3, 1.2) });
          } else streak(u.x - d * (0.5 + step / 2), 0.9, u.z, step + 0.3, 0.07, cols[i], 0.4);
          hitNear(u.x, u.z, 1.0, 1.15, 8, { dir: d, knock: 3 }, seen[i][pass]);
        });
      }, () => { const h = leader(); units.forEach((u, i) => { [u.x, u.z] = beside(h, i); u.y = u.float; u.root.visible = true; poof(u.x, u.y, u.z, 0x9fe0ff); }); });
    },

    // the three dogs hop off each other and take a spot each near the middle of the stage
    dogs3() {
      const [koda, roxy, jade] = units, cx = G.camX;
      const spots = [[cx + 3.3, 0.9], [cx - 3.3, 0.5], [cx, -1.5]], from = units.map((u) => [u.x, u.y, u.z]);
      let hops = 0, spikeT = 0, whipT = 0, gem = false, back = null;
      const T0 = 0.45, T1 = 3.05;
      run(3.5, (t, dt) => {
        if (t < T0) {                                   // jump down and run out
          const k = t / T0;
          units.forEach((u, i) => { u.k = 1 + k * 0.5; u.x = lerp(from[i][0], spots[i][0], k); u.z = lerp(from[i][2], spots[i][1], k); u.y = lerp(from[i][1], 0, k) + Math.sin(k * Math.PI) * 0.9; u.face = Math.sign(spots[i][0] - from[i][0]) || 1; u.moving = true; });
          return;
        }
        if (t >= T1) {                                  // and back into the stack beside the hero
          if (!back) {
            back = units.map((u) => [u.x, u.z]); koda.spin = undefined; koda.m.rope.visible = false;
            if (gem) { swap(jade, false); poof(jade.x, 0.4, jade.z, 0x4affc0); }
          }
          const h = leader(), [bx, bz] = beside(h), k = Math.min(1, (t - T1) / 0.42);
          units.forEach((u, i) => { u.k = 1.5 - k * 0.5; u.x = lerp(back[i][0], bx, k); u.z = lerp(back[i][1], bz, k); u.y = stackY(i) * k + Math.sin(k * Math.PI) * 0.9; u.face = Math.sign(bx - back[i][0]) || 1; u.moving = true; });
          return;
        }
        const s = t - T0;
        // Roxy jumps up and down; every landing sends sound waves along the ground
        const beat = 0.62, n = Math.floor(s / beat);
        roxy.y = Math.abs(Math.sin((s / beat) * Math.PI)) * 1.3; roxy.moving = false;
        if (n > hops) {
          hops = n; sfx('thunk'); G.shake = Math.max(G.shake, 0.12);
          groundRing(roxy.x, roxy.z, 0xfff2a8, 7, 0.5); groundRing(roxy.x, roxy.z, 0xffffff, 4.5, 0.4); dust(roxy.x, roxy.z, 3);
          hitNear(roxy.x, roxy.z, 3.3, 2.6, 5, { knock: 3 });
        }
        // Jade turns to jade and raises spikes around her
        if (!gem) { gem = true; swap(jade, true); poof(jade.x, 0.4, jade.z, 0x4affc0, 1.6); }
        jade.y = 0; jade.moving = false; spikeT -= dt;
        if (spikeT <= 0) {
          spikeT = 0.75; sfx('break');
          for (let i = 0; i < 7; i++) {
            const a = i * 0.9 + rand(0, 0.5), r = rand(0.9, 2.2), h = rand(0.7, 1.2);
            addFx(P(0, 0.17, h, i % 2 ? 0x2fbf8f : 0x4affc0, jade.x + Math.cos(a) * r, -h, jade.z + Math.sin(a) * r * 0.7, 4, i % 2 === 0), 0.6, (k, m) => { m.position.y = -h / 2 + h * (k < 0.2 ? k / 0.2 : k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1); });
          }
          hitNear(jade.x, jade.z, 2.4, 1.9, 7, { down: true, knock: 3, launch: 6 });
        }
        // Koda whirls round with the tug rope
        koda.m.rope.visible = true; koda.y = 0; koda.moving = true; koda.spin = (koda.spin || 0) + dt * 19; whipT -= dt;
        if (Math.random() < 0.4) dust(koda.x + Math.cos(koda.spin) * 0.9, koda.z + Math.sin(koda.spin) * 0.6, 1);
        if (whipT <= 0) { whipT = 0.45; sfx('swing'); hitNear(koda.x, koda.z, 2.0, 1.6, 5, { knock: 5 }); }
      }, () => { koda.spin = undefined; koda.m.rope.visible = false; if (jade.altOn) swap(jade, false); });
    },

    // Sadie blinks from enemy to enemy
    sadie() {
      const u = units[0]; let n = 0, next = 0.15, last = null;
      run(2.7, (t, dt) => {
        next -= dt; u.moving = false; u.y = Math.max(0, u.y - dt * 4);
        if (next > 0 || n >= 7) return;
        next = 0.32; n++; u.k = 1.5;
        poof(u.x, 0.3, u.z, 0xb060ff, 1.3);
        const fs = foes().filter((q) => q !== last), f = fs.length ? fs[Math.floor(Math.random() * fs.length)] : foes()[0];
        if (f) { const side = Math.random() < 0.5 ? -1 : 1; u.x = f.x + side * 0.7; u.z = clamp(f.z + rand(-0.2, 0.2), zLo(), zHi()); u.face = -side; last = f; }
        else { u.x = G.camX + rand(-VIEW + 1, VIEW - 1); u.z = rand(zLo(), zHi()); }
        u.y = 0.35; sfx('zap');
        poof(u.x, 0.3, u.z, 0xd9a0ff, 1.5); groundRing(u.x, u.z, 0xb060ff, 3, 0.3);
        hitNear(u.x, u.z, 1.6, 1.2, 7, { knock: 4 });
      }, () => { const h = leader(); poof(u.x, 0.3, u.z, 0xb060ff); [u.x, u.z] = beside(h); u.y = 0; poof(u.x, 0.3, u.z, 0xb060ff); });
    },

    // Valcore becomes a real dragon, flies up out of sight and sends a wave of fire across the screen
    valcore() {
      const u = units[0], L = G.camX - VIEW - 1.5, R = G.camX + VIEW + 1.5, seen = new Set();
      const x0 = u.x; let roared = false, lit = false, home = false;
      const T0 = 0.8, T1 = 1.6, T2 = 3.0;
      run(3.6, (t, dt) => {
        u.moving = false;
        if (t < T0) {                                   // the change, where everyone can see it
          u.k = 1 + ease(t / T0) * (u.altOn ? 0.5 : 1.3) + Math.sin(t * 40) * 0.04;
          if (Math.random() < 0.5) flash(u.x + rand(-0.5, 0.5), rand(0.2, 1.2), u.z + 0.2, Math.random() < 0.5 ? 0xff9a2a : 0xffe14a, rand(0.5, 1.0), { life: 0.2 });
          if (t > 0.45 && !u.altOn) { swap(u, true); flash(u.x, 0.7, u.z, 0xffffff, 3.2, { tex: 'soft', life: 0.25 }); groundRing(u.x, u.z, 0xff9a2a, 4, 0.4); }
        } else if (t < T1) {                            // up and away
          if (!roared) { roared = true; sfx('roar'); G.shake = Math.max(G.shake, 0.25); dust(u.x, u.z, 6); }
          const k = (t - T0) / (T1 - T0);
          u.k = 1.5; u.y = k * k * 11; u.x = x0 + u.face * k * 1.5;
        } else if (t < T2) {                            // the fire, left to right
          if (!lit) { lit = true; sfx('fwoosh'); u.root.visible = false; }
          const k = (t - T1) / (T2 - T1), x = lerp(L, R, k);
          for (let i = 0; i < 4; i++) {
            const z = rand(G.world.zMin, G.world.zMax);
            flash(x + rand(-0.5, 0.5), rand(0.3, 2.6), z, Math.random() < 0.4 ? 0xffe14a : 0xff7a1a, rand(1.3, 2.4), { tex: 'soft', life: rand(0.25, 0.45), grow: 1.5, vy: rand(1, 3) });
            part(x + rand(-0.4, 0.4), 0.1, z, Math.random() < 0.5 ? 0xff7a1a : 0xffd23f, rand(-0.5, 1.5), rand(1.5, 4.5), 0, 0.1, 0.55, true, 0.4);
          }
          G.shake = Math.max(G.shake, 0.1);
          for (const q of foes()) if (!seen.has(q) && q.x < x + 0.3) { seen.add(q); if (q.x > L) damage(q, 24, 1, { down: true, knock: 6, launch: 5 }); }
        } else {                                        // and he drops back in as himself
          if (!home) { home = true; swap(u, false); u.root.visible = true; [u.x, u.z] = beside(leader()); u.k = 1; }
          u.y = Math.max(0, 6 * (1 - (t - T2) / 0.45));
          if (u.y === 0 && !u.down) { u.down = true; dust(u.x, u.z, 4); }
        }
      }, () => { if (u.altOn) swap(u, false); u.y = 0; u.down = false; });
    },

    // Ozzie zips about, bouncing from enemy to enemy
    ozzie() {
      const u = units[0]; let tg = null, last = null, bounces = 0, free = 0, vx = (u.face || 1) * 0.8, vz = 0.6;
      const SP = 15;
      sfx('fwoosh');
      run(2.8, (t, dt) => {
        u.moving = true; u.y = 0.5; u.k = 1.6; u.roll = (u.roll || 0) - dt * 22 * (vx >= 0 ? 1 : -1);
        free -= dt;
        if (free <= 0 && (!tg || !isTarget(tg))) tg = near(u.x, u.z, (q) => q === last) || (free <= -0.25 ? near(u.x, u.z) : null);
        if (tg && free <= 0) { const dx = tg.x - u.x, dz = tg.z - u.z, d = Math.hypot(dx, dz) || 1; vx = dx / d; vz = dz / d; }
        const px = u.x, pz = u.z;
        u.x += vx * SP * dt; u.z += vz * SP * dt;
        if (u.x < G.camX - VIEW - 0.5) { u.x = G.camX - VIEW - 0.5; vx = Math.abs(vx); } else if (u.x > G.camX + VIEW + 0.5) { u.x = G.camX + VIEW + 0.5; vx = -Math.abs(vx); }
        if (u.z < zLo()) { u.z = zLo(); vz = Math.abs(vz); } else if (u.z > zHi()) { u.z = zHi(); vz = -Math.abs(vz); }
        if (Math.abs(vx) > 0.1) u.face = Math.sign(vx);
        const len = Math.hypot(u.x - px, u.z - pz);
        const tr = B(len + 0.2, 0.18, 0.05, 0xffb04a, (u.x + px) / 2, 0.5, (u.z + pz) / 2, true); tr.rotation.y = -Math.atan2(u.z - pz, u.x - px);
        addFx(tr, 0.45, (k, m) => { m.scale.y = 0.18 * (1 - k); });
        if (tg && free <= 0 && Math.hypot(tg.x - u.x, tg.z - u.z) < 0.8 + (tg.radius || 0.4)) {
          damage(tg, 7, Math.sign(vx) || 1, { knock: 3 }); sfx('thunk');
          flash(u.x, 0.6, u.z + 0.2, 0xffe14a, 1.3, { life: 0.14 });
          last = tg; tg = null; bounces++; free = 0.12;
          const a = Math.atan2(-vz, -vx) + rand(-0.9, 0.9); vx = Math.cos(a); vz = Math.sin(a);        // ricochet off
          if (bounces >= 10) ab.t = ab.dur;
        }
      }, () => { u.roll = 0; u.y = 0; });
    },

    // Milo jumps onto the hero and purrs their health back
    milo(p) {
      const u = units[0], from = [u.x, u.y, u.z]; let heart = 0, on = false;
      const seat = () => [p.x - p.face * 0.12, p.y + 1.72 * (p.scale || 1), p.z + 0.02];
      run(2.1, (t, dt) => {
        const [sx, sy, sz] = seat();
        if (t < 0.35) { const k = t / 0.35; u.x = lerp(from[0], sx, k); u.z = lerp(from[2], sz, k); u.y = lerp(from[1], sy, k) + Math.sin(k * Math.PI) * 0.8; u.face = Math.sign(sx - from[0]) || 1; u.moving = true; return; }
        if (t > 1.75) { const k = (t - 1.75) / 0.35; u.x = sx - p.face * k * 0.9; u.z = sz; u.y = sy * (1 - k) + Math.sin(k * Math.PI) * 0.4; u.moving = true; return; }
        if (!on) { on = true; sfx('pick'); groundRing(p.x, p.z, 0x7dff6b, 3, 0.5); }
        u.x = sx; u.y = sy; u.z = sz; u.face = p.face; u.moving = false; u.k = 1.25;
        if (isTarget(p)) p.hp = Math.min(p.maxHp, p.hp + (30 / 1.4) * dt);
        heart -= dt;
        if (heart <= 0) { heart = 0.12; part(p.x + rand(-0.5, 0.5), p.y + rand(0.4, 1.6), p.z + 0.3, Math.random() < 0.5 ? 0x7dff6b : 0xff8fb0, 0, rand(1, 2), 0, 0.09, 0.6, true, -0.2); }
      }, () => { u.y = 0; });
    },
  };

  function place(u, dt) {
    if (u.spin !== undefined) u.yaw = u.spin;
    else { const want = u.face > 0 ? 0 : Math.PI; u.yaw += (want - u.yaw) * Math.min(1, dt * 14); }
    u.root.position.set(u.x, u.y, u.z); u.root.rotation.y = u.yaw; u.root.rotation.z = u.roll || 0; u.root.scale.setScalar(u.s * u.k);
    const ss = u.s * u.k * Math.max(0.35, 1 - u.y * 0.1);
    u.sh.visible = u.root.visible && !(u.stack && !u.busy) && u.y < 6;
    u.sh.position.set(u.x + 0.08, 0.035, u.z); u.sh.scale.set(ss * 1.25, ss * 0.6, 1);
    animate(u.altOn ? u.alt : u.m, u.t, u.moving, u.nod);
  }

  return {
    // put the chosen pet into the level, beside the hero
    spawn(petId) {
      units = []; fx = []; ab = null; id = TEAM[petId] ? petId : 'cat';
      const h = leader(); if (!h) return;
      units = TEAM[id]();
      units.forEach((u, i) => { [u.x, u.z] = beside(h, u.stack ? 0 : i); u.y = u.stack ? stackY(u.stack) : u.float; u.face = h.face; scene.add(u.root, u.sh); place(u, 1); });
    },
    // the scene has been cleared: forget everything
    reset() { units = []; fx = []; ab = null; },
    // the hero used their super: the pet does its move (the buff cat has none)
    fire(p) {
      if (ab || !units.length || !MOVES[id]) return false;
      for (const u of units) u.busy = true;
      MOVES[id](p);
      return true;
    },
    busy: () => !!ab,
    units: () => units,
    update(dt) {
      if (!units.length) return;
      const h = leader(); if (!h) return;
      if (ab) {
        ab.t += dt; ab.tick(ab.t, dt);
        if (ab.t >= ab.dur) { const end = ab.end; ab = null; if (end) end(); for (const u of units) { u.busy = false; u.k = 1; u.root.visible = true; } }
      }
      let slot = 0;
      for (const u of units) {
        u.t += dt;
        if (!u.busy) {
          if (u.stack) { const b = units[0]; u.x = b.x; u.z = b.z; u.y = b.y + stackY(u.stack); u.face = b.face; u.moving = false; }
          else {
            const [tx, tz] = beside(h, slot++), dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz);
            if (d > 10) { poof(u.x, 0.3, u.z); u.x = tx; u.z = tz; poof(u.x, 0.3, u.z); }
            else if (d > (u.moving ? 0.12 : 0.5)) stepTo(u, tx, tz, Math.min(9.5, 2.5 + d * 3.2), dt);
            else { u.moving = false; u.face = h.face; }
            const fy = u.float ? u.float + Math.sin(u.t * 2.2) * 0.08 : 0;
            u.y += (fy - u.y) * Math.min(1, dt * 10);
          }
        }
        place(u, dt);
      }
      for (let i = fx.length - 1; i >= 0; i--) {
        const e = fx[i]; e.life -= dt;
        if (e.life <= 0) { scene.remove(e.mesh); fx.splice(i, 1); } else e.tick(1 - e.life / e.max, e.mesh);
      }
    },
  };
}
