// The Flying Evil Shark Robot: a white and gold flying machine shaped like a shark, in Evil Shark's own colours.
// Long white hull with gold trim, gold fins, a red glass cockpit where each eye would be, missile pods under the side fins
// and a jaw that drops open to launch missiles. Built nose towards +X; the game turns the whole thing with `yaw`.
import * as THREE from 'three';
import { B, Ball, P, M } from './models.js';
import { mkTex, fuse } from './kit.js';

const WHT = 0xf2f2f2, GOLD = 0xe0a81c, STEEL = 0x6a6470, DARK = 0x23232c, RED = 0xff2a2a;
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

// ---------------------------------------------------------------- hull shape
const KEYS = [[-5, 0], [-4.8, 0.27], [-4.2, 0.46], [-3, 0.95], [-1.5, 1.34], [0, 1.5], [1.5, 1.5], [2.6, 1.36], [3.4, 1.14], [4.1, 0.82], [4.6, 0.5], [4.9, 0.22], [5, 0]];
function radius(x) {
  for (let i = 1; i < KEYS.length; i++) if (x <= KEYS[i][0]) { const [x0, r0] = KEYS[i - 1], [x1, r1] = KEYS[i]; return lerp(r0, r1, (x - x0) / (x1 - x0)); }
  return 0;
}
export const SIZE = 1.4;                                           // it dwarfs the fighters
const SQUASH = 0.86;                                               // a little taller than it is wide
const under = (x) => 0.92 - 0.55 * smooth((x - 2.3) / 1.1);       // the snout is cut away underneath, leaving room for the jaw

