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

// the same baking for models that are not fighters (the pets): each group in `bones` becomes one outlined mesh
export function bakeBones(bones) { bake(bones, LIT); }

// ---------------------------------------------------------------- painted texture atlases (128 x 128, one per character)
const atlases = new Map();
function atlas(kind, v = 0) {
  const key = kind + ':' + v;
  if (atlases.has(key)) return atlases.get(key);
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  const rects = PAINT[kind](g, v) || SLOTS;
  g.fillStyle = '#fff'; g.fillRect(S - 4, 0, 4, S); g.fillRect(S - 4, S - 4, 4, 4);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  const rect = {};
  for (const [name, [x, y, w, h]] of Object.entries(rects)) rect[name] = [(x + 0.5) / S, 1 - (y + h - 0.5) / S, (x + w - 0.5) / S, 1 - (y + 0.5) / S];
  const a = { rect, mat: new THREE.MeshLambertMaterial({ vertexColors: true, map: t }) };
  atlases.set(key, a);
  return a;
}

// Where each body part's texture sits in the 128 x 128 sheet. Wrapped parts read left to right as
// near side, front, far side, back; so the middle of the first half is the front of the body.
const SLOTS = { face: [0, 0, 64, 64], chest: [64, 0, 60, 64], belt: [0, 64, 64, 16], arm: [0, 80, 32, 48], fore: [32, 80, 32, 48], shin: [64, 64, 32, 64], thigh: [96, 64, 28, 64] };
const brush = (g) => ({
  R: (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); },
  poly: (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); },
});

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
  // Necro: bone skull, purple suit with gold piping, square-buckle belt, gold shin wraps
  necro(g) {
    const { R, poly } = brush(g);
    const PUR = '#9b3fe0', PUR2 = '#7429b0', GOLD = '#e0a81c', GOLD2 = '#a87a10', BONE = '#d8d4c4', DK = '#15101c';
    R(BONE, 0, 0, 64, 64); R('#b8b4a4', 0, 44, 64, 20); R('#c8c4b4', 0, 0, 64, 6);
    R(DK, 22, 23, 8, 9); R(DK, 34, 23, 8, 9); poly(DK, [[32, 33], [29, 39], [35, 39]]);            // sockets and nose
    R(DK, 23, 43, 18, 7); for (let i = 0; i < 5; i++) R(BONE, 24 + i * 3.5, 44, 2, 5);              // teeth
    R('#a8a494', 18, 38, 5, 2); R('#a8a494', 41, 38, 5, 2); R(DK, 13, 26, 4, 6); R(DK, 47, 26, 4, 6);
    g.strokeStyle = '#8a8676'; g.beginPath(); g.moveTo(30, 6); g.lineTo(27, 14); g.lineTo(31, 19); g.stroke();
    R(PUR, 64, 0, 60, 64); R(GOLD, 64, 0, 60, 5); R(GOLD2, 64, 5, 60, 1);
    for (const x of [74, 84]) { R(GOLD, x, 5, 2, 48); R(GOLD2, x + 2, 5, 1, 48); }
    R(PUR2, 64, 28, 60, 1); R(PUR2, 64, 6, 1, 48); R(PUR2, 94, 6, 2, 48); R(PUR2, 109, 6, 1, 48); R(GOLD, 77, 16, 5, 5); R(PUR2, 78, 17, 3, 3);
    R(PUR2, 64, 54, 60, 10);
    R(GOLD, 0, 64, 64, 16); R(GOLD2, 0, 64, 64, 2); R(GOLD2, 0, 78, 64, 2);
    for (let x = 2; x < 64; x += 10) { R(GOLD2, x, 67, 7, 9); R(PUR, x + 1, 68, 5, 7); R(GOLD, x + 3, 70, 1, 3); }
    R(PUR, 0, 80, 32, 48); for (let y = 86; y < 122; y += 8) R(PUR2, 0, y, 32, 1); R(GOLD, 0, 122, 32, 6); R(GOLD, 0, 80, 32, 3);
    R(PUR, 32, 80, 32, 22); R(GOLD, 32, 100, 32, 28); for (let y = 104; y < 128; y += 7) R(GOLD2, 32, y, 32, 1);
    R(PUR, 64, 64, 32, 64); for (let i = 0; i < 4; i++) poly(GOLD, [[64, 84 + i * 11], [96, 76 + i * 11], [96, 80 + i * 11], [64, 88 + i * 11]]);
    poly(GOLD, [[72, 64], [78, 72], [72, 80], [66, 72]]); R(GOLD, 64, 122, 32, 6);
    R(PUR, 96, 64, 28, 64); R(PUR2, 96, 96, 28, 1); R(PUR2, 110, 64, 1, 64); R(GOLD2, 96, 64, 28, 2);
  },

  // T-Train: red face behind a gold gas mask, heavy gold plate with red showing in the gaps, laced boots
  train(g) {
    const { R } = brush(g);
    const GOLD = '#d9a514', GOLD2 = '#a07810', GOLD3 = '#f6d05a', RED = '#e02a2a', RED2 = '#a01818', DK = '#221c10';
    R(RED, 0, 0, 64, 64); R(RED2, 0, 46, 64, 18);
    R(GOLD, 21, 21, 9, 8); R(GOLD, 34, 21, 9, 8); R(DK, 23, 23, 5, 4); R(DK, 36, 23, 5, 4);
    R(GOLD, 20, 33, 24, 24); for (let y = 36; y < 56; y += 4) R(GOLD2, 23, y, 18, 2); R(GOLD3, 20, 33, 24, 1); R(GOLD, 29, 12, 6, 7); R(RED2, 31, 14, 2, 3);
    R(GOLD, 64, 0, 60, 64); R(GOLD3, 64, 2, 60, 1);
    R(GOLD2, 67, 22, 25, 2); R(GOLD2, 79, 4, 1, 18); R(GOLD3, 68, 8, 9, 1); R(GOLD3, 82, 8, 9, 1);
    for (const y of [28, 35, 42]) { R(GOLD2, 70, y, 19, 1); R(GOLD3, 71, y + 2, 7, 1); } R(GOLD2, 79, 24, 1, 22);
    for (const x of [64, 93, 122]) R(RED, x - 1, 12, 3, 34);
    R(RED, 64, 46, 60, 6); R(RED2, 64, 46, 60, 1); R(GOLD, 64, 52, 60, 12); for (let x = 66; x < 124; x += 6) R(GOLD2, x, 56, 2, 2);
    R(GOLD2, 100, 6, 1, 40); R(GOLD2, 118, 6, 1, 40); R(GOLD2, 100, 24, 18, 1);
    R(RED, 0, 64, 64, 16); R(GOLD, 0, 64, 64, 3); R(GOLD, 0, 77, 64, 3); for (let x = 3; x < 64; x += 8) R(GOLD, x, 69, 3, 5);
    R(GOLD, 0, 80, 32, 48); for (let y = 92; y < 118; y += 12) { R(GOLD2, 0, y, 32, 2); R(GOLD3, 0, y + 2, 32, 1); } R(RED, 0, 121, 32, 7);
    R(GOLD, 32, 80, 32, 48); R(GOLD3, 32, 82, 32, 1); R(GOLD2, 32, 100, 32, 2); R(GOLD2, 32, 114, 32, 2); R(GOLD3, 32, 116, 32, 1);
    R(GOLD, 64, 64, 32, 64); R(GOLD3, 64, 66, 32, 1);
    for (let y = 74; y < 120; y += 9) { g.strokeStyle = DK; g.beginPath(); g.moveTo(67, y); g.lineTo(77, y + 7); g.moveTo(77, y); g.lineTo(67, y + 7); g.stroke(); R(GOLD2, 66, y - 1, 2, 2); R(GOLD2, 77, y - 1, 2, 2); }
    R(GOLD2, 64, 120, 32, 2);
    R(GOLD, 96, 64, 28, 64); R(RED, 96, 64, 28, 7); R(RED2, 96, 70, 28, 1); R(GOLD2, 96, 100, 28, 2); R(GOLD3, 96, 102, 28, 1); R(GOLD2, 110, 71, 1, 57); R(RED, 96, 122, 28, 6);
  },

  // Gundarax: white studded jacket open over a blue and red chest, striped trousers, red boots
  gundarax(g) {
    const { R, poly } = brush(g);
    const WHT = '#f4f4f6', GRY = '#bcc0ca', BLUE = '#2a4fd8', BLUE2 = '#1c3aa8', RED = '#d8303a', GOLD = '#e0a81c', YEL = '#f2c81c';
    R(RED, 0, 0, 64, 64); R('#a8202a', 0, 40, 64, 2);
    R(WHT, 64, 0, 60, 64); R(GRY, 64, 0, 60, 2);
    R(BLUE, 72, 2, 15, 56); R(BLUE2, 72, 30, 15, 1); R(RED, 76, 2, 2, 50); R(RED, 81, 2, 2, 50); poly(RED, [[72, 40], [79, 48], [87, 40], [87, 44], [79, 52], [72, 44]]);
    R(GOLD, 72, 52, 15, 6); R('#a87a10', 77, 53, 5, 4);
    for (let y = 4; y < 60; y += 5) { R(GOLD, 69, y, 2, 2); R(GOLD, 88, y, 2, 2); }
    R(GRY, 71, 2, 1, 60); R(GRY, 87, 2, 1, 60); R(GRY, 64, 2, 1, 60); R(GRY, 94, 2, 1, 60); R(GRY, 64, 60, 60, 4);
    poly(RED, [[104, 14], [114, 14], [109, 26]]); R(GRY, 109, 28, 1, 30);
    R(WHT, 0, 80, 32, 48); R(GRY, 16, 80, 1, 40); for (let y = 84; y < 118; y += 6) { R(GOLD, 0, y, 2, 2); R(GOLD, 30, y, 2, 2); } R(RED, 0, 120, 32, 5); R(YEL, 0, 125, 32, 3);
    R(WHT, 32, 80, 32, 22); R(RED, 32, 100, 32, 4); R(BLUE, 32, 104, 32, 24); R(RED, 32, 116, 32, 4); R(BLUE2, 32, 110, 32, 1);
    R(WHT, 64, 64, 32, 34); R(BLUE, 64, 78, 32, 3); R(YEL, 64, 96, 32, 3); R(RED, 64, 99, 32, 29); R('#a8202a', 64, 112, 32, 2); R(BLUE, 70, 102, 4, 8);
    R(WHT, 96, 64, 28, 64); poly(BLUE, [[96, 72], [124, 92], [124, 97], [96, 77]]); poly(RED, [[96, 80], [124, 100], [124, 102], [96, 82]]); R(BLUE, 96, 116, 28, 3); R(GRY, 110, 64, 1, 64);
  },

  // Motion Man: bright green suit, white armour plates and harness, white angular helmet with a narrow green visor
  motion(g) {
    const { R, poly } = brush(g);
    const GRN = '#22cc2a', GRN2 = '#149a1c', WHT = '#f4f4f4', GRY = '#bfc4ca', VIS = '#40ff60', DK = '#162418';
    R(WHT, 0, 0, 64, 64); R(GRY, 0, 22, 64, 1); R(GRY, 0, 46, 64, 1);
    R(DK, 8, 24, 48, 8); R(VIS, 10, 26, 44, 4); R('#b8ffc0', 22, 27, 20, 1);
    poly(GRY, [[22, 36], [42, 36], [38, 56], [26, 56]]); R(DK, 28, 42, 8, 1); R(DK, 28, 46, 8, 1); R(GRN, 30, 0, 4, 20);
    R(GRN, 64, 0, 60, 64); R(GRN2, 64, 30, 60, 1); R(GRN2, 94, 2, 1, 50); R(GRN2, 109, 2, 1, 50);
    R(WHT, 68, 3, 23, 22); R(GRY, 68, 14, 23, 1); R(GRY, 79, 3, 1, 22); poly(GRN, [[75, 3], [84, 3], [79, 10]]);
    for (const x of [70, 87]) R(WHT, x, 25, 3, 28);
    R(WHT, 64, 34, 60, 4); R(GRY, 64, 38, 60, 1); R(WHT, 100, 4, 3, 30); R(WHT, 115, 4, 3, 30);
    R(WHT, 64, 52, 60, 8); for (let x = 66; x < 124; x += 12) { R(GRY, x, 53, 7, 6); R(DK, x + 3, 54, 1, 2); } R(GRN2, 64, 60, 60, 4);
    R(WHT, 0, 64, 64, 16); R(GRY, 0, 64, 64, 2); for (let x = 2; x < 64; x += 12) R(GRY, x, 68, 8, 9); R(GRN, 12, 67, 8, 11);
    R(GRN, 0, 80, 32, 48); R(WHT, 0, 96, 32, 9); R(GRY, 0, 104, 32, 1); R(GRN2, 16, 80, 1, 48); R(GRN2, 0, 120, 32, 2);
    R(WHT, 32, 80, 32, 48); R(GRN, 32, 86, 32, 4); R(GRY, 32, 100, 32, 1); R(GRY, 32, 112, 32, 1); R(GRN, 46, 92, 4, 30);
    R(GRN, 64, 64, 32, 64); R(WHT, 64, 66, 18, 44); R(GRY, 64, 86, 18, 1); R(GRN, 70, 70, 6, 12); R(WHT, 64, 112, 32, 16); R(GRY, 64, 122, 32, 2);
    R(GRN, 96, 64, 28, 64); R(WHT, 96, 82, 28, 6); R(GRY, 96, 88, 28, 1); R(DK, 96, 92, 8, 14); R(GRN2, 110, 64, 1, 64);
  },

  // Yannekinesis: black mask with a yellow chain, purple chest panel edged in yellow, striped sleeves, chevron cape
  yann(g) {
    const { R, poly } = brush(g);
    const BLK = '#1c1c20', BLK2 = '#30303a', PUR = '#8a2be2', PUR2 = '#6a1fb5', YEL = '#f0b800', ORG = '#ff8a1a';
    R(BLK, 0, 0, 64, 64); R(BLK2, 0, 34, 64, 1);
    poly(PUR, [[21, 23], [30, 26], [29, 31], [21, 28]]); poly(PUR, [[43, 23], [34, 26], [35, 31], [43, 28]]);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) R(ORG, 27 + i * 4, 39 + j * 4, 2, 2);
    for (let x = 0; x < 64; x += 4) { R(YEL, x, 16 + ((x / 4) % 2), 3, 2); R(YEL, x, 50 - ((x / 4) % 2), 3, 2); }
    for (let y = 18; y < 50; y += 4) { R(YEL, 17 + ((y / 4) % 2), y, 2, 3); R(YEL, 45 - ((y / 4) % 2), y, 2, 3); }
    R(BLK, 64, 0, 60, 64);
    R(YEL, 71, 4, 17, 48); R(PUR, 73, 6, 13, 44); for (const x of [76, 79, 82]) R(PUR2, x, 6, 1, 44); R('#b060ff', 75, 8, 2, 18);
    poly(YEL, [[64, 2], [71, 2], [71, 6], [66, 30], [64, 30]]); poly(YEL, [[88, 2], [94, 2], [94, 30], [92, 30], [88, 6]]);
    for (const x of [64, 119]) { R(PUR, x, 30, 5, 20); R(YEL, x, 28, 5, 2); } R(PUR, 91, 30, 7, 20); R(YEL, 91, 28, 7, 2);
    R(BLK2, 99, 4, 20, 50); R(PUR2, 64, 54, 60, 10);
    R(PUR, 0, 64, 64, 16); R(YEL, 0, 64, 64, 2); R(YEL, 0, 78, 64, 2); R(YEL, 11, 67, 10, 10); R(PUR, 13, 69, 6, 6); R(YEL, 15, 71, 2, 2);
    R(BLK, 0, 80, 32, 48); for (let y = 90; y < 128; y += 12) R(YEL, 0, y, 32, 6); R(PUR, 0, 80, 32, 5);
    // cape: chevrons pointing down
    R(YEL, 32, 80, 32, 48);
    for (const [c, y] of [[BLK, 84], [PUR, 94], [BLK, 104], [PUR, 114]]) poly(c, [[32, y], [48, y + 8], [64, y], [64, y + 5], [48, y + 13], [32, y + 5]]);
    R(BLK, 64, 64, 32, 64); R(YEL, 64, 70, 17, 40); R(BLK, 66, 72, 13, 36); R(YEL, 70, 76, 5, 28); R(PUR, 64, 112, 32, 3); R(YEL, 64, 122, 32, 6);
    R(BLK, 96, 64, 28, 64);
    for (const cx of [103, 122]) { poly(YEL, [[cx - 5, 80], [cx, 76], [cx + 5, 80], [cx + 5, 90], [cx, 94], [cx - 5, 90]]); poly(PUR, [[cx - 3, 81], [cx, 79], [cx + 3, 81], [cx + 3, 89], [cx, 91], [cx - 3, 89]]); }
    R(YEL, 96, 108, 28, 2);
    return { ...SLOTS, cape: SLOTS.fore };
  },
  // Bikers: leather jacket with studs and a grey feather patch (Tri Bomb's gang), jeans and buckled boots.
  // v 0-2 are the brawlers (black leather), v 3-5 the laser bikers (purple leather).
  biker(g, v) {
    const { R, poly } = brush(g);
    const gun = v >= 3, k = v % 3;
    const JKT = gun ? ['#4a2460', '#5a2a4a', '#3a2a6a'][k] : ['#1c1c22', '#22201c', '#1c2226'][k];
    const JK2 = gun ? '#2e1640' : '#101014', TRIM = gun ? '#ff3df2' : ['#c0392b', '#d8d8d8', '#e67e22'][k];
    const JEAN = ['#2c3e66', '#3a3a46', '#1f2a44'][k], JEAN2 = ['#22304f', '#2a2a34', '#162036'][k], SIL = '#b8bcc4', SKIN = ['#d9a066', '#c68642', '#e0b080'][k], FEA = '#9aa0a8';
    // face: only seen on the open-helmet and bandana variants
    R(SKIN, 0, 0, 64, 64); R('rgba(60,40,30,.45)', 0, 42, 64, 22); R('#101014', 20, 24, 24, 6); R('rgba(255,255,255,.3)', 22, 25, 6, 1);
    R('#5a2a1a', 26, 44, 12, 2); R('#3a2a1a', 0, 0, 64, 12); R('#a8734a', 15, 28, 3, 5); R('#a8734a', 47, 28, 3, 5);
    // jacket: zip, lapels, studs, side stripes and the feather patch on the back
    R(JKT, 64, 0, 60, 64); R(JK2, 64, 0, 60, 5);
    R(SIL, 79, 5, 1, 48); poly(JK2, [[70, 5], [79, 5], [79, 22]]); poly(JK2, [[88, 5], [80, 5], [80, 22]]);
    for (const x of [66, 70, 88, 92]) R(SIL, x, 8, 2, 2); R(JK2, 68, 34, 8, 1); R(JK2, 83, 34, 8, 1); R(SIL, 70, 36, 1, 4);
    for (const x of [64, 93, 122]) R(TRIM, x, 6, 2, 46);
    poly(FEA, [[109, 14], [116, 22], [116, 34], [109, 44], [102, 34], [102, 22]]); R(JKT, 109, 16, 1, 28); for (let y = 20; y < 40; y += 4) { R(JKT, 103, y, 5, 1); R(JKT, 111, y, 5, 1); }
    R(JK2, 64, 52, 60, 12); R(SIL, 76, 54, 7, 6); R(JK2, 78, 56, 3, 2);
    R('#101014', 0, 64, 64, 16); for (let x = 3; x < 64; x += 6) R(SIL, x, 70, 2, 3); R(SIL, 12, 67, 8, 10); R('#101014', 14, 69, 4, 6);
    R(JKT, 0, 80, 32, 48); R(TRIM, 0, 98, 32, 3); for (let x = 2; x < 32; x += 6) R(SIL, x, 84, 2, 2);
    poly(FEA, [[0, 106], [5, 110], [0, 118]]); poly(FEA, [[32, 106], [27, 110], [32, 118]]); poly(FEA, [[16, 106], [20, 112], [16, 118], [12, 112]]); R(JK2, 0, 124, 32, 4);
    R(JKT, 32, 80, 32, 30); R(SIL, 32, 106, 32, 2); R('#101014', 32, 108, 32, 20); for (let x = 34; x < 64; x += 5) R(SIL, x, 112, 2, 2);
    R(JEAN, 64, 64, 32, 26); R(JEAN2, 64, 76, 32, 1); R('#101014', 64, 90, 32, 38); R(SIL, 64, 98, 32, 2); R(SIL, 64, 110, 32, 2); R(SIL, 70, 96, 4, 6); R(SIL, 70, 108, 4, 6);
    R(JEAN, 96, 64, 28, 64); R(JEAN2, 110, 64, 1, 64); R(JEAN2, 96, 64, 28, 3); R('rgba(255,255,255,.14)', 98, 92, 9, 12); R(JEAN2, 96, 112, 28, 1); for (let i = 0; i < 4; i++) R(SIL, 117 + (i % 2), 70 + i * 4, 2, 2);
  },

  // Robot Gorilla: snarling face, black fur, bare chest under a silver harness, chrome arm and leg
  gorilla(g) {
    const { R, poly } = brush(g);
    const FUR = '#26221f', FUR2 = '#3d3630', HIDE = '#3a3438', HIDE2 = '#4c454a', SIL = '#b8bcc4', SIL2 = '#7c828c', GOLD = '#c9a45c', RED = '#ff2a2a';
    const fur = (x, y, w, h, n) => { R(FUR, x, y, w, h); for (let i = 0; i < n; i++) R(FUR2, x + ((Math.random() * w) | 0), y + ((Math.random() * (h - 4)) | 0), 1, 3 + ((Math.random() * 3) | 0)); };
    fur(0, 0, 64, 64, 90); R(HIDE, 16, 14, 32, 44); R(HIDE2, 20, 30, 24, 10);
    R('#1c1a1c', 16, 16, 32, 7); R(RED, 22, 24, 6, 5); R('#ffd0d0', 24, 25, 2, 2); R(SIL, 35, 23, 8, 7); R(RED, 37, 25, 4, 3);
    R('#1c1a1c', 28, 33, 3, 3); R('#1c1a1c', 33, 33, 3, 3);
    R('#5a1418', 21, 41, 22, 12); for (let i = 0; i < 6; i++) { R('#f2f2f2', 22 + i * 3.6, 41, 2, 3); R('#f2f2f2', 22 + i * 3.6, 50, 2, 3); } poly('#f2f2f2', [[22, 41], [25, 41], [23, 47]]); poly('#f2f2f2', [[42, 41], [39, 41], [41, 47]]);
    fur(64, 0, 60, 64, 110); R(HIDE, 69, 6, 21, 26); R(HIDE2, 70, 8, 8, 9); R(HIDE2, 81, 8, 8, 9); R('#2a2628', 79, 6, 1, 26); R('#2a2628', 71, 22, 17, 1); R('#2a2628', 71, 28, 17, 1);
    poly(SIL, [[66, 2], [71, 2], [92, 40], [87, 40]]); poly(SIL, [[92, 2], [87, 2], [66, 40], [71, 40]]); R(GOLD, 76, 18, 7, 7); R(SIL2, 78, 20, 3, 3);
    R(SIL, 64, 44, 60, 5); R(SIL2, 64, 49, 60, 1); R(SIL, 104, 6, 10, 34); R(SIL2, 108, 6, 2, 34);
    R(SIL, 0, 64, 64, 16); R(SIL2, 0, 64, 64, 2); R(SIL2, 0, 78, 64, 2); for (let x = 2; x < 64; x += 8) R(GOLD, x, 69, 4, 6);
    fur(0, 80, 32, 48, 70);
    R(SIL, 32, 80, 32, 48); R(SIL2, 32, 92, 32, 2); R(SIL2, 32, 112, 32, 2); R(SIL2, 48, 80, 1, 48); R(GOLD, 32, 80, 32, 4); R(RED, 34, 100, 5, 3); for (let y = 86; y < 126; y += 12) { R(SIL2, 35, y, 2, 2); R(SIL2, 58, y, 2, 2); }
    fur(64, 64, 32, 64, 60); fur(96, 64, 28, 64, 60);
  },

  // Tri Bomb: layered black armour with pale edges, a white grin on the helm, red shells on a bandolier
  tribomb(g) {
    const { R, poly } = brush(g);
    const BLK = '#363640', DK = '#1e1e26', EDGE = '#7c7c8e', RED = '#ff2a2a', BONE = '#f2f2f2';
    R(BLK, 0, 0, 64, 64); R(DK, 0, 0, 64, 10); R(DK, 0, 34, 64, 2);
    poly(RED, [[21, 23], [30, 26], [30, 29], [21, 28]]); poly(RED, [[43, 23], [34, 26], [34, 29], [43, 28]]);
    R(DK, 21, 39, 22, 10); for (let i = 0; i < 6; i++) { R(BONE, 22 + i * 3.5, 40, 2.5, 4); R(BONE, 22 + i * 3.5, 45, 2.5, 3); }
    R(EDGE, 12, 28, 2, 12); R(EDGE, 50, 28, 2, 12);
    R(BLK, 64, 0, 60, 64);
    for (let i = 0; i < 4; i++) { poly(DK, [[64, 8 + i * 12], [79, 16 + i * 12], [94, 8 + i * 12], [94, 12 + i * 12], [79, 20 + i * 12], [64, 12 + i * 12]]); poly(EDGE, [[64, 8 + i * 12], [79, 16 + i * 12], [94, 8 + i * 12], [94, 9 + i * 12], [79, 17 + i * 12], [64, 9 + i * 12]]); }
    R(EDGE, 64, 0, 60, 3); poly('#3a2a22', [[66, 2], [72, 2], [92, 50], [86, 50]]); for (let i = 0; i < 6; i++) R(RED, 70 + i * 3.4, 10 + i * 7, 3, 4);
    for (let y = 8; y < 52; y += 11) { R(DK, 96, y, 28, 3); R(EDGE, 96, y, 28, 1); } R(DK, 64, 54, 60, 10); R(EDGE, 64, 54, 60, 1);
    R(DK, 0, 64, 64, 16); R(EDGE, 0, 64, 64, 1); for (let x = 2; x < 64; x += 7) R(RED, x, 69, 3, 6); R(EDGE, 12, 67, 8, 10); R(DK, 14, 69, 4, 6);
    for (const [x0, w] of [[0, 32], [32, 32]]) { R(BLK, x0, 80, w, 48); for (let y = 90; y < 128; y += 12) { R(DK, x0, y, w, 3); R(EDGE, x0, y, w, 1); } }
    R(RED, 32, 82, 32, 2);
    for (const [x0, w] of [[64, 32], [96, 28]]) { R(BLK, x0, 64, w, 64); for (let y = 74; y < 128; y += 14) { R(DK, x0, y, w, 4); R(EDGE, x0, y, w, 1); } R(EDGE, x0 + (w >> 1), 64, 1, 64); }
  },
  // Factory robots: riveted plating, vents and joint bands. v 0-2 are the brawlers, v 3-5 the blaster robots (warning stripe).
  robot(g, v) {
    const { R, poly } = brush(g);
    const gun = v >= 3, k = v % 3;
    const PL = ['#6f7f78', '#8a6a4a', '#5a7a8a'][k], PL2 = ['#4f5c57', '#63492f', '#3f5866'][k], PL3 = ['#8fa098', '#a8886a', '#7a9aaa'][k], DK = '#1c1e20', HAZ = '#e0b020';
    const plate = (x, y, w, h) => { R(PL, x, y, w, h); R(PL3, x, y, w, 1); R(PL2, x, y + h - 1, w, 1); };
    R(DK, 0, 0, 64, 64);
    plate(64, 0, 60, 64); R(PL2, 64, 30, 60, 1); R(PL3, 64, 31, 60, 1); R(PL2, 94, 0, 1, 64); R(PL2, 109, 0, 1, 64);
    R(DK, 72, 8, 15, 12); for (let y = 10; y < 19; y += 3) R(PL2, 73, y, 13, 1);                                    // chest vent
    R('#35e0ff', 74, 24, 4, 3); R('#ffe14a', 80, 24, 4, 3); for (const [x, y] of [[66, 3], [90, 3], [66, 26], [90, 26], [98, 3], [120, 3]]) R(PL3, x, y, 2, 2);
    if (gun) { for (let i = 0; i < 6; i++) poly(i % 2 ? DK : HAZ, [[64 + i * 5, 36], [69 + i * 5, 36], [74 + i * 5, 46], [69 + i * 5, 46]]); } else { R(DK, 70, 38, 19, 7); R(PL3, 72, 40, 7, 1); R(PL3, 72, 42, 11, 1); }
    R(DK, 100, 10, 8, 14); for (let y = 12; y < 23; y += 3) R(PL2, 101, y, 6, 1); R(DK, 64, 52, 60, 12); R(PL2, 64, 56, 60, 2);
    R(DK, 0, 64, 64, 16); for (let x = 2; x < 64; x += 6) R(PL2, x, 67, 3, 10);
    for (const [x0, w] of [[0, 32], [32, 32]]) { plate(x0, 80, w, 48); R(DK, x0, 80, w, 4); R(DK, x0, 100, w, 3); R(PL2, x0, 103, w, 1); R(DK, x0, 124, w, 4); for (let x = x0 + 3; x < x0 + w; x += 8) R(PL3, x, 90, 2, 2); }
    R(HAZ, 32, 112, 32, 3);
    for (const [x0, w] of [[64, 32], [96, 28]]) { plate(x0, 64, w, 64); R(DK, x0, 64, w, 5); R(DK, x0, 92, w, 3); R(PL2, x0, 95, w, 1); R(DK, x0, 122, w, 6); R('rgba(120,60,20,.4)', x0 + 6, 100, 2, 14); R(PL2, x0 + (w >> 1), 69, 1, 23); }
  },

  // Proberman: big black alien head with orange eyes, red robe with black swirling trim
  prober(g) {
    const { R, poly } = brush(g);
    const BLK = '#1c1c20', BLK2 = '#34343c', RED = '#dc3a32', RED2 = '#a82420', RED3 = '#f06a5a', ORG = '#ff8a2a';
    const swirl = (x, y, r, a0) => { g.strokeStyle = BLK; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, a0, a0 + 4.2); g.stroke(); g.beginPath(); g.arc(x + r * 0.4, y, r * 0.45, a0 + 2, a0 + 6); g.stroke(); };
    R(BLK, 0, 0, 64, 64); R(BLK2, 0, 8, 64, 1); R(BLK2, 0, 40, 64, 1);
    for (const x of [24, 40]) { g.fillStyle = ORG; g.beginPath(); g.ellipse(x, 28, 6, 7, 0, 0, 7); g.fill(); g.fillStyle = '#ffd9a0'; g.beginPath(); g.ellipse(x, 28, 3.5, 4.5, 0, 0, 7); g.fill(); g.fillStyle = BLK; g.beginPath(); g.arc(x, 28, 2, 0, 7); g.fill(); }
    R(BLK2, 30, 38, 1, 2); R(BLK2, 33, 38, 1, 2); g.fillStyle = '#5a1418'; g.beginPath(); g.ellipse(32, 46, 4, 5, 0, 0, 7); g.fill(); R(BLK2, 18, 16, 28, 1); R(BLK2, 22, 12, 20, 1);
    R(RED, 64, 0, 60, 64); R(RED2, 64, 30, 60, 1);
    poly(BLK, [[70, 0], [88, 0], [79, 22]]); poly(RED3, [[74, 0], [84, 0], [79, 13]]); R(BLK, 64, 0, 60, 3);
    swirl(71, 36, 6, 0.5); swirl(88, 36, 6, 2.6); swirl(103, 20, 7, 1); swirl(115, 38, 6, 3); R(BLK, 78, 22, 2, 30);
    R(BLK, 64, 52, 60, 4); R(RED2, 64, 56, 60, 8); for (const x of [64, 93, 122]) R(BLK, x, 4, 2, 46);
    R(BLK, 0, 64, 64, 16); R(RED, 0, 67, 64, 3); R(RED, 0, 74, 64, 3);
    R(RED, 0, 80, 32, 48); swirl(10, 100, 6, 1); swirl(24, 112, 5, 3); R(BLK, 0, 80, 32, 4); R(BLK, 0, 122, 32, 6);
    R(RED, 32, 80, 32, 48); swirl(44, 96, 6, 2); R(BLK, 32, 112, 32, 16); R(RED3, 32, 110, 32, 2);
    for (const [x0, w] of [[64, 32], [96, 28]]) { R(RED, x0, 64, w, 64); swirl(x0 + 9, 84, 6, 0.4); swirl(x0 + w - 9, 104, 6, 2.4); R(BLK, x0, 118, w, 3); R(RED2, x0, 121, w, 7); R(BLK, x0, 64, 2, 64); }
  },

  // Nick: a bearded face under the helmet, grey-green plate armour with silver chevrons
  nick(g) {
    const { R, poly } = brush(g);
    const PL = '#6f7f78', PL2 = '#4a5856', PL3 = '#93a39c', SIL = '#c4c8d0', DK = '#23292a', TEAL = '#3fb8a0', SKIN = '#d9a878', HAIR = '#2a2018';
    R(SKIN, 0, 0, 64, 64); R(HAIR, 0, 0, 64, 14); R(HAIR, 0, 0, 16, 64); R(HAIR, 48, 0, 16, 64);
    R(HAIR, 20, 40, 24, 24); R(SKIN, 26, 38, 12, 5); R('#7a3a2a', 28, 42, 8, 2); R(HAIR, 24, 36, 16, 3);              // beard and moustache
    R('#1c1410', 23, 26, 6, 3); R('#1c1410', 35, 26, 6, 3); R(HAIR, 22, 22, 8, 2); R(HAIR, 34, 22, 8, 2); R('#c08a60', 31, 28, 2, 7);
    const plate = (x, y, w, h) => { R(PL, x, y, w, h); R(PL3, x, y, w, 1); R(PL2, x, y + h - 1, w, 1); };
    plate(64, 0, 60, 64);
    for (let i = 0; i < 3; i++) { poly(SIL, [[66, 6 + i * 13], [79, 14 + i * 13], [92, 6 + i * 13], [92, 11 + i * 13], [79, 19 + i * 13], [66, 11 + i * 13]]); poly(PL2, [[66, 11 + i * 13], [79, 19 + i * 13], [92, 11 + i * 13], [92, 12 + i * 13], [79, 20 + i * 13], [66, 12 + i * 13]]); }
    R(TEAL, 77, 2, 5, 5); R(PL2, 64, 46, 60, 2); R(DK, 64, 54, 60, 10); R(SIL, 74, 55, 11, 6);
    for (const x of [64, 93, 122]) R(PL2, x, 4, 2, 42); R(DK, 100, 8, 18, 30); R(TEAL, 104, 12, 4, 4); R(TEAL, 112, 12, 4, 4); for (let y = 22; y < 36; y += 4) R(PL2, 101, y, 16, 1);
    R(DK, 0, 64, 64, 16); R(SIL, 0, 66, 64, 2); R(SIL, 0, 76, 64, 2);
    for (const [x0, w] of [[0, 32], [32, 32]]) { plate(x0, 80, w, 48); R(DK, x0, 96, w, 4); R(PL2, x0, 110, w, 1); R(SIL, x0, 80, w, 4); R(DK, x0, 122, w, 6); }
    R(SIL, 32, 112, 32, 4);
    for (const [x0, w] of [[64, 32], [96, 28]]) { plate(x0, 64, w, 64); R(DK, x0, 64, w, 5); R(DK, x0, 90, w, 4); R(SIL, x0, 94, w, 2); R(PL2, x0 + (w >> 1), 69, 1, 21); R(DK, x0, 120, w, 8); R(TEAL, x0 + 4, 102, 4, 4); }
  },
  // Pirates. v 0-2: striped shirt, sash and a gold half-mask like their captain's. v 3-5: gunners in long dark coats.
  pirate(g, v) {
    const { R, poly } = brush(g);
    const gun = v >= 3, k = v % 3;
    const SKIN = ['#d9a066', '#b9794a', '#e0b080'][k], SKIN2 = ['#b9824e', '#99603a', '#c09468'][k], GOLD = '#e0a81c', GOLD2 = '#a87a10', BRN = '#5a3a22', WHT = '#ece6d6';
    R(SKIN, 0, 0, 64, 64); R(SKIN2, 0, 46, 64, 18); R('#3a2a1a', 0, 0, 64, 10); R('#3a2a1a', 0, 0, 8, 40); R('#3a2a1a', 56, 0, 8, 40);
    R('#3a2018', 24, 46, 16, 8); R('#5a2a1a', 27, 44, 10, 2); R(SKIN2, 15, 28, 3, 5); R(SKIN2, 47, 28, 3, 5);
    if (gun) { R('#1c1410', 22, 25, 7, 4); R('#1c1410', 35, 25, 7, 4); R('#3a2018', 22, 39, 20, 3); }
    else { R(GOLD, 14, 21, 36, 11); R(GOLD2, 14, 31, 36, 1); poly('#120c08', [[20, 24], [29, 26], [28, 29], [20, 28]]); poly('#120c08', [[44, 24], [35, 26], [36, 29], [44, 28]]); }
    if (gun) {
      const COAT = ['#22304f', '#5a1c22', '#1f3a2a'][k], COAT2 = ['#16203a', '#3f1218', '#14281c'][k];
      R(COAT, 64, 0, 60, 64); R(COAT2, 64, 0, 60, 4); R(WHT, 75, 2, 9, 14); R('#c8c0ac', 77, 6, 5, 1); R('#c8c0ac', 77, 10, 5, 1);
      for (let y = 18; y < 50; y += 7) { R(GOLD, 73, y, 2, 2); R(GOLD, 84, y, 2, 2); } R(COAT2, 79, 16, 1, 40);
      poly(BRN, [[66, 4], [71, 4], [92, 50], [87, 50]]); R(GOLD, 78, 26, 4, 4); for (const x of [64, 93, 122]) R(COAT2, x, 4, 2, 50); R(COAT2, 64, 54, 60, 10);
      R(COAT, 0, 80, 32, 48); R(GOLD, 0, 118, 32, 3); R(COAT2, 0, 121, 32, 7); R(COAT2, 16, 80, 1, 38);
      R(COAT, 32, 80, 32, 30); R(GOLD, 32, 108, 32, 3); R(WHT, 32, 111, 32, 6); R(SKIN, 32, 117, 32, 11);
      R('#2a2a33', 96, 64, 28, 64); R('#1c1c24', 110, 64, 1, 64); R(GOLD, 96, 122, 28, 2);
      R(WHT, 64, 64, 32, 44); R('#c8c0ac', 64, 84, 32, 1); R('#15131a', 64, 108, 32, 20); R(GOLD, 68, 112, 6, 5);
    } else {
      const STR = ['#c0392b', '#2a5a9c', '#22242a'][k];
      R(WHT, 64, 0, 60, 64); for (let y = 2; y < 50; y += 8) R(STR, 64, y, 60, 4);
      poly(SKIN, [[74, 0], [84, 0], [79, 16]]); poly(BRN, [[90, 2], [94, 2], [70, 50], [66, 50]]); R(GOLD, 77, 24, 4, 4);
      R('#a8201c', 64, 48, 60, 9); R('#7a1410', 64, 56, 60, 1); R(BRN, 64, 57, 60, 7);
      R(WHT, 0, 80, 32, 22); for (let y = 82; y < 102; y += 8) R(STR, 0, y, 32, 4); R(SKIN, 0, 102, 32, 26); R(SKIN2, 0, 102, 32, 1);
      R(SKIN, 32, 80, 32, 48); R(BRN, 32, 108, 32, 8); R(GOLD, 44, 110, 4, 4); R(SKIN2, 32, 100, 32, 1);
      R('#c9a45c', 96, 64, 28, 64); R('#a8853f', 110, 64, 1, 64); R('#a8853f', 99, 88, 8, 9); R('#7a5a2a', 99, 88, 8, 1); R('#a8853f', 96, 118, 28, 2);
      R('#c9a45c', 64, 64, 32, 22); R(BRN, 64, 86, 32, 42); R('#7a5230', 64, 86, 32, 6); R('#3a2414', 64, 122, 32, 6); R(GOLD, 68, 100, 5, 4);
    }
    R(BRN, 0, 64, 64, 16); R(GOLD, 12, 66, 9, 12); R(BRN, 14, 68, 5, 8); R('#3a2414', 0, 64, 64, 2);
  },

  // The Noodle: gold face under an orange cap, long studded orange jacket over a red shirt
  noodle(g) {
    const { R, poly } = brush(g);
    const GOLD = '#e8b820', GOLD2 = '#b88a10', ORG = '#f06a10', ORG2 = '#c04a08', RED = '#d02020', CRM = '#ffe9a0', YEL = '#f0a010';
    R(GOLD, 0, 0, 64, 64); R(GOLD2, 0, 46, 64, 18); R(ORG, 0, 0, 64, 14); R(ORG2, 0, 13, 64, 2);
    R('#1c1410', 23, 24, 5, 5); R('#1c1410', 36, 24, 5, 5); R('#fff', 24, 25, 2, 2); R('#fff', 37, 25, 2, 2);
    g.strokeStyle = '#7a3a10'; g.lineWidth = 2; g.beginPath(); g.arc(32, 38, 9, 0.3, 2.85); g.stroke(); R(GOLD2, 30, 30, 4, 5); R(GOLD2, 14, 26, 3, 6); R(GOLD2, 47, 26, 3, 6);
    R(ORG, 64, 0, 60, 64); R(RED, 72, 0, 15, 56); R('#a01515', 79, 0, 1, 56); poly(ORG2, [[72, 0], [75, 0], [79, 18], [75, 40], [72, 56]]); poly(ORG2, [[87, 0], [84, 0], [80, 18], [84, 40], [87, 56]]);
    for (let y = 3; y < 58; y += 5) { R(CRM, 69, y, 2, 2); R(CRM, 88, y, 2, 2); } R(ORG2, 64, 0, 60, 3); for (const x of [64, 94, 122]) R(ORG2, x, 4, 2, 54); R(ORG2, 109, 4, 1, 54);
    for (let y = 8; y < 56; y += 6) R(CRM, 102, y, 2, 2); R(ORG2, 64, 58, 60, 6);
    R(RED, 0, 64, 64, 16); R(CRM, 12, 66, 9, 12); R(RED, 14, 68, 5, 8);
    R(ORG, 0, 80, 32, 48); for (let y = 84; y < 124; y += 6) { R(CRM, 0, y, 2, 2); R(CRM, 15, y, 2, 2); R(CRM, 30, y, 2, 2); } R(ORG2, 0, 124, 32, 4);
    R(ORG, 32, 80, 32, 26); R(CRM, 32, 104, 32, 3); R('#f2d21c', 32, 107, 32, 21); R(GOLD2, 32, 118, 32, 1);
    R(YEL, 96, 64, 28, 64); R('#c88008', 110, 64, 1, 64); R(ORG, 96, 64, 28, 4);
    R(YEL, 64, 64, 32, 30); R(ORG, 64, 94, 32, 34); R(ORG2, 64, 94, 32, 3); R(CRM, 68, 104, 4, 4); R(ORG2, 64, 122, 32, 6);
  },

  // Gold Devil: a gold mask with a red grin, dark coat trimmed in gold, tan scarf and trousers, red boots
  golddevil(g) {
    const { R, poly } = brush(g);
    const GOLD = '#e8c020', GOLD2 = '#a8880c', GOLD3 = '#fff0a0', RED = '#d01c1c', COAT = '#2a3028', COAT2 = '#181c18', TAN = '#c9a45c', TAN2 = '#a8853f', MAR = '#6a2a2a';
    R(GOLD, 0, 0, 64, 64); R(GOLD2, 0, 48, 64, 16); R(GOLD3, 26, 8, 12, 2); R('#2a2018', 0, 0, 10, 64); R('#2a2018', 54, 0, 10, 64);
    poly(RED, [[19, 22], [30, 26], [29, 30], [19, 27]]); poly(RED, [[45, 22], [34, 26], [35, 30], [45, 27]]); poly('#120808', [[22, 24], [28, 26], [27, 28], [22, 27]]); poly('#120808', [[42, 24], [36, 26], [37, 28], [42, 27]]);
    R(GOLD2, 30, 30, 4, 7); poly('#5a0c0c', [[20, 40], [44, 40], [40, 52], [24, 52]]); for (let i = 0; i < 6; i++) { poly('#fff', [[21 + i * 3.8, 40], [24 + i * 3.8, 40], [22.5 + i * 3.8, 45]]); poly('#fff', [[23 + i * 3.3, 52], [26 + i * 3.3, 52], [24.5 + i * 3.3, 48]]); }
    poly(GOLD2, [[14, 18], [20, 14], [22, 20]]); poly(GOLD2, [[50, 18], [44, 14], [42, 20]]);
    R(COAT, 64, 0, 60, 64); R(TAN, 70, 0, 19, 20); R(TAN2, 70, 8, 19, 1); R(TAN2, 70, 14, 19, 1); poly(TAN, [[74, 20], [82, 20], [80, 44], [76, 44]]);
    R(GOLD, 68, 20, 2, 36); R(GOLD, 89, 20, 2, 36); for (let y = 24; y < 54; y += 7) { R(GOLD, 71, y, 2, 2); R(GOLD, 86, y, 2, 2); }
    R(MAR, 64, 46, 60, 8); R('#4a1c1c', 64, 53, 60, 1); for (const x of [64, 93, 122]) R(GOLD, x, 4, 2, 40); R(COAT2, 109, 4, 1, 40); R(COAT2, 64, 56, 60, 8); R(GOLD, 64, 62, 60, 2);
    R(MAR, 0, 64, 64, 16); R(GOLD, 11, 66, 10, 12); R(MAR, 13, 68, 6, 8); R('#4a1c1c', 0, 64, 64, 2);
    R(COAT, 0, 80, 32, 48); R(COAT2, 16, 80, 1, 40); R(GOLD, 0, 120, 32, 3); R(COAT2, 0, 123, 32, 5);
    R(COAT, 32, 80, 32, 24); R(GOLD, 32, 102, 32, 3); R('#b08a6a', 32, 105, 32, 23); for (let y = 108; y < 128; y += 5) R('#8a6a50', 32, y, 32, 1);
    R(TAN, 96, 64, 28, 64); R(TAN2, 110, 64, 1, 64); R(TAN2, 96, 100, 28, 1); R(GOLD, 96, 64, 28, 2);
    R(TAN, 64, 64, 32, 18); R(RED, 64, 82, 32, 46); R('#f04a3a', 64, 82, 32, 5); R('#8a1010', 64, 87, 32, 1); R('#8a1010', 64, 120, 32, 8); R('#f04a3a', 70, 96, 3, 16);
  },
  // Crabs: the face slot is the whole carapace (spotted shell above, pale belly below). v 0-2 brawlers, v 3-5 bubble crabs.
  crab(g, v) {
    const { R } = brush(g);
    const gun = v >= 3, k = v % 3;
    const SH = gun ? ['#3d8fd1', '#2aa8a0', '#7a5ad0'][k] : ['#e2552d', '#f08a1c', '#b8283a'][k];
    const SH2 = gun ? ['#235d8f', '#167068', '#4a348a'][k] : ['#a8341a', '#b85c0c', '#7a1422'][k];
    const SH3 = gun ? ['#8fc8f2', '#7fe0d8', '#b8a0f2'][k] : ['#f29a6a', '#f8c070', '#e86a7a'][k];
    const BEL = gun ? '#dcecf4' : '#f6e2c4', BEL2 = gun ? '#a8c4d4' : '#d8b890';
    const dot = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    R(SH, 0, 0, 64, 36); R(BEL, 0, 36, 64, 28); R(SH2, 0, 34, 64, 2);
    for (const [x, y, r] of [[10, 14, 4], [24, 9, 3], [40, 12, 4], [54, 16, 3], [32, 22, 3], [16, 26, 2], [48, 26, 2], [4, 24, 2], [60, 8, 2]]) { dot(SH2, x, y, r); dot(SH3, x - 1, y - 1, r * 0.4); }
    for (const y of [44, 52, 60]) R(BEL2, 0, y, 64, 1);
    R('#2a1410', 27, 38, 10, 5); R(BEL2, 31, 38, 2, 5);
    if (gun) { dot(SH3, 19, 42, 6); dot(SH3, 45, 42, 6); dot('#16242c', 32, 41, 3.5); }
    R(BEL, 64, 0, 60, 64); for (let y = 8; y < 64; y += 9) R(BEL2, 64, y, 60, 1);
    R(SH2, 0, 64, 64, 16);
    R(SH, 0, 80, 32, 48); R(SH3, 0, 118, 32, 4); R(SH2, 0, 122, 32, 6); dot(SH2, 8, 94, 3); dot(SH2, 24, 104, 2);
    R(SH, 32, 80, 32, 48); R(SH3, 32, 80, 32, 3); for (let y = 90; y < 124; y += 9) { R(SH2, 38, y, 3, 3); R(SH2, 54, y + 4, 3, 3); }
    R(SH, 96, 64, 28, 64); R(SH3, 96, 116, 28, 4); R(SH2, 96, 120, 28, 8); R(SH2, 110, 64, 1, 52);
    R(SH, 64, 64, 32, 64); R(SH3, 64, 64, 32, 3); R(SH2, 64, 102, 32, 26);
  },

  // Deep Sea: riveted silver helmet with a red lens, brass collar, blue suit with leather straps, gold gloves and boots
  diver(g) {
    const { R, poly } = brush(g);
    const SIL = '#c8ccd2', SIL2 = '#8a9099', SIL3 = '#eef0f4', GOLD = '#e0a81c', GOLD2 = '#a87a10', BLU = '#2a3fd8', BLU2 = '#1c2a9a', BLU3 = '#4a62f0', LEA = '#8a4a2a', LEA2 = '#5a2e18';
    const dot = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    R(SIL, 0, 0, 64, 64); R(SIL3, 0, 5, 64, 3); R(SIL2, 0, 50, 64, 14); R(GOLD, 0, 54, 64, 4);
    for (let x = 2; x < 64; x += 6) { R(SIL2, x, 13, 2, 2); R(GOLD2, x, 59, 2, 2); }
    dot(GOLD, 32, 30, 14); dot(GOLD2, 32, 30, 11.5); dot('#3a0808', 32, 30, 10);
    for (const x of [9, 55]) { dot(GOLD, x, 30, 6.5); dot('#16242c', x, 30, 4.5); dot('#5a7a8a', x - 1, 29, 1.5); }
    for (let x = 24; x <= 40; x += 4) R(SIL2, x, 46, 2, 5);
    R(BLU, 64, 0, 60, 64); R(BLU2, 64, 30, 60, 1); R(BLU2, 64, 44, 60, 1); R(BLU3, 67, 20, 2, 8); R(BLU3, 90, 36, 2, 6);
    R(GOLD, 64, 0, 60, 13); R(GOLD2, 64, 12, 60, 2); for (let x = 66; x < 124; x += 6) R(GOLD2, x, 5, 2, 2);
    poly(LEA, [[68, 14], [73, 14], [92, 56], [87, 56]]); poly(LEA, [[90, 14], [85, 14], [66, 56], [71, 56]]); R(GOLD, 77, 31, 5, 6); R(GOLD2, 78, 33, 3, 2);
    R(SIL2, 100, 16, 18, 34); R(LEA2, 100, 26, 18, 3); R(LEA2, 100, 40, 18, 3);
    for (const x of [64, 94, 122]) R(BLU2, x, 14, 2, 50);
    R(LEA, 0, 64, 64, 16); R(LEA2, 0, 64, 64, 2); for (let x = 2; x < 64; x += 10) { R(SIL2, x, 68, 6, 9); R(SIL, x, 68, 6, 2); } R(GOLD, 28, 67, 8, 11); R(GOLD2, 30, 70, 4, 5);
    R(BLU, 0, 80, 32, 48); R(BLU2, 0, 94, 32, 1); R(BLU2, 0, 112, 32, 1); R(LEA, 0, 100, 32, 4); R(GOLD, 6, 100, 4, 4); R(BLU3, 4, 84, 2, 10);
    R(BLU, 32, 80, 32, 18); R(SIL, 32, 96, 32, 4); R(GOLD, 32, 100, 32, 28); R(GOLD2, 32, 110, 32, 1); R(GOLD2, 32, 120, 32, 1);
    R(BLU, 96, 64, 28, 64); R(BLU2, 110, 64, 1, 64); R(BLU2, 96, 86, 28, 1); R(LEA, 96, 102, 28, 4); R(BLU3, 99, 110, 9, 12); R(BLU2, 99, 110, 9, 1);
    R(BLU, 64, 64, 32, 22); R(SIL, 64, 84, 32, 3); R(GOLD, 64, 87, 32, 41); R(GOLD2, 64, 98, 32, 2); R(GOLD2, 64, 110, 32, 2); R(LEA2, 64, 122, 32, 6); R(SIL, 70, 100, 4, 8);
  },

  // Evil Shark: white scales, grey beak, purple eyes and a gold crest; studded chest plate, gold trim, clawed feet
  evilshark(g) {
    const { R, poly } = brush(g);
    const WHT = '#f2f2f2', WH2 = '#c4c8d2', GRY = '#6a6470', GRY2 = '#4a4450', GOLD = '#e0a81c', GOLD2 = '#a87a10', PUR = '#a050ff', STUD = '#d98a1c', PNT = '#5a4a52', PNT2 = '#3e3238';
    const dot = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const scales = (x0, y0, w, h, c) => {
      g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.strokeStyle = c; g.lineWidth = 1;
      for (let y = y0 + 3, row = 0; y < y0 + h + 3; y += 5, row++) for (let x = x0 + (row % 2 ? 0 : 3); x < x0 + w + 3; x += 6) { g.beginPath(); g.arc(x, y, 3, 0.2, Math.PI - 0.2); g.stroke(); }
      g.restore();
    };
    R(WHT, 0, 0, 64, 64); scales(0, 0, 64, 64, WH2);
    poly(GRY, [[19, 30], [45, 30], [41, 60], [23, 60]]); R(GRY2, 22, 47, 20, 2); for (let x = 23; x < 41; x += 4) poly('#ffffff', [[x, 49], [x + 3, 49], [x + 1.5, 53]]);
    poly('#1c1024', [[14, 20], [29, 25], [28, 31], [14, 28]]); poly('#1c1024', [[50, 20], [35, 25], [36, 31], [50, 28]]);
    poly(PUR, [[16, 22], [27, 26], [26, 29], [16, 27]]); poly(PUR, [[48, 22], [37, 26], [38, 29], [48, 27]]);
    R(GOLD, 29, 0, 6, 22); R(GOLD2, 31, 0, 2, 22); for (const x of [5, 8, 11, 52, 55, 58]) R(GRY, x, 32, 1, 10);
    R(WHT, 64, 0, 60, 64); scales(64, 0, 60, 64, WH2);
    R('#ffffff', 68, 6, 23, 42); R(GOLD, 68, 6, 23, 2); R(GOLD, 68, 46, 23, 2); R(GOLD, 68, 6, 2, 42); R(GOLD, 89, 6, 2, 42);
    for (const x of [73, 79.5, 86]) for (const y of [15, 27, 39]) { dot(GOLD2, x, y + 0.6, 2.4); dot(STUD, x, y, 2); dot('#ffd27a', x - 0.6, y - 0.6, 0.8); }
    R(GOLD, 64, 0, 60, 5); R(GOLD2, 64, 4, 60, 1); R(GOLD, 64, 56, 60, 8); for (let x = 66; x < 124; x += 6) dot(GOLD2, x, 62, 2.5);
    R(GOLD, 0, 64, 64, 16); R(GOLD2, 0, 64, 64, 2); R(GOLD2, 0, 78, 64, 2); R(PUR, 13, 67, 7, 9); R('#e0c0ff', 14, 68, 2, 2);
    R(WHT, 0, 80, 32, 48); scales(0, 80, 32, 48, WH2); R(GOLD, 0, 80, 32, 5); R(GOLD2, 0, 122, 32, 6);
    R(WHT, 32, 80, 32, 48); scales(32, 80, 32, 24, WH2); R(GOLD, 32, 102, 32, 9); R(GOLD2, 32, 110, 32, 1); R(GRY, 32, 111, 32, 17);
    R(PNT, 96, 64, 28, 64); scales(96, 64, 28, 56, PNT2); R(GOLD, 96, 120, 28, 8);
    R(WHT, 64, 64, 32, 64); scales(64, 70, 32, 40, WH2); R(GOLD, 64, 64, 32, 6); R(GRY, 64, 110, 32, 18); for (const x of [67, 73, 79]) R(GOLD, x, 119, 4, 9);
  },
  // Croc Bots: a green croc head on a grey robot body with tan belly plates. v 0-2 are the regular bots, v 9 is The Croc Bot.
  croc(g, v) {
    const { R, poly } = brush(g);
    const boss = v === 9, k = v % 3;
    const GR = boss ? '#5a8a3a' : ['#4c9a3a', '#3a8a5a', '#7a9a2a'][k], GR2 = boss ? '#3a6224' : ['#2f6a24', '#22603a', '#566e18'][k], GR3 = boss ? '#8ab85a' : ['#7ac45a', '#62b884', '#a8c84a'][k];
    const TAN = '#d9c08a', TAN2 = '#b09860', GY = '#6a7076', GY2 = '#4a5056', GY3 = '#8a9098', EYE = boss ? '#ffe600' : ['#ffe600', '#ff8a1c', '#ff3a3a'][k];
    const dot = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    R(GR, 0, 0, 64, 64); for (let y = 2, row = 0; y < 42; y += 6, row++) for (let x = row % 2 ? 1 : 4; x < 64; x += 6) R(GR2, x, y, 2, 2);
    R(GR3, 0, 44, 64, 20); R(TAN, 18, 46, 28, 18); R(GR2, 0, 42, 64, 2);
    for (let x = 10; x < 54; x += 5) poly('#f4f1e6', [[x, 44], [x + 3, 44], [x + 1.5, 49]]);
    for (const x of [20, 44]) { R(GR2, x - 7, 14, 14, 3); dot('#101008', x, 22, 5.5); dot(EYE, x, 22, 4.5); R('#101008', x - 0.75, 18, 1.5, 8); }
    if (boss) { R('#2a4a18', 38, 31, 12, 2); R('#2a4a18', 42, 28, 2, 8); }                                       // an old scar
    R(GY, 64, 0, 60, 64); for (let x = 66; x < 124; x += 8) { R(GY3, x, 12, 2, 2); R(GY3, x, 50, 2, 2); }
    R(GR, 64, 0, 60, 8); R(GR2, 64, 7, 60, 1);
    for (let i = 0; i < 5; i++) { R(TAN, 68, 10 + i * 9, 23, 8); R(TAN2, 68, 17 + i * 9, 23, 1); R('rgba(255,255,255,.25)', 68, 10 + i * 9, 23, 1); }
    for (const x of [64, 94, 122]) R(GY2, x, 8, 2, 48);
    R(GR2, 107, 8, 5, 48); for (let y = 10; y < 54; y += 7) R(GR3, 108, y, 3, 3);
    R(GY2, 64, 56, 60, 8);
    R(GY2, 0, 64, 64, 16); R(GY3, 0, 66, 64, 2); R('#e0a81c', 13, 68, 7, 8); for (let x = 2; x < 64; x += 9) R(GY3, x, 74, 2, 2);
    R(GY, 0, 80, 32, 48); R(GY3, 0, 80, 32, 4); R(GY2, 0, 100, 32, 3); R(GY2, 0, 120, 32, 8); R(GY3, 6, 86, 4, 10); R(GY3, 22, 104, 4, 12);
    R(GY, 32, 80, 32, 48); R(GY2, 32, 92, 32, 2); R(GR, 32, 108, 32, 20); R(GR2, 32, 108, 32, 2);
    if (boss) for (let i = 0; i < 5; i++) { poly('#f2b01c', [[i * 8 - 4, 116], [i * 8, 116], [i * 8 + 4, 104], [i * 8, 104]]); poly('#f2b01c', [[32 + i * 8 - 4, 92], [32 + i * 8, 92], [32 + i * 8 + 4, 84], [32 + i * 8, 84]]); }   // hazard stripes
    R(GY, 96, 64, 28, 64); R(GY2, 110, 64, 1, 64); R(GY3, 99, 72, 5, 20); R(GY2, 96, 116, 28, 12);
    R(GY, 64, 64, 32, 64); R(GY3, 64, 64, 32, 5); R(GY2, 64, 86, 32, 2); R(GR, 64, 108, 32, 20); R(GR2, 64, 108, 32, 2); for (const x of [67, 73, 79]) R('#f4f1e6', x, 120, 3, 8);
  },
  crocboss(g) { PAINT.croc(g, 9); },

  // Shark Bots: white and gold like Evil Shark, with a red visor
  shark(g, v) {
    const { R, poly } = brush(g);
    const k = v % 3;
    const WHT = ['#f2f2f2', '#e8ecf2', '#f4f0e6'][k], WH2 = '#c4c8d2', GRY = '#6a6470', GRY2 = '#4a4450', GOLD = ['#e0a81c', '#d8b040', '#e89a1c'][k], GOLD2 = '#a87a10', REDV = '#ff2a3a';
    R(WHT, 0, 0, 64, 64); R(WH2, 0, 40, 64, 24); R('#101014', 10, 20, 44, 10); R(REDV, 12, 22, 40, 6); R('#ff9aa0', 14, 23, 10, 1);
    for (const x of [3, 6, 9, 54, 57, 60]) R(GRY, x, 34, 1, 10);
    R(GRY, 20, 46, 24, 7); for (let x = 20; x < 44; x += 4) poly('#ffffff', [[x, 46], [x + 3, 46], [x + 1.5, 51]]); R(WH2, 31, 0, 2, 18);
    R(WHT, 64, 0, 60, 64); R(GOLD, 64, 0, 60, 5); R(WH2, 64, 30, 60, 1); R(WH2, 79, 5, 1, 50);
    poly(GOLD, [[72, 38], [87, 38], [83, 16]]); R(GOLD2, 72, 38, 15, 2);
    for (const x of [64, 94, 122]) R(GOLD, x, 6, 2, 46); for (let y = 14; y < 46; y += 6) R(GRY, 102, y, 14, 2);
    R(GRY, 64, 54, 60, 10); R(GOLD, 64, 54, 60, 2);
    R(GOLD, 0, 64, 64, 16); R(GOLD2, 0, 64, 64, 2); R(GOLD2, 0, 78, 64, 2); R(REDV, 13, 68, 7, 8);
    R(WHT, 0, 80, 32, 48); R(GOLD, 0, 80, 32, 5); R(WH2, 0, 100, 32, 1); R(GRY, 0, 120, 32, 8);
    R(WHT, 32, 80, 32, 48); R(GOLD, 32, 96, 32, 4); R(GRY, 32, 114, 32, 14); R(WH2, 32, 88, 32, 1);
    R(GRY, 96, 64, 28, 64); R(GRY2, 110, 64, 1, 64); R(WHT, 99, 70, 9, 26); R(GOLD, 96, 120, 28, 8);
    R(WHT, 64, 64, 32, 64); R(GOLD, 64, 64, 32, 5); R(WH2, 64, 90, 32, 1); R(GRY, 64, 110, 32, 18); R(GOLD, 64, 108, 32, 2);
  },
};

