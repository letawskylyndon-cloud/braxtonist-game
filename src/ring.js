// The versus arena: a rooftop ring at night, high over Beachside City. One screen wide, with two glass platforms
// hanging over it that fighters can jump up to. It hands back the same kind of world object the stages do.
import * as THREE from 'three';
import { B, Ball, P } from './models.js';
import { rand, mkTex, speckle, pool } from './kit.js';

const PINK = 0xff3df2, CYAN = 0x35e0ff, IRON = 0x23232c, AMBER = 0xffb020;
const BLOCK = new THREE.BoxGeometry(1, 1, 1);
const see = (color, opacity, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, ...extra });

// the roof: dark tiles with the ring painted on them
const roofTex = () => mkTex('ring-roof', 256, 128, (g, w, h) => {
  speckle(g, w, h, '#3a3d4c', 1400);
  g.fillStyle = 'rgba(0,0,0,.22)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 1, h); for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 1);
  g.strokeStyle = '#ff3df2'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
  g.strokeStyle = '#35e0ff'; g.lineWidth = 2; g.beginPath(); g.ellipse(w / 2, h / 2, 34, 30, 0, 0, 7); g.stroke();
  g.fillStyle = '#35e0ff'; g.fillRect(w / 2 - 1, 8, 2, h - 16);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.font = 'bold 18px monospace'; g.textAlign = 'center'; g.fillText('VS', w / 2, h / 2 + 6);
});
// a tower block seen from above and behind: rows of windows, some lit
const blockTex = (i) => mkTex('ring-block-' + i, 64, 128, (g, w, h) => {
  g.fillStyle = ['#1a1c2c', '#20182c', '#161e2a', '#1c2030'][i % 4]; g.fillRect(0, 0, w, h);
  const lit = ['#ffd27a', '#9fe0ff', '#ff9ad0', '#fff2c0'];
  for (let y = 6; y < h - 6; y += 10) for (let x = 5; x < w - 6; x += 9) { g.fillStyle = Math.random() < 0.42 ? lit[(Math.random() * lit.length) | 0] : '#0b0c14'; g.fillRect(x, y, 5, 6); }
});
// the streets far below: a grid of lamp light
const streetTex = () => mkTex('ring-streets', 128, 128, (g, w, h) => {
  g.fillStyle = '#0a0c18'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 32) { g.fillStyle = 'rgba(255,190,90,.5)'; g.fillRect(i, 0, 3, h); g.fillRect(0, i, w, 3); }
  for (let i = 0; i < 90; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,220,150,.7)' : 'rgba(120,220,255,.6)'; g.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, 2, 2); }
});
function signTex() {
  return mkTex('ring-sign', 256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = 'bold 44px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff3df2'; g.shadowBlur = 12; g.fillStyle = '#ffd0fb'; g.fillText('VERSUS', w / 2, h / 2 + 2);
  });
}

