// Placeholder low-poly box characters. Every fighter in the game uses the same rig,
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

// Model faces +X. Width is along Z. Arms/legs swing by rotating around Z.
export function makeRig(look) {
  const L = { skin: 0xe0a070, shirt: 0x888888, pants: 0x333344, shoes: 0x222222, wide: 1, armLen: 1, fist: 1, legLen: 1, scale: 1, ...look };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hipY = 0.9 * L.legLen;

  const mkLeg = (s) => {
    const p = new THREE.Group();
    p.position.set(0, hipY, s * 0.19 * L.wide);
    p.add(B(0.3, hipY - 0.12, 0.3, L.pants, 0, -(hipY - 0.12) / 2, 0));
    p.add(B(0.46, 0.16, 0.32, L.shoes, 0.07, -hipY + 0.08, 0));
    body.add(p);
    return p;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  const upper = new THREE.Group();
  upper.position.y = hipY;
  body.add(upper);
  const torso = B(0.44, 0.8, 0.74 * L.wide, L.shirt, 0, 0.4, 0);
  upper.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.82, 0);
  head.add(B(0.42, 0.42, 0.42, L.skin, 0, 0.22, 0));
  upper.add(head);

  const mkArm = (s) => {
    const p = new THREE.Group();
    p.position.set(0, 0.72, s * (0.37 * L.wide + 0.14));
    const a = new THREE.Group();
    a.scale.y = L.armLen;
    a.add(B(0.24, 0.62, 0.24, L.sleeve ?? L.shirt, 0, -0.3, 0));
    const f = 0.28 * L.fist;
    a.add(B(f, f, f, L.fistColor ?? L.skin, 0, -0.72, 0));
    p.add(a);
    upper.add(p);
    return p;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  const eyes = (c = 0x111111, glow = false) => {
    head.add(B(0.04, 0.08, 0.09, c, 0.215, 0.27, 0.1, glow));
    head.add(B(0.04, 0.08, 0.09, c, 0.215, 0.27, -0.1, glow));
  };
  const visor = (c) => head.add(B(0.05, 0.1, 0.38, c, 0.215, 0.27, 0, true));
  // weapons extend along the arm so punch animations double as swings
  const blade = (arm, len, c, glow = false, thick = 0.08) => arm.add(B(thick, len, thick, c, 0, -0.85 * L.armLen - len / 2, 0, glow));
  const gun = (arm, c) => { arm.add(B(0.16, 0.5, 0.16, 0x222222, 0, -0.95, 0)); arm.add(B(0.1, 0.12, 0.1, c, 0, -1.24, 0, true)); };
  const snout = (len, c) => { head.add(B(len, 0.2, 0.34, c, 0.2 + len / 2, 0.14, 0)); head.add(B(len * 0.9, 0.05, 0.36, 0xffffff, 0.2 + len / 2, 0.03, 0)); };
  const fin = (c) => upper.add(B(0.34, 0.5, 0.07, c, -0.36, 0.55, 0));

  switch (L.kind) {
    case 'fish':
      eyes();
      head.add(B(0.75, 0.07, 0.07, 0xe8eef2, 0.55, 0.2, 0));            // swordfish bill
      head.add(B(0.3, 0.3, 0.06, L.pants, -0.05, 0.55, 0));             // dorsal fin
      upper.add(B(0.1, 0.45, 0.5, L.pants, -0.3, 0.2, 0));              // tail
      break;
    case 'necro':
      eyes(0x7dff6b, true);
      head.add(B(0.46, 0.5, 0.5, L.pants, -0.06, 0.26, 0));             // hood
      upper.add(B(0.5, 0.5, 0.8, L.shirt, 0, -0.2, 0));                 // robe
      blade(armR, 1.2, 0x6b4a2a);
      armR.add(Ball(0.14, 0x7dff6b, 0, -2.15, 0, true));
      break;
    case 'train':
      eyes();
      head.add(B(0.46, 0.14, 0.46, 0x2b4a9c, 0, 0.48, 0));              // cap
      head.add(B(0.2, 0.05, 0.4, 0x2b4a9c, 0.3, 0.42, 0));
      upper.add(B(0.46, 0.12, 0.76 * L.wide, 0xf1c40f, 0, 0.5, 0));     // stripe
      armR.add(B(0.34, 0.6, 0.34, 0x2a2a2a, 0, -0.62, 0));              // grenade launcher
      break;
    case 'gundarax':
      visor(0x35e0ff);
      head.add(B(0.1, 0.3, 0.06, 0xff7a1a, 0.1, 0.55, 0));
      upper.add(B(0.3, 0.5, 0.5, 0x23282e, -0.33, 0.45, 0));            // backpack
      upper.add(B(0.3, 0.16, 1.2, 0xff7a1a, 0, 0.78, 0));               // shoulders
      blade(armR, 0.95, 0x35e0ff, true);
      blade(armL, 0.95, 0x35e0ff, true);
      break;
    case 'motion':
      eyes();
      head.add(B(0.44, 0.09, 0.44, 0xd81b60, 0, 0.36, 0));              // headband
      upper.add(B(0.46, 0.1, 0.76, 0xd81b60, 0, 0.42, 0));
      upper.add(B(0.05, 0.3, 0.2, 0x35e0ff, 0.22, 0.5, 0, true));       // energy core
      break;
    case 'yarn':
      eyes();
      head.add(B(0.44, 0.16, 0.46, 0x6a3fb5, -0.02, 0.44, 0));          // hair
      head.add(Ball(0.14, 0x6a3fb5, -0.2, 0.52, 0));
      upper.add(B(0.5, 0.14, 0.5, 0xffe066, 0, 0.8, 0));                // scarf
      armL.add(Ball(0.26, 0xff8fd0, 0, -0.74, 0));                      // yarn ball gauntlet
      break;
    case 'biker':
      head.add(B(0.48, 0.3, 0.48, 0x16161a, 0, 0.36, 0));
      visor(L.gun ? L.gun : 0xff5533);
      if (L.gun) gun(armR, L.gun);
      break;
    case 'robot':
      visor(0xff2222);
      head.add(B(0.05, 0.3, 0.05, 0x333333, 0, 0.55, 0));
      head.add(Ball(0.06, 0xffcc00, 0, 0.72, 0, true));
      upper.add(B(0.05, 0.16, 0.16, 0x35e0ff, 0.22, 0.5, 0, true));
      if (L.gun) gun(armR, L.gun);
      break;
    case 'pirate':
      eyes();
      if (L.hat) { head.add(B(0.7, 0.1, 0.7, 0x111111, 0, 0.46, 0)); head.add(B(0.4, 0.2, 0.4, 0x111111, 0, 0.56, 0)); }
      else head.add(B(0.44, 0.14, 0.44, 0xc0392b, 0, 0.4, 0));
      upper.add(B(0.46, 0.12, 0.76, 0x8a1c1c, 0, 0.06, 0));
      if (L.gun) gun(armR, L.gun); else blade(armR, 0.85, 0xd0d6dc);
      break;
    case 'crab':
      head.add(B(0.06, 0.3, 0.06, L.skin, 0.1, 0.52, 0.12));
      head.add(B(0.06, 0.3, 0.06, L.skin, 0.1, 0.52, -0.12));
      head.add(Ball(0.07, 0x111111, 0.1, 0.7, 0.12));
      head.add(Ball(0.07, 0x111111, 0.1, 0.7, -0.12));
      break;
    case 'croc':
      eyes(0xffe600, true);
      snout(0.55, L.skin);
      upper.add(B(0.6, 0.18, 0.2, L.shirt, -0.5, 0.1, 0));              // tail
      upper.add(B(0.05, 0.2, 0.3, 0x99a4ad, 0.22, 0.45, 0));
      break;
    case 'shark':
      eyes(0xff2222, true);
      snout(0.35, L.skin);
      fin(L.shirt);
      if (L.gun) gun(armR, L.gun);
      break;
    case 'skeleton':
      eyes();
      for (let i = 0; i < 3; i++) upper.add(B(0.46, 0.05, 0.5, 0x555048, 0, 0.25 + i * 0.18, 0));
      break;
    case 'gorilla':
      eyes(0xff2222, true);
      head.add(B(0.2, 0.16, 0.36, 0x555a62, 0.26, 0.1, 0));
      upper.add(B(0.05, 0.3, 0.6, 0x35e0ff, 0.22, 0.45, 0, true));
      break;
    case 'tribomb':
      eyes(0xffffff, true);
      for (const [x, y, z] of [[0, 0.62, 0], [0, 0.95, 0.75], [0, 0.95, -0.75]]) {
        const g = x === 0 && z === 0 ? head : upper;
        g.add(Ball(0.26, 0x1a1a1a, x, y, z));
        g.add(B(0.05, 0.16, 0.05, 0xffaa00, x, y + 0.3, z, true));
      }
      break;
    case 'prober':
      head.add(Ball(0.14, 0x66ff99, 0.2, 0.26, 0, true));
      head.add(B(0.04, 0.4, 0.04, 0x222222, 0, 0.6, 0.12));
      head.add(B(0.04, 0.4, 0.04, 0x222222, 0, 0.6, -0.12));
      head.add(Ball(0.06, 0x66ff99, 0, 0.82, 0.12, true));
      head.add(Ball(0.06, 0x66ff99, 0, 0.82, -0.12, true));
      blade(armR, 0.5, 0x66ff99, true, 0.06);
      break;
    case 'nick':
      head.add(B(0.05, 0.1, 0.4, 0x000000, 0.215, 0.27, 0));            // sunglasses
      head.add(B(0.44, 0.1, 0.44, 0x3a2a1a, 0, 0.44, 0));
      upper.add(B(0.05, 0.5, 0.12, 0xc0392b, 0.225, 0.5, 0));           // tie
      upper.add(B(0.05, 0.6, 0.3, 0xffffff, 0.222, 0.48, 0));
      break;
    case 'noodle':
      eyes();
      head.add(B(0.5, 0.12, 0.5, 0xc0392b, 0, 0.46, 0));                // bowl hat
      for (let i = 0; i < 4; i++) upper.add(B(0.48, 0.04, 0.56, 0xb58a1f, 0, 0.12 + i * 0.2, 0));
      break;
    case 'golddevil':
      eyes(0xff2222, true);
      head.add(B(0.08, 0.3, 0.08, 0xfff2a8, 0, 0.56, 0.16));
      head.add(B(0.08, 0.3, 0.08, 0xfff2a8, 0, 0.56, -0.16));
      upper.add(B(0.06, 0.9, 0.95, 0xa01515, -0.26, 0.35, 0));          // cape
      blade(armR, 1.1, 0xfff2a8, false, 0.07);
      break;
    case 'diver':
      head.add(B(0.56, 0.56, 0.56, 0xc9a227, 0, 0.24, 0));              // brass helmet
      head.add(B(0.05, 0.26, 0.3, 0x7fe0ff, 0.285, 0.26, 0, true));
      upper.add(B(0.26, 0.6, 0.3, 0x8a8f96, -0.34, 0.45, 0));           // air tank
      gun(armR, 0xcccccc);
      break;
    case 'evilshark':
      eyes(0xff2222, true);
      snout(0.4, L.skin);
      fin(L.shirt);
      upper.add(B(0.05, 0.6, 0.5, 0xdfe6ec, 0.222, 0.4, 0));            // belly
      upper.add(B(0.26, 0.5, 0.6, 0x8a1c1c, -0.36, 0.3, 0));            // jetpack
      break;
    default:
      eyes();
  }

  root.scale.setScalar(L.scale);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) { o.userData.m = o.material; meshes.push(o); } });
  return { root, body, upper, head, armL, armR, legL, legR, meshes, weapon: !!L.weapon, flashed: false };
}

