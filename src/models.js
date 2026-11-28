// Placeholder low-poly characters in a PS1-era style (tapered prism limbs, faceted shading). Every fighter in the game uses the same rig,
// so real models can replace makeRig() later without touching gameplay code.
import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ICO = new THREE.IcosahedronGeometry(0.5, 0);
const mats = new Map();

export function M(color, glow = false) {
  const key = color + (glow ? 'g' : '');
  let m = mats.get(key);
  if (!m) {
    m = glow ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color, flatShading: true });
    mats.set(key, m);
  }
  return m;
}

export function B(w, h, d, color, x = 0, y = 0, z = 0, glow = false) {
  const m = new THREE.Mesh(BOX, M(color, glow));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  return m;
}

export function Ball(r, color, x = 0, y = 0, z = 0, glow = false) {
  const m = new THREE.Mesh(ICO, M(color, glow));
  m.scale.setScalar(r * 2);
  m.position.set(x, y, z);
  return m;
}

export const WHITE = new THREE.MeshBasicMaterial({ color: 0xffffff });

const geos = new Map();
function cyl(rt, rb, h, seg) {
  const k = `c${rt},${rb},${h},${seg}`;
  if (!geos.has(k)) geos.set(k, new THREE.CylinderGeometry(rt, rb, h, seg));
  return geos.get(k);
}
function sph(r, half) {
  const k = `s${r},${half}`;
  if (!geos.has(k)) geos.set(k, new THREE.SphereGeometry(r, 7, half ? 3 : 5, 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI));
  return geos.get(k);
}
// tapered low-poly prism (the PS1-era limb shape)
export function P(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 6, glow = false) {
  const m = new THREE.Mesh(cyl(rt, rb, h, seg), M(color, glow));
  m.position.set(x, y, z);
  return m;
}
function dome(r, color, x, y, z, half = true, glow = false) {
  const m = new THREE.Mesh(sph(r, half), M(color, glow));
  m.position.set(x, y, z);
  return m;
}

