// The Tide Engine (stage 6): the sewers under the city. Brick tunnels with a channel of glowing water along the back
// wall, the pump room, a hall of tide crystals wired into the walls, and the hall of the Tide Engine itself.
import * as THREE from 'three';
import { B, Ball, M, P } from './models.js';
import { rand, mkTex, speckle, plane, sun, pool, fuse } from './kit.js';

const STONE = 0x5e6a66, STONE2 = 0x444e4c, BRICK = 0x45413c, IRON = 0x262c30, STEEL = 0x3c4a52, PUMP = 0x3f5c5a, RUST = 0x9a5424, PIPE = 0x8a9099,
  BRASS = 0xc9a23a, ENGB = 0x8f6424, HAZ = 0xe0b020, RED = 0xc0392b, DARK = 0x10161a, SLIME = 0x7dff6b, CYAN = 0x35e0ff, ICE = 0xc8fbff, AMBER = 0xffb040;

// ---------------------------------------------------------------- textures
// every wall gets the same finish: dark toward the roof, and lit from below by the water
function finish(g, w, h, rgb) {
  let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(5,10,12,.9)'); gr.addColorStop(0.35, 'rgba(5,10,12,.4)'); gr.addColorStop(0.7, 'rgba(5,10,12,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  gr = g.createLinearGradient(0, h * 0.66, 0, h); gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(1, `rgba(${rgb},.4)`);
  g.fillStyle = gr; g.fillRect(0, h * 0.66, w, h);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, h - 3, w, 3);                                          // the tide line
}
function baseCourse(g, w, h, col) {
  g.fillStyle = col; g.fillRect(0, 110, w, 18);
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 110, w, 1);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 109, w, 1); for (let x = 0; x < w; x += 32) g.fillRect(x, 110, 1, 18);
}