export function setFlash(rig, on) {
  if (rig.flashed === on) return;
  rig.flashed = on;
  for (const m of rig.meshes) m.material = on ? WHITE : m.userData.m;
}

// name: pose id, t: running clock, p: 0..1 progress through a timed pose
export function poseRig(r, name, t, p = 0) {
  const { body, upper, head, armL, armR, legL, legR } = r;
  body.rotation.z = 0; body.position.y = 0; upper.rotation.z = 0; head.rotation.z = 0;
  let aL = 0.5, aR = 0.8, lL = 0, lR = 0;
  p = Math.max(0, Math.min(1, p));
  const sw = Math.sin(Math.PI * p);
  switch (name) {
    case 'idle': body.position.y = Math.sin(t * 4) * 0.02; break;
    case 'walk': {
      const s = Math.sin(t * 11);
      lL = s * 0.7; lR = -s * 0.7; aL = 0.4 - s * 0.5; aR = 0.4 + s * 0.5; body.position.y = Math.abs(s) * 0.04;
      break;
    }
    case 'air': lL = 0.7; lR = -0.4; aL = 2.4; aR = 2.4; break;
    case 'airkick': lR = 1.4; lL = -0.5; aL = 0.3; aR = -0.4; upper.rotation.z = 0.25; break;
    case 'atk1':
      if (r.weapon) aR = 2.7 - 2.3 * p; else aR = 0.6 + sw;
      upper.rotation.z = -0.15 * sw; break;
    case 'atk2':
      if (r.weapon) { aR = 0.4 + 2.2 * p; aL = 0.6 + sw; } else aL = 0.6 + sw;
      upper.rotation.z = -0.15 * sw; break;
    case 'atk3': lR = sw * 1.5; upper.rotation.z = 0.3 * sw; aL = 0.2; aR = -0.3; break;
    case 'windup': aR = -1.1; aL = 0.9; upper.rotation.z = 0.2; break;
    case 'special': aL = 1.5; aR = 1.5; upper.rotation.z = -0.1; break;
    case 'super': aL = 2.9; aR = 2.9; body.position.y = 0.1 * sw; break;
    case 'hurt': upper.rotation.z = 0.4; head.rotation.z = 0.3; aL = -0.3; aR = -0.3; break;
    case 'down': body.rotation.z = (Math.PI / 2) * p; body.position.y = 0.22 * p; aL = 2.6; aR = 2.6; break;
    case 'getup': body.rotation.z = (Math.PI / 2) * (1 - p); body.position.y = 0.22 * (1 - p); break;
    case 'charge': {
      const s = Math.sin(t * 22);
      upper.rotation.z = -0.5; aL = -0.8; aR = -0.8; lL = s * 0.9; lR = -s * 0.9;
      break;
    }
    case 'crouch': body.position.y = -0.2; lL = 0.6; lR = 0.6; aL = -0.4; aR = -0.4; break;
    case 'dance': {
      const s = Math.sin(t * 10);
      aL = 2.2 + s; aR = 2.2 - s; body.position.y = Math.abs(s) * 0.15; lL = s * 0.4; lR = -s * 0.4;
      break;
    }
  }
  armL.rotation.z = aL; armR.rotation.z = aR; legL.rotation.z = lL; legR.rotation.z = lR;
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