// ---------------------------------------------------------------- painted hull
const hullTex = (burnt) => mkTex('robot-hull' + (burnt ? '-burnt' : ''), 256, 512, (g, w, h) => {
  const Y = (x) => (5 - x) * 51.2, U = (u) => u * 256, R = Math.random;
  const ring = (x0, x1, color) => { g.fillStyle = color; g.fillRect(0, Y(x1), w, Math.max(1, (x1 - x0) * 51.2)); };
  // paints both flanks at once; hgt runs round the body from the flank centreline (+0.25 is the spine, -0.25 the keel)
  const flank = (x0, x1, h0, h1, color) => {
    g.fillStyle = color;
    const y = Y(x1), hh = Math.max(1, (x1 - x0) * 51.2), ww = Math.max(1, (h1 - h0) * 256);
    g.fillRect(U(0.5 + h0), y, ww, hh);
    for (const o of [0, 1]) g.fillRect(U(o - h1), y, ww, hh);
  };
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.6)' : 'rgba(140,158,182,.15)'; g.fillRect((R() * w) | 0, (R() * h) | 0, 8 + ((R() * 30) | 0), 10 + ((R() * 44) | 0)); }
  // belly: pale blue-grey with a darker keel
  g.fillStyle = '#bcc6d2'; g.fillRect(U(0.12), 0, U(0.26), h);
  g.fillStyle = '#a7b2c0'; g.fillRect(U(0.2), 0, U(0.1), h);
  // panel seams and rivets
  for (const x of [-3.0, -1.6, -0.2, 1.0]) { ring(x, x + 0.02, '#98a2ae'); g.fillStyle = '#7d8793'; for (let u = 3; u < w; u += 9) g.fillRect(u, Y(x) + 3, 1, 1); }
  flank(-4.2, 1.9, 0.118, 0.123, '#a6b0bb');
  flank(-4.2, 1.9, 0.19, 0.194, '#b4bdc7');
  // gold trim: a line down each flank, the spine, a collar behind the head, a band at the tail and the nose cone
  flank(-4.5, 1.95, -0.12, -0.088, '#e0a81c'); flank(-4.5, 1.95, -0.128, -0.12, '#8a6410'); flank(-4.5, 1.95, -0.088, -0.082, '#fff4c8');
  g.fillStyle = '#e0a81c'; g.fillRect(U(0.75) - 2, Y(3.9), 4, Y(-4.4) - Y(3.9));
  ring(1.93, 2.1, '#e0a81c'); ring(1.9, 1.93, '#8a6410'); ring(2.1, 2.12, '#fff4c8');
  ring(-3.72, -3.56, '#e0a81c'); ring(-3.75, -3.72, '#8a6410');
  ring(-5, -4.45, '#e0a81c'); ring(-4.45, -4.42, '#8a6410');
  ring(4.38, 5, '#e0a81c'); ring(4.35, 4.38, '#8a6410'); ring(4.7, 4.74, '#fff4c8');
  // cooling vents behind the dorsal fin
  g.fillStyle = '#2a2a34'; for (let i = 0; i < 4; i++) { g.fillRect(U(0.75) - 9, Y(-1.5 - i * 0.28), 6, 7); g.fillRect(U(0.75) + 3, Y(-1.5 - i * 0.28), 6, 7); }
  // gills: three raked slots a side, lit from inside
  for (const gx of [2.3, 2.55, 2.8]) for (let k = 0; k < 7; k++) {
    const hh = -0.06 + k * 0.02, x = gx - k * 0.03;
    flank(x, x + 0.11, hh, hh + 0.021, '#23232c'); flank(x + 0.03, x + 0.07, hh, hh + 0.021, '#ff7a2a');
  }
  // the roof of the mouth, under the snout
  g.fillStyle = '#c0283a'; g.fillRect(U(0.14), Y(4.32), U(0.22), Y(2.42) - Y(4.32));
  g.fillStyle = '#2a070c'; g.fillRect(U(0.15), Y(4.28), U(0.2), Y(2.46) - Y(4.28));
  g.fillStyle = '#5a1018'; g.fillRect(U(0.21), Y(4.1), U(0.08), Y(2.6) - Y(4.1));
  // cockpit wells behind the red glass
  for (const u of [0.56, 0.94, -0.06]) {
    g.fillStyle = '#e0a81c'; g.beginPath(); g.ellipse(U(u), Y(3.25), 22, 29, 0, 0, 7); g.fill();
    g.fillStyle = '#15151c'; g.beginPath(); g.ellipse(U(u), Y(3.25), 18, 25, 0, 0, 7); g.fill();
    g.fillStyle = '#3a3a46'; g.fillRect(U(u) - 7, Y(3.25) + 4, 14, 14); g.fillStyle = '#6a6470'; g.fillRect(U(u) - 5, Y(3.25) + 14, 10, 6);
  }
  // belly bay: door outline with hazard ends
  g.fillStyle = '#4a525e'; g.fillRect(U(0.18), Y(1.02), U(0.14), Y(-1.02) - Y(1.02));
  g.fillStyle = '#8f99a6'; g.fillRect(U(0.185), Y(0.98), U(0.13), Y(-0.98) - Y(0.98));
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#1c1c22' : '#ffd23f'; g.fillRect(U(0.185) + i * 3.7, Y(1.14), 3.7, 6); g.fillRect(U(0.185) + i * 3.7, Y(-1.02), 3.7, 6); }
  // insignia on each flank: a gold fin on a dark roundel, and the hull number
  const stamp = (u, flip) => {
    g.save(); g.setTransform(0, flip * 0.512, -flip * 0.29, 0, U(u), Y(-0.75));
    g.fillStyle = '#23232c'; g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fill();
    g.strokeStyle = '#e0a81c'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 42, 0, 7); g.stroke();
    g.fillStyle = '#e0a81c'; g.beginPath(); g.moveTo(-30, 22); g.lineTo(-2, -30); g.lineTo(14, -30); g.lineTo(6, -6); g.lineTo(30, 22); g.closePath(); g.fill();
    g.fillStyle = '#23232c'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText('ES-01', -flip * 165, 16);
    g.restore();
  };
  stamp(0.53, 1); stamp(0.97, -1);
  // scuffs
  for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(90,100,115,.35)'; g.fillRect((R() * w) | 0, (R() * h) | 0, 1, 3 + ((R() * 9) | 0)); }
  if (burnt) {
    for (let i = 0; i < 16; i++) {
      const x = R() * w, y = 40 + R() * (h - 60), r = 22 + R() * 40, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(24,18,18,.7)'); gr.addColorStop(0.4, 'rgba(50,40,36,.4)'); gr.addColorStop(1, 'rgba(50,40,36,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = '#1c1c22'; g.lineWidth = 1;
    for (let i = 0; i < 9; i++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += R() * 16 - 8; y += R() * 22; g.lineTo(x, y); } g.stroke(); }
  }
});

