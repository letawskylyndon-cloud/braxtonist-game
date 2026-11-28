// Shared stage-building helpers: procedural textures, ground planes, light pools and the shadow-casting sun.
import * as THREE from 'three';

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (a) => a[(Math.random() * a.length) | 0];
const texCache = new Map();

export function mkTex(key, w, h, draw) {
  const out = (t) => { const c = t.clone(); c.needsUpdate = true; return c; };
  if (texCache.has(key)) return out(texCache.get(key));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return out(t);
}

export function speckle(g, w, h, base, n = 260) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.14)';
    g.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, 1 + ((Math.random() * 3) | 0), 1);
  }
}

export function plane(w, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = !!mat.isMeshLambertMaterial;
  return m;
}

// The main light plus a soft fill from the other side. The game projects character shadows along its direction.
export function sun(scene, W, color, intensity, x, y, z) {
  const d = new THREE.DirectionalLight(color, intensity);
  d.position.set(x, y, z);
  scene.add(d);
  const fill = new THREE.DirectionalLight(color, intensity * 0.4);
  fill.position.set(-x, y * 0.5, 9);
  scene.add(fill);
  W.sunOff = [x, y, z];
  return d;
}

// Soft additive light pools: fakes the baked coloured lighting of PS1-era stages.
let glowTex = null;
export function glow(scene, x, z, r, color, opacity = 0.5, wallY = null) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#666'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    glowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  if (wallY === null) { m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.scale.y = 0.7; }
  else m.position.set(x, wallY, z);
  m.renderOrder = 1;
  scene.add(m);
}

let poolTex = null;
// soft additive light on any surface: furnace glow, lamp pools, light spilling from screens
export function pool(scene, x, y, z, rx, rz, color, opacity, upright = false) {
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

// Merges every plain lit mesh under a group into one vertex-coloured mesh, so a prop made of many parts draws in one go.
// Glowing, textured and see-through parts are left as they are. Fuse moving sub-groups first, then their parent.
const FUSED = new THREE.MeshLambertMaterial({ vertexColors: true });
const flatGeo = new WeakMap();
export function fuse(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const pos = [], nor = [], col = [], gone = [];
  const m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  g.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m.isMeshLambertMaterial || m.map || m.transparent || m.vertexColors || o.userData.keep) return;
    if (!flatGeo.has(o.geometry)) flatGeo.set(o.geometry, o.geometry.index ? o.geometry.toNonIndexed() : o.geometry);
    const geo = flatGeo.get(o.geometry), p = geo.attributes.position, n = geo.attributes.normal, c = m.color;
    m4.multiplyMatrices(inv, o.matrixWorld); n3.getNormalMatrix(m4);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m4); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
    gone.push(o);
  });
  for (const o of gone) o.parent.remove(o);
  if (!pos.length) return g;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, FUSED);
  g.add(mesh);
  return g;
}
