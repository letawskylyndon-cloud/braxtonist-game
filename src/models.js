// Low-poly characters in a polished PS1-to-PS2 style. Every fighter uses the same jointed rig. Parts are built from simple
// shapes, then baked into one mesh per bone (vertex colours plus an optional painted texture atlas) with a dark outline shell.
import * as THREE from 'three';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const ICO = new THREE.IcosahedronGeometry(0.5, 1);
const mats = new Map();

export function M(color, glow = false) {
  const key = color + (glow ? 'g' : '');
  let m = mats.get(key);
  if (!m) {
    m = glow ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color });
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
  const n = seg >= 5 ? 8 : seg;                    // round limbs get 8 sides; 3 and 4 stay as prisms and spikes
  const k = `c${rt},${rb},${h},${n}`;
  if (!geos.has(k)) geos.set(k, new THREE.CylinderGeometry(rt, rb, h, n));
  return geos.get(k);
}
function sph(r, half) {
  const k = `s${r},${half}`;
  if (!geos.has(k)) geos.set(k, new THREE.SphereGeometry(r, 10, half ? 4 : 7, 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI));
  return geos.get(k);
}
// tapered low-poly limb segment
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

// ---------------------------------------------------------------- baking: many parts -> one mesh per bone
const LIT = new THREE.MeshLambertMaterial({ vertexColors: true });
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });
// dark outline: the same geometry drawn inside-out and pushed slightly outwards
const OUTLINE = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { w: { value: 0.026 } },
  vertexShader: 'attribute vec3 odir; uniform float w; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + odir * w, 1.0); }',
  fragmentShader: 'void main() { gl_FragColor = vec4(0.03, 0.02, 0.05, 1.0); }',
});
const BONES = ['body', 'upper', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'kneeL', 'kneeR'];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Vector3(), _nm = new THREE.Matrix3();