// ---------------------------------------------------------------- helpers
// dark outline shell, pushed out along normals that are averaged where faces meet so it has no gaps
const EDGE = new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: { w: { value: 0.055 } },
  vertexShader: 'attribute vec3 odir; uniform float w; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + odir * w, 1.0); }',
  fragmentShader: 'void main() { gl_FragColor = vec4(0.03, 0.02, 0.05, 1.0); }',
});
function outline(mesh) {
  const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, acc = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 100)},${Math.round(p.getY(i) * 100)},${Math.round(p.getZ(i) * 100)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), a = acc.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); acc.set(k, a); }
  const od = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; od[i * 3] = a[0] / l; od[i * 3 + 1] = a[1] / l; od[i * 3 + 2] = a[2] / l; }
  g.setAttribute('odir', new THREE.BufferAttribute(od, 3));
  const shell = new THREE.Mesh(g, EDGE); shell.userData.keep = true;
  mesh.add(shell);
  return mesh;
}
// fuse a group's plain parts into one mesh and outline it
function seal(group) {
  fuse(group);
  const m = group.children.find((c) => c.isMesh && c.material.vertexColors);
  if (m) outline(m);
  return group;
}
// a flat plate cut from an outline in the x-y plane, `depth` thick
function slab(pts, depth, color) {
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return new THREE.Mesh(geo, M(color));
}
const along = (m) => { m.rotation.z = -Math.PI / 2; return m; };       // lay an upright cylinder along the body
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const glowMat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, fog: false });

