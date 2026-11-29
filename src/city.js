// Neon Retro City (stage 1) built to the full standard, plus its daytime version used by Beachside City (stage 5).
// Three layers of depth: skyline seen down the alleys, storefronts with animated neon, and foreground lamp posts.
import * as THREE from 'three';
import { B, Ball, M, P } from './models.js';
import { rand, pick, mkTex, speckle, plane, sun } from './kit.js';

const SHOPS = [
  { name: 'ARCADE', neon: '#ff3df2' }, { name: 'DINER', neon: '#35e0ff' }, { name: 'PAWN', neon: '#ffe14a' }, { name: 'RAMEN', neon: '#ff6a3d' },
  { name: 'VIDEO', neon: '#7dff6b' }, { name: 'RECORDS', neon: '#b06aff' }, { name: 'PIZZA', neon: '#ff4a4a' }, { name: 'COMICS', neon: '#35e0ff' },
  { name: '24H', neon: '#ffe14a' }, { name: 'LASER TAG', neon: '#ff3df2' },
];
const ROBBED = { name: 'ELECTRO MART', neon: '#35e0ff', robbed: true };
const hex = (css) => parseInt(css.slice(1), 16);

// ---------------------------------------------------------------- textures
function roadTex(night) {
  return mkTex('city-road-' + night, 128, 128, (g, w, h) => {
    speckle(g, w, h, night ? '#262631' : '#5a5d66', 900);
    for (let i = 0; i < 7; i++) {                      // wet patches and worn tarmac
      g.fillStyle = night ? 'rgba(8,8,24,.4)' : 'rgba(0,0,0,.1)';
      g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(8, 22), rand(4, 9), 0, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1;
    for (let i = 0; i < 4; i++) { let x = rand(0, w), y = rand(0, h); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += rand(-9, 9); y += rand(-7, 7); g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = night ? '#b89a2e' : '#e8e8e8'; g.fillRect(14, 60, 60, 5);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(30, 61, 9, 2); g.fillRect(52, 62, 12, 2);
  });
}

function paveTex(night) {
  return mkTex('city-pave-' + night, 64, 64, (g, w, h) => {
    speckle(g, w, h, night ? '#4a465a' : '#b9b6aa', 300);
    g.fillStyle = 'rgba(0,0,0,.35)';
    for (let i = 0; i < 64; i += 16) { g.fillRect(0, i, 64, 1); g.fillRect(i + ((i / 16) % 2) * 8, i, 1, 16); g.fillRect(i + 32 - ((i / 16) % 2) * 8, i, 1, 16); }
    g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 64; i += 16) g.fillRect(0, i + 1, 64, 1);
  });
}

function skyTex(night) {
  return mkTex('city-sky-' + night, 256, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    if (night) { gr.addColorStop(0, '#120a26'); gr.addColorStop(0.7, '#3a1848'); gr.addColorStop(1, '#7a2a5a'); }
    else { gr.addColorStop(0, '#6fb8e0'); gr.addColorStop(1, '#cfe9f2'); }
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w;) {
      const bw = 8 + ((Math.random() * 16) | 0), bh = 18 + ((Math.random() * 40) | 0);
      g.fillStyle = night ? pick(['#0c0a1c', '#141028', '#0a0816']) : pick(['#8fa3b5', '#a3b4c2', '#7d93a8']);
      g.fillRect(x, h - bh, bw, bh);
      for (let yy = h - bh + 3; yy < h - 2; yy += 4) for (let xx = x + 2; xx < x + bw - 2; xx += 3) {
        if (Math.random() < (night ? 0.35 : 0.5)) { g.fillStyle = night ? pick(['#ffd98a', '#9fe0ff', '#ff8ae0']) : '#5d7f9c'; g.fillRect(xx, yy, 1, 2); }
      }
      x += bw + ((Math.random() * 3) | 0);
    }
  });
}