// Model faces +X. Width is along Z. Joints swing by rotating around Z.
// Limbs are two tapered segments each (shoulder/elbow, hip/knee) so fighters can hold a real stance.
export function makeRig(look) {
  const L = { skin: 0xe0a070, shirt: 0x888888, pants: 0x333344, shoes: 0x222222, wide: 1, armLen: 1, fist: 1, legLen: 1, scale: 1, ...look };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hipY = 0.92 * L.legLen, seg = 0.46 * L.legLen;

  const mkLeg = (s) => {
    const hip = new THREE.Group();
    hip.position.set(0, hipY, s * 0.17 * L.wide);
    hip.add(P(0.17, 0.13, seg, L.pants, 0, -seg / 2, 0, 5));
    const knee = new THREE.Group();
    knee.position.y = -seg;
    knee.add(P(0.13, 0.095, seg - 0.06, L.pants, 0, -(seg - 0.06) / 2, 0, 5));
    knee.add(B(0.44, 0.15, 0.26, L.shoes, 0.08, -seg + 0.075, 0));
    hip.add(knee);
    body.add(hip);
    return [hip, knee];
  };
  const [legL, kneeL] = mkLeg(-1), [legR, kneeR] = mkLeg(1);

  const upper = new THREE.Group();
  upper.position.y = hipY;
  body.add(upper);
  const flat = (m) => { m.scale.x = 0.62; m.scale.z = L.wide; return m; };
  upper.add(flat(P(0.3, 0.27, 0.24, L.pants, 0, 0.08, 0)));
  upper.add(flat(P(0.42, 0.3, 0.6, L.shirt, 0, 0.5, 0)));
  upper.add(P(0.09, 0.1, 0.1, L.skin, 0, 0.84, 0));
  // a band wrapped around the tapered chest (belts, stripes, ribs)
  const band = (y, h, c, glow = false) => { const r = (0.3 + ((y - 0.2) / 0.6) * 0.12) * 1.06; upper.add(flat(P(r, r, h, c, 0, y, 0, 6, glow))); };

  const head = new THREE.Group();
  head.position.set(0, 0.84, 0);
  const skull = dome(0.24, L.skin, 0, 0.25, 0, false);
  skull.scale.y = 1.12;
  head.add(skull);
  upper.add(head);

  const mkArm = (s) => {
    const sh = new THREE.Group();
    sh.position.set(0, 0.72, s * (0.4 * L.wide + 0.1));
    const a = new THREE.Group();
    a.scale.y = L.armLen;
    a.add(P(0.13, 0.1, 0.36, L.sleeve ?? L.shirt, 0, -0.18, 0, 5));
    const elbow = new THREE.Group();
    elbow.position.y = -0.36;
    elbow.add(P(0.1, 0.085, 0.32, L.fore ?? L.skin, 0, -0.16, 0, 5));
    elbow.add(Ball(0.15 * L.fist, L.fistColor ?? L.skin, 0, -0.4, 0));
    a.add(elbow);
    sh.add(a);
    upper.add(sh);
    return [sh, elbow];
  };
  const [armL, foreL] = mkArm(-1), [armR, foreR] = mkArm(1);

  const eyes = (c = 0x111111, glow = false) => {
    head.add(B(0.05, 0.07, 0.08, c, 0.215, 0.29, 0.09, glow));
    head.add(B(0.05, 0.07, 0.08, c, 0.215, 0.29, -0.09, glow));
  };
  const visor = (c) => head.add(B(0.08, 0.1, 0.36, c, 0.2, 0.29, 0, true));
  const hair = (c) => head.add(dome(0.255, c, -0.01, 0.29, 0));
  // weapons extend along the forearm so punch animations double as swings
  const blade = (fore, len, c, glow = false, thick = 0.08) => fore.add(B(thick, len, thick, c, 0, -0.49 - len / 2, 0, glow));
  const gun = (fore, c) => { fore.add(B(0.16, 0.5, 0.16, 0x222222, 0, -0.59, 0)); fore.add(B(0.1, 0.12, 0.1, c, 0, -0.88, 0, true)); };
  const snout = (len, c) => { head.add(B(len, 0.2, 0.32, c, 0.18 + len / 2, 0.16, 0)); head.add(B(len * 0.9, 0.05, 0.34, 0xffffff, 0.18 + len / 2, 0.05, 0)); };
  const fin = (c) => upper.add(B(0.34, 0.5, 0.07, c, -0.36, 0.55, 0));

  const GOLD = 0xe0a81c;
  const cape = (c, stripes) => {
    upper.add(B(0.06, 1.15, 0.95, c, -0.31, 0.2, 0));
    if (stripes) stripes.forEach((sc, i) => upper.add(B(0.07, 0.14, 0.97, sc, -0.315, 0.62 - i * 0.28, 0)));
  };
  const pads = (c, size = 0.2) => { for (const z of [-1, 1]) upper.add(Ball(size, c, 0, 0.76, z * (0.4 * L.wide + 0.1))); };
  const shins = (c) => { for (const k of [kneeL, kneeR]) k.add(P(0.145, 0.115, 0.26, c, 0.01, -0.2, 0, 5)); };
  const cuffs = (c) => { for (const f of [foreL, foreR]) f.add(P(0.115, 0.105, 0.14, c, 0, -0.24, 0, 5)); };
  const hood = (c) => { head.add(dome(0.29, c, -0.05, 0.25, 0)); head.add(P(0.29, 0.25, 0.2, c, -0.07, 0.16, 0)); };

  switch (L.kind) {
    case 'fish':
      hair(0x5a5048);
      for (const z of [-0.1, 0.1]) { head.add(Ball(0.085, 0x15161a, 0.19, 0.3, z)); head.add(Ball(0.06, 0x35e8e0, 0.225, 0.3, z, true)); }
      upper.add(B(0.36, 0.18, 0.98, GOLD, 0, 0.76, 0)); pads(GOLD, 0.2);   // gold shoulder armour
      upper.add(B(0.1, 0.3, 0.5, GOLD, 0.24, 0.6, 0));
      upper.add(B(0.06, 0.16, 0.2, 0x35e8e0, 0.3, 0.6, 0, true));       // teal chest triangle
      band(0.24, 0.1, 0x35d8d0); band(0.34, 0.06, GOLD);
      shins(0x35d8d0); cuffs(GOLD);
      break;
    case 'necro':
      hood(L.shirt);
      head.add(P(0.3, 0.3, 0.04, GOLD, -0.03, 0.27, 0));                // gold hood rim
      head.add(B(0.05, 0.1, 0.1, 0x111111, 0.215, 0.3, 0.09));          // skull sockets
      head.add(B(0.05, 0.1, 0.1, 0x111111, 0.215, 0.3, -0.09));
      head.add(B(0.05, 0.05, 0.2, 0x333333, 0.215, 0.14, 0));
      for (const z of [-1, 1]) { upper.add(Ball(0.22, GOLD, 0, 0.78, z * 0.5)); upper.add(P(0.01, 0.07, 0.3, GOLD, -0.05, 0.98, z * 0.62, 4)); }
      band(0.26, 0.1, GOLD); upper.add(B(0.05, 0.5, 0.06, GOLD, 0.25, 0.55, 0.14)); upper.add(B(0.05, 0.5, 0.06, GOLD, 0.25, 0.55, -0.14));
      shins(GOLD);
      for (const f of [foreL, foreR]) for (const z of [-0.12, 0, 0.12]) f.add(P(0.05, 0.005, 0.3, GOLD, 0.05, -0.68, z, 4));   // claws
      blade(foreR, 1.25, 0x6b4a2a);                                     // staff (circled in the design notes)
      foreR.add(Ball(0.15, 0x7dff6b, 0, -1.84, 0, true));
      break;
    case 'train':
      hood(GOLD);
      head.add(B(0.12, 0.2, 0.26, GOLD, 0.2, 0.17, 0));                 // gas mask
      for (const z of [-0.17, 0.17]) head.add(P(0.07, 0.07, 0.1, L.skin, 0.17, 0.14, z));
      eyes(0xffe14a, true);
      pads(GOLD, 0.24);
      band(0.4, 0.08, L.skin); band(0.2, 0.08, L.skin);
      for (const z of [0.3, 0.46]) upper.add(P(0.09, 0.09, 0.9, 0xc9960f, -0.34, 0.85, z, 6));   // double launcher on the back
      upper.add(B(0.2, 0.5, 0.4, 0xc9960f, -0.33, 0.4, 0.38));
      foreL.add(Ball(0.19, 0xd81b78, 0.02, -0.5, 0));                   // grenade
      shins(L.skin);
      break;
    case 'nick':
      head.add(dome(0.28, 0x3a4444, -0.01, 0.26, 0)); head.add(P(0.27, 0.24, 0.16, 0x3a4444, 0, 0.18, 0));
      for (const [z, r] of [[-0.14, -0.5], [0, 0], [0.14, 0.5]]) { const sp = P(0.005, 0.04, 0.34, 0x2a3232, 0, 0.66, z, 4); sp.rotation.x = r; head.add(sp); }
      eyes(0xffe600, true);
      pads(0x4a5a56, 0.26);
      upper.add(B(0.1, 0.3, 0.6, 0x3f8f7f, 0.24, 0.6, 0));              // chest plate
      upper.add(B(0.3, 0.55, 0.6, 0x3a4444, -0.34, 0.45, 0));           // backpack
      for (const z of [-1, 1]) {
        upper.add(B(0.16, 0.16, 0.7, 0x4a5654, -0.2, 0.86, z * (0.5 * L.wide + 0.3)));   // second pair of arms
        upper.add(B(1.0, 0.13, 0.13, 0x2a2f33, 0.2, 0.9, z * (0.5 * L.wide + 0.62)));    // rifles
        upper.add(B(0.1, 0.1, 0.1, 0xffaa22, 0.74, 0.9, z * (0.5 * L.wide + 0.62), true));
        upper.add(B(0.2, 0.5, 0.2, 0x3a4444, -0.38, 0.05, z * 0.26));                    // jets
        upper.add(B(0.15, 0.34, 0.15, 0xffaa22, -0.38, -0.36, z * 0.26, true));
      }
      shins(0x3a4444);
      break;
    case 'motion':
      hood(0xffffff);
      visor(0x22ee33);
      upper.add(B(0.28, 0.5, 0.5, 0xffffff, -0.33, 0.48, 0));           // backpack
      upper.add(B(0.3, 0.12, 0.52, L.shirt, -0.33, 0.5, 0));
      band(0.44, 0.08, 0xffffff); band(0.24, 0.1, 0xffffff);
      pads(0xffffff, 0.18); shins(0xffffff);
      foreR.add(B(0.05, 0.9, 0.2, 0x22ee33, 0.04, -0.94, 0));           // machete
      foreL.add(B(0.14, 0.7, 0.12, 0xffffff, 0.05, -0.55, 0)); foreL.add(B(0.09, 0.4, 0.09, 0x22ee33, 0.05, -1.05, 0));   // rifle
      break;
    case 'yann':
      hood(0x1c1c20);
      head.add(P(0.255, 0.255, 0.05, 0xf0b800, 0.02, 0.4, 0));          // chain around the mask
      head.add(P(0.25, 0.22, 0.05, 0xf0b800, 0.03, 0.12, 0));
      eyes(0x8a2be2, true);
      head.add(B(0.05, 0.05, 0.16, 0xff8a1a, 0.225, 0.17, 0, true));
      upper.add(B(0.08, 0.5, 0.26, 0x8a2be2, 0.25, 0.5, 0));            // purple chest
      band(0.22, 0.07, 0x8a2be2);
      cape(0xf0b800, [0x1c1c20, 0x8a2be2, 0x1c1c20]);
      for (const a of [armL, armR]) a.children[0].add(P(0.135, 0.125, 0.1, 0x8a2be2, 0, -0.14, 0, 5));
      shins(0xf0b800);
      foreL.add(Ball(0.2, 0xb04ae8, 0.03, -0.52, 0, true));                   // gravity ball in the gauntlet
      break;
    case 'biker':
      head.add(dome(0.28, 0x16161a, 0, 0.26, 0));
      head.add(P(0.28, 0.27, 0.1, 0x16161a, 0, 0.22, 0));
      visor(L.gun ? L.gun : 0xff5533);
      if (L.gun) gun(foreR, L.gun);
      break;
    case 'robot':
      visor(0xff2222);
      head.add(B(0.05, 0.3, 0.05, 0x333333, 0, 0.6, 0));
      head.add(Ball(0.06, 0xffcc00, 0, 0.77, 0, true));
      upper.add(B(0.05, 0.16, 0.16, 0x35e0ff, 0.24, 0.55, 0, true));
      if (L.gun) gun(foreR, L.gun);
      break;
    case 'pirate':
      eyes();
      if (L.hat) { head.add(P(0.44, 0.44, 0.07, 0x111111, 0, 0.44, 0, 3)); head.add(P(0.16, 0.24, 0.2, 0x111111, 0, 0.54, 0)); }
      else hair(0xc0392b);
      band(0.24, 0.12, 0x8a1c1c);
      if (L.gun) gun(foreR, L.gun); else blade(foreR, 0.85, 0xd0d6dc);
      break;
    case 'crab':
      head.add(B(0.06, 0.3, 0.06, L.skin, 0.1, 0.56, 0.12));
      head.add(B(0.06, 0.3, 0.06, L.skin, 0.1, 0.56, -0.12));
      head.add(Ball(0.07, 0x111111, 0.1, 0.74, 0.12));
      head.add(Ball(0.07, 0x111111, 0.1, 0.74, -0.12));
      break;
    case 'croc':
      eyes(0xffe600, true);
      snout(0.55, L.skin);
      upper.add(B(0.6, 0.18, 0.2, L.shirt, -0.5, 0.1, 0));              // tail
      upper.add(B(0.05, 0.2, 0.3, 0x99a4ad, 0.25, 0.5, 0));
      break;
    case 'crocboss':
      eyes(0xffe600, true);
      snout(0.6, L.skin);
      head.add(B(0.3, 0.1, 0.3, 0x4a7a2e, -0.02, 0.5, 0));
      upper.add(B(0.08, 0.5, 0.5, 0xd9b84a, 0.25, 0.5, 0));             // belly plates
      for (let i = 0; i < 3; i++) upper.add(B(0.09, 0.03, 0.5, 0x4a7a2e, 0.25, 0.36 + i * 0.15, 0));
      upper.add(B(0.7, 0.2, 0.22, L.skin, -0.55, 0.0, 0));              // tail
      cape(0x1e1e22);
      upper.add(B(1.1, 0.34, 0.34, 0x3a3f45, 0.1, 1.0, -0.62 * L.wide)); // shoulder cannon
      upper.add(B(0.2, 0.3, 0.3, 0xff8a22, 0.72, 1.0, -0.62 * L.wide, true));
      pads(0x4a5056, 0.24); shins(0x4a5056);
      foreR.add(P(0.01, 0.07, 0.3, 0x9aa0a8, 0, -0.62, 0, 4).rotateZ(Math.PI));
      break;
    case 'shark':
      eyes(0xff2222, true);
      snout(0.35, L.skin);
      fin(L.shirt);
      if (L.gun) gun(foreR, L.gun);
      break;
    case 'skeleton':
      eyes();
      for (let i = 0; i < 3; i++) band(0.3 + i * 0.16, 0.05, 0x555048);
      break;
    case 'gorilla':
      eyes(0xff2222, true);
      head.add(dome(0.27, 0x1a1816, -0.02, 0.28, 0));
      head.add(P(0.26, 0.26, 0.06, 0xc9a45c, 0, 0.36, 0));              // gold brow band
      head.add(B(0.2, 0.18, 0.34, 0x6a6068, 0.24, 0.12, 0));            // muzzle
      head.add(B(0.05, 0.08, 0.2, 0xc02020, 0.345, 0.1, 0));
      upper.add(Ball(0.34, 0xc9a45c, 0, 0.8, 0.62 * L.wide));           // gold shoulder
      upper.add(B(0.3, 0.3, 0.3, 0xb8bcc4, -0.1, 0.9, -0.6 * L.wide));
      band(0.5, 0.1, 0xb8bcc4); band(0.22, 0.1, 0xb8bcc4);
      foreR.add(P(0.14, 0.12, 0.3, 0xb8bcc4, 0, -0.18, 0, 5));          // mech arm with claw
      foreR.add(B(0.06, 0.4, 0.18, 0xe8e8e8, 0.08, -0.62, 0));
      gun(foreL, 0xc9a45c);
      kneeR.add(P(0.15, 0.12, 0.34, 0xb8bcc4, 0, -0.18, 0, 5));
      break;
    case 'prober':
      head.add(dome(0.31, 0x1c1c1c, -0.02, 0.3, 0, false));             // big alien head
      for (const z of [-0.11, 0.11]) { head.add(Ball(0.08, 0xff7a2a, 0.22, 0.3, z, true)); head.add(Ball(0.04, 0x111111, 0.28, 0.3, z)); }
      pads(0x1c1c1c, 0.22);
      upper.add(B(0.08, 0.3, 0.5, 0x1c1c1c, 0.24, 0.62, 0));
      band(0.24, 0.07, 0x1c1c1c);
      upper.add(B(0.06, 0.8, 0.7, L.shirt, -0.28, -0.15, 0));           // coat tail
      for (const f of [foreL, foreR]) f.add(Ball(0.2, 0xb01818, 0.03, -0.5, 0));   // red orbs
      foreL.add(B(0.12, 0.2, 0.12, 0xffd23f, 0.03, -0.78, 0, true));
      shins(0x1c1c1c);
      break;
    case 'tribomb':
      head.add(P(0.01, 0.2, 0.3, 0x2e2e36, 0, 0.56, 0, 5));             // pointed crest
      eyes(0xff2222, true);
      head.add(B(0.05, 0.06, 0.24, 0xf2f2f2, 0.225, 0.13, 0));          // grin
      for (const z of [-1, 1]) {                                        // wings
        const w = new THREE.Group();
        w.add(B(0.07, 0.7, 1.3, 0x2e2e36, 0, 0.2, 0.65)); w.add(B(0.07, 0.5, 0.9, 0x40404a, 0, -0.3, 0.6)); w.add(B(0.07, 0.3, 0.6, 0x2e2e36, 0, 0.7, 0.9));
        w.position.set(-0.3, 0.6, z * 0.15); w.rotation.y = z > 0 ? 0.5 : Math.PI - 0.5;
        upper.add(w);
      }
      pads(0x2a2a30, 0.2);
      upper.add(flat(P(0.3, 0.42, 0.3, 0x40404a, 0, -0.05, 0)));        // armour skirt
      gun(foreR, 0xff2222); gun(foreL, 0xff2222);
      break;
    case 'gundarax':
      head.add(dome(0.28, 0xd8303a, -0.01, 0.27, 0));                   // red helmet
      head.add(P(0.275, 0.25, 0.2, 0xd8303a, -0.01, 0.2, 0));
      head.add(B(0.5, 0.2, 0.15, 0xf6f6f6, 0.01, 0.48, 0));             // white stripe over the top
      head.add(B(0.1, 0.09, 0.44, 0x3a5cff, 0.21, 0.31, 0, true));      // blue visor band
      head.add(B(0.1, 0.26, 0.2, 0xf6f6f6, 0.235, 0.13, 0));            // white face plate
      head.add(B(0.06, 0.08, 0.14, 0xf6f6f6, 0.24, -0.02, 0));
      for (const z of [-0.16, 0.16]) head.add(B(0.08, 0.17, 0.1, 0xf2b81c, 0.21, 0.1, z));     // yellow cheek vents
      for (const z of [-0.3, 0.3]) head.add(B(0.04, 0.36, 0.04, 0xc8ccd2, -0.03, 0.42, z));    // silver antennae
      upper.add(B(0.08, 0.5, 0.34, 0x2a4fd8, 0.24, 0.5, 0));            // blue chest with red core
      upper.add(B(0.09, 0.16, 0.12, 0xd02a2a, 0.25, 0.55, 0));
      for (const z of [-0.2, 0.2]) upper.add(B(0.07, 0.62, 0.05, GOLD, 0.26, 0.48, z));   // gold studs down the jacket
      for (const z of [-1, 1]) { upper.add(Ball(0.21, 0xd02a2a, 0, 0.78, z * 0.52)); upper.add(Ball(0.13, 0xf2c81c, 0, 0.9, z * 0.52)); }
      band(0.22, 0.08, GOLD);
      upper.add(B(0.06, 0.6, 0.8, 0xf2f2f2, -0.28, -0.15, 0));          // jacket tail
      shins(0x2a4fd8); cuffs(0xd02a2a);
      for (const k of [legL, legR]) k.add(P(0.175, 0.16, 0.08, 0xd02a2a, 0, -0.2, 0, 5));
      blade(foreR, 0.95, 0x35e0ff, true);
      blade(foreL, 0.95, 0x35e0ff, true);
      break;
    case 'noodle':
      eyes();
      head.add(P(0.27, 0.26, 0.18, 0xf06a10, 0, 0.44, 0));              // orange cap
      head.add(B(0.2, 0.04, 0.34, 0xf06a10, 0.28, 0.37, 0));
      upper.add(B(0.08, 0.6, 0.24, 0xd02020, 0.24, 0.5, 0));            // red shirt under the open jacket
      for (const z of [-0.16, 0.16]) upper.add(B(0.09, 0.66, 0.05, 0xffe9a0, 0.25, 0.48, z));   // studded jacket edges
      upper.add(B(0.06, 0.7, 0.85, L.shirt, -0.28, -0.2, 0));           // long coat
      cuffs(0xffe9a0); band(0.2, 0.07, 0xd02020);
      break;
    case 'evilshark':
      head.add(B(0.3, 0.2, 0.3, 0x6a6470, 0.26, 0.2, 0));               // grey beak
      head.add(B(0.2, 0.08, 0.26, 0x4a4450, 0.3, 0.08, 0));
      eyes(0x7a3fd0, true);
      head.add(P(0.01, 0.07, 0.26, GOLD, -0.02, 0.62, 0, 4));
      for (let i = 0; i < 3; i++) for (const z of [-0.2, 0, 0.2]) upper.add(Ball(0.045, 0xd98a1c, 0.25, 0.36 + i * 0.16, z * L.wide));   // studs
      band(0.2, 0.12, GOLD); pads(GOLD, 0.22); cuffs(GOLD);
      upper.add(flat(P(0.33, 0.46, 0.4, 0xf2f2f2, 0, -0.08, 0)));       // scale skirt
      upper.add(flat(P(0.47, 0.47, 0.05, GOLD, 0, -0.28, 0)));
      upper.add(B(0.5, 0.14, 0.14, 0x5a4a52, -0.5, -0.05, 0));          // tail
      foreR.add(B(0.07, 1.7, 0.07, 0xf2f2f2, 0, -0.5, 0));              // glaive
      foreR.add(B(0.05, 0.5, 0.26, GOLD, 0, -1.5, 0));
      break;
    case 'golddevil':
      head.add(P(0.46, 0.46, 0.07, 0x1e2420, 0, 0.44, 0, 3));           // tricorn
      head.add(P(0.47, 0.47, 0.03, 0xe8c070, 0, 0.47, 0, 3));
      head.add(P(0.16, 0.24, 0.18, 0x1e2420, 0, 0.55, 0));
      head.add(dome(0.26, 0x2a2420, -0.06, 0.2, 0));                    // hair
      head.add(B(0.05, 0.05, 0.3, 0xc0181c, 0.225, 0.3, 0));            // gold devil mask: red eyes and grin
      head.add(B(0.05, 0.05, 0.2, 0xc0181c, 0.225, 0.13, 0));
      for (const z of [-1, 1]) upper.add(B(0.3, 0.08, 0.3, 0xe8c070, 0, 0.82, z * 0.5 * L.wide));   // epaulettes
      upper.add(P(0.22, 0.26, 0.16, 0xc9a45c, 0.02, 0.8, 0));           // scarf
      band(0.22, 0.1, 0x6a2a2a);
      upper.add(B(0.06, 0.9, 0.9, L.shirt, -0.29, -0.1, 0));            // long coat
      upper.add(B(0.07, 0.06, 0.92, 0xe8c070, -0.29, -0.55, 0));
      shins(L.shoes);
      foreR.add(B(0.07, 0.9, 0.07, 0x8a6a4a, 0, -0.7, 0));              // red axe
      foreR.add(B(0.3, 0.3, 0.06, 0xd01c1c, 0.14, -1.05, 0));
      foreL.add(P(0.01, 0.12, 0.26, 0xff2a2a, 0.02, -0.6, 0, 5, true)); // red gem
      break;
    case 'diver':
      head.add(dome(0.33, 0xc8ccd2, 0, 0.26, 0, false));                // silver helmet
      head.add(P(0.14, 0.14, 0.06, GOLD, 0.3, 0.28, 0).rotateZ(Math.PI / 2));
      head.add(Ball(0.09, 0xff2222, 0.33, 0.28, 0, true));              // red lens
      for (const z of [-0.3, 0.3]) head.add(Ball(0.08, GOLD, 0, 0.28, z));
      upper.add(P(0.34, 0.4, 0.14, 0xc8ccd2, 0, 0.8, 0));               // collar
      band(0.22, 0.1, 0x6a3a2a); pads(GOLD, 0.17); cuffs(0xc8ccd2); shins(GOLD);
      upper.add(B(0.05, 0.55, 0.07, 0x8a3a2a, 0.25, 0.5, 0.16)); upper.add(B(0.05, 0.55, 0.07, 0x8a3a2a, 0.25, 0.5, -0.16));
      foreR.add(B(0.06, 1.4, 0.06, 0xc98a4a, 0, -0.5, 0));              // harpoon
      foreR.add(P(0.005, 0.07, 0.3, GOLD, 0, -1.3, 0, 4).rotateZ(Math.PI));
      break;
    default:
      eyes(); hair(0x2a2018);
  }

  root.scale.setScalar(L.scale);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) { o.userData.m = o.material; meshes.push(o); } });
  return { root, body, upper, head, armL, armR, foreL, foreR, legL, legR, kneeL, kneeR, meshes, weapon: !!L.weapon, flashed: false };
}