// ---------------------------------------------------------------- the robot
export function makeSharkRobot() {
  const root = new THREE.Group(), body = new THREE.Group(), fixed = new THREE.Group();
  root.add(body); body.add(fixed);
  root.rotation.order = 'YZX';
  body.scale.setScalar(SIZE);

  // hull: one turned shape, flattened a little, with the underside of the snout cut away
  const N = 26, SEG = 16, pts = [];
  for (let i = 0; i <= N; i++) { const x = -5 + (i * 10) / N; pts.push(new THREE.Vector2(radius(x), x)); }
  const hg = new THREE.LatheGeometry(pts, SEG);
  hg.rotateZ(-Math.PI / 2);
  const hp = hg.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), y = hp.getY(i);
    hp.setZ(i, hp.getZ(i) * SQUASH);
    if (y < 0) hp.setY(i, y * under(x));
  }
  hg.computeVertexNormals();
  const hn = hg.attributes.normal;                                  // close the shading seam where the turned shape meets itself
  for (let j = 0; j <= N; j++) {
    const a = j, b = SEG * (N + 1) + j;
    const nx = hn.getX(a) + hn.getX(b), ny = hn.getY(a) + hn.getY(b), nz = hn.getZ(a) + hn.getZ(b), l = Math.hypot(nx, ny, nz) || 1;
    hn.setXYZ(a, nx / l, ny / l, nz / l); hn.setXYZ(b, nx / l, ny / l, nz / l);
  }
  const hullMap = hullTex(false);
  const hullMat = new THREE.MeshLambertMaterial({ map: hullMap, emissive: 0xffffff, emissiveMap: hullMap, emissiveIntensity: 0.24 });   // a little of its own light, so the white stays white at night
  const hull = outline(new THREE.Mesh(hg, hullMat));
  body.add(hull);

  // ---- fixed parts: fins, engines, brows, upper teeth
  const dorsal = slab([[1.35, 1.2], [-0.1, 2.6], [-0.95, 2.65], [-0.5, 1.95], [-0.8, 1.2]], 0.18, GOLD);
  const dorsal2 = slab([[-2.85, 0.75], [-3.45, 1.45], [-3.75, 1.45], [-3.5, 0.75]], 0.12, GOLD);
  fixed.add(dorsal, dorsal2);
  for (const s of [-1, 1]) {
    const pelvic = slab([[-1.7, 0], [-2.8, -0.85], [-3.05, -0.8], [-2.55, 0]], 0.1, GOLD);
    pelvic.position.set(0, -0.85, s * 0.6); pelvic.rotation.x = s * 0.7; fixed.add(pelvic);
    // angry brow over each cockpit
    const brow = B(0.95, 0.13, 0.2, GOLD, 3.32, 1.0, s * 0.6); brow.rotation.z = 0.32; brow.rotation.x = -s * 0.5; fixed.add(brow);
    // engine pods on the flanks
    fixed.add(along(P(0.42, 0.34, 1.7, STEEL, -2.9, 0.15, s * 1.02, 8)), along(P(0.46, 0.46, 0.16, GOLD, -2.1, 0.15, s * 1.02, 8)), along(P(0.3, 0.4, 0.3, DARK, -3.85, 0.15, s * 1.02, 8)));
    fixed.add(B(0.9, 0.3, 0.3, STEEL, -2.8, 0.15, s * 0.75));
  }
  // lift jets under the belly, and the lamp under the chin
  for (const x of [1.75, -2.35]) fixed.add(P(0.36, 0.28, 0.4, DARK, x, -1.2 - (x < 0 ? -0.12 : 0.1), 0, 8), P(0.4, 0.4, 0.1, GOLD, x, -1.02 - (x < 0 ? -0.12 : 0.1), 0, 8));
  fixed.add(Ball(0.2, DARK, 2.2, -1.22, 0));
  // upper teeth, along the edge of the snout
  for (const x of [2.75, 3.05, 3.35, 3.65, 3.95, 4.2]) for (const s of [-1, 1]) {
    const r = radius(x), z = 0.8 * SQUASH * r, y = -0.6 * under(x) * r;
    fixed.add(P(0.085, 0.0, 0.3, 0xffffff, x, y - 0.12, s * z, 4));
  }
  seal(fixed);

  // glowing bits that stay put
  const lampMat = glowMat(0xfff2c0);
  body.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lampMat), 2.2, -1.36, 0));
  const bayGlow = at(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.02, 0.86), glowMat(0xff5a2a)), 0, -1.36, 0);
  body.add(bayGlow);

  // the inside of the mouth: hidden by the jaw until it drops
  // it fans open with the jaw, so nothing shows while the mouth is shut
  const maw = new THREE.Group(); maw.position.set(2.35, -0.5, 0); body.add(maw);
  const mawMat = glowMat(0x4a0c12);
  const wedge = slab([[0, 0.08], [1.85, 0.22], [1.62, -1.02]], 0.9, 0); wedge.material = mawMat; maw.add(wedge);
  for (const z of [-0.46, 0.46]) for (let i = 0; i < 3; i++) maw.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), M(0x15151c, true)), 0.95 + i * 0.22, -0.22 - i * 0.2, z));

  // ---- jaw: a gold scoop hinged at the back of the mouth
  const jaw = new THREE.Group(); jaw.position.set(2.35, -0.5, 0); body.add(jaw);
  {
    const jr = [[0.78, 0], [0.75, 0.45], [0.62, 1.0], [0.44, 1.5], [0.2, 1.82], [0, 1.9]], JW = 1.32;
    const jg = new THREE.LatheGeometry(jr.map(([r, t]) => new THREE.Vector2(r, t)), 8, 0, Math.PI);
    jg.rotateZ(-Math.PI / 2);
    const jp = jg.attributes.position; for (let i = 0; i < jp.count; i++) jp.setZ(i, jp.getZ(i) * JW);
    jg.computeVertexNormals();
    const scoop = new THREE.Mesh(jg, M(GOLD));
    const floor = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([...jr.map(([r, t]) => new THREE.Vector2(t, r * JW)), ...jr.slice().reverse().map(([r, t]) => new THREE.Vector2(t, -r * JW))])), M(0x5a1018));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.01;
    jaw.add(scoop, floor, B(0.5, 0.5, 1.5, GOLD, -0.1, -0.3, 0));
    for (const [r, t] of [[0.74, 0.5], [0.66, 0.85], [0.56, 1.2], [0.42, 1.5], [0.24, 1.75]]) for (const s of [-1, 1]) jaw.add(P(0.0, 0.08, 0.28, 0xffffff, t, 0.12, s * (r * JW - 0.07), 4));
    seal(jaw);
  }

  // ---- side fins, with a missile pod slung under each
  const fins = [], pods = [];
  for (const s of [-1, 1]) {
    const fin = new THREE.Group(); fin.position.set(1.0, -0.4, s * 0.8); body.add(fin);
    const wing = slab([[1.0, 0], [-1.5, s * 2.5], [-2.3, s * 2.5], [-0.9, 0]], 0.14, WHT);
    const edge = slab([[1.05, 0], [-1.5, s * 2.55], [-1.78, s * 2.55], [0.62, 0]], 0.19, GOLD);
    const tip = slab([[-1.2, s * 2.2], [-1.5, s * 2.55], [-2.34, s * 2.55], [-2.15, s * 2.2]], 0.18, GOLD);
    for (const m of [wing, edge, tip]) { m.rotation.x = Math.PI / 2; fin.add(m); }
    // missile pod
    fin.add(B(0.7, 0.34, 0.14, STEEL, -0.45, -0.22, s * 1.3), along(P(0.3, 0.3, 1.5, DARK, -0.45, -0.62, s * 1.3, 8)), along(P(0.33, 0.33, 0.14, GOLD, 0.1, -0.62, s * 1.3, 8)), along(P(0.33, 0.33, 0.1, GOLD, -1.0, -0.62, s * 1.3, 8)));
    for (const [dy, dz] of [[0.13, 0], [-0.08, 0.12], [-0.08, -0.12]]) fin.add(along(P(0.0, 0.09, 0.22, RED, 0.4, -0.62 + dy, s * 1.3 + dz, 6)));
    seal(fin);
    const mark = new THREE.Object3D(); mark.position.set(0.5, -0.62, s * 1.3); fin.add(mark); pods.push(mark);
    fin.userData.s = s; fins.push(fin);
  }

  // ---- tail fin, on a pivot so it can sweep
  const tail = new THREE.Group(); tail.position.set(-4.7, 0, 0); body.add(tail);
  tail.add(slab([[0.3, 0.26], [-0.95, 2.25], [-1.45, 2.3], [-0.8, 0], [-1.1, -1.5], [-0.75, -1.55], [0.3, -0.26]], 0.16, GOLD));
  seal(tail);

  // ---- red glass cockpits where the eyes would be; each lid lifts
  const lids = [];
  const glass = new THREE.MeshLambertMaterial({ color: 0xff2a3a, emissive: 0x9a0a16 });
  for (const s of [-1, 1]) {
    const lid = new THREE.Group(); lid.position.set(3.25, 0.92, s * 0.72); body.add(lid);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 7), glass); dome.scale.set(1.05, 1, 0.5); dome.position.set(0, -0.5, s * 0.2); dome.rotation.x = -s * 0.3;
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), M(0xffe0e0, true)); shine.scale.set(1.8, 0.7, 0.4); shine.position.set(0.14, -0.32, s * 0.42);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.075, 5, 14), M(GOLD)); rim.scale.set(1.05, 1, 0.6); rim.position.set(0, -0.5, s * 0.2); rim.rotation.x = -s * 0.3;
    lid.add(dome, shine, rim);
    lid.userData.s = s; lids.push(lid);
  }

  // ---- belly bay doors
  const doors = [];
  for (const s of [-1, 1]) {
    const d = new THREE.Group(); d.position.set(0, -1.34, s * 0.5); body.add(d);
    d.add(B(2.0, 0.07, 0.5, STEEL, 0, -0.03, -s * 0.25), B(2.0, 0.09, 0.07, GOLD, 0, -0.03, -s * 0.03));
    seal(d); d.userData.s = s; doors.push(d);
  }

  // ---- flames: engines at the back, lift jets underneath
  const flames = [];
  const fl = (color, len, r, x, y, z, down) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, len, 8, 1, true), glowMat(color, 0.9));
    m.geometry.translate(0, len / 2, 0);                             // the wide end sits at the nozzle, the point trails away
    m.position.set(x, y, z); if (!down) m.rotation.z = Math.PI / 2; else m.rotation.z = Math.PI;
    m.material.blending = THREE.AdditiveBlending; m.material.depthWrite = false; m.material.side = THREE.DoubleSide;
    body.add(m); flames.push({ m, down });
    return m;
  };
  for (const s of [-1, 1]) { fl(0xff8a1a, 1.6, 0.3, -4.0, 0.15, s * 1.02, false); fl(0xfff2a0, 0.9, 0.17, -4.0, 0.15, s * 1.02, false); }
  for (const x of [1.75, -2.35]) { const y = -1.4 - (x < 0 ? -0.12 : 0.1); fl(0x5ac8ff, 1.5, 0.3, x, y, 0, true); fl(0xdff4ff, 0.8, 0.16, x, y, 0, true); }

  // ---- places the game needs to find: mouth, bay, cockpits, engines
  const marks = { mouth: [3.9, -0.95, 0], bay: [0, -1.5, 0], lamp: [2.2, -1.4, 0], top: [-0.5, 1.5, 0], engineA: [-3.6, 0.3, 1.0], engineB: [-3.6, 0.3, -1.0], seatA: [3.25, 0.45, 1.0], seatB: [3.25, 0.45, -1.0], nose: [4.8, 0, 0], podA: null, podB: null };
  for (const k in marks) if (marks[k]) { const o = new THREE.Object3D(); o.position.set(...marks[k]); body.add(o); marks[k] = o; }
  marks.podA = pods[0]; marks.podB = pods[1];

  // ---- searchlight beam and the pool it throws, kept outside the robot so they can point anywhere
  const beamGeo = new THREE.CylinderGeometry(0.12, 1.5, 1, 12, 1, true); beamGeo.translate(0, -0.5, 0);
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.renderOrder = 4;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  pool.rotation.x = -Math.PI / 2; pool.renderOrder = 2;
  // shadow on the ground under it
  const sh = new THREE.Shape();
  sh.moveTo(5, 0); sh.quadraticCurveTo(3, 1.25, 1.2, 1.25); sh.lineTo(-0.9, 3.3); sh.lineTo(-1.6, 3.3); sh.lineTo(-0.6, 1.2); sh.quadraticCurveTo(-3, 0.9, -4.6, 0.3);
  sh.lineTo(-5.9, 1.1); sh.lineTo(-5.5, 0); sh.lineTo(-5.9, -1.1); sh.lineTo(-4.6, -0.3); sh.quadraticCurveTo(-3, -0.9, -0.6, -1.2); sh.lineTo(-1.6, -3.3); sh.lineTo(-0.9, -3.3); sh.lineTo(1.2, -1.25); sh.quadraticCurveTo(3, -1.25, 5, 0);
  const shadow = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, fog: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 2;

  const v = new THREE.Vector3(), d = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
  const R = {
    root, beam, pool, shadow,
    // what the game asks for; the robot eases towards these
    jaw: 0, canopy: 0, bay: 0, thrust: 1, heat: 0, spot: 0, sway: 1, aim: [0, 0, 0], floor: 0.17,
    cur: { jaw: 0, canopy: 0, bay: 0, thrust: 1, heat: 0, spot: 0 },
    at(name, out = new THREE.Vector3()) { root.updateMatrixWorld(true); return marks[name].getWorldPosition(out); },
    burn() { hullMat.map = hullMat.emissiveMap = hullTex(true); hullMat.emissiveIntensity = 0.16; hullMat.needsUpdate = true; },
    update(t, dt) {
      const c = R.cur, e = (k, sp) => { c[k] += (R[k] - c[k]) * Math.min(1, dt * sp); };
      e('jaw', 7); e('canopy', 6); e('bay', 6); e('thrust', 5); e('heat', 4); e('spot', 4);
      jaw.rotation.z = -0.58 * c.jaw - Math.sin(t * 2.3) * 0.015 * R.sway;
      maw.scale.y = Math.max(0.02, c.jaw); maw.visible = c.jaw > 0.04;
      for (const l of lids) l.rotation.x = -l.userData.s * 1.25 * c.canopy;
      for (const dr of doors) dr.rotation.x = -dr.userData.s * 1.35 * c.bay;
      bayGlow.visible = c.bay > 0.05;
      for (const f of fins) f.rotation.x = f.userData.s * (0.2 + Math.sin(t * 1.6) * 0.05 * R.sway);
      tail.rotation.y = Math.sin(t * 2.1) * 0.22 * R.sway;
      mawMat.color.setRGB(0.29 + 0.71 * c.heat, 0.05 + 0.42 * c.heat, 0.07 + 0.08 * c.heat);
      glass.emissive.setRGB(0.6 + 0.3 * c.heat + 0.08 * Math.sin(t * 5), 0.04, 0.09);
      for (const f of flames) {
        const k = c.thrust * (0.75 + Math.random() * 0.5);
        f.m.visible = c.thrust > 0.04; f.m.scale.set(0.8 + 0.3 * c.thrust, k, 0.8 + 0.3 * c.thrust);
      }
      // searchlight
      const on = c.spot;
      beam.visible = pool.visible = on > 0.02;
      lampMat.color.setRGB(0.25 + 0.75 * on, 0.24 + 0.71 * on, 0.2 + 0.55 * on);
      if (beam.visible) {
        R.at('lamp', v); d.set(R.aim[0], R.aim[1], R.aim[2]).sub(v);
        const len = d.length(); d.normalize();
        beam.position.copy(v); beam.quaternion.setFromUnitVectors(DOWN, d); beam.scale.set(1, len, 1);
        beam.material.opacity = 0.13 * on; pool.material.opacity = 0.22 * on;
        pool.position.set(R.aim[0], R.aim[1] + 0.03, R.aim[2]);
      }
      // shadow straight underneath, fainter the higher it flies
      const h = Math.max(0, root.position.y);
      shadow.position.set(root.position.x, R.floor, root.position.z); shadow.rotation.z = root.rotation.y;
      shadow.material.opacity = Math.max(0, 0.34 - h * 0.035); shadow.scale.setScalar(SIZE * (1 + h * 0.03));
      shadow.visible = shadow.material.opacity > 0.01;
    },
  };
  return R;
}