// Model faces +X. Width is along Z. Joints swing by rotating around Z.
// Limbs are two tapered segments each (shoulder/elbow, hip/knee) so fighters can hold a real stance.
const templates = new Map();
const STYLES = { fish: 'fish', necro: 'necro', train: 'train', gundarax: 'gundarax', motion: 'motion', yann: 'yann', gorilla: 'gorilla', tribomb: 'tribomb', prober: 'prober', nick: 'nick', noodle: 'noodle', golddevil: 'golddevil', diver: 'diver', evilshark: 'evilshark', crocboss: 'crocboss' };
const styleOf = (look) => (['biker', 'robot', 'pirate', 'crab', 'croc', 'shark'].includes(look.kind) ? look.kind + (look.gun ? 'gun' : '') : STYLES[look.kind] || null);

export function makeRig(look) {
  const key = JSON.stringify(look);
  if (!templates.has(key)) templates.set(key, buildRig(look));
  const root = templates.get(key).clone(true);
  const rig = { root, weapon: !!look.weapon, style: styleOf(look), flashed: false, meshes: [], pulse: [], tags: {} };
  for (const n of BONES) rig[n] = root.getObjectByName(n);
  for (const n of ['wingL', 'wingR', 'swayHi', 'swayLo', 'tail']) { const o = root.getObjectByName(n); if (o) rig[n] = o; }
  root.traverse((o) => {
    if (!o.isMesh || o.userData.outline) return;
    if (o.userData.pulse) { o.material = o.material.clone(); rig.pulse.push({ mat: o.material, base: o.material.color.clone() }); }
    if (o.userData.tag) (rig.tags[o.userData.tag] ||= []).push(o);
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
  const thighs = [], shinParts = [], upperArms = [], foreParts = [], extraBones = [];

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
  // Cloth that hangs down the back swings as the character moves. It goes on one of two extra bones, hinged at the
  // shoulders (capes) or at the waist (coat tails), which poseRig tilts back with the stride.
  const sway = {};
  const hang = (mesh, kind) => {
    kind ||= mesh.position.y + mesh.scale.y / 2 > 0.4 ? 'swayHi' : 'swayLo';
    if (!sway[kind]) { const g = sway[kind] = grp(kind); g.position.set(kind === 'tail' ? -0.22 : -0.26, kind === 'swayHi' ? 0.8 : kind === 'tail' ? 0.03 : 0.1, 0); upper.add(g); extraBones.push(g); }
    mesh.position.x -= sway[kind].position.x; mesh.position.y -= sway[kind].position.y;
    sway[kind].add(mesh);
    return mesh;
  };
  const cape = (c, stripes) => {
    hang(B(0.06, 1.15, 0.95, c, -0.31, 0.2, 0), 'swayHi');
    if (stripes) stripes.forEach((sc, i) => hang(B(0.07, 0.14, 0.97, sc, -0.315, 0.62 - i * 0.28, 0), 'swayHi'));
  };
  const pads = (c, size = 0.2) => { for (const z of [-1, 1]) upper.add(Ball(size, c, 0, 0.76, z * (0.4 * L.wide + 0.1))); };
  const shins = (c) => { for (const k of [kneeL, kneeR]) k.add(P(0.145, 0.115, 0.26, c, 0.01, -0.2, 0, 5)); };
  const cuffs = (c) => { for (const f of [foreL, foreR]) f.add(P(0.115, 0.105, 0.14, c, 0, -0.24, 0, 5)); };
  const hood = (c) => { head.add(dome(0.29, c, -0.05, 0.25, 0)); head.add(P(0.29, 0.25, 0.2, c, -0.07, 0.16, 0)); };

  // helpers for heroes built to the full standard: a painted atlas, textured body parts, and live glowing parts
  let A = null;
  const paint = (kind, v = 0) => { A = atlas(kind, v); litMat = A.mat; };
  const tx = (m, r, cap) => { m.userData.tex = A.rect[r]; if (cap !== undefined) m.userData.cap = new THREE.Color(cap); return m; };
  // live parts keep their own material: untagged ones pulse with the power bar, tagged ones are switched on by the game
  const live = (m, c, tag) => { m.material = new THREE.MeshBasicMaterial({ color: c }); m.userData.keep = true; if (tag) { m.userData.tag = tag; m.visible = false; } else m.userData.pulse = true; return m; };
  const wrap = (o = {}) => {
    tx(skull, 'face'); tx(chest, 'chest', L.shirt);
    thighs.forEach((m) => tx(m, 'thigh', L.pants)); shinParts.forEach((m) => tx(m, 'shin', L.pants));
    upperArms.forEach((m) => tx(m, 'arm', L.sleeve ?? L.shirt));
    if (o.fore) foreParts.forEach((m) => tx(m, 'fore', L.fore ?? L.skin));
  };
  // lit parts that stay separate so the game can show or hide them (a helmet that comes off, hair underneath)
  const keepTag = (m, tag, visible = true) => { m.userData.keep = true; m.userData.tag = tag; m.visible = visible; m.castShadow = true; return m; };
  const beltBand = (cap) => upper.add(tx(flat(P(0.318, 0.3, 0.11, 0xffffff, 0, 0.19, 0, 8)), 'belt', cap));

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
    case 'necro': {
      // skull sorcerer: purple hood with a gold rim, spiked gold shoulders, huge gold claws, and the staff
      const PUR = L.shirt, BONE = 0xd8d4c4, EYE = 0x7dff6b, G2 = 0xa87a10;
      paint('necro'); wrap({ fore: true });
      hood(PUR);
      head.add(P(0.294, 0.294, 0.05, GOLD, 0.1, 0.27, 0, 8).rotateZ(Math.PI / 2));             // gold rim around the face
      head.add(B(0.1, 0.13, 0.2, BONE, 0.2, 0.09, 0));                                           // jaw
      for (const z of [-0.09, 0.09]) head.add(live(Ball(0.045, EYE, 0.222, 0.3, z, true), EYE)); // light in the eye sockets
      upper.add(P(0.15, 0.19, 0.1, GOLD, 0, 0.83, 0, 8));
      for (const s of [-1, 1]) {
        const z = s * 0.52;
        upper.add(Ball(0.17, GOLD, 0, 0.74, z));
        const pl = B(0.4, 0.07, 0.32, GOLD, 0, 0.82, z + s * 0.04); pl.rotation.x = s * 0.6; upper.add(pl);
        const rim = B(0.42, 0.04, 0.05, G2, 0, 0.74, s * 0.7); rim.rotation.x = s * 0.6; upper.add(rim);
        for (const [x, tilt] of [[-0.13, 0.3], [0, 0], [0.13, -0.3]]) { const sp = P(0.005, 0.05, 0.24, GOLD, x, 0.88, z + s * 0.2, 4); sp.rotation.z = tilt; sp.rotation.x = s * 1.05; upper.add(sp); }
      }
      beltBand(GOLD);
      for (const f of [foreL, foreR]) {
        f.add(P(0.127, 0.117, 0.14, GOLD, 0, -0.22, 0, 8));
        f.add(B(0.21, 0.17, 0.27, GOLD, 0.01, -0.43, 0));
        for (const z of [-0.105, -0.035, 0.035, 0.105]) { const c = P(0.04, 0.004, 0.32, GOLD, 0.07, -0.67, z, 4); c.rotation.z = 0.28; f.add(c); }
        const th = P(0.035, 0.004, 0.2, GOLD, -0.09, -0.56, 0, 4); th.rotation.z = -0.55; f.add(th);
      }
      // the staff, with a glowing skull-light in a gold cage
      foreR.add(B(0.07, 1.35, 0.07, 0x4a3320, 0, -1.16, 0));
      foreR.add(P(0.1, 0.05, 0.14, GOLD, 0, -1.84, 0, 8));
      foreR.add(live(Ball(0.16, EYE, 0, -2.02, 0, true), EYE));
      for (const [x, z] of [[0.13, 0], [-0.13, 0], [0, 0.13], [0, -0.13]]) foreR.add(B(0.03, 0.26, 0.03, GOLD, x, -2.02, z));
      for (const k of [kneeL, kneeR]) { k.add(P(0.005, 0.08, 0.17, GOLD, 0.11, 0.0, 0, 4)); k.add(B(0.2, 0.1, 0.26, GOLD, 0.2, -seg + 0.09, 0)); }
      break;
    }
    case 'train': {
      // the heavy: thick gold plate with red in the gaps, gas mask, and a double launcher on the back
      const RED = L.skin, G2 = 0xa87a10, DK = 0x1c1810, EYE = 0xffe14a;
      paint('train'); wrap({ fore: true });
      hood(GOLD);
      head.add(B(0.15, 0.21, 0.27, GOLD, 0.2, 0.13, 0)); head.add(B(0.05, 0.15, 0.2, DK, 0.28, 0.13, 0));
      for (const z of [-0.18, 0.18]) { head.add(P(0.08, 0.08, 0.1, GOLD, 0.17, 0.11, z, 8).rotateX(Math.PI / 2)); head.add(P(0.05, 0.05, 0.12, DK, 0.17, 0.11, z, 8).rotateX(Math.PI / 2)); }
      for (const z of [-0.09, 0.09]) head.add(live(B(0.04, 0.05, 0.08, EYE, 0.226, 0.31, z, true), EYE));
      upper.add(P(0.17, 0.21, 0.1, GOLD, 0, 0.83, 0, 8));
      for (const s of [-1, 1]) {
        const z = s * (0.4 * L.wide + 0.12);
        upper.add(Ball(0.24, GOLD, 0, 0.74, z)); upper.add(P(0.26, 0.26, 0.05, G2, 0, 0.65, z, 8));
        upper.add(B(0.12, 0.25, 0.36, GOLD, 0.22, 0.61, s * 0.2));                                // chest plates
        const hip = B(0.07, 0.3, 0.32, GOLD, 0.17, -0.1, s * 0.21); hip.rotation.z = -0.15; upper.add(hip);
        upper.add(B(0.07, 0.3, 0.3, GOLD, -0.17, -0.1, s * 0.21));
      }
      beltBand(RED);
      const launcher = new THREE.Group();                                                          // two barrels over the right shoulder
      for (const z of [-0.09, 0.09]) { launcher.add(P(0.085, 0.085, 1.15, 0xc9960f, 0, 0.3, z, 8)); launcher.add(P(0.06, 0.06, 0.04, DK, 0, 0.89, z, 8)); }
      launcher.add(B(0.24, 0.5, 0.36, 0xc9960f, 0, -0.2, 0)); launcher.add(B(0.26, 0.08, 0.38, G2, 0, 0.1, 0)); launcher.add(B(0.26, 0.08, 0.38, G2, 0, 0.62, 0));
      launcher.position.set(-0.37, 0.55, 0.3); launcher.rotation.z = 0.22;
      upper.add(launcher);
      for (const f of [foreL, foreR]) { f.add(P(0.132, 0.122, 0.2, GOLD, 0, -0.2, 0, 8)); f.add(B(0.21, 0.12, 0.23, GOLD, 0.02, -0.44, 0)); }
      foreL.add(Ball(0.19, 0xd81b78, 0.03, -0.56, 0)); foreL.add(P(0.196, 0.196, 0.05, 0x3fa0ff, 0.03, -0.56, 0, 8));   // grenade
      for (const k of [kneeL, kneeR]) { k.add(Ball(0.155, GOLD, 0.04, 0, 0)); k.add(B(0.2, 0.12, 0.27, RED, 0.2, -seg + 0.09, 0)); k.add(B(0.47, 0.03, 0.285, G2, 0.08, -seg + 0.055, 0)); }
      break;
    }
    case 'nick': {
      // Nick: four-armed grey-green battle suit with two rifles and leg jets. The spiked helmet comes off at half health.
      const PL = 0x6f7f78, PL2 = 0x4a5856, SIL = 0xc4c8d0, DK = 0x23292a, HAIR = 0x2a2018, EYE = 0xffe600, GUN = 0x2a2f33;
      paint('nick'); wrap({ fore: true });
      // helmet (shown first)
      const hel = (m) => head.add(keepTag(m, 'helmet'));
      hel(dome(0.29, PL2, -0.01, 0.27, 0)); hel(P(0.285, 0.26, 0.2, PL2, -0.01, 0.19, 0)); hel(B(0.12, 0.2, 0.3, PL, 0.2, 0.12, 0));
      for (const [z, r] of [[-0.15, -0.55], [0, 0], [0.15, 0.55]]) { const sp = P(0.005, 0.05, 0.4, DK, -0.02, 0.7, z, 4); sp.rotation.x = r; hel(sp); }
      for (const z of [-0.09, 0.09]) { const e = B(0.05, 0.05, 0.1, EYE, 0.245, 0.31, z, true); e.userData.keep = true; e.userData.tag = 'helmet'; head.add(e); }
      // long hair and beard underneath (shown once the helmet is gone)
      const hair = (m) => head.add(keepTag(m, 'hair', false));
      hair(dome(0.262, HAIR, -0.02, 0.3, 0)); for (const z of [-0.2, 0.2]) hair(B(0.22, 0.5, 0.1, HAIR, -0.06, 0.12, z)); hair(B(0.12, 0.5, 0.36, HAIR, -0.2, 0.1, 0)); hair(B(0.1, 0.14, 0.2, HAIR, 0.19, 0.08, 0));
      upper.add(P(0.19, 0.24, 0.12, PL2, 0, 0.84, 0, 8));
      for (const s of [-1, 1]) {
        const z = s * (0.4 * L.wide + 0.12);
        upper.add(Ball(0.3, PL, 0, 0.78, z)); const top = B(0.46, 0.1, 0.42, SIL, 0, 0.98, z); top.rotation.x = s * 0.3; upper.add(top); upper.add(P(0.31, 0.31, 0.05, PL2, 0, 0.66, z, 8));
        upper.add(B(0.12, 0.26, 0.36, PL, 0.22, 0.62, s * 0.2));
        // second pair of arms, mounted on the backpack, each with a rifle
        const arm = B(0.2, 0.2, 0.75, PL2, -0.24, 0.95, s * 0.75); arm.rotation.x = s * -0.35; upper.add(arm);
        upper.add(Ball(0.16, DK, -0.24, 1.08, s * 1.08)); upper.add(B(0.6, 0.18, 0.18, PL, 0.05, 1.08, s * 1.1)); upper.add(B(0.24, 0.24, 0.24, DK, 0.38, 1.08, s * 1.1));
        upper.add(B(1.3, 0.14, 0.14, GUN, 0.75, 1.1, s * 1.1)); upper.add(B(0.3, 0.26, 0.16, GUN, 0.4, 0.96, s * 1.1)); upper.add(B(0.1, 0.1, 0.1, 0xffaa22, 1.42, 1.1, s * 1.1, true));
        const hip = B(0.08, 0.32, 0.32, PL, 0.18, -0.1, s * 0.22); hip.rotation.z = -0.15; upper.add(hip);
      }
      upper.add(B(0.34, 0.62, 0.7, DK, -0.36, 0.5, 0)); for (const z of [-0.2, 0.2]) upper.add(P(0.1, 0.13, 0.2, PL2, -0.4, 0.12, z, 8));
      beltBand(DK);
      for (const f of [foreL, foreR]) { f.add(P(0.14, 0.13, 0.22, PL2, 0, -0.2, 0, 8)); f.add(B(0.24, 0.16, 0.26, SIL, 0.02, -0.44, 0)); }
      for (const kn of [kneeL, kneeR]) {
        kn.add(Ball(0.16, SIL, 0.04, 0, 0)); kn.add(P(0.17, 0.15, 0.3, PL2, 0, -0.2, 0, 8)); kn.add(B(0.52, 0.2, 0.34, DK, 0.08, -seg + 0.1, 0));
        kn.add(B(0.2, 0.3, 0.2, DK, -0.16, -0.2, 0));                                               // calf thruster
        kn.add(live(P(0.1, 0.01, 0.42, 0xffaa22, -0.16, -0.56, 0, 6, true), 0xffaa22, 'flame')); kn.add(live(P(0.055, 0.005, 0.28, 0xfff2a8, -0.16, -0.5, 0, 6, true), 0xfff2a8, 'flame'));
      }
      break;
    }
    case 'motion': {
      // the sprinter: green suit, white plates and backpack, angular helmet, machete and rifle
      const GRN = L.shirt, WHT = 0xf4f4f4, VIS = 0x40ff60, GRY = 0xbfc4ca, DK = 0x162418;
      paint('motion'); wrap({ fore: true });
      head.add(dome(0.262, WHT, -0.01, 0.29, 0));
      const ridge = B(0.48, 0.1, 0.12, WHT, -0.03, 0.53, 0); ridge.rotation.z = -0.14; head.add(ridge);
      const stripe = B(0.4, 0.04, 0.06, GRN, -0.03, 0.59, 0); stripe.rotation.z = -0.14; head.add(stripe);
      head.add(B(0.22, 0.07, 0.48, WHT, 0.15, 0.4, 0));                                          // brow
      head.add(live(B(0.06, 0.05, 0.42, VIS, 0.232, 0.31, 0, true), VIS));                       // narrow visor
      const chin = B(0.13, 0.17, 0.26, WHT, 0.2, 0.1, 0); chin.rotation.z = 0.28; head.add(chin);
      for (const z of [-0.245, 0.245]) head.add(B(0.22, 0.24, 0.05, WHT, 0.02, 0.2, z));
      upper.add(P(0.13, 0.17, 0.1, WHT, 0, 0.83, 0, 8));
      for (const s of [-1, 1]) {
        const pl = B(0.38, 0.08, 0.32, WHT, 0, 0.85, s * 0.52); pl.rotation.x = s * 0.5; upper.add(pl);
        const pl2 = B(0.3, 0.06, 0.2, GRN, 0, 0.78, s * 0.66); pl2.rotation.x = s * 0.8; upper.add(pl2);
      }
      upper.add(B(0.1, 0.24, 0.5, WHT, 0.225, 0.63, 0));
      upper.add(B(0.3, 0.54, 0.52, WHT, -0.35, 0.5, 0)); upper.add(B(0.32, 0.14, 0.54, GRN, -0.35, 0.52, 0)); upper.add(B(0.32, 0.06, 0.4, GRN, -0.35, 0.72, 0));
      upper.add(B(0.03, 0.4, 0.03, GRY, -0.42, 0.95, 0.2)); upper.add(live(Ball(0.04, VIS, -0.42, 1.16, 0.2, true), VIS));
      beltBand(WHT);
      for (const k of [kneeL, kneeR]) k.add(B(0.14, 0.2, 0.25, WHT, 0.1, 0.0, 0));
      foreR.add(B(0.1, 0.12, 0.24, DK, 0.03, -0.48, 0));                                         // machete
      foreR.add(B(0.05, 1.0, 0.2, 0x22ee33, 0.04, -1.0, 0)); foreR.add(B(0.055, 1.0, 0.04, 0xb8ffc0, 0.04, -1.0, 0.09));
      foreL.add(B(0.14, 0.62, 0.12, WHT, 0.05, -0.55, 0)); foreL.add(B(0.08, 0.24, 0.08, DK, 0.15, -0.6, 0));   // rifle
      foreL.add(P(0.04, 0.04, 0.5, GRN, 0.05, -1.08, 0, 8)); foreL.add(B(0.1, 0.2, 0.14, GRN, 0.05, -0.36, 0));
      break;
    }
    case 'yann': {
      // the puppeteer: black hood and mask, yellow chain, purple chest, and the chevron cape
      const BLK = 0x1c1c20, PUR = 0x8a2be2, YEL = 0xf0b800, ORB = 0xc060ff;
      paint('yann'); wrap();
      hood(BLK);
      head.add(P(0.294, 0.294, 0.04, YEL, 0.12, 0.27, 0, 8).rotateZ(Math.PI / 2));              // chain around the face
      head.add(P(0.262, 0.262, 0.035, YEL, 0.03, 0.43, 0, 8));
      for (const z of [-0.2, 0.2]) head.add(B(0.035, 0.3, 0.035, YEL, 0.17, 0.13, z));
      for (const z of [-0.09, 0.09]) head.add(live(B(0.05, 0.05, 0.1, ORB, 0.224, 0.3, z, true), ORB));
      head.add(B(0.05, 0.08, 0.16, 0xff8a1a, 0.228, 0.16, 0, true));
      upper.add(P(0.16, 0.2, 0.1, YEL, 0, 0.83, 0, 8));
      for (const s of [-1, 1]) {
        const m = B(0.42, 0.07, 0.38, BLK, 0, 0.86, s * 0.5); m.rotation.x = s * 0.4; upper.add(m);
        const e = B(0.44, 0.04, 0.05, YEL, 0, 0.8, s * 0.7); e.rotation.x = s * 0.4; upper.add(e);
        upper.add(Ball(0.1, PUR, 0, 0.93, s * 0.44));
      }
      const cape = tx(B(0.05, 1.35, 0.9, 0xffffff, -0.36, 0.12, 0), 'cape'); cape.rotation.z = -0.14; hang(cape, 'swayHi');
      for (const s of [-1, 1]) { const wing = tx(B(0.5, 1.3, 0.05, 0xffffff, -0.16, 0.12, s * 0.5), 'cape'); wing.rotation.y = s * 0.45; wing.rotation.z = -0.1; hang(wing, 'swayHi'); }   // the cape wraps round the sides
      beltBand(PUR);
      for (const f of [foreL, foreR]) { f.add(P(0.122, 0.112, 0.17, YEL, 0, -0.2, 0, 8)); f.add(B(0.05, 0.1, 0.12, BLK, 0.1, -0.2, 0)); }
      foreL.add(live(Ball(0.2, ORB, 0.03, -0.56, 0, true), ORB));                               // gravity ball in the gauntlet
      for (const k of [kneeL, kneeR]) { k.add(B(0.2, 0.1, 0.26, YEL, 0.2, -seg + 0.09, 0)); k.add(P(0.005, 0.07, 0.15, YEL, 0.11, 0.0, 0, 4)); }
      break;
    }
    case 'biker': {
      // Tri Bomb's gang. Three heads: full helmet, open helmet with a beard, bandana and mohawk.
      const k = (L.v || 0) % 3, DK = 0x16161a, SIL = 0xb8bcc4;
      const TRIM = L.gun ? L.gun : [0xc0392b, 0xd8d8d8, 0xe67e22][k];
      paint('biker', (L.gun ? 3 : 0) + k); wrap({ fore: true });
      if (k === 0) {
        head.add(dome(0.285, DK, 0, 0.26, 0)); head.add(P(0.285, 0.27, 0.12, DK, 0, 0.2, 0));
        head.add(B(0.4, 0.05, 0.08, TRIM, -0.02, 0.545, 0));
        head.add(live(B(0.08, 0.1, 0.38, TRIM, 0.21, 0.29, 0, true), TRIM));
        head.add(B(0.12, 0.12, 0.3, DK, 0.2, 0.12, 0));
      } else if (k === 1) {
        head.add(dome(0.27, DK, -0.01, 0.31, 0)); head.add(B(0.2, 0.04, 0.4, DK, 0.16, 0.39, 0));
        for (const z of [-0.1, 0.1]) head.add(live(Ball(0.06, TRIM, 0.215, 0.3, z, true), TRIM));
        head.add(B(0.14, 0.16, 0.3, 0x3a2a1a, 0.17, 0.08, 0));                                    // beard
      } else {
        for (let i = 0; i < 5; i++) head.add(B(0.1, 0.16 + (i === 2 ? 0.06 : 0), 0.06, TRIM, 0.12 - i * 0.08, 0.55, 0));   // mohawk
        head.add(P(0.25, 0.25, 0.16, TRIM, 0.01, 0.15, 0, 8));                                    // bandana over the mouth
        head.add(B(0.06, 0.07, 0.36, DK, 0.21, 0.3, 0));
      }
      upper.add(P(0.17, 0.21, 0.12, L.shirt, 0, 0.84, 0, 8));                                     // popped collar
      for (const s of [-1, 1]) for (const x of [-0.1, 0.02, 0.14]) { const sp = P(0.005, 0.03, 0.1, SIL, x, 0.84, s * 0.5, 4); sp.rotation.x = s * 0.5; upper.add(sp); }
      beltBand(DK);
      for (let i = 0; i < 4; i++) upper.add(B(0.04, 0.05, 0.04, SIL, 0.2 - i * 0.05, 0.06 - Math.sin(i) * 0.04, 0.36));   // wallet chain
      for (const f of [foreL, foreR]) f.add(B(0.19, 0.07, 0.2, SIL, 0.03, -0.44, 0));             // knuckle dusters
      for (const kn of [kneeL, kneeR]) kn.add(B(0.2, 0.1, 0.26, 0x2a2a30, 0.2, -seg + 0.09, 0));
      if (L.gun) {
        foreR.add(B(0.12, 0.3, 0.1, DK, 0.03, -0.56, 0)); foreR.add(B(0.1, 0.34, 0.08, 0x2a2a30, 0.07, -0.78, 0));
        foreR.add(live(B(0.06, 0.26, 0.05, L.gun, 0.07, -1.0, 0, true), L.gun));
      } else if (k === 2) foreR.add(B(0.07, 0.7, 0.07, 0x8a8f96, 0, -0.75, 0));                    // length of pipe
      break;
    }
    case 'robot': {
      // factory robots: boxy plating, dark exposed joints, clamp hands. Three head types.
      const k = (L.v || 0) % 3, DK = 0x1c1e20, EYE = 0xffe14a;
      const PL = [0x6f7f78, 0x8a6a4a, 0x5a7a8a][k], PL2 = [0x4f5c57, 0x63492f, 0x3f5866][k];
      paint('robot', (L.gun ? 3 : 0) + k); wrap({ fore: true });
      if (k === 0) {
        head.add(B(0.46, 0.38, 0.46, PL, 0, 0.26, 0)); head.add(B(0.05, 0.2, 0.34, DK, 0.22, 0.27, 0));
        head.add(live(Ball(0.085, EYE, 0.235, 0.27, 0, true), EYE));
        head.add(B(0.04, 0.26, 0.04, DK, -0.1, 0.58, 0.1)); head.add(Ball(0.05, 0xff4a4a, -0.1, 0.73, 0.1, true));
      } else if (k === 1) {
        head.add(dome(0.27, PL, 0, 0.2, 0)); head.add(P(0.27, 0.27, 0.18, PL2, 0, 0.12, 0, 8));
        head.add(live(B(0.07, 0.06, 0.4, EYE, 0.22, 0.26, 0, true), EYE));
        for (const z of [-0.27, 0.27]) head.add(P(0.07, 0.07, 0.06, DK, 0, 0.2, z, 8).rotateX(Math.PI / 2));
      } else {
        head.add(B(0.32, 0.52, 0.36, PL, 0, 0.3, 0)); head.add(B(0.05, 0.14, 0.2, DK, 0.15, 0.38, 0));
        head.add(live(Ball(0.07, EYE, 0.165, 0.38, 0, true), EYE));
        for (const z of [-0.12, 0.12]) { head.add(B(0.03, 0.24, 0.03, DK, 0, 0.68, z)); head.add(Ball(0.04, EYE, 0, 0.82, z, true)); }
        head.add(B(0.06, 0.1, 0.24, PL2, 0.15, 0.14, 0));
      }
      upper.add(P(0.07, 0.07, 0.14, DK, 0, 0.84, 0, 8));                                          // bare neck
      for (const s of [-1, 1]) upper.add(B(0.32, 0.26, 0.3, PL, 0, 0.76, s * (0.4 * L.wide + 0.1)));   // square shoulder units
      upper.add(B(0.2, 0.44, 0.44, PL2, -0.3, 0.48, 0)); for (const z of [-0.12, 0.12]) upper.add(P(0.05, 0.05, 0.2, DK, -0.36, 0.78, z, 8));   // power pack and exhausts
      beltBand(DK);
      for (const f of [foreL, foreR]) f.add(Ball(0.118, DK));
      for (const kn of [kneeL, kneeR]) { kn.add(Ball(0.14, DK)); kn.add(B(0.5, 0.2, 0.34, PL2, 0.08, -seg + 0.1, 0)); }
      const clamp = (f) => { for (const z of [-0.09, 0.09]) f.add(B(0.1, 0.24, 0.06, DK, 0.03, -0.56, z)); f.add(B(0.16, 0.1, 0.22, PL2, 0.02, -0.42, 0)); };
      clamp(foreL);
      if (L.gun) {
        foreR.add(P(0.13, 0.11, 0.3, DK, 0, -0.46, 0, 8)); foreR.add(P(0.07, 0.07, 0.4, PL2, 0, -0.78, 0, 8));
        foreR.add(live(P(0.085, 0.085, 0.06, L.gun, 0, -0.99, 0, 8, true), L.gun));
      } else clamp(foreR);
      break;
    }
    case 'pirate': {
      // deckhands with cutlasses and gold half-masks; gunners in tricorns and long coats with flintlock pistols
      const k = (L.v || 0) % 3, BRN = 0x5a3a22, STEEL = 0xd0d6dc, HAIR = 0x3a2a1a;
      const SKIN = [0xd9a066, 0xb9794a, 0xe0b080][k];
      paint('pirate', (L.gun ? 3 : 0) + k); wrap({ fore: true });
      for (const z of [-0.245, 0.245]) head.add(B(0.07, 0.1, 0.04, SKIN, 0, 0.26, z));
      head.add(B(0.07, 0.08, 0.06, SKIN, 0.245, 0.2, 0));
      if (L.gun) {
        const COAT = [0x22304f, 0x5a1c22, 0x1f3a2a][k];
        head.add(P(0.46, 0.46, 0.07, 0x15131a, 0, 0.44, 0, 3)); head.add(P(0.17, 0.25, 0.2, 0x15131a, 0, 0.55, 0, 8));
        if (k === 2) head.add(P(0.47, 0.47, 0.025, GOLD, 0, 0.475, 0, 3));
        head.add(B(0.1, 0.34, 0.12, HAIR, -0.24, 0.12, 0));                                         // ponytail
        upper.add(P(0.16, 0.2, 0.1, COAT, 0, 0.83, 0, 8));
        for (const s of [-1, 1]) { const tail = B(0.05, 0.75, 0.34, COAT, -0.22, -0.3, s * 0.19); tail.rotation.z = -0.12; hang(tail, 'swayLo'); upper.add(B(0.3, 0.06, 0.24, GOLD, 0, 0.84, s * 0.5)); }
        foreR.add(B(0.1, 0.26, 0.08, 0x6b4522, 0.02, -0.52, 0)); foreR.add(B(0.07, 0.4, 0.07, 0x4a4a52, 0.07, -0.82, 0)); foreR.add(B(0.09, 0.05, 0.09, GOLD, 0.07, -0.63, 0));   // flintlock
        for (const kn of [kneeL, kneeR]) kn.add(B(0.14, 0.06, 0.2, GOLD, 0.2, -seg + 0.16, 0));
      } else {
        const BAND = [0xc0392b, 0x2a5a9c, 0xd4a017][k];
        if (k < 2) { head.add(dome(0.262, BAND, -0.01, 0.3, 0)); head.add(B(0.1, 0.08, 0.26, BAND, -0.27, 0.3, 0)); head.add(B(0.08, 0.26, 0.08, BAND, -0.3, 0.16, 0.08)); }
        else { head.add(P(0.252, 0.252, 0.09, BAND, 0, 0.38, 0, 8)); head.add(Ball(0.04, GOLD, 0.02, 0.18, 0.25)); }
        if (k >= 1) head.add(B(0.14, 0.2, 0.3, HAIR, 0.17, 0.06, 0));                               // beard
        if (k === 1) head.add(B(0.06, 0.1, 0.12, 0x120c08, 0.225, 0.3, 0.09));                      // eyepatch
        head.add(B(0.05, 0.1, 0.4, GOLD, 0.218, 0.3, 0));                                           // gold half-mask
        upper.add(B(0.06, 0.4, 0.14, 0xa8201c, 0.1, -0.1, 0.34));                                   // sash end
        // cutlass: a curved blade with a gold guard
        foreR.add(B(0.12, 0.08, 0.24, GOLD, 0.02, -0.5, 0)); foreR.add(B(0.07, 0.45, 0.04, STEEL, 0.02, -0.76, 0));
        const tip = B(0.07, 0.42, 0.04, STEEL, 0.1, -1.14, 0); tip.rotation.z = 0.4; foreR.add(tip);
      }
      beltBand(BRN);
      break;
    }
    case 'crab': {
      // a crab the size of a person: one wide shell for body and head, eyes on stalks, walking on two legs.
      // Brawlers have one huge claw; bubble crabs have two small ones and puffed cheeks.
      const k = (L.v || 0) % 3, gunner = !!L.gun;
      const SH = gunner ? [0x3d8fd1, 0x2aa8a0, 0x7a5ad0][k] : [0xe2552d, 0xf08a1c, 0xb8283a][k];
      const SH2 = gunner ? [0x235d8f, 0x167068, 0x4a348a][k] : [0xa8341a, 0xb85c0c, 0x7a1422][k];
      const SH3 = gunner ? [0x8fc8f2, 0x7fe0d8, 0xb8a0f2][k] : [0xf29a6a, 0xf8c070, 0xe86a7a][k];
      paint('crab', (gunner ? 3 : 0) + k); wrap({ fore: true });
      head.remove(skull);
      const shell = tx(dome(0.5, 0xffffff, 0.03, 0.5, 0, false), 'face'); shell.scale.set(0.76, 0.86, 1.26); upper.add(shell);
      for (const z of [-0.2, 0.2]) {
        head.add(P(0.035, 0.05, 0.4, SH2, 0.17, 0.2, z, 6)); head.add(Ball(0.095, 0xffffff, 0.18, 0.45, z)); head.add(Ball(0.05, 0x101014, 0.245, 0.46, z));
        upper.add(B(0.07, 0.1, 0.07, SH2, 0.39, 0.36, z * 0.4));                                                 // mouth parts
      }
      if (gunner) { for (const z of [-0.27, 0.27]) upper.add(Ball(0.16, SH3, 0.3, 0.4, z)); upper.add(P(0.07, 0.1, 0.12, SH2, 0.42, 0.4, 0, 8).rotateZ(Math.PI / 2)); }
      if (k === 2) for (const [x, z] of [[-0.05, 0], [-0.12, 0.3], [-0.12, -0.3], [-0.2, 0.52], [-0.2, -0.52]]) upper.add(P(0.01, 0.07, 0.2, SH3, x, 0.96 - Math.abs(z) * 0.3, z, 4));   // spines
      if (k === 1) for (const [x, y, z] of [[-0.2, 0.8, 0.3], [0.1, 0.9, -0.2], [-0.25, 0.7, -0.45], [0.05, 0.84, 0.4]]) upper.add(Ball(0.06, 0xe8e4d0, x, y, z));                 // barnacles
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {                                                     // the small side legs
        const leg = B(0.07, 0.42, 0.07, SH2, -0.14 + i * 0.2, 0.2, s * 0.66); leg.rotation.x = s * 0.95; upper.add(leg);
        const tip = B(0.05, 0.26, 0.05, SH, -0.14 + i * 0.2, 0.0, s * 0.86); tip.rotation.x = s * 0.2; upper.add(tip);
      }
      const claw = (fore, sz) => {
        const palm = Ball(0.5, SH, 0, -0.52, 0); palm.scale.set(0.36 * sz, 0.5 * sz, 0.28 * sz); fore.add(palm);
        const up = P(0.14 * sz, 0.02, 0.5 * sz, SH, 0.07 * sz, -0.56 - 0.42 * sz, 0, 4); up.rotation.z = 0.2; fore.add(up);
        const lo = P(0.1 * sz, 0.02, 0.4 * sz, SH3, -0.11 * sz, -0.54 - 0.34 * sz, 0, 4); lo.rotation.z = -0.32; fore.add(lo);
        fore.add(B(0.03, 0.2 * sz, 0.05 * sz, 0xffffff, 0.0, -0.6 - 0.3 * sz, 0));                               // teeth along the grip
      };
      claw(foreR, gunner ? 0.75 : 1.55); claw(foreL, gunner ? 0.75 : 0.7);
      for (const kn of [kneeL, kneeR]) kn.add(P(0.1, 0.02, 0.2, SH2, 0.22, -seg + 0.1, 0, 4).rotateZ(-Math.PI / 2));   // pointed feet
      beltBand(SH2);
      break;
    }
    case 'croc': case 'crocboss': {
      // Croc Bots: a croc's head, tail and claws on a grey robot body. The Croc Bot adds a black cape and a shoulder flame cannon.
      const boss = L.kind === 'crocboss', k = (L.v || 0) % 3;
      const GR = boss ? 0x5a8a3a : [0x4c9a3a, 0x3a8a5a, 0x7a9a2a][k], GR2 = boss ? 0x3a6224 : [0x2f6a24, 0x22603a, 0x566e18][k], GR3 = boss ? 0x8ab85a : [0x7ac45a, 0x62b884, 0xa8c84a][k];
      const GY2 = 0x4a5056, EYE = boss ? 0xffe600 : [0xffe600, 0xff8a1c, 0xff3a3a][k], TOOTH = 0xf4f1e6, FIRE = 0xff8a22;
      paint(boss ? 'crocboss' : 'croc', boss ? 0 : k); wrap({ fore: true });
      head.add(B(0.5, 0.15, 0.36, GR, 0.44, 0.27, 0)); head.add(B(0.2, 0.14, 0.3, GR, 0.76, 0.26, 0));                                                      // upper jaw
      const jaw = B(0.6, 0.1, 0.32, GR3, 0.44, 0.1, 0); jaw.rotation.z = -0.2; head.add(jaw);                                                               // lower jaw, hanging open
      head.add(B(0.4, 0.04, 0.26, 0x8a1c1c, 0.42, 0.17, 0));
      for (let i = 0; i < 5; i++) for (const z of [-0.15, 0.15]) head.add(P(0.03, 0.003, 0.1, boss && i === 1 && z > 0 ? GOLD : TOOTH, 0.3 + i * 0.12, 0.15, z, 4));
      for (let i = 0; i < 3; i++) for (const z of [-0.13, 0.13]) head.add(P(0.003, 0.028, 0.08, TOOTH, 0.4 + i * 0.13, 0.13 - i * 0.025, z, 4));
      for (const z of [-0.08, 0.08]) head.add(Ball(0.045, GR2, 0.82, 0.34, z));
      for (const z of [-0.13, 0.13]) { head.add(Ball(0.09, GR2, 0.12, 0.43, z)); head.add(live(B(0.05, 0.05, 0.07, EYE, 0.19, 0.43, z, true), EYE)); }
      for (let i = 0; i < 4; i++) { head.add(B(0.1, 0.1, 0.08, GR2, -0.05 - i * 0.07, 0.52 - i * 0.07, 0)); upper.add(B(0.1, 0.12, 0.1, GR2, -0.3, 0.76 - i * 0.18, 0)); }  // scutes down the head and back
      const t1 = B(0.5, 0.22, 0.24, GR, -0.46, 0.04, 0); t1.rotation.z = 0.2; hang(t1, 'tail');
      const t2 = B(0.44, 0.16, 0.18, GR, -0.86, -0.08, 0); t2.rotation.z = 0.35; hang(t2, 'tail');
      const t3 = B(0.32, 0.1, 0.12, GR2, -1.17, -0.24, 0); t3.rotation.z = 0.5; hang(t3, 'tail');
      pads(0x6a7076, boss ? 0.2 : 0.18); beltBand(GY2);
      for (const f of [foreL, foreR]) for (const z of [-0.07, 0, 0.07]) f.add(P(0.03, 0.004, 0.17, TOOTH, 0.03, -0.57, z, 4));                               // claws
      for (const kn of [kneeL, kneeR]) for (const z of [-0.09, 0, 0.09]) kn.add(P(0.035, 0.005, 0.15, TOOTH, 0.34, -seg + 0.06, z, 4).rotateZ(-Math.PI / 2));
      if (boss) {
        cape(0x16161a); upper.add(B(0.16, 0.26, 0.9, 0x16161a, -0.24, 0.9, 0)); shins(GY2);
        const cz = -(0.4 * L.wide + 0.16);
        // the cannon rides high on the shoulder so it never hides the head
        upper.add(B(0.24, 0.5, 0.24, GY2, -0.08, 1.08, cz)); upper.add(P(0.125, 0.125, 0.95, 0x3a3f45, 0.08, 1.42, cz, 8).rotateZ(Math.PI / 2));
        upper.add(P(0.16, 0.16, 0.14, GY2, 0.56, 1.42, cz, 8).rotateZ(Math.PI / 2)); upper.add(P(0.15, 0.15, 0.1, GY2, -0.34, 1.42, cz, 8).rotateZ(Math.PI / 2));
        upper.add(live(P(0.1, 0.1, 0.05, FIRE, 0.64, 1.42, cz, 8, true).rotateZ(Math.PI / 2), FIRE)); upper.add(live(P(0.01, 0.06, 0.18, 0xffd23f, 0.74, 1.42, cz, 6, true).rotateZ(-Math.PI / 2), 0xffd23f));   // pilot flame
        upper.add(P(0.15, 0.15, 0.56, 0xc0392b, -0.38, 0.5, -0.2, 8)); upper.add(Ball(0.15, 0xc0392b, -0.38, 0.78, -0.2));                                    // fuel tank
        const hose = B(0.05, 0.5, 0.05, 0x1c1c22, -0.3, 0.95, -0.4); hose.rotation.x = 0.6; upper.add(hose);
      }
      break;
    }
    case 'shark': {
      // Shark Bots: Evil Shark's white and gold foot soldiers, with a red visor, fins and a wrist laser
      const k = (L.v || 0) % 3, WHT = [0xf2f2f2, 0xe8ecf2, 0xf4f0e6][k], GRY = 0x6a6470, GK = [0xe0a81c, 0xd8b040, 0xe89a1c][k], REDV = 0xff2a3a;
      paint('shark', k); wrap({ fore: true });
      head.add(P(0.02, 0.2, 0.44, WHT, 0.38, 0.25, 0, 8).rotateZ(-Math.PI / 2)); head.add(P(0.02, 0.15, 0.3, GRY, 0.3, 0.13, 0, 8).rotateZ(-Math.PI / 2));   // pointed snout
      head.add(live(B(0.07, 0.07, 0.4, REDV, 0.205, 0.31, 0, true), REDV));
      const fh = [0.34, 0.26, 0.46][k];
      // fins are flattened pyramids, so they read as triangles from the side
      const f1 = P(0.01, 0.24, fh, GK, -0.08, 0.46 + fh / 2, 0, 4); f1.scale.z = 0.18; f1.rotation.z = 0.35; head.add(f1);
      const f2 = P(0.01, 0.26, 0.5, GK, -0.36, 0.62, 0, 4); f2.scale.z = 0.18; f2.rotation.z = 0.5; upper.add(f2);
      if (k === 1) for (const z of [-0.27, 0.27]) head.add(B(0.2, 0.05, 0.16, GK, -0.05, 0.3, z));
      for (const sd of [-1, 1]) { upper.add(B(0.36, 0.1, 0.36, WHT, 0, 0.87, sd * (0.4 * L.wide + 0.1))); upper.add(B(0.38, 0.04, 0.38, GK, 0, 0.81, sd * (0.4 * L.wide + 0.1))); }
      upper.add(P(0.16, 0.2, 0.08, GK, 0, 0.83, 0, 8)); beltBand(GK);
      const tl = B(0.36, 0.1, 0.1, GRY, -0.4, 0.02, 0); tl.rotation.z = 0.4; upper.add(tl);
      const tf = P(0.01, 0.16, 0.36, GK, -0.62, 0.0, 0, 4); tf.scale.z = 0.2; tf.rotation.z = 0.6; upper.add(tf);
      if (L.gun) { foreR.add(B(0.16, 0.36, 0.14, GK, 0.09, -0.3, 0)); foreR.add(P(0.045, 0.045, 0.3, 0x23232c, 0.1, -0.56, 0, 8)); foreR.add(live(P(0.05, 0.05, 0.05, REDV, 0.1, -0.72, 0, 8, true), REDV)); }
      for (const kn of [kneeL, kneeR]) kn.add(B(0.2, 0.1, 0.27, GK, 0.21, -seg + 0.09, 0));
      break;
    }
    case 'skeleton':
      eyes(0x7dff6b, true);
      for (let i = 0; i < 3; i++) band(0.3 + i * 0.16, 0.05, 0x555048);
      upper.add(Ball(0.09, 0x7dff6b, 0.2, 0.55, 0, true));
      break;
    case 'gorilla': {
      // armoured gorilla: black fur, gold padded shoulder, chrome claw arm and leg, heavy cannon in the other hand
      const FUR = 0x26221f, SIL = 0xb8bcc4, SIL2 = 0x7c828c, GLD = 0xc9a45c, RED = 0xff2a2a, HIDE = 0x3a3438;
      paint('gorilla');
      tx(skull, 'face'); tx(chest, 'chest', FUR);
      tx(thighs[0], 'arm', FUR); tx(shinParts[0], 'arm', FUR); tx(thighs[1], 'fore', SIL); tx(shinParts[1], 'fore', SIL);
      upperArms.forEach((m) => tx(m, 'arm', FUR)); tx(foreParts[0], 'arm', FUR); tx(foreParts[1], 'fore', SIL);
      head.add(dome(0.275, FUR, -0.04, 0.3, 0)); head.add(B(0.3, 0.14, 0.1, FUR, -0.06, 0.56, 0));    // crest
      head.add(P(0.262, 0.262, 0.06, GLD, -0.01, 0.4, 0, 8));
      head.add(B(0.2, 0.2, 0.34, HIDE, 0.25, 0.1, 0)); head.add(B(0.06, 0.06, 0.26, 0xf2f2f2, 0.34, 0.05, 0));
      for (const z of [-0.12, 0.12]) head.add(P(0.03, 0.004, 0.1, 0xf2f2f2, 0.34, 0.1, z, 4));
      head.add(live(Ball(0.05, RED, 0.215, 0.3, -0.1, true), RED));
      head.add(P(0.07, 0.07, 0.05, SIL, 0.21, 0.3, 0.1, 8).rotateZ(Math.PI / 2)); head.add(live(Ball(0.04, RED, 0.235, 0.3, 0.1, true), RED));
      for (const z of [-0.26, 0.26]) head.add(B(0.08, 0.12, 0.05, HIDE, -0.02, 0.24, z));
      // shoulders: gold padded on one side, spiked silver on the other
      const sz = 0.4 * L.wide + 0.12;
      upper.add(Ball(0.36, GLD, 0, 0.8, sz)); for (const y of [0.68, 0.8, 0.92]) upper.add(P(0.355 - Math.abs(y - 0.8) * 0.7, 0.355 - Math.abs(y - 0.8) * 0.7, 0.03, 0xa07c3a, 0, y, sz, 8));
      upper.add(Ball(0.3, SIL, 0, 0.8, -sz)); for (const [x, t] of [[-0.14, 0.4], [0.02, 0], [0.16, -0.4]]) { const sp = P(0.005, 0.07, 0.3, SIL, x, 1.08, -sz, 4); sp.rotation.z = t; upper.add(sp); }
      upper.add(B(0.12, 0.5, 0.5, SIL2, -0.3, 0.5, 0)); for (const y of [0.4, 0.62]) upper.add(P(0.005, 0.06, 0.2, SIL, -0.42, y, 0, 4).rotateZ(Math.PI / 2));
      beltBand(SIL);
      // chrome claw arm
      foreR.add(Ball(0.14, SIL2)); foreR.add(B(0.26, 0.2, 0.3, SIL, 0.02, -0.44, 0));
      for (const z of [-0.11, 0, 0.11]) { const c = B(0.07, 0.6, 0.06, 0xe8e8ee, 0.1, -0.84, z); c.rotation.z = 0.25; foreR.add(c); }
      // cannon in the other hand
      foreL.add(B(0.26, 0.66, 0.26, SIL2, 0.04, -0.72, 0)); foreL.add(P(0.16, 0.16, 0.18, GLD, 0.04, -0.5, 0, 8));
      for (const [x, z] of [[0.1, 0.06], [-0.02, 0.06], [0.04, -0.07]]) foreL.add(P(0.05, 0.05, 0.5, 0x2a2c32, x, -1.28, z, 8));
      foreL.add(live(B(0.12, 0.05, 0.12, 0xffaa22, 0.04, -1.54, 0, true), 0xffaa22));
      // one ape foot, one robot foot
      kneeL.add(B(0.3, 0.1, 0.34, 0x8a5a5a, 0.2, -seg + 0.07, 0)); kneeR.add(B(0.46, 0.16, 0.3, SIL, 0.1, -seg + 0.1, 0)); kneeR.add(Ball(0.15, SIL2));
      break;
    }
    case 'prober': {
      // Proberman: huge black head, orange eyes, red robe with black swirls and long coat tails, a red orb in each hand
      const BLK = 0x1c1c20, RED = 0xdc3a32, ORG = 0xff8a2a, ORB = 0xb01818;
      paint('prober'); wrap({ fore: true });
      skull.visible = false;
      const cranium = tx(dome(0.31, 0xffffff, -0.02, 0.36, 0, false), 'face'); cranium.scale.set(1, 1.22, 1); head.add(cranium);
      head.remove(skull);
      for (const z of [-0.12, 0.12]) { head.add(live(Ball(0.085, ORG, 0.245, 0.42, z, true), ORG)); head.add(Ball(0.04, 0x111111, 0.31, 0.42, z)); }
      upper.add(P(0.2, 0.3, 0.22, BLK, -0.02, 0.86, 0, 8));                                        // high collar
      for (const s of [-1, 1]) {
        const pl = B(0.44, 0.08, 0.38, RED, 0, 0.86, s * 0.5); pl.rotation.x = s * 0.35; upper.add(pl);
        const e = B(0.46, 0.05, 0.06, BLK, 0, 0.8, s * 0.7); e.rotation.x = s * 0.35; upper.add(e);
        for (const x of [-0.12, 0.12]) upper.add(Ball(0.06, BLK, x, 0.93, s * 0.5));
        const tail = tx(B(0.5, 1.05, 0.05, 0xffffff, -0.06, -0.45, s * 0.36), 'thigh'); tail.rotation.x = s * -0.08; hang(tail, 'swayLo');   // coat tails
      }
      const back = tx(B(0.05, 1.1, 0.72, 0xffffff, -0.26, -0.46, 0), 'thigh'); back.rotation.z = -0.14; upper.add(back);
      beltBand(BLK);
      for (const f of [foreL, foreR]) { f.add(P(0.12, 0.11, 0.14, BLK, 0, -0.24, 0, 8)); f.add(Ball(0.2, ORB, 0.03, -0.56, 0)); f.add(P(0.205, 0.205, 0.04, BLK, 0.03, -0.56, 0, 8)); }
      foreL.add(live(P(0.1, 0.01, 0.34, 0xffd23f, 0.03, -0.88, 0, 6, true), 0xffd23f, 'flame')); foreL.add(live(P(0.16, 0.02, 0.2, 0xff5a1a, 0.03, -0.8, 0, 6, true), 0xff5a1a, 'flame'));
      for (const kn of [kneeL, kneeR]) kn.add(B(0.2, 0.1, 0.26, BLK, 0.2, -seg + 0.09, 0));
      break;
    }
    case 'tribomb': {
      // the winged gunner: pointed helm with a white grin, layered black armour, two blacked-out shotguns
      const BLK = 0x363640, DK = 0x1e1e26, EDGE = 0x7c7c8e, RED = 0xff2a2a;
      paint('tribomb'); wrap({ fore: true });
      head.add(dome(0.275, BLK, -0.01, 0.27, 0)); head.add(P(0.27, 0.24, 0.16, BLK, -0.01, 0.2, 0));
      head.add(P(0.005, 0.13, 0.44, DK, -0.03, 0.72, 0, 4));
      for (const z of [-0.17, 0.17]) { const h = P(0.005, 0.06, 0.3, DK, -0.06, 0.6, z, 4); h.rotation.x = z > 0 ? 0.55 : -0.55; head.add(h); }
      for (const z of [-0.09, 0.09]) head.add(live(B(0.05, 0.045, 0.11, RED, 0.226, 0.31, z, true), RED));
      head.add(B(0.06, 0.09, 0.28, 0xf2f2f2, 0.226, 0.13, 0)); for (const z of [-0.09, -0.03, 0.03, 0.09]) head.add(B(0.065, 0.09, 0.012, DK, 0.228, 0.13, z));
      upper.add(P(0.17, 0.21, 0.1, EDGE, 0, 0.83, 0, 8));
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) { const pl = B(0.42 - i * 0.05, 0.06, 0.34 - i * 0.04, i % 2 ? DK : BLK, 0, 0.9 - i * 0.09, s * (0.5 + i * 0.07)); pl.rotation.x = s * (0.35 + i * 0.2); upper.add(pl); const e = B(0.43 - i * 0.05, 0.025, 0.04, EDGE, 0, 0.87 - i * 0.1, s * (0.66 + i * 0.07)); e.rotation.x = s * (0.35 + i * 0.2); upper.add(e); }
        const front = B(0.07, 0.44, 0.3, BLK, 0.18, -0.14, s * 0.19); front.rotation.z = -0.12; upper.add(front); upper.add(B(0.075, 0.03, 0.3, EDGE, 0.2, -0.35, s * 0.19));
        upper.add(B(0.3, 0.44, 0.07, DK, 0, -0.14, s * 0.4 * L.wide)); upper.add(B(0.07, 0.44, 0.3, BLK, -0.18, -0.14, s * 0.19));
      }
      beltBand(DK);
      // wings: each has its own pivot so it can fold along the back or lift open
      for (const s of [-1, 1]) {
        const w = grp(s < 0 ? 'wingL' : 'wingR');
        w.position.set(-0.3, 0.74, s * 0.17);
        w.add(B(1.5, 0.12, 0.09, DK, -0.75, 0.04, 0)); w.add(B(1.4, 0.26, 0.07, EDGE, -0.72, -0.1, s * 0.01));
        for (let i = 0; i < 7; i++) { const len = 0.75 + i * 0.15; const f = B(0.27, len, 0.05, i % 2 ? BLK : 0x4a4a58, -(0.14 + i * 0.21), -0.14 - len / 2, s * 0.005 * i); f.rotation.z = -0.06 * i; w.add(f); w.add(B(0.03, len * 0.8, 0.055, EDGE, -(0.14 + i * 0.21), -0.2 - len / 2, s * 0.005 * i)); }
        upper.add(w); extraBones.push(w);
      }
      // blacked-out shotguns with red shells
      for (const f of [foreL, foreR]) {
        f.add(B(0.15, 0.7, 0.15, DK, 0.03, -0.72, 0)); f.add(B(0.17, 0.22, 0.17, 0x3a2a22, 0.03, -0.46, 0));
        for (const z of [-0.04, 0.04]) f.add(P(0.05, 0.05, 0.55, 0x101014, 0.03, -1.22, z, 8));
        f.add(live(B(0.05, 0.07, 0.17, RED, 0.12, -0.7, 0, true), RED));
      }
      for (const k of [kneeL, kneeR]) { k.add(P(0.005, 0.08, 0.18, EDGE, 0.11, 0.02, 0, 4)); k.add(B(0.2, 0.1, 0.26, DK, 0.2, -seg + 0.09, 0)); }
      break;
    }
    case 'gundarax': {
      // white studded jacket, robot helmet, beam swords carried on the back, jets in the boots
      const WHT = 0xf6f6f6, RED = 0xd8303a, BLU = 0x2a4fd8, YEL = 0xf2c81c, BEAM = 0x35e0ff, STEEL = 0x2a2f38;
      paint('gundarax'); wrap({ fore: true });
      head.add(dome(0.28, RED, -0.01, 0.27, 0)); head.add(P(0.275, 0.25, 0.2, RED, -0.01, 0.2, 0));
      head.add(B(0.5, 0.2, 0.15, WHT, 0.01, 0.48, 0));                                          // white stripe over the top
      head.add(live(B(0.1, 0.09, 0.44, 0x4a6cff, 0.21, 0.31, 0, true), 0x4a6cff));              // blue visor band
      head.add(B(0.1, 0.26, 0.2, WHT, 0.235, 0.13, 0)); head.add(B(0.06, 0.08, 0.14, WHT, 0.24, -0.02, 0));
      for (const z of [-0.16, 0.16]) head.add(B(0.08, 0.17, 0.1, 0xf2b81c, 0.21, 0.1, z));
      for (const z of [-0.3, 0.3]) { head.add(B(0.04, 0.36, 0.04, 0xc8ccd2, -0.03, 0.42, z)); head.add(B(0.14, 0.16, 0.05, BLU, -0.02, 0.26, z * 0.93)); }
      upper.add(P(0.15, 0.2, 0.1, WHT, 0, 0.83, 0, 8));
      upper.add(B(0.09, 0.16, 0.12, RED, 0.262, 0.58, 0));
      for (const s of [-1, 1]) {
        upper.add(Ball(0.22, RED, 0, 0.78, s * 0.52)); upper.add(Ball(0.13, YEL, 0, 0.91, s * 0.52)); upper.add(P(0.235, 0.235, 0.04, YEL, 0, 0.7, s * 0.52, 8));
        upper.add(B(0.06, 0.52, 0.09, WHT, 0.255, 0.5, s * 0.21));                              // lapels
        const tail = B(0.05, 0.8, 0.36, WHT, -0.22, -0.3, s * 0.19); tail.rotation.z = -0.14; hang(tail, 'swayLo');   // coat tails
        const hilt = P(0.045, 0.045, 0.5, STEEL, -0.36, 0.62, s * 0.13, 8); hilt.rotation.x = s * 0.5; upper.add(hilt);
        upper.add(Ball(0.06, YEL, -0.36, 0.84, s * 0.25));
      }
      upper.add(B(0.16, 0.42, 0.38, 0xc4c8d0, -0.3, 0.5, 0));
      for (const f of [foreL, foreR]) {
        f.add(P(0.115, 0.105, 0.14, RED, 0, -0.24, 0, 8));
        f.add(live(B(0.1, 0.16, 0.1, STEEL, 0, -0.5, 0), STEEL, 'blade'));                      // hilt in the hand
        f.add(live(B(0.075, 1.05, 0.075, BEAM, 0, -1.1, 0, true), BEAM, 'blade'));
        f.add(live(B(0.03, 0.95, 0.03, 0xeaffff, 0, -1.08, 0, true), 0xeaffff, 'blade'));
      }
      for (const k of [kneeL, kneeR]) {
        k.add(Ball(0.135, BLU, 0.05, 0, 0)); k.add(B(0.2, 0.1, 0.26, RED, 0.2, -seg + 0.09, 0));
        k.add(live(P(0.1, 0.01, 0.4, 0x6fb0ff, 0, -seg - 0.2, 0, 8, true), 0x6fb0ff, 'jet'));
        k.add(live(P(0.05, 0.005, 0.26, 0xeaffff, 0, -seg - 0.13, 0, 8, true), 0xeaffff, 'jet'));
      }
      break;
    }
    case 'noodle': {
      // The Noodle: tall and loose-limbed, with arms long enough to use as whips
      const ORG = 0xf06a10, ORG2 = 0xc04a08, CRM = 0xffe9a0, NOOD = 0xf2d16b;
      paint('noodle'); wrap({ fore: true });
      head.add(P(0.27, 0.262, 0.2, ORG, 0, 0.45, 0, 8)); head.add(B(0.24, 0.04, 0.36, ORG, 0.28, 0.37, 0)); head.add(Ball(0.05, CRM, 0, 0.57, 0));
      for (const z of [-0.245, 0.245]) head.add(B(0.07, 0.1, 0.04, L.skin, 0, 0.26, z));
      head.add(B(0.07, 0.08, 0.06, L.skin, 0.245, 0.2, 0));
      upper.add(P(0.17, 0.21, 0.12, ORG, 0, 0.84, 0, 8));
      for (const s of [-1, 1]) {
        const tail = tx(B(0.05, 1.0, 0.36, 0xffffff, -0.2, -0.42, s * 0.19), 'arm'); tail.rotation.z = -0.12; hang(tail, 'swayLo');   // long studded coat tails
        upper.add(tx(B(0.26, 0.6, 0.05, 0xffffff, -0.12, -0.26, s * 0.38), 'arm'));
        upper.add(B(0.07, 0.56, 0.1, ORG2, 0.25, 0.5, s * 0.2));
      }
      beltBand(0xd02020);
      for (const f of [foreL, foreR]) {
        f.add(P(0.12, 0.11, 0.1, CRM, 0, -0.26, 0, 8));
        for (const [x, z, len] of [[0.06, 0.06, 0.34], [-0.05, -0.04, 0.44], [0.02, -0.08, 0.26]]) f.add(B(0.035, len, 0.035, NOOD, x, -0.5 - len / 2, z));   // noodles trailing from the sleeves
      }
      for (const kn of [kneeL, kneeR]) kn.add(B(0.2, 0.1, 0.26, ORG2, 0.2, -seg + 0.09, 0));
      break;
    }
    case 'evilshark': {
      // Evil Shark: white scales, grey beak and gold crest, studded chest plate, gold scale skirt, tail, jets and a tall gold glaive
      const WHT = 0xf2f2f2, GRY = 0x6a6470, GRY2 = 0x4a4450, PUR = 0xa050ff, GOLD2 = 0xa87a10, STUD = 0xd98a1c, FIRE = 0xffb030;
      paint('evilshark'); wrap({ fore: true });
      head.add(P(0.02, 0.17, 0.42, GRY, 0.38, 0.2, 0, 4).rotateZ(-Math.PI / 2)); head.add(P(0.02, 0.12, 0.3, GRY2, 0.32, 0.09, 0, 4).rotateZ(-Math.PI / 2));    // beak
      for (const z of [-0.07, 0.07]) head.add(B(0.03, 0.05, 0.03, 0xffffff, 0.34, 0.13, z));
      for (const z of [-0.1, 0.1]) head.add(live(B(0.05, 0.045, 0.1, PUR, 0.222, 0.31, z, true), PUR));
      for (let i = 0; i < 4; i++) { const c = B(0.16, 0.22 - i * 0.035, 0.045, i % 2 ? GOLD2 : GOLD, 0.12 - i * 0.12, 0.6 - i * 0.045, 0); c.rotation.z = -0.5; head.add(c); }   // crest
      upper.add(P(0.19, 0.25, 0.1, GOLD, 0, 0.83, 0, 8));
      for (let i = 0; i < 3; i++) for (const z of [-0.2, 0, 0.2]) upper.add(Ball(0.045, STUD, 0.25, 0.36 + i * 0.16, z * L.wide));                               // studs
      for (const s of [-1, 1]) {
        if (L.worn && s > 0) continue;                                                                                                                          // a plate lost in the last fight
        const p1 = B(0.44, 0.1, 0.44, WHT, 0, 0.88, s * (0.4 * L.wide + 0.1)); p1.rotation.x = s * 0.3; upper.add(p1);
        const p2 = B(0.46, 0.05, 0.46, GOLD, 0, 0.82, s * (0.4 * L.wide + 0.12)); p2.rotation.x = s * 0.3; upper.add(p2);
        upper.add(P(0.01, 0.07, 0.22, GOLD, 0, 1.02, s * (0.4 * L.wide + 0.14), 4));
      }
      // gold scale skirt in two tiers, with a scalloped hem
      upper.add(flat(P(0.33, 0.44, 0.26, GOLD, 0, -0.02, 0, 8))); upper.add(flat(P(0.4, 0.5, 0.24, GOLD2, 0, -0.22, 0, 8)));
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; upper.add(Ball(0.075, i % 2 ? GOLD : 0xffd23f, Math.cos(a) * 0.3, -0.34, Math.sin(a) * 0.5 * L.wide)); }
      beltBand(GOLD);
      // tail
      const t1 = B(0.46, 0.18, 0.18, GRY, -0.44, 0.0, 0); t1.rotation.z = 0.25; hang(t1, 'tail');
      const t2 = B(0.4, 0.13, 0.13, GRY, -0.8, -0.14, 0); t2.rotation.z = 0.5; hang(t2, 'tail');
      const t3 = B(0.06, 0.44, 0.05, GRY2, -1.0, -0.2, 0); t3.rotation.z = 0.5; hang(t3, 'tail');
      // jets on the back
      for (const z of [-0.17, 0.17]) {
        upper.add(P(0.085, 0.11, 0.34, GOLD, -0.3, 0.52, z, 8)); upper.add(P(0.12, 0.09, 0.08, GOLD2, -0.3, 0.32, z, 8));
        upper.add(live(P(0.085, 0.01, 0.46, FIRE, -0.3, 0.05, z, 6, true), FIRE, 'jet'));
      }
      cuffs(GOLD);
      // the glaive: gold shaft, a long white blade with a gold spine, a spike on the butt
      foreR.add(B(0.065, 2.2, 0.065, GOLD, 0, -0.55, 0)); for (const y of [-0.2, -0.6, -1.5]) foreR.add(B(0.09, 0.05, 0.09, GOLD2, 0, y, 0));
      foreR.add(B(0.3, 0.72, 0.045, WHT, 0.1, -1.95, 0)); foreR.add(P(0.19, 0.01, 0.4, WHT, 0.06, -2.5, 0, 4)); foreR.add(B(0.06, 0.8, 0.06, GOLD, -0.04, -1.95, 0)); foreR.add(B(0.2, 0.1, 0.07, GOLD2, 0.04, -1.58, 0));
      foreR.add(P(0.04, 0.005, 0.2, GOLD2, 0, 0.64, 0, 4).rotateZ(Math.PI));
      for (const kn of [kneeL, kneeR]) for (const z of [-0.09, 0, 0.09]) kn.add(P(0.035, 0.005, 0.16, GOLD, 0.34, -seg + 0.06, z, 4).rotateZ(-Math.PI / 2));     // claws
      break;
    }
    case 'golddevil': {
      // Gold Devil: tricorn, gold devil mask, dark coat with gold epaulettes, a red axe and a glowing red gem
      const COAT = 0x2a3028, TAN = 0xc9a45c, RED = 0xd01c1c, DREAD = 0x2a2018, GEM = 0xff2a2a;
      paint('golddevil'); wrap({ fore: true });
      head.add(P(0.5, 0.5, 0.07, 0x1e2420, 0, 0.46, 0, 3)); head.add(P(0.515, 0.515, 0.03, GOLD, 0, 0.495, 0, 3)); head.add(P(0.17, 0.26, 0.2, 0x1e2420, 0, 0.57, 0, 8));
      for (const [x, z] of [[-0.24, 0], [-0.2, 0.14], [-0.2, -0.14], [-0.1, 0.24], [-0.1, -0.24]]) head.add(B(0.08, 0.5, 0.08, DREAD, x, 0.1, z));   // dreadlocks
      for (const z of [-0.14, 0.14]) { const h = P(0.005, 0.05, 0.2, GOLD, 0.12, 0.5, z, 4); h.rotation.z = -0.5; h.rotation.x = z > 0 ? 0.4 : -0.4; head.add(h); }
      for (const z of [-0.09, 0.09]) head.add(live(B(0.04, 0.035, 0.09, GEM, 0.236, 0.31, z, true), GEM));
      upper.add(P(0.24, 0.3, 0.2, TAN, 0.02, 0.82, 0, 8)); upper.add(B(0.1, 0.5, 0.16, TAN, 0.24, 0.5, 0.06));                                 // scarf
      for (const s of [-1, 1]) {
        upper.add(B(0.34, 0.07, 0.34, GOLD, 0, 0.86, s * 0.52)); for (let i = 0; i < 4; i++) upper.add(B(0.04, 0.16, 0.04, GOLD, -0.12 + i * 0.08, 0.76, s * 0.68));   // epaulettes with fringe
        const tail = B(0.05, 0.95, 0.4, COAT, -0.23, -0.38, s * 0.2); tail.rotation.z = -0.13; hang(tail, 'swayLo'); hang(B(0.055, 0.05, 0.4, GOLD, -0.3, -0.84, s * 0.2));
        upper.add(B(0.3, 0.46, 0.05, COAT, -0.1, -0.2, s * 0.4 * L.wide)); upper.add(B(0.31, 0.05, 0.055, GOLD, -0.1, -0.42, s * 0.4 * L.wide));      // short hip flaps, so the legs show
      }
      beltBand(0x6a2a2a);
      // the red axe
      foreR.add(B(0.07, 1.25, 0.07, 0x8a6a4a, 0, -1.0, 0)); for (const y of [-0.6, -1.0, -1.4]) foreR.add(B(0.09, 0.05, 0.09, GOLD, 0, y, 0));
      foreR.add(B(0.5, 0.42, 0.06, RED, 0.2, -1.42, 0)); foreR.add(B(0.14, 0.5, 0.07, 0xf04a3a, 0.44, -1.42, 0)); foreR.add(B(0.22, 0.26, 0.06, RED, -0.16, -1.42, 0));
      // the gem
      foreL.add(live(P(0.005, 0.13, 0.22, GEM, 0.03, -0.66, 0, 5, true), GEM)); foreL.add(live(P(0.13, 0.005, 0.14, GEM, 0.03, -0.48, 0, 5, true), GEM));
      for (const kn of [kneeL, kneeR]) { kn.add(B(0.22, 0.11, 0.27, RED, 0.2, -seg + 0.09, 0)); kn.add(P(0.16, 0.14, 0.1, 0xf04a3a, 0, -0.06, 0, 8)); }
      break;
    }
    case 'diver': {
      // Deep Sea: a heavy old diving suit. Silver helmet with a red lens, brass collar, air tanks, lead-weight belt, harpoon.
      const SIL = 0xc8ccd2, SIL2 = 0x8a9099, LEA = 0x8a4a2a, LENS = 0xff2a2a, GOLD2 = 0xa87a10;
      paint('diver'); wrap({ fore: true });
      head.add(tx(dome(0.35, 0xffffff, 0, 0.28, 0, false), 'face'));
      head.add(P(0.17, 0.17, 0.08, GOLD, 0.31, 0.295, 0, 8).rotateZ(Math.PI / 2)); head.add(live(P(0.125, 0.125, 0.05, LENS, 0.345, 0.295, 0, 8, true).rotateZ(Math.PI / 2), LENS));
      for (const z of [-1, 1]) { head.add(P(0.1, 0.1, 0.07, GOLD, 0, 0.3, z * 0.33, 8).rotateX(Math.PI / 2)); head.add(P(0.065, 0.065, 0.075, 0x16242c, 0, 0.3, z * 0.335, 8).rotateX(Math.PI / 2)); }
      head.add(P(0.07, 0.1, 0.1, GOLD, 0, 0.66, 0, 8)); head.add(P(0.3, 0.37, 0.12, GOLD, 0, 0.03, 0, 8));
      upper.add(flat(P(0.4, 0.5, 0.2, GOLD, 0, 0.74, 0, 8))); upper.add(flat(P(0.5, 0.5, 0.05, GOLD2, 0, 0.64, 0, 8)));                                    // brass collar plate
      for (const z of [-0.17, 0.17]) { upper.add(P(0.13, 0.13, 0.62, SIL, -0.34, 0.46, z, 8)); upper.add(Ball(0.13, SIL2, -0.34, 0.77, z)); upper.add(P(0.14, 0.14, 0.05, GOLD, -0.34, 0.3, z, 8)); }   // air tanks
      const hose = B(0.05, 0.5, 0.05, 0x2a2a30, -0.26, 0.98, 0.12); hose.rotation.z = -0.5; upper.add(hose);
      pads(SIL, 0.17); beltBand(LEA);
      for (const kn of [kneeL, kneeR]) { kn.add(B(0.5, 0.2, 0.32, GOLD, 0.09, -seg + 0.12, 0)); kn.add(B(0.52, 0.06, 0.34, SIL2, 0.09, -seg + 0.03, 0)); kn.add(P(0.16, 0.14, 0.1, GOLD2, 0, -0.06, 0, 8)); }   // lead boots
      // the harpoon
      foreR.add(B(0.06, 1.9, 0.06, 0xc98a4a, 0, -0.6, 0)); for (const y of [-0.3, -0.62, -1.2]) foreR.add(B(0.085, 0.05, 0.085, GOLD, 0, y, 0));
      foreR.add(P(0.1, 0.005, 0.36, SIL, 0, -1.72, 0, 4));
      for (const s of [-1, 1]) { const barb = B(0.04, 0.2, 0.04, SIL2, s * 0.09, -1.5, 0); barb.rotation.z = s * 0.6; foreR.add(barb); }
      break;
    }
    default:
      eyes(); hair(0x2a2018);
  }

  root.scale.setScalar(L.scale);
  bake([body, upper, head, armL, armR, foreL, foreR, legL, legR, kneeL, kneeR, ...extraBones], litMat);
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
const REST = { aL: 0.9, eL: 1.5, aR: 0.45, eR: 1.75, abL: 0, abR: 0, lL: 0.55, kL: -0.75, lR: -0.45, kR: -0.3, y: -0.1, lean: -0.12, twist: 0, roll: 0, headZ: 0, headY: 0, wing: 0.25 };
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
  aim(T) { return POSE.windup(T); },
  taunt(T, t) { return POSE.dance(T, t); },
  airdive(T) { return POSE.airkick(T); },
  dash(T, t) { return POSE.charge(T, t); },
  heavy(T, t, p, sw) { return POSE.super(T, t, p, sw); },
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

  // ---- Necro: hunched, staff held high. Two staff swings, then a claw swipe.
  'necro:idle'(T, t) {
    const b = Math.sin(t * 2.6);
    T.y = -0.14 + b * 0.015; T.lean = -0.3; T.headZ = 0.2; T.aR = 1.95 + b * 0.05; T.eR = 0.45; T.aL = 0.45; T.eL = 0.9 + b * 0.1; T.abL = 0.35;
    T.lL = 0.4; T.kL = -0.55; T.lR = -0.3; T.kR = -0.3;
  },
  'necro:walk'(T, t) {
    const s = Math.sin(t * 8);
    T.lL = s * 0.5; T.lR = -s * 0.5; T.kL = -(0.25 + 0.5 * Math.max(0, -s)); T.kR = -(0.25 + 0.5 * Math.max(0, s));
    T.y = -0.12 + Math.abs(s) * 0.03; T.lean = -0.34; T.headZ = 0.2; T.aR = 1.9; T.eR = 0.45; T.aL = 0.4 - s * 0.3; T.eL = 0.9; T.abL = 0.3;
    return 26;
  },
  'necro:atk1'(T, t, p, sw) { T.aR = 3.0 - 2.6 * p; T.eR = 0.2; T.twist = 0.45 - 0.8 * p; T.lean = -0.3 - 0.25 * sw; T.aL = 0.3; T.eL = 1.2; T.lL = 0.6; T.kL = -0.7; return 55; },   // overhead smash
  'necro:atk2'(T, t, p, sw) { T.aR = 1.5; T.eR = 0.1; T.twist = 0.95 - 1.7 * p; T.lean = -0.25; T.aL = 0.2; T.eL = 1.4; T.y = -0.14; return 55; },                           // sweeping swing
  'necro:atk3'(T, t, p, sw) {      // claw swipe with the free hand
    T.aL = 2.5 - 2.1 * p; T.eL = 0.25; T.abL = 0.5 * (1 - p); T.twist = -0.6 + 1.2 * p; T.lean = -0.3 - 0.25 * sw; T.aR = 2.3; T.eR = 0.6; T.lL = 0.75; T.kL = -0.8; T.y = -0.16;
    return 55;
  },
  'necro:special'(T, t, p) {       // staff raised, then planted while the claw beckons
    if (p < 0.4) { T.aR = 2.7; T.eR = 0.2; T.lean = 0.05; T.aL = 0.6; T.eL = 1.0; }
    else { T.aR = 0.85; T.eR = 0.15; T.lean = -0.5; T.aL = 2.3; T.eL = 0.7; T.abL = 0.4; T.y = -0.2; T.lL = 0.7; T.kL = -0.9; }
    return 34;
  },
  'necro:super'(T, t, p, sw) { T.aL = T.aR = 2.7; T.abL = T.abR = 0.5; T.eL = T.eR = 0.45; T.y = 0.05 + sw * 0.2; T.lean = 0.22; T.headZ = 0.35; T.lL = 0.1; T.lR = -0.1; T.kL = T.kR = -0.3; return 22; },
  'necro:victory'(T, t) { T.aL = T.aR = 0.95; T.eL = T.eR = 2.0; T.abL = T.abR = -0.35; T.y = 0; T.lean = 0.05; T.twist = -0.65; T.headY = -0.5; T.headZ = Math.sin(t * 3) * 0.05; T.lL = 0.12; T.lR = -0.1; T.kL = T.kR = -0.06; return 10; },

  // ---- T-Train: heavy and wide. Two piston hooks, then a shoulder barge. The launcher fires over the shoulder.
  'train:idle'(T, t) {
    const b = Math.sin(t * 2.2);
    T.y = -0.16 + b * 0.02; T.lL = 0.5; T.kL = -0.7; T.lR = -0.5; T.kR = -0.45; T.aL = 0.6; T.eL = 1.3 + b * 0.05; T.aR = 0.3; T.eR = 1.5; T.abL = T.abR = 0.3; T.lean = -0.1; T.twist = -0.15;
  },
  'train:walk'(T, t) {
    const s = Math.sin(t * 8.5);
    T.lL = s * 0.6; T.lR = -s * 0.6; T.kL = -(0.3 + 0.6 * Math.max(0, -s)); T.kR = -(0.3 + 0.6 * Math.max(0, s));
    T.aL = 0.3 - s * 0.4; T.aR = 0.3 + s * 0.4; T.eL = T.eR = 1.3; T.abL = T.abR = 0.3; T.y = -0.1 + Math.abs(s) * 0.08; T.lean = -0.18; T.twist = s * 0.12;
    return 24;
  },
  'train:atk1'(T, t, p, sw) { T.aR = 1.4; T.eR = 1.25; T.abR = 0.5 * (1 - sw); T.twist = -0.35 + 1.25 * sw; T.lean = -0.2; T.aL = 0.7; T.eL = 1.9; T.y = -0.16; T.lL = 0.6; T.kL = -0.8; return 50; },   // right hook
  'train:atk2'(T, t, p, sw) { T.aL = 1.4; T.eL = 1.25; T.abL = 0.5 * (1 - sw); T.twist = 0.35 - 1.25 * sw; T.lean = -0.2; T.aR = 0.5; T.eR = 1.9; T.y = -0.16; T.lL = 0.6; T.kL = -0.8; return 50; },  // left hook
  'train:atk3'(T, t, p, sw) {      // shoulder barge, like a train buffer
    T.lean = -0.3 - 0.35 * sw; T.twist = -0.8; T.aL = 0.25; T.eL = 2.0; T.aR = -0.5; T.eR = 0.8; T.lL = 0.95; T.kL = -1.0; T.lR = -0.75; T.kR = -0.2; T.y = -0.2;
    return 45;
  },
  'train:special'(T, t, p) {       // bends forward so the launcher on the back points over the shoulder
    T.lean = p < 0.3 ? -0.85 : -1.0 + (p > 0.3 && p < 0.5 ? 0.25 : 0); T.y = -0.26; T.lL = 0.85; T.kL = -1.25; T.lR = -0.55; T.kR = -0.95;
    T.aL = T.aR = 0.95; T.eL = T.eR = 0.5; T.headZ = 0.75;
    return 34;
  },
  'train:victory'(T, t) {         // one fist on the hip, the other pulling an imaginary whistle cord: toot toot
    const s = Math.max(0, Math.sin(t * 6));
    T.aR = 2.75; T.eR = 0.3 + s * 1.1; T.abR = 0.75; T.aL = -0.15; T.eL = 2.0; T.abL = 1.0;
    T.y = s * 0.05; T.lean = 0.08; T.twist = -0.35; T.headY = -0.45; T.headZ = 0.08 + s * 0.06; T.lL = 0.18; T.lR = -0.16; T.kL = T.kR = -0.05;
    return 16;
  },

  // ---- Gundarax: upright and floating on boot jets. Beam sword slashes, then a jet-boosted cross slash.
  'gundarax:idle'(T, t) {
    const b = Math.sin(t * 3);
    T.y = 0.0 + b * 0.03; T.lL = 0.12; T.kL = -0.18; T.lR = -0.08; T.kR = -0.14; T.aL = 0.25; T.eL = 0.4; T.aR = 0.2; T.eR = 0.45; T.abL = T.abR = 0.32 + b * 0.03; T.lean = -0.03;
  },
  'gundarax:walk'(T, t) {
    const s = Math.sin(t * 11);
    T.lL = s * 0.5; T.lR = -s * 0.5; T.kL = -(0.2 + 0.5 * Math.max(0, -s)); T.kR = -(0.2 + 0.5 * Math.max(0, s));
    T.aL = T.aR = -0.55; T.eL = T.eR = 0.3; T.abL = T.abR = 0.4; T.y = -0.02 + Math.abs(s) * 0.04; T.lean = -0.26;
    return 30;
  },
  'gundarax:air'(T) { T.lL = 0.1; T.lR = -0.12; T.kL = T.kR = -0.25; T.aL = T.aR = -0.45; T.abL = T.abR = 0.45; T.eL = T.eR = 0.2; T.y = 0; T.lean = -0.14; },
  'gundarax:atk1'(T, t, p, sw) { T.aR = 2.9 - 2.6 * p; T.eR = 0.12; T.abR = 0.3; T.twist = 0.55 - 1.0 * p; T.lean = -0.1 - 0.15 * sw; T.y = 0; T.lL = 0.4; T.kL = -0.4; T.lR = -0.3; return 55; },
  'gundarax:atk2'(T, t, p, sw) { T.aL = 0.3 + 2.6 * p; T.eL = 0.12; T.abL = 0.3; T.twist = -0.55 + 1.0 * p; T.lean = -0.1 - 0.1 * sw; T.aR = 0.3; T.eR = 0.3; T.y = 0; T.lL = 0.4; T.kL = -0.4; T.lR = -0.3; return 55; },
  'gundarax:atk3'(T, t, p) {       // both swords cross in front as the jets carry the lunge
    const c = sstep(0.15, 0.45, p);
    T.aL = T.aR = 1.5; T.eL = T.eR = 0.08; T.abL = T.abR = 1.3 - 1.75 * c; T.lean = -0.4; T.y = 0.16; T.lL = -0.25; T.lR = -0.5; T.kL = T.kR = -0.45;
    return 50;
  },
  'gundarax:special'(T) { T.aL = T.aR = 1.55; T.eL = T.eR = 0; T.abL = T.abR = 0.08; T.lean = -0.1; T.y = 0.05; T.lL = 0.3; T.lR = -0.3; T.kL = T.kR = -0.3; return 34; },
  'gundarax:super'(T, t, p, sw) {  // rises on the jets, arms spread, then points down at the targets
    T.y = 0.75 * sstep(0, 0.3, p) * (1 - sstep(0.85, 1, p)); T.lL = 0.08; T.lR = -0.08; T.kL = T.kR = -0.2;
    if (p < 0.3) { T.aL = T.aR = 0.3; T.abL = T.abR = 1.35; T.eL = T.eR = 0.1; T.lean = 0.15; } else { T.aL = T.aR = 1.15; T.abL = T.abR = 0.25; T.eL = T.eR = 0.05; T.lean = -0.25; }
    return 26;
  },
  'gundarax:victory'(T, t) { T.aL = T.aR = 2.75; T.abL = T.abR = -0.28; T.eL = T.eR = 0.2; T.y = 0.02; T.twist = -0.65; T.headY = -0.45; T.lean = 0.05; T.lL = 0.14; T.lR = -0.12; T.kL = T.kR = -0.08; return 10; },

  // ---- Motion Man: never stands still. Dashing machete slash, rifle butt, spin slash. Fires the rifle from a skid.
  'motion:idle'(T, t) {
    const b = Math.abs(Math.sin(t * 8));
    T.y = -0.12 + b * 0.05; T.lean = -0.3; T.lL = 0.6; T.kL = -0.9 + b * 0.15; T.lR = -0.6; T.kR = -0.5 - b * 0.15; T.aR = 0.25; T.eR = 1.2; T.aL = 0.95; T.eL = 1.0; T.twist = -0.2;
  },
  'motion:walk'(T, t) {
    const s = Math.sin(t * 17);
    T.lL = s * 1.0; T.lR = -s * 1.0; T.kL = -(0.3 + 1.1 * Math.max(0, -s)); T.kR = -(0.3 + 1.1 * Math.max(0, s));
    T.aL = -s * 1.0; T.aR = s * 1.0; T.eL = T.eR = 1.45; T.y = -0.06 + Math.abs(s) * 0.07; T.lean = -0.5; T.twist = s * 0.22;
    return 44;
  },
  'motion:atk1'(T, t, p, sw) { T.aR = 2.7 - 2.4 * p; T.eR = 0.15; T.twist = 0.6 - 1.1 * p; T.lean = -0.45; T.lL = 0.9; T.kL = -0.9; T.lR = -0.8; T.kR = -0.2; T.aL = 0.3; T.eL = 1.5; T.y = -0.14; return 60; },
  'motion:atk2'(T, t, p, sw) { T.aL = 0.6 + sw * 0.95; T.eL = 1.25 * (1 - sw); T.twist = -0.2 - 0.55 * sw; T.lean = -0.35; T.aR = -0.3; T.eR = 0.6; T.lL = 0.7; T.kL = -0.8; return 60; },
  'motion:atk3'(T, t, p) {          // spin with the blade held out
    T.spin = Math.PI * 2 * Math.min(1, p / 0.45);
    T.aR = 1.5; T.eR = 0.05; T.abR = 0.2; T.aL = 0.4; T.eL = 1.8; T.lean = -0.12; T.y = -0.08; T.lL = 0.3; T.kL = -0.5; T.lR = -0.3; T.kR = -0.5;
    return 60;
  },
  'motion:special'(T) { T.aL = 1.57; T.eL = 0; T.twist = -0.55; T.lean = 0.18; T.lL = 1.0; T.kL = -0.25; T.lR = -0.25; T.kR = -1.05; T.aR = -0.5; T.eR = 0.4; T.y = -0.14; return 40; },   // skids and fires
  'motion:super'(T, t, p) {         // runs on the spot to charge up, then fires
    if (p < 0.4) { const s = Math.sin(t * 28); T.lL = s * 0.8; T.lR = -s * 0.8; T.kL = -(0.4 + Math.max(0, -s)); T.kR = -(0.4 + Math.max(0, s)); T.aL = -s; T.aR = s; T.eL = T.eR = 1.5; T.lean = -0.3; T.y = -0.05 + Math.abs(s) * 0.06; return 50; }
    T.aL = 1.57; T.eL = 0; T.twist = -0.55; T.lean = 0.3; T.lL = 1.05; T.kL = -0.2; T.lR = -0.3; T.kR = -1.1; T.aR = -0.6; T.eR = 0.4; T.y = -0.16;
    return 40;
  },
  'motion:victory'(T, t) {
    const s = Math.sin(t * 12);
    T.lL = 0.3 + s * 0.6; T.lR = 0.3 - s * 0.6; T.kL = -(0.3 + 0.7 * Math.max(0, s)); T.kR = -(0.3 + 0.7 * Math.max(0, -s)); T.aL = -s * 0.6; T.aR = s * 0.6; T.eL = T.eR = 1.4;
    T.y = Math.abs(s) * 0.06; T.lean = -0.05; T.twist = -0.55 + s * 0.08; T.headY = -0.4;
    return 30;
  },

  // ---- Yannekinesis: floats, arms out like a puppeteer. Gravity push, floating backhand, then a pull-down slam.
  'yann:idle'(T, t) {
    const b = Math.sin(t * 2.4);
    T.y = 0.12 + b * 0.05; T.lL = 0.18; T.kL = -0.55; T.lR = -0.1; T.kR = -0.75; T.aL = T.aR = 0.7; T.abL = T.abR = 0.85 + b * 0.06; T.eL = 1.0 + Math.sin(t * 3.1) * 0.15; T.eR = 1.0 + Math.cos(t * 2.7) * 0.15; T.lean = -0.05;
  },
  'yann:walk'(T, t) { T.y = 0.14 + Math.sin(t * 4) * 0.03; T.lean = -0.36; T.lL = -0.3; T.kL = -0.5; T.lR = -0.55; T.kR = -0.3; T.aL = T.aR = 0.25; T.abL = T.abR = 0.95; T.eL = T.eR = 0.6; T.headZ = 0.25; return 20; },
  'yann:air'(T, t) { T.y = 0; T.lL = 0.1; T.kL = -0.6; T.lR = -0.2; T.kR = -0.8; T.aL = T.aR = 0.5; T.abL = T.abR = 1.1; T.eL = T.eR = 0.5; T.lean = -0.1; },
  'yann:atk1'(T, t, p, sw) { T.aR = 0.7 + sw * 0.87; T.eR = 1.0 * (1 - sw); T.abR = 0.6 * (1 - sw); T.aL = -0.2; T.abL = 0.7; T.eL = 0.6; T.twist = 0.5 * sw; T.lean = -0.15 * sw; T.y = 0.12; T.lL = 0.18; T.kL = -0.55; T.lR = -0.1; T.kR = -0.75; return 50; },   // open-palm gravity push
  'yann:atk2'(T, t, p, sw) { T.aL = 1.5; T.eL = 0.1; T.abL = 0.1; T.twist = -1.0 + 1.9 * p; T.y = 0.22 + sw * 0.08; T.aR = 0.4; T.abR = 0.9; T.eR = 0.5; T.lL = 0.4; T.kL = -1.0; T.lR = 0.1; T.kR = -1.1; return 50; },                                                   // floating backhand
  'yann:atk3'(T, t, p) {            // both hands lifted, then dragged down to slam the enemy into the ground
    if (p < 0.42) { T.aL = T.aR = 2.9; T.abL = T.abR = 0.4; T.eL = T.eR = 0.2; T.y = 0.4; T.lean = 0.15; } else { T.aL = T.aR = 0.35; T.abL = T.abR = 0.5; T.eL = T.eR = 0.1; T.y = 0.02; T.lean = -0.5; }
    T.lL = 0.2; T.kL = -0.6; T.lR = -0.1; T.kR = -0.8;
    return 40;
  },
  'yann:special'(T, t, p) {         // flicks the gravity ball out of the gauntlet
    if (p < 0.3) { T.aL = -0.5; T.eL = 1.7; T.twist = -0.5; } else { T.aL = 1.6; T.eL = 0; T.twist = 0.45; T.lean = -0.15; }
    T.aR = 0.5; T.abR = 0.9; T.eR = 0.7; T.y = 0.14; T.lL = 0.18; T.kL = -0.55; T.lR = -0.1; T.kR = -0.75;
    return 40;
  },
  'yann:super'(T, t, p, sw) { T.y = 0.45 + sw * 0.25; T.aL = T.aR = 1.4; T.abL = T.abR = 1.3; T.eL = T.eR = 0.2; T.lean = 0.16; T.headZ = 0.3; T.lL = 0.1; T.kL = -0.4; T.lR = -0.05; T.kR = -0.6; return 20; },
  'yann:victory'(T, t) { T.lean = -0.55 + Math.sin(t * 2) * 0.03; T.aR = 0.9; T.eR = 1.7; T.abR = -0.4; T.aL = 0.2; T.abL = 1.1; T.eL = 0.2; T.y = 0; T.twist = -0.5; T.headY = -0.4; T.lL = 0.25; T.lR = -0.3; T.kL = T.kR = -0.1; return 9; },

  // ---- extra moves: jump attack (airdive), running attack (dash), heavy attack
  'fish:airdive'(T) { T.lR = 0.9; T.kR = -0.05; T.lL = 0.2; T.kL = -1.7; T.lean = 0.5; T.aL = T.aR = -0.6; T.abL = T.abR = 0.7; T.eL = T.eR = 0.3; T.y = 0; return 40; },
  'fish:dash'(T) { T.y = -0.55; T.lean = 0.75; T.lR = 1.5; T.kR = -0.05; T.lL = 1.2; T.kL = -1.5; T.aL = -0.9; T.aR = -0.5; T.eL = T.eR = 0.4; return 40; },     // sliding tackle
  'fish:heavy'(T, t, p) {          // crouch, then a rising uppercut
    if (p < 0.38) { T.y = -0.36; T.lL = T.lR = 0.9; T.kL = T.kR = -1.6; T.aR = -0.6; T.eR = 1.6; T.twist = 0.6; T.lean = -0.35; T.aL = 0.9; T.eL = 1.7; }
    else { T.y = 0.32 * (1 - sstep(0.7, 1, p)); T.aR = 2.9; T.eR = 0.4; T.twist = -0.6; T.lean = 0.2; T.lL = 0.15; T.kL = -0.2; T.lR = -0.3; T.kR = -0.5; T.aL = 0.2; T.eL = 1.6; }
    return 42;
  },
  'necro:airdive'(T) { T.aR = 0.25; T.eR = 0.1; T.aL = 0.4; T.eL = 0.2; T.abL = 0.3; T.lean = -0.3; T.lL = 0.6; T.kL = -1.4; T.lR = 0.3; T.kR = -1.5; T.y = 0; return 40; },   // staff pointing straight down
  'necro:dash'(T) { T.aL = 1.3; T.eL = 0.1; T.lean = -0.6; T.y = -0.25; T.twist = 0.6; T.lL = 0.9; T.kL = -1.1; T.lR = -0.6; T.kR = -0.6; T.aR = 2.4; T.eR = 0.5; return 45; },
  'necro:heavy'(T, t, p) { T.spin = Math.PI * 2 * sstep(0.1, 0.6, p); T.aR = 1.5; T.eR = 0.05; T.abR = 0.3; T.aL = 1.5; T.abL = 1.2; T.eL = 0.2; T.y = -0.1; T.lean = -0.1; T.lL = 0.3; T.kL = -0.5; T.lR = -0.3; T.kR = -0.5; return 45; },
  'train:airdive'(T) { T.roll = -1.2; T.y = 0.35; T.aL = T.aR = 2.4; T.abL = T.abR = 1.0; T.eL = T.eR = 0.2; T.lL = 0.2; T.lR = -0.2; T.kL = T.kR = -0.4; T.headZ = 0.8; T.lean = 0; return 30; },   // belly flop
  'train:dash'(T, t, p, sw) { return POSE['train:atk3'](T, t, p, 1); },
  'train:heavy'(T, t, p) {         // both fists raised, then driven into the ground
    if (p < 0.45) { T.aL = T.aR = 3.0; T.eL = T.eR = 0.25; T.y = 0.12; T.lean = 0.22; T.lL = 0.15; T.lR = -0.15; T.kL = T.kR = -0.15; }
    else { T.aL = T.aR = 0.7; T.eL = T.eR = 0.05; T.y = -0.4; T.lean = -0.65; T.lL = T.lR = 0.95; T.kL = T.kR = -1.7; }
    return 36;
  },
  'gundarax:airdive'(T, t) { T.spin = t * 20; T.aL = T.aR = 1.5; T.abL = T.abR = 1.3; T.eL = T.eR = 0.05; T.lean = -0.5; T.lL = 0.1; T.lR = -0.1; T.kL = T.kR = -0.3; T.y = 0; return 40; },
  'gundarax:dash'(T) { T.roll = -0.95; T.y = 0.4; T.aR = 2.95; T.eR = 0.05; T.aL = -0.2; T.eL = 0.3; T.lL = 0.05; T.lR = -0.15; T.kL = T.kR = -0.15; T.lean = 0; T.headZ = 0.7; return 45; },      // flying stab
  'gundarax:heavy'(T, t, p) {      // both swords sweep from low to high
    const u = sstep(0.15, 0.5, p);
    T.aL = T.aR = 0.2 + 2.7 * u; T.eL = T.eR = 0.1; T.abL = T.abR = 0.35; T.y = -0.25 * (1 - u) + 0.35 * u * (1 - sstep(0.75, 1, p)); T.lean = -0.35 + 0.55 * u;
    T.lL = T.lR = 0.7 * (1 - u); T.kL = T.kR = -1.3 * (1 - u) - 0.1;
    return 45;
  },
  'motion:airdive'(T, t) { T.spin = t * 24; T.aR = 1.5; T.abR = 1.3; T.eR = 0.05; T.aL = 0.5; T.eL = 1.7; T.lL = 0.9; T.kL = -1.6; T.lR = 0.6; T.kR = -1.5; T.y = 0; T.lean = -0.2; return 40; },
  'motion:dash'(T, t) { const s = Math.sin(t * 30); T.lean = -0.75; T.y = -0.18; T.lL = s; T.lR = -s; T.kL = T.kR = -0.8; T.aR = -1.0; T.eR = 0.1; T.abR = 0.5; T.aL = 0.9; T.eL = 1.6; return 60; },
  'motion:heavy'(T, t) { POSE['motion:special'](T); T.lean = 0.14 + Math.sin(t * 60) * 0.05; T.aL = 1.57 + Math.sin(t * 60) * 0.05; return 50; },   // braced, rifle kicking
  'yann:airdive'(T) { T.aL = T.aR = 0.2; T.abL = T.abR = 0.5; T.eL = T.eR = 0.05; T.lean = -0.25; T.lL = 0.5; T.kL = -1.3; T.lR = 0.3; T.kR = -1.4; T.y = 0; return 40; },
  'yann:dash'(T, t, p) {           // reaches out, then drags the hand back
    if (p < 0.45) { T.aR = 1.57; T.eR = 0; T.abR = 0.1; T.twist = 0.4; } else { T.aR = 0.2; T.eR = 2.0; T.twist = -0.4; T.lean = 0.15; }
    T.aL = 0.5; T.abL = 0.9; T.eL = 0.7; T.y = 0.12; T.lL = 0.18; T.kL = -0.55; T.lR = -0.1; T.kR = -0.75;
    return 40;
  },
  'yann:heavy'(T, t, p) {          // lifts with both hands, then throws
    if (p < 0.66) { T.aR = 2.6; T.eR = 0.3; T.abR = 0.3; T.aL = 2.2; T.abL = 0.5; T.eL = 0.4; T.lean = 0.2; T.y = 0.2; } else { T.aR = T.aL = 1.3; T.eR = T.eL = 0; T.lean = -0.4; T.y = 0.1; T.twist = -0.3; }
    T.lL = 0.18; T.kL = -0.55; T.lR = -0.1; T.kR = -0.75;
    return 36;
  },

  // ---- Bikers: street brawlers with a big wound-up haymaker
  point(T) { T.y = -0.3; T.lL = 0.9; T.kL = -1.6; T.lR = -0.25; T.kR = -1.25; T.lean = -0.08; T.aR = 1.75; T.eR = 0.02; T.aL = 0.3; T.eL = 1.0; T.headZ = 0.2; return 20; },       // on one knee, arm out
  'biker:idle'(T, t) { const b = Math.sin(t * 3.2); T.y = -0.1 + b * 0.015; T.lean = -0.08; T.aL = 0.75; T.eL = 1.45; T.aR = 0.5; T.eR = 1.6 + b * 0.06; T.abL = T.abR = 0.25; T.lL = 0.45; T.kL = -0.6; T.lR = -0.4; T.kR = -0.3; T.twist = -0.2; },
  'biker:walk'(T, t) {
    const s = Math.sin(t * 9.5);
    T.lL = s * 0.55; T.lR = -s * 0.55; T.kL = -(0.2 + 0.5 * Math.max(0, -s)); T.kR = -(0.2 + 0.5 * Math.max(0, s));
    T.aL = 0.3 - s * 0.5; T.aR = 0.3 + s * 0.5; T.eL = T.eR = 0.9; T.abL = T.abR = 0.4; T.twist = s * 0.28; T.lean = -0.1; T.y = -0.05 + Math.abs(s) * 0.04;
    return 26;
  },
  'biker:windup'(T) { T.aR = -1.3; T.eR = 1.5; T.abR = 0.5; T.twist = 0.8; T.lean = 0.15; T.aL = 1.0; T.eL = 0.9; return 24; },
  'biker:atk1'(T, t, p, sw) { T.aR = 1.5; T.eR = 0.9 * (1 - sw); T.abR = 0.9 * (1 - p); T.twist = 0.8 - 1.7 * Math.min(1, p * 2.2); T.lean = -0.3; T.lL = 0.7; T.kL = -0.8; T.aL = 0.5; T.eL = 1.8; return 50; },
  // ---- Laser bikers: gun arm held low, then levelled side-on to fire
  'biker:chainwind'(T, t) { T.aR = 3.0 + Math.sin(t * 22) * 0.25; T.eR = 0.35; T.abR = 0.3 * Math.cos(t * 22); T.twist = 0.35; T.lean = 0.12; T.aL = 0.7; T.eL = 1.4; T.lL = 0.35; T.kL = -0.5; T.lR = -0.3; T.kR = -0.3; return 30; },
  'biker:chainswing'(T, t, p, sw) { T.aR = 2.6 - p * 2.2; T.eR = 0.2; T.abR = 1.0 - p * 1.8; T.twist = 0.8 - p * 1.6; T.lean = -0.3 * sw - 0.1; T.aL = 0.4; T.eL = 1.6; T.lL = 0.6; T.kL = -0.8; T.lR = -0.5; T.kR = -0.2; T.y = -0.14; return 30; },
  'biker:charge'(T, t) { POSE['biker:walk'](T, t * 2); T.lean = -0.62; T.headZ = 0.4; T.aR = 0.2; T.eR = 2.1; T.abR = -0.3; T.aL = -0.5; T.eL = 0.6; T.y = -0.16; return 24; },
  'biker:toss'(T) { T.aL = 3.0; T.eL = 0.5; T.abL = 0.3; T.twist = 0.5; T.lean = 0.15; T.aR = 0.5; T.eR = 1.6; T.lL = 0.4; T.kL = -0.4; T.lR = -0.35; T.kR = -0.2; T.y = -0.08; return 26; },
  'bikergun:fireup'(T, t) { T.aR = 3.0 + Math.sin(t * 30) * 0.05; T.eR = 0.08; T.abR = 0.1; T.aL = 0.6; T.eL = 1.4; T.lean = 0.14; T.headZ = 0.35; T.twist = -0.2; T.lL = 0.35; T.kL = -0.3; T.lR = -0.3; T.kR = -0.2; T.y = -0.05; return 30; },
  'bikergun:tuck'(T) { T.y = -0.42; T.lean = -1.0; T.headZ = -0.5; T.lL = 1.7; T.kL = -2.3; T.lR = 1.7; T.kR = -2.3; T.aL = 1.2; T.eL = 2.0; T.aR = 1.2; T.eR = 2.0; return 30; },
  'bikergun:idle'(T, t) { const b = Math.sin(t * 3); T.y = -0.07 + b * 0.015; T.lean = -0.05; T.aR = 0.35; T.eR = 0.5; T.aL = 0.5; T.eL = 1.2; T.lL = 0.35; T.kL = -0.45; T.lR = -0.3; T.kR = -0.25; T.twist = -0.25; },
  'bikergun:walk'(T, t) { POSE['biker:walk'](T, t); T.aR = 0.5; T.eR = 0.6; T.abR = 0.15; return 26; },
  'bikergun:windup'(T) { T.aR = 1.57; T.eR = 0; T.twist = -0.5; T.aL = 0.4; T.eL = 1.7; T.lean = 0; T.headY = 0.35; T.lL = 0.35; T.kL = -0.4; T.lR = -0.35; T.kR = -0.25; T.y = -0.06; return 26; },
  'bikergun:atk1'(T, t, p, sw) { POSE['bikergun:windup'](T); T.aR = 1.57 + sw * 0.4; T.eR = sw * 0.3; T.lean = sw * 0.12; return 50; },

  // ---- Robot Gorilla: knuckle-walks, rears up to smash, gallops on all fours, beats its chest
  'gorilla:idle'(T, t) { const b = Math.sin(t * 2.4); T.lean = -0.55; T.y = -0.18 + b * 0.02; T.aL = T.aR = 0.75; T.eL = T.eR = 0.15; T.abL = T.abR = 0.3; T.lL = 0.7; T.kL = -1.0; T.lR = 0.4; T.kR = -0.9; T.headZ = 0.45; },
  'gorilla:walk'(T, t) {
    const s = Math.sin(t * 7);
    T.lean = -0.6; T.y = -0.18 + Math.abs(s) * 0.06; T.aL = 0.75 + s * 0.5; T.aR = 0.75 - s * 0.5; T.eL = T.eR = 0.15; T.abL = T.abR = 0.3;
    T.lL = 0.55 - s * 0.4; T.lR = 0.55 + s * 0.4; T.kL = -0.95 - 0.3 * Math.max(0, s); T.kR = -0.95 - 0.3 * Math.max(0, -s); T.headZ = 0.5;
    return 22;
  },
  'gorilla:windup'(T) { T.lean = 0.22; T.y = 0.02; T.aL = T.aR = 2.9; T.eL = T.eR = 0.4; T.abL = T.abR = 0.3; T.headZ = 0.2; T.lL = 0.2; T.kL = -0.3; T.lR = -0.2; T.kR = -0.3; return 20; },
  'gorilla:atk1'(T, t, p) { const d = Math.min(1, p * 2.5); T.aL = T.aR = 2.9 - 2.3 * d; T.eL = T.eR = 0.1; T.abL = T.abR = 0.2; T.lean = 0.22 - 0.9 * d; T.y = -0.22 * d; T.lL = 0.2 + 0.6 * d; T.lR = -0.2 + 0.8 * d; T.kL = T.kR = -0.3 - 0.9 * d; T.headZ = 0.4 * d; return 50; },
  'gorilla:charge'(T, t) {
    const s = Math.sin(t * 20);
    T.lean = -0.95; T.y = -0.3; T.aL = 1.2 + s * 0.5; T.aR = 1.2 - s * 0.5; T.eL = T.eR = 0.1; T.lL = 0.9 - s * 0.5; T.lR = 0.9 + s * 0.5; T.kL = T.kR = -1.1; T.headZ = 0.95;
    return 40;
  },
  'gorilla:crouch'(T) { T.lean = -0.75; T.y = -0.42; T.aL = T.aR = 0.6; T.eL = T.eR = 0.1; T.lL = T.lR = 1.0; T.kL = T.kR = -1.7; T.headZ = 0.6; return 30; },
  'gorilla:air'(T) { T.aL = T.aR = 2.8; T.abL = T.abR = 0.5; T.eL = T.eR = 0.3; T.lL = 1.0; T.kL = -1.5; T.lR = 0.7; T.kR = -1.4; T.y = 0; T.lean = 0.1; return 24; },
  'gorilla:aim'(T) { T.aL = 1.5; T.eL = 0.05; T.lean = -0.2; T.y = -0.14; T.aR = 0.5; T.eR = 0.4; T.twist = 0.4; T.lL = 0.6; T.kL = -0.8; T.lR = -0.3; T.kR = -0.6; T.headZ = 0.2; return 24; },
  'gorilla:special'(T, t, p, sw) { POSE['gorilla:aim'](T); T.aL = 1.5 + sw * 0.45; T.lean = -0.2 + sw * 0.2; return 50; },
  'gorilla:taunt'(T, t) { const s = Math.sin(t * 22); T.aL = T.aR = 1.1; T.eL = 2.0 + s * 0.4; T.eR = 2.0 - s * 0.4; T.abL = T.abR = -0.2; T.lean = 0.18; T.y = 0; T.headZ = -0.35; T.lL = 0.25; T.kL = -0.4; T.lR = -0.2; T.kR = -0.35; return 40; },

  // ---- Tri Bomb: stalks with the wings folded, spreads them to fire, glides when airborne
  'tribomb:idle'(T, t) { const b = Math.sin(t * 2.8); T.y = -0.06 + b * 0.02; T.aL = T.aR = 0.45; T.eL = T.eR = 0.7; T.abL = T.abR = 0.35; T.lean = -0.05; T.wing = 0.3 + b * 0.06; T.lL = 0.35; T.kL = -0.45; T.lR = -0.3; T.kR = -0.25; },
  'tribomb:walk'(T, t) {
    const s = Math.sin(t * 9);
    T.lL = s * 0.5; T.lR = -s * 0.5; T.kL = -(0.2 + 0.5 * Math.max(0, -s)); T.kR = -(0.2 + 0.5 * Math.max(0, s));
    T.aL = T.aR = 0.4; T.eL = T.eR = 0.6; T.abL = T.abR = 0.3; T.lean = -0.14; T.y = -0.04 + Math.abs(s) * 0.03; T.wing = 0.1;
    return 26;
  },
  'tribomb:air'(T, t) { T.wing = 0.85 + Math.sin(t * 13) * 0.15; T.lL = 0.25; T.kL = -0.7; T.lR = -0.1; T.kR = -0.9; T.aL = T.aR = 0.35; T.abL = T.abR = 0.6; T.eL = T.eR = 0.2; T.lean = -0.2; T.y = 0; return 30; },
  'tribomb:aim'(T) { T.aL = T.aR = 1.5; T.eL = T.eR = 0; T.abL = T.abR = 0.15; T.lean = 0.05; T.wing = 0.9; T.y = -0.08; T.lL = 0.4; T.kL = -0.5; T.lR = -0.4; T.kR = -0.3; return 24; },
  'tribomb:special'(T, t, p, sw) { POSE['tribomb:aim'](T); T.aL = T.aR = 1.5 + sw * 0.5; T.eL = T.eR = sw * 0.3; T.lean = 0.05 + sw * 0.2; T.wing = 1; return 50; },
  'tribomb:super'(T, t, p, sw) { POSE['tribomb:aim'](T); T.aL = T.aR = 2.3 + sw * 0.3; T.lean = 0.15 + sw * 0.15; T.wing = 1; return 40; },
  'tribomb:windup'(T) { T.aR = -1.0; T.eR = 1.3; T.twist = 0.7; T.wing = 0.6; T.aL = 0.9; T.eL = 0.8; return 24; },
  'tribomb:atk1'(T, t, p) { T.aR = 1.5; T.eR = 0.2; T.twist = 0.7 - 1.5 * Math.min(1, p * 2.2); T.lean = -0.25; T.wing = 0.7; T.aL = 0.4; T.eL = 1.4; return 50; },
  'tribomb:hurt'(T) { POSE.hurt(T); T.wing = 0.6; return 40; },
  'tribomb:taunt'(T, t) { T.aL = T.aR = 1.0; T.abL = T.abR = 1.2; T.eL = T.eR = 0.2; T.wing = 0.85 + Math.sin(t * 16) * 0.15; T.lean = 0.15; T.headZ = -0.2; T.y = 0; T.lL = 0.3; T.kL = -0.35; T.lR = -0.3; T.kR = -0.3; return 30; },

  // ---- Factory robots: stiff and mechanical. The brawler raises one arm like a piston and hammers it down.
  'robot:idle'(T, t) { const tw = Math.sin(t * 9) > 0.96 ? 0.1 : 0; T.y = -0.02; T.lean = 0; T.aL = T.aR = 0.1; T.eL = T.eR = 0.25 + tw; T.abL = T.abR = 0.12; T.lL = 0.08; T.lR = -0.08; T.kL = T.kR = -0.1; T.headY = Math.sin(t * 1.3) * 0.5; return 30; },
  'robot:walk'(T, t) { const s = Math.sin(t * 8); T.lL = s * 0.5; T.lR = -s * 0.5; T.kL = T.kR = -0.12; T.aL = s * 0.45; T.aR = -s * 0.45; T.eL = T.eR = 0.2; T.abL = T.abR = 0.1; T.y = -0.02 + Math.abs(s) * 0.03; T.lean = -0.04; return 60; },
  'robot:windup'(T) { T.aR = 3.0; T.eR = 0.05; T.aL = 0.1; T.eL = 0.2; T.lean = 0.1; T.y = -0.02; T.lL = 0.08; T.lR = -0.08; T.kL = T.kR = -0.1; return 60; },
  'robot:atk1'(T, t, p) { const d = Math.min(1, p * 3); T.aR = 3.0 - 2.5 * d; T.eR = 0.05; T.aL = 0.1; T.eL = 0.2; T.lean = 0.1 - 0.35 * d; T.y = -0.02; T.lL = 0.3; T.lR = -0.2; T.kL = T.kR = -0.2; return 70; },
  'robot:hurt'(T, t) { T.lean = 0.3; T.headZ = 0.4; T.aL = T.aR = 0.8 + Math.sin(t * 50) * 0.3; T.eL = T.eR = 0.3; T.y = -0.02; T.lL = 0.1; T.lR = -0.1; T.kL = T.kR = -0.15; return 60; },
  'robot:fistaim'(T, t) { T.aR = 1.57; T.eR = 0; T.aL = 1.2; T.eL = 0.9; T.abL = -0.5; T.lean = 0.14; T.twist = -0.25; T.y = -0.08; T.lL = 0.4; T.kL = -0.4; T.lR = -0.4; T.kR = -0.15; return 40; },
  'robot:magnet'(T, t) { T.aR = 1.57 + Math.sin(t * 40) * 0.03; T.eR = 0; T.aL = 1.45; T.eL = 0.2; T.abL = -0.3; T.lean = -0.12; T.twist = -0.1; T.y = -0.1; T.lL = 0.5; T.kL = -0.5; T.lR = -0.45; T.kR = -0.15; return 40; },
  'robotgun:mortar'(T, t, p, sw) { T.aR = 2.75 - (sw || 0) * 0.25; T.eR = 0; T.aL = 0.3; T.eL = 0.6; T.lean = -0.14 - (sw || 0) * 0.08; T.headZ = -0.35; T.y = -0.1; T.lL = 0.35; T.kL = -0.4; T.lR = -0.35; T.kR = -0.2; return 40; },
  'robotgun:idle'(T, t) { POSE['robot:idle'](T, t); T.aR = 0.3; return 30; },
  'robotgun:walk'(T, t) { POSE['robot:walk'](T, t); T.aR = 0.5; T.eR = 0.3; return 60; },
  'robotgun:windup'(T) { T.aR = 1.57; T.eR = 0; T.aL = 0.1; T.eL = 0.2; T.lean = 0; T.y = -0.02; T.lL = 0.08; T.lR = -0.08; T.kL = T.kR = -0.1; return 60; },
  'robotgun:atk1'(T, t, p, sw) { POSE['robotgun:windup'](T); T.aR = 1.57 + sw * 0.25; T.lean = sw * 0.08; return 70; },
  'robotgun:hurt'(T, t) { return POSE['robot:hurt'](T, t); },

  // ---- Proberman: stands tall with the orbs held out, throws them, calls beams down, vanishes and reappears
  'prober:idle'(T, t) { const b = Math.sin(t * 2.2); T.y = -0.02 + b * 0.015; T.lean = 0.03; T.aL = T.aR = 0.5; T.abL = T.abR = 0.75; T.eL = T.eR = 1.5 + b * 0.06; T.lL = 0.1; T.lR = -0.1; T.kL = T.kR = -0.1; T.headZ = Math.sin(t * 1.1) * 0.08; },
  'prober:walk'(T, t) { const s = Math.sin(t * 7); T.lL = s * 0.3; T.lR = -s * 0.3; T.kL = T.kR = -0.15; T.y = -0.02; T.lean = -0.08; T.aL = T.aR = 0.5; T.abL = T.abR = 0.7; T.eL = T.eR = 1.5; return 22; },
  'prober:aim'(T) { T.aR = -0.8; T.eR = 1.4; T.twist = 0.6; T.aL = 1.2; T.eL = 0.3; T.lean = 0.1; T.y = -0.02; T.lL = 0.2; T.lR = -0.3; T.kL = T.kR = -0.15; return 24; },
  'prober:special'(T) { T.aR = 1.6; T.eR = 0.05; T.twist = -0.5; T.aL = 0.3; T.abL = 0.8; T.eL = 1.2; T.lean = -0.2; T.y = -0.04; T.lL = 0.5; T.kL = -0.5; T.lR = -0.3; T.kR = -0.2; return 40; },
  'prober:super'(T, t) { T.aL = T.aR = 2.8; T.abL = T.abR = 0.5; T.eL = T.eR = 0.3; T.headZ = -0.3; T.lean = 0.12; T.y = 0.02 + Math.sin(t * 20) * 0.01; T.lL = 0.1; T.lR = -0.1; T.kL = T.kR = -0.1; return 24; },
  'prober:windup'(T) { T.aR = -1.0; T.eR = 1.3; T.twist = 0.7; T.aL = 0.6; T.abL = 0.6; T.eL = 1.2; T.lean = 0.1; T.y = -0.02; return 24; },
  'prober:atk1'(T, t, p) { T.aR = 1.5; T.eR = 0.15; T.twist = 0.7 - 1.5 * Math.min(1, p * 2.2); T.lean = -0.22; T.aL = 0.4; T.abL = 0.6; T.eL = 1.3; T.y = -0.04; T.lL = 0.5; T.kL = -0.5; return 50; },
  'prober:crouch'(T) { T.y = -0.3; T.aL = T.aR = 0.95; T.eL = T.eR = 2.0; T.abL = T.abR = -0.3; T.lean = -0.3; T.lL = T.lR = 0.7; T.kL = T.kR = -1.3; T.headZ = 0.3; return 30; },
  'prober:taunt'(T, t) { T.aL = T.aR = 0.9; T.abL = T.abR = 1.2; T.eL = T.eR = 0.5; T.headZ = Math.sin(t * 6) * 0.28; T.lean = 0.08; T.y = 0; T.lL = 0.12; T.lR = -0.12; T.kL = T.kR = -0.1; return 20; },

  // ---- Nick: a heavy suit. Stomps, hammers with both fists, braces to fire the rifles, dashes on the leg jets.
  'nick:idle'(T, t) { const b = Math.sin(t * 2.4); T.y = -0.12 + b * 0.015; T.lL = 0.45; T.kL = -0.65; T.lR = -0.45; T.kR = -0.4; T.aL = 0.55; T.eL = 1.2; T.aR = 0.4; T.eR = 1.35 + b * 0.05; T.abL = T.abR = 0.35; T.lean = -0.06; },
  'nick:walk'(T, t) {
    const s = Math.sin(t * 7.5);
    T.lL = s * 0.55; T.lR = -s * 0.55; T.kL = -(0.3 + 0.5 * Math.max(0, -s)); T.kR = -(0.3 + 0.5 * Math.max(0, s));
    T.aL = 0.4 - s * 0.3; T.aR = 0.4 + s * 0.3; T.eL = T.eR = 1.2; T.abL = T.abR = 0.35; T.y = -0.1 + Math.abs(s) * 0.07; T.lean = -0.12; T.twist = s * 0.1;
    return 22;
  },
  'nick:windup'(T) { T.aL = T.aR = 2.9; T.eL = T.eR = 0.35; T.abL = T.abR = 0.3; T.lean = 0.2; T.y = -0.02; T.lL = 0.2; T.lR = -0.2; T.kL = T.kR = -0.25; return 22; },
  'nick:atk1'(T, t, p) { const d = Math.min(1, p * 2.5); T.aL = T.aR = 2.9 - 2.2 * d; T.eL = T.eR = 0.1; T.abL = T.abR = 0.2; T.lean = 0.2 - 0.7 * d; T.y = -0.02 - 0.2 * d; T.lL = 0.2 + 0.5 * d; T.lR = -0.2; T.kL = T.kR = -0.25 - 0.6 * d; return 50; },
  'nick:aim'(T) { T.aL = T.aR = 1.45; T.eL = T.eR = 0.1; T.abL = T.abR = 0.2; T.lean = -0.1; T.y = -0.2; T.lL = 0.7; T.kL = -0.95; T.lR = -0.5; T.kR = -0.6; return 24; },
  'nick:special'(T, t, p, sw) { POSE['nick:aim'](T); T.lean = -0.1 + sw * 0.22 + Math.sin(t * 50) * 0.02; T.aL = T.aR = 1.45 + sw * 0.2; return 50; },
  'nick:super'(T, t) { T.aR = 2.7; T.eR = 0.1; T.aL = 0.5; T.eL = 1.2; T.abL = 0.4; T.lean = 0.12; T.y = -0.06; T.lL = 0.3; T.kL = -0.4; T.lR = -0.3; T.kR = -0.3; T.headZ = -0.2; return 24; },
  'nick:crouch'(T) { T.y = -0.34; T.lL = T.lR = 0.85; T.kL = T.kR = -1.5; T.aL = T.aR = -0.5; T.eL = T.eR = 0.6; T.lean = -0.4; return 30; },
  'nick:charge'(T, t) { T.roll = -0.55; T.y = 0.15; T.lean = -0.2; T.aL = T.aR = -0.7; T.eL = T.eR = 0.3; T.abL = T.abR = 0.4; T.lL = -0.1; T.lR = -0.35; T.kL = T.kR = -0.3; T.headZ = 0.6; return 40; },
  'nick:taunt'(T, t) { T.aL = T.aR = 1.0; T.abL = T.abR = 1.1; T.eL = T.eR = 1.2 + Math.sin(t * 14) * 0.2; T.lean = 0.18; T.headZ = -0.3; T.y = -0.05; T.lL = 0.35; T.kL = -0.45; T.lR = -0.35; T.kR = -0.35; return 24; },

  // ---- Pirates: fencers. Side-on, sword out in front, free hand up behind.
  'pirate:idle'(T, t) { const b = Math.abs(Math.sin(t * 5)); T.y = -0.12 + b * 0.03; T.twist = -0.5; T.lean = -0.08; T.aR = 1.25; T.eR = 0.45; T.aL = -0.6; T.eL = 1.4; T.abL = 0.5; T.lL = 0.6; T.kL = -0.75; T.lR = -0.5; T.kR = -0.4; T.headY = 0.4; },
  'pirate:walk'(T, t) { const s = Math.sin(t * 12); T.lL = 0.45 + s * 0.3; T.lR = -0.45 + s * 0.3; T.kL = -0.6 - 0.2 * Math.max(0, s); T.kR = -0.4 - 0.2 * Math.max(0, -s); T.y = -0.12 + Math.abs(s) * 0.04; T.twist = -0.5; T.aR = 1.25; T.eR = 0.45; T.aL = -0.6; T.eL = 1.4; T.abL = 0.5; T.headY = 0.4; return 30; },
  'pirate:windup'(T) { T.aR = 2.7; T.eR = 0.9; T.twist = 0.45; T.lean = 0.1; T.aL = 1.0; T.eL = 0.6; T.y = -0.1; return 26; },
  'pirate:atk1'(T, t, p) { const d = Math.min(1, p * 2.4); T.aR = 2.7 - 2.3 * d; T.eR = 0.2; T.twist = 0.45 - 1.25 * d; T.lean = -0.25 * d; T.aL = -0.5; T.eL = 1.2; T.abL = 0.5; T.lL = 0.85; T.kL = -0.9; T.lR = -0.7; T.kR = -0.2; T.y = -0.16; return 55; },
  // ---- Pirate gunners: pistol up by the shoulder, then levelled; the shot kicks the arm up
  'pirate:whirl'(T, t) { T.aR = 1.57; T.eR = 0; T.abR = 1.4; T.aL = 1.57; T.eL = 0; T.abL = 1.4; T.lean = -0.1; T.y = -0.2; T.lL = 0.5; T.kL = -0.7; T.lR = -0.5; T.kR = -0.5; T.headZ = Math.sin(t * 30) * 0.1; return 40; },
  'pirate:lunge'(T) { T.aR = 1.57; T.eR = 0; T.twist = -0.75; T.lean = -0.5; T.aL = -0.9; T.eL = 0.3; T.lL = 1.0; T.kL = -1.1; T.lR = -0.9; T.kR = -0.1; T.y = -0.3; T.headZ = 0.35; return 40; },
  'pirategun:idle'(T, t) { const b = Math.sin(t * 3); T.y = -0.06 + b * 0.015; T.aR = 0.9; T.eR = 2.2; T.aL = 0.3; T.eL = 1.5; T.abL = 0.7; T.lean = 0.02; T.twist = -0.3; T.lL = 0.3; T.kL = -0.35; T.lR = -0.3; T.kR = -0.25; },
  'pirategun:walk'(T, t) { POSE['biker:walk'](T, t); T.aR = 0.9; T.eR = 2.2; T.abR = 0; return 26; },
  'pirategun:windup'(T) { T.aR = 1.57; T.eR = 0; T.twist = -0.55; T.aL = -0.5; T.eL = 1.3; T.abL = 0.4; T.headY = 0.4; T.lean = 0; T.y = -0.06; T.lL = 0.4; T.kL = -0.45; T.lR = -0.4; T.kR = -0.3; return 28; },
  'pirategun:toss'(T) { T.aL = 3.0; T.eL = 0.5; T.abL = 0.3; T.twist = 0.5; T.lean = 0.15; T.aR = 0.9; T.eR = 2.2; T.lL = 0.4; T.kL = -0.4; T.lR = -0.35; T.kR = -0.2; T.y = -0.08; return 26; },
  'pirategun:atk1'(T, t, p, sw) { POSE['pirategun:windup'](T); T.aR = 1.57 + sw * 0.75; T.eR = sw * 0.4; T.lean = sw * 0.12; return 55; },

  // ---- The Noodle: loose and wobbly. Lashes out with an arm like a whip, spins with both arms out, throws bowls.
  'noodle:idle'(T, t) { const b = Math.sin(t * 3.4); T.y = -0.05 + Math.abs(b) * 0.03; T.lean = -0.05 + b * 0.04; T.aL = 0.2 + b * 0.25; T.aR = 0.2 - b * 0.25; T.eL = 0.3 + Math.sin(t * 5) * 0.2; T.eR = 0.3 + Math.cos(t * 5) * 0.2; T.abL = T.abR = 0.25; T.lL = 0.2 + b * 0.1; T.lR = -0.2 + b * 0.1; T.kL = T.kR = -0.25; T.headZ = b * 0.12; },
  'noodle:walk'(T, t) { const s = Math.sin(t * 9); T.lL = s * 0.7; T.lR = -s * 0.7; T.kL = -(0.2 + 0.7 * Math.max(0, -s)); T.kR = -(0.2 + 0.7 * Math.max(0, s)); T.aL = -s * 1.0; T.aR = s * 1.0; T.eL = 0.3 + s * 0.3; T.eR = 0.3 - s * 0.3; T.abL = T.abR = 0.3; T.lean = -0.12 + s * 0.06; T.y = -0.04 + Math.abs(s) * 0.06; T.headZ = s * 0.1; return 24; },
  'noodle:windup'(T, t) { T.aR = -1.4 + Math.sin(t * 30) * 0.08; T.eR = 2.2; T.twist = 0.8; T.lean = 0.2; T.aL = 1.2; T.eL = 0.2; T.y = -0.08; return 24; },
  'noodle:atk1'(T, t, p) { const d = Math.min(1, p * 2.8); T.aR = -1.4 + 2.95 * d; T.eR = 2.2 * (1 - d); T.twist = 0.8 - 1.5 * d; T.lean = 0.2 - 0.5 * d; T.aL = -0.4; T.eL = 0.8; T.lL = 0.8; T.kL = -0.8; T.lR = -0.6; T.kR = -0.2; T.y = -0.12; return 60; },
  'noodle:aim'(T) { T.aR = -0.9; T.eR = 1.5; T.twist = 0.6; T.aL = 1.3; T.eL = 0.2; T.lean = 0.1; T.y = -0.05; return 24; },
  'noodle:special'(T) { T.aR = 1.6; T.eR = 0.05; T.twist = -0.5; T.aL = -0.3; T.eL = 0.8; T.lean = -0.25; T.y = -0.08; T.lL = 0.6; T.kL = -0.6; return 45; },
  'noodle:spin'(T, t) { T.spin = t * 17; T.aL = T.aR = 1.5; T.abL = T.abR = 1.35; T.eL = T.eR = 0.05; T.lean = 0; T.y = -0.02; T.lL = 0.15; T.lR = -0.15; T.kL = T.kR = -0.2; return 40; },
  'noodle:crouch'(T, t) { T.y = -0.3; T.lL = T.lR = 0.8; T.kL = T.kR = -1.5; T.aL = T.aR = 0.9; T.abL = T.abR = 1.0; T.eL = T.eR = 1.6; T.lean = -0.2; return 30; },
  'noodle:charge'(T, t) { const s = Math.sin(t * 24); T.lean = -0.6; T.aL = T.aR = -1.2; T.eL = T.eR = 0.2 + s * 0.3; T.abL = T.abR = 0.3; T.lL = s; T.lR = -s; T.kL = T.kR = -0.6; T.y = -0.06; return 40; },
  'noodle:taunt'(T, t) { const s = Math.sin(t * 9); T.aL = 2.4 + s * 0.5; T.aR = 2.4 - s * 0.5; T.eL = 0.6 + s * 0.6; T.eR = 0.6 - s * 0.6; T.abL = T.abR = 0.4; T.y = Math.abs(s) * 0.1; T.lean = s * 0.12; T.headZ = s * 0.2; T.lL = 0.2; T.lR = -0.2; T.kL = T.kR = -0.3; return 24; },

  // ---- Gold Devil: axe resting on the shoulder, gem held out. Heavy chops, and curses called down with the gem.
  'golddevil:idle'(T, t) { const b = Math.sin(t * 2.6); T.y = -0.08 + b * 0.015; T.aR = 0.95; T.eR = 2.3; T.aL = 0.9; T.eL = 0.9 + b * 0.06; T.abL = 0.35; T.lean = 0.02; T.twist = -0.15; T.lL = 0.4; T.kL = -0.5; T.lR = -0.35; T.kR = -0.3; },
  'golddevil:walk'(T, t) { const s = Math.sin(t * 8.5); T.lL = s * 0.55; T.lR = -s * 0.55; T.kL = -(0.2 + 0.5 * Math.max(0, -s)); T.kR = -(0.2 + 0.5 * Math.max(0, s)); T.aR = 0.95; T.eR = 2.3; T.aL = 0.6 - s * 0.3; T.eL = 0.9; T.abL = 0.3; T.twist = s * 0.18; T.lean = -0.08; T.y = -0.05 + Math.abs(s) * 0.05; return 24; },
  'golddevil:windup'(T) { T.aR = 3.0; T.eR = 0.5; T.twist = 0.5; T.lean = 0.2; T.aL = 1.2; T.eL = 0.4; T.y = -0.04; T.lL = 0.3; T.lR = -0.3; T.kL = T.kR = -0.3; return 22; },
  'golddevil:atk1'(T, t, p) { const d = Math.min(1, p * 2.5); T.aR = 3.0 - 2.5 * d; T.eR = 0.15; T.twist = 0.5 - 1.0 * d; T.lean = 0.2 - 0.65 * d; T.aL = -0.3; T.eL = 0.9; T.y = -0.04 - 0.16 * d; T.lL = 0.3 + 0.5 * d; T.kL = -0.3 - 0.6 * d; T.lR = -0.4; T.kR = -0.3; return 55; },
  'golddevil:aim'(T) { T.aL = 1.55; T.eL = 0.05; T.twist = 0.45; T.aR = 0.95; T.eR = 2.3; T.lean = -0.05; T.y = -0.08; T.lL = 0.5; T.kL = -0.5; T.lR = -0.4; T.kR = -0.3; return 24; },
  'golddevil:special'(T, t, p, sw) { POSE['golddevil:aim'](T); T.aL = 1.55 + sw * 0.3; T.lean = -0.05 + sw * 0.15; return 50; },
  'golddevil:super'(T, t) { T.aL = 2.85; T.eL = 0.1; T.abL = 0.2; T.aR = 0.95; T.eR = 2.3; T.lean = 0.15; T.headZ = -0.25; T.y = -0.02 + Math.sin(t * 24) * 0.01; T.lL = 0.25; T.lR = -0.25; T.kL = T.kR = -0.25; return 24; },
  'golddevil:crouch'(T) { T.y = -0.34; T.lL = T.lR = 0.85; T.kL = T.kR = -1.5; T.aR = 0.6; T.eR = 2.4; T.aL = -0.4; T.eL = 0.6; T.lean = -0.35; return 30; },
  'golddevil:air'(T) { T.aR = 3.0; T.eR = 0.3; T.aL = 2.6; T.eL = 0.3; T.lL = 0.9; T.kL = -1.4; T.lR = 0.4; T.kR = -1.2; T.y = 0; T.lean = 0.15; return 26; },
  'golddevil:charge'(T, t) { const s = Math.sin(t * 22); T.lean = -0.5; T.aR = -0.9; T.eR = 0.2; T.aL = 0.6; T.eL = 1.6; T.lL = s * 0.9; T.lR = -s * 0.9; T.kL = T.kR = -0.5; T.y = -0.06; return 40; },
  'golddevil:taunt'(T, t) { const s = Math.sin(t * 16); T.aR = 2.9; T.eR = 0.2; T.aL = 1.5; T.eL = 0.1; T.abL = 0.4; T.lean = 0.15; T.headZ = -0.25 + s * 0.1; T.y = Math.abs(s) * 0.03; T.lL = 0.3; T.lR = -0.3; T.kL = T.kR = -0.3; return 30; },

  // ---- Crabs: low and wide, scuttling. The big claw is held up and snaps; the attack is an overhead slam with it.
  'crab:idle'(T, t) { const b = Math.sin(t * 6), c = Math.sin(t * 11); T.y = -0.2 + Math.abs(b) * 0.03; T.roll = b * 0.06; T.lean = -0.05; T.aR = 1.9 + c * 0.12; T.eR = 0.8 + Math.max(0, c) * 0.5; T.abR = 0.3; T.aL = 0.7; T.eL = 1.3; T.abL = 0.5; T.lL = 0.55; T.kL = -1.0; T.lR = -0.45; T.kR = -0.75; T.headZ = c * 0.08; },
  'crab:walk'(T, t) { const s = Math.sin(t * 17); T.y = -0.2 + Math.abs(s) * 0.03; T.roll = s * 0.09; T.lL = 0.5 + s * 0.35; T.kL = -0.95; T.lR = -0.4 - s * 0.35; T.kR = -0.8; T.aR = 1.9; T.eR = 0.9; T.abR = 0.3; T.aL = 0.7 + s * 0.2; T.eL = 1.3; T.abL = 0.5; T.lean = -0.08; return 30; },
  'crab:windup'(T, t) { T.aR = 3.0; T.eR = 0.5 + Math.sin(t * 30) * 0.15; T.twist = 0.5; T.lean = 0.2; T.y = -0.12; T.aL = 1.2; T.eL = 0.8; T.lL = 0.4; T.kL = -0.7; T.lR = -0.4; T.kR = -0.6; return 26; },
  'crab:atk1'(T, t, p) { const d = Math.min(1, p * 2.6); T.aR = 3.0 - 2.1 * d; T.eR = 0.5 - 0.4 * d; T.twist = 0.5 - 1.1 * d; T.lean = 0.2 - 0.6 * d; T.y = -0.12 - 0.14 * d; T.aL = -0.4; T.eL = 0.9; T.abL = 0.5; T.lL = 0.8; T.kL = -1.0; T.lR = -0.6; T.kR = -0.4; return 55; },
  // ---- Bubble crabs: claws up by the mouth; they rear back, puff up, then pitch forward to spit
  'crab:shell'(T, t) { T.y = -0.42; T.lean = 0.25; T.aL = T.aR = 0.3; T.eL = T.eR = 2.3; T.abL = T.abR = -0.4; T.lL = T.lR = 0.9; T.kL = T.kR = -1.6; T.headZ = 0.5; return 40; },
  'crab:hold'(T, t) { const q = Math.sin(t * 24) * 0.06; T.aR = 1.45 + q; T.eR = 0.5; T.aL = 1.45 - q; T.eL = 0.5; T.abL = T.abR = -0.25; T.lean = -0.18; T.y = -0.14; T.roll = q * 0.5; return 30; },
  'crab:peek'(T, t) { T.y = -0.2; T.aL = T.aR = 0.1; T.eL = T.eR = 0.3; T.abL = T.abR = 0; T.roll = Math.sin(t * 3) * 0.05; return 20; },      // claws tucked: only the eyes show above the sand
  'crabgun:idle'(T, t) { const b = Math.sin(t * 4); T.y = -0.18 + b * 0.02; T.lean = 0.04 + b * 0.03; T.aL = T.aR = 0.5; T.eL = 1.3 + b * 0.25; T.eR = 1.3 - b * 0.25; T.abL = T.abR = 0.3; T.lL = 0.45; T.kL = -0.9; T.lR = -0.4; T.kR = -0.75; T.roll = Math.sin(t * 2) * 0.04; },
  'crabgun:walk'(T, t) { POSE['crab:walk'](T, t); T.aL = T.aR = 0.5; T.eL = T.eR = 1.3; T.abL = T.abR = 0.3; return 30; },
  'crabgun:windup'(T, t) { T.lean = 0.35; T.y = -0.1 + Math.sin(t * 28) * 0.012; T.aL = T.aR = 0.9; T.abL = T.abR = 1.2; T.eL = T.eR = 1.0; T.lL = 0.4; T.kL = -0.7; T.lR = -0.5; T.kR = -0.7; return 24; },
  'crabgun:atk1'(T) { T.lean = -0.4; T.y = -0.22; T.aL = T.aR = -0.6; T.abL = T.abR = 0.7; T.eL = T.eR = 0.4; T.lL = 0.7; T.kL = -1.0; T.lR = -0.6; T.kR = -0.5; return 55; },

  // ---- Deep Sea: slow and heavy in lead boots. The harpoon is a spear, a gun and a way to call up geysers.
  'diver:idle'(T, t) { const b = Math.sin(t * 2.2); T.y = -0.06 + b * 0.02; T.lean = -0.04; T.aR = 0.6; T.eR = 1.6 + b * 0.04; T.abR = 0.15; T.aL = 0.3; T.eL = 0.6; T.abL = 0.3; T.lL = 0.3; T.kL = -0.4; T.lR = -0.3; T.kR = -0.3; T.headZ = b * 0.03; },
  'diver:walk'(T, t) { const s = Math.sin(t * 6.5); T.lL = s * 0.5; T.lR = -s * 0.5; T.kL = -(0.25 + 0.6 * Math.max(0, -s)); T.kR = -(0.25 + 0.6 * Math.max(0, s)); T.aR = 0.6; T.eR = 1.6; T.aL = 0.2 - s * 0.35; T.eL = 0.5; T.abL = 0.3; T.roll = s * 0.07; T.lean = -0.06; T.y = -0.04 + Math.abs(s) * 0.05; return 18; },
  'diver:windup'(T) { T.aR = -0.7; T.eR = 1.9; T.twist = 0.7; T.lean = 0.12; T.aL = 1.3; T.eL = 0.3; T.y = -0.1; T.lL = 0.5; T.kL = -0.5; T.lR = -0.4; T.kR = -0.3; return 22; },
  'diver:atk1'(T, t, p) { const d = Math.min(1, p * 3); T.aR = -0.7 + 2.2 * d; T.eR = 1.9 * (1 - d) + 0.05; T.twist = 0.7 - 1.3 * d; T.lean = 0.12 - 0.45 * d; T.aL = -0.5; T.eL = 0.8; T.y = -0.1 - 0.08 * d; T.lL = 0.85; T.kL = -0.8; T.lR = -0.7; T.kR = -0.15; return 60; },
  'diver:aim'(T) { T.aR = 1.2; T.eR = 0.45; T.twist = -0.4; T.aL = 1.45; T.eL = 0.3; T.headY = 0.3; T.lean = 0; T.y = -0.1; T.lL = 0.5; T.kL = -0.5; T.lR = -0.5; T.kR = -0.35; return 24; },
  'diver:special'(T, t, p, sw) { POSE['diver:aim'](T); T.lean = 0.08 + (sw || 0) * 0.1; T.aR = 1.2 + (sw || 0) * 0.3; return 50; },
  'diver:super'(T, t) { T.aR = 2.9; T.eR = 0.2; T.aL = 2.7; T.eL = 0.4; T.abL = 0.2; T.lean = 0.12; T.y = -0.02 + Math.sin(t * 22) * 0.012; T.lL = 0.3; T.lR = -0.3; T.kL = T.kR = -0.3; return 22; },
  'diver:crouch'(T) { T.y = -0.32; T.lL = 0.8; T.kL = -1.4; T.lR = 0.3; T.kR = -1.3; T.aR = 0.5; T.eR = 0.1; T.aL = 0.6; T.eL = 0.3; T.lean = -0.3; return 30; },
  'diver:charge'(T, t) { const s = Math.sin(t * 16); T.lean = -0.5; T.aR = 0.7; T.eR = 0.4; T.aL = 1.0; T.eL = 1.4; T.lL = s * 0.8; T.lR = -s * 0.8; T.kL = T.kR = -0.5; T.y = -0.08; return 40; },
  'diver:taunt'(T, t) { const s = Math.sin(t * 12); T.aR = 2.9; T.eR = 0.15; T.aL = 0.4; T.eL = 1.9; T.abL = 0.4; T.lean = 0.1; T.headZ = -0.15; T.y = Math.abs(s) * 0.03; T.lL = 0.35; T.lR = -0.35; T.kL = T.kR = -0.3; return 26; },

  // ---- Evil Shark: glaive held upright at rest. Wide sweeps, a whirl, a lance charge on the jets, energy cuts thrown from the blade.
  'evilshark:idle'(T, t) { const b = Math.sin(t * 2.8); T.y = -0.08 + b * 0.02; T.aR = 0.45; T.eR = 2.55; T.abR = 0.25; T.aL = 0.5; T.eL = 1.2 + b * 0.05; T.abL = 0.3; T.lean = -0.03; T.twist = -0.2; T.lL = 0.45; T.kL = -0.55; T.lR = -0.4; T.kR = -0.35; },
  'evilshark:walk'(T, t) { const s = Math.sin(t * 9); T.lL = s * 0.6; T.lR = -s * 0.6; T.kL = -(0.2 + 0.6 * Math.max(0, -s)); T.kR = -(0.2 + 0.6 * Math.max(0, s)); T.aR = 0.45; T.eR = 2.55; T.abR = 0.25; T.aL = 0.4 - s * 0.4; T.eL = 0.8; T.twist = s * 0.15; T.lean = -0.1; T.y = -0.05 + Math.abs(s) * 0.05; return 24; },
  'evilshark:windup'(T) { T.aR = 2.6; T.eR = 1.0; T.twist = 0.8; T.lean = 0.15; T.aL = 1.9; T.eL = 1.2; T.y = -0.08; T.lL = 0.4; T.lR = -0.4; T.kL = T.kR = -0.4; return 22; },
  'evilshark:atk1'(T, t, p) { const d = Math.min(1, p * 2.5); T.aR = 2.6 - 1.5 * d; T.eR = 1.0 - 0.9 * d; T.twist = 0.8 - 1.7 * d; T.lean = 0.15 - 0.5 * d; T.aL = 1.9 - 1.2 * d; T.eL = 1.0; T.y = -0.08 - 0.1 * d; T.lL = 0.8; T.kL = -0.8; T.lR = -0.6; T.kR = -0.2; return 55; },
  'evilshark:aim'(T) { T.aR = 1.5; T.eR = 0.08; T.twist = -0.5; T.aL = 1.3; T.eL = 0.9; T.lean = -0.05; T.y = -0.1; T.headY = 0.3; T.lL = 0.5; T.kL = -0.5; T.lR = -0.5; T.kR = -0.3; return 24; },
  'evilshark:special'(T, t, p, sw) { POSE['evilshark:aim'](T); T.aR = 1.5 + (sw || 0) * 0.25; T.lean = (sw || 0) * 0.12; return 50; },
  'evilshark:super'(T, t) { T.aR = 3.0; T.eR = 0.1; T.aL = 2.4; T.eL = 0.3; T.abL = 0.5; T.lean = 0.15; T.headZ = -0.2; T.y = Math.sin(t * 24) * 0.012; T.lL = 0.3; T.lR = -0.3; T.kL = T.kR = -0.3; return 24; },
  'evilshark:spin'(T, t) { T.spin = t * 19; T.aR = 1.5; T.abR = 1.35; T.eR = 0.05; T.aL = 0.6; T.eL = 1.6; T.lean = 0; T.y = -0.06; T.lL = 0.2; T.lR = -0.2; T.kL = T.kR = -0.3; return 40; },
  'evilshark:crouch'(T) { T.y = -0.34; T.lL = T.lR = 0.85; T.kL = T.kR = -1.5; T.aR = 0.45; T.eR = 2.4; T.aL = -0.4; T.eL = 0.6; T.lean = -0.3; return 30; },
  'evilshark:air'(T) { T.aR = 0.8; T.eR = 0.6; T.aL = -0.5; T.eL = 0.5; T.abL = 0.5; T.lL = 0.5; T.kL = -1.0; T.lR = -0.3; T.kR = -0.6; T.lean = -0.25; T.y = 0; return 26; },
  'evilshark:charge'(T) { T.lean = -0.6; T.aR = 1.0; T.eR = 0.05; T.aL = 1.0; T.eL = 1.0; T.lL = 0.3; T.lR = -0.8; T.kL = -0.5; T.kR = -0.9; T.y = -0.05; return 40; },
  'evilshark:taunt'(T, t) { const s = Math.sin(t * 14); T.aR = 3.05; T.eR = 0.05; T.aL = 0.9; T.eL = 1.9; T.abL = 0.6; T.lean = 0.2; T.headZ = -0.3 + s * 0.08; T.y = Math.abs(s) * 0.03; T.lL = 0.3; T.lR = -0.3; T.kL = T.kR = -0.3; return 30; },

  // ---- Croc Bots: hunched and prowling, head thrust forward. The attack is both claws snapping shut like jaws.
  'croc:tailspin'(T, t, p) { T.spin = p * Math.PI * 2; T.y = -0.3; T.lean = -0.35; T.aL = T.aR = 0.9; T.eL = T.eR = 1.2; T.abL = T.abR = 0.9; T.lL = 0.6; T.kL = -1.0; T.lR = -0.3; T.kR = -0.7; return 40; },
  'croc:deathroll'(T, t) { T.roll = Math.PI / 2; T.y = 0.3; T.lean = 0; T.aL = T.aR = 1.2; T.eL = T.eR = 1.2; T.lL = 0.3; T.lR = -0.3; T.kL = T.kR = -0.5; T.headZ = 0.2; return 40; },
  'croc:pounce'(T) { T.lean = -0.75; T.headZ = 0.5; T.aL = T.aR = 1.9; T.eL = T.eR = 0.2; T.abL = T.abR = -0.3; T.lL = -0.5; T.kL = -0.9; T.lR = -0.8; T.kR = -0.5; T.y = 0; return 30; },
  'croc:idle'(T, t) { const b = Math.sin(t * 3.2); T.y = -0.14 + b * 0.02; T.lean = -0.28; T.headZ = 0.22 + b * 0.05; T.aL = T.aR = 0.5; T.eL = 0.9 + b * 0.1; T.eR = 0.9 - b * 0.1; T.abL = T.abR = 0.45; T.lL = 0.55; T.kL = -0.8; T.lR = -0.3; T.kR = -0.6; },
  'croc:walk'(T, t) { const s = Math.sin(t * 10); T.lL = s * 0.6; T.lR = -s * 0.6; T.kL = -(0.4 + 0.5 * Math.max(0, -s)); T.kR = -(0.4 + 0.5 * Math.max(0, s)); T.aL = 0.5 - s * 0.4; T.aR = 0.5 + s * 0.4; T.eL = T.eR = 0.9; T.abL = T.abR = 0.4; T.lean = -0.32; T.headZ = 0.25; T.y = -0.12 + Math.abs(s) * 0.04; T.twist = s * 0.12; return 26; },
  'croc:windup'(T, t) { T.lean = 0.15; T.headZ = 0.3; T.aL = T.aR = 2.3; T.eL = T.eR = 1.2; T.abL = T.abR = 0.7; T.y = -0.06 + Math.sin(t * 30) * 0.01; T.lL = 0.3; T.kL = -0.5; T.lR = -0.4; T.kR = -0.5; return 26; },
  'croc:atk1'(T, t, p) { const d = Math.min(1, p * 2.8); T.lean = 0.15 - 0.7 * d; T.headZ = 0.3; T.aL = T.aR = 2.3 - 1.0 * d; T.eL = T.eR = 1.2 - 1.0 * d; T.abL = T.abR = 0.7 - 0.8 * d; T.y = -0.06 - 0.14 * d; T.lL = 0.9; T.kL = -0.9; T.lR = -0.7; T.kR = -0.3; return 60; },
  // ---- Shark Bots: upright and mechanical, head scanning; the laser arm is levelled and braced with the other hand
  'sharkgun:idle'(T, t) { const b = Math.sin(t * 2.6); T.y = -0.05 + b * 0.012; T.aR = 0.9; T.eR = 1.1; T.aL = 0.2; T.eL = 0.4; T.abL = 0.2; T.twist = -0.25; T.lL = 0.3; T.kL = -0.35; T.lR = -0.3; T.kR = -0.25; T.headY = Math.sin(t * 0.9) * 0.3; },
  'sharkgun:walk'(T, t) { const s = Math.sin(t * 9); T.lL = s * 0.5; T.lR = -s * 0.5; T.kL = -(0.2 + 0.5 * Math.max(0, -s)); T.kR = -(0.2 + 0.5 * Math.max(0, s)); T.aR = 0.9; T.eR = 1.1; T.aL = -s * 0.5; T.eL = 0.4; T.twist = -0.2; T.lean = -0.05; T.y = -0.04 + Math.abs(s) * 0.04; return 26; },
  'sharkgun:windup'(T) { T.aR = 1.57; T.eR = 0; T.aL = 1.35; T.eL = 0.5; T.abL = -0.5; T.twist = -0.5; T.headY = 0.35; T.y = -0.08; T.lL = 0.45; T.kL = -0.45; T.lR = -0.45; T.kR = -0.3; return 28; },
  'sharkgun:atk1'(T, t, p, sw) { POSE['sharkgun:windup'](T); T.aR = 1.57 + (sw || 0) * 0.4; T.lean = (sw || 0) * 0.1; return 55; },

  // ---- The Croc Bot: a heavy brute. Claw swipes, and it braces with its hands on its knees to fire the shoulder cannon.
  'crocboss:idle'(T, t) { const b = Math.sin(t * 2.4); T.y = -0.12 + b * 0.025; T.lean = -0.22; T.headZ = 0.18 + b * 0.04; T.aL = T.aR = 0.45; T.eL = T.eR = 0.8; T.abL = T.abR = 0.55; T.lL = 0.5; T.kL = -0.7; T.lR = -0.35; T.kR = -0.55; },
  'crocboss:walk'(T, t) { const s = Math.sin(t * 7); T.lL = s * 0.55; T.lR = -s * 0.55; T.kL = -(0.35 + 0.5 * Math.max(0, -s)); T.kR = -(0.35 + 0.5 * Math.max(0, s)); T.aL = 0.45 - s * 0.3; T.aR = 0.45 + s * 0.3; T.eL = T.eR = 0.8; T.abL = T.abR = 0.5; T.lean = -0.25; T.headZ = 0.2; T.roll = s * 0.06; T.y = -0.1 + Math.abs(s) * 0.05; return 20; },
  'crocboss:windup'(T) { T.aR = 2.8; T.eR = 0.7; T.abR = 0.3; T.twist = 0.6; T.lean = 0.1; T.headZ = 0.2; T.aL = 1.0; T.eL = 0.8; T.y = -0.08; T.lL = 0.4; T.lR = -0.4; T.kL = T.kR = -0.45; return 22; },
  'crocboss:atk1'(T, t, p) { const d = Math.min(1, p * 2.6); T.aR = 2.8 - 2.0 * d; T.eR = 0.7 - 0.5 * d; T.twist = 0.6 - 1.4 * d; T.lean = 0.1 - 0.55 * d; T.headZ = 0.25; T.aL = -0.4; T.eL = 0.8; T.abL = 0.5; T.y = -0.08 - 0.12 * d; T.lL = 0.85; T.kL = -0.85; T.lR = -0.65; T.kR = -0.2; return 55; },
  'crocboss:aim'(T) { T.lean = -0.5; T.headZ = 0.45; T.aL = T.aR = 0.9; T.eL = T.eR = 0.5; T.abL = T.abR = 0.3; T.y = -0.22; T.lL = 0.7; T.kL = -1.0; T.lR = -0.5; T.kR = -0.6; return 24; },
  'crocboss:special'(T, t) { POSE['crocboss:aim'](T); T.y = -0.22 + Math.sin(t * 40) * 0.012; T.lean = -0.46; return 40; },
  'crocboss:super'(T, t) { T.lean = 0.2; T.headZ = 0.5; T.aL = T.aR = 0.6; T.abL = T.abR = 1.2; T.eL = T.eR = 0.6; T.y = -0.04 + Math.sin(t * 24) * 0.012; T.lL = 0.4; T.lR = -0.4; T.kL = T.kR = -0.4; return 24; },
  'crocboss:crouch'(T) { T.y = -0.36; T.lL = T.lR = 0.85; T.kL = T.kR = -1.5; T.aL = T.aR = 0.8; T.eL = T.eR = 0.4; T.lean = -0.45; T.headZ = 0.4; return 30; },
  'crocboss:charge'(T, t) { const s = Math.sin(t * 20); T.lean = -0.75; T.headZ = 0.6; T.aL = 1.2 + s * 0.5; T.aR = 1.2 - s * 0.5; T.eL = T.eR = 0.4; T.lL = s * 0.9; T.lR = -s * 0.9; T.kL = T.kR = -0.6; T.y = -0.2; return 40; },
  'crocboss:air'(T) { T.aL = T.aR = 2.6; T.abL = T.abR = 0.6; T.eL = T.eR = 0.5; T.lL = 0.8; T.kL = -1.3; T.lR = 0.3; T.kR = -1.1; T.lean = 0.1; T.headZ = 0.3; return 26; },
  'crocboss:taunt'(T, t) { const s = Math.sin(t * 18); T.lean = 0.25; T.headZ = 0.6 + s * 0.05; T.aL = T.aR = 0.5; T.abL = T.abR = 1.3; T.eL = T.eR = 0.9; T.y = Math.abs(s) * 0.03; T.lL = 0.4; T.lR = -0.4; T.kL = T.kR = -0.4; return 30; },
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
  if (r.tail) { const stride = Math.abs(J.lL - J.lR); r.tail.rotation.y = Math.sin(t * (4 + stride * 5)) * (0.2 + stride * 0.22); r.tail.rotation.z = stride * 0.2 + Math.sin(t * 2.3) * 0.05; }      // a tail wags, faster on the move
  if (r.swayHi || r.swayLo) {
    // cloth trails behind: further back the longer the stride and the harder the lean, with a flutter on top
    const stride = Math.abs(J.lL - J.lR), back = Math.min(0.5, 0.02 + stride * 0.3 + Math.max(0, -J.lean - 0.15) * 0.4), flap = Math.sin(t * 8) * (0.025 + stride * 0.09);
    if (r.swayHi) r.swayHi.rotation.z = -(back + flap);
    if (r.swayLo) r.swayLo.rotation.z = -(back * 1.2 + Math.sin(t * 8 - 0.9) * (0.03 + stride * 0.1));
  }
  if (r.wingL) { const w = J.wing; r.wingR.rotation.set(0, -0.3 * w, -(0.05 + 0.95 * w)); r.wingL.rotation.set(0, 0.3 * w, -(0.05 + 0.85 * w)); }
}