export function setFlash(rig, on) {
  if (rig.flashed === on) return;
  rig.flashed = on;
  for (const m of rig.meshes) m.material = on ? WHITE : m.userData.m;
}

// name: pose id, t: running clock, p: 0..1 progress through a timed pose
// a = shoulder, e = elbow, l = hip, k = knee (L/R). Default is a bent-knee guard stance.
export function poseRig(r, name, t, p = 0) {
  const { body, upper, head } = r;
  body.rotation.z = 0; head.rotation.z = 0;
  let aL = 0.9, eL = 1.5, aR = 0.45, eR = 1.75, lL = 0.55, kL = -0.75, lR = -0.45, kR = -0.3, y = -0.1, lean = -0.12;
  p = Math.max(0, Math.min(1, p));
  const sw = Math.sin(Math.PI * p);
  switch (name) {
    case 'idle': y += Math.sin(t * 4) * 0.02; eL += Math.sin(t * 4) * 0.06; break;
    case 'walk': {
      const s = Math.sin(t * 11);
      lL = s * 0.7; lR = -s * 0.7; kL = -(0.2 + 0.6 * Math.max(0, -s)); kR = -(0.2 + 0.6 * Math.max(0, s));
      aL = -s * 0.6; aR = s * 0.6; eL = eR = 1.0; y = -0.04 + Math.abs(s) * 0.04; lean = -0.15;
      break;
    }
    case 'air': lL = 0.9; kL = -1.3; lR = 0.2; kR = -1.0; aL = aR = 2.2; eL = eR = 0.4; y = 0; lean = 0; break;
    case 'airkick': lR = 1.4; kR = 0; lL = 0.3; kL = -1.6; aL = 0.3; aR = -0.5; eL = eR = 0.8; y = 0; lean = 0.25; break;
    case 'atk1':
      if (r.weapon) { aR = 2.7 - 2.3 * p; eR = 0.3; } else { aR = 0.5 + sw * 1.05; eR = 1.7 * (1 - sw); }
      lean = -0.12 - 0.2 * sw; break;
    case 'atk2':
      if (r.weapon) { aR = 0.4 + 2.2 * p; eR = 0.3; }
      aL = 0.7 + sw * 0.85; eL = 1.5 * (1 - sw);
      lean = -0.12 - 0.2 * sw; break;
    case 'atk3': lR = sw * 1.5; kR = -(1 - sw) * 1.2; lL = 0.1; kL = -0.3; y = -0.03; lean = 0.3 * sw; aL = 0.3; aR = -0.4; break;
    case 'windup': aR = -1.0; eR = 1.2; aL = 1.0; eL = 1.0; lean = 0.2; break;
    case 'special': aL = aR = 1.5; eL = eR = 0.1; lean = -0.15; break;
    case 'super': aL = aR = 2.9; eL = eR = 0.1; y = -0.1 + 0.12 * sw; lean = 0.05; break;
    case 'hurt': lean = 0.4; head.rotation.z = 0.3; aL = aR = -0.3; eL = eR = 0.6; break;
    case 'down': body.rotation.z = (Math.PI / 2) * p; y = 0.22 * p; aL = aR = 2.6; eL = eR = 0; lL = lR = 0.1; kL = kR = -0.1; lean = 0; break;
    case 'getup': body.rotation.z = (Math.PI / 2) * (1 - p); y = 0.22 * (1 - p) - 0.25 * p; lL = lR = 0.8 * p; kL = kR = -1.5 * p; lean = 0; break;
    case 'charge': {
      const s = Math.sin(t * 22);
      lean = -0.5; aL = aR = -0.8; eL = eR = 0.5; lL = s * 0.9; lR = -s * 0.9; kL = kR = -0.5; y = -0.05;
      break;
    }
    case 'crouch': y = -0.27; lL = lR = 0.8; kL = kR = -1.5; aL = aR = -0.4; eL = eR = 0.6; lean = -0.3; break;
    case 'dance': {
      const s = Math.sin(t * 10);
      aL = 2.2 + s; aR = 2.2 - s; eL = eR = 0.6; y = -0.1 + Math.abs(s) * 0.15; lL = 0.3 + s * 0.4; lR = 0.3 - s * 0.4; kL = kR = -0.6; lean = 0;
      break;
    }
  }
  body.position.y = y; upper.rotation.z = lean;
  r.armL.rotation.z = aL; r.armR.rotation.z = aR; r.foreL.rotation.z = eL; r.foreR.rotation.z = eR;
  r.legL.rotation.z = lL; r.legR.rotation.z = lR; r.kneeL.rotation.z = kL; r.kneeR.rotation.z = kR;
}