function mergeParts(parts) {
  const pos = [], nor = [], uv = [], col = [], od = [];
  for (const [mesh, m] of parts) {
    const g = mesh.geometry, PA = g.attributes.position, NA = g.attributes.normal, UA = g.attributes.uv, I = g.index;
    if (!g.boundingBox) g.computeBoundingBox();
    g.boundingBox.getCenter(_c).applyMatrix4(m);
    const cx = _c.x, cy = _c.y, cz = _c.z;
    _nm.getNormalMatrix(m);
    const c = mesh.material.color, tex = mesh.userData.tex, cap = mesh.userData.cap || c;
    const isCyl = g.type === 'CylinderGeometry';
    const n = I ? I.count : PA.count;
    for (let i = 0; i < n; i++) {
      const k = I ? I.getX(i) : i;
      _v.fromBufferAttribute(PA, k).applyMatrix4(m);
      pos.push(_v.x, _v.y, _v.z);
      _v.set(_v.x - cx, _v.y - cy, _v.z - cz).normalize();
      od.push(_v.x, _v.y, _v.z);
      const flatCap = isCyl && Math.abs(NA.getY(k)) > 0.99;
      _n.fromBufferAttribute(NA, k).applyMatrix3(_nm).normalize();
      nor.push(_n.x, _n.y, _n.z);
      if (tex && !flatCap) { uv.push(tex[0] + UA.getX(k) * (tex[2] - tex[0]), tex[1] + UA.getY(k) * (tex[3] - tex[1])); col.push(1, 1, 1); }
      else { uv.push(0.985, 0.015); const cc = tex ? cap : c; col.push(cc.r, cc.g, cc.b); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('odir', new THREE.Float32BufferAttribute(od, 3));
  return geo;
}

function bake(bones, litMat) {
  const set = new Set(bones);
  for (const bone of bones) {
    const lit = [], glow = [], kill = [];
    const walk = (o, mat) => {
      for (const c of o.children) {
        if (set.has(c)) continue;
        c.updateMatrix();
        const m = new THREE.Matrix4().multiplyMatrices(mat, c.matrix);
        if (c.isMesh && !c.userData.keep) { (c.material.isMeshBasicMaterial ? glow : lit).push([c, m]); kill.push(c); }
        walk(c, m);
      }
    };
    walk(bone, new THREE.Matrix4());
    for (const c of kill) c.parent.remove(c);
    if (lit.length) {
      const g = mergeParts(lit);
      const mesh = new THREE.Mesh(g, litMat);
      mesh.castShadow = true;
      bone.add(mesh);
      const shell = new THREE.Mesh(g, OUTLINE);
      shell.userData.outline = true;
      bone.add(shell);
    }
    if (glow.length) bone.add(new THREE.Mesh(mergeParts(glow), GLOW));
  }
}

// ---------------------------------------------------------------- painted texture atlases (128 x 128, one per character)
const atlases = new Map();
function atlas(kind) {
  if (atlases.has(kind)) return atlases.get(kind);
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  const rects = PAINT[kind](g);
  g.fillStyle = '#fff'; g.fillRect(S - 4, 0, 4, S); g.fillRect(S - 4, S - 4, 4, 4);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  const rect = {};
  for (const [name, [x, y, w, h]] of Object.entries(rects)) rect[name] = [(x + 0.5) / S, 1 - (y + h - 0.5) / S, (x + w - 0.5) / S, 1 - (y + 0.5) / S];
  const a = { rect, mat: new THREE.MeshLambertMaterial({ vertexColors: true, map: t }) };
  atlases.set(kind, a);
  return a;
}

const PAINT = {
  // The Fish: face, chest armour, belt, ribbed arms, gauntlets, shin guards and thigh panels
  fish(g) {
    const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const poly = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
    const SKIN = '#d9a070', HAIR = '#5a5048', BLK = '#22242a', LINE = '#3d414c', GOLD = '#e0a81c', GOLD2 = '#a87a10', TEAL = '#35d8d0', TEAL2 = '#1f9a96';
    // face: wraps the whole head, the front is the middle column
    R(SKIN, 0, 0, 64, 64); R('#c98f60', 0, 46, 64, 18);
    R(HAIR, 0, 0, 64, 15); R(HAIR, 0, 0, 7, 40); R(HAIR, 57, 0, 7, 40); R('#4a423c', 0, 0, 64, 3);                // hair on top and at the back
    for (const x of [16, 48]) { R(HAIR, x - 5, 15, 6, 12); R('#c98f60', x - 1, 26, 5, 8); R('#a8734a', x, 28, 2, 4); R('#c98f60', x - 9, 40, 20, 2); }   // sideburns, ears, jaw line
    R('#e39a80', 22, 37, 4, 2); R('#e39a80', 38, 37, 4, 2);                       // cheeks
    R('#5a2a1a', 25, 40, 14, 6); R('#ffffff', 26, 41, 12, 3); R('#b8553f', 27, 44, 10, 1);   // grin
    R('#5a2a1a', 24, 39, 2, 2); R('#5a2a1a', 38, 39, 2, 2); R('#c98f60', 30, 50, 4, 1);
    // chest: black suit, gold collar and V, teal side panels, panel lines
    R(BLK, 64, 0, 60, 64);
    R(GOLD, 64, 0, 60, 7); R(GOLD2, 64, 7, 60, 1);
    poly(GOLD, [[68, 7], [92, 7], [80, 30]]); poly(BLK, [[72, 7], [88, 7], [80, 23]]); poly(TEAL, [[74, 9], [86, 9], [80, 21]]);
    for (const x of [64, 92, 119]) { R(TEAL, x, 22, x === 92 ? 9 : 5, 26); R(GOLD, x, 20, x === 92 ? 9 : 5, 2); R(GOLD, x, 48, x === 92 ? 9 : 5, 2); }
    R(LINE, 71, 36, 18, 1); R(LINE, 80, 32, 1, 20); R(LINE, 71, 44, 18, 1);
    R(GOLD, 70, 53, 20, 6); R(GOLD2, 70, 58, 20, 1); R(BLK, 78, 54, 4, 4);
    R(GOLD, 109, 8, 5, 46); R(GOLD2, 111, 8, 1, 46); R(LINE, 100, 30, 9, 1); R(LINE, 114, 30, 6, 1);
    // belt: teal squares between gold rails, black buckle at the front
    R('#15161a', 0, 64, 64, 16); R(GOLD, 0, 64, 64, 2); R(GOLD, 0, 78, 64, 2);
    for (let x = 1; x < 64; x += 8) R(TEAL, x, 68, 6, 8);
    R('#15161a', 12, 66, 8, 12); R(GOLD, 13, 67, 6, 1); R(GOLD, 13, 76, 6, 1);
    // ribbed upper arm
    R(BLK, 0, 80, 32, 48); for (let y = 84; y < 120; y += 7) R(LINE, 0, y, 32, 3); R(GOLD, 0, 122, 32, 3);
    // gauntlet
    R(TEAL, 32, 80, 32, 48); R(TEAL2, 32, 96, 32, 2); R(TEAL2, 32, 106, 32, 2); R(GOLD, 32, 80, 32, 6); R(GOLD, 32, 120, 32, 8); R(GOLD2, 32, 86, 32, 1);
    // shin guard: teal front, black back, gold edging
    R(BLK, 64, 64, 32, 64); R(TEAL, 64, 64, 17, 64); R(GOLD, 64, 64, 17, 5); R(GOLD, 80, 64, 2, 64); R(GOLD, 64, 64, 1, 64);
    poly(BLK, [[64, 76], [72, 86], [80, 76], [80, 70], [72, 80], [64, 70]]); R(TEAL2, 64, 110, 17, 2); R(GOLD, 64, 122, 17, 6);
    // thigh: black with a teal chevron edged in gold
    R(BLK, 96, 64, 28, 64);
    poly(GOLD, [[96, 84], [110, 72], [124, 84], [124, 98], [110, 86], [96, 98]]); poly(TEAL, [[96, 87], [110, 75], [124, 87], [124, 95], [110, 83], [96, 95]]);
    R(LINE, 96, 108, 28, 1); R(GOLD2, 96, 64, 28, 2);
    return { face: [0, 0, 64, 64], chest: [64, 0, 60, 64], belt: [0, 64, 64, 16], rib: [0, 80, 32, 48], gaunt: [32, 80, 32, 48], shin: [64, 64, 32, 64], thigh: [96, 64, 28, 64] };
  },
};

// Model faces +X. Width is along Z. Joints swing by rotating around Z.
// Limbs are two tapered segments each (shoulder/elbow, hip/knee) so fighters can hold a real stance.
const templates = new Map();
const STYLES = { fish: 'fish' };

export function makeRig(look) {
  const key = JSON.stringify(look);
  if (!templates.has(key)) templates.set(key, buildRig(look));
  const root = templates.get(key).clone(true);
  const rig = { root, weapon: !!look.weapon, style: STYLES[look.kind] || null, flashed: false, meshes: [], pulse: [] };
  for (const n of BONES) rig[n] = root.getObjectByName(n);
  root.traverse((o) => {
    if (!o.isMesh || o.userData.outline) return;
    if (o.userData.pulse) { o.material = o.material.clone(); rig.pulse.push({ mat: o.material, base: o.material.color.clone() }); }
    o.userData.m = o.material;
    rig.meshes.push(o);
  });
  return rig;
}

function buildRig(look) {
  const L = { skin: 0xe0a070, shirt: 0x888888, pants: 0x333344, shoes: 0x222222, wide: 1, armLen: 1, fist: 1, legLen: 1, scale: 1, ...look };
  const grp = (name) => { const g = new THREE.Group(); g.name = name; return g; };
  const root = new THREE.Group();
  const body = grp('body');
  root.add(body);
  const hipY = 0.92 * L.legLen, seg = 0.46 * L.legLen;
  let litMat = LIT;
  const thighs = [], shinParts = [], upperArms = [], foreParts = [];

  const mkLeg = (s, n) => {
    const hip = grp('leg' + n);
    hip.position.set(0, hipY, s * 0.17 * L.wide);
    thighs.push(P(0.17, 0.135, seg, L.pants, 0, -seg / 2, 0, 8));
    hip.add(thighs.at(-1));
    const knee = grp('knee' + n);
    knee.position.y = -seg;
    knee.add(Ball(0.128, L.pants));
    shinParts.push(P(0.135, 0.1, seg - 0.06, L.pants, 0, -(seg - 0.06) / 2, 0, 8));
    knee.add(shinParts.at(-1));
    knee.add(B(0.44, 0.12, 0.26, L.shoes, 0.08, -seg + 0.09, 0));
    knee.add(B(0.46, 0.04, 0.28, 0x121216, 0.08, -seg + 0.02, 0));
    hip.add(knee);
    body.add(hip);
    return [hip, knee];
  };
  const [legL, kneeL] = mkLeg(-1, 'L'), [legR, kneeR] = mkLeg(1, 'R');

  const upper = grp('upper');
  upper.position.y = hipY;
  body.add(upper);
  const flat = (m) => { m.scale.x = 0.62; m.scale.z = L.wide; return m; };
  upper.add(flat(P(0.3, 0.27, 0.24, L.pants, 0, 0.08, 0)));
  const chest = flat(P(0.42, 0.3, 0.6, L.shirt, 0, 0.5, 0));
  upper.add(chest);
  upper.add(P(0.09, 0.1, 0.1, L.skin, 0, 0.84, 0));
  // a band wrapped around the tapered chest (belts, stripes, ribs)
  const band = (y, h, c, glow = false) => { const r = (0.3 + ((y - 0.2) / 0.6) * 0.12) * 1.06; upper.add(flat(P(r, r, h, c, 0, y, 0, 6, glow))); };

  const head = grp('head');
  head.position.set(0, 0.84, 0);
  const skull = dome(0.24, L.skin, 0, 0.25, 0, false);
  skull.scale.y = 1.12;
  head.add(skull);
  upper.add(head);

  const mkArm = (s, n) => {
    const sh = grp('arm' + n);
    sh.position.set(0, 0.72, s * (0.4 * L.wide + 0.1));
    const a = new THREE.Group();
    a.scale.y = L.armLen;
    a.add(Ball(0.138, L.sleeve ?? L.shirt));
    upperArms.push(P(0.13, 0.1, 0.36, L.sleeve ?? L.shirt, 0, -0.18, 0, 8));
    a.add(upperArms.at(-1));
    const elbow = grp('fore' + n);
    elbow.position.y = -0.36;
    elbow.add(Ball(0.104, L.fore ?? L.skin));
    foreParts.push(P(0.1, 0.085, 0.32, L.fore ?? L.skin, 0, -0.16, 0, 8));
    elbow.add(foreParts.at(-1));
    elbow.add(Ball(0.15 * L.fist, L.fistColor ?? L.skin, 0, -0.4, 0));
    a.add(elbow);
    sh.add(a);
    upper.add(sh);
    return [sh, elbow];
  };
  const [armL, foreL] = mkArm(-1, 'L'), [armR, foreR] = mkArm(1, 'R');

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
    case 'fish': {
      // Built to the full standard: painted textures, layered gold armour, glowing goggles and chest triangle.
      const TEAL = 0x35d8d0, LENS = 0x5ff5ee, BLK = 0x1c1d22, DARK = 0x15161a, HAIR = 0x5a5048;
      const A = atlas('fish');
      litMat = A.mat;
      const tx = (m, r, cap) => { m.userData.tex = A.rect[r]; if (cap !== undefined) m.userData.cap = new THREE.Color(cap); return m; };
      const live = (m, c) => { m.material = new THREE.MeshBasicMaterial({ color: c }); m.userData.keep = true; m.userData.pulse = true; return m; };
      tx(skull, 'face'); tx(chest, 'chest', BLK);
      thighs.forEach((m) => tx(m, 'thigh', BLK)); shinParts.forEach((m) => tx(m, 'shin', BLK));
      upperArms.forEach((m) => tx(m, 'rib', BLK)); foreParts.forEach((m) => tx(m, 'gaunt', TEAL));
      // head: swept-back hair, ears, nose, goggles
      head.add(dome(0.257, HAIR, -0.015, 0.3, 0));
      for (const z of [-0.11, 0, 0.11]) { const h = B(0.36, 0.09, 0.1, HAIR, -0.07, 0.53 - Math.abs(z) * 0.5, z); h.rotation.z = 0.3; head.add(h); }
      head.add(B(0.07, 0.08, 0.06, L.skin, 0.245, 0.2, 0));
      for (const z of [-0.24, 0.24]) head.add(B(0.07, 0.1, 0.04, L.skin, 0, 0.26, z));
      head.add(P(0.25, 0.25, 0.07, DARK, 0, 0.31, 0, 8));                           // goggle strap
      head.add(B(0.05, 0.03, 0.1, DARK, 0.225, 0.31, 0));
      for (const z of [-0.105, 0.105]) {
        head.add(P(0.092, 0.092, 0.09, DARK, 0.2, 0.31, z, 8).rotateZ(Math.PI / 2));
        head.add(live(P(0.066, 0.066, 0.03, LENS, 0.243, 0.31, z, 8, true).rotateZ(Math.PI / 2), LENS));
      }
      // torso: gold collar, V plates, layered shoulder armour, glowing chest triangle, belt
      upper.add(P(0.14, 0.17, 0.1, GOLD, 0, 0.83, 0, 8));
      for (const s of [-1, 1]) {
        const v = B(0.1, 0.34, 0.16, GOLD, 0.2, 0.67, s * 0.12); v.rotation.x = s * 0.5; upper.add(v);
        const p1 = B(0.42, 0.1, 0.42, GOLD, 0, 0.86, s * 0.5); p1.rotation.x = s * 0.35; upper.add(p1);
        const p2 = B(0.36, 0.08, 0.3, GOLD, 0, 0.75, s * 0.67); p2.rotation.x = s * 0.75; upper.add(p2);
        const inset = B(0.22, 0.03, 0.24, TEAL, 0.02, 0.915, s * 0.5); inset.rotation.x = s * 0.35; upper.add(inset);
        const rim = B(0.44, 0.04, 0.06, 0xa87a10, 0, 0.8, s * 0.7); rim.rotation.x = s * 0.35; upper.add(rim);
      }
      upper.add(live(P(0.15, 0.15, 0.05, LENS, 0.262, 0.57, 0, 3, true).rotateZ(Math.PI / 2).rotateY(-Math.PI / 2), LENS));
      upper.add(tx(flat(P(0.318, 0.3, 0.11, 0xffffff, 0, 0.19, 0, 8)), 'belt', GOLD));
      // arms: gold bands, dark fins and knuckle plates on the gauntlets
      for (const f of [foreL, foreR]) {
        f.add(P(0.12, 0.112, 0.05, GOLD, 0, -0.04, 0, 8)); f.add(P(0.108, 0.1, 0.05, GOLD, 0, -0.28, 0, 8));
        for (let i = 0; i < 3; i++) { const fn = B(0.17, 0.07, 0.03, DARK, -0.08, -0.1 - i * 0.07, 0); fn.rotation.z = 0.55; f.add(fn); }
        f.add(B(0.18, 0.1, 0.2, DARK, 0.02, -0.44, 0));
      }
      // legs: gold knee points, teal toe caps, gold boot trim
      for (const k of [kneeL, kneeR]) {
        k.add(P(0.005, 0.08, 0.17, GOLD, 0.11, 0.0, 0, 4));
        k.add(B(0.18, 0.11, 0.25, TEAL, 0.2, -seg + 0.095, 0));
        k.add(B(0.47, 0.03, 0.285, GOLD, 0.08, -seg + 0.055, 0));
      }
      break;
    }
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
  bake([body, upper, head, armL, armR, foreL, foreR, legL, legR, kneeL, kneeR], litMat);
  return root;
}

export function setFlash(rig, on) {
  if (rig.flashed === on) return;
  rig.flashed = on;
  for (const m of rig.meshes) m.material = on ? WHITE : m.userData.m;
}

// ---------------------------------------------------------------- animation
// Each pose fills in target joint angles; the rig then eases toward them, so every change of pose blends smoothly.
// a = shoulder swing, e = elbow, ab = arm raised sideways, l = hip, k = knee (L/R); y = body height, lean/twist = torso,
// roll = whole body tipping over, spin = whole body turning (not blended).
const REST = { aL: 0.9, eL: 1.5, aR: 0.45, eR: 1.75, abL: 0, abR: 0, lL: 0.55, kL: -0.75, lR: -0.45, kR: -0.3, y: -0.1, lean: -0.12, twist: 0, roll: 0, headZ: 0, headY: 0 };
const KEYS = Object.keys(REST);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Each function may return a blend speed (default 16; higher = snappier).
const POSE = {
  idle(T, t) { T.y += Math.sin(t * 4) * 0.02; T.eL += Math.sin(t * 4) * 0.06; },
  walk(T, t) {
    const s = Math.sin(t * 11);
    T.lL = s * 0.75; T.lR = -s * 0.75; T.kL = -(0.2 + 0.7 * Math.max(0, -s)); T.kR = -(0.2 + 0.7 * Math.max(0, s));
    T.aL = -s * 0.7; T.aR = s * 0.7; T.eL = T.eR = 1.2; T.y = -0.04 + Math.abs(s) * 0.05; T.lean = -0.2; T.twist = s * 0.14;
    return 30;
  },
  // p runs 1 (rising) to 0 (falling)
  air(T, t, p) {
    if (p > 0.5) { T.lL = 0.5; T.kL = -1.0; T.lR = -0.3; T.kR = -0.5; T.aL = T.aR = 2.3; T.eL = T.eR = 0.5; T.lean = -0.1; }
    else { T.lL = 1.0; T.kL = -1.4; T.lR = 0.6; T.kR = -1.3; T.aL = T.aR = 0.6; T.abL = T.abR = 0.9; T.eL = T.eR = 0.6; T.lean = -0.2; }
    T.y = 0;
  },
  airkick(T) { T.lR = 1.4; T.kR = 0; T.lL = 0.3; T.kL = -1.6; T.aL = 0.3; T.aR = -0.5; T.eL = T.eR = 0.8; T.y = 0; T.lean = 0.25; return 40; },
  atk1(T, t, p, sw, r) {
    if (r.weapon) { T.aR = 2.7 - 2.3 * p; T.eR = 0.3; T.twist = 0.5 - p; } else { T.aR = 0.5 + sw * 1.05; T.eR = 1.7 * (1 - sw); T.twist = 0.4 * sw; }
    T.lean = -0.12 - 0.2 * sw; return 45;
  },
  atk2(T, t, p, sw, r) {
    if (r.weapon) { T.aR = 0.4 + 2.2 * p; T.eR = 0.3; T.twist = -0.5 + p; }
    T.aL = 0.7 + sw * 0.85; T.eL = 1.5 * (1 - sw); T.twist -= 0.4 * sw;
    T.lean = -0.12 - 0.2 * sw; return 45;
  },
  atk3(T, t, p, sw) { T.lR = sw * 1.5; T.kR = -(1 - sw) * 1.2; T.lL = 0.1; T.kL = -0.3; T.y = -0.03; T.lean = 0.3 * sw; T.aL = 0.3; T.aR = -0.4; return 45; },
  windup(T) { T.aR = -1.0; T.eR = 1.2; T.aL = 1.0; T.eL = 1.0; T.lean = 0.2; T.twist = 0.4; return 22; },
  special(T) { T.aL = T.aR = 1.5; T.eL = T.eR = 0.1; T.lean = -0.15; return 30; },
  super(T, t, p, sw) { T.aL = T.aR = 2.9; T.eL = T.eR = 0.1; T.y = -0.1 + 0.12 * sw; T.lean = 0.05; return 24; },
  hurt(T) { T.lean = 0.45; T.headZ = 0.45; T.aL = T.aR = -0.3; T.eL = T.eR = 0.6; T.y = -0.05; return 40; },      // head snaps back
  hurt2(T) { T.lean = -0.6; T.headZ = -0.3; T.aL = T.aR = 0.5; T.eL = T.eR = 1.9; T.y = -0.18; T.kL = -1.0; return 40; },   // body folds
  down(T, t, p) { T.roll = (Math.PI / 2) * p; T.y = 0.22 * p; T.aL = T.aR = 2.6; T.eL = T.eR = 0; T.lL = T.lR = 0.1; T.kL = T.kR = -0.1; T.lean = 0; return 60; },
  getup(T, t, p) { T.roll = (Math.PI / 2) * (1 - p); T.y = 0.22 * (1 - p) - 0.25 * p; T.lL = T.lR = 0.8 * p; T.kL = T.kR = -1.5 * p; T.lean = 0; return 60; },
  charge(T, t) {
    const s = Math.sin(t * 22);
    T.lean = -0.5; T.aL = T.aR = -0.8; T.eL = T.eR = 0.5; T.lL = s * 0.9; T.lR = -s * 0.9; T.kL = T.kR = -0.5; T.y = -0.05; return 40;
  },
  crouch(T) { T.y = -0.27; T.lL = T.lR = 0.8; T.kL = T.kR = -1.5; T.aL = T.aR = -0.4; T.eL = T.eR = 0.6; T.lean = -0.3; return 30; },
  dance(T, t) {
    const s = Math.sin(t * 10);
    T.aL = 2.2 + s; T.aR = 2.2 - s; T.eL = T.eR = 0.6; T.y = -0.1 + Math.abs(s) * 0.15; T.lL = 0.3 + s * 0.4; T.lR = 0.3 - s * 0.4; T.kL = T.kR = -0.6; T.lean = 0; return 40;
  },
  victory(T, t) { const s = Math.sin(t * 9); T.aL = T.aR = 2.8; T.eL = T.eR = 0.4 + s * 0.3; T.y = Math.abs(s) * 0.1; T.lL = 0.1; T.lR = -0.1; T.kL = T.kR = -0.1; T.lean = 0; },

  // ---- The Fish: a quick boxer. Jab, cross, spin kick; throws water; slams the ground for the tidal wave.
  'fish:idle'(T, t) {
    const b = Math.abs(Math.sin(t * 6.5));
    T.y = -0.11 + b * 0.04; T.aL = 1.05; T.eL = 1.6 + Math.sin(t * 6.5) * 0.08; T.aR = 0.55; T.eR = 1.95; T.twist = -0.3; T.lean = -0.16;
    T.lL = 0.55 + b * 0.05; T.kL = -0.8; T.lR = -0.5; T.kR = -0.35 - b * 0.1; T.headY = 0.25;
  },
  'fish:walk'(T, t) {
    const s = Math.sin(t * 13);
    T.lL = s * 0.85; T.lR = -s * 0.85; T.kL = -(0.25 + 0.9 * Math.max(0, -s)); T.kR = -(0.25 + 0.9 * Math.max(0, s));
    T.aL = -s * 0.9; T.aR = s * 0.9; T.eL = T.eR = 1.5; T.y = -0.05 + Math.abs(s) * 0.06; T.lean = -0.3; T.twist = s * 0.2;
    return 34;
  },
  'fish:atk1'(T, t, p, sw) {      // jab with the lead hand
    T.aL = 1.05 + sw * 0.52; T.eL = 1.6 * (1 - sw); T.twist = -0.3 - 0.4 * sw; T.lean = -0.16 - 0.1 * sw; T.aR = 0.55; T.eR = 2.0; T.lL = 0.65; T.kL = -0.85; T.headY = 0.25 + 0.3 * sw;
    return 55;
  },
  'fish:atk2'(T, t, p, sw) {      // cross: the whole body turns into it
    T.aR = 0.55 + sw * 1.0; T.eR = 1.95 * (1 - sw); T.twist = -0.3 + 0.95 * sw; T.lean = -0.16 - 0.22 * sw; T.aL = 0.6; T.eL = 2.0;
    T.lL = 0.7; T.kL = -0.9; T.lR = -0.6; T.kR = -0.3 - 0.5 * sw; T.y = -0.13; T.headY = -0.4 * sw;
    return 55;
  },
  'fish:atk3'(T, t, p) {          // spinning kick
    const ext = sstep(0.18, 0.4, p) * (1 - sstep(0.72, 1, p));
    T.spin = Math.PI * 2 * Math.min(1, p / 0.4);
    T.lR = 1.55 * ext; T.kR = -1.4 * (1 - ext); T.lL = 0.05; T.kL = -0.2; T.y = -0.02; T.lean = 0.4 * ext;
    T.aL = T.aR = 0.3; T.eL = T.eR = 0.5; T.abL = T.abR = 0.9;
    return 55;
  },
  'fish:special'(T, t, p) {       // wind up, then hurl the water ball
    if (p < 0.34) { T.aR = -1.3; T.eR = 1.0; T.twist = 0.65; T.lean = 0.1; T.aL = 1.3; T.eL = 0.3; T.lR = -0.7; }
    else { T.aR = 1.6; T.eR = 0.05; T.twist = -0.55; T.lean = -0.32; T.aL = 0.1; T.eL = 1.4; T.lL = 0.8; T.kL = -0.9; }
    return 38;
  },
  'fish:super'(T, t, p) {         // both fists up, then slammed into the ground
    if (p < 0.36) { T.aL = T.aR = 3.0; T.eL = T.eR = 0.2; T.y = 0.12; T.lean = 0.2; T.lL = 0.1; T.lR = -0.1; T.kL = T.kR = -0.1; }
    else { T.aL = T.aR = 0.75; T.eL = T.eR = 0.05; T.y = -0.36; T.lean = -0.6; T.lL = T.lR = 0.95; T.kL = T.kR = -1.7; }
    return 34;
  },
  'fish:victory'(T, t) {          // adjusts the goggles and grins at the camera
    T.aR = 2.35; T.eR = 2.25 + Math.sin(t * 5) * 0.08; T.abR = 0.35; T.aL = 0.15; T.eL = 1.4; T.abL = 0.6;
    T.y = 0; T.lean = 0.04; T.twist = -0.7; T.headY = -0.5; T.headZ = 0.08; T.lL = 0.12; T.lR = -0.1; T.kL = T.kR = -0.06;
    return 10;
  },
};

// name: pose id, t: running clock, p: 0..1 progress through a timed pose
export function poseRig(r, name, t, p = 0) {
  p = Math.max(0, Math.min(1, p));
  const T = { ...REST, spin: 0 };
  const fn = (r.style && POSE[r.style + ':' + name]) || POSE[name] || POSE.idle;
  const rate = fn(T, t, p, Math.sin(Math.PI * p), r) || 16;
  let J = r.j;
  if (!J) J = r.j = { ...T };
  const dt = r.lastT === undefined ? 1 : Math.max(0, Math.min(0.05, t - r.lastT));
  r.lastT = t;
  const k = 1 - Math.exp(-rate * dt);
  for (const key of KEYS) J[key] += (T[key] - J[key]) * k;
  r.body.position.y = J.y; r.body.rotation.z = J.roll; r.body.rotation.y = T.spin;
  r.upper.rotation.z = J.lean; r.upper.rotation.y = J.twist;
  r.head.rotation.z = J.headZ; r.head.rotation.y = J.headY;
  r.armL.rotation.z = J.aL; r.armR.rotation.z = J.aR; r.armL.rotation.x = J.abL; r.armR.rotation.x = -J.abR;
  r.foreL.rotation.z = J.eL; r.foreR.rotation.z = J.eR;
  r.legL.rotation.z = J.lL; r.legR.rotation.z = J.lR; r.kneeL.rotation.z = J.kL; r.kneeR.rotation.z = J.kR;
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