function facadeTex(shop, night, v) {
  return mkTex(`city-shop-${shop.name}-${night}-${v}`, 128, 128, (g) => {
    const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const wall = night ? ['#2c2440', '#22304a', '#3a2434', '#28284a'][v % 4] : ['#c9b79a', '#a9b8c4', '#d8a58a', '#b7c9a4'][v % 4];
    speckle(g, 128, 128, wall, 500);
    g.fillStyle = 'rgba(0,0,0,.22)';
    for (let y = 0; y < 62; y += 5) { g.fillRect(0, y, 128, 1); for (let x = (y % 10) * 1.3; x < 128; x += 13) g.fillRect(x | 0, y, 1, 5); }
    // upper windows
    for (let i = 0; i < 4; i++) {
      const x = 8 + i * 30, lit = Math.random() < 0.6;
      R(night ? '#0a0a14' : '#3b4a57', x - 2, 14, 24, 38);
      if (night) R(lit ? pick(['#ffd98a', '#9fe0ff', '#ffb0e6']) : '#10101e', x, 16, 20, 34);
      else R(lit ? '#7fb0d2' : '#4a6a86', x, 16, 20, 34);
      if (lit && night) { R('rgba(0,0,0,.35)', x, 16, 20, 9); R('rgba(0,0,0,.6)', x + 5 + ((Math.random() * 8) | 0), 34, 5, 16); }
      R('rgba(255,255,255,.18)', x, 16, 20, 1); R(night ? '#0a0a14' : '#3b4a57', x + 9, 16, 2, 34); R(night ? '#3a3350' : '#e6dfd0', x - 3, 52, 26, 3);
    }
    // fascia and ground floor
    R(night ? '#0c0c16' : '#3b4a57', 0, 60, 128, 8);
    R(night ? '#15151f' : '#6a7480', 0, 68, 128, 60);
    const n = shop.neon;
    // shop window with a lit interior
    R('#05050a', 4, 76, 82, 44);
    const gr = g.createLinearGradient(0, 78, 0, 118);
    if (night) { gr.addColorStop(0, '#fff2c8'); gr.addColorStop(0.5, n); gr.addColorStop(1, '#2a2038'); } else { gr.addColorStop(0, '#9fc6e0'); gr.addColorStop(1, '#5d7f9c'); }
    R(gr, 6, 78, 78, 40);
    for (let i = 0; i < 7; i++) R('rgba(10,8,20,.75)', 8 + i * 11, 98 + ((Math.random() * 8) | 0), 7, 20);      // goods on display
    R('rgba(10,8,20,.6)', 6, 96, 78, 2); R('rgba(255,255,255,.25)', 6, 78, 78, 1); R('#05050a', 44, 78, 2, 40);
    if (shop.robbed) {                                  // smashed window
      g.fillStyle = '#04040a'; g.beginPath();
      for (const [x, y] of [[14, 84], [30, 80], [40, 90], [58, 82], [72, 94], [62, 104], [70, 114], [48, 110], [36, 116], [24, 106], [10, 110], [18, 96]]) g.lineTo(x, y);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(220,240,255,.8)'; g.lineWidth = 1;
      for (const [x, y] of [[4, 78], [84, 78], [84, 118], [4, 118], [44, 76]]) { g.beginPath(); g.moveTo(40, 98); g.lineTo(x, y); g.stroke(); }
    }
    // door
    R('#05050a', 92, 74, 30, 54); R(night ? '#2a2038' : '#55606a', 94, 76, 26, 52);
    R(night ? n : '#9fc6e0', 98, 80, 18, 26); R('rgba(0,0,0,.45)', 98, 80, 18, 26); R(night ? '#fff2c8' : '#cfe9f2', 100, 82, 14, 8);
    R('#c9b037', 114, 108, 3, 5); R('rgba(0,0,0,.4)', 0, 122, 128, 6);
    // posters and grime
    R(pick(['#c0392b', '#2b6cb0', '#d4a017']), 86, 100, 5, 9); R('rgba(0,0,0,.25)', 0, 68, 128, 2);
  });
}