export function makeTrain() {
  const g = new THREE.Group();
  const GOLD = 0xd9a514, G2 = 0xa87a10, RED = 0xe02a2a, DK = 0x1c1810;
  g.add(B(2.7, 1.1, 1.3, GOLD, 0, 0.95, 0));
  g.add(P(0.6, 0.6, 2.0, GOLD, 0.35, 1.45, 0, 8).rotateZ(Math.PI / 2));     // boiler
  g.add(B(1.0, 1.2, 1.36, RED, -0.9, 1.95, 0)); g.add(B(1.1, 0.1, 1.5, G2, -0.9, 2.6, 0));   // cab
  g.add(B(0.5, 0.45, 1.38, 0x7fd8ff, -0.9, 2.1, 0, true));
  g.add(P(0.16, 0.22, 0.7, DK, 0.9, 2.3, 0, 8)); g.add(P(0.26, 0.2, 0.14, G2, 0.9, 2.7, 0, 8));   // funnel
  g.add(B(0.16, 0.9, 1.1, GOLD, 1.4, 1.1, 0)); for (let i = 0; i < 4; i++) g.add(B(0.18, 0.1, 0.9, DK, 1.41, 0.8 + i * 0.2, 0));   // gas-mask grille
  for (const z of [-0.6, 0.6]) g.add(P(0.2, 0.2, 0.2, G2, 1.4, 1.0, z, 8).rotateZ(Math.PI / 2));
  g.add(B(0.5, 0.5, 1.5, RED, 1.55, 0.45, 0));                                // buffer
  g.add(B(0.2, 0.26, 0.26, 0xfff2a8, 1.5, 1.75, 0, true));
  for (const x of [-0.95, 0, 0.95]) for (const z of [-0.7, 0.7]) { g.add(P(0.34, 0.34, 0.14, DK, x, 0.34, z, 8).rotateX(Math.PI / 2)); g.add(P(0.14, 0.14, 0.16, RED, x, 0.34, z, 8).rotateX(Math.PI / 2)); }
  return g;
}