export function buildRing(scene) {
  const cx = 20, zMin = -2.6, zMax = 2.8, TOP = 1.9;
  const W = {
    length: 40, cx, zMin, zMax, zMaxAt: () => zMax, arenas: [], breakables: [], lights: [], anim: [], sunOff: [-5, 12, 6], camX: cx, heroX: cx, fx: null,
    // where fighters can stand above the roof: the middle of the top face, its height, and half its width and depth
    platforms: [{ x: cx - 3.7, y: TOP, z: 0.1, hw: 1.75, hd: 1.45, color: PINK }, { x: cx + 3.7, y: TOP, z: 0.1, hw: 1.75, hd: 1.45, color: CYAN }],
  };
  scene.background = new THREE.Color(0x0b1030);
  scene.fog = new THREE.Fog(0x0b1030, 30, 120);
  scene.add(new THREE.AmbientLight(0xb8c4ff, 1.5));
  const moon = new THREE.DirectionalLight(0xdfe8ff, 1.5); moon.position.set(...W.sunOff); scene.add(moon);
  const fill = new THREE.DirectionalLight(0xff9ad8, 0.6); fill.position.set(6, 5, 9); scene.add(fill);

  // ---- the roof itself
  const rt = roofTex();
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(16, 7.4), new THREE.MeshLambertMaterial({ map: rt }));
  roof.rotation.x = -Math.PI / 2; roof.position.set(cx, 0, 0.1); roof.receiveShadow = true; scene.add(roof);
  scene.add(B(17, 3, 8.4, 0x2a2c3a, cx, -1.52, 0.1));                                             // the building under it
  scene.add(B(17, 0.5, 0.3, 0x4a4d60, cx, 0.25, -3.75), B(17, 0.08, 0.34, PINK, cx, 0.53, -3.75, true));     // back parapet with a neon cap
  scene.add(B(17, 0.22, 0.3, 0x4a4d60, cx, 0.11, 3.95));                                          // low kerb at the front
  // corner posts and ropes at each end: the edge of the ring
  for (const s of [-1, 1]) {
    const x = cx + s * 7.35, col = s < 0 ? PINK : CYAN;
    for (const z of [-3.2, 3.4]) scene.add(P(0.09, 0.11, 1.5, IRON, x, 0.75, z, 6), Ball(0.13, col, x, 1.55, z, true));
    for (const y of [0.6, 1.0, 1.4]) scene.add(B(0.05, 0.05, 6.6, col, x, y, 0.1, true));
    pool(scene, x - s * 0.5, 0.03, 0.1, 1.1, 3.6, col, 0.22);
    W.lights.push({ x: x - s * 0.6, y: 1.6, z: 0.4, color: col, power: 0.5 });
  }
  // things that live on a roof, behind the ring
  const tank = new THREE.Group();
  tank.add(P(0.9, 0.9, 1.5, 0x6b4a2a, 0, 1.75, 0, 8), P(0.2, 0.95, 0.5, 0x4a3320, 0, 2.75, 0, 8));
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) tank.add(B(0.1, 1.0, 0.1, IRON, x, 0.5, z));
  tank.position.set(cx - 6.2, 0, -5.4); scene.add(tank);
  for (const [x, z] of [[cx + 5.6, -5.2], [cx + 3.2, -5.5]]) scene.add(B(1.4, 0.8, 1.0, 0x8a8f9a, x, 0.4, z), B(1.0, 0.1, 0.7, 0x2a2d38, x, 0.82, z), B(0.1, 0.1, 0.1, 0x7dff6b, x + 0.6, 0.6, z + 0.51, true));
  scene.add(B(17, 0.1, 3, 0x2e3040, cx, -0.05, -5.3));                                            // the roof carries on behind the parapet
  // the sign over the back of the ring
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshBasicMaterial({ map: signTex(), transparent: true, fog: false }));
  sign.position.set(cx, 3.5, -4.4); scene.add(sign);
  scene.add(B(5.6, 0.07, 0.07, PINK, cx, 4.22, -4.42, true), B(5.6, 0.07, 0.07, PINK, cx, 2.78, -4.42, true), B(0.1, 2.8, 0.1, IRON, cx - 2.7, 1.4, -4.5), B(0.1, 2.8, 0.1, IRON, cx + 2.7, 1.4, -4.5));
  W.lights.push({ x: cx, y: 3.0, z: -3.0, color: PINK, power: 0.7 });
  // a string of lamps sagging across the back
  const bulbs = [];
  for (let i = 0; i <= 16; i++) {
    const k = i / 16, x = cx - 7.2 + k * 14.4, y = 3.3 - Math.sin(k * Math.PI) * 0.7;
    const b = Ball(0.08, i % 2 ? AMBER : 0xfff2c0, x, y, -3.7, true); scene.add(b); bulbs.push(b);
  }
  for (const s of [-1, 1]) scene.add(B(0.08, 3.4, 0.08, IRON, cx + s * 7.25, 1.7, -3.75));

  // ---- the two platforms: a slab of glass in a neon frame, held up by a hover pod at each end
  const rims = [];
  for (const pl of W.platforms) {
    const g = new THREE.Group(), w = pl.hw * 2, d = pl.hd * 2, th = 0.12;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, th, d), see(pl.color, 0.24)); slab.position.y = -th / 2; slab.renderOrder = 2; g.add(slab);
    const rim = new THREE.MeshBasicMaterial({ color: pl.color }); rims.push(rim);
    for (const z of [-pl.hd, pl.hd]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.09, 0.09), rim); m.position.set(0, -0.03, z); g.add(m); }
    for (const x of [-pl.hw, pl.hw]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, d + 0.1), rim); m.position.set(x, -0.03, 0); g.add(m); }
    for (const x of [-pl.hw + 0.3, pl.hw - 0.3]) g.add(B(0.4, 0.16, d * 0.5, IRON, x, -th - 0.08, 0), B(0.22, 0.05, d * 0.4, 0xeaffff, x, -th - 0.18, 0, true));
    g.position.set(pl.x, pl.y, pl.z); scene.add(g);
    pl.mesh = g;
    pl.glow = pool(scene, pl.x, 0.035, pl.z, pl.hw * 1.15, pl.hd * 1.15, pl.color, 0.3);       // light on the roof right under it: shows where it hangs
    W.lights.push({ x: pl.x, y: pl.y - 0.5, z: pl.z + 0.4, color: pl.color, power: 0.6 });
  }

  // ---- the city below and the sea beyond it
  const st = streetTex(); st.repeat.set(9, 5);
  const streets = new THREE.Mesh(new THREE.PlaneGeometry(150, 60), new THREE.MeshBasicMaterial({ map: st })); streets.rotation.x = -Math.PI / 2; streets.position.set(cx, -15, -32); scene.add(streets);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), new THREE.MeshBasicMaterial({ color: 0x0d2c52 })); sea.rotation.x = -Math.PI / 2; sea.position.set(cx, -15.2, -160); scene.add(sea);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(9, 150), see(0xcfe4ff, 0.3, { blending: THREE.AdditiveBlending, fog: false })); path.rotation.x = -Math.PI / 2; path.position.set(cx + 6, -15.1, -140); scene.add(path);      // moonlight on the water
  let n = 0;
  for (let x = cx - 34; x <= cx + 34; x += rand(4.2, 6.4)) {
    for (const z of [-9 - rand(0, 3), -18 - rand(0, 5), -30 - rand(0, 8)]) {
      const w = rand(3.2, 5), d = rand(3, 5), top = z > -13 ? rand(-9, -2.5) : rand(-11, 1.5), h = top + 15;
      const t = blockTex(n++ % 6); t.repeat.set(Math.max(1, Math.round(w / 2.4)), Math.max(1, Math.round(h / 5)));
      const m = new THREE.Mesh(BLOCK, new THREE.MeshBasicMaterial({ map: t }));
      m.scale.set(w, h, d); m.position.set(x + rand(-0.6, 0.6), top - h / 2, z); scene.add(m);
      scene.add(B(w, 0.06, d, 0x23263a, m.position.x, top + 0.03, z));              // its flat roof
      if (Math.random() < 0.35) scene.add(B(0.08, 1.2, 0.08, IRON, m.position.x, top + 0.6, z), Ball(0.09, 0xff2a2a, m.position.x, top + 1.25, z, true));       // a mast with a red lamp
    }
  }

  let clock = 0;
  W.update = (dt) => {
    clock += dt;
    rims.forEach((m, i) => m.color.setHex(i ? CYAN : PINK).multiplyScalar(0.8 + 0.2 * Math.sin(clock * 3 + i * 2)));
    W.platforms.forEach((pl, i) => { pl.glow.material.opacity = 0.26 + 0.06 * Math.sin(clock * 3 + i * 2); });
    bulbs.forEach((b, i) => { b.visible = Math.sin(clock * 2 + i * 1.7) > -0.85; });
    sign.material.opacity = Math.sin(clock * 23) > 0.96 ? 0.55 : 1;
  };
  return W;
}