export function makeTrain() {
  const g = new THREE.Group();
  g.add(B(2.6, 1.1, 1.3, 0xc0392b, 0, 0.95, 0));
  g.add(B(1.0, 1.0, 1.3, 0x2b4a9c, -0.9, 1.9, 0));
  g.add(B(0.4, 0.8, 0.4, 0x222222, 0.8, 1.9, 0));
  g.add(B(0.4, 0.6, 1.5, 0xf1c40f, 1.5, 0.6, 0));
  g.add(B(0.3, 0.3, 0.3, 0xfff2a8, 1.35, 1.2, 0, true));
  for (const x of [-0.9, 0, 0.9]) for (const z of [-0.7, 0.7]) g.add(B(0.6, 0.6, 0.15, 0x222222, x, 0.3, z));
  return g;
}

// Level 5 final boss vehicle. Nose points toward -X.
export function makeSharkRobot() {
  const g = new THREE.Group();
  const body = 0x5d6c7a, dark = 0x38434d;
  g.add(B(6.5, 2.2, 2.6, body, 0, 0, 0));
  g.add(B(1.6, 1.6, 2.2, body, -4, -0.1, 0));
  g.add(B(1.0, 1.0, 1.6, body, -5.2, -0.2, 0));
  g.add(B(6.4, 0.5, 2.4, 0xdfe6ec, -0.2, -1.1, 0));
  g.add(B(1.6, 1.8, 0.25, dark, 0.4, 1.9, 0));
  g.add(B(1.2, 2.6, 0.25, dark, 3.9, 0.6, 0));
  g.add(B(1.6, 0.25, 2.2, dark, 0.5, -0.4, 2.2));
  g.add(B(1.6, 0.25, 2.2, dark, 0.5, -0.4, -2.2));
  g.add(B(1.4, 0.7, 0.1, 0x7fe0ff, -2.2, 0.6, 1.31, true));
  g.add(B(0.3, 0.3, 0.1, 0xff2222, -4.2, 0.3, 1.12, true));
  g.add(B(1.8, 0.2, 0.1, 0xffffff, -4.3, -0.7, 1.12));
  for (const z of [-1, 1]) {
    g.add(B(1.2, 0.8, 0.8, dark, 2.6, -1.3, z * 1.1));
    g.add(B(0.5, 0.5, 0.5, 0xffaa22, 2.6, -1.85, z * 1.1, true));
    g.add(B(0.9, 0.5, 0.5, 0x2a2f35, -1.5, -1.4, z * 1.0));
  }
  return g;
}
