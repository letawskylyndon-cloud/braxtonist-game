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

  switch (L.kind) {
    case 'fish':
      eyes();
      head.add(B(0.75, 0.07, 0.07, 0xe8eef2, 0.55, 0.22, 0));           // swordfish bill
      head.add(B(0.3, 0.3, 0.06, L.pants, -0.05, 0.6, 0));              // dorsal fin
      upper.add(B(0.1, 0.45, 0.5, L.pants, -0.3, 0.2, 0));              // tail
      break;
    case 'necro':
      eyes(0x7dff6b, true);
      head.add(dome(0.3, L.pants, -0.06, 0.24, 0));                     // hood
      head.add(P(0.3, 0.26, 0.2, L.pants, -0.08, 0.16, 0));
      upper.add(flat(P(0.3, 0.42, 0.55, L.shirt, 0, -0.1, 0)));         // robe
      blade(foreR, 1.2, 0x6b4a2a);
      foreR.add(Ball(0.14, 0x7dff6b, 0, -1.78, 0, true));
      break;
    case 'train':
      eyes();
      head.add(P(0.26, 0.26, 0.14, 0x2b4a9c, 0, 0.5, 0));               // cap
      head.add(B(0.22, 0.04, 0.36, 0x2b4a9c, 0.3, 0.45, 0));
      band(0.5, 0.12, 0xf1c40f);
      foreR.add(B(0.34, 0.6, 0.34, 0x2a2a2a, 0, -0.26, 0));             // grenade launcher
      break;
    case 'gundarax':
      visor(0x35e0ff);
      head.add(dome(0.27, L.shirt, -0.02, 0.27, 0));
      head.add(B(0.1, 0.3, 0.06, 0xff7a1a, 0.1, 0.62, 0));
      upper.add(B(0.3, 0.5, 0.5, 0x23282e, -0.33, 0.45, 0));            // backpack
      upper.add(B(0.3, 0.16, 1.2, 0xff7a1a, 0, 0.78, 0));               // shoulders
      blade(foreR, 0.95, 0x35e0ff, true);
      blade(foreL, 0.95, 0x35e0ff, true);
      break;
    case 'motion':
      eyes(); hair(0x5a3a1a);
      head.add(P(0.25, 0.25, 0.08, 0xd81b60, 0, 0.36, 0));              // headband
      band(0.42, 0.1, 0xd81b60);
      upper.add(B(0.05, 0.26, 0.2, 0x35e0ff, 0.24, 0.55, 0, true));     // energy core
      break;
    case 'yarn':
      eyes(); hair(0x6a3fb5);
      head.add(Ball(0.14, 0x6a3fb5, -0.22, 0.5, 0));
      upper.add(P(0.2, 0.24, 0.14, 0xffe066, 0, 0.82, 0));              // scarf
      foreL.add(Ball(0.26, 0xff8fd0, 0, -0.4, 0));                      // yarn ball gauntlet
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
      head.add(B(0.2, 0.16, 0.34, 0x555a62, 0.24, 0.12, 0));
      upper.add(B(0.05, 0.3, 0.6, 0x35e0ff, 0.25, 0.5, 0, true));
      break;
    case 'tribomb':
      eyes(0xffffff, true);
      for (const [g, y, z] of [[head, 0.62, 0], [upper, 0.95, 0.75], [upper, 0.95, -0.75]]) {
        g.add(Ball(0.26, 0x1a1a1a, 0, y, z));
        g.add(B(0.05, 0.16, 0.05, 0xffaa00, 0, y + 0.3, z, true));
      }
      break;
    case 'prober':
      head.add(Ball(0.14, 0x66ff99, 0.2, 0.28, 0, true));
      head.add(B(0.04, 0.4, 0.04, 0x222222, 0, 0.64, 0.12));
      head.add(B(0.04, 0.4, 0.04, 0x222222, 0, 0.64, -0.12));
      head.add(Ball(0.06, 0x66ff99, 0, 0.86, 0.12, true));
      head.add(Ball(0.06, 0x66ff99, 0, 0.86, -0.12, true));
      blade(foreR, 0.5, 0x66ff99, true, 0.06);
      break;
    case 'nick':
      head.add(B(0.07, 0.09, 0.38, 0x000000, 0.2, 0.29, 0));            // sunglasses
      hair(0x3a2a1a);
      upper.add(B(0.05, 0.5, 0.3, 0xffffff, 0.235, 0.52, 0));
      upper.add(B(0.05, 0.46, 0.1, 0xc0392b, 0.245, 0.52, 0));          // tie
      break;
    case 'noodle':
      eyes();
      head.add(P(0.2, 0.32, 0.16, 0xc0392b, 0, 0.5, 0));                // bowl hat
      for (let i = 0; i < 4; i++) band(0.25 + i * 0.15, 0.04, 0xb58a1f);
      break;
    case 'golddevil':
      eyes(0xff2222, true);
      head.add(P(0.01, 0.05, 0.3, 0xfff2a8, 0, 0.62, 0.16, 4));
      head.add(P(0.01, 0.05, 0.3, 0xfff2a8, 0, 0.62, -0.16, 4));
      upper.add(B(0.06, 0.9, 0.95, 0xa01515, -0.28, 0.35, 0));          // cape
      blade(foreR, 1.1, 0xfff2a8, false, 0.07);
      break;
    case 'diver':
      head.add(dome(0.33, 0xc9a227, 0, 0.26, 0, false));                // brass helmet
      head.add(B(0.05, 0.24, 0.28, 0x7fe0ff, 0.31, 0.28, 0, true));
      upper.add(B(0.26, 0.6, 0.3, 0x8a8f96, -0.34, 0.45, 0));           // air tank
      gun(foreR, 0xcccccc);
      break;
    case 'evilshark':
      eyes(0xff2222, true);
      snout(0.4, L.skin);
      fin(L.shirt);
      upper.add(B(0.05, 0.5, 0.44, 0xdfe6ec, 0.245, 0.45, 0));          // belly
      upper.add(B(0.26, 0.5, 0.6, 0x8a1c1c, -0.36, 0.3, 0));            // jetpack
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