const brickTex = () => mkTex('sew-brick', 128, 128, (g, w, h) => {
  g.fillStyle = '#1b2022'; g.fillRect(0, 0, w, h);
  const cols = ['#5b4a40', '#4d463f', '#584f45', '#46504a', '#514840', '#6a4a3a'];
  for (let r = 0; r < 14; r++) for (let c = 0; c < 8; c++) {
    const y = r * 8, x0 = c * 16 + (r % 2 ? 8 : 0);
    g.fillStyle = cols[(Math.random() * (Math.random() < 0.2 ? 6 : 5)) | 0];
    for (const x of [x0, x0 - w]) { g.fillRect(x + 1, y + 1, 15, 7); }
    g.fillStyle = 'rgba(255,255,255,.07)'; for (const x of [x0, x0 - w]) g.fillRect(x + 1, y + 1, 15, 1);
  }
  for (let i = 0; i < 300; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.14)'; g.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, 2, 1); }
  baseCourse(g, w, h, '#58625e');
  for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(${60 + rand(0, 30) | 0},${130 + rand(0, 40) | 0},60,.32)`; g.beginPath(); g.ellipse(rand(0, w), rand(92, 124), rand(4, 11), rand(2, 5), 0, 0, 7); g.fill(); }   // moss
  for (let i = 0; i < 7; i++) { g.fillStyle = i % 3 ? 'rgba(0,0,0,.22)' : 'rgba(125,255,107,.16)'; g.fillRect(rand(4, 122) | 0, rand(40, 80) | 0, 2, rand(14, 44) | 0); }                                     // damp runs
  finish(g, w, h, '125,255,107');
});

const plateTex = () => mkTex('sew-plate', 128, 128, (g, w, h) => {
  speckle(g, w, h, '#3c494c', 700);
  g.fillStyle = 'rgba(0,0,0,.45)'; for (const x of [0, 64]) g.fillRect(x, 0, 2, h); for (const y of [0, 48, 96]) g.fillRect(0, y, w, 2);
  g.fillStyle = 'rgba(190,255,235,.12)'; for (const x of [2, 66]) g.fillRect(x, 0, 1, h); for (const y of [2, 50, 98]) g.fillRect(0, y, w, 1);
  g.fillStyle = '#7f918f'; for (let y = 8; y < 108; y += 16) for (const x of [6, 58, 70, 122]) g.fillRect(x, y, 2, 2);
  g.fillStyle = 'rgba(150,80,30,.4)'; for (let i = 0; i < 7; i++) g.fillRect(rand(4, 120) | 0, rand(50, 86) | 0, 2, rand(8, 22) | 0);
  for (let x = 0; x < w; x += 16) { g.fillStyle = '#b8951f'; g.beginPath(); g.moveTo(x, 108); g.lineTo(x + 8, 108); g.lineTo(x + 16, 100); g.lineTo(x + 8, 100); g.fill(); }
  g.fillStyle = '#15191a'; g.fillRect(0, 98, w, 2);
  baseCourse(g, w, h, '#515c5c');
  finish(g, w, h, '100,245,170');
});

const rockTex = () => mkTex('sew-rock', 128, 128, (g, w, h) => {
  g.fillStyle = '#1a222b'; g.fillRect(0, 0, w, h);
  const cols = ['#2e3844', '#343f4a', '#28323e', '#3a4452'];
  for (let y = 0; y < h; y += 16) for (let x = (y % 32 ? -10 : 0); x < w;) {
    const bw = 18 + ((Math.random() * 20) | 0);
    g.fillStyle = cols[(Math.random() * 4) | 0]; g.fillRect(x + 1, y + 1, Math.min(bw, w - x) - 1, 15);
    g.fillStyle = 'rgba(190,225,255,.08)'; g.fillRect(x + 1, y + 1, Math.min(bw, w - x) - 1, 1);
    x += bw;
  }
  for (let i = 0; i < 300; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(200,230,255,.05)' : 'rgba(0,0,0,.16)'; g.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, 2, 1); }
  for (let i = 0; i < 5; i++) {                                                                        // veins of tide crystal in the stone
    let x = rand(0, w), y = rand(44, 70);
    g.strokeStyle = 'rgba(53,224,255,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += rand(-9, 9); y += rand(6, 13); g.lineTo(x, y); if (k % 2) { g.fillStyle = '#b8f6ff'; g.fillRect(x | 0, y | 0, 2, 2); } }
    g.stroke();
  }
  finish(g, w, h, '53,224,255');
});

const hallTex = () => mkTex('sew-hall', 128, 128, (g, w, h) => {
  speckle(g, w, h, '#232d36', 600);
  g.fillStyle = 'rgba(0,0,0,.5)'; for (const x of [0, 32, 64, 96]) g.fillRect(x, 0, 2, h); for (const y of [40, 88]) g.fillRect(0, y, w, 2);
  g.fillStyle = 'rgba(170,220,255,.1)'; for (const x of [2, 34, 66, 98]) g.fillRect(x, 0, 1, h); for (const y of [42, 90]) g.fillRect(0, y, w, 1);
  g.fillStyle = '#a88a3a'; for (let y = 6; y < h; y += 12) for (const x of [5, 27, 37, 59, 69, 91, 101, 123]) g.fillRect(x, y, 2, 2);
  g.fillStyle = 'rgba(53,224,255,.5)'; g.fillRect(0, 64, w, 2); g.fillStyle = '#b8f6ff'; for (let x = 14; x < w; x += 32) g.fillRect(x, 63, 4, 4);   // a live conduit
  g.fillStyle = '#12181c'; g.fillRect(0, 112, w, 16);
  finish(g, w, h, '53,224,255');
});

const floorTex = () => mkTex('sew-floor', 128, 128, (g, w, h) => {
  speckle(g, w, h, '#49534f', 900);
  for (let r = 0; r < 4; r++) {
    const y = r * 32, off = r % 2 ? 16 : 0;
    g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(0, y, w, 2); for (let x = off; x < w; x += 32) g.fillRect(x, y, 2, 32);
    g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, y + 2, w, 1); for (let x = off; x < w; x += 32) g.fillRect(x + 2, y + 2, 1, 30);
    for (let x = off; x < w + 32; x += 32) if (Math.random() < 0.35) { g.fillStyle = 'rgba(255,255,255,.045)'; g.fillRect((x % w) + 2, y + 2, 30, 30); }
  }
  for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(8,20,16,.3)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(6, 16), rand(3, 8), 0, 0, 7); g.fill(); }
  for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(80,150,70,.22)'; g.fillRect(rand(0, w) | 0, ((rand(0, 4) | 0) * 32 + rand(0, 2)) | 0, rand(3, 8) | 0, 2); }       // moss in the joints
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(170,255,210,.09)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(5, 10), rand(2, 4), 0, 0, 7); g.fill(); }  // puddles
});

const deckTex = () => mkTex('sew-deck', 128, 128, (g, w, h) => {
  speckle(g, w, h, '#414b54', 800);
  g.fillStyle = 'rgba(0,0,0,.42)'; for (const v of [0, 64]) { g.fillRect(0, v, w, 2); g.fillRect(v, 0, 2, h); }
  g.fillStyle = 'rgba(210,240,255,.08)'; for (const v of [2, 66]) { g.fillRect(0, v, w, 1); g.fillRect(v, 0, 1, h); }
  g.fillStyle = 'rgba(210,240,255,.09)';
  for (let y = 8; y < h; y += 8) for (let x = (y % 16 ? 4 : 8); x < w; x += 8) { g.fillRect(x, y, 3, 1); g.fillRect(x + 1, y - 1, 1, 3); }
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(6,10,14,.3)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(6, 14), rand(3, 7), 0, 0, 7); g.fill(); }
  g.fillStyle = '#a88a3a'; for (const [x, y] of [[5, 5], [59, 5], [5, 59], [59, 59], [69, 5], [123, 5], [69, 59], [123, 59], [5, 69], [59, 69], [5, 123], [59, 123], [69, 69], [123, 123]]) g.fillRect(x, y, 2, 2);
});

// drawn in greys: the water is tinted green or cyan by where it is along the stage
const waterTex = () => mkTex('sew-water', 64, 32, (g, w, h) => {
  g.fillStyle = '#7c7c7c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(5, 12), rand(2, 4), 0, 0, 7); g.fill(); }
  for (let i = 0; i < 16; i++) { const x = rand(0, w) | 0, y = rand(1, h - 1) | 0, len = rand(5, 14) | 0; g.fillStyle = `rgba(255,255,255,${rand(0.35, 0.8)})`; g.fillRect(x, y, len, 1); g.fillRect(x - w, y, len, 1); }
  g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, h - 2, w, 1);                                      // where it laps the kerb
});
const fallTex = () => mkTex('sew-fall', 8, 32, (g) => {
  g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, 8, 32);
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 3 ? '#ffffff' : '#7a7a7a'; g.fillRect(rand(0, 8) | 0, rand(0, 32) | 0, 1, rand(4, 11) | 0); }
});
const fadeTex = () => mkTex('sew-fade', 4, 32, (g) => { const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 4, 32); });
const grateTex = () => mkTex('sew-grate', 32, 32, (g) => {
  g.fillStyle = '#050909'; g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#3c474b'; for (let x = 3; x < 30; x += 5) g.fillRect(x, 2, 2, 28);
  g.fillStyle = '#2c3539'; g.fillRect(0, 15, 32, 2);
  g.fillStyle = '#5c686c'; g.fillRect(0, 0, 32, 2); g.fillRect(0, 30, 32, 2); g.fillRect(0, 0, 2, 32); g.fillRect(30, 0, 2, 32);
});
const nameTex = () => mkTex('sew-name', 128, 24, (g) => {
  g.fillStyle = '#c9a23a'; g.fillRect(0, 0, 128, 24); g.strokeStyle = '#1c1410'; g.lineWidth = 2; g.strokeRect(2, 2, 124, 20);
  g.fillStyle = '#1c1410'; g.font = 'bold 15px "Courier New", monospace'; g.textAlign = 'center'; g.fillText('TIDE ENGINE', 64, 17);
  for (const x of [6, 121]) for (const y of [6, 17]) g.fillRect(x, y, 2, 2);
});

// ---------------------------------------------------------------- helpers
const wrap = (x, cam, span) => cam - span / 2 + ((((x - cam + span / 2) % span) + span) % span);
const X = (m) => m.rotateZ(Math.PI / 2);                                                              // a cylinder lying along the stage
const Z = (m, flat = false) => { m.rotation.x = Math.PI / 2; if (flat) m.rotation.y = Math.PI / 8; return m; };   // ...or pointing out of the wall
const own = (m, color) => { m.material = new THREE.MeshBasicMaterial({ color }); return m; };
const RING = new THREE.TorusGeometry(1, 0.11, 6, 14);
// a hand wheel: rim, spokes and hub, facing the camera
function handWheel(r, color, x, y, z, hub = IRON) {
  const g = new THREE.Group(), rim = new THREE.Mesh(RING, M(color)); rim.scale.setScalar(r); g.add(rim);
  for (let i = 0; i < 3; i++) { const s = B(r * 2, r * 0.13, r * 0.1, color); s.rotation.z = i * Math.PI / 3; g.add(s); }
  g.add(Z(P(r * 0.24, r * 0.24, r * 0.3, hub, 0, 0, 0, 8)));
  g.position.set(x, y, z);
  return g;
}

// tide crystals: six-sided shafts with a point, lit from inside
const CG1 = new THREE.CylinderGeometry(0.8, 1, 0.7, 6).translate(0, 0.35, 0), CG2 = new THREE.CylinderGeometry(0, 0.8, 0.3, 6).translate(0, 0.85, 0);
const CORE1 = new THREE.CylinderGeometry(0, 1, 1.1, 6).translate(0, 0.55, 0), CORE2 = new THREE.CylinderGeometry(1, 0, 0.9, 6).translate(0, -0.45, 0);
const crystalMat = () => new THREE.MeshLambertMaterial({ color: 0x8fefff, emissive: 0x1aa8cc, flatShading: true });
function crystal(mat, r, h, x, y, z, tz = 0, tx = 0) {
  const g = new THREE.Group();
  for (const geo of [CG1, CG2]) { const m = new THREE.Mesh(geo, mat); m.userData.keep = true; g.add(m); }
  g.scale.set(r, h, r); g.position.set(x, y, z); g.rotation.order = 'XZY'; g.rotation.set(tx, rand(0, 1), tz);
  return g;
}

// Draws the still parts that share a material (glows, crystals, grates) as one mesh each. Run it after fuse().
function weld(S) {
  S.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(S.matrixWorld).invert(), by = new Map(), flat = new Map();
  S.traverse((o) => { if (o.isMesh && !o.material.vertexColors) { if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); } });
  const m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const [mat, list] of by) {
    if (list.length < 2) continue;
    const pos = [], nor = [], uv = [];
    for (const o of list) {
      if (!flat.has(o.geometry)) flat.set(o.geometry, o.geometry.index ? o.geometry.toNonIndexed() : o.geometry);
      const geo = flat.get(o.geometry), p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv;
      m4.multiplyMatrices(inv, o.matrixWorld); n3.getNormalMatrix(m4);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m4); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z);
        uv.push(u.getX(i), u.getY(i));
      }
      o.parent.remove(o);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = !!mat.map && !!mat.isMeshLambertMaterial; S.add(mesh);
  }
  return S;
}

// ---------------------------------------------------------------- the spawner: a storm pipe the robots climb out of
let deepX = 75;                                                                                         // past here the lamps and the slime turn cyan
function makeOutfall(scene, x, W) {
  const g = new THREE.Group(), deep = x > deepX, c = deep ? CYAN : AMBER, wet = deep ? CYAN : SLIME;
  g.add(Z(P(1.55, 1.55, 2.3, 0x59635f, 0, 1.47, -1.15, 8), true), Z(P(1.72, 1.72, 0.36, IRON, 0, 1.47, -0.16, 8), true));
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.3, 8), M(0x030506, true)); hole.rotation.z = Math.PI / 8; hole.position.set(0, 1.47, 0.03); g.add(hole);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.add(B(0.15, 0.15, 0.08, BRASS, Math.sin(a) * 1.45, 1.47 + Math.cos(a) * 1.45, 0.03)); }
  g.add(B(2.5, 0.07, 0.7, IRON, 0, 0.035, 0.42));                                                         // a plate over the kerb
  for (let i = -3; i <= 3; i++) g.add(B(0.08, 0.075, 0.6, 0x4a565a, i * 0.36, 0.04, 0.42));
  g.add(B(0.62, 0.3, 0.04, wet, 0, 0.14, 0.05, true), B(0.5, 0.3, 0.36, IRON, 0, 3.32, -0.14));
  const lamp = own(Ball(0.17, c, 0, 3.3, 0.08, true), c); g.add(lamp);
  g.position.set(x, 0, -4.35);
  scene.add(fuse(g));
  pool(scene, x, 0.03, -3.2, 1.8, 1.5, c, 0.4);
  W.lights.push({ x, y: 2, z: -3.7, color: c, power: 0.8 });
  const dim = new THREE.Color(c).multiplyScalar(0.22).getHex();
  W.anim.push((t) => lamp.material.color.setHex(Math.floor(t * 2.5 + x) % 2 ? c : dim));
}

// ---------------------------------------------------------------- breakables
export const SEWER_BREAK = {
  sludge: {
    hp: 2, r: 0.55,
    build() {
      const g = new THREE.Group(), c = 0x6f7d3c;
      g.add(P(0.38, 0.38, 1.0, c, 0, 0.5, 0, 8), P(0.41, 0.41, 0.08, IRON, 0, 0.82, 0, 8), P(0.41, 0.41, 0.08, IRON, 0, 0.2, 0, 8));
      g.add(P(0.3, 0.3, 0.04, SLIME, 0, 1.0, 0, 8, true), B(0.3, 0.3, 0.02, HAZ, 0, 0.51, 0.375), B(0.14, 0.14, 0.03, DARK, 0, 0.51, 0.38));
      return {
        mesh: g, colors: [c, SLIME, IRON],
        wreck(b, fx) { for (let i = 0; i < 10; i++) fx.part(b.x + rand(-0.3, 0.3), rand(0.4, 1.1), b.z, SLIME, rand(-3, 3), rand(2, 6), rand(-2, 2), rand(0.1, 0.2), 0.8, true); return false; },
      };
    },
  },
};

// ---------------------------------------------------------------- the stage
export function buildSewer(scene, W, level) {
  const L = W.length, A = W.arenas;
  const mid = A.find((a) => a.type === 'mid'), boss = A.find((a) => a.type === 'boss');
  const T1 = (A[1].cx + A[2].cx) / 2, T2 = (A[2].cx + A[3].cx) / 2, T3 = (A[4].cx + A[5].cx) / 2;     // tunnels | pump room | crystal hall | engine hall
  deepX = T2;
  W.spawner = makeOutfall;
  W.doorColor = STONE; W.signColor = SLIME;
  W.bossClear = 5;                                                                                     // nothing stacked in front of the engine
  W.breakFor = (a) => (a.cx < T2 && level && level.breakables.length ? [...level.breakables, 'sludge'] : null);      // drums of sludge, but only in the tunnels and the pump room
  scene.background = new THREE.Color(0x0a1316);
  scene.fog = new THREE.Fog(0x0a1316, 28, 62);
  scene.add(new THREE.AmbientLight(0xd4f0e8, 1.45));
  sun(scene, W, 0xdaf0ff, 1.6, 6, 12, 2.5);

  const S = new THREE.Group();                                                                         // everything that never moves: fused into a few meshes at the end
  const doors = A.filter((a) => a.spawnX !== null).map((a) => a.spawnX);
  const free = (x, r = 2.5) => doors.every((d) => Math.abs(d - x) > r) && [T1, T2, T3].every((p) => Math.abs(p - x) > 1.7);
  const slot = (x) => [x, x + 2.75, x - 2.75].find((v) => free(v));
  const tint = (geo) => {                                                                              // slime green in the tunnels, crystal cyan from the pump room on
    const p = geo.attributes.position, col = [], a = new THREE.Color(SLIME), b = new THREE.Color(CYAN), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { c.lerpColors(a, b, Math.min(1, Math.max(0, (p.getX(i) + L / 2 - (T1 + 4)) / (T2 - T1 - 4)))); col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return geo;
  };

  // ---- floor, walls and the channel
  const ft = floorTex(); ft.repeat.set((T3 + 30) / 5, 2.6);
  scene.add(plane(T3 + 30, 13, new THREE.MeshLambertMaterial({ map: ft }), (T3 - 30) / 2, 0, 0.5));
  const dt2 = deckTex(); dt2.repeat.set((L + 30 - T3) / 5, 2.6);
  scene.add(plane(L + 30 - T3, 13, new THREE.MeshLambertMaterial({ map: dt2 }), (T3 + L + 30) / 2, 0, 0.5));
  S.add(B(0.5, 0.03, 13, IRON, T3, 0.01, 0.5));
  for (const [x0, x1, tex] of [[-30, T1, brickTex()], [T1, T2, plateTex()], [T2, T3, rockTex()], [T3, L + 30, hallTex()]]) {
    tex.repeat.set((x1 - x0) / 6.2, 1);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 7), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
    wall.position.set((x0 + x1) / 2, 3.5, -6.6); scene.add(wall);
  }
  const wt = waterTex(); wt.repeat.set((L + 60) / 4, 1);
  const water = new THREE.Mesh(tint(new THREE.PlaneGeometry(L + 60, 2.3, 101, 1)), new THREE.MeshBasicMaterial({ map: wt, vertexColors: true, fog: false }));
  water.rotation.x = -Math.PI / 2; water.position.set(L / 2, 0.04, -5.45); scene.add(water);
  const spill = new THREE.Mesh(tint(new THREE.PlaneGeometry(L + 60, 2.4, 101, 1)), new THREE.MeshBasicMaterial({ map: fadeTex(), vertexColors: true, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  spill.rotation.x = -Math.PI / 2; spill.position.set(L / 2, 0.025, -3.05); spill.renderOrder = 1; scene.add(spill);     // its light on the floor
  S.add(B(L + 60, 0.14, 0.3, STONE, L / 2, 0.07, -4.4));
  for (let x = -20; x < L + 20; x += 1.6) S.add(B(0.05, 0.145, 0.31, STONE2, x, 0.07, -4.4));
  for (const x of [T1, T2, T3]) {                                                                      // a pier between each part, with a culvert for the channel
    const c = x === T3 ? STEEL : STONE2;
    S.add(B(1.6, 6.0, 2.2, c, x, 4.0, -5.5), B(1.84, 0.26, 2.3, x === T3 ? BRASS : STONE, x, 1.13, -5.5), B(1.84, 0.26, 2.3, x === T3 ? BRASS : STONE, x, 4.3, -5.5));
    for (const s of [-1, 1]) S.add(B(0.42, 1.0, 2.2, c, x + s * 0.59, 0.5, -5.5));
  }

  // ---- lamps: a caged bulkhead light with its pool on the wall and on the floor
  const lamps = [];
  const lamp = (x, y, z, color, power = 1.2) => {
    S.add(B(0.6, 0.42, 0.14, IRON, x, y, z), B(0.42, 0.26, 0.16, color === CYAN ? ICE : 0xffe2a0, x, y, z + 0.06, true), B(0.52, 0.04, 0.2, IRON, x, y, z + 0.08), B(0.04, 0.34, 0.2, IRON, x, y, z + 0.08));
    const light = { x, y: y - 0.4, z: -4.2, color, power };
    W.lights.push(light);
    lamps.push({ halo: pool(scene, x, y, z + 0.22, 1.5, 1.3, color, 0.4, true), floor: pool(scene, x, 0.03, -2.6, 3.4, 2.4, color, 0.26), light, power, seed: x });
  };
  lamp(T1, 3.1, -4.32, AMBER); lamp(T2, 3.1, -4.32, CYAN); lamp(T3, 3.1, -4.32, CYAN);

  // ---- overhead pipes, all the way to the crystal hall
  const pipeX = (x0, x1, y, z, r, c) => {
    S.add(X(P(r, r, x1 - x0, c, (x0 + x1) / 2, y, z, 8)));
    for (let x = x0 + 1.5; x < x1; x += 5.5) S.add(X(P(r * 1.5, r * 1.5, 0.16, IRON, x, y, z, 8)));
  };
  pipeX(-30, T2, 4.05, -6.35, 0.17, RUST); pipeX(-30, T2, 3.55, -6.4, 0.11, PIPE);

  // ---- the brick tunnels: pilasters with lamps, drains, valves and ladders
  const fallMat = new THREE.MeshBasicMaterial({ map: fallTex(), color: SLIME, fog: false }), holeMat = M(0x030506, true);
  const grateMat = new THREE.MeshLambertMaterial({ map: grateTex() });
  const drain = (x) => {
    S.add(Z(P(0.68, 0.68, 0.5, STONE2, x, 1.6, -6.4, 8), true));
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.52, 8), holeMat); hole.rotation.z = Math.PI / 8; hole.position.set(x, 1.6, -6.13); S.add(hole);
    for (const dx of [-0.26, 0, 0.26]) S.add(B(0.06, 0.98, 0.06, IRON, x + dx, 1.6, -6.1));
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 1.16), fallMat); fall.position.set(x, 0.62, -6.07); S.add(fall);
    S.add(B(0.8, 0.04, 0.34, 0xd8ffd0, x, 0.06, -5.92, true));
  };
  const valve = (x) => {
    S.add(P(0.19, 0.19, 4.0, RUST, x, 2.05, -6.25, 8), P(0.28, 0.28, 0.14, IRON, x, 0.9, -6.25, 8), P(0.28, 0.28, 0.14, IRON, x, 3.0, -6.25, 8));
    S.add(Z(P(0.06, 0.06, 0.34, IRON, x, 1.95, -6.0, 8)), handWheel(0.34, RED, x, 1.95, -5.85));
    S.add(B(0.5, 0.36, 0.1, IRON, x + 0.75, 2.7, -6.5), Z(P(0.15, 0.15, 0.06, 0xe8e4d0, x + 0.75, 2.7, -6.43, 8, true)));           // a pressure dial
  };
  const ladder = (x) => {
    for (const s of [-1, 1]) S.add(B(0.07, 7, 0.07, IRON, x + s * 0.32, 3.5, -6.36));
    for (let y = 0.45; y < 5; y += 0.42) S.add(B(0.64, 0.05, 0.05, PIPE, x, y, -6.34));
    S.add(B(1.3, 0.1, 0.5, IRON, x, 0.3, -6.3));
  };
  for (let x = -8, i = 0; x < T1 - 2; x += 5.5, i++) {
    if (i % 2 === 0) {
      if (!free(x)) continue;
      S.add(B(0.9, 7, 0.5, BRICK, x, 3.5, -6.4), B(1.1, 0.8, 0.62, STONE2, x, 0.4, -6.36), B(1.06, 0.2, 0.58, STONE2, x, 3.95, -6.38));
      lamp(x, 3.05, -6.08, AMBER);
    } else { const v = slot(x); if (v !== undefined) [drain, valve, ladder, drain, valve][((i - 1) / 2) % 5](v); }
  }
  for (let x = -5.5; x < T2; x += 11) if (free(x, 2)) { const m = plane(1.7, 1.0, grateMat, x, 0.014, -3.6); S.add(m); }              // floor grates along the kerb

  // ---- the pump room
  const px = mid.cx;
  S.add(B(6.2, 0.4, 1.9, STONE2, px, 0.2, -5.6), B(5.4, 2.3, 1.5, PUMP, px, 1.55, -5.75), B(5.5, 0.14, 1.56, IRON, px, 0.78, -5.75), B(5.5, 0.14, 1.56, IRON, px, 2.5, -5.75));
  S.add(B(6.2, 0.1, 0.04, HAZ, px, 0.33, -4.64)); for (let i = 0; i < 10; i++) S.add(B(0.3, 0.105, 0.045, DARK, px - 2.8 + i * 0.62, 0.33, -4.64));
  S.add(P(1.0, 1.25, 0.5, PUMP, px, 2.95, -5.75, 8), P(0.42, 0.42, 1.3, RUST, px, 3.6, -5.9, 8), Z(P(0.14, 0.14, 0.2, IRON, px, 1.7, -4.94, 8)));
  S.add(X(P(0.42, 0.42, T2 - T1 - 1.4, 0x7a4a24, px, 4.25, -5.9, 8))); for (let x = T1 + 2.4; x < T2 - 1; x += 3.4) S.add(X(P(0.56, 0.56, 0.2, IRON, x, 4.25, -5.9, 8)));
  for (const s of [-1, 1]) {
    S.add(P(0.42, 0.42, 4.3, STEEL, px + s * 4.0, 2.15, -5.7, 8), P(0.56, 0.56, 0.2, IRON, px + s * 4.0, 1.2, -5.7, 8), P(0.56, 0.56, 0.2, IRON, px + s * 4.0, 3.1, -5.7, 8));
    const tx = px + s * 7.2;                                                                            // a holding tank each side
    S.add(B(2.3, 0.4, 1.9, STONE2, tx, 0.2, -5.6), P(0.95, 0.95, 2.9, 0x76803e, tx, 1.85, -5.65, 8), P(0.5, 0.95, 0.4, 0x76803e, tx, 3.5, -5.65, 8), P(0.2, 0.2, 0.6, RUST, tx, 3.95, -5.65, 8));
    for (const y of [1.0, 2.7]) S.add(P(1.0, 1.0, 0.14, IRON, tx, y, -5.65, 8));
    S.add(B(0.5, 0.5, 0.04, HAZ, tx, 1.85, -4.72), B(0.24, 0.24, 0.05, DARK, tx, 1.85, -4.715));
    S.add(B(0.56, 0.5, 0.1, IRON, px + s * 1.9, 1.75, -4.98), Z(P(0.2, 0.2, 0.06, 0xe8e4d0, px + s * 1.9, 1.75, -4.9, 8, true)));                // dials on the housing
    lamp(px + s * 9.4, 3.05, -6.5, AMBER, 1.1);
    S.add(P(0.3, 0.3, 0.5, IRON, px + s * 1.7, 3.0, -5.7, 8));
  }
  const bigWheel = fuse(handWheel(1.02, RED, px, 1.7, -4.8)); scene.add(bigWheel);
  const needles = [], pumpRams = [], blinkers = [];
  for (const s of [-1, 1]) {
    const n = new THREE.Group(); n.add(B(0.03, 0.18, 0.02, RED, 0, 0.07, 0, true)); n.position.set(px + s * 1.9, 1.75, -4.86); scene.add(n); needles.push(n);
    const r = new THREE.Group(); r.add(P(0.12, 0.12, 1.1, 0xb8c0c8, 0, 0, 0, 8), B(0.5, 0.16, 0.5, BRASS, 0, 0.55, 0)); r.position.set(px + s * 1.7, 3.3, -5.7); scene.add(fuse(r)); pumpRams.push(r);
    const b = own(B(0.2, 0.2, 0.1, AMBER, px + s * 2.45, 2.2, -4.97, true), AMBER); scene.add(b); blinkers.push(b.material);
  }
  pool(scene, px, 0.03, -2.8, 5.5, 3.0, AMBER, 0.22);

  // ---- the crystal hall: clusters clamped to the wall and cabled to the engine, more of them growing out of the water
  const CRYS = crystalMat(), halos = [];
  const bx = boss.cx, cableEnd = bx - 8.2;
  const cluster = (x, y, s) => {
    S.add(B(1.5 * s, 1.0 * s, 0.24, IRON, x, y, -6.46)); for (const dx of [-1, 1]) for (const dy of [-1, 1]) S.add(B(0.14, 0.14, 0.06, BRASS, x + dx * 0.6 * s, y + dy * 0.36 * s, -6.33));
    S.add(B(1.7 * s, 0.14, 0.4, IRON, x, y - 0.2 * s, -6.3));                                           // the clamp
    for (const [tz, r, h] of [[0, 0.3, 1.55], [0.62, 0.21, 1.05], [-0.58, 0.23, 1.15], [-1.12, 0.15, 0.7], [1.15, 0.14, 0.62]]) S.add(crystal(CRYS, r * s, h * s, x - tz * 0.22 * s, y - 0.2 * s, -6.22, tz, 0.3));
    S.add(B(0.1, 3.95 - y, 0.1, DARK, x + 0.5 * s, (3.95 + y) / 2, -6.42), B(0.24, 0.2, 0.2, BRASS, x + 0.5 * s, y + 0.5 * s, -6.4));   // its cable, up to the trunk
    halos.push(pool(scene, x, y + 0.4 * s, -6.2, 1.9 * s, 1.9 * s, CYAN, 0.42, true), pool(scene, x, 0.03, -2.8, 2.8, 2.0, CYAN, 0.24));
    W.lights.push({ x, y: y - 0.2, z: -4.3, color: CYAN, power: 1.1 });
  };
  const reef = (x, s) => {
    S.add(B(1.5, 0.5, 0.9, 0x323e4a, x, 0.2, -5.95).rotateY(0.3), B(0.9, 0.36, 0.7, 0x3a4654, x + 0.9, 0.14, -5.7).rotateY(-0.4));
    for (const [dx, tz, r, h] of [[0, 0.08, 0.26, 1.7], [-0.45, 0.4, 0.18, 1.1], [0.5, -0.36, 0.2, 1.25], [0.95, -0.7, 0.13, 0.7]]) S.add(crystal(CRYS, r * s, h * s, x + dx, 0.1, -5.8 + Math.abs(dx) * 0.2, tz, 0.12));
    halos.push(pool(scene, x, 0.9, -5.5, 1.6, 1.5, CYAN, 0.3, true));
  };
  for (let x = T2 + 3.5, i = 0; x < T3 - 2.5; x += 5.5, i++) {
    const v = slot(x), s = 0.85 + 0.45 * (x - T2) / (T3 - T2);
    if (v === undefined) continue;
    if (i % 2 === 0) cluster(v, i % 4 ? 2.0 : 2.7, s); else reef(v, s);
  }
  cluster(bx + 11.4, 2.5, 1.2);
  for (const [y, z] of [[3.85, -6.42], [4.02, -6.36], [4.19, -6.42]]) S.add(B(cableEnd - T2 + 0.6, 0.1, 0.1, DARK, (T2 + cableEnd) / 2 - 0.3, y, z));
  for (let x = T2 + 1; x < cableEnd; x += 5.5) {                                                         // brackets, and a heavy cable slung between them
    S.add(B(0.16, 0.62, 0.2, IRON, x, 4.02, -6.4), B(0.2, 0.36, 0.2, IRON, x, 3.6, -6.3));
    const x1 = Math.min(x + 5.5, cableEnd);
    for (let i = 0, ax = x, ay = 3.5; i < 5; i++) {
      const u = (i + 1) / 5, cx2 = x + (x1 - x) * u, cy2 = 3.5 - 2.4 * u * (1 - u);
      const m = B(Math.hypot(cx2 - ax, cy2 - ay) + 0.03, 0.1, 0.1, 0x161e24, (ax + cx2) / 2, (ay + cy2) / 2, -6.28); m.rotation.z = Math.atan2(cy2 - ay, cx2 - ax); S.add(m);
      ax = cx2; ay = cy2;
    }
  }
  const pulses = []; for (let i = 0; i < 6; i++) { const m = B(0.5, 0.07, 0.05, ICE, 0, [3.85, 4.02, 4.19][i % 3], i % 3 === 1 ? -6.3 : -6.36, true); scene.add(m); pulses.push(m); }

  // ---- the engine hall: the Tide Engine fills the back wall
  const E = W.engine = { x: bx, z: -5.65, on: 1, k: 1, spin: 0, cores: [] };                           // set on to 0 and it runs down and goes dark
  const FRAME = 0x2b353e, CZ = E.z;
  S.add(B(16.4, 0.8, 2.2, 0x262e36, bx, 0.4, -5.55), B(16.5, 0.1, 2.3, ENGB, bx, 0.83, -5.55), B(16.4, 0.05, 0.04, CYAN, bx, 0.72, -4.43, true), B(15.4, 0.6, 1.3, FRAME, bx, 4.45, -5.95), B(15.4, 0.08, 1.36, ENGB, bx, 4.14, -5.95));
  const tide = fallTex(); tide.repeat.set(2, 1);
  const tideMat = new THREE.MeshBasicMaterial({ map: tide, color: CYAN, fog: false });
  for (const s of [-1, 1]) {
    S.add(B(1.0, 7, 1.5, FRAME, bx + s * 7.7, 3.5, -5.9)); for (const y of [1.2, 2.7, 4.14]) S.add(B(1.1, 0.14, 1.6, ENGB, bx + s * 7.7, y, -5.9));
    const ox = bx + s * 9.0;                                                                            // what it pumps pours out at each end
    S.add(B(1.5, 0.7, 1.2, STEEL, ox, 2.5, -6.0), B(1.6, 0.12, 1.3, ENGB, ox, 2.9, -6.0), B(1.1, 0.34, 0.06, 0x030506, ox, 2.42, -5.38, true), B(1.5, 0.05, 0.5, ICE, ox, 0.07, -5.15, true));
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.3), tideMat); fall.position.set(ox, 1.18, -5.36); S.add(fall);
    pool(scene, ox, 0.7, -5.2, 1.5, 1.1, CYAN, 0.3, true);
  }
  S.add(B(0.9, 1.3, 0.4, IRON, cableEnd - 0.2, 3.7, -6.3), B(0.3, 0.3, 0.1, ICE, cableEnd - 0.2, 3.5, -6.08, true));                      // where the cables come in
  const glassMat = new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  [-5.0, 0, 5.0].forEach((dx, i) => {                                                                   // the three cores: a crystal turning in a glass tube
    const cx = bx + dx, big = i === 1, r = big ? 1.1 : 0.85, h = big ? 3.0 : 2.4, y0 = 0.88, cy = y0 + 0.3 + h / 2;
    S.add(P(r + 0.1, r + 0.2, 0.3, ENGB, cx, y0 + 0.15, CZ, 8), P(r + 0.2, r + 0.1, 0.3, ENGB, cx, y0 + 0.45 + h, CZ, 8), P(0.34, 0.34, 0.6, IRON, cx, y0 + 0.85 + h, CZ, 8));
    for (const a of [-1.0, 1.0]) S.add(B(0.1, h, 0.1, IRON, cx + Math.sin(a) * (r + 0.04), cy, CZ + Math.cos(a) * (r + 0.04)));
    const mat = new THREE.MeshLambertMaterial({ color: 0x7fe6ff, emissive: 0x1590c0, flatShading: true }), g = new THREE.Group();
    g.add(new THREE.Mesh(CORE1, mat), new THREE.Mesh(CORE2, mat)); g.scale.set(r * 0.6, r * 1.1, r * 0.6); g.position.set(cx, cy, CZ); scene.add(g);
    const ring = new THREE.Mesh(RING, M(ENGB)); ring.scale.setScalar(r * 0.8); ring.position.set(cx, cy, CZ); scene.add(ring);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), glassMat.clone()); glass.position.set(cx, cy, CZ); glass.renderOrder = 2; scene.add(glass);
    for (const s of [-1, 1]) S.add(B(0.1, 0.62, 0.1, DARK, cx + s * 0.55, 0.5, -4.42), B(0.2, 0.14, 0.14, BRASS, cx + s * 0.55, 0.8, -4.42));     // cables down the plinth
    const light = { x: cx, y: 2.4, z: -3.9, color: CYAN, power: 1.0 }; W.lights.push(light);
    E.cores.push({ x: cx, y: cy, z: CZ, g, ring, mat, glass: glass.material, light, halo: pool(scene, cx, cy, -6.4, r * 2.4, h * 0.8, CYAN, 0.6, true), bloom: pool(scene, cx, cy, CZ + r + 0.08, r * 1.5, h * 0.55, CYAN, 0.4, true), floor: pool(scene, cx, 0.03, -3.0, 2.7, 2.2, CYAN, 0.36) });
  });
  for (const s of [-1, 1]) S.add(Ball(0.17, ENGB, bx + s * 1.15, 4.25, -5.0), Ball(0.17, ENGB, bx + s * 4.25, 3.78, -4.9));                   // lightning jumps between these
  const arcs = []; for (let i = 0; i < 8; i++) { const m = B(1, 0.07, 0.05, ICE, 0, 0, -4.86, true); m.visible = false; scene.add(m); arcs.push(m); }
  let arcT = 0;
  S.add(B(16.4, 0.12, 0.12, DARK, bx, 0.2, -4.4));                                                      // ...into the conduit along its foot
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.56), new THREE.MeshBasicMaterial({ map: nameTex(), fog: false })); sign.position.set(bx + 2.4, 0.5, -4.44); scene.add(sign);
  const ind = [0, 1, 2, 3].map(() => new THREE.MeshBasicMaterial({ color: CYAN }));
  for (const dx of [-2.4]) for (let j = 0; j < 4; j++) { const m = B(0.3, 0.2, 0.06, CYAN, bx + dx - 0.75 + j * 0.5, 0.52, -4.43); m.material = ind[j]; scene.add(m); }
  S.add(B(2.4, 0.44, 0.06, IRON, bx - 2.4, 0.52, -4.46));
  const wheels = [], rams = [];
  for (const s of [-1, 1]) {
    const wx = bx + s * 2.55;
    S.add(B(1.7, 2.3, 1.1, STEEL, wx, 1.95, -5.95), B(1.8, 0.14, 1.2, ENGB, wx, 3.0, -5.95), Z(P(0.16, 0.16, 0.9, 0xb8c0c8, wx, 2.05, -5.3, 8)));
    const wh = handWheel(1.08, ENGB, wx, 2.05, -4.92, IRON); wh.add(B(0.24, 0.24, 0.2, RED, 0.78, 0, 0.06)); scene.add(fuse(wh)); wheels.push(wh);
    for (const d of [-0.5, 0.5]) {                                                                      // two small pistons over each wheel
      S.add(P(0.24, 0.24, 0.5, IRON, wx + d, 3.88, -5.6, 8));
      const g = new THREE.Group(); g.add(P(0.09, 0.09, 0.7, 0xb8c0c8, 0, 0, 0, 8), B(0.36, 0.12, 0.36, ENGB, 0, -0.35, 0)); g.position.set(wx + d, 3.62, -5.6); scene.add(fuse(g));
      rams.push({ g, y: 3.62, amp: 0.14, ph: d > 0 ? Math.PI : 0 });
    }
    const rx = bx + s * 6.65;                                                                           // and a big ram each side
    S.add(P(0.46, 0.46, 1.5, STEEL, rx, 1.58, -5.5, 8), P(0.54, 0.54, 0.16, ENGB, rx, 2.3, -5.5, 8));
    const g = new THREE.Group(); g.add(P(0.2, 0.2, 1.7, 0xb8c0c8, 0, 0, 0, 8), B(0.95, 0.26, 0.95, ENGB, 0, 0.9, 0), B(0.7, 0.2, 0.7, IRON, 0, 1.1, 0)); g.position.set(rx, 2.3, -5.5); scene.add(fuse(g));
    rams.push({ g, y: 2.3, amp: 0.4, ph: s > 0 ? Math.PI / 2 : 0 });
  }
  const bigPool = pool(scene, bx, 0.03, -2.4, 8, 3.6, CYAN, 0.2);
  const sparks = []; for (let i = 0; i < 4; i++) { const m = B(0.4, 0.07, 0.05, ICE, 0, 0.2, -4.33, true); scene.add(m); sparks.push(m); }

  // ---- near layer: pipe runs at the bottom edge of the screen, between the arenas
  for (let x = A[0].cx - 11; x < L + 12; x += 22) {
    const c = 0x0b1012, c2 = 0x16211f;
    S.add(X(P(0.2, 0.2, 5, c, x, 1.0, 4.95, 8, true)), X(P(0.14, 0.14, 5, c2, x, 0.72, 5.0, 8, true)));
    for (const dx of [-2.3, -0.8, 0.8, 2.3]) S.add(X(P(0.29, 0.29, 0.14, c2, x + dx, 1.0, 4.95, 8, true)), B(0.12, 1.0, 0.12, c, x + dx, 0.5, 4.95, true));
    S.add(B(0.08, 0.5, 0.08, c, x, 1.3, 4.95, true), B(0.7, 0.08, 0.1, c2, x, 1.56, 4.95, true));
  }

  // ---- drips from the roof
  const drips = []; for (let i = 0; i < 5; i++) { const m = B(0.05, 0.18, 0.05, 0xd8ffd0, 0, 0, 0, true); scene.add(m); drips.push(m); }

  scene.add(weld(fuse(S)));

  W.anim.push((t, dt) => {
    const cam = W.camX;
    wt.offset.x = -(t * 0.12) % 1; fallMat.map.offset.y = (t * 1.3) % 1;
    drips.forEach((m, i) => {
      const x = wrap(i * 4.7 + 1.3, cam, 23.5), ph = (t * 0.5 + i * 0.37) % 1;
      m.visible = ph < 0.55 && x < T2 - 1; if (m.visible) m.position.set(x, 3.5 - (ph / 0.55) ** 2 * 3.4, -5.0 - (i % 3) * 0.4);
    });
    for (const l of lamps) {                                                                           // one lamp in three has a loose wire
      const k = Math.round(l.seed) % 3 ? 1 : (Math.sin(t * 11 + l.seed) * Math.sin(t * 29 + l.seed * 2) > 0.55 ? 0.35 : 1);
      l.halo.material.opacity = 0.4 * k; l.floor.material.opacity = 0.26 * k; l.light.power = l.power * k;
    }
    bigWheel.rotation.z = Math.sin(t * 0.35) * 2.4;
    needles.forEach((n, i) => { n.rotation.z = Math.sin(t * 1.7 + i * 2) * 0.7 + Math.sin(t * 13 + i) * 0.06; });
    pumpRams.forEach((r, i) => { r.position.y = 3.3 + Math.sin(t * 2.4 + i * Math.PI) * 0.22; });
    blinkers.forEach((m, i) => m.color.setHex((Math.floor(t * 2) + i) % 2 ? AMBER : 0x4a3008));
    const glowK = 0.85 + 0.15 * Math.sin(t * 2.2);
    CRYS.emissiveIntensity = glowK; halos.forEach((h, i) => { h.material.opacity = (i % 2 ? 0.26 : 0.42) * glowK; });

    // the engine: it turns, pumps and glows as hard as it is running
    E.k += (E.on - E.k) * Math.min(1, dt * 1.2); E.spin += dt * E.k;
    const k = E.k, sp = E.spin;
    pulses.forEach((m, i) => { m.visible = k > 0.2; m.position.x = T2 + 1 + ((i * 9.7 + sp * 6) % (cableEnd - T2 - 1.5)); });
    sparks.forEach((m, i) => { const u = ((i * 0.25 + sp * 0.5) % 1); m.visible = k > 0.2; m.position.x = bx + (i % 2 ? 1 : -1) * (8 - u * 8); });
    wheels.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * sp * 0.8; });
    for (const r of rams) r.g.position.y = r.y + Math.sin(sp * 2.4 + r.ph) * r.amp;
    tide.offset.y = (sp * 1.6) % 1; tideMat.color.setHex(CYAN).multiplyScalar(0.3 + 0.7 * k);
    E.cores.forEach((c, i) => {
      const p = c.dead ? 0 : k * (0.82 + 0.18 * Math.sin(t * 3 + i * 2.1));      // a core whose power crystal was smashed stays dark
      c.g.visible = !c.dead;
      c.g.rotation.y = sp * 0.9 + i * 2; c.g.position.y = c.y + Math.sin(sp * 1.3 + i * 2) * 0.1;
      c.ring.rotation.set(sp * 1.1 + i, sp * 0.7 + i * 2, 0);
      c.mat.emissiveIntensity = 0.12 + p; c.halo.material.opacity = 0.6 * p; c.bloom.material.opacity = 0.4 * p; c.floor.material.opacity = 0.36 * p; c.glass.opacity = 0.05 + 0.13 * p; c.light.power = 1.0 * p;
    });
    if ((arcT -= dt) < 0) {                                                                            // lightning between the cores, in fits
      arcT = rand(0.05, 0.11);
      [-1, 1].forEach((s, a) => {
        const on = k > 0.5 && Math.sin(t * 1.7 + a * 2.3) > 0.1 && Math.random() < 0.8;
        let x0 = bx + s * 1.15, y0 = 4.25;
        for (let j = 0; j < 4; j++) {
          const m = arcs[a * 4 + j], u = (j + 1) / 4, x1 = bx + s * (1.15 + 3.1 * u), y1 = 4.25 - 0.47 * u + (j < 3 ? rand(-0.3, 0.3) : 0);
          m.visible = on; m.position.set((x0 + x1) / 2, (y0 + y1) / 2, -4.86); m.scale.x = Math.hypot(x1 - x0, y1 - y0); m.rotation.z = Math.atan2(y1 - y0, x1 - x0);
          x0 = x1; y0 = y1;
        }
      });
    }
    bigPool.material.opacity = 0.2 * k;
    const step = k > 0.2 ? Math.floor(sp * 3) % 5 : 0;
    ind.forEach((m, j) => m.color.setHex(j < step ? CYAN : 0x0c2a34));
    if (W.fx && k > 0.5 && Math.abs(bx - cam) < 13 && Math.random() < 0.25) { const c = E.cores[(Math.random() * 3) | 0]; W.fx.part(c.x + rand(-0.5, 0.5), c.y - 1.1, -4.6, ICE, 0, rand(0.9, 1.7), 0, 0.05, 0.9, true, 0); }
  });
}