function signTex(text, neon) {
  return mkTex('city-sign-' + text + neon, 128, 32, (g) => {
    g.clearRect(0, 0, 128, 32);
    g.font = `bold ${text.length > 8 ? 17 : 22}px "Courier New", monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = neon; g.shadowBlur = 7; g.fillStyle = neon;
    g.fillText(text, 64, 17); g.fillText(text, 64, 17);
    g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(text, 64, 17);
    g.strokeStyle = neon; g.lineWidth = 2; g.strokeRect(2, 2, 124, 28);
  });
}

let poolTex = null;
// soft additive light on a surface: lamp pools, neon spill and wet-road reflections
function pool(scene, x, y, z, rx, rz, color, opacity, upright = false) {
  if (!poolTex) {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, '#777'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    poolTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), new THREE.MeshBasicMaterial({ map: poolTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  if (!upright) m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.renderOrder = 1;
  scene.add(m);
  return m;
}

// ---------------------------------------------------------------- vehicles
// The enemy spawner: a gang van parked in an alley with its back doors open toward the street.
export function makeVan(scene, x, W) {
  const g = new THREE.Group();
  const body = 0x2b2636, dark = 0x15131c;
  g.add(B(2.2, 1.9, 3.4, body, 0, 1.3, -1.9));
  g.add(B(2.24, 0.5, 3.44, dark, 0, 0.55, -1.9));
  g.add(B(1.9, 1.55, 0.2, 0x030305, 0, 1.3, -0.24, true));                 // dark inside
  g.add(B(2.3, 0.12, 0.3, 0x8a8f96, 0, 0.38, -0.1));                       // bumper
  for (const s of [-1, 1]) {
    const door = B(0.07, 1.6, 1.0, body, s * 1.34, 1.3, 0.2); door.rotation.y = s * 0.55; g.add(door);
    g.add(B(0.2, 0.26, 0.08, 0xff2a2a, s * 0.95, 0.75, -0.16, true));      // tail lights
    g.add(P(0.36, 0.36, 0.26, 0x101014, s * 1.05, 0.36, -0.9, 8).rotateZ(Math.PI / 2));
    g.add(B(0.06, 0.5, 1.6, W.signColor, s * 1.11, 1.5, -1.9, true));      // gang stripe
  }
  g.add(B(1.2, 0.14, 0.5, W.signColor, 0, 2.33, -0.5, true));
  g.traverse((o) => { if (o.isMesh && o.material.isMeshLambertMaterial) o.castShadow = true; });
  g.position.set(x, 0, -4.55);
  scene.add(g);
  if (W.night) { pool(scene, x, 0.03, -3.2, 1.6, 1.4, 0xff2a2a, 0.35); W.lights.push({ x, y: 1.2, z: -3.9, color: 0xff3030, power: 0.7 }); }
}

// Motorbike with a rider. Faces +X. The rider is removed when the bike stops and the biker jumps off.
export function makeBike(color = 0x8a1c1c) {
  const g = new THREE.Group();
  for (const x of [-0.62, 0.62]) { g.add(P(0.34, 0.34, 0.14, 0x101014, x, 0.34, 0, 8).rotateX(Math.PI / 2)); g.add(P(0.14, 0.14, 0.16, 0x9aa0a8, x, 0.34, 0, 8).rotateX(Math.PI / 2)); }
  g.add(B(1.05, 0.16, 0.16, 0x2a2a30, 0, 0.55, 0));
  g.add(B(0.52, 0.26, 0.3, color, 0.12, 0.8, 0));
  g.add(B(0.5, 0.1, 0.26, 0x15151a, -0.36, 0.8, 0));
  const fork = B(0.08, 0.7, 0.08, 0x9aa0a8, 0.56, 0.68, 0); fork.rotation.z = -0.4; g.add(fork);
  g.add(B(0.06, 0.06, 0.62, 0x9aa0a8, 0.46, 1.04, 0));
  g.add(B(0.1, 0.16, 0.16, 0xfff2a8, 0.74, 0.88, 0, true));
  g.add(P(0.05, 0.06, 0.7, 0x9aa0a8, -0.4, 0.4, 0.15, 8).rotateZ(Math.PI / 2));
  g.add(B(0.08, 0.1, 0.1, 0xff2a2a, -0.72, 0.72, 0, true));
  const rider = new THREE.Group();
  rider.name = 'rider';
  const torso = B(0.3, 0.55, 0.42, 0x1c1c22, -0.22, 1.22, 0); torso.rotation.z = -0.35; rider.add(torso);
  rider.add(Ball(0.21, 0x16161a, 0.0, 1.6, 0));
  rider.add(B(0.06, 0.08, 0.3, 0xff5533, 0.19, 1.6, 0, true));
  for (const z of [-0.24, 0.24]) { const arm = B(0.52, 0.1, 0.1, 0x1c1c22, 0.2, 1.22, z); arm.rotation.z = -0.35; rider.add(arm); rider.add(B(0.16, 0.5, 0.14, 0x2c3e66, -0.2, 0.72, z)); }
  g.add(rider);
  g.traverse((o) => { if (o.isMesh && o.material.isMeshLambertMaterial) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- breakables built to the full standard
const dim = (c, k) => { const col = new THREE.Color(c).multiplyScalar(k); return col.getHex(); };

export const CITY_BREAK = {
  car: {
    hp: 8, r: 1.7, back: true,
    build(color) {
      const g = new THREE.Group();
      const body = [B(3.3, 0.5, 1.5, color, 0, 0.62, 0), B(1.0, 0.12, 1.44, color, 1.1, 0.9, 0), B(0.8, 0.12, 1.44, color, -1.25, 0.9, 0), B(1.75, 0.5, 1.36, color, -0.15, 1.12, 0), B(1.6, 0.08, 1.3, dim(color, 0.8), -0.15, 1.41, 0)];
      const glass = B(1.78, 0.32, 1.4, 0x35506e, -0.15, 1.16, 0);
      const lamps = [B(0.06, 0.16, 0.34, 0xfff2a8, 1.66, 0.68, 0.5, true), B(0.06, 0.16, 0.34, 0xfff2a8, 1.66, 0.68, -0.5, true), B(0.06, 0.14, 0.3, 0xff2a2a, -1.66, 0.7, 0.52, true), B(0.06, 0.14, 0.3, 0xff2a2a, -1.66, 0.7, -0.52, true)];
      g.add(...body, glass, ...lamps);
      g.add(B(0.14, 0.2, 1.56, 0x9aa0a8, 1.66, 0.42, 0), B(0.14, 0.2, 1.56, 0x9aa0a8, -1.66, 0.42, 0), B(3.3, 0.16, 1.4, 0x15151a, 0, 0.3, 0));
      for (const x of [-1.05, 1.05]) for (const z of [-0.72, 0.72]) { g.add(P(0.3, 0.3, 0.22, 0x101014, x, 0.3, z, 8).rotateX(Math.PI / 2)); g.add(P(0.14, 0.14, 0.24, 0xb8bcc4, x, 0.3, z, 8).rotateX(Math.PI / 2)); }
      return {
        mesh: g, colors: [color, 0x9aa0a8, 0x35506e],
        // windows shatter at half health, then the body crumples
        half(b, fx) {
          glass.material = M(0x07090d);
          for (const l of lamps) l.material = M(0x3a3a3a);
          for (let i = 0; i < 14; i++) fx.part(b.x + rand(-0.9, 0.7), 1.2, b.z + rand(-0.6, 0.6), 0xbfe6ff, rand(-3, 3), rand(1, 4), rand(-2, 3), 0.09, 0.6, true);
        },
        wreck(b, fx) {
          for (const m of body) m.material = M(dim(color, 0.35));
          g.scale.y = 0.7; g.rotation.z = rand(-0.06, 0.06); g.rotation.x = rand(-0.05, 0.05);
          fx.emit(5, () => { if (Math.random() < 0.3) fx.part(b.x + rand(0.4, 1.4), 0.9, b.z, 0x3a3a40, rand(-0.3, 0.3), rand(1, 2), 0, 0.35, 1.2, false, -0.15); });
          return true;
        },
      };
    },
  },
  hydrant: {
    hp: 2, r: 0.5,
    build() {
      const g = new THREE.Group(), red = 0xd32f2f;
      g.add(P(0.17, 0.2, 0.55, red, 0, 0.3, 0, 8), P(0.22, 0.24, 0.08, red, 0, 0.04, 0, 8), Ball(0.18, red, 0, 0.6, 0), P(0.06, 0.08, 0.1, 0xbdbdbd, 0, 0.8, 0, 8));
      g.add(P(0.08, 0.08, 0.5, 0xbdbdbd, 0, 0.42, 0, 8).rotateX(Math.PI / 2), P(0.1, 0.1, 0.12, 0xbdbdbd, 0.2, 0.42, 0, 8).rotateZ(Math.PI / 2));
      return {
        mesh: g, colors: [red, 0xbdbdbd],
        // the top snaps off and it sprays water for a while
        wreck(b, fx) {
          g.clear(); g.add(P(0.2, 0.24, 0.14, dim(red, 0.7), 0, 0.07, 0, 8));
          fx.ring(b.x, b.z, 0x9fe0ff, 2.2);
          fx.emit(7, () => { for (let i = 0; i < 2; i++) fx.part(b.x, 0.2, b.z, 0xbfe9ff, rand(-0.8, 0.8), rand(7, 10), rand(-0.8, 0.8), 0.11, 1.0, true, 1); });
          return true;
        },
      };
    },
  },
  tree: {
    hp: 4, r: 0.7, back: true,
    build() {
      const g = new THREE.Group();
      const planter = [B(1.0, 0.4, 1.0, 0x6a6a74, 0, 0.2, 0), B(0.86, 0.06, 0.86, 0x3a2a1a, 0, 0.41, 0)];
      const top = [P(0.1, 0.16, 1.7, 0x5a3f24, 0, 1.25, 0, 8), Ball(0.72, 0x23743a, 0, 2.5, 0), Ball(0.55, 0x2e8b3d, 0.45, 2.2, 0.2), Ball(0.5, 0x38a34a, -0.4, 2.3, -0.2), Ball(0.42, 0x38a34a, 0.1, 3.0, 0)];
      g.add(...planter, ...top);
      return {
        mesh: g, colors: [0x2e8b3d, 0x5a3f24, 0x38a34a],
        wreck(b, fx) {
          for (const m of top) g.remove(m);
          g.add(P(0.12, 0.16, 0.3, 0x5a3f24, 0, 0.56, 0, 8));
          for (let i = 0; i < 16; i++) fx.part(b.x + rand(-0.6, 0.6), rand(1.6, 3), b.z + rand(-0.4, 0.4), pick([0x2e8b3d, 0x38a34a]), rand(-2, 2), rand(0, 3), rand(-1, 2), 0.12, 1.1, false, 0.25);
          return true;
        },
      };
    },
  },
  trashcan: {
    hp: 2, r: 0.5,
    build() {
      const g = new THREE.Group(), c = 0x56655c;
      const lid = [P(0.34, 0.34, 0.07, 0x3d4a43, 0, 0.9, 0, 8), B(0.2, 0.06, 0.06, 0x2a332e, 0, 0.96, 0)];
      g.add(P(0.31, 0.26, 0.86, c, 0, 0.43, 0, 8), P(0.325, 0.325, 0.05, 0x3d4a43, 0, 0.7, 0, 8), P(0.3, 0.3, 0.05, 0x3d4a43, 0, 0.3, 0, 8), ...lid);
      return {
        mesh: g, colors: [c, 0x3d4a43, 0xd8d0b0],
        // knocked over, the lid flies off and rubbish spills out
        wreck(b, fx) {
          for (const m of lid) g.remove(m);
          g.rotation.z = Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1); g.position.y = 0.3;
          fx.part(b.x, 1, b.z, 0x3d4a43, rand(-2, 2), 6, rand(-1, 2), 0.5, 0.9);
          for (let i = 0; i < 8; i++) fx.part(b.x, 0.5, b.z, pick([0xd8d0b0, 0x8a5a2e, 0xc0392b, 0xeeeeee]), rand(-3, 3), rand(1, 4), rand(-1, 3), 0.13, 0.9);
          return true;
        },
      };
    },
  },
};

// ---------------------------------------------------------------- the stage
export function buildCity(scene, W, level) {
  const night = !!level.night;
  const L = W.length;
  W.night = night; W.vans = true; W.spawner = makeVan;
  const sky = night ? 0x160d2a : 0x9fd3e8;
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(sky, 30, 70);
  scene.add(new THREE.AmbientLight(night ? 0xb4a8ff : 0xfff0e0, night ? 1.6 : 1.7));
  sun(scene, W, night ? 0xc8b4ff : 0xfff4d6, night ? 1.7 : 2.1, -6, 12, 2.5);
  W.doorColor = night ? 0x3a1c4a : 0x55606a; W.signColor = night ? 0xb06aff : 0xff3355;

  const boss = W.arenas.find((a) => a.type === 'boss');
  // road, kerb and pavement
  const rt = roadTex(night); rt.repeat.set((L + 60) / 8, 2);
  scene.add(plane(L + 60, 13, new THREE.MeshLambertMaterial({ map: rt }), L / 2, 0, 0.5));
  const paveMat = (len) => { const t = paveTex(night); t.repeat.set(len / 2.3, 1); return new THREE.MeshLambertMaterial({ map: t }); };
  for (const [a, b] of [[-30, boss.cx - 5.5], [boss.cx + 5.5, L + 30]]) {
    const top = new THREE.Mesh(new THREE.BoxGeometry(b - a, 0.14, 2.4), paveMat(b - a));
    top.position.set((a + b) / 2, 0.07, -5.1); top.receiveShadow = true; scene.add(top);
    scene.add(B(b - a, 0.15, 0.12, night ? 0x6a6680 : 0xd8d4c8, (a + b) / 2, 0.075, -3.86));
  }

  // far layer: skyline, seen down the alleys and the cross street
  const st = skyTex(night); st.repeat.set((L + 160) / 60, 1);
  const skyline = new THREE.Mesh(new THREE.PlaneGeometry(L + 160, 16), new THREE.MeshBasicMaterial({ map: st, fog: false }));
  skyline.position.set(L / 2, 7.5, -30); scene.add(skyline);

  // middle layer: storefronts, split by van alleys and the boss crossroads
  const gaps = [];
  for (const a of W.arenas) if (a.spawnX !== null) gaps.push([a.spawnX - 1.9, a.spawnX + 1.9]);
  gaps.push([boss.cx - 5.5, boss.cx + 5.5]);
  gaps.sort((p, q) => p[0] - q[0]);
  const signs = [];
  let count = 0;
  const building = (x0, w, shop) => {
    const cx = x0 + w / 2, plain = w < 3.6, n = hex(shop.neon), v = count++;
    const side = M(night ? 0x14101e : 0x8a8478);
    const face = new THREE.MeshBasicMaterial({ map: facadeTex(plain ? { name: 'WALL', neon: '#444' } : shop, night, plain ? 9 : v % 4), color: night ? 0xffffff : 0xdddddd });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 6.4, 4), [side, side, side, side, face, side]);
    m.position.set(cx, 3.2, -8.3); scene.add(m);
    if (plain) return;
    const wx = x0 + w * 0.35;                           // centre of the shop window
    const awn = B(w * 0.64, 0.1, 1.0, dim(n, night ? 0.45 : 0.8), wx, 2.98, -5.85); awn.rotation.x = 0.3; awn.castShadow = true; scene.add(awn);
    scene.add(B(w * 0.64, 0.14, 0.06, dim(n, night ? 0.3 : 0.6), wx, 2.76, -5.38));
    scene.add(B(w * 0.58, 0.66, 0.14, 0x0b0b12, wx, 3.72, -6.2));
    const mat = new THREE.MeshBasicMaterial({ map: signTex(shop.name, shop.neon), transparent: true, depthWrite: false, color: night ? 0xffffff : 0x9a9a9a });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.55, 0.6), mat);
    sign.position.set(wx, 3.72, -6.12); scene.add(sign);
    if (Math.random() < 0.4) { scene.add(B(0.1, 1.2, 0.5, 0x0b0b12, x0 + w - 0.5, 3.6, -5.9)); scene.add(B(0.12, 1.0, 0.36, n, x0 + w - 0.5, 3.6, -5.9, night)); }
    if (Math.random() < 0.35) { scene.add(B(0.7, 1.5, 0.5, 0x23233a, x0 + w - 1.4, 0.89, -5.9)); scene.add(B(0.56, 0.9, 0.04, night ? 0x9fe0ff : 0x7fa8c4, x0 + w - 1.4, 1.1, -5.64, night)); }   // vending machine
    if (Math.random() < 0.5) { scene.add(Ball(0.3, 0x15151a, x0 + rand(0.4, 1), 0.36, -5.7)); scene.add(Ball(0.24, 0x1c1c22, x0 + rand(0.9, 1.4), 0.32, -5.5)); }                 // rubbish bags
    if (!night) return;
    const mode = shop.robbed ? 2 : Math.random() < 0.2 ? 2 : Math.random() < 0.3 ? 1 : 0;
    signs.push({ mat, mode, seed: rand(0, 9), spill: pool(scene, wx, 0.16, -5.0, w * 0.4, 1.3, n, 0.5), streak: pool(scene, wx, 0.03, -1.2, w * 0.3, 3.4, n, 0.2) });
    W.lights.push({ x: wx, y: 2.6, z: -4.4, color: n, power: 1 });
  };
  const fill = (a, b) => { let x = a; while (b - x > 0.5) { let w = Math.min(rand(5.5, 8.5), b - x); if (b - x - w < 3.6) w = b - x; building(x, w, SHOPS[(count * 3 + 1) % SHOPS.length]); x += w; } };
  fill(-24, -2.5);
  building(-2.5, 9, ROBBED);
  let x = 6.5;
  for (const [a, b] of gaps) {
    fill(x, a); x = b;
    if (b - a < 5) scene.add(plane(b - a, 22, M(night ? 0x0e0c16 : 0x4a4d56), (a + b) / 2, 0.004, -17));        // alley floor
  }
  fill(x, L + 26);

  // the robbed store: smashed glass on the pavement, a dropped crate of laser guns and a flashing alarm
  for (let i = 0; i < 12; i++) { const s = B(rand(0.08, 0.2), 0.02, rand(0.06, 0.16), 0xbfe6ff, rand(-1.6, 1.8), 0.16, rand(-5.9, -4.4), night); s.rotation.y = rand(0, 3); scene.add(s); }
  scene.add(B(0.8, 0.5, 0.6, 0x4a3a2a, 2.6, 0.39, -4.7)); scene.add(B(0.5, 0.08, 0.1, 0xff3df2, 2.6, 0.68, -4.7, true)); scene.add(B(0.4, 0.08, 0.1, 0xff3df2, 2.9, 0.2, -4.2, true));
  scene.add(B(0.3, 0.3, 0.2, 0x8a1c1c, 5.4, 3.3, -6.2));
  const alarm = B(0.2, 0.16, 0.16, 0xff2020, 5.4, 3.3, -6.05, true);
  alarm.material = new THREE.MeshBasicMaterial({ color: 0xff2020 }); scene.add(alarm);
  const alarmPool = night ? pool(scene, 5.4, 0.17, -5.0, 2.4, 1.2, 0xff2020, 0.5) : null;
  const alarmLight = { x: 5.4, y: 2.8, z: -4.6, color: 0xff2020, power: 1.4 };
  if (night) W.lights.push(alarmLight);

  // street lamps along the kerb
  for (let lx = 5; lx < L; lx += 11) {
    if (Math.abs(lx - boss.cx) < 6) continue;
    scene.add(P(0.07, 0.1, 3.8, 0x23232c, lx, 1.9, -4.15, 8)); scene.add(B(0.26, 0.3, 0.26, 0x23232c, lx, 0.25, -4.15));
    scene.add(B(0.1, 0.08, 0.9, 0x23232c, lx, 3.76, -3.75)); scene.add(B(0.34, 0.12, 0.5, 0x2e2e38, lx, 3.7, -3.4));
    scene.add(B(0.26, 0.05, 0.4, night ? 0xffe9a0 : 0xdddddd, lx, 3.62, -3.4, night));
    if (!night) continue;
    pool(scene, lx, 0.03, -2.4, 3.6, 2.6, 0xffc070, 0.5);
    pool(scene, lx, 3.55, -3.38, 0.7, 0.7, 0xffd9a0, 0.5, true);
    W.lights.push({ x: lx, y: 3.3, z: -2.8, color: 0xffc070, power: 1.3 });
  }

  // boss arena: a crossroads under a big neon billboard
  const bx = boss.cx;
  const ct = roadTex(night); ct.repeat.set(1.4, 3); ct.rotation = Math.PI / 2;
  scene.add(plane(11, 26, new THREE.MeshLambertMaterial({ map: ct }), bx, 0.006, -17));
  for (let i = 0; i < 9; i++) scene.add(B(0.6, 0.02, 1.9, night ? 0xbdbdc8 : 0xf2f2f2, bx - 4.4 + i * 1.1, 0.012, -5.1));
  for (const s of [-1, 1]) {
    scene.add(P(0.09, 0.11, 3.4, 0x23232c, bx + s * 5.9, 1.7, -4.3, 8));
    scene.add(B(0.34, 0.9, 0.3, 0x15151a, bx + s * 5.9, 3.2, -4.2));
    scene.add(B(0.2, 0.2, 0.06, 0xff2a2a, bx + s * 5.9, 3.45, -4.04, true));
    scene.add(P(0.14, 0.14, 2.2, 0x23232c, bx + s * 3.6, 1.1, -11, 8));
  }
  scene.add(B(9, 3.3, 0.3, 0x0b0b12, bx, 2.95, -11));
  const bt = mkTex('city-billboard-' + night, 256, 96, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, '#1a0a3a'); gr.addColorStop(1, '#5a1a6a'); g.fillStyle = gr; g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#ff3df2'; for (let i = 0; i < 9; i++) g.fillRect(0, 60 + i * 5, 256, 1);
    g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(128, 62, 30, Math.PI, 0); g.fill();
    g.fillStyle = '#1a0a3a'; for (let i = 0; i < 4; i++) g.fillRect(96, 44 + i * 6, 64, 2);
    g.font = 'bold 34px "Courier New", monospace'; g.textAlign = 'center'; g.shadowColor = '#35e0ff'; g.shadowBlur = 8; g.fillStyle = '#35e0ff';
    g.fillText('NEON CITY', 128, 32); g.shadowBlur = 0; g.fillStyle = '#eaffff'; g.fillText('NEON CITY', 128, 32);
  });
  const billMat = new THREE.MeshBasicMaterial({ map: bt, fog: false, color: night ? 0xffffff : 0x8a8a8a });
  const bill = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 3.0), billMat); bill.position.set(bx, 2.95, -10.83); scene.add(bill);
  const bulbs = [];
  for (let i = 0; i < 18; i++) { const b = B(0.16, 0.16, 0.08, 0xffe14a, bx - 4.25 + i * 0.5, 4.55, -10.82, true); b.material = new THREE.MeshBasicMaterial({ color: 0xffe14a }); scene.add(b); bulbs.push(b.material); }
  if (night) { pool(scene, bx, 0.03, -3.0, 5.5, 3.5, 0xb060ff, 0.35); W.lights.push({ x: bx - 3, y: 3, z: -4, color: 0xff3df2, power: 1.4 }, { x: bx + 3, y: 3, z: -4, color: 0x35e0ff, power: 1.4 }); }

  // near layer: low railings between the camera and the fight, kept below the action so they never hide it
  for (const a of W.arenas) for (const s of [-1, 1]) {
    const rx = a.cx + s * 11;
    for (const y of [0.75, 1.2]) scene.add(B(5, 0.07, 0.07, 0x07070c, rx, y, 4.95, true));
    for (let i = -2; i <= 2; i++) scene.add(B(0.09, 1.25, 0.09, 0x07070c, rx + i * 1.25, 0.62, 4.95, true));
  }

  // neon flicker, the alarm and the billboard chase lights
  W.anim.push((t) => {
    for (const s of signs) {
      let k = 0.92 + 0.08 * Math.sin(t * 30 + s.seed);
      if (s.mode === 1) k *= (t + s.seed) % 2.2 < 0.18 ? 0.15 : 1;
      if (s.mode === 2) k *= Math.sin(t * 9 + s.seed) * Math.sin(t * 23 + s.seed * 2) > 0.25 ? 0.12 : 1;
      s.mat.opacity = k; s.spill.material.opacity = 0.5 * k; s.streak.material.opacity = 0.2 * k;
    }
    const on = !W.alarmOff && (t * 2.2) % 1 < 0.5;            // the opening scene keeps it quiet until the window goes
    alarm.material.color.setHex(on ? 0xff2020 : 0x4a0a0a);
    if (alarmPool) alarmPool.material.opacity = on ? 0.55 : 0.05;
    alarmLight.power = on ? 1.6 : 0;
    bulbs.forEach((m, i) => m.color.setHex(night && (i + Math.floor(t * 8)) % 3 === 0 ? 0xffffff : night ? 0xb8891c : 0x6a6a5a));
  });
}
