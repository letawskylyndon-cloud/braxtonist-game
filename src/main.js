// THE FISH FIGHT (the project is still called Braxtonist) - low-poly 3D beat 'em up. Game loop, combat, AI, bosses, hazards, HUD.
import * as THREE from 'three';
import { CHARACTERS, ENEMIES, BOSSES, LEVELS, PETS, BUFFS, ROUTES, ENDINGS, RIVALS, STORY_FOES, STORY_ALLIES, ARRIVALS, TROPHIES, STAGE6, STAGE6_BOSSES, NEW_HEROES, PET_PRICES } from './data.js';
import { initHeroes } from './heroes.js';
import { makeRig, poseRig, setFlash, B, Ball, P, makeTrain } from './models.js';
import { makeSharkRobot, SIZE as ROBOT } from './robot.js';
import { paintLogo, portrait, snapshot } from './ui.js';
import { initPets, petPose } from './pets.js';
import { buildWorld } from './world.js';
import { buildRing } from './ring.js';
import { CPU, makeCpu } from './cpu.js';
import { mkTex, pool } from './kit.js';
import { makeBike } from './city.js';
import { input, initInput } from './input.js';
import { sfx, initAudio, setMuted, isMuted, setVolumes, audioStream } from './sfx.js';
import { net } from './net.js';
import { music, jingle, duck, musicTempo, musicState } from './music.js';

const RW = 640, RH = 360;      // PS2-era resolution with sharp pixels
const VIEW = 6.2;              // half-width of the walkable screen area
const GRAV = 26;
const $ = (id) => document.getElementById(id);
// Which release this is. It is shown at the bottom of the title screen and on the PLAY ONLINE panel, so two players can
// check they have the same one. It goes up by one with every release, together with the cache name in sw.js.
const VERSION = 42;
$('ver').textContent = $('netver').textContent = `VERSION ${VERSION}`;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[(Math.random() * a.length) | 0];
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false });
renderer.setSize(RW, RH, false);

// The scene renders to a target, then one pass adds a soft glow around bright things (neon, lasers, fire),
// a light vignette, and a touch of dithering in the dark gradients only.
const RT = new THREE.WebGLRenderTarget(RW, RH, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: true });
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const POST = new THREE.ShaderMaterial({
  uniforms: { map: { value: RT.texture }, px: { value: new THREE.Vector2(1 / RW, 1 / RH) }, white: { value: 0 }, glow: { value: 1 } },
  depthTest: false, depthWrite: false, toneMapped: false,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D map; uniform vec2 px; uniform float white, glow; varying vec2 vUv;
    float bayer(vec2 p) { return fract(dot(floor(mod(p, 4.0)), vec2(0.53125, 0.21875)) + 0.03125); }
    void main() {
      vec3 c = texture2D(map, vUv).rgb;
      vec3 g = vec3(0.0);
      if (glow > 0.5) for (int i = 0; i < 12; i++) {            // the glow is the costly part: the Low graphics setting skips it
        float a = float(i) * 2.399963, r = 1.5 + float(i) * 0.6;
        g += max(texture2D(map, vUv + vec2(cos(a), sin(a)) * r * px).rgb - 0.72, 0.0);
      }
      c += g * 0.11;
      c = pow(c, vec3(1.0 / 2.2));
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d, d) * 0.4;
      float l = dot(c, vec3(0.3, 0.6, 0.1));
      c = mix(vec3(l), c, 1.1);
      vec3 q = floor(c * 40.0 + bayer(gl_FragCoord.xy)) / 40.0;
      c = mix(q, c, smoothstep(0.08, 0.3, l));
      gl_FragColor = vec4(mix(c, vec3(1.0), white), 1.0);
    }`,
});
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), POST));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, RW / RH, 0.5, 200);

const CIRCLE = new THREE.CircleGeometry(1, 14);
const PLANE = new THREE.PlaneGeometry(1, 1);
const SHADOW = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false });   // soft contact shadow under the feet
// Character-shaped shadows: each body part is drawn again, flattened onto the ground along the light direction.
// The stencil test darkens every pixel once, so overlapping parts do not stack up.
const CAST = new THREE.MeshBasicMaterial({
  color: 0x05030c, transparent: true, opacity: 0.42, depthWrite: false, fog: false,
  stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilZPass: THREE.IncrementStencilOp,
});
const castM = new THREE.Matrix4(), castUp = new THREE.Matrix4();
function setShadowDir([x, y, z]) {
  const h = 0.035, kx = -x / y, kz = -z / y;      // the light shines from (x, y, z) toward the ground
  castM.set(1, -kx, 0, kx * h, 0, 0, 0, h, 0, -kz, 1, kz * h, 0, 0, 0, 1);
}
const RING = { fish: 0x35e8e0, necro: 0xb060ff, train: 0xffc030, gundarax: 0x4a7aff, motion: 0x40ff60, yann: 0xb04ae8 };

const G = {
  mode: 'title', levelIdx: 0, charIdx: 0, score: 0, lives: 2, power: 0, time: 0, hitstop: 0, shake: 0,
  fighters: [], shots: [], strikes: [], waves: [], parts: [], pickups: [], emitters: [], rides: [], lamps: [], cine: null, clearZoom: 0, slowT: 0, white: 0,
  world: null, level: null, player: null, camX: 8, arenaIdx: 0, arena: null, boss: null, finale: null,
  minX: 0, maxX: 0, hzT: 5, hzN: 0, bannerT: 0, clearT: 0, menu: null, story: null, levelStartScore: 0,
  vs: null, side: 0, lift: 0,
};

// ---------------------------------------------------------------- versus: whose side, and whose floor
// Every move in the game was written for one team of heroes against 'enemy' fighters on a floor at height 0.
// A versus fight keeps all of that code as it is, by running each piece of it from its owner's point of view:
//   G.side  whose code is running. A fighter's `team` reads 'player' if it is on that side and 'enemy' if not, and
//           G.power is that side's own super meter.
//   G.lift  the height of the floor that code stands on (0, or the top of a platform). A fighter's `y` reads as the
//           height above that floor, and every effect the code makes is raised by it.
// Shots, strikes, waves and timed effects remember the side and floor they were made on and run there later.
{
  let power = 0;
  Object.defineProperty(G, 'power', {
    get: () => (G.vs ? (G.players[G.side] ? G.players[G.side].power : 0) : power),
    set: (v) => { if (!G.vs) power = v; else if (G.players[G.side]) G.players[G.side].power = v; },
  });
}
const stamp = (o) => { if (G.vs) { o.fs = G.side; o.fl = G.lift; } return o; };       // made here...
const enter = (o) => { if (G.vs) { G.side = o.fs ?? 0; G.lift = o.fl ?? 0; } };      // ...and run from here
const standOn = (f) => { if (G.vs) { G.side = f.side; G.lift = f.base; } };            // a fighter's own side and floor
const leave = () => { G.side = 0; G.lift = 0; };
const vsOff = () => { G.vs = null; leave(); delete document.body.dataset.vs; $('p2label').textContent = 'PLAYER 2'; $('p2label').classList.remove('max'); };
const VS_TIME = 99, VS_WINS = 2;        // a round lasts 99 seconds, and the first to win two takes the match
const NOCTL = { x: 0, y: 0, down: () => false, pressed: () => false };       // nobody at the controls: before FIGHT! and after the knockout
// the rules of a fight between two heroes, who were built to beat up crooks and not each other
const VS = {
  hurt: 0.4,            // they hit far harder than the crooks do: against each other, every hit does two fifths of what it would
  even: 0.25,           // how far the gap between a big hero and a small one is closed (0 not at all, 0.5 completely): half way
  chain: 0.33,          // no unbroken string of hits takes more than this share of a health bar: the hit that reaches it throws them clear
  free: 0.3,            // ...and a string is broken once whoever was taking it has been back in control this long
  stun: 0.4,            // no hit holds a hero still for longer than this
  lock: 1.8,           // ...and nobody is kept out of control for longer than this before they are thrown clear
  floor: 0.4,           // seconds flat on the floor before getting up
  wake: 0.9,            // seconds nothing can touch them once they are up
  gain: 0.6,            // the super meter fills this much slower
};
// a fighter in a versus fight: on one side or the other, and standing at its own height
function vsFighter(f, team) {
  let alt = G.lift;             // its true height above the arena floor
  f.side = team === 'player' ? G.side : 1 - G.side;
  f.base = G.lift;              // the height of the floor it is standing on, or falling towards
  f.power = 0;
  Object.defineProperty(f, 'y', { get: () => alt - G.lift, set: (v) => { alt = v + G.lift; } });
  Object.defineProperty(f, 'team', { get: () => (f.side === G.side ? 'player' : 'enemy'), set() {} });
  f.alt = () => alt;
}
// the floor under a point: the highest platform top at or just above its height, or the arena floor
function floorAt(x, z, alt) {
  let h = 0;
  for (const pl of G.world.platforms) if (pl.y > h && alt >= pl.y - 0.06 && Math.abs(x - pl.x) <= pl.hw && Math.abs(z - pl.z) <= pl.hd) h = pl.y;
  return h;
}
// a fighter steps off a platform, drops through one, or rises past one: its floor changes and its true height does not
function vsFloor(f, dt) {
  if (f.dropT > 0) f.dropT -= dt;
  const alt = f.alt(), fl = f.dropT > 0 ? 0 : floorAt(f.x, f.z, alt);
  if (fl !== f.base) { f.base = fl; G.lift = fl; }
}
// a list of timed effects that remembers where each one was made
const emitList = () => { const a = []; a.push = (...es) => Array.prototype.push.apply(a, es.map(stamp)); return a; };
function runEmitters(dt) {
  for (let i = G.emitters.length - 1; i >= 0; i--) { const e = G.emitters[i]; enter(e); e.life -= dt; e.tick(dt); if (e.life <= 0) G.emitters.splice(i, 1); }
  if (G.vs) leave();
}
// hero moves put their own props into the scene through this, so that on a platform they are raised with the hero
const lifted = {
  add(...ms) { for (const m of ms) { if (G.vs) { const h = new THREE.Group(); h.position.y = G.lift; h.add(m); m.userData.holder = h; scene.add(h); } else scene.add(m); } },
  remove(...ms) { for (const m of ms) { const h = m.userData.holder; if (h) { scene.remove(h); h.remove(m); m.userData.holder = null; } else scene.remove(m); } },
  // something a hero rides in or carries during a move follows them if they leave a platform, or land on one, part-way through
  ride(p, m) { if (G.vs) (p.rides ||= new Set()).add(m); },
};
function vsRides(p) {
  if (p.rides) for (const m of p.rides) { const h = m.userData.holder; if (h) h.position.y = p.base; else p.rides.delete(m); }
}
window.__G = G;
G.info = renderer.info; G.renderer = renderer;
G.test = { vs: VS, music: musicState, spawn: (...a) => spawnEnemy(...a), move: (...a) => startMove(...a), anger: () => { if (G.boss) G.boss.hp = Math.min(G.boss.hp, G.boss.maxHp * 0.49); }, furious: () => { if (G.boss) G.boss.hp = Math.min(G.boss.hp, G.boss.maxHp * 0.24); }, clear: () => levelComplete(), smash: (b) => hitBreakable(b, 9999), pet: () => Pets, petFire: () => Pets.fire(G.player), kill: () => G.boss && damage(G.boss, 99999, 1), save: () => save, hit: (t, n, by) => damage(t, n, 1, { by }), state: (...a) => setState(...a), ko: (p, by) => { if (G.tale) G.tale.by = by; kill(p, 1); }, tide: () => showCards('THE END', tideCards(), () => { buildTitle(); setMode('title'); }) };      // handles for the test scripts
renderer.info.autoReset = false;

// ---------------------------------------------------------------- UI / modes
function setMode(m) {
  G.mode = m;
  document.body.dataset.mode = m;
  $('title').classList.toggle('hide', m !== 'title');
  $('select').classList.toggle('hide', m !== 'select');
  $('story').classList.toggle('hide', m !== 'story');
  $('pause').classList.toggle('hide', m !== 'pause');
  $('over').classList.toggle('hide', m !== 'over');
  $('vsend').classList.toggle('hide', m !== 'vsend');
  $('hud').classList.toggle('hide', !['play', 'clear', 'pause', 'over', 'vsend'].includes(m));
  $('clear').classList.toggle('hide', m !== 'clear');
  $('setup').classList.toggle('hide', m !== 'setup');
  $('pet').classList.toggle('hide', m !== 'pet');
  $('help').classList.toggle('hide', m !== 'help');
  $('settings').classList.toggle('hide', m !== 'settings');
  $('net').classList.toggle('hide', m !== 'net');
  if ((m === 'help' || m === 'settings') && !G.menu) $('hud').classList.remove('hide');             // help opened from the pause menu: the game stays behind it
  if (m !== 'play') document.body.dataset.power = '';
  if (m === 'pause') { G.pauseIdx = 0; showPause(); }
  if (m === 'over') {
    G.overIdx = 0; G.overT = 0.9; G.overZoom = 0;
    $('ovstage').textContent = `${G.levelIdx + 1}: ${G.level.name}`; $('ovscore').textContent = String(G.score).padStart(6, '0');
    const ks = Object.keys(DIFF), at = ks.indexOf(save.diff), easier = $('oveasier');
    easier.classList.toggle('hide', at <= 0); if (at > 0) easier.textContent = `TRY AGAIN ON ${DIFF[ks[at - 1]].name}`;
    showOver();
  }
  // music follows the screen
  if (m === 'play') music(G.track); else if (m === 'story') music('story'); else if (m === 'title' || m === 'select' || m === 'setup' || m === 'pet') music('title');
  else if (m === 'clear' || m === 'vsend') { music(null); jingle('clear'); } else if (m === 'over') { music(null); jingle('over'); }
  duck(m === 'pause' || ((m === 'help' || m === 'settings') && !G.menu));
}

// ---------------------------------------------------------------- saved progress, difficulty, hints
// Kept in the browser's own storage. Where that is not allowed, progress simply lasts until the page is closed.
const SAVE_KEY = 'braxtonist-save-1';
const save = { cleared: 0, best: {}, top: {}, diff: 'normal', muted: false, hints: [], helped: false, opt: {}, pet: 'cat', buff: 'lives', coop: false, rare: [], route: [], ends: [], rival: null, beaten: 0, coins: 0, pets: null, heroes: [] };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { /* no storage */ }
const store = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* no storage */ } };
// The branching story, the Rival, stage 6, the fourteen extra heroes, coins and the pet shop are all part of the game.
// `?classic` in the address switches them off (five stages, six heroes, free pets); that is only there for testing.
// got(i) is the outcome earned in stage i, '' if it has not been played.
const STORY = !new URLSearchParams(location.search).has('classic');
const got = (i) => (STORY && save.route[i]) || '';
const fate = (i) => got(i) || 'B';                           // the same, for stage 6: an outcome that was never decided counts as the harder one
// stage 6, its bosses and the fourteen extra heroes are added here
if (STORY) {
  CHARACTERS.push(...NEW_HEROES);                            // fourteen more heroes, each unlocked by beating stage 6 with another
  for (const c of NEW_HEROES) RING[c.id] = c.ring;
  if (!Array.isArray(save.pets)) save.pets = [save.pet];     // the pet shop: whoever was already picked stays owned
  if (!Array.isArray(save.heroes)) save.heroes = [];
  // a save that used the unlock code keeps everything open as heroes are added later. Saves from before the code
  // left a mark are recognised by what it leaves behind: every older hero and every pet.
  const older = NEW_HEROES.slice(0, 11).every((c) => save.heroes.includes(c.id)) && PETS.every((q) => save.pets.includes(q.id));
  if (save.all || older) { save.all = true; save.heroes = NEW_HEROES.map((c) => c.id); }
  LEVELS.push(STAGE6);
  for (const [key, c] of Object.entries(STAGE6_BOSSES)) { const b = BOSSES[c.base]; BOSSES[key] = { ...b, ...c, look: { ...b.look, scale: c.scale || b.look.scale } }; }
  document.querySelector('#title .tag').textContent = "A 6-STAGE BEAT 'EM UP";
}
// a trophy (TROPHIES in data.js) is held in every stage after the one whose harder outcome won it
const prize = (id) => { const k = TROPHIES.findIndex((t) => t && t.id === id); return k < G.levelIdx && got(k) === 'B'; };
const prizes = () => TROPHIES.filter((t) => t && prize(t.id));
// hurt: how hard enemies hit the hero. hp: enemy health. lives: spare lives. turns: how many regular enemies may attack at once.
const DIFF = {
  easy: { name: 'EASY', hurt: 0.6, hp: 0.85, lives: 3, turns: 1, note: 'ENEMIES HIT SOFTER AND ATTACK ONE AT A TIME. 3 SPARE LIVES.' },
  normal: { name: 'NORMAL', hurt: 1, hp: 1, lives: 2, turns: 2, note: 'THE GAME AS IT WAS MADE. 2 SPARE LIVES.' },
  hard: { name: 'HARD', hurt: 1.2, hp: 1.1, lives: 2, turns: 3, note: 'ENEMIES KNOW EXTRA ATTACKS AND USE THEM FROM THE START. BOSSES GO FURIOUS WHEN NEARLY BEATEN.' },
};
const rules = () => DIFF[save.diff] || DIFF.normal;
// the cat's buff: `buff('speed')` is true when the cat is the pet and that is the buff chosen for her
const buff = (id) => thePet().id === 'cat' && save.buff === id;
const startLives = () => rules().lives + (buff('lives') ? 1 : 0);

// ---- settings: each has a list of values it steps through
const OPTS = [
  { key: 'music', name: 'MUSIC', vals: [0, 1, 2, 3, 4, 5], def: 4, bar: true },
  { key: 'sfx', name: 'SOUND EFFECTS', vals: [0, 1, 2, 3, 4, 5], def: 4, bar: true },
  { key: 'shake', name: 'SCREEN SHAKE', vals: [true, false], labels: ['ON', 'OFF'], def: true },
  { key: 'flash', name: 'FLASHES', vals: [true, false], labels: ['FULL', 'REDUCED'], def: true },
  { key: 'gfx', name: 'GRAPHICS', vals: ['high', 'low'], labels: ['HIGH', 'LOW (FASTER)'], def: 'high' },
  { key: 'btn', name: 'TOUCH BUTTON SIZE', vals: [0, 1, 2], labels: ['SMALL', 'NORMAL', 'LARGE'], def: 1 },
  { key: 'lefty', name: 'TOUCH BUTTONS ON THE', vals: [false, true], labels: ['RIGHT', 'LEFT'], def: false },
];
const OPT_DEF = Object.fromEntries(OPTS.map((o) => [o.key, o.def]));
const opt = () => ({ ...OPT_DEF, ...save.opt });
function applyOpts() {
  const o = opt();
  setVolumes(o.music / 4, o.sfx / 4);
  POST.uniforms.glow.value = o.gfx === 'low' ? 0 : 1;
  document.body.style.setProperty('--ts', [0.82, 1, 1.18][o.btn]);
  document.body.toggleAttribute('data-lefty', o.lefty); input.lefty = o.lefty;
  $('movehelp').textContent = `DRAG ANYWHERE ON THE ${o.lefty ? 'RIGHT' : 'LEFT'} SIDE TO MOVE`;
}
function showOpts() {
  const o = opt();
  [...$('olist').children].forEach((el, i) => {
    const O = OPTS[i], v = o[O.key];
    el.classList.toggle('sel', i === G.optIdx);
    el.lastChild.innerHTML = O.bar ? O.vals.slice(1).map((n) => `<i${n <= v ? ' class="on"' : ''}></i>`).join('') : O.labels[O.vals.indexOf(v)];
  });
}
function stepOpt(i, dir) {
  const O = OPTS[i], n = O.vals.length, at = O.vals.indexOf(opt()[O.key]);
  save.opt[O.key] = O.vals[O.bar ? clamp(at + dir, 0, n - 1) : (at + dir + n) % n];
  store(); applyOpts(); showOpts(); sfx('ui');
}
function openOpts(back) { G.optBack = back; G.optIdx = 0; G.optT = 0.3; $('ocodein').value = ''; $('ocodemsg').textContent = ''; showOpts(); setMode('settings'); }
// ---- codes: typed into the box at the bottom of the settings screen. Capitals and spaces do not matter.
const CODES = {
  braxton() {                                                // every stage, every hero and every pet, kept in the save data
    save.cleared = LEVELS.length;
    save.heroes = NEW_HEROES.map((c) => c.id);
    save.pets = PETS.map((q) => q.id);
    save.all = true;
    return 'EVERYTHING UNLOCKED!';
  },
};
function tryCode(done) {
  const el = $('ocodein'), word = el.value.replace(/\s+/g, '').toLowerCase(), code = CODES[word];
  if (!code) { if (done && word) { $('ocodemsg').textContent = 'NO SUCH CODE'; sfx('warn'); } else if (!done) $('ocodemsg').textContent = ''; return; }
  $('ocodemsg').textContent = code(); store(); el.value = ''; el.blur();
  sfx('coin'); sfx('super');
  if (G.menu && G.menu.kind === 'select') { buildSelect(); showSetup(); }      // the screens behind this one show what just opened
}
const RANKS = 'CBAS';

// A tip shown the first time each enemy attack turns up, then never again.
const HINTS = {
  chain: 'CHAIN SWING: JUMP OVER IT', charge: 'TACKLE: STEP UP OR DOWN OUT OF ITS WAY', burst: 'BURST FIRE: CLOSE IN AFTER THE THIRD SHOT', rollback: 'ROLL BACK: HIT THEM AS THEY STAND UP',
  fist: 'ROCKET FIST: STEP OUT OF ITS LANE', boom: 'SELF-DESTRUCT: KNOCK IT AWAY FROM YOU', spread: 'SPREAD SHOT: STAND BETWEEN THE BOLTS', charged: 'CHARGED SHOT: HIT IT WHILE IT CHARGES',
  lunge: 'LUNGE: STEP ASIDE', rollbomb: 'ROLLING BOMB: HIT IT TO SEND IT BACK', blunder: 'BLUNDERBUSS: KEEP OUT OF THE BLAST', keg: 'POWDER KEG: LEAVE THE RED RING',
  grab: 'GRAB: MASH A BUTTON TO BREAK FREE', burrow: 'BURROW: KEEP MOVING', bigbubble: 'BIG BUBBLE: POP IT WITH A HIT', jet: 'WATER JET: STEP OFF THE RED STRIP',
  tailsweep: 'TAIL SWEEP: BACK OFF OR JUMP', leap: 'LEAPING BITE: LEAVE THE RED RING', finrang: 'FIN BOOMERANG: IT COMES BACK', lasersweep: 'LASER SWEEP: JUMP OVER THE LINE',
};
// attacks enemies only use on Hard, two per stage in the same order
const HARD_HINTS = {
  bottle: 'FIRE BOTTLE: KEEP OFF THE BURNING PATCH', ricochet: 'RICOCHET: IT BOUNCES OFF THE KERB, SO MOVE',
  magnet: 'MAGNET: STEP OUT OF ITS LANE', mortar: 'MORTAR: LEAVE THE RED RINGS',
  whirl: 'WHIRLWIND: KEEP CLEAR UNTIL IT GETS DIZZY', chainshot: 'CHAIN SHOT: JUMP OVER IT',
  shellspin: 'SHELL SPIN: JUMP IT, AND HIT IT WHEN IT STOPS', bubblewall: 'BUBBLE WALL: USE THE GAP, OR POP ONE',
  deathroll: 'DEATH ROLL: SIDESTEP THE LUNGE, OR MASH FREE', roaddive: 'ROAD DIVE: OUTRUN THE FIN, THEN GET CLEAR',
};
const onHard = () => save.diff === 'hard';
function hint(key) {
  const text = HINTS[key] || HARD_HINTS[key];
  if (!text || G.mode !== 'play' || G.hintKey === key && G.hintT > 0 || save.hints.filter((k) => k === key).length >= 2) return;
  G.hintKey = key;
  save.hints.push(key); store();
  $('hint').textContent = text; $('hint').classList.remove('hide'); G.hintT = 4.5;
  sfx('ui');
}

function toggleCoop() { save.coop = !save.coop; store(); G.pickP = 0; sfx('ui'); showSelect(); }
// two heroes: two players on this device, or a friend playing online as player 2
const duo = () => save.coop || net.p2;
// versus (the heroes fight each other on the rooftop ring) is switched on from the hero screen; both players pick there too
function toggleVs() { G.vsOn = !G.vsOn; G.pickP = 0; sfx('ui'); showSelect(); }
// who player 2 is in a versus fight: 0 a person, or the computer on EASY (1), NORMAL (2) or HARD (3). It is remembered.
// Until it has been chosen, a touch screen (one set of buttons) starts on the computer and a keyboard on two players.
// With a friend connected online, player 2 is always the friend.
const vsCpu = () => (net.p2 ? 0 : save.cpu ?? (matchMedia('(pointer: coarse)').matches ? 2 : 0));
function stepCpu() { save.cpu = (vsCpu() + 1) % CPU.length; store(); G.pickP = 0; sfx('ui'); showSelect(); }
const KEYS_HINT = $('coopkeys').innerHTML;
const two = () => duo() || !!G.vsOn;

// ---- online play (see net.js). The host's game carries on as it always does, with the friend as player 2;
// the friend's device only shows the host's game and sends its button presses.
const NET = {
  stage: $('stage'), canvas: $('c'), audio: audioStream, muted: isMuted,
  mode: () => G.mode,
  guestMenu: () => G.mode === 'select' && G.pickP === 1,          // the friend picks their own hero
  change() { if (G.mode === 'net') showNet(); if (G.mode === 'select') showSelect(); },
  // host: the friend arrived, or went
  guest(here) {
    if (here) {
      input.online = true; sfx('pick');
      if (['net', 'select', 'pet', 'setup'].includes(G.mode)) { G.pickP = 0; setMode('select'); showSelect(); }      // back to the hero screen, so they can pick too
      else if (G.vs) {
        // a versus fight is already on: the friend takes over player 2's hero from here, whoever had it (the computer included)
        G.vs.cpu[1] = null; input.coop = true;
        if (G.mode === 'play') banner('PLAYER 2 JOINED', 'THEY TAKE OVER PLAYER 2');
      }
      else if (G.mode === 'play') banner('PLAYER 2 JOINED', G.players.length > 1 ? '' : 'THEY CAN PLAY FROM THE NEXT STAGE');
    } else {
      if (G.mode === 'select') { G.pickP = 0; showSelect(); }
      else if (G.mode === 'play') {
        banner('PLAYER 2 LEFT', `ROOM ${net.code} IS STILL OPEN`);
        if (G.vs && G.vs.ph !== 'end') setMode('pause');        // nobody to fight: the match waits, and they can come back with the same code
      }
    }
  },
  // friend: now watching the host's game. This device's own game stops; its screens are about to be replaced by the host's.
  joined() { music(null); G.mode = 'guest'; input.coop = false; document.body.dataset.net = 'guest'; $('net').classList.add('hide'); },
  // friend: it is over. The page is loaded afresh, because this device's own menus were overwritten by the host's.
  closed(why) {
    const el = $('netend');
    el.innerHTML = `${why}<small>TAP TO CONTINUE</small>`; el.classList.remove('hide');
    const go = () => location.reload();
    setTimeout(() => { addEventListener('pointerdown', go); addEventListener('keydown', go); }, 400);
  },
};
function openNet() { G.netJoin = false; sfx('ui'); setMode('net'); showNet(); }
function showNet() {
  const s = net.state, idle = s === 'off' || s === 'error', join = G.netJoin && idle, room = net.role === 'host' && (s === 'waiting' || s === 'on');
  const err = s === 'error' ? `<span style="color:#ff8a7a">${net.error}</span><br>` : '';
  $('netmsg').innerHTML = join ? `${err}TYPE THE ROOM CODE YOUR FRIEND SEES ON THEIR SCREEN.`
    : idle ? `${err}PLAY WITH A FRIEND WHO IS ON ANOTHER PHONE OR COMPUTER.<br>ONE OF YOU HOSTS A GAME. THE OTHER JOINS IT WITH THE ROOM CODE.`
    : s === 'opening' ? 'OPENING A ROOM...'
    : s === 'joining' ? `JOINING ROOM ${net.code}...`
    : s === 'waiting' ? 'TELL YOUR FRIEND THIS ROOM CODE. THEY TAP PLAY ONLINE, THEN JOIN A GAME.<br>WAITING FOR THEM...'
    : 'PLAYER 2 IS CONNECTED. ROOM CODE:';
  $('netcode').textContent = net.code; $('netcode').classList.toggle('hide', !room);
  $('netjoin').classList.toggle('hide', !join);
  const btn = (k, on, text) => { const el = document.querySelector(`[data-net="${k}"]`); el.classList.toggle('hide', !on); if (text) el.textContent = text; };
  btn('host', idle && !join); btn('join', idle && !join); btn('go', join);
  btn('leave', !idle, s === 'waiting' ? 'CLOSE ROOM' : s === 'on' ? 'END ONLINE GAME' : 'CANCEL');
  btn('back', idle || room, room ? 'DONE' : 'BACK');
}
function netDo(k) {
  if (G.mode !== 'net') return;
  sfx('ui');
  if (k === 'host') net.host(NET);
  else if (k === 'join') { G.netJoin = true; $('netin').value = ''; }
  else if (k === 'go') { $('netin').blur(); net.join($('netin').value, NET); }
  else if (k === 'leave') net.leave();
  else if (G.netJoin && net.state !== 'joining') { G.netJoin = false; if (net.state === 'error') net.leave(); }
  else { G.pickP = 0; setMode('select'); showSelect(); return; }
  showNet();
}

// ---- choosing a pet (and, for the cat, her buff)
// Pets are bought in the pet shop with the coins picked up while playing. Freckles is free, and whichever pet
// was already picked before the shop opened stays owned. `G.petAt` is the pet being looked at; save.pet is the one coming along.
const COIN = 5;                                              // what one gold pickup is worth
const petOwned = (pet) => !STORY || G.allOpen || !PET_PRICES[pet.id] || (save.pets || []).includes(pet.id);
function thePet() { const pet = PETS.find((q) => q.id === save.pet); return pet && petOwned(pet) ? pet : PETS[0]; }
const shopPet = () => PETS.find((q) => q.id === G.petAt) || thePet();
function lookAtPet(pet) { G.petAt = pet.id; if (petOwned(pet)) { save.pet = pet.id; store(); } sfx('ui'); showPet(); }
function buyPet() {
  const pet = shopPet(), cost = PET_PRICES[pet.id];
  if (petOwned(pet)) return false;
  if (save.coins < cost) { sfx('warn'); $('pbuy').textContent = `NEED ${cost - save.coins} MORE COINS`; return true; }
  save.coins -= cost; save.pets.push(pet.id); save.pet = pet.id; store();
  sfx('coin'); sfx('super'); showPet();
  return true;
}
// a hero is open if it is one of the first six, or stage 6 has been beaten with the hero that unlocks it
const heroOpen = (c) => !c.by || G.allOpen || save.heroes.includes(c.id);
function unlockHeroes() {
  const ids = G.players.map((q) => q.def.id), fresh = NEW_HEROES.filter((c) => ids.includes(c.by) && !save.heroes.includes(c.id));
  for (const c of fresh) save.heroes.push(c.id);
  return fresh;
}
// a pet's picture: the photo if it has one, otherwise a snapshot of its model
function petPic(pet) {
  if (pet.img) return pet.img;
  const s = petPose(pet.id);
  return snapshot(renderer, 'pet:' + pet.id, s.object, s.at, s.from, 0x4a5a8a);
}
function showPet() {
  const pet = shopPet(), mine = petOwned(pet), cost = PET_PRICES[pet.id];
  $('ppic').style.backgroundImage = `url(${petPic(pet)})`; $('petname').textContent = pet.name; $('pkind').textContent = pet.kind;
  $('pmove').textContent = pet.move ? 'WITH YOUR SUPER: ' + pet.move : ''; $('pnote').textContent = pet.note;
  $('blist').classList.toggle('hide', pet.id !== 'cat');
  [...$('blist').children].forEach((el, i) => el.classList.toggle('sel', BUFFS[i].id === save.buff));
  [...$('pgrid').children].forEach((el, i) => {
    const q = PETS[i], own = petOwned(q);
    el.classList.toggle('sel', q.id === pet.id); el.classList.toggle('shut', !own);
    el.innerHTML = own ? '' : `<b>${PET_PRICES[q.id]}</b>`;
  });
  $('pbuy').classList.toggle('hide', mine); $('pbuy').classList.toggle('poor', !mine && save.coins < cost);
  if (!mine) $('pbuy').textContent = `BUY FOR ${cost} COINS`;
  $('pethead').textContent = STORY ? 'PET SHOP' : 'CHOOSE YOUR PET';
  if (STORY) $('pkeys').innerHTML = "ARROWS CHOOSE A PET. ATTACK BUYS IT.<br>SPECIAL CHANGES FRECKLES' BUFF.";
  $('pcoins').classList.toggle('hide', !STORY);
  if (STORY) $('pcoins').innerHTML = `COINS: ${save.coins}<small>PICK UP GOLD WHILE YOU PLAY.<br>EACH PIECE IS WORTH ${COIN} COINS.<br>COMING WITH YOU: ${thePet().name}</small>`;
}
function openPet() {
  if (!$('pgrid').children.length) PETS.forEach((pet) => {
    const el = document.createElement('button'); el.className = 'tile'; el.style.backgroundImage = `url(${petPic(pet)})`;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'pet') lookAtPet(pet); });
    $('pgrid').append(el);
  });
  G.petAt = thePet().id;
  showPet(); setMode('pet');
}
function stepPet(dx, dy) {
  const n = PETS.length, cols = 5, i = PETS.indexOf(shopPet());
  const to = dy ? (i + dy * cols + n) % n : Math.floor(i / cols) * cols + ((i % cols) + dx + cols) % cols;
  lookAtPet(PETS[Math.min(n - 1, to)]);
}
function stepBuff(dir) { const at = BUFFS.findIndex((q) => q.id === save.buff); save.buff = BUFFS[(at + dir + BUFFS.length) % BUFFS.length].id; store(); sfx('ui'); showPet(); }

// ---- choosing a stage and a difficulty
function showSetup() {
  G.resetArmed = false; $('streset').textContent = 'RESET PROGRESS';
  [...$('stlist').children].forEach((el, i) => {
    const open = i <= save.cleared, best = (save.best[save.diff] || {})[i];
    el.classList.toggle('sel', i === G.stageIdx); el.classList.toggle('locked', !open);
    el.lastChild.textContent = !open ? 'LOCKED' : best || '';
  });
  document.querySelectorAll('[data-diff]').forEach((el) => el.classList.toggle('on', el.dataset.diff === save.diff));
  $('ddesc').textContent = rules().note;
  $('strare').innerHTML = `EVERY STAGE ROLLS A LUCK NUMBER.<br>SOME NUMBERS MAKE SOMETHING RARE HAPPEN.<br>RARE EVENTS SEEN: <b>${save.rare.length} / ${RARE.length}</b>`
    + (STORY ? `<br><br>ENDINGS SEEN: <b>${save.ends.length} / ${2 ** ROUTES.length}</b><br>RIVAL: <b>${save.rival ? rname(save.rival) : 'NONE'}</b>${save.secret ? '<br>SECRET PATH: <b>FOUND</b>' : ''}` : '');
  const rec = (save.top[save.diff] || {})[G.stageIdx];
  $('stbest').textContent = rec ? `BEST SCORE ${String(rec.score).padStart(6, '0')}   BEST TIME ${Math.floor(rec.time / 60)}:${String(rec.time % 60).padStart(2, '0')}` : 'NOT BEATEN ON THIS DIFFICULTY YET';
}
function openSetup() { G.stageIdx = Math.min(save.cleared, LEVELS.length - 1); showSetup(); setMode('setup'); }       // starts on the furthest stage reached
function beginGame() {
  const go = () => startGame(G.stageIdx);
  if (save.helped) return go();
  save.helped = true; store(); showHelp(go);                                  // first time: the controls come up before the game does
}
function showHelp(next) { G.helpNext = next; helpPage(0); setMode('help'); }
function helpPage(i) { G.helpPage = i; G.helpT = 0.6; $('help1').classList.toggle('hide', i !== 0); $('help2').classList.toggle('hide', i !== 1); }

// ---- game over
const overItems = () => [...document.querySelectorAll('[data-ov]')].filter((el) => !el.classList.contains('hide'));
function showOver() { overItems().forEach((el, i) => el.classList.toggle('sel', i === G.overIdx)); }
function overDo(k) {
  sfx('ui');
  if (k === 'quit') { buildTitle(); setMode('title'); return; }
  if (k === 'easier') { const ks = Object.keys(DIFF); save.diff = ks[Math.max(0, ks.indexOf(save.diff) - 1)]; store(); }
  G.score = G.levelStartScore; G.lives = startLives(); G.power = 0; loadLevel(G.levelIdx);
}

// ---- versus: the winner's screen
const VM = [...document.querySelectorAll('[data-vm]')];
function showVsEnd() { VM.forEach((el, i) => el.classList.toggle('sel', i === G.vsEndIdx)); }
function vsEndDo(k) {
  sfx('ui');
  if (k === 'rematch') loadVersus();
  else if (k === 'heroes') { G.vsOn = true; G.pickP = 0; buildSelect(); setMode('select'); }       // versus stays switched on: both pick again
  else { buildTitle(); setMode('title'); }
}

// ---- the pause menu
const PM =[...document.querySelectorAll('[data-pm]')];
function showPause() {
  PM.forEach((el, i) => el.classList.toggle('sel', i === G.pauseIdx));
  PM[1].textContent = G.vs ? 'RESTART MATCH' : 'RESTART STAGE';
}
function pauseDo(k) {
  sfx('ui');
  if (k === 'resume') setMode('play');
  else if (k === 'restart' && G.vs) loadVersus();
  else if (k === 'restart') { G.score = G.levelStartScore; G.lives = startLives(); G.power = 0; loadLevel(G.levelIdx); }
  else if (k === 'help') showHelp(() => setMode('pause'));
  else if (k === 'settings') openOpts(() => setMode('pause'));
  else if (k === 'quit') { buildTitle(); setMode('title'); }
}
function wireMenus() {
  LEVELS.forEach((L, i) => {
    const el = document.createElement('button'); el.className = 'row'; el.innerHTML = `<i>${i + 1}</i><span>${L.name}</span><b></b>`;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (i <= save.cleared && G.mode === 'setup') { G.stageIdx = i; sfx('ui'); showSetup(); } });
    $('stlist').append(el);
  });
  document.querySelectorAll('[data-diff]').forEach((el) => el.addEventListener('pointerdown', (e) => { e.stopPropagation(); save.diff = el.dataset.diff; store(); sfx('ui'); showSetup(); }));
  // the list of enemy attacks, four to a stage, in the order the tips are written
  const keys = Object.keys(HINTS), hkeys = Object.keys(HARD_HINTS);
  const tip = (text, cls = '') => `<p${cls}>${text.replace(':', ':</b>').replace(/^/, '<b>')}</p>`;
  $('tiplist').innerHTML = LEVELS.map((L, i) => `<div><h4>STAGE ${i + 1}: ${L.name}</h4>${keys.slice(i * 4, i * 4 + 4).map((k) => tip(HINTS[k])).join('')}${hkeys.slice(i * 2, i * 2 + 2).map((k) => tip('HARD - ' + HARD_HINTS[k], ' class="hard"')).join('')}</div>`).join('');
  OPTS.forEach((O, i) => {
    const el = document.createElement('button'); el.className = 'orow'; el.innerHTML = `<span>${O.name}</span><b></b>`;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode !== 'settings') return; G.optIdx = i; const half = el.getBoundingClientRect(); stepOpt(i, O.bar && e.clientX < half.left + half.width * 0.6 ? -1 : 1); });
    $('olist').append(el);
  });
  $('oback').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'settings') { sfx('ui'); G.optBack(); } });
  // the code box: checked as it is typed, and again when Enter (or Done on a phone's keyboard) is pressed
  $('ocodein').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('ocodein').addEventListener('input', () => tryCode(false));
  $('ocodein').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') $('ocodein').blur(); });      // leaving the box checks it
  $('ocodein').addEventListener('change', () => tryCode(true));
  $('stopts').addEventListener('pointerdown', (e) => { e.stopPropagation(); sfx('ui'); openOpts(() => setMode('setup')); });
  // erase saved progress: asks once more before it does it
  $('streset').addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (!G.resetArmed) { G.resetArmed = true; $('streset').textContent = 'TAP AGAIN TO ERASE'; sfx('warn'); return; }
    Object.assign(save, { cleared: 0, best: {}, top: {}, hints: [], helped: false, rare: [], route: [], ends: [], rival: null, beaten: 0, secret: false, coins: 0, pets: ['cat'], heroes: [], pet: 'cat' }); store();
    if (!heroOpen(CHARACTERS[G.charIdx])) G.charIdx = 0;
    G.charIdx2 = undefined;
    if (G.menu && G.menu.kind === 'select') buildSelect();               // the hero room behind the screen shows the locks again
    G.stageIdx = 0; sfx('break'); showSetup();
  });
  document.querySelectorAll('[data-ov]').forEach((el) => el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'over' && G.overT <= 0) overDo(el.dataset.ov); }));
  $('stback').addEventListener('pointerdown', (e) => { e.stopPropagation(); sfx('ui'); openPet(); });
  BUFFS.forEach((B, i) => {
    const el = document.createElement('button'); el.className = 'row'; el.innerHTML = `<span>${B.name}</span><b>${B.note}</b>`;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'pet') { save.buff = B.id; store(); sfx('ui'); showPet(); } });
    $('blist').append(el);
  });
  $('petback').addEventListener('pointerdown', (e) => { e.stopPropagation(); sfx('ui'); G.pickP = 0; showSelect(); setMode('select'); });
  $('pbuy').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'pet') buyPet(); });
  $('coopbtn').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'select') toggleCoop(); });
  $('vsbtn').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'select') toggleVs(); });
  $('cpubtn').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'select' && !net.p2) stepCpu(); });
  // online play: the button on the hero screen, the panel's buttons and its room code box
  $('netbtn').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'select') openNet(); });
  document.querySelectorAll('[data-net]').forEach((el) => el.addEventListener('pointerdown', (e) => { e.stopPropagation(); netDo(el.dataset.net); }));
  $('netin').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('netin').addEventListener('keydown', (e) => { if (e.key === 'Enter') netDo('go'); else if (e.key === 'Escape') $('netin').blur(); });
  $('netleave').addEventListener('pointerdown', (e) => { e.stopPropagation(); net.leave(); });
  PM.forEach((el, i) => el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'pause') { G.pauseIdx = i; pauseDo(el.dataset.pm); } }));
  VM.forEach((el) => el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (G.mode === 'vsend' && G.vsEndT <= 0) vsEndDo(el.dataset.vm); }));
}

function banner(text, sub = '', t = 2.2) {
  $('banner').innerHTML = text + (sub ? `<small>${sub}</small>` : '');
  $('banner').classList.remove('hide');
  G.bannerT = t;
}

function clearScene() { while (scene.children.length) scene.remove(scene.children[0]); Pets.reset(); }

// ---------------------------------------------------------------- menus: title, character select and story cards
// All three are small 3D scenes of their own. G.menu says which one is showing.
function emptyStage() {
  clearScene();
  if (camera.view) camera.clearViewOffset();
  G.fighters = []; G.shots = []; G.strikes = []; G.waves = []; G.parts = []; G.pickups = []; G.emitters = emitList(); G.rides = [];
  G.player = null; G.players = []; G.finale = null; G.arena = null; G.boss = null; G.cine = null; G.world = null; G.lamps = []; G.shake = 0;
  vsOff();
}
// a stage's scenery with nobody in it
function stageSet(i) {
  emptyStage();
  G.world = buildWorld(scene, LEVELS[i]);
  setShadowDir(G.world.sunOff);
  G.world.fx = FXAPI;
  G.lamps = G.world.lights.length ? [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 10, 1.6); scene.add(l); return l; }) : [];
}
// a posed figure with proper shadows: the same fighter object the game uses, just never given a turn
function extra(def, x, z, face, pose, p = 0, o = {}) {
  const f = spawnFighter({ hp: 1, ...def }, 'enemy', x, z);
  f.face = face; f.state = 'move'; f.pose = pose; f.dur = 1; f.st = p; f.y = o.y || 0; f.sink = o.sink || 0;
  if (o.yaw !== undefined) f.yaw = o.yaw;
  if (o.blade) f.bladeOn = true;
  return f;
}

// ---- title: the logo over a slow flight down Neon Retro City
function buildTitle() {
  stageSet(0);
  G.menu = { kind: 'title', t: 0 };
}

// ---- character select: six heroes on lit pedestals; the chosen one steps down and shows off
const GAP = 1.65, SHOW = [['idle', 0.7], ['atk1', 0.28], ['atk2', 0.3], ['atk3', 0.55], ['idle', 0.35], ['special', 0.8], ['idle', 0.3], ['victory', 1.6]];
const SHOW_T = SHOW.reduce((a, s) => a + s[1], 0);
function buildSelect() {
  emptyStage();
  scene.background = new THREE.Color(0x0a0716); scene.fog = new THREE.Fog(0x0a0716, 18, 44);
  scene.add(new THREE.AmbientLight(0xc8ceff, 1.3));
  const d = new THREE.DirectionalLight(0xffffff, 2.0); d.position.set(-4, 9, 8); scene.add(d);
  setShadowDir([-3, 12, 5]);
  const floorT = mkTex('sel-floor', 64, 64, (g) => { g.fillStyle = '#17122e'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#231b46'; g.fillRect(0, 0, 64, 2); g.fillRect(0, 0, 2, 64); g.fillStyle = '#1c1638'; g.fillRect(8, 8, 48, 48); });
  const more = (CHARACTERS.length - 6) * GAP, wide = 48 + more;          // the room is longer when there are more than six heroes
  floorT.repeat.set(wide / 2, 9);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(wide, 18), new THREE.MeshLambertMaterial({ map: floorT })); floor.rotation.x = -Math.PI / 2; floor.position.x = more / 2; scene.add(floor);
  const wallT = mkTex('sel-wall', 64, 128, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#07050f'); gr.addColorStop(0.7, '#1c1440'); gr.addColorStop(1, '#3a1f6a'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 6, 128);
  });
  wallT.repeat.set(wide / 4.8, 1);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(wide, 13), new THREE.MeshBasicMaterial({ map: wallT, fog: false })); wall.position.set(more / 2, 6.5, -5.2); scene.add(wall);
  scene.add(B(wide, 0.1, 0.16, 0xff3df2, more / 2, 0.05, -5.0, true), B(wide, 0.1, 0.16, 0x35e0ff, more / 2, 0.05, 4.2, true));
  const peds = CHARACTERS.map((c, i) => {
    const x = (i - 2.5) * GAP, open = heroOpen(c), col = open ? RING[c.id] : 0x4a4f66;
    scene.add(P(0.7, 0.8, 0.3, 0x2a2740, x, 0.15, 0, 8), P(0.56, 0.56, 0.02, 0x15131f, x, 0.305, 0, 8));
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 16), new THREE.MeshBasicMaterial({ color: col })); ring.position.set(x, 0.29, 0); scene.add(ring);
    const lit = pool(scene, x, 0.02, 0.6, 1.5, 1.7, col, 0.2);
    const f = extra({ ...c }, x, 0, 1, 'idle', 0, { yaw: -Math.PI / 2 + 0.5 });
    f.fwd = 0;
    if (!open) tintRig(f.rig, 0x10121c);                                 // not unlocked yet: a dark shape on its pedestal
    return { f, ring: ring.material, lit: lit.material, col: new THREE.Color(col), x, open };
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.25, 7, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.renderOrder = 5; scene.add(beam);
  const halo = pool(scene, 0, 2.2, -5.1, 4.2, 3.4, 0xffffff, 0.4, true);
  G.menu = { kind: 'select', t: 0, selT: 0, peds, beam, halo, camX: null };
  G.pickP = 0;
  if (G.fresh) { G.charIdx = CHARACTERS.findIndex((c) => c.id === G.fresh); G.fresh = null; }      // straight to the hero that was just unlocked
  showSelect();
}

// who is choosing a hero right now: player 1, or in a two-player game player 2 after them
const picking = () => (G.pickP ? G.charIdx2 : G.charIdx);
function showSelect() {
  const c = CHARACTERS[picking()], col = RING[c.id];
  const cpu = G.vsOn ? vsCpu() : 0;
  $('selhead').textContent = G.vsOn ? (cpu ? (G.pickP ? `VERSUS: THE COMPUTER'S HERO` : 'VERSUS: YOUR HERO') : `VERSUS: PLAYER ${G.pickP ? 2 : 1}'S HERO`) : duo() ? `PLAYER ${G.pickP ? 2 : 1}: CHOOSE YOUR HERO` : 'CHOOSE YOUR HERO';
  $('coopbtn').textContent = save.coop ? '2 PLAYERS' : '1 PLAYER'; $('coopbtn').classList.toggle('on', save.coop);
  $('coopbtn').classList.toggle('hide', net.p2 || !!G.vsOn);           // the second player is the friend online; a versus fight is always two
  $('vsbtn').textContent = G.vsOn ? 'VERSUS: ON' : 'VERSUS'; $('vsbtn').classList.toggle('on', !!G.vsOn);
  $('cpubtn').classList.toggle('hide', !G.vsOn || net.p2);            // online, player 2 is the friend
  $('cpubtn').textContent = cpu ? `P2: COMPUTER, ${CPU[cpu].name}` : 'P2: A PLAYER'; $('cpubtn').classList.toggle('on', !!cpu);
  $('coopkeys').classList.toggle('hide', net.p2 ? !G.vsOn : !(save.coop || G.vsOn));
  // on a touch screen there is one set of buttons: a second person needs a controller
  // (online, both devices show these same words, so they are written for either reader)
  $('coopkeys').innerHTML = net.p2 ? 'ONLINE VERSUS: THE HOST IS PLAYER 1.<br>THE FRIEND WHO JOINED IS PLAYER 2.' : cpu ?'YOU FIGHT THE COMPUTER, AND PICK ITS HERO TOO.<br>THE P2 BUTTON CHANGES HOW GOOD IT IS.'
    : G.vsOn && matchMedia('(pointer: coarse)').matches ? 'PLAYER 2 NEEDS A CONTROLLER.<br>NO CONTROLLER? THE P2 BUTTON BRINGS IN THE COMPUTER.' : KEYS_HINT;
  $('netbtn').textContent = net.p2 ? 'ONLINE: 2 PLAYERS' : net.role === 'host' && net.state === 'waiting' ? `ROOM ${net.code}: WAITING` : 'PLAY ONLINE';
  $('netbtn').classList.toggle('on', net.p2);
  $('stage').style.setProperty('--hero', css(col));
  const open = heroOpen(c), by = CHARACTERS.find((q) => q.id === c.by);
  $('spanel').classList.toggle('locked', !open);
  $('cname').textContent = c.name;
  $('creal').textContent = open ? c.real : 'LOCKED';
  $('cdesc').textContent = c.desc;
  $('clock').innerHTML = open ? '' : `LOCKED. BEAT STAGE 6 AS<br>${by.name}${heroOpen(by) ? '' : ' (ALSO LOCKED)'} TO UNLOCK.`;
  $('cface').style.backgroundImage = `url(${portrait(renderer, c.look, col)})`;
  $('cface').style.filter = open ? '' : 'brightness(.12)';
  const pips = (v) => `<div class="pips">${[1, 2, 3, 4, 5].map((i) => `<i${i <= v ? ' class="on"' : ''}></i>`).join('')}</div>`;
  const rate = (v, lo, hi) => clamp(Math.round(1 + ((v - lo) / (hi - lo)) * 4), 1, 5);
  $('cstats').innerHTML = `<span>HEALTH</span>${pips(rate(c.hp, 95, 135))}<span>SPEED</span>${pips(rate(c.speed, 4.2, 6.6))}<span>POWER</span>${pips(rate(c.power, 0.9, 1.3))}<span>REACH</span>${pips(rate(c.reach, 1.3, 1.75))}`;
  const mv = c.moves;
  $('cmoves').innerHTML = [['COMBO', mv.combo], ['HEAVY', mv.heavy], ['DASH', mv.dash], ['AIR', mv.air], ['SPECIAL', c.special], ['SUPER', c.super]].map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('') + (c.fly ? '<em>CAN FLY: HOLD JUMP</em>' : '');
  $('cdots').innerHTML = CHARACTERS.map((q, i) => `<i class="${i === picking() ? 'on' : heroOpen(q) ? '' : 'shut'}"></i>`).join('');
  if (G.menu && G.menu.kind === 'select') G.menu.selT = 0;
}

// small helpers for scripting the animated cards
const kk = (t, a, b) => clamp((t - a) / (b - a), 0, 1);                       // how far through the stretch from a to b
const pose = (f, name, st = 0) => { f.pose = name; f.st = st; };
const run = (f, x0, z0, x1, z1, k, dt, rate = 0.5) => { f.x = lerp(x0, x1, k); f.z = lerp(z0, z1, k); f.y = 0; f.pose = 'walk'; f.anim += dt * rate; f.face = x1 >= x0 ? 1 : -1; };
const cue = (m, t, key, at) => (t >= at && !m['_' + key] ? (m['_' + key] = true) : false);       // true once, when the scene reaches `at`

// the sewer under the plaza: a brick tunnel with a channel of glowing slime, built below ground for the ending
function sewerTunnel(x) {
  const brick = mkTex('cut-brick', 64, 64, (g) => {
    g.fillStyle = '#141a18'; g.fillRect(0, 0, 64, 64);
    for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { g.fillStyle = ['#1f2a26', '#24302b', '#1a2420'][(i + j * 2 + 9) % 3]; g.fillRect(i * 16 + (j % 2) * 8 + 1, j * 8 + 1, 14, 6); }
    g.fillStyle = 'rgba(125,255,107,.10)'; for (let i = 0; i < 6; i++) g.fillRect((i * 23) % 64, 40 + (i * 7) % 20, 2, 12);
  });
  brick.repeat.set(7, 2);
  const box = new THREE.Mesh(new THREE.BoxGeometry(14, 3.3, 3.6), new THREE.MeshBasicMaterial({ map: brick, side: THREE.BackSide, fog: false })); box.position.set(x - 1.5, -4.15, -5.2); scene.add(box);
  scene.add(B(14, 0.05, 1.0, 0x7dff6b, x - 1.5, -5.77, -5.2, true), B(14, 0.06, 1.3, 0x2a5a2a, x - 1.5, -5.78, -5.2));
  for (const dx of [-6, -2.5, 1, 4]) { const p1 = pool(scene, x + dx, -5.2, -6.96, 1.6, 1.2, 0x7dff6b, 0.22, true); p1.material.fog = false; }
  scene.add(P(0.16, 0.16, 14, 0x0e1412, x - 1.5, -2.9, -6.6, 8).rotateZ(Math.PI / 2), P(0.1, 0.1, 14, 0x0e1412, x - 1.5, -3.3, -6.7, 8).rotateZ(Math.PI / 2));
  const l = new THREE.PointLight(0x7dff6b, 5, 9, 1.4); l.position.set(x - 1.5, -4.6, -4.6); scene.add(l);
  // a shaft of light down from the open drain
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 3.3, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); shaft.position.set(x, -4.15, -5.2); scene.add(shaft);
}

// ---- story cards: each one is a posed scene set in the stage it belongs to
// cast: [who, x offset, z, facing, pose, how far through the pose, { y, sink, v }]. 'hero' is the chosen fighter.
const HERO_ROW = [[-1.6, -0.6], [0.2, 0.9], [2.1, -1.0], [3.6, 0.7], [-3.2, 1.2], [5.2, -0.4]];
const CARDS = {
  // An animated card has `shots` (camera set-ups, each ending at time `t`), `dur`, and `act` to move the cast. `cues` say when each caption line appears.
  robbery: { level: 0, x: 0.7, dur: 10.6, cues: [0, 6.5],
    shots: [
      { t: 3.5, cam: [0.4, 2.6, 6.0], cam2: [0.4, 2.3, 4.6], at: [0.2, 1.6, -6.3], fov: 42, focus: 0 },           // the shop front
      { t: 6.5, cam: [4.4, 1.0, 3.4], cam2: [3.8, 1.0, 2.8], at: [1.0, 2.0, -0.6], fov: 44, focus: 1 },            // low, by the bikers in the road
      { t: 8.5, cam: [-3.6, 1.6, 6.4], cam2: [-4.0, 1.6, 6.0], at: [-7.0, 1.5, 0.6], fov: 38, focus: -6 },        // the hero arrives
      { t: 99, cam: [-9.4, 2.5, 3.4], cam2: [-9.0, 2.3, 3.2], at: [0.8, 1.1, -0.4], fov: 40, focus: -3 },          // over the hero's shoulder
    ],
    cast: [['biker', -0.9, -6.7, 1, 'idle', 0, { v: 0 }], ['bikerGun', 0.5, -6.7, 1, 'idle', 0, { v: 1 }], ['biker', 1.9, -6.7, 1, 'idle', 0, { v: 2 }], ['hero', -10.5, 0.6, 1, 'walk']],
    setup(W, m) {
      const x = m.def.x;
      // the window, whole for one more second
      const glassT = mkTex('cut-glass', 64, 32, (g) => { const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, '#fff2c8'); gr.addColorStop(0.5, '#35e0ff'); gr.addColorStop(1, '#2a2038'); g.fillStyle = gr; g.fillRect(0, 0, 64, 32); g.fillStyle = 'rgba(10,8,20,.75)'; for (let i = 0; i < 6; i++) g.fillRect(3 + i * 10, 16 + (i * 5) % 7, 7, 16); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, 64, 1); g.fillRect(6, 3, 2, 26); g.fillRect(40, 3, 1, 26); });
      m.glass = new THREE.Mesh(new THREE.PlaneGeometry(5.55, 1.95), new THREE.MeshBasicMaterial({ map: glassT })); m.glass.position.set(0.66, 1.5, -6.28); scene.add(m.glass);
      // what they are carrying off
      m.loot = [0, 2].map((i) => { const g = new THREE.Group(); g.add(B(0.6, 0.34, 0.4, 0x4a3a2a), B(0.5, 0.07, 0.1, 0xff3df2, 0, 0.21, 0.08, true), B(0.4, 0.07, 0.1, 0x35e0ff, 0.04, 0.21, -0.1, true)); scene.add(g); return { g, f: m.cast[i] }; });
      for (const f of m.cast.slice(0, 3)) f.hidden = true;
      W.alarmOff = true;
      m.spots = [[-1.0, -0.9], [0.9, 0.3], [2.6, -1.3]];
    },
    act(m, t, dt) {
      const x = m.def.x, [a, g, c, hero] = m.cast, once = (key, at) => (t >= at && !m[key] ? (m[key] = true) : false);
      if (once('smash', 1.1)) {
        scene.remove(m.glass); sfx('break'); sfx('boom'); G.white = 0.35; G.world.alarmOff = false;
        flash(0.66, 1.5, -6.0, 0xffffff, 4, { life: 0.14 });
        for (let i = 0; i < 38; i++) part(0.66 + rand(-2.6, 2.6), rand(0.5, 2.5), -6.2, pick([0xbfe6ff, 0xdff4ff, 0x9fd8ff]), rand(-2, 2), rand(0, 5), rand(3, 8), rand(0.06, 0.18), rand(0.7, 1.2), true);
      }
      if (t > 1.1 && Math.floor(t / 0.5) !== Math.floor((t - dt) / 0.5) && t < 6.5) sfx('beep');           // the alarm
      // out through the window one after another, then into the road
      [a, g, c].forEach((f, i) => {
        const t0 = 1.35 + i * 0.42, wx = f.x0 ?? (f.x0 = f.x), [sx, sz] = m.spots[i];
        if (t < t0) return;
        f.hidden = false;
        if (t < t0 + 0.45) { const k = (t - t0) / 0.45; f.pose = 'air'; f.st = 0.5; f.x = wx + k * 0.3; f.z = lerp(-6.7, -4.6, k); f.y = 0.9 * (1 - k) + Math.sin(k * Math.PI) * 0.8; f.face = 1; if (once('land' + i, t0 + 0.42)) { dust(f.x, -4.6, 3); sfx('hit'); } }
        else if (t < t0 + 1.5) { const k = (t - t0 - 0.45) / 1.05; f.y = 0; f.pose = 'walk'; f.x = lerp(wx + 0.3, x + sx - 0.7, k); f.z = lerp(-4.6, sz, k); f.anim += dt * 0.8; f.face = 1; }
        else if (t < 8.7) { f.x = x + sx - 0.7; f.z = sz; f.y = 0; f.face = 1; f.pose = i === 1 ? (t > 3.9 && t < 5.6 ? 'fireup' : 'idle') : t > 3.7 && t < 6.2 ? 'taunt' : 'idle'; f.st = 0.5; }
        else { f.face = -1; f.pose = 'windup'; f.st = 0.5; }                                              // they have seen the hero
      });
      // three shots into the air
      for (const [k, at] of [['s1', 4.1], ['s2', 4.55], ['s3', 5.0]]) if (once(k, at)) {
        const mx = g.x + 0.25, my = 2.5;
        sfx('laser'); flash(mx, my, g.z, 0xff3355, 1.5, { life: 0.1 });
        part(mx, my, g.z, 0xff3355, rand(-0.6, 0.6), 22, 0, 0.14, 0.5, true, 0); part(mx, my - 0.3, g.z, 0xffb0c0, 0, 22, 0, 0.09, 0.5, true, 0);
      }
      for (const L of m.loot) {
        const f = L.f, up = f.pose === 'taunt';
        L.g.visible = !f.hidden; L.g.position.set(f.x + f.face * (up ? 0.1 : 0.5), f.y + (up ? 2.25 + Math.sin(t * 9) * 0.06 : 1.15), f.z + 0.15);
        if (t > 8.7) L.g.position.set(f.x + 0.6, 0.2, f.z + 0.5);                                         // dropped, to free their hands
      }
      if (once('turn', 8.7)) sfx('warn');
      // the hero walks in under the street lamp and squares up
      if (t < 6.3) { hero.x = x - 10.5; hero.pose = 'walk'; }
      else if (t < 8.3) { const k = (t - 6.3) / 2.0; hero.x = lerp(x - 10.5, x - 6.6, k); hero.pose = 'walk'; hero.anim += dt * 0.4; }
      else { hero.x = x - 6.6; hero.pose = 'idle'; }
    } },
  usb: { level: 0, x: 130, dur: 7.6, cues: [0, 4.8],
    shots: [
      { t: 2.6, cam: [-0.6, 2.4, 9.4], cam2: [-0.2, 2.2, 8.6], at: [0.6, 1.0, 0], fov: 38 },                 // Tri Bomb goes down
      { t: 4.8, cam: [1.0, 1.2, 4.8], cam2: [0.6, 1.5, 4.4], at: [-1.4, 1.5, 0.7], fov: 42 },                // the hero picks it up
      { t: 99, cam: [-1.2, 1.2, 8.0], cam2: [-1.2, 1.5, 7.4], at: [-1.1, 2.6, 0.6], fov: 46 },               // the map opens
    ],
    cast: [['hero', -3.4, 0.7, 1, 'idle'], ['tribomb', 2.7, -0.4, -1, 'hurt', 0]],
    setup(W, m) {
      m.usb = new THREE.Group(); m.usb.add(B(0.3, 0.6, 0.12, 0xffffff, 0, 0, 0, true), B(0.2, 0.2, 0.1, 0x9aa0a8, 0, 0.4, 0)); m.usb.scale.setScalar(0.9); m.usb.visible = false; scene.add(m.usb);
      // the map of light: streets, blocks, and the factory marked
      const tex = mkTex('cut-map', 128, 80, (g) => {
        g.fillStyle = 'rgba(6,30,44,.72)'; g.fillRect(0, 0, 128, 80);
        g.strokeStyle = 'rgba(53,224,255,.35)'; g.lineWidth = 1; for (let i = 0; i <= 128; i += 8) { g.beginPath(); g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, 80); g.stroke(); } for (let j = 0; j <= 80; j += 8) { g.beginPath(); g.moveTo(0, j + 0.5); g.lineTo(128, j + 0.5); g.stroke(); }
        g.fillStyle = 'rgba(53,224,255,.55)'; for (const [x, y, w, h] of [[6, 10, 14, 10], [26, 8, 10, 16], [8, 30, 18, 8], [34, 34, 12, 12], [10, 52, 12, 14], [30, 56, 16, 10], [56, 12, 10, 10], [58, 48, 12, 18]]) g.fillRect(x, y, w, h);
        g.strokeStyle = '#ffe14a'; g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(18, 70); g.lineTo(18, 46); g.lineTo(50, 46); g.lineTo(50, 28); g.lineTo(88, 28); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#ffffff'; g.fillRect(15, 67, 6, 6);
        g.fillStyle = '#ff5a4a'; g.fillRect(84, 22, 30, 18); g.fillRect(88, 10, 5, 12); g.fillRect(97, 6, 5, 16); g.fillRect(106, 12, 5, 10); g.fillStyle = '#ffd23f'; for (let i = 0; i < 4; i++) g.fillRect(88 + i * 7, 28, 4, 5);
        g.fillStyle = '#ffffff'; g.font = 'bold 11px monospace'; g.textAlign = 'center'; g.fillText('FACTORY', 98, 54);
        g.fillStyle = 'rgba(255,255,255,.07)'; for (let j = 0; j < 80; j += 2) g.fillRect(0, j, 128, 1);
        g.strokeStyle = '#35e0ff'; g.lineWidth = 2; g.strokeRect(1, 1, 126, 78);
      });
      m.map = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.map.visible = false; m.map.renderOrder = 6; scene.add(m.map);
      m.pin = flatMesh(TEX.ring, 0xff5a4a, 1); m.pin.rotation.x = 0; m.pin.visible = false; m.pin.renderOrder = 7; scene.add(m.pin);
      m.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.05, 1, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x35e0ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.beam.visible = false; scene.add(m.beam);
    },
    act(m, t, dt) {
      const x = m.def.x, [hero, tb] = m.cast, u = m.usb;
      if (t < 0.6) { pose(tb, 'hurt'); tb.anim += dt * 2; } else { pose(tb, 'down', kk(t, 0.6, 0.95)); if (cue(m, t, 'fall', 0.9)) { dust(tb.x, tb.z, 10); sfx('boom'); } }
      // the stick pops out of him and skids up the road
      if (t >= 0.75 && t < 2.3) {
        const k = kk(t, 0.75, 2.3), e = 1 - (1 - k) * (1 - k);
        u.visible = true; u.position.set(lerp(tb.x - 0.7, x - 1.3, e), 0.16 + Math.abs(Math.sin(k * 10)) * 0.3 * (1 - k), 0.8); u.rotation.set(Math.PI / 2, 0, t * 16 * (1 - k));
        if (cue(m, t, 'pop', 0.75)) sfx('pick');
        if (Math.random() < 0.5 * (1 - k)) spark(u.position.x, 0.15, 0.8, false, 0xffe14a);
      } else if (t >= 2.3 && t < 3.7) { u.position.set(x - 1.3, 0.16, 0.8); u.rotation.set(Math.PI / 2, 0, 0.4); if (Math.random() < 0.2) part(x - 1.3 + rand(-0.3, 0.3), 0.2, 0.8, 0xffffff, 0, rand(0.5, 1.5), 0, 0.05, 0.5, true, 0); }
      // the hero walks over, picks it up and holds it high
      if (t < 2.6) pose(hero, 'idle');
      else if (t < 3.4) run(hero, x - 3.4, 0.7, x - 1.9, 0.75, kk(t, 2.6, 3.4), dt);
      else if (t < 3.9) pose(hero, 'crouch', 0.5);
      else { pose(hero, 'victory', 0.5); if (cue(m, t, 'got', 3.9)) { sfx('pick'); flash(hero.x + 0.2, 2.5, 0.9, 0xffffff, 1.6, { life: 0.2 }); } }
      if (t >= 3.7) { const k = kk(t, 3.7, 4.1); u.position.set(lerp(x - 1.3, hero.x + 0.3, k), lerp(0.16, 2.5, k), lerp(0.8, hero.z + 0.15, k)); u.rotation.set(0, t * 2, 0); }
      if (t >= 4.8) {
        const k = kk(t, 4.8, 5.5), s = k * (2 - k);
        if (cue(m, t, 'map', 4.8)) sfx('special');
        m.map.visible = m.beam.visible = m.pin.visible = true;
        m.map.position.set(u.position.x, 2.75 + 1.25 * s, u.position.z); m.map.scale.set(Math.max(0.02, s), Math.max(0.02, s) * (0.96 + Math.sin(t * 30) * 0.02), 1);
        m.beam.position.set(u.position.x, 2.6 + 0.55 * s, u.position.z); m.beam.scale.set(s, 0.05 + 1.1 * s, s);
        m.pin.position.set(m.map.position.x + 0.9 * s, m.map.position.y + 0.26 * s, m.map.position.z + 0.02); m.pin.scale.setScalar((0.5 + ((t * 1.6) % 1) * 0.9) * s); m.pin.material.opacity = 1 - ((t * 1.6) % 1) * 0.8;
        if (Math.floor(t * 1.6) !== Math.floor((t - dt) * 1.6) && k >= 1) sfx('beep');
      }
    } },
  factory: { level: 1, x: 40, cam: [-1.0, 2.5, 10.6], at: [0.8, 1.3, -1.0], fov: 40,
    cast: [['hero', -3.2, 0.6, 1, 'idle'], ['robot', 0.6, -0.8, -1, 'walk', 0], ['robotGun', 2.2, 1.0, -1, 'windup', 0.5, { v: 1 }], ['robot', 3.8, -1.6, -1, 'walk', 0, { v: 2 }], ['robot', 5.4, 0.3, -1, 'walk', 0, { v: 1 }]] },
  nick: { level: 1, x: 130, dur: 7.6, cues: [0, 3.4],
    shots: [
      { t: 2.8, cam: [-0.4, 2.4, 10.4], cam2: [0, 2.2, 9.4], at: [0.8, 1.4, -0.6], fov: 40 },                // he drops to one knee
      { t: 5.2, cam: [-3.0, 1.5, 5.6], cam2: [-2.6, 1.6, 5.0], at: [2.2, 2.6, -4.4], fov: 46 },              // he points at the screen
      { t: 99, cam: [-2.5, 1.7, 8.6], cam2: [-3.4, 1.7, 8.2], at: [-3.4, 1.3, 0.3], fov: 40 },               // the hero runs for the door
    ],
    cast: [['hero', -2.6, 0.4, 1, 'idle'], ['nick', 1.8, -0.6, -1, 'hurt', 0]],
    setup(W, m) {
      const x = m.def.x, nick = m.cast[1];
      for (const q of nick.rig.tags.helmet || []) q.visible = false;
      for (const q of nick.rig.tags.hair || []) q.visible = true;
      m.gun = new THREE.Group(); m.gun.add(B(1.1, 0.12, 0.12, 0x23292a), B(0.3, 0.3, 0.1, 0x3a4644, -0.3, -0.12, 0), B(0.2, 0.06, 0.14, 0x35e0ff, 0.4, 0, 0, true)); scene.add(m.gun);
      // what comes up on the big screen: a pirate ship at sunset
      const ship = mkTex('cut-ship', 128, 72, (g) => {
        const sky = g.createLinearGradient(0, 0, 0, 50); sky.addColorStop(0, '#3a1f5a'); sky.addColorStop(0.6, '#e8703a'); sky.addColorStop(1, '#ffd27a'); g.fillStyle = sky; g.fillRect(0, 0, 128, 50);
        g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(96, 46, 12, 0, 7); g.fill();
        g.fillStyle = '#1c2a5a'; g.fillRect(0, 50, 128, 22); g.fillStyle = 'rgba(255,200,140,.4)'; for (let i = 0; i < 9; i++) g.fillRect(8 + i * 14, 54 + (i % 3) * 5, 8, 1);
        g.fillStyle = '#3a2414'; g.beginPath(); g.moveTo(26, 44); g.lineTo(96, 44); g.lineTo(88, 58); g.lineTo(36, 58); g.closePath(); g.fill(); g.fillStyle = '#6b4a2a'; g.fillRect(30, 46, 62, 2);
        g.fillStyle = '#2a1a0e'; g.fillRect(48, 10, 2, 34); g.fillRect(70, 14, 2, 30);
        g.fillStyle = '#ece6d6'; g.fillRect(38, 14, 22, 12); g.fillRect(40, 28, 18, 12); g.fillRect(62, 18, 18, 10); g.fillRect(63, 30, 16, 10);
        g.fillStyle = '#15151a'; g.fillRect(50, 4, 14, 8); g.fillStyle = '#ffffff'; g.fillRect(54, 6, 5, 3); g.fillRect(53, 9, 7, 1);
        g.fillStyle = 'rgba(255,255,255,.06)'; for (let j = 0; j < 72; j += 2) g.fillRect(0, j, 128, 1);
        g.strokeStyle = '#ff5a4a'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 125, 69);
      });
      m.screen = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.5), new THREE.MeshBasicMaterial({ map: ship, fog: false })); m.screen.position.set(x + 1.8, 3.1, -4.35); m.screen.visible = false; scene.add(m.screen);
      m.noise = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.5), new THREE.MeshBasicMaterial({ color: 0xdff4ff, fog: false })); m.noise.position.set(x + 1.8, 3.1, -4.33); m.noise.visible = false; scene.add(m.noise);
    },
    act(m, t, dt) {
      const x = m.def.x, [hero, nick] = m.cast;
      // beaten: staggers, drops to a knee, and the rifle goes spinning across the floor
      if (t < 0.8) { pose(nick, 'hurt'); nick.anim += dt * 2; }
      else if (t < 2.9) pose(nick, 'crouch', 0.5);
      else { nick.yaw = Math.PI / 2 + 0.25; pose(nick, 'point', 0.5); }                                // turned to the wall of screens, arm out
      if (cue(m, t, 'knee', 0.8)) { dust(nick.x, nick.z, 6); sfx('hit'); }
      const k = kk(t, 0.8, 2.0), e = 1 - (1 - k) * (1 - k);
      m.gun.position.set(lerp(nick.x - 0.4, x + 4.9, e), t < 0.8 ? 1.2 : 0.1 + Math.abs(Math.sin(k * 7)) * 0.35 * (1 - k), lerp(nick.z + 0.3, 1.6, e)); m.gun.rotation.y = e * 9; m.gun.rotation.z = t < 0.8 ? 0.3 : 0;
      if (k > 0 && k < 1 && Math.random() < 0.4) spark(m.gun.position.x, 0.12, m.gun.position.z, false, 0xffe14a);
      if (cue(m, t, 'clat1', 1.2) || cue(m, t, 'clat2', 1.7)) sfx('hit');
      // the screen cuts to static, then to the ship
      if (t >= 3.4) { m.screen.visible = true; m.noise.visible = t < 3.75 && Math.floor(t * 30) % 2 === 0; if (cue(m, t, 'scr', 3.4)) { sfx('laser'); sfx('beep'); } }
      // the hero has seen enough
      if (t < 5.2) { pose(hero, 'idle'); hero.face = 1; }
      else if (t < 5.5) { pose(hero, 'idle'); hero.face = -1; }
      else run(hero, x - 2.6, 0.4, x - 11, 0.4, kk(t, 5.5, 7.6), dt, 0.9);
    } },
  boarding: { level: 2, x: 20, dur: 7.8, cues: [0, 5.2],
    shots: [
      { t: 2.5, cam: [-5, 5.2, 18], cam2: [-2, 4.6, 16], at: [3, 3.0, -6], fov: 44 },                        // the ship, the kraken round it
      { t: 5.2, cam: [-1.0, 2.6, 11.6], cam2: [-0.6, 2.3, 10.8], at: [-1.2, 2.4, -0.4], fov: 44 },           // the hero swings in
      { t: 99, cam: [0.2, 1.4, 6.0], cam2: [0.6, 1.5, 5.4], at: [3.2, 1.5, -0.6], fov: 44 },                 // cutlasses out
    ],
    cast: [['hero', -12, 0.4, 1, 'air', 0.5, { y: 6 }], ['pirate', 1.6, -0.4, -1, 'idle', 0], ['pirateGun', 3.2, 0.9, -1, 'idle', 0, { v: 1 }], ['pirate', 4.6, -1.5, -1, 'idle', 0, { v: 2 }]],
    setup(W, m) { m.rope = B(1, 0.07, 0.07, 0xc9a45c); scene.add(m.rope); m.rope.visible = false; },
    act(m, t, dt) {
      const x = m.def.x, [hero, a, g, c] = m.cast, px = x - 5.4, py = 12.5, L = 9.6;
      if (t < 2.5) { hero.hidden = true; }
      else if (t < 4.25) {
        // a pendulum swing in from off the left of the frame
        const k = kk(t, 2.5, 4.25), ang = lerp(-1.05, 0.36, k * k * (3 - 2 * k));
        hero.hidden = false; pose(hero, 'air', 0.5); hero.face = 1;
        hero.x = px + Math.sin(ang) * L; hero.y = py - Math.cos(ang) * L - 2.0; hero.z = 0.4;
        const hx = hero.x + 0.15, hy = hero.y + 2.05, dx = px - hx, dy = py - hy, d = Math.hypot(dx, dy);
        m.rope.visible = true; m.rope.position.set((px + hx) / 2, (py + hy) / 2, 0.4); m.rope.scale.x = d; m.rope.rotation.z = Math.atan2(dy, dx);
        if (cue(m, t, 'whoosh', 2.6)) sfx('swing');
      } else if (t < 4.6) {
        const k = kk(t, 4.25, 4.6), x0 = px + Math.sin(0.36) * L, y0 = py - Math.cos(0.36) * L - 2.0;
        pose(hero, 'air', 0.3); hero.x = lerp(x0, x - 1.4, k); hero.y = Math.max(0, y0 * (1 - k * k) + Math.sin(k * Math.PI) * 0.5);
        m.rope.rotation.z += dt * 1.2; m.rope.position.x -= dt * 2.5; m.rope.position.y += dt * 1.5;             // the rope swings away
      } else {
        m.rope.visible = false; hero.y = 0; hero.x = x - 1.4;
        if (cue(m, t, 'land', 4.6)) { dust(hero.x, hero.z, 8); sfx('boom'); }
        pose(hero, t < 5.0 ? 'crouch' : 'idle', 0.5);
      }
      // the crew turn, and the cutlasses come up
      [a, g, c].forEach((f, i) => { if (t > 5.45 + i * 0.3) { pose(f, 'windup', 0.5); if (cue(m, t, 'draw' + i, 5.45 + i * 0.3)) { sfx('swing'); flash(f.x - 0.5, 1.9, f.z + 0.2, 0xffffff, 1.6, { tex: 'arc', life: 0.14, rot: 0.8, flip: -1 }); } } else pose(f, 'idle'); });
    } },
  explode: { level: 2, x: 126, dur: 6.2, auto: true, cues: [0],
    shots: [
      { t: 2.4, cam: [-1.5, 2.6, 10.6], cam2: [-1.0, 2.4, 9.8], at: [0.6, 1.4, -1.2], fov: 42 },              // the fuse, and the run for the rail
      { t: 99, cam: [-2, 4.2, 19], cam2: [-2, 5.4, 25], at: [0, 3.0, -3], fov: 44 },                         // the whole ship goes up
    ],
    cast: [['hero', -0.4, 0.2, 1, 'idle']],
    setup(W, m) {
      const x = m.def.x;
      W.burn = 1;
      for (const [dx, dz, up] of [[3.4, -2.5, 0], [4.2, -2.4, 0], [3.8, -2.0, 0], [3.8, -2.4, 0.62]]) scene.add(P(0.3, 0.3, 0.62, 0x8a5a2e, x + dx, 0.31 + up, dz, 8), P(0.32, 0.32, 0.07, 0x2a2a30, x + dx, 0.5 + up, dz, 8), P(0.32, 0.32, 0.07, 0x2a2a30, x + dx, 0.12 + up, dz, 8));
      m.fuse = Ball(0.12, 0xffe14a, 0, 0, 0, true); scene.add(m.fuse);
    },
    act(m, t, dt) {
      const x = m.def.x, hero = m.cast[0];
      // a spark runs along the deck to the powder
      if (t < 2.3) { const k = kk(t, 0, 2.3); m.fuse.position.set(lerp(x - 2.6, x + 3.4, k), 0.12, lerp(-0.6, -2.3, k)); part(m.fuse.position.x, 0.15, m.fuse.position.z, Math.random() < 0.5 ? 0xffe14a : 0xff8a1a, rand(-1.5, 1.5), rand(1, 3.5), rand(-1, 1), 0.06, 0.3, true); if (Math.floor(t * 9) !== Math.floor((t - dt) * 9)) sfx('swing'); }
      else m.fuse.visible = false;
      // the hero sees it, turns and jumps the rail
      if (t < 0.7) { pose(hero, 'idle'); hero.face = 1; }
      else if (t < 1.9) run(hero, x - 0.4, 0.2, x - 4.6, 3.3, kk(t, 0.7, 1.9), dt, 1.0);
      else { const k = kk(t, 1.9, 3.5); pose(hero, 'air', 0.5); hero.face = -1; hero.x = lerp(x - 4.6, x - 8, k); hero.z = lerp(3.3, 9, k); hero.y = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 2.4 - Math.max(0, k - 0.6) * 12; if (cue(m, t, 'spl', 3.3)) sfx('splash'); }
      // then everything goes at once, and keeps going
      if (cue(m, t, 'boom', 2.3)) { G.white = 0.9; sfx('crash'); sfx('boom'); for (let i = 0; i < 30; i++) part(x + 3.8 + rand(-1, 1), 0.6, -2.3, pick([0x8a5a2e, 0x3a2414, 0xffd23f, 0xff8a1a]), rand(-9, 9), rand(4, 14), rand(-2, 8), rand(0.15, 0.4), 1.6, i % 3 === 0); }
      if (t > 2.3) {
        m.next = (m.next || 0) - dt;
        if (m.next <= 0) {
          m.next = rand(0.08, 0.22);
          const ex = x + rand(-10, 10), ey = rand(1, 7), ez = rand(-5, -1);
          flash(ex, ey, ez, pick([0xffaa22, 0xff7a1a, 0xffe14a]), rand(4, 8), { tex: 'soft', life: 0.4 }); flash(ex, ey, ez, 0xffffff, rand(2, 4), { life: 0.2 });
          for (let i = 0; i < 4; i++) part(ex, ey, ez, pick([0x8a5a2e, 0x3a2414, 0xffd23f]), rand(-7, 7), rand(2, 10), rand(0, 6), rand(0.2, 0.45), 1.3);
          sfx('boom');
        }
      }
      if (cue(m, t, 'white', 5.7)) G.white = 1.6;
    } },
  washup: { level: 3, x: 52, dur: 7.2, cues: [0],
    shots: [
      { t: 3.8, cam: [-3.6, 0.9, 4.8], cam2: [-3.2, 1.3, 4.4], at: [-1.6, 0.7, -1.0], fov: 42 },               // on the sand, getting up
      { t: 99, cam: [0.4, 0.7, 5.2], cam2: [0.8, 0.8, 4.6], at: [4.0, 0.35, 0.0], fov: 40 },                // eyes in the sand
    ],
    cast: [['hero', -2.0, -1.0, 1, 'down', 1], ['crab', 3.7, 0.4, -1, 'idle', 0], ['crabSpit', 5.3, -1.1, -1, 'idle', 0, { v: 1 }]],
    setup(W, m) { for (const f of m.cast.slice(1)) { f.hidden = true; f.sink = 3; } },
    act(m, t, dt) {
      const [hero, c1, c2] = m.cast;
      if (t < 1.6) { pose(hero, 'down', 1); if (Math.floor(t / 0.7) !== Math.floor((t - dt) / 0.7)) { splash(hero.x - 0.6, 0.1, hero.z - 0.4, 4); sfx('splash'); } }
      else if (t < 3.3) pose(hero, 'getup', kk(t, 1.6, 3.3));
      else { pose(hero, 'idle'); hero.face = t > 5.2 ? 1 : -1; }
      // first one pair of eyes, then another
      [[c1, 4.2], [c2, 5.7]].forEach(([f, at], i) => {
        if (t < at) return;
        if (cue(m, t, 'pop' + i, at)) { dust(f.x, f.z, 6); sfx('pick'); for (let q = 0; q < 6; q++) part(f.x + rand(-0.4, 0.4), 0.1, f.z + rand(-0.3, 0.3), 0xe3c88a, rand(-2, 2), rand(2, 4), rand(-1, 1), 0.1, 0.5); }
        f.hidden = false; f.sink = lerp(2.4, 1.72, kk(t, at, at + 0.25)) * f.scale; pose(f, 'peek'); f.anim += dt;
        f.face = Math.floor((t - at) / 0.55) % 2 ? 1 : -1;
      });
    } },
  crabs: { level: 3, x: 20, cam: [-0.4, 2.4, 10.6], at: [1.0, 1.25, -0.8], fov: 40,
    cast: [['hero', -2.6, 0.5, 1, 'idle'], ['crab', 0.8, -0.6, -1, 'windup', 0.5], ['crab', 2.6, 1.2, -1, 'walk', 0, { v: 2 }], ['crabSpit', 4.0, -1.8, -1, 'windup', 0.6, { v: 1 }], ['crab', 5.4, 0.2, -1, 'idle', 0, { v: 1 }]] },
  flyoff: { level: 3, x: 130, dur: 8.8, cues: [0, 4.4],
    shots: [
      { t: 2.9, cam: [-1.6, 1.8, 10.6], cam2: [-1.2, 1.7, 9.8], at: [0.4, 1.9, -1], fov: 42 },                // beaten, then up on the jets
      { t: 5.0, cam: [1.2, 1.0, 4.6], cam2: [1.5, 1.1, 4.2], at: [2.3, 3.2, -1.3], fov: 50 },                  // the glaive, pointed
      { t: 99, cam: [-2, 2.0, 8], cam2: [0, 2.4, 6], at: [9, 4.4, -44], fov: 30 },                            // out to the city on the horizon
    ],
    cast: [['hero', -2.8, 0.6, 1, 'idle'], ['evilshark', 2.4, -1.2, -1, 'crouch', 0.5]],
    setup(W, m) {
      const x = m.def.x;
      // the beachside city, far along the coast
      const sky = new THREE.Group();
      for (let i = 0; i < 16; i++) { const w = rand(1.2, 2.4), h = rand(1.4, 5.2), bx = i * 1.9 + rand(-0.3, 0.3); sky.add(B(w, h, 1, i % 3 ? 0x6d83ad : 0x5c7099, bx, h / 2, 0)); for (let j = 0; j < 3; j++) sky.add(B(0.16, 0.16, 0.1, 0xfff2c8, bx + rand(-0.4, 0.4) * w, rand(0.3, 0.9) * h, 0.55, true)); }
      sky.position.set(x - 4, 0.6, -45.5); scene.add(sky);
      m.R = makeSharkRobot(); m.R.root.visible = false; m.R.thrust = 1; scene.add(m.R.root);
    },
    act(m, t, dt) {
      const x = m.def.x, [hero, es] = m.cast, R = m.R;
      pose(hero, 'idle'); hero.face = 1;
      if (t < 1.2) { pose(es, 'crouch', 0.5); es.anim += dt; es.y = 0; }
      else if (t < 2.9) { const k = kk(t, 1.2, 2.9); pose(es, 'air', 0.5); es.y = 2.5 * k * k * (3 - 2 * k) + 0.06; if (cue(m, t, 'jets', 1.2)) { dust(es.x, es.z, 10); groundRing(es.x, es.z, 0xffd23f, 5, 0.5); sfx('launch'); } }
      else if (t < 4.4) { es.y = 2.56 + Math.sin(t * 3) * 0.12; es.face = -1; pose(es, 'aim', 0.5); if (cue(m, t, 'point', 2.9)) { sfx('swing'); flash(es.x - 1.4, es.y + 1.9, es.z, 0xffd23f, 1.6, { life: 0.15 }); } }
      else if (t < 5.7) {
        // gone, out across the water
        const k = kk(t, 4.4, 5.7), q = k * k;
        if (cue(m, t, 'go', 4.4)) { sfx('roar'); sfx('launch'); flash(es.x, es.y + 1, es.z, 0xffd23f, 4, { tex: 'ring', life: 0.3, grow: 2 }); }
        pose(es, 'air', 0.5); es.face = 1; es.x = x + 2.4 + q * 9; es.y = 2.56 + q * 4; es.z = -1.2 - q * 40;
        for (let i = 0; i < 2; i++) flash(es.x, es.y + 1, es.z, i ? 0xffd23f : 0xfff2a0, 0.8 + q * 2, { tex: 'soft', life: 0.5 });
      } else es.hidden = true;
      if (t >= 1.2 && t < 5.7 && !es.hidden) part(es.x - es.face * 0.3, es.y + 1.2, es.z, Math.random() < 0.5 ? 0xffd23f : 0xff8a1a, rand(-1, 1), rand(-4, -1), rand(-0.5, 0.5), 0.16, 0.4, true, 0);
      // and over the city, something very large is already in the air
      if (t >= 5.6) {
        const k = kk(t, 5.6, 8.8);
        R.root.visible = true; R.root.position.set(lerp(x + 30, x + 9, k), 6.6 + Math.sin(t * 1.3) * 0.2, -43.5); R.root.rotation.set(0, Math.PI, 0.04); R.heat = 1; R.update(t, dt);
        R.shadow.visible = false;
        if (cue(m, t, 'robot', 6.2)) sfx('flyover');
      }
    } },
  // the flashback: how Evil Shark came to be. The factory floor stands in for the O.R.C.A lab.
  origin: { level: 1, x: 86, dur: 10.4, cues: [0, 3.2, 6.2],
    shots: [
      { t: 3.2, cam: [-2.6, 1.8, 7.6], cam2: [-2.0, 1.7, 6.8], at: [-0.9, 1.3, 0.2], fov: 40 },               // The Fish at the tank
      { t: 6.2, cam: [-0.2, 2.3, 10.4], cam2: [0.8, 2.3, 9.8], at: [1.0, 1.7, 0], fov: 44 },                  // the blast
      { t: 99, cam: [1.2, 1.9, 10.2], cam2: [1.9, 2.0, 9.0], at: [3.5, 2.3, 0], fov: 46 },                    // the shark
    ],
    cast: [['fish', -2.7, 0.3, 1, 'idle'], ['evilshark', 3.6, 0.1, -1, 'crouch', 0.5]],
    setup(W, m) {
      const x = m.def.x, lab = m.lab = new THREE.Group();
      lab.add(B(2.2, 0.9, 1.1, 0x3a4350, 0, 0.45, 0), B(2.3, 0.08, 1.2, 0x8a95a5, 0, 0.94, 0));                                    // the bench
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 0.8), new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.3, depthWrite: false }));
      glass.position.set(-0.3, 1.44, 0); lab.add(glass, B(1.26, 0.06, 0.86, 0x8a95a5, -0.3, 1.9, 0));                               // the tank
      const fish = m.fish = rainbowFish(); fish.position.set(-0.3, 1.45, 0); lab.add(fish);
      const bomb = m.bomb = new THREE.Group(); bomb.add(Ball(0.2, 0x151515), B(0.05, 0.14, 0.05, 0x8a8a8a, 0, 0.22, 0), Ball(0.06, 0xff2a2a, 0, 0.32, 0, true)); bomb.position.set(0.7, 1.18, 0.1); lab.add(bomb);
      lab.position.set(x - 0.6, 0, 0.2); scene.add(lab);
      m.cast[1].hidden = true;
    },
    act(m, t, dt) {
      const x = m.def.x, [fish, es] = m.cast, RAIN = [0xff3b3b, 0xff9a1a, 0xffe14a, 0x4be06a, 0x35b8ff, 0xb060ff];
      if (t < 3.2) {
        pose(fish, t > 1.4 ? 'point' : 'idle'); fish.face = 1; fish.anim += dt;
        m.fish.position.y = 1.45 + Math.sin(t * 4) * 0.1; m.fish.position.x = -0.3 + Math.sin(t * 2.2) * 0.3;
        m.fish.userData.mat.color.setHSL((t * 0.6) % 1, 1, 0.6);
        // the fuse light blinks faster and faster
        const rate = 3 + t * 5; m.bomb.children[2].visible = Math.sin(t * rate * 2) > 0;
        if (Math.floor(t * rate / 3.14) !== Math.floor((t - dt) * rate / 3.14)) sfx('beep');
        if (Math.random() < 0.3) part(x - 0.9 + rand(-0.4, 0.4), 1.5, 0.2 + rand(-0.3, 0.3), pick(RAIN), 0, rand(0.5, 1.5), 0, 0.05, 0.5, true, 0);
      } else {
        if (cue(m, t, 'boom', 3.2)) {
          scene.remove(m.lab); G.white = 0.95; G.shake = 0.8; sfx('boom'); sfx('crash');
          flash(x - 0.6, 1.4, 0.2, 0xffffff, 7, { tex: 'ring', life: 0.5, grow: 2.5 });
          for (let i = 0; i < 70; i++) part(x - 0.6, 1.4, 0.2, RAIN[i % 6], rand(-3, 9), rand(1, 8), rand(-4, 4), rand(0.08, 0.16), rand(1.2, 2.6), true, 0.25);
          for (let i = 0; i < 10; i++) part(x - 0.6, 1.0, 0.2, 0x8a95a5, rand(-6, 6), rand(3, 8), rand(-3, 3), 0.14, 1.0);
        }
        // The Fish is thrown back and stays down
        const k = kk(t, 3.2, 3.9); pose(fish, 'down', Math.min(1, k * 2)); fish.x = x - 2.7 - k * 1.6; fish.face = 1;
        if (t > 4.6) {
          // the magic gathers on the shark
          es.hidden = false; es.face = -1; es.anim += dt;
          const a = t * 7, r = Math.max(0.3, 2.2 - (t - 4.6) * 0.5);
          for (let i = 0; i < 2; i++) part(es.x + Math.cos(a + i * 3.1) * r, 1.3 + Math.sin(a * 0.7 + i) * 0.9, es.z + Math.sin(a + i * 3.1) * r * 0.6, RAIN[Math.floor(t * 9 + i * 3) % 6], 0, 0.6, 0, 0.09, 0.45, true, 0);
          if (t < 8.0) pose(es, 'crouch', 0.5);
          else { pose(es, 'taunt', Math.min(1, (t - 8.0) * 1.5)); if (cue(m, t, 'rise', 8.0)) { sfx('roar'); G.shake = 0.5; groundRing(es.x, es.z, 0xb060ff, 6, 0.5); flash(es.x, 1.6, es.z, 0xffffff, 5, { tex: 'ring', life: 0.4, grow: 2 }); } }
        }
      }
    } },
  crocs: { level: 4, x: 30, cam: [-1.0, 2.5, 10.6], at: [0.8, 1.4, -1.0], fov: 40,
    cast: [['hero', -3.2, 0.6, 1, 'idle'], ['crocbot', 0.4, -0.8, -1, 'walk', 0], ['sharkbot', 2.0, 1.1, -1, 'windup', 0.6], ['crocbot', 3.6, -1.8, -1, 'windup', 0.5, { v: 1 }], ['crocbot', 5.0, 0.4, -1, 'walk', 0, { v: 2 }]] },
  sewer: { level: 4, x: 124.4, dur: 8.4, cues: [0, 3.2],
    shots: [
      { t: 2.3, cam: [5.0, 2.0, 2.4], cam2: [4.4, 1.9, 1.6], at: [0.8, 1.2, -4.8], fov: 42, focus: 3 },        // the hero reaches the drain
      { t: 3.2, cam: [2.8, 2.1, -2.2], cam2: [1.3, 0.95, -3.9], at: [0, 0.0, -5.25], fov: 40, focus: 3 },   // in towards the dark (from the side: sewer gas rises straight up)
      { t: 99, cam: [4.6, -4.2, -4.5], cam2: [3.6, -4.3, -4.8], at: [-2.6, -4.0, -5.2], fov: 48, focus: 3 },  // the tunnel below
    ],
    cast: [['hero', 7, -3.0, -1, 'walk'], ['sharkpilot', -2.8, -5.2, 1, 'idle', 0, { y: -5.8 }]],
    setup(W, m) { if (W.smashFountain) W.smashFountain(); sewerTunnel(m.def.x); },
    act(m, t, dt) {
      const x = m.def.x, [hero, es] = m.cast;
      if (t < 1.7) run(hero, x + 7, -3.0, x + 1.9, -4.5, kk(t, 0, 1.7), dt, 0.9);
      else { pose(hero, 'crouch', 0.5); hero.face = -1; }
      if (cue(m, t, 'splash', 2.0)) { sfx('splash'); burst(x, 0.3, -5.2, 0x7dff6b, 10, 4, 0.12, true); }
      if (cue(m, t, 'echo', 2.5)) sfx('splash');
      if (t >= 2.3 && G.world.sewer) G.world.sewer.glow.visible = false;                              // looking straight down it now: black
      if (Math.random() < 0.3) part(x + rand(-0.9, 0.9), 0.3, -5.2 + rand(-0.5, 0.5), 0x7dff6b, 0, rand(1, 2.5), 0, 0.07, 0.6, true, 0);
      // below: a red visor in the dark, which turns away
      es.y = -5.8;
      const glow = kk(t, 3.6, 4.6) * (1 - kk(t, 7.2, 8.2));
      if (t < 5.8) { pose(es, 'idle'); es.face = 1; es.anim += dt * 0.3; }
      else if (t < 6.3) { pose(es, 'idle'); es.face = -1; }
      else { es.face = -1; pose(es, 'walk'); es.anim += dt * 0.3; es.x -= dt * 1.5; }
      if (glow > 0 && es.face > 0) flash(es.x + 0.45, es.y + 2.62, es.z + 0.1, 0xff2a2a, 0.5 + glow * 0.9, { tex: 'soft', life: 0.06 });
      if (cue(m, t, 'visor', 4.4)) sfx('laser');
      if (Math.random() < 0.25) part(x + rand(-6, 4), -2.7, -5.2 + rand(-1.2, 1.2), 0x7dff6b, 0, -3, 0, 0.05, 0.9, true, 0.2);       // drips
    } },
  end: { level: 4, x: 124.4, dur: 17, credits: true, cues: [0],
    shots: [{ t: 99, cam: [3.6, -4.5, -4.6], cam2: [-0.6, -4.6, -4.8], at: [-6, -4.7, -5.2], fov: 48, focus: 3 }],
    cast: [],
    setup(W, m) { sewerTunnel(m.def.x); },
    act(m, t) { if (Math.random() < 0.3) part(m.def.x + rand(-6, 4), -2.7, -5.2 + rand(-1.2, 1.2), 0x7dff6b, 0, -3, 0, 0.05, 0.9, true, 0.2); } },
};

function showCards(title, cards, next) {
  G.story = { title, cards, i: 0, next };
  setMode('story');
  openCard();
}

function openCard() {
  const S = G.story, c = S.cards[S.i], def = CARDS[c.card];
  $('stitle').textContent = S.title;
  $('scount').textContent = S.cards.length > 1 ? `${S.i + 1} / ${S.cards.length}` : '';
  $('slines').innerHTML = c.lines.map((l) => `<p${c.big ? ' class="big"' : ''}>${l}</p>`).join('');
  G.storyT = 0.7;                                   // brief lock so button-mashing does not skip the card
  $('snext').innerHTML = 'NEXT &#9654;';
  $('scredits').classList.toggle('hide', !def.credits);
  if (def.credits) {
    // the cast list rolls up over the picture
    $('scredits').innerHTML = `<div class="roll"><h3>THE FISH FIGHT</h3><p>STARRING</p>${CHARACTERS.map((c) => `<div><b style="color:${css(RING[c.id])}">${c.name}</b><span>${c.real || ''}</span></div>`).join('')}<p>THANKS FOR PLAYING</p></div>`;
  }
  stageSet(def.level);
  const W = G.world;
  for (const b of W.breakables) if (Math.abs(b.x - def.x) < 10) b.mesh.visible = false;
  const m = G.menu = { kind: 'card', def, t: 0 };
  m.cast = def.cast.map(([who, dx, z, face, pose, p, o = {}]) => {
    const base = who === 'hero' ? CHARACTERS[G.charIdx] : who === 'fish' ? CHARACTERS[0] : typeof who === 'number' ? CHARACTERS[(G.charIdx + who) % CHARACTERS.length] : BOSSES[who] || ENEMIES[who];
    const look = base.variants ? { ...base.look, ...(base.looks ? base.looks[o.v || 0] : null), v: o.v || 0 } : base.look;
    const f = extra({ ...base, look, boss: !!BOSSES[who] }, def.x + dx, z, face, pose, p, o);
    if (base.tint) tintRig(f.rig, base.tint, base.lift);
    return f;
  });
  G.camX = W.camX = W.heroX = def.x;
  if (def.setup) def.setup(W, m);
  G.white = 0.5;
}

function nextCard() {
  const S = G.story;
  if (++S.i < S.cards.length) { openCard(); return; }
  G.story = null; G.menu = null;
  S.next();
}

// runs the menu scene for this frame and aims the camera at it
function updateMenu(dt) {
  const m = G.menu, W = G.world;
  G.time += dt; m.t += dt;
  if (camera.view && m.kind !== 'card') camera.clearViewOffset();
  if (m.kind === 'title') {
    // glide along the street; a white flash covers the jump back to the start
    const span = 104, x = 12 + ((m.t * 1.7) % span);
    if (m.lastX !== undefined && x < m.lastX) G.white = 1;
    m.lastX = x; G.camX = x;
    camera.fov = 44; camera.position.set(x - 1, 2.3 + Math.sin(m.t * 0.4) * 0.25, 8.2); camera.lookAt(x + 5.5, 2.1, -2);
  } else if (m.kind === 'select') {
    m.selT += dt;
    let t = m.selT % SHOW_T, pose = 'idle', p = 0;
    for (const [n, d] of SHOW) { if (t < d) { pose = n; p = t / d; break; } t -= d; }
    m.peds.forEach((q, i) => {
      const f = q.f, sel = i === picking(), taken = two() && G.pickP === 1 && i === G.charIdx;       // player 1's pick stays stepped forward
      f.fwd += ((sel || taken ? 1 : 0) - f.fwd) * Math.min(1, dt * 7);
      f.z = f.fwd * 1.5; f.y = 0.3 * (1 - f.fwd) + Math.sin(f.fwd * Math.PI) * 0.3;
      f.pose = sel && q.open && f.fwd > 0.9 ? pose : 'idle'; f.st = sel && q.open ? p : 0; f.bladeOn = sel && q.open && pose !== 'idle';
      const k = sel ? 1 : 0.3;
      q.ring.color.copy(q.col).multiplyScalar(k + (sel ? Math.sin(m.t * 6) * 0.15 : 0)); q.lit.opacity = sel ? 0.5 : 0.14;
      if (sel) { m.beam.position.set(q.x, 3.5, f.z); m.beam.material.color.copy(q.col); m.halo.position.x = q.x; m.halo.material.color.copy(q.col); }
    });
    // with more than six heroes the camera slides along the row to keep the chosen one in view
    const last = m.peds[m.peds.length - 1].x, want = clamp(m.peds[picking()].x + 1.0, 2.75, Math.max(2.75, last - 1.35));
    m.camX = m.camX === null ? want : m.camX + (want - m.camX) * Math.min(1, dt * 6);
    camera.fov = 38; camera.position.set(m.camX, 2.5, 14.0); camera.lookAt(m.camX, 1.2, 0.4);
  } else {
    const d = m.def;
    camera.setViewOffset(RW, RH, 0, Math.round(RH * 0.065), RW, RH);          // centre the picture between the two strips
    if (d.shots) {
      // an animated card: the cast is moved by its script and the camera cuts from shot to shot
      const t = Math.min(m.t, d.dur);
      d.act(m, t, m.t <= d.dur ? dt : 0);
      let t0 = 0, sh = d.shots[0];
      for (const q of d.shots) { sh = q; if (t < q.t) break; t0 = q.t; }
      const k = clamp((t - t0) / (Math.min(sh.t, d.dur) - t0), 0, 1), e = k * (2 - k), c2 = sh.cam2 || sh.cam, a2 = sh.at2 || sh.at;
      W.heroX = d.x; G.camX = d.x + (sh.focus || 0);
      camera.fov = sh.fov || 38;
      camera.position.set(d.x + lerp(sh.cam[0], c2[0], e), lerp(sh.cam[1], c2[1], e), lerp(sh.cam[2], c2[2], e));
      camera.lookAt(d.x + lerp(sh.at[0], a2[0], e), lerp(sh.at[1], a2[1], e), lerp(sh.at[2], a2[2], e));
      if (d.auto && m.t > d.dur + 0.2) { nextCard(); return; }                 // runs straight on into the next card
      const playing = m.t < d.dur;
      if (m.playing !== playing) { m.playing = playing; $('snext').innerHTML = playing ? 'SKIP &#9654;' : 'NEXT &#9654;'; }
      if (d.cues) d.cues.forEach((at, i) => { const el = $('slines').children[i]; if (el) el.style.visibility = t >= at ? 'visible' : 'hidden'; });
    } else {
      const k = Math.min(1, m.t / 10), e = k * (2 - k) * 0.08;                 // a still: a slow push-in keeps it alive
      W.heroX = d.x; G.camX = d.x;
      if (d.tick) d.tick(m, dt);
      camera.fov = d.fov || 34;
      camera.position.set(d.x + d.cam[0] + (d.at[0] - d.cam[0]) * e, d.cam[1] + (d.at[1] - d.cam[1]) * e, d.cam[2] + (d.at[2] - d.cam[2]) * e);
      camera.lookAt(d.x + d.at[0], d.at[1], d.at[2]);
    }
    if (W.roll) camera.rotateZ(W.roll);
  }
  camera.updateProjectionMatrix();
  if (W) { W.camX = G.camX; W.update(dt); updateLamps(); }
  updateParts(dt);
  runEmitters(dt);
  for (const f of G.fighters) { f.anim += dt; syncFighter(f); }
}

// ---------------------------------------------------------------- level setup
function loadLevel(i) {
  clearScene();
  if (camera.view) camera.clearViewOffset();
  G.menu = null; vsOff();
  G.levelIdx = i; G.level = LEVELS[i];
  G.fighters = []; G.shots = []; G.strikes = []; G.waves = []; G.parts = []; G.pickups = []; G.emitters = emitList(); G.rides = [];
  G.cine = null; G.clearZoom = 0; G.slowT = 0; G.white = 0; G.camLift = 0; G.anger = null; $('boss').classList.remove('waves', 'angry', 'furious');
  G.world = buildWorld(scene, G.level);
  setShadowDir(G.world.sunOff); CAST.opacity = 0.42;
  G.world.fx = FXAPI;
  for (const b of G.world.breakables) { const sh = new THREE.Mesh(CIRCLE, SHADOW); sh.rotation.x = -Math.PI / 2; sh.position.set(b.x + 0.2, 0.03, b.z); sh.scale.set(b.r * 1.3, b.r * 0.7, 1); scene.add(sh); }
  // three movable lights follow the camera and take on the nearest street lamps and neon signs
  G.lamps = G.world.lights.length ? [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 10, 1.6); scene.add(l); return l; }) : [];
  G.arenaIdx = 0; G.arena = null; G.boss = null; G.finale = null; G.race = null; G.tsu = 0; G.tsuBack = 0;
  G.hzT = 6; G.hzN = 0; G.hitstop = 0; G.levelStartScore = G.score; G.coinsGot = 0;
  // one hero, or two side by side
  // player 2 never got to pick (they joined online part-way through): they get the first unlocked hero that is not player 1's
  const picks = duo() ? [G.charIdx, G.charIdx2 ?? Math.max(0, CHARACTERS.findIndex((c, i) => i !== G.charIdx && heroOpen(c)))] : [G.charIdx];
  input.coop = picks.length > 1; input.online = net.p2;
  G.players = picks.map((ci, i) => {
    const q = spawnFighter({ ...CHARACTERS[ci] }, 'player', 3 - i * 1.3, 0.5 + i * 1.4);
    q.isPlayer = true; q.pi = i; q.ctl = i ? input.p2 : input;
    if (buff('speed')) q.def.speed *= 1.12;
    if (buff('claws')) q.def.power *= 1.12;
    if (prize('shard')) q.def.power *= 1.2;
    q.combo = COMBOS[q.def.id] || COMBOS.base;
    q.ring = flatMesh(TEX.rune, RING[q.def.id] || 0xffffff, 2.2);
    scene.add(q.ring);
    return q;
  });
  const p = G.player = G.players[0], c = p.def, p2 = G.players[1];
  $('p2').classList.toggle('hide', !p2);
  if (p2) {
    $('p2name').textContent = p2.def.name; $('stage').style.setProperty('--hero2', css(RING[p2.def.id]));
    $('p2face').style.backgroundImage = `url(${portrait(renderer, p2.def.look, RING[p2.def.id])})`;
    G.hp2Ghost = 1;
  }
  G.camX = 8;
  $('pname').textContent = c.name;
  $('stage').style.setProperty('--hero', css(RING[c.id]));
  $('pface').style.backgroundImage = `url(${portrait(renderer, c.look, RING[c.id])})`;
  rollLuck(); storyLevel();
  $('stage-name').textContent = `STAGE ${i + 1}: ${G.level.name}${save.diff === 'normal' ? '' : '  (' + rules().name + ')'}   LUCK ${G.luck}`;
  $('hint').classList.add('hide'); G.hintT = 0;
  const pet = thePet(), bf = BUFFS.find((q) => q.id === save.buff) || BUFFS[0];
  $('petpic').style.backgroundImage = `url(${petPic(pet)})`; $('petbuff').textContent = (pet.id === 'cat' ? bf.name : pet.name) + (prizes().length ? `   TROPHIES: ${prizes().map((t) => t.name).join(', ')}` : '');
  Pets.spawn(pet.id);
  G.track = G.level.track || G.level.theme;
  $('boss').classList.add('hide');
  G.hits = 0; G.levelT = 0; G.combo = 0; G.comboT = 0; G.comboMax = 0; G.hpGhost = 1; G.bossGhost = 1; HUD.score = HUD.lives = null;
  setMode('play');
  $('banner').classList.add('hide'); G.bannerT = 0;
  // the stage name slides in across the level
  $('intro-n').textContent = `STAGE ${i + 1}`; $('intro-name').textContent = G.level.name;
  $('intro').classList.remove('go'); void $('intro').offsetWidth; $('intro').classList.add('go');
}

const css = (c) => '#' + c.toString(16).padStart(6, '0');
const HUD = { score: null, lives: null };
function bossFace(url, name) {
  $('boss').classList.remove('angry'); $('bface').style.backgroundImage = `url(${url})`; $('bossname').textContent = name; G.bossGhost = 1; }

// Each hero's basic attacks. Timing, damage and the extra effect that fires on the hit.
const COMBOS = {
  base: [
    { dur: 0.24, hit: 0.09, dmg: 8, knock: 1.5, pose: 'atk1' },
    { dur: 0.24, hit: 0.09, dmg: 8, knock: 1.5, pose: 'atk2' },
    { dur: 0.42, hit: 0.17, dmg: 15, knock: 8, down: true, pose: 'atk3' },
  ],
  // The Fish: quick jab, heavier cross, then a spinning kick that flicks water
  fish: [
    { dur: 0.2, hit: 0.07, dmg: 8, knock: 1.2, pose: 'atk1' },
    { dur: 0.27, hit: 0.1, dmg: 10, knock: 2, pose: 'atk2' },
    { dur: 0.5, hit: 0.2, dmg: 18, knock: 8, down: true, pose: 'atk3', reach: 0.3, fx: (p) => { for (let i = 0; i < 10; i++) part(p.x + p.face * rand(0.6, 1.4), p.y + rand(1.0, 1.5), p.z + rand(-0.3, 0.3), 0xbfe9ff, p.face * rand(2, 6), rand(1, 4), rand(-2, 2), 0.09, 0.45, true); } },
  ],
  // Necro: overhead staff smash, sweeping swing, then a claw swipe that leaves green ghost trails
  necro: [
    { dur: 0.3, hit: 0.13, dmg: 11, knock: 2, pose: 'atk1', fx: (p) => slash(p, 0x7dff6b, 2.4, -0.9) },
    { dur: 0.28, hit: 0.12, dmg: 11, knock: 2.5, pose: 'atk2', fx: (p) => slash(p, 0x7dff6b, 2.4, 0.15) },
    { dur: 0.5, hit: 0.21, dmg: 18, knock: 8, down: true, pose: 'atk3', fx: (p) => { for (let i = 0; i < 3; i++) slash(p, 0x7dff6b, 1.5 + i * 0.5, -0.55 + i * 0.3, 0.2 + i * 0.06); } },
  ],
  // T-Train: two heavy piston hooks with a puff of steam, then a shoulder barge like a train buffer
  train: [
    { dur: 0.34, hit: 0.15, dmg: 11, knock: 3, pose: 'atk1', fx: (p) => steam(p.x + p.face * 1.0, p.y + 1.45, p.z, 4) },
    { dur: 0.34, hit: 0.15, dmg: 11, knock: 3, pose: 'atk2', fx: (p) => steam(p.x + p.face * 1.0, p.y + 1.45, p.z, 4) },
    { dur: 0.56, hit: 0.22, dmg: 18, knock: 10, down: true, pose: 'atk3', lunge: 6.5, fx: (p) => { dust(p.x + p.face, p.z, 6); groundRing(p.x + p.face * 0.8, p.z, 0xffd27a, 2.6, 0.3); steam(p.x, p.y + 2.2, p.z, 5); G.shake = Math.max(G.shake, 0.22); } },
  ],
  // Gundarax: two beam sword slashes, then a jet-boosted cross slash
  gundarax: [
    { dur: 0.24, hit: 0.1, dmg: 9, knock: 1.5, pose: 'atk1', fx: (p) => slash(p, 0x35e0ff, 2.5, -0.9) },
    { dur: 0.24, hit: 0.1, dmg: 9, knock: 1.5, pose: 'atk2', fx: (p) => slash(p, 0x35e0ff, 2.5, 0.9) },
    { dur: 0.46, hit: 0.19, dmg: 16, knock: 8, down: true, pose: 'atk3', lunge: 7.5, fx: (p) => { slash(p, 0x35e0ff, 3.0, -0.6); slash(p, 0xeaffff, 3.0, 0.6); } },
  ],
  // Motion Man: dashing machete slash, rifle butt, then a spin slash with after-images. It all speeds up as power builds.
  motion: [
    { dur: 0.22, hit: 0.09, dmg: 8, knock: 1.5, pose: 'atk1', lunge: 6, fx: (p) => slash(p, 0x40ff60, 2.3, -0.8) },
    { dur: 0.2, hit: 0.08, dmg: 7, knock: 2.5, pose: 'atk2', fx: (p) => flash(p.x + p.face * 1.2, p.y + 1.3, p.z, 0xffffff, 0.8, { life: 0.1 }) },
    { dur: 0.46, hit: 0.2, dmg: 15, knock: 8, down: true, pose: 'atk3', fx: (p) => { for (const r of [0, 2.1, 4.2]) slash(p, 0x40ff60, 2.8, r, 0.22, 0); groundRing(p.x, p.z, 0x40ff60, 3.2, 0.3); } },
  ],
  // Yannekinesis: a gravity push from the palm, a floating backhand, then a slam that drags the enemy down
  yann: [
    { dur: 0.26, hit: 0.11, dmg: 9, knock: 3, pose: 'atk1', reach: 0.8, fx: (p) => { flash(p.x + p.face * 1.4, p.y + 1.3, p.z, 0xc060ff, 0.9, { tex: 'ring', life: 0.26, grow: 2.4 }); flash(p.x + p.face * 1.0, p.y + 1.3, p.z, 0xc060ff, 1.2, { tex: 'soft', life: 0.16 }); } },
    { dur: 0.28, hit: 0.12, dmg: 10, knock: 2.5, pose: 'atk2', reach: 0.4, fx: (p) => slash(p, 0xc060ff, 2.2, 0.25) },
    { dur: 0.5, hit: 0.22, dmg: 18, knock: 3, down: true, pose: 'atk3', reach: 0.9, fx: (p) => {
      const x = p.x + p.face * 1.4;
      groundRing(x, p.z, 0xc060ff, 3.2, 0.4);
      for (let i = 0; i < 12; i++) part(x + rand(-1, 1), rand(1.6, 3.2), p.z + rand(-0.6, 0.6), 0xd9a0ff, 0, -10, 0, 0.07, 0.28, true, 0);
      G.shake = Math.max(G.shake, 0.22);
    } },
  ],
};

// ---- effects used by the hero moves
function geyser(x, z) {
  for (let i = 0; i < 26; i++) part(x + rand(-0.25, 0.25), rand(0, 0.4), z + rand(-0.25, 0.25), i % 3 ? 0xbfe9ff : 0x4fc3ff, rand(-1, 1), rand(7, 14), rand(-1, 1), rand(0.09, 0.16), rand(0.5, 0.9), true);
  flash(x, 1.2, z, 0x9fe0ff, 2.2, { tex: 'soft', life: 0.3, grow: 0.6 });
  groundRing(x, z, 0x9fe0ff, 2.6, 0.4);
}

// bone spikes that burst out of the ground in a ring and sink back
function boneSpikes(x, z, r, n) {
  const spikes = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, m = P(0.01, 0.13, 1.2, 0xe8e4d0, x + Math.cos(a) * r, -0.7, z + Math.sin(a) * r * 0.75, 4);
    m.rotation.z = -Math.cos(a) * 0.35; m.rotation.x = Math.sin(a) * 0.35;
    lifted.add(m); spikes.push(m);
  }
  let t = 0;
  G.emitters.push({ life: 0.7, tick(dt) { t += dt; const y = t < 0.12 ? -0.7 + (t / 0.12) * 1.2 : t < 0.45 ? 0.5 : 0.5 - ((t - 0.45) / 0.25) * 1.4; for (const m of spikes) m.position.y = y; if (t >= 0.69) for (const m of spikes) lifted.remove(m); } });
}

// nearest enemy in front of the hero
function foeAhead(p, range, zr = 1.4) {
  let best = null, bd = 1e9;
  for (const t of G.fighters) {
    if (t.team !== 'enemy' || !isTarget(t) || t.entering) continue;
    const dx = (t.x - p.x) * p.face;
    if (dx < 0.2 || dx > range || Math.abs(t.z - p.z) > zr) continue;
    if (G.vs && Math.abs(t.y - p.y) > 1.7) continue;                  // versus: not someone on another floor
    if (dx < bd) { bd = dx; best = t; }
  }
  return best;
}

// Every hero's extra moves: a jump attack, a running attack, and a heavy attack (hold the attack button).
//   air:   vx / vy set the dive, `area` hits around the hero instead of in front, `land` runs on touchdown
//   run and heavy: `hit` or `hits` are strike times, `sweep` is a window that hits each enemy once as the hero passes,
//                  `area` strikes all round, `launch` throws the enemy upward, `tick` runs every frame
const MOVES = {
  fish: {
    // diving kick with a splash on landing
    air: { pose: 'airdive', vx: 9, vy: -13, dmg: 12, knock: 6, land: (p) => { splash(p.x + p.face * 0.4, 0.2, p.z, 12); areaHit(p, 1.7, { dmg: 8, knock: 4, down: true }); } },
    // sliding tackle on a streak of water
    run: { dur: 0.55, pose: 'dash', lunge: 10, lungeFor: 0.36, sweep: [0.05, 0.4], dmg: 12, knock: 5, down: true, tick: (p) => {
      if (p.st > 0.4) return;
      part(p.x - p.face * 0.3, 0.1, p.z + rand(-0.3, 0.3), 0xbfe9ff, -p.face * rand(1, 3), rand(1, 3), rand(-1, 1), 0.08, 0.35, true);
      if (Math.random() < 0.35) groundRing(p.x, p.z, 0x9fe0ff, 1.3, 0.25);
    } },
    // uppercut that launches the enemy on a water geyser
    heavy: { dur: 0.62, hit: 0.26, pose: 'heavy', lunge: 3, dmg: 20, knock: 2.5, down: true, launch: 12.5, fx: (p) => geyser(p.x + p.face * 1.1, p.z) },
  },
  necro: {
    // staff slammed straight down
    air: { pose: 'airdive', vx: 0, vy: -17, dmg: 9, knock: 4, land: (p) => {
      areaHit(p, 2.1, { dmg: 14, knock: 5, down: true });
      groundRing(p.x, p.z, 0x7dff6b, 3.4, 0.4); decal(p.x + p.face * 0.5, p.z, 1.8, 4); flash(p.x + p.face * 0.5, 0.4, p.z, 0x7dff6b, 1.8, { life: 0.18 });
      G.shake = Math.max(G.shake, 0.22); sfx('boom');
    } },
    // a ghost claw lunges ahead along the ground
    run: { dur: 0.5, hit: 0.16, pose: 'dash', lunge: 4, lungeFor: 0.14, fx: (p) => {
      shoot({ x: p.x + p.face * 0.9, y: 0.55, z: p.z, vx: p.face * 13, team: 'player', dmg: 13 * p.def.power, r: 0.55, pierce: 2, down: true, knock: 5, color: 0x7dff6b, size: [0.8, 0.55, 0.6], trail: 0x7dff6b, life: 0.45 });
      slash(p, 0x7dff6b, 2.0, 0); sfx('special');
    } },
    // staff spin that throws up bone spikes all round
    heavy: { dur: 0.75, hit: 0.32, pose: 'heavy', lunge: 0, area: 2.4, dmg: 18, knock: 6, down: true, fx: (p) => { boneSpikes(p.x, p.z, 1.8, 9); groundRing(p.x, p.z, 0x7dff6b, 3.6, 0.4); G.shake = Math.max(G.shake, 0.2); sfx('boom'); } },
  },
  train: {
    // body slam with a shockwave
    air: { pose: 'airdive', vx: 3, vy: -15, dmg: 10, knock: 5, land: (p) => {
      areaHit(p, 2.7, { dmg: 16, knock: 7, down: true });
      groundRing(p.x, p.z, 0xffd27a, 4.6, 0.45); dust(p.x, p.z, 10); decal(p.x, p.z, 2.2, 5);
      G.shake = Math.max(G.shake, 0.4); sfx('boom'); p.landT = 0.3;
    } },
    // charging shoulder ram that ploughs through a line
    run: { dur: 0.62, pose: 'atk3', lunge: 11.5, lungeFor: 0.45, sweep: [0.05, 0.47], dmg: 15, knock: 11, down: true, tick: (p) => { if (p.st < 0.45 && Math.random() < 0.6) steam(p.x - p.face * 0.6, p.y + 2.1, p.z, 1); if (p.st < 0.45 && Math.random() < 0.4) dust(p.x - p.face * 0.8, p.z, 1); } },
    // ground pound that knocks down everyone nearby
    heavy: { dur: 0.8, hit: 0.38, pose: 'heavy', lunge: 0, area: 2.9, dmg: 20, knock: 7, down: true, fx: (p) => {
      groundRing(p.x + p.face * 0.5, p.z, 0xffd27a, 5, 0.45); dust(p.x + p.face * 0.5, p.z, 10); decal(p.x + p.face * 0.5, p.z, 2.4, 5); steam(p.x, p.y + 2.2, p.z, 6);
      G.shake = Math.max(G.shake, 0.45); sfx('boom');
    } },
  },
  gundarax: {
    // spinning sword dive
    air: { pose: 'airdive', vx: 8, vy: -11, area: 1.6, dmg: 11, knock: 5, tick: (p) => { if (Math.random() < 0.5) slash(p, 0x35e0ff, 2.4, rand(0, 6), 0.14, 0); }, land: (p) => groundRing(p.x, p.z, 0x35e0ff, 3, 0.3) },
    // jet-thrust stab
    run: { dur: 0.44, hit: 0.16, pose: 'dash', lunge: 13, lungeFor: 0.26, reach: 0.7, dmg: 15, knock: 9, fx: (p) => { slash(p, 0x35e0ff, 2.2, 0, 0.16, 1.4); flash(p.x + p.face * 2, p.y + 1.3, p.z, 0xeaffff, 1.2, { life: 0.12 }); },
      tick: (p) => { if (p.st < 0.26) part(p.x - p.face * 0.8, p.y + 0.9, p.z, 0x6fb0ff, -p.face * 3, 0, 0, 0.12, 0.2, true, 0); } },
    // twin sword uppercut that launches the enemy
    heavy: { dur: 0.55, hit: 0.24, pose: 'heavy', lunge: 3, dmg: 19, knock: 2.5, down: true, launch: 12.5, fx: (p) => { slash(p, 0x35e0ff, 3.0, 1.3); slash(p, 0xeaffff, 2.6, 1.7, 0.2); } },
  },
  motion: {
    // flying machete spin
    air: { pose: 'airdive', lift: 5, area: 1.7, dmg: 10, knock: 5, tick: (p) => { if (Math.random() < 0.6) slash(p, 0x40ff60, 2.5, rand(0, 6), 0.14, 0); } },
    // blitz that passes straight through enemies
    run: { dur: 0.36, pose: 'dash', lunge: 21, lungeFor: 0.22, sweep: [0, 0.24], dmg: 11, knock: 1, stun: 0.7, invuln: 0.32, tick: (p) => { if (p.st < 0.24) flash(p.x - p.face * 0.3, p.y + 1.0, p.z, 0x40ff60, 1.7, { tex: 'soft', life: 0.2, grow: 0.1, op: 0.55 }); } },
    // rapid rifle burst
    heavy: { dur: 0.62, hits: [0.14, 0.24, 0.34, 0.44], pose: 'heavy', lunge: 0, fx: (p) => {
      shoot({ x: p.x + p.face * 1.3, y: p.y + 1.3, z: p.z + rand(-0.1, 0.1), vx: p.face * 19, team: 'player', dmg: 6 * p.def.power, r: 0.3, color: 0x40ff60, size: [0.8, 0.08, 0.08], knock: 1.5, life: 0.7 });
      flash(p.x + p.face * 1.3, p.y + 1.3, p.z, 0x40ff60, 0.9, { life: 0.08 }); p.kx = -p.face * 1.4; sfx('shoot');
    } },
  },
  yann: {
    // gravity drop that drags nearby enemies down and in
    air: { pose: 'airdive', vx: 0, vy: -18, land: (p) => {
      for (const t of G.fighters) {
        if (t.team !== 'enemy' || !isTarget(t) || Math.hypot(t.x - p.x, t.z - p.z) > 3.8) continue;
        const pull = (p.x - t.x) * (t.boss ? 1.5 : 5);
        if (damage(t, 12 * p.def.power, Math.sign(p.x - t.x) || 1, { down: true, knock: 0.01 })) { t.kx = pull; addPower(5); }
      }
      groundRing(p.x, p.z, 0xc060ff, 5.5, 0.5); flash(p.x, 0.8, p.z, 0xc060ff, 5, { tex: 'ring', life: 0.35, grow: -0.85 });
      G.shake = Math.max(G.shake, 0.3); sfx('boom');
    } },
    // gravity pull that drags an enemy in
    run: { dur: 0.5, hit: 0.2, pose: 'dash', lunge: 0, fx: (p) => {
      const t = foeAhead(p, 7.5);
      sfx('special');
      if (!t) { flash(p.x + p.face * 2, p.y + 1.3, p.z, 0xc060ff, 1.4, { tex: 'ring', life: 0.25, grow: -0.7 }); return; }
      const want = p.x + p.face * 1.3;
      fx(B(Math.abs(t.x - p.x), 0.06, 0.06, 0xe0a0ff, (t.x + p.x) / 2, p.y + 1.3, p.z, true), 0.14);
      flash(t.x, t.y + 1.1, t.z, 0xc060ff, 2.4, { tex: 'ring', life: 0.3, grow: -0.85 });
      if (damage(t, 8 * p.def.power, -p.face, { stun: 0.8, knock: 0.01 })) addPower(4);
      t.kx = (want - t.x) * (t.boss ? 1.5 : 7); t.z += (p.z - t.z) * 0.7;
    } },
    // lifts an enemy off the ground and throws them into the others
    heavy: { dur: 0.85, hit: 0.18, pose: 'heavy', lunge: 0,
      fx: (p) => {
        const t = foeAhead(p, 3, 1.2);
        p.held = null; p.threw = false; p.bowled = new Set();
        if (!t) return;
        sfx('special');
        if (t.boss) { if (damage(t, 20 * p.def.power, p.face, {})) addPower(8); flash(t.x, t.y + 1.2 * t.scale, t.z, 0xc060ff, 3.5, { tex: 'ring', life: 0.35, grow: -0.85 }); return; }
        p.held = t; setState(t, 'hurt', 1.3); t.hurtPose = 'hurt';
      },
      tick: (p, dt) => {
        const t = p.held;
        if (!t || !t.alive) return;
        if (p.st < 0.58 && t.state === 'hurt') {          // floating in the grip
          t.x += (p.x + p.face * 1.5 - t.x) * Math.min(1, dt * 10); t.z += (p.z - t.z) * Math.min(1, dt * 10);
          t.y = Math.min(2.3, t.y + dt * 8); t.vy = 0; t.kx = 0;
          if (Math.random() < 0.6) part(t.x + rand(-0.4, 0.4), t.y + rand(0, 0.4), t.z, 0xd9a0ff, 0, rand(1, 3), 0, 0.07, 0.3, true, 0);
        } else if (!p.threw) {                            // thrown
          p.threw = true; t.invuln = 0;
          if (damage(t, 20 * p.def.power, p.face, { down: true, knock: 15, launch: 5 })) addPower(8);
          flash(t.x, t.y + 1, t.z, 0xc060ff, 2, { tex: 'ring', life: 0.25, grow: 2 });
        } else if (t.y > 0.1) {                           // bowls over anyone in the way
          for (const o of G.fighters) if (o !== t && o.team === 'enemy' && isTarget(o) && !p.bowled.has(o) && Math.hypot(o.x - t.x, o.z - t.z) < 1.2) { p.bowled.add(o); damage(o, 12 * p.def.power, p.face, { down: true, knock: 7 }); }
        }
      } },
  },
};

function startGame(levelIdx = 0) {
  G.score = 0; G.lives = startLives(); G.power = 0;
  const L = LEVELS[levelIdx];
  showCards(`STAGE ${levelIdx + 1}: ${L.name}`, L.intro, () => loadLevel(levelIdx));
}

function levelComplete() {
  if (G.mode !== 'play') return;
  setMode('clear');
  G.clearT = 0;
  const p = G.player;
  for (const q of G.players) if (isTarget(q) && q.y <= 0) { setState(q, 'victory'); q.vx = q.vz = 0; q.face = 1; }
  const secs = Math.round(G.levelT), h = G.hits;
  if (rare('sevens')) G.score += G.score - G.levelStartScore;            // lucky sevens: the stage's points count twice
  $('clscore').textContent = String(G.score).padStart(6, '0');
  $('cltime').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('clhits').textContent = h;
  $('clcombo').textContent = G.comboMax;
  const rank = h <= 4 ? 'S' : h <= 10 ? 'A' : h <= 20 ? 'B' : 'C';
  $('clrank').textContent = rank;
  const won = G.tale && G.tale.done === 'B' && TROPHIES[G.levelIdx];
  $('clroute').textContent = G.tale && G.tale.done ? ROUTES[G.levelIdx][G.tale.done].name + (won ? `. TROPHY: ${won.name} (${won.note})` : '') : '';
  save.cleared = Math.max(save.cleared, G.levelIdx + 1);                      // the next stage is unlocked for good
  $('clnew').innerHTML = '';
  if (STORY) {
    // coins for the pet shop, and beating stage 6 opens the hero that this one unlocks
    const bonus = { S: 20, A: 15, B: 10, C: 5 }[rank];
    save.coins += bonus;
    const fresh = G.levelIdx === LEVELS.length - 1 ? unlockHeroes() : [];
    $('clnew').innerHTML = `COINS: +${G.coinsGot} PICKED UP, +${bonus} FOR RANK ${rank}` + fresh.map((c) => `<br>NEW HERO UNLOCKED: ${c.name}`).join('');
    if (fresh.length) G.fresh = fresh[0].id;
  }
  const best = (save.best[save.diff] ||= {}), old = best[G.levelIdx];
  if (!old || RANKS.indexOf(rank) > RANKS.indexOf(old)) best[G.levelIdx] = rank;
  const top = (save.top[save.diff] ||= {}), was = top[G.levelIdx], pts = G.score - G.levelStartScore;
  top[G.levelIdx] = { score: Math.max(was ? was.score : 0, pts), time: Math.min(was ? was.time : 1e9, secs) };
  store();
  $('banner').classList.add('hide'); G.bannerT = 0;
  sfx('super');
}

function afterClear() {
  const L = G.level, n = G.levelIdx + 1, last = n === LEVELS.length, R = G.tale && G.tale.done && ROUTES[G.levelIdx][G.tale.done];
  // story test build: the closing pictures say what was earned, and the last stage ends on the ending put together from all five
  const fin = STORY && n === ROUTES.length;                  // the fifth stage: the ending is shown here, and stage 6 follows from it
  const outro = fin ? endingCards() : STORY && last ? tideCards() : R && R.outro ? L.outro.map((c, k) => ({ ...c, lines: R.outro[k] || c.lines })) : L.outro;
  showCards(fin ? 'YOUR ENDING' : !last ? 'STAGE CLEAR' : STORY ? 'THE END' : 'THE END?', outro, () => {
    if (n < LEVELS.length) {
      const N = LEVELS[n];
      showCards(`STAGE ${n + 1}: ${N.name}`, N.intro, () => loadLevel(n));
    } else { buildTitle(); setMode('title'); }
  });
}

// ---------------------------------------------------------------- fighters
function spawnFighter(def, team, x, z) {
  const rig = makeRig(def.look);
  const scale = def.look.scale || 1;
  const shadow = new THREE.Mesh(CIRCLE, SHADOW);
  shadow.rotation.x = -Math.PI / 2;
  const f = {
    def, team, rig, shadow, x, y: 0, z, vx: 0, vy: 0, vz: 0, kx: 0, face: team === 'player' ? 1 : -1,
    hp: def.hp, maxHp: def.hp, state: 'idle', st: 0, dur: 0, cd: rand(0.4, 1.6), invuln: 0, flashT: 0,
    alive: true, hitDone: false, scale, radius: 0.32 * scale * (def.look.wide || 1), boss: !!def.boss,
    anim: rand(0, 10), zOff: rand(-0.3, 0.3), groundT: 0, pose: 'idle', stagger: 0,
  };
  if (G.vs) vsFighter(f, team);
  scene.add(rig.root); scene.add(shadow);
  f.casts = rig.meshes.filter((m) => m.castShadow).map((src) => {
    const sm = new THREE.Mesh(src.geometry, CAST);
    sm.matrixAutoUpdate = false; sm.frustumCulled = false; sm.renderOrder = 3;
    scene.add(sm);
    return { sm, src };
  });
  G.fighters.push(f);
  return f;
}

function spawnEnemy(type, x, z, entering, face) {
  const boss = !!BOSSES[type];
  const base = boss ? BOSSES[type] : ENEMIES[type];
  const k = G.levelIdx;
  const def = { ...base, boss, hp: Math.round(base.hp * (boss ? 1 : 1 + 0.12 * k) * rules().hp), dmg: base.dmg * (boss ? 1 : (1 + 0.08 * k) * (base.extra ? 0.9 : 1)) };
  if (base.variants) { const v = face ?? (Math.random() * base.variants) | 0; def.look = { ...base.look, ...(base.looks ? base.looks[v] : null), v }; }   // a different head and colours each time
  const f = spawnFighter(def, 'enemy', x, z);
  f.entering = entering; f.type = type;
  if (def.glow && G.tale) haloOn(f, def.glow);                // an enemy that only exists on some story paths
  if (def.tint) tintRig(f.rig, def.tint, def.lift);
  if (rare('bighead') && !boss) f.rig.head.scale.setScalar(1.6);
  return f;
}

// a little health bar that shows over a regular enemy for a moment after it is hit
const FOE_BACK = new THREE.SpriteMaterial({ color: 0x07070d, depthTest: false, fog: false });
const FOE_FILL = [0xff4a3a, 0xffc21f, 0x6be04a].map((color) => new THREE.SpriteMaterial({ color, depthTest: false, fog: false }));
function showFoeBar(f) {
  if (!f.bar) {
    const back = new THREE.Sprite(FOE_BACK), fill = new THREE.Sprite(FOE_FILL[2]);
    fill.center.set(0, 0.5); back.renderOrder = 8; fill.renderOrder = 9;
    scene.add(back, fill);
    f.bar = { back, fill };
  }
  f.barT = 1.8;
}

function removeFighter(f) {
  f.alive = false;
  if (f.bar) { scene.remove(f.bar.back, f.bar.fill); f.bar = null; }
  if (f.prop) { scene.remove(f.prop); f.prop = null; }
  if (f.fuseMark) { scene.remove(f.fuseMark); f.fuseMark = null; }
  if (f.mark) { scene.remove(f.mark); f.mark = null; }
  if (f.tag) { scene.remove(f.tag); f.tag = null; }
  if (f.halo) { scene.remove(f.halo); f.halo = null; }
  if (f.orbit) { for (const g of f.orbit) scene.remove(g); f.orbit = null; }
  scene.remove(f.rig.root); scene.remove(f.shadow);
  for (const c of f.casts) scene.remove(c.sm);
}

function setState(f, s, dur = 0) {
  if (f.actEnd) { const e = f.actEnd; f.actEnd = null; e(); }
  f.actFn = null; f.actTick = null;
  f.state = s; f.st = 0; f.dur = dur; f.hitDone = false; f.telegraph = false; f.bounced = false; f.tumble = 0;
  if (f.prop) { scene.remove(f.prop); f.prop = null; if (f.rig.foreR) f.rig.foreR.visible = true; }
  if (f.mark) { scene.remove(f.mark); f.mark = null; }
  if (f.burrowed) { f.burrowed = false; f.sink = 0; f.hidden = false; }
  if (f.spinYaw) { f.spinYaw = false; f.yaw = undefined; }
  if (f.hold) { if (f.hold.mesh) scene.remove(f.hold.mesh); f.hold = null; f.grabCd = G.time + 6; }       // let go: cannot be caught again straight away
  if (s === 'down' || s === 'dead') f.groundT = 0;
}

const isTarget = (f) => f.alive && !f.safe && f.state !== 'dead' && f.state !== 'flyoff' && (f.state !== 'reboard' || f.catchable) && f.state !== 'rise';
const foesAlive = () => G.fighters.some((f) => f.team === 'enemy' && f.alive);
const addPower = (v) => { G.power = clamp(G.power + v * (G.vs ? (v > 0 ? VS.gain : 1) : (v > 0 && buff('lucky') ? 1.25 : 1) * (v > 0 && prize('core') ? 1.4 : 1)), 0, 100); };

function nearestFoe(f) {
  let best = null, bd = 1e9;
  for (const t of G.fighters) {
    if (t.team === f.team || !isTarget(t) || t.entering) continue;
    const d = Math.abs(t.x - f.x) + Math.abs(t.z - f.z) * 1.5 - (t.taunt ? 60 : 0);      // a decoy draws them before anyone else
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
// takes a regular enemy out of the fight with no body left behind (shrunk to nothing, turned into a frog): it still counts as beaten
function vanish(t, dirx = 1) {
  if (!t.alive) return;
  kill(t, dirx);
  if (!t.isPlayer) removeFighter(t);
}

function kill(t, dirx) {
  t.hp = 0; t.move = null;
  if (G.tale) storyKill(t);
  if (t.team === 'enemy' && !G.vs) {
    G.score += t.def.score || 0;
    if (!t.boss && Math.random() < (rare('feast') ? 0.4 : prize('gold') ? 0.2 : 0.1)) dropPickup('food', t.x, t.z);
    else if (STORY && !t.boss && !t.gold && Math.random() < 0.14) dropPickup('gold', t.x, t.z);      // story test build: now and then they drop a coin for the pet shop
    if (!t.boss && G.tale && prize('bombs')) G.tale.booms.push({ x: t.x, z: t.z, t: 0.22 });      // the bomb bag: it goes off where they fell
    if (t.gold) { for (let i = 0; i < 3; i++) dropPickup('gold', t.x + rand(-0.9, 0.9), t.z + rand(-0.4, 0.6)); dropPickup('food', t.x, t.z + 0.8); burst(t.x, 1.2, t.z, 0xffc533, 16, 6, 0.16, true); }
  }
  if (t.def.flyoff) { setState(t, 'flyoff'); t.vx = t.vz = t.kx = 0; banner('EVIL SHARK', 'flies off!'); return; }
  if (t.def.reboard) { setState(t, 'reboard'); t.vx = t.vz = t.kx = 0; return; }
  setState(t, 'dead');
  t.kx = dirx * 6; t.vy = 6.5; t.y = Math.max(t.y, 0.01);
  if (t.boss) {
    if (G.world.engine && t === G.boss && G.arena && G.arena.type === 'boss') G.world.engine.on = 0;      // stage 6: the Tide Engine runs down
    G.hitstop = 0.3; G.shake = 0.6; G.slowT = 1.1; G.white = 1; sfx('boom');
    burst(t.x, 1.5, t.z, 0xffe14a, 24, 7, 0.25, true);
    let next = 0.1, n = 0;
    G.emitters.push({ life: 0.5, tick(dt) {
      next -= dt;
      if (next > 0 || !t.alive) return;
      next = 0.07; n++;
      const x = t.x + rand(-0.9, 0.9), y = t.y + rand(0.4, 2.2), z = t.z + rand(-0.4, 0.4);
      flash(x, y, z, n % 2 ? 0xffaa22 : 0xffffff, rand(1.4, 2.4), { tex: n % 2 ? 'soft' : 'star', life: 0.2 });
      flash(x, y, z, 0xffd27a, 1.2, { tex: 'ring', life: 0.25, grow: 2 });
      G.shake = Math.max(G.shake, 0.3); sfx('boom');
    } });
  }
}

const METAL = ['robot', 'gorilla', 'croc', 'crocboss', 'shark', 'nick', 'prober'];        // these ring when hit
function damage(t, dmg, dirx, o = {}) {
  if (!G.vs) return hurt(t, dmg, dirx, o);
  // versus: what happens to whoever is hit (thrown up off the floor, laid out on it) happens on their own floor
  if (t.y < -1.2) return false;          // nothing done up on a platform reaches whoever is standing on the roof under it
  if (t.isPlayer && G.vs.ph !== 'fight') return false;      // and nobody is hurt before FIGHT! or after the round is settled
  const lift = G.lift;
  G.lift = t.base;
  try {
    if (!t.isPlayer) return hurt(t, dmg, dirx, o);
    // a hero: the string they are caught in only goes so far, and its last hit throws them out of it
    const cap = t.maxHp * VS.chain, had = t.chain || 0;
    if (had >= cap - 0.01) return false;
    const by = G.players[1 - t.pi], tough = (f) => f.maxHp * f.def.power;
    let d = dmg * VS.hurt * Math.pow(tough(t) / tough(by), VS.even);
    if (had + d >= cap - 0.01) { d = cap - had; o = { ...o, down: true, knock: Math.max(o.knock ?? 5, 7), launch: Math.max(o.launch || 6, 6) }; }
    if (!o.down && o.stun > VS.stun) o = { ...o, stun: VS.stun };
    if (!hurt(t, d, dirx, o)) return false;
    t.chain = had + d; t.freeT = 0;
    if (t.chain >= cap - 0.01 && t.hp > 0) vsClear(t);
    return true;
  } finally { G.lift = lift; }
}
// the string is over: nothing more lands on them until they have been back on their feet
function vsClear(t) {
  t.chain = t.maxHp * VS.chain;
  flash(t.x, t.y + 1.1, t.z, 0xffffff, 2.6, { tex: 'ring', life: 0.25, grow: 2 });
}
// held out of control for too long without a break: they are thrown clear, the same as at the end of a long string
function vsBreak(t) {
  vsClear(t);
  if (t.state === 'held') { t.hold.t = 0; return; }
  if (t.state !== 'hurt') return;
  const o = G.players[1 - t.pi];
  setState(t, 'down'); t.kx = (Math.sign(t.x - o.x) || -o.face) * 7; t.vy = 6; t.y = Math.max(t.y, 0.01);
}
function hurt(t, dmg, dirx, o) {
  if (!isTarget(t) || t.invuln > 0) return false;
  if (t.state === 'down' && t.y <= 0) return false;
  if (t.state === 'held') return false;                 // being held is the attack: nobody else gets a free hit
  if (G.tale) {
    if (t.yielding && !(o.by && o.by.isPlayer)) return false;       // only a hero's own hand can finish someone who has given up
    if (t.catchable) { sharkCaught(t); return true; }
    if (t.isPlayer) G.tale.by = o.by || null;
  }
  if (t.isPlayer && !G.vs) dmg *= rules().hurt * (buff('fur') ? 0.88 : 1);
  if (t.fuse !== undefined) { o = { ...o, down: true, knock: 9, launch: 7 }; dmg = Math.min(dmg, t.hp - 1); }      // it is going to blow anyway: knock it clear
  t.hp -= dmg; t.flashT = 0.1;
  if (t.isPlayer) { G.hits++; G.comboT = 0; } else if (t.team === 'enemy') { G.combo = (G.comboT > 0 ? G.combo : 0) + 1; G.comboT = 2.2; G.comboMax = Math.max(G.comboMax, G.combo); if (!t.boss) showFoeBar(t); }
  spark(t.x, t.y + 1.1 * t.scale, t.z, dmg >= 14 || !!o.down, t.team === 'player' ? 0xff6a4a : 0xffe14a);
  t.hurtPose = Math.random() < 0.5 ? 'hurt' : 'hurt2';
  if (t.def.look.kind === 'robot') for (let i = 0; i < 5; i++) part(t.x, t.y + rand(0.8, 1.5), t.z, i % 2 ? 0xffe14a : 0x9fe0ff, rand(-5, 5), rand(1, 6), rand(-3, 3), 0.06, 0.35, true);
  if (t.isPlayer) { G.shake = Math.max(G.shake, 0.18); const s = G.side; if (G.vs) G.side = t.side; addPower(4); G.side = s; sfx('hurt'); }       // being hit fills the meter of whoever was hit else sfx(METAL.includes(t.def.look.kind) ? 'clang' : 'hit');
  if (t.hp <= 0 && G.tale && storyDown(t)) return true;                        // story test build: some do not simply fall over
  if (t.hp <= 0 && willBlow(t)) { t.hp = 1; lightFuse(t); return true; }       // the finishing blow sets it off instead
  if (t.hp <= 0) { kill(t, dirx); return true; }
  if (t.boss) {
    t.stagger += dmg;
    t.kx = dirx * 1.2;
    if (t.stagger >= 70 && !(t.move && t.move.armored)) { t.stagger = 0; t.move = null; setState(t, 'hurt', 0.45); t.kx = dirx * 4; }
  } else if (o.down) {
    setState(t, 'down'); t.kx = dirx * (o.knock ?? 5); t.vy = o.launch || 6; t.y = Math.max(t.y, 0.01);
  } else {
    setState(t, 'hurt', o.stun || 0.3); t.kx = dirx * (o.knock || 1.5);
  }
  return true;
}

function hitBreakable(b, n) {
  b.hp -= n; b.shake = 0.15;
  sfx('break');
  burst(b.x, 0.8, b.z, pick(b.colors), 4, 4, 0.18);
  if (b.half && !b.halved && b.hp > 0 && b.hp <= b.maxHp / 2) { b.halved = true; b.half(b, FXAPI); }
  if (b.hp > 0) return;
  for (let i = 0; i < 10; i++) burst(b.x + rand(-0.5, 0.5), rand(0.3, 1.4), b.z, pick(b.colors), 1, 6, rand(0.2, 0.4));
  flash(b.x, 0.9, b.z, 0xffffff, 1.6, { life: 0.14 });
  if (!(b.wreck && b.wreck(b, FXAPI))) scene.remove(b.mesh);   // some props leave a wreck behind
  G.world.breakables.splice(G.world.breakables.indexOf(b), 1);
  G.score += 50;
  if (b.crystal && G.tale) { G.tale.crystals++; banner('CRYSTAL PILE SMASHED', `${G.tale.crystals} / 3`, 2); sfx('coin'); }
  if (b.core && G.race) raceCore(b);
  if (b.drop === 'gold') { for (let i = 0; i < 3; i++) dropPickup('gold', b.x + rand(-0.8, 0.8), b.z + rand(-0.3, 0.6)); return; }
  const r = Math.random();
  const kind = b.drop || (rare('feast') ? 'food' : r < 0.35 ? 'food' : r < 0.55 ? 'power' : r < 0.8 ? 'gold' : null);
  if (rare('feast')) foundRare('EVERY CRATE HAS FOOD IN IT');
  if (kind) dropPickup(kind, b.x, b.z + 0.4);
}

function meleeHit(a, o) {
  let any = false; o.by = a;
  for (const t of G.fighters) {
    if (t.team === a.team || !isTarget(t)) continue;
    const dx = (t.x - a.x) * a.face;
    if (dx < -0.4 || dx > o.range + t.radius) continue;
    if (Math.abs(t.z - a.z) > (o.zr || 0.8) + (t.boss ? 0.3 : 0)) continue;
    if (Math.abs(t.y - a.y) > 1.7) continue;
    if (o.seen) { if (o.seen.has(t)) continue; o.seen.add(t); }
    if (damage(t, o.dmg, a.face, o)) { any = true; if (a.isPlayer) addPower(o.dmg * 0.55 * a.def.gain); }
  }
  if (a.team === 'player') {
    // a rolling bomb can be batted back at whoever sent it
    for (const s of G.shots) {
      const dx = (s.x - a.x) * a.face;
      if (s.team === 'player' || dx < -0.4 || dx > o.range + 0.6 || Math.abs(s.z - a.z) > 1.0) continue;
      if (s.pop) { s.life = 0; any = true; sfx('splash'); addPower(3); continue; }                       // a big bubble bursts
      if (!s.bomb) continue;
      s.team = 'player'; s.vx = a.face * 10; s.life = Math.max(s.life, 1.0); s.hit.clear(); any = true;
      spark(s.x, 0.6, s.z, true, 0xffe14a); sfx('hit'); addPower(4);
    }
    for (const b of [...G.world.breakables]) {
      if (o.seen) { if (o.seen.has(b)) continue; }
      const dx = (b.x - a.x) * a.face;
      if (dx > -0.3 && dx < o.range + b.r && Math.abs(b.z - a.z) < 1.0) { if (o.seen) o.seen.add(b); hitBreakable(b, o.dmg >= 14 ? 2 : 1); any = true; }
    }
  }
  if (any && a.isPlayer) G.hitstop = 0.045;
  return any;
}

// hits every enemy within a radius of the attacker (slams, spins, shockwaves)
function areaHit(a, r, o) {
  let any = false; o.by = a;
  for (const t of G.fighters) {
    if (t.team === a.team || !isTarget(t) || Math.hypot(t.x - a.x, t.z - a.z) > r + t.radius || Math.abs(t.y - a.y) > (G.vs ? 1.6 : 2.2)) continue;      // (versus: a slam on the roof does not reach the platform over it)
    if (o.seen) { if (o.seen.has(t)) continue; o.seen.add(t); }
    if (damage(t, o.dmg, Math.sign(t.x - a.x) || a.face, o)) { any = true; if (a.isPlayer) addPower(o.dmg * 0.45 * a.def.gain); }
  }
  for (const b of [...G.world.breakables]) {
    if (Math.hypot(b.x - a.x, b.z - a.z) > r + b.r) continue;
    if (o.seen) { if (o.seen.has(b)) continue; o.seen.add(b); }
    hitBreakable(b, o.dmg >= 14 ? 2 : 1);
  }
  return any;
}

// ---------------------------------------------------------------- effects
function burst(x, y, z, color, n = 6, speed = 4, size = 0.15, glow = false, grav = 1) {
  for (let i = 0; i < n; i++) {
    if (G.parts.length > 220) { const o = G.parts.shift(); scene.remove(o.mesh); }
    const mesh = B(size, size, size, color, x, y + G.lift, z, glow);
    scene.add(mesh);
    G.parts.push({ mesh, vx: rand(-1, 1) * speed, vy: rand(0.2, 1) * speed, vz: rand(-1, 1) * speed * 0.6, life: rand(0.3, 0.6), max: 0.6, grav, size, floor: G.lift });
  }
}

function fx(mesh, life) { mesh.position.y += G.lift; scene.add(mesh); G.parts.push({ mesh, vx: 0, vy: 0, vz: 0, life, max: life, grav: 0, size: 0, fixed: true }); }

// ---- painted effect sprites
function canvasTex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.translate(32, 32); draw(g);
  return new THREE.CanvasTexture(c);
}
const TEX = {
  star: canvasTex((g) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.4, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(-32, -32, 64, 64);
    g.fillStyle = '#fff'; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 6 : 31; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill();
  }),
  arc: canvasTex((g) => { for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(255,255,255,${0.14 + i * 0.17})`; g.lineWidth = 11 - i * 1.7; g.beginPath(); g.arc(-8, 0, 27, -1.15 + i * 0.03, 1.15 - i * 0.03); g.stroke(); } }),
  ring: canvasTex((g) => { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.stroke(); }),
  soft: canvasTex((g) => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-32, -32, 64, 64); }),
  // the glowing rune ring under the player's hero
  rune: canvasTex((g) => {
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 29, 0, 7); g.stroke();
    g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 21, 0, 7); g.stroke();
    for (let i = 0; i < 10; i++) {
      g.save(); g.rotate((i * Math.PI) / 5); g.translate(0, -25);
      g.beginPath();
      if (i % 3 === 0) { g.moveTo(-2, -2); g.lineTo(2, 0); g.lineTo(-2, 2); }
      else if (i % 3 === 1) { g.moveTo(-2, -2); g.lineTo(-2, 2); g.lineTo(2, 2); g.moveTo(1, -2); g.lineTo(2, -1); }
      else { g.moveTo(0, -2.5); g.lineTo(0, 2.5); g.moveTo(-2, 0); g.lineTo(2, 0); }
      g.stroke(); g.restore();
    }
  }),
};

function flatMesh(tex, color, size) {
  const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  m.rotation.x = -Math.PI / 2; m.scale.set(size, size, 1); m.renderOrder = 2;
  return m;
}

const roomForFx = () => { if (G.parts.length > (opt().gfx === 'low' ? 110 : 260)) { const o = G.parts.shift(); scene.remove(o.mesh); } };

// a camera-facing flash that grows and fades
function flash(x, y, z, color, size, o = {}) {
  roomForFx();
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX[o.tex || 'star'], color, transparent: true, depthWrite: false, fog: false, blending: o.solid ? THREE.NormalBlending : THREE.AdditiveBlending, rotation: o.rot ?? rand(0, 6) }));
  m.position.set(x, y + G.lift, z); m.scale.set(size, size, 1);
  scene.add(m);
  const life = o.life || 0.16;
  G.parts.push({ mesh: m, sheet: true, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, life, max: life, size, grow: o.grow ?? 1.2, op: o.op ?? 1, flip: o.flip || 1 });
}

// a ring that spreads along the ground
function groundRing(x, z, color, size, life = 0.4) {
  roomForFx();
  const m = flatMesh(TEX.ring, color, 0.3);
  m.position.set(x, 0.06 + G.lift, z);
  scene.add(m);
  G.parts.push({ mesh: m, sheet: true, vx: 0, vy: 0, vz: 0, life, max: life, size: 0.3, grow: size / 0.3, op: 1 });
}

// one small chunk with its own velocity
function part(x, y, z, color, vx, vy, vz, size = 0.12, life = 0.6, glow = false, grav = 1) {
  roomForFx();
  const mesh = B(size, size, size, color, x, y + G.lift, z, glow);
  scene.add(mesh);
  G.parts.push({ mesh, vx, vy, vz, life, max: life, grav, size, floor: G.lift });
}

function dust(x, z, n = 4) {
  for (let i = 0; i < n; i++) flash(x + rand(-0.3, 0.3), 0.15, z + rand(-0.2, 0.2), 0xb8b0a8, rand(0.5, 0.8), { tex: 'soft', solid: true, life: rand(0.3, 0.5), grow: 1.6, op: 0.5, vx: rand(-1.4, 1.4), vy: rand(0.2, 0.7) });
}

function splash(x, y, z, n = 8) {
  for (let i = 0; i < n; i++) part(x, y, z, 0xbfe9ff, rand(-3, 3), rand(2, 6), rand(-2, 2), 0.09, 0.55, true);
  flash(x, y, z, 0x9fe0ff, 1.3, { tex: 'soft', life: 0.22 });
  groundRing(x, z, 0x9fe0ff, 1.8, 0.35);
}

// hit spark: a star flash with a ring, bigger for heavy hits
function spark(x, y, z, heavy, color) {
  flash(x, y, z, color, heavy ? 1.9 : 1.1, { life: heavy ? 0.2 : 0.13 });
  flash(x, y, z, 0xffffff, heavy ? 1.2 : 0.7, { tex: 'ring', life: heavy ? 0.24 : 0.16, grow: 2.2 });
  for (let i = 0; i < (heavy ? 6 : 3); i++) part(x, y, z, color, rand(-5, 5), rand(0, 5), rand(-3, 3), 0.08, 0.3, true);
}

// a crescent of light left behind a weapon swing
function slash(p, color, size, rot = 0, life = 0.16, ahead = 0.85) {
  flash(p.x + p.face * ahead, p.y + 1.25, p.z + 0.12, color, size, { tex: 'arc', life, grow: 0.25, rot: rot * p.face, flip: p.face });
}

function steam(x, y, z, n = 4) {
  for (let i = 0; i < n; i++) flash(x + rand(-0.2, 0.2), y + rand(-0.2, 0.2), z, 0xf2f2f2, rand(0.4, 0.7), { tex: 'soft', solid: true, life: rand(0.3, 0.55), grow: 1.8, op: 0.55, vx: rand(-0.6, 0.6), vy: rand(0.8, 1.8) });
}

// a dark mark left on the ground (scorch marks, cracked earth)
function decal(x, z, size, life = 5, color = 0x000000) {
  roomForFx();
  const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: TEX.soft, color, transparent: true, depthWrite: false, fog: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.04 + G.lift, z); m.renderOrder = 1;
  scene.add(m);
  G.parts.push({ mesh: m, sheet: true, vx: 0, vy: 0, vz: 0, life, max: life, size, grow: 0, op: 0.75 });
}

// what breakable props may use when they are damaged or wrecked
const Pets = initPets({ G, scene, VIEW, damage, isTarget, flash, part, burst, groundRing, dust, sfx });
// ---------------------------------------------------------------- luck
// Every time a stage starts, a luck number from 1 to 100 is rolled. Most numbers do nothing; some make one rare thing happen
// in that stage. The ones a player has seen are remembered (save.rare) and counted on the stage screen. `&luck=40` forces a number.
const RARE = [
  { id: 'gold', lo: 1, hi: 8, name: 'GOLDEN ENEMY' },            // one enemy is solid gold: tough, and worth a lot
  { id: 'bighead', lo: 9, hi: 14, name: 'BIG HEAD DAY' },        // everybody's head is huge
  { id: 'lost', lo: 15, hi: 24, name: 'LOST ENEMY' },            // an enemy from another stage wanders in
  { id: 'shadow', lo: 25, hi: 30, name: 'SHADOW OVERHEAD' },     // something very big flies over (not in stage 5, where it is really there)
  { id: 'rainbow', lo: 31, hi: 36, name: 'RAINBOW FISH' },       // the rainbow Barbosa fish swims by: catch it for a full power bar
  { id: 'nap', lo: 37, hi: 44, name: 'NAPPING PET' },            // a pet is asleep by the road: wake it for snacks
  { id: 'feast', lo: 45, hi: 52, name: 'FEAST' },                // every crate has food in it
  { id: 'sevens', lo: 77, hi: 77, name: 'LUCKY SEVENS' },        // double score for the stage
];
const rare = (id) => G.rare === id;
function rollLuck() {
  G.luck = +new URLSearchParams(location.search).get('luck') || 1 + Math.floor(Math.random() * 100);
  const r = RARE.find((q) => G.luck >= q.lo && G.luck <= q.hi && !(q.id === 'shadow' && G.levelIdx === 4));
  G.rare = r ? r.id : null; G.rareSeen = false; G.rareT = 0; G.rareObj = null;
  if (rare('bighead')) for (const q of G.players) q.rig.head.scale.setScalar(1.6);
  if (rare('nap')) {
    const g = petPose(save.pet === 'cat' ? 'milo' : 'cat').object;
    g.scale.set(1.3, 0.8, 1.3); g.position.set(10.5, 0, G.world.zMin + 0.5); scene.add(g);
    G.rareObj = { g, awake: false, t: 0, z: 0 };
  }
}
// the player has now actually seen it: say so, and remember it
function foundRare(sub = '') {
  if (G.rareSeen || !G.rare) return;
  G.rareSeen = true;
  if (!save.rare.includes(G.rare)) { save.rare.push(G.rare); store(); }
  banner(RARE.find((q) => q.id === G.rare).name, `RARE EVENT! ${sub}`, 2.8); sfx('coin');
}
function makeGold(f) {
  f.gold = true; f.hp = f.maxHp = Math.round(f.maxHp * 2.5); f.def.score = (f.def.score || 100) * 10;
  for (const m of f.rig.meshes) {
    if (!m.userData.m || !m.userData.m.isMeshLambertMaterial) continue;
    const g = m.userData.m.clone(); g.color.set(0xffc533); g.emissive.set(0x5a3a00); m.userData.m = g; m.material = g;
  }
}
// called for every enemy that walks in from an arena's queue
function rareSpawn(f, q) {
  if (rare('gold') && !G.rareSeen && G.arenaIdx >= 1) { makeGold(f); foundRare('BEAT IT FOR A BIG REWARD'); }
  if (q.lost) foundRare('IT WANDERED IN FROM ANOTHER STAGE');
}
const lostType = () => LEVELS[(G.levelIdx + 1 + ((Math.random() * (LEVELS.length - 1)) | 0)) % LEVELS.length].mooks[0];
// the rainbow Barbosa fish: its own material, so its colour can cycle without touching anything else
function rainbowFish(s = 1) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const m of [Ball(0.16 * s, 0xffffff), B(0.16 * s, 0.2 * s, 0.04, 0xffffff, -0.2 * s, 0, 0), B(0.1 * s, 0.08 * s, 0.03, 0xffffff, 0, 0.17 * s, 0)]) { m.material = mat; g.add(m); }
  g.userData.mat = mat;
  return g;
}
function sharkShadow() {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false });
  const add = (sx, sz, x, z, rot = 0) => { const m = new THREE.Mesh(CIRCLE, mat); m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.rotation.y = rot; m.scale.set(sx, sz, 1); m.position.set(x, 0, z); g.add(m); };
  add(4.2, 1.3, 0, 0);                                                       // body, nose to the left
  add(1.4, 0.45, 4.7, 0.8, -0.8); add(1.4, 0.45, 4.7, -0.8, 0.8);            // tail
  add(2.0, 0.6, -0.2, 1.7, -1.1); add(2.0, 0.6, -0.2, -1.7, 1.1);            // wings
  g.position.y = 0.07;
  return g;
}
function updateRare(dt) {
  if (!G.rare || G.mode !== 'play') return;
  const o = G.rareObj;
  if (rare('bighead') || rare('sevens')) { if (G.levelT > 3) foundRare(rare('sevens') ? 'DOUBLE SCORE FOR THIS STAGE' : 'EVERYBODY HAS ONE'); return; }
  if (rare('shadow')) {
    G.rareT += dt;
    if (G.rareT > 9 && !G.cine) {
      G.rareT = -45;                                                          // and once more, much later
      const g = sharkShadow(), x0 = G.camX + 17; let t = 0;
      scene.add(g); sfx('flyover'); foundRare('WHAT WAS THAT?');
      G.emitters.push({ life: 4.4, tick(d) { t += d; g.position.x = x0 - t * 8; g.position.z = 0.2 + Math.sin(t * 2) * 0.4; G.shake = Math.max(G.shake, 0.06); if (Math.random() < 0.3) dust(g.position.x + rand(-3, 3), rand(-2, 3), 1); if (t >= 4.35) scene.remove(g); } });
    }
    return;
  }
  if (rare('rainbow')) {
    if (!o && G.arena && G.arena.type === 'mook' && G.arenaIdx >= 1 && (G.rareT += dt) > 2.5) {
      const f = rainbowFish(2.2), q = G.rareObj = { x: G.camX + VIEW + 2.5, t: 0, got: false, gone: false };
      f.rotation.y = Math.PI; scene.add(f); foundRare('CATCH IT!');
      G.emitters.push({ life: 16, tick(d) {
        if (q.gone) return;
        q.t += d; q.x -= d * (q.got ? 16 : 2.4);
        const y = 1.3 + Math.sin(q.t * 3) * 0.3, z = 0.4 + Math.sin(q.t * 1.3) * 1.2;
        f.position.set(q.x, y, z); f.userData.mat.color.setHSL((q.t * 0.6) % 1, 1, 0.6);
        if (Math.random() < 0.4) flash(q.x + rand(0.2, 0.7), y + rand(-0.2, 0.2), z, f.userData.mat.color.getHex(), rand(0.3, 0.6), { life: 0.3 });
        if (!q.got) for (const h of G.players) if (isTarget(h) && Math.abs(h.x - q.x) < 0.9 && Math.abs(h.z - z) < 1.1 && h.y < 2.2) {
          q.got = true; G.power = 100; h.hp = Math.min(h.maxHp, h.hp + 25);
          banner('RAINBOW POWER!', 'FULL POWER BAR', 1.6); sfx('pick');
          for (let i = 0; i < 12; i++) part(q.x, y, z, new THREE.Color().setHSL(i / 12, 1, 0.6).getHex(), rand(-4, 4), rand(1, 6), rand(-3, 3), 0.1, 0.7, true);
        }
        if (q.x < G.camX - VIEW - 4 || q.t > 15.5) { scene.remove(f); q.gone = true; }
      } });
    }
    return;
  }
  if (rare('nap') && o) {
    o.t += dt;
    const x = o.g.position.x, z = o.g.position.z;
    if (o.awake) { o.g.position.y = o.t < 1.6 ? Math.abs(Math.sin(o.t * 7)) * 0.25 : 0; return; }
    if ((o.z -= dt) <= 0) { o.z = 0.9; part(x + 0.3, 0.6, z, 0xffffff, 0.25, 0.9, 0, 0.07, 0.9, true, 0); }      // zzz
    if (G.players.some((h) => isTarget(h) && Math.abs(h.x - x) < 1.4 && Math.abs(h.z - z) < 1.8)) {
      o.awake = true; o.t = 0; o.g.scale.setScalar(1.3); foundRare('WOKEN UP, AND SHARING SNACKS'); sfx('pick');
      dropPickup('food', x - 0.9, z + 1.0); dropPickup('food', x + 0.1, z + 1.3); dropPickup('power', x + 1.0, z + 1.0);
    }
  }
}
const FXAPI = { part, burst, dust, ring: (x, z, c, size) => groundRing(x, z, c, size, 0.6), emit: (life, tick) => G.emitters.push({ life, tick }) };

function warnMat(color, line) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { color: { value: new THREE.Color(color) }, p: { value: 0 }, t: { value: 0 }, line: { value: line ? 1 : 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // the marker fills inward from its edge, so you can see how long you have left
    fragmentShader: `uniform vec3 color; uniform float p, t, line; varying vec2 vUv;
      void main() {
        float d = line > 0.5 ? abs(vUv.x - 0.5) * 2.0 : length(vUv - 0.5) * 2.0;
        if (d > 1.0) discard;
        float a = d > 1.0 - p ? 0.42 + 0.12 * sin(t * 20.0) : 0.1;
        if (d > 0.9) a = 0.9;
        gl_FragColor = vec4(color, a);
      }`,
  });
}

function updateParts(dt) {
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i];
    p.life -= dt;
    if (p.life <= 0) { scene.remove(p.mesh); G.parts.splice(i, 1); continue; }
    if (p.fixed) continue;
    if (p.sheet) {
      const k = 1 - p.life / p.max, sz = p.size * (1 + k * p.grow);
      p.mesh.scale.set(sz * (p.flip || 1), sz, 1); p.mesh.material.opacity = (1 - k) * p.op;
      p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
      continue;
    }
    p.vy -= GRAV * 0.6 * p.grav * dt;
    p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
    const floor = (p.floor || 0) + 0.05;
    if (p.mesh.position.y < floor && p.grav > 0) { p.mesh.position.y = floor; p.vy *= -0.3; p.vx *= 0.6; }
    p.mesh.scale.setScalar(p.size * Math.min(1, p.life / 0.25));
  }
}

function explosion(x, z, r, dmg, hurts, color = 0xff8822) {
  flash(x, 0.9, z, color, r * 1.5, { tex: 'soft', life: 0.26, grow: 0.9 });
  flash(x, 0.9, z, 0xffffff, r * 1.1, { life: 0.16 });
  groundRing(x, z, 0xffd27a, r * 1.5, 0.35);
  for (let i = 0; i < 5; i++) flash(x + rand(-0.5, 0.5) * r, rand(0.5, 1.4), z + rand(-0.3, 0.3), 0x3a3640, rand(0.7, 1.1), { tex: 'soft', solid: true, life: rand(0.5, 0.9), grow: 1.5, op: 0.6, vy: rand(0.8, 1.6) });
  for (let i = 0; i < 8; i++) part(x, 0.5, z, color, rand(-6, 6), rand(2, 7), rand(-4, 4), 0.14, 0.5, true);
  decal(x, z, r * 1.6, 5);
  G.shake = Math.max(G.shake, 0.25);
  sfx('boom');
  hurtArea({ x, z, r, dmg, hurts, down: true });
}

function hurtArea(s) {
  for (const f of G.fighters) {
    if (!isTarget(f) || f.y > 1.6 || f.y < -1.2) continue;      // (lower than that: versus, on the floor under this platform)
    if (s.hurts === 'player' && f.team !== 'player') continue;
    if (s.hurts === 'enemy' && f.team !== 'enemy') continue;
    const dx = f.x - s.x;
    const inside = s.hw ? Math.abs(dx) < s.hw + 0.25 && f.z > s.z0 && f.z < s.z1 : Math.hypot(dx, f.z - s.z) < s.r + 0.2;
    if (!inside) continue;
    if (s.hitCd) { if ((s.hitCd.get(f) || 0) > G.time) continue; s.hitCd.set(f, G.time + 0.6); }
    damage(f, s.dmg, Math.sign(dx) || 1, { down: s.down !== false, knock: 5 });
  }
  if (s.hurts !== 'player' && !s.hw && !s.noBreak) {
    for (const b of [...G.world.breakables]) if (Math.hypot(b.x - s.x, b.z - s.z) < s.r + b.r) hitBreakable(b, 3);
  }
}

// ---------------------------------------------------------------- projectiles
const SHOTS = {
  laser: { color: 0xff3355, size: [0.8, 0.09, 0.09], speed: 10 },
  bolt: { color: 0xffaa00, size: [0.5, 0.14, 0.14], speed: 10 },
  bigbolt: { color: 0xffaa00, size: [0.85, 0.85, 0.85], speed: 5.5, down: true, ball: true, trail: 0xffd27a },
  bullet: { color: 0xffe9a0, size: [0.22, 0.12, 0.12], speed: 12 },
  bubble: { color: 0xbfe9ff, size: [0.42, 0.42, 0.42], speed: 6 },
  harpoon: { color: 0xdddddd, size: [1.2, 0.08, 0.08], speed: 14, down: true },
  fire: { color: 0xff8822, size: [0.5, 0.5, 0.5], speed: 8 },
  coin: { color: 0xffd23f, size: [0.3, 0.3, 0.1], speed: 9 },
  probe: { color: 0x66ff99, size: [0.34, 0.34, 0.34], speed: 7.5 },
  shell: { color: 0xffaa22, size: [0.44, 0.44, 0.44], speed: 8.5, explode: 1.7, ball: true, trail: 0xffd27a },
  pellet: { color: 0xff5533, size: [0.26, 0.12, 0.12], speed: 13, life: 0.5 },
  orb: { color: 0xff3a2a, size: [0.44, 0.44, 0.44], speed: 7.5, ball: true, trail: 0xffaa66, down: true },
  // an energy cut thrown from Evil Shark's glaive
  crescent: { color: 0xb060ff, size: [0.2, 1.0, 0.3], speed: 11, trail: 0xd0a0ff, down: true, build() {
    const g = new THREE.Group();
    g.add(B(0.16, 0.6, 0.26, 0xe8d0ff, 0.12, 0, 0, true));
    for (const s of [-1, 1]) { const tip = B(0.14, 0.5, 0.2, 0xb060ff, -0.02, s * 0.46, 0, true); tip.rotation.z = s * 0.6; g.add(tip); }
    return g;
  } },
  // a thrown bowl of noodles, spinning flat
  bowl: { color: 0xf4efe0, size: [0.5, 0.2, 0.5], speed: 8.5, down: true, spin: 'flat', splat: 0xf2d16b, build() {
    const g = new THREE.Group();
    g.add(P(0.3, 0.16, 0.2, 0xf4efe0, 0, 0, 0, 8, true)); g.add(P(0.31, 0.31, 0.04, 0xd02020, 0, 0.1, 0, 8, true)); g.add(P(0.26, 0.26, 0.05, 0xf2d16b, 0, 0.13, 0, 8, true));
    for (const [x, z] of [[0.16, 0.05], [-0.1, 0.14], [-0.05, -0.16]]) g.add(B(0.04, 0.2, 0.04, 0xf2d16b, x, 0.02, z, true));
    return g;
  } },
};

function shoot(o) {
  const s = { vy: 0, vz: 0, r: 0.3, life: 3, grav: 0, pierce: 0, knock: 2, hit: new Set(), ...o };
  s.mesh = o.build ? o.build() : o.ball ? Ball(o.size[0] / 2, o.color, s.x, s.y, s.z, true) : B(...(o.size || [0.3, 0.3, 0.3]), o.color || 0xffffff, s.x, s.y, s.z, true);
  s.mesh.position.set(s.x, s.y + G.lift, s.z);
  scene.add(s.mesh);
  G.shots.push(stamp(s));
  return s;
}

const SHOT_SFX = { laser: 'laser', bolt: 'zap', bigbolt: 'zap', orb: 'zap', probe: 'zap', bullet: 'gun', pellet: 'gun', shell: 'gun', bubble: 'bubble', harpoon: 'thunk', fire: 'fwoosh', coin: 'coin' };
function enemyShoot(f, kind, dmg, vz = 0) {
  const k = SHOTS[kind];
  const x = f.x + f.face * 0.9 * f.scale, y = f.y + 1.15 * f.scale;
  const shot = shoot({ x, y, z: f.z, vx: f.face * k.speed, vz, team: 'enemy', from: f, dmg, color: k.color, size: k.size, down: !!k.down, explode: k.explode, ball: k.ball, trail: k.trail, life: k.life || 3, build: k.build, spin: k.spin, splat: k.splat });
  flash(x, y, f.z, k.color, 0.9, { life: 0.1 });
  sfx(SHOT_SFX[kind] || 'shoot');
  return shot;
}

function updateShots(dt) {
  for (let i = G.shots.length - 1; i >= 0; i--) {
    const s = G.shots[i];
    enter(s);
    s.life -= dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    if (s.grav) s.vy -= GRAV * s.grav * dt;
    if (G.vs && s.grav) { const fl = floorAt(s.x, s.z, s.y + G.lift); if (fl !== G.lift) { s.y += G.lift - fl; s.fl = G.lift = fl; } }      // thrown past the edge of a platform, or up onto one
    if (s.bounce && (s.z < G.world.zMin + 0.15 && s.vz < 0 || s.z > G.world.zMax - 0.15 && s.vz > 0)) {
      s.bounce--; s.vz = -s.vz; s.hit.clear();
      flash(s.x, s.y, s.z, 0xffffff, 1.1, { life: 0.12 }); burst(s.x, s.y, s.z, s.color, 5, 4, 0.1, true); sfx('zap');
    }
    let dead = s.life <= 0 || Math.abs(s.x - G.camX) > 15;
    const who = s.hurtsAll ? 'all' : s.team === 'player' ? 'enemy' : 'player';
    if (s.y <= 0.1 && s.grav) { dead = true; if (s.explode) explosion(s.x, s.z, s.explode, s.dmg, who); }
    if (s.bomb && s.life <= 0) explosion(s.x, s.z, s.explode, s.dmg, who, s.color);
    if (s.bomb && s.life < 0.8 && Math.floor(s.life * 16) % 2 === 0) flash(s.x, s.y + 0.4, s.z, 0xff2a2a, 0.9, { tex: 'soft', life: 0.06 });
    if (!dead) {
      for (const t of G.fighters) {
        if (t.team === s.team || !isTarget(t) || s.hit.has(t)) continue;
        if (Math.abs(t.x - s.x) > s.r + t.radius || Math.abs(t.z - s.z) > (s.rz ?? s.r) + 0.55) continue;
        if (s.y < t.y - 0.2 || s.y > t.y + 2 * t.scale) continue;
        s.hit.add(t);
        if (s.onHit && s.onHit(t, s)) { dead = true; break; }             // a hero's shot that does something of its own to whoever it reaches
        if (s.explode) { explosion(s.x, s.z, s.explode, s.dmg, who, s.color); dead = true; break; }
        if (s.trap && t.isPlayer) {
          // the hero is caught inside and carried up; the bubble itself becomes the one around them
          if (t.state !== 'held' && t.state !== 'down' && t.state !== 'dead' && !(t.invuln > 0)) { setState(t, 'held'); t.hold = { kind: 'bubble', t: 1.4, mesh: s.mesh }; s.kept = true; sfx('special'); banner('BUBBLED!', 'mash a button', 1.1); }
          dead = true; break;
        }
        if (damage(t, s.dmg, Math.sign(s.vx) || 1, { down: s.down, knock: s.knock, stun: s.stun, by: s.from }) && s.team === 'player' && !s.ally) addPower(s.dmg * (s.gain ?? 0.25));
        if (s.implode) flash(t.x, t.y + 1.1 * t.scale, t.z, s.color, 2.6, { tex: 'ring', life: 0.3, grow: -0.85 });
        if (s.pierce-- <= 0) { dead = true; break; }
      }
      if (!dead && s.team === 'player') {
        for (const b of [...G.world.breakables]) {
          if (Math.abs(b.x - s.x) < s.r + b.r && Math.abs(b.z - s.z) < 0.9 && s.y < 2.2 && !s.hit.has(b)) {
            s.hit.add(b);
            if (s.explode) explosion(s.x, s.z, s.explode, s.dmg, 'enemy', s.color); else hitBreakable(b, 2);
            dead = true; break;
          }
        }
      }
    }
    if (dead && s.kept) { G.shots.splice(i, 1); continue; }
    if (dead) {
      if (s.onEnd) s.onEnd(s);
      if (s.splat) burst(s.x, s.y, s.z, s.splat, 9, 4, 0.1, false);
      if (s.splash) splash(s.x, s.y, s.z, 10); else { burst(s.x, s.y, s.z, s.color || 0xffffff, 4, 3, 0.12, true); flash(s.x, s.y, s.z, s.color || 0xffffff, 0.8, { tex: 'soft', life: 0.12 }); }
      scene.remove(s.mesh); G.shots.splice(i, 1); continue;
    }
    if (s.trail && Math.random() < 0.8) part(s.x + rand(-0.2, 0.2), s.y + rand(-0.2, 0.2), s.z + rand(-0.2, 0.2), s.trail, 0, rand(0, 1), 0, 0.08, 0.28, true, 0.5);
    s.mesh.position.set(s.x, s.y + G.lift, s.z);
    if (s.spin === 'roll') { for (const c of s.mesh.children) if (c.userData.ball) c.rotation.z -= dt * 10 * Math.sign(s.vx); s.mesh.rotation.y = Math.sin(s.life * 7) * 0.12; }
    else if (s.spin === 'flat') { s.mesh.rotation.y += dt * 14; s.mesh.rotation.z = Math.sin(s.life * 9) * 0.25; }
    else if (s.spin) { s.mesh.rotation.z += dt * 12; s.mesh.rotation.x += dt * 9; }
  }
  if (G.vs) leave();
}

// ---------------------------------------------------------------- strikes (telegraphed area attacks + hazards)
const _dir = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function strike(o) {
  const s = { t: 0, dur: 0, hurts: 'all', kind: 'fire', z0: G.world.zMin - 0.5, z1: 5, ...o, done: false, hitCd: new Map() };
  const mat = warnMat(o.color || 0xff2a2a, !!s.hw);
  if (s.hw) {
    s.mark = new THREE.Mesh(PLANE, mat);
    s.mark.scale.set(s.hw * 2, s.z1 - s.z0, 1);
    s.mark.position.set(s.x, 0.05, (s.z0 + s.z1) / 2);
  } else {
    s.mark = new THREE.Mesh(PLANE, mat);
    s.mark.scale.setScalar(s.r * 2);
    s.mark.position.set(s.x, 0.05, s.z);
  }
  s.mark.rotation.x = -Math.PI / 2;
  lifted.add(s.mark);
  switch (s.kind) {
    case 'fire': s.prop = Ball(0.45, 0xff8822, 0, 0, 0, true); break;
    case 'bomb': s.prop = Ball(0.4, 0x151515); break;
    case 'bottle': s.prop = new THREE.Group(); s.prop.add(P(0.13, 0.13, 0.4, 0x3f8a4a, 0, 0, 0, 6), P(0.05, 0.09, 0.2, 0x3f8a4a, 0, 0.3, 0, 6), Ball(0.13, 0xffb02a, 0, 0.48, 0, true)); break;
    case 'keg': s.prop = new THREE.Group(); s.prop.add(P(0.3, 0.3, 0.62, 0x8a5a2e, 0, 0, 0, 8), P(0.32, 0.32, 0.07, 0x2a2a30, 0, 0.2, 0, 8), P(0.32, 0.32, 0.07, 0x2a2a30, 0, -0.2, 0, 8), Ball(0.08, 0xffc84a, 0, 0.36, 0, true)); break;
    case 'missile': {
      s.prop = new THREE.Group();
      s.prop.add(P(0.16, 0.16, 0.95, 0xf2f2f2, 0, 0, 0, 8), P(0.0, 0.16, 0.36, 0xff2a2a, 0, 0.65, 0, 8), P(0.17, 0.17, 0.12, 0xe0a81c, 0, 0.3, 0, 8), B(0.62, 0.3, 0.05, 0xe0a81c, 0, -0.36, 0), B(0.05, 0.3, 0.62, 0xe0a81c, 0, -0.36, 0), P(0.13, 0.0, 0.5, 0xffc84a, 0, -0.72, 0, 8, true));
      s.last = new THREE.Vector3(0, 99, 0);
      break;
    }
    case 'beam': s.prop = B(0.5, 30, 0.5, s.beam || 0x35e0ff, 0, 0, 0, true); s.prop.visible = false; break;
    case 'tentacle': {
      // one of the kraken's arms: thick at the rail, tapering to a curled tip, pale suckers underneath
      s.prop = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const w = 1.25 - i * 0.095;
        s.prop.add(B(w, w * 0.8, 1.02, i % 2 ? 0x7a45a0 : 0x5a2f7a, 0, 0, 0.5 + i));
        s.prop.add(B(w * 0.45, 0.14, 0.4, 0xd9a0e8, 0, -w * 0.42, 0.5 + i));
      }
      const tip = B(0.3, 0.3, 0.7, 0x7a45a0, 0, 0.3, 10.1); tip.rotation.x = -0.9; s.prop.add(tip);
      s.prop.position.set(s.x, 0.5, -5.4);
      s.prop.rotation.x = -Math.PI / 2;
      s.linger = 0.6;
      break;
    }
    case 'laser': {
      s.prop = B(0.05, 0.05, 10.6, 0xff2a2a, s.x, 2.1, -1.2, true);
      s.prop.rotation.x = Math.atan2(4.2, 9.6);
      break;
    }
  }
  if (s.prop) lifted.add(s.prop);
  G.strikes.push(stamp(s));
  return s;
}

function updateStrikes(dt) {
  for (let i = G.strikes.length - 1; i >= 0; i--) {
    const s = G.strikes[i];
    enter(s);
    s.t += dt;
    const p = clamp(s.t / s.delay, 0, 1);
    s.mark.material.uniforms.p.value = p; s.mark.material.uniforms.t.value = s.t;
    if (s.prop) {
      if (s.kind === 'tentacle') {
        // rises over the rail and sways, then crashes down
        const q = clamp((p - 0.75) / 0.25, 0, 1), up = clamp(p / 0.3, 0, 1);
        s.prop.position.y = -6 + 6.5 * up * (2 - up);
        s.prop.rotation.x = (-Math.PI / 2) * (1 - q * q) + Math.sin(s.t * 5) * 0.06 * (1 - q);
        s.prop.rotation.z = Math.sin(s.t * 3.4) * 0.08 * (1 - q);
        if (s.done && !s.splashed) { s.splashed = true; for (let z = -3; z < 4; z += 1.4) splash(s.x + rand(-0.6, 0.6), 0.3, z, 5); G.shake = Math.max(G.shake, 0.45); }
      } else if (s.kind === 'laser') {
        const on = s.done ? 0.4 : 0.05;
        s.prop.scale.x = on; s.prop.scale.y = on;
      } else if (s.kind === 'beam') {
        s.prop.visible = s.done; s.prop.position.set(s.x, 15, s.z);
      } else if (s.from) {
        if (s.kind === 'bottle') { s.prop.rotation.z += dt * 13; if (Math.random() < 0.6) part(s.prop.position.x, s.prop.position.y, s.prop.position.z, 0xff9a2a, 0, rand(0, 1), 0, 0.08, 0.25, true, 0); }
        s.prop.position.set(s.from[0] + (s.x - s.from[0]) * p, s.from[1] * (1 - p * p) + Math.sin(p * Math.PI) * (s.arc ?? 4), s.from[2] + (s.z - s.from[2]) * p);
      } else s.prop.position.set(s.x, 15 * (1 - p * p), s.z);
      if (s.kind === 'missile' && !s.done) {
        // nose first along its path, trailing smoke
        _dir.copy(s.prop.position).sub(s.last);
        if (s.last.y < 90 && _dir.lengthSq() > 1e-6) s.prop.quaternion.setFromUnitVectors(_up, _dir.normalize());
        else if (!s.from) s.prop.rotation.z = Math.PI;
        s.last.copy(s.prop.position);
        if (Math.random() < 0.7) flash(s.last.x, s.last.y, s.last.z, 0xd8d8d8, 0.4, { tex: 'soft', solid: true, life: 0.35, grow: 1.6, op: 0.5 });
      }
    }
    if (!s.done && s.kind === 'geyser' && Math.random() < 0.5) part(s.x + rand(-0.8, 0.8), 0.05, s.z + rand(-0.5, 0.5), 0xbfe9ff, 0, rand(0.5, 1.5), 0, 0.07, 0.35, true, 0);   // bubbling up before it blows
    if (!s.done && s.t >= s.delay) {
      s.done = true;
      const col = s.hue || { fire: 0xff8822, bottle: 0xff8822, bomb: 0xffaa22, missile: 0xff5522, keg: 0xffaa22, slam: 0xc9b89a, beam: s.beam || 0x35e0ff, laser: 0xff2a2a, tentacle: 0x9a6ad0, steam: 0xffffff, geyser: 0x9fe0ff }[s.kind];
      if (s.kind === 'geyser') geyser(s.x, s.z);
      if (s.kind === 'bottle') { for (let k = 0; k < 7; k++) part(s.x, 0.3, s.z, 0x6fd07a, rand(-5, 5), rand(2, 6), rand(-3, 3), 0.07, 0.6, false); flash(s.x, 0.7, s.z, 0xff8822, s.r * 1.5, { tex: 'soft', life: 0.22, grow: 0.8 }); decal(s.x, s.z, s.r * 1.5, 5); sfx('break'); }
      if (s.kind === 'keg') { flash(s.x, 0.9, s.z, 0xff8822, s.r * 1.6, { tex: 'soft', life: 0.26, grow: 0.9 }); flash(s.x, 0.9, s.z, 0xffffff, s.r * 1.1, { life: 0.16 }); decal(s.x, s.z, s.r * 1.6, 5); for (let k = 0; k < 6; k++) part(s.x, 0.4, s.z, 0x8a5a2e, rand(-5, 5), rand(3, 8), rand(-3, 3), rand(0.12, 0.22), 0.8); }
      if (s.hw) { for (let z = s.z0; z < s.z1; z += 1) burst(s.x, 0.4, z, col, 2, 3, 0.2, s.kind === 'laser'); sfx(s.kind === 'laser' ? 'laser' : 'boom'); }
      else { burst(s.x, 0.4, s.z, col, 14, 7, 0.28, s.kind !== 'slam'); sfx('boom'); }
      G.shake = Math.max(G.shake, s.kind === 'slam' ? 0.4 : 0.15);
      hurtArea(s);
      if (s.burn) { s.dmg = s.burn; s.down = false; }                   // after it lands, the fire it leaves only singes
      if (s.prop && !['tentacle', 'laser', 'beam'].includes(s.kind)) { lifted.remove(s.prop); s.prop = null; }
    }
    if (s.done && s.t < s.delay + s.dur) {
      hurtArea(s);
      if (s.kind === 'steam' && Math.random() < 0.9) steam(s.x + rand(-0.4, 0.4), 0.9, rand(s.z0, s.z1), 1);
      if (s.kind === 'fire' || s.kind === 'bottle') { part(s.x + rand(-1, 1) * s.r * 0.7, 0.1, s.z + rand(-0.6, 0.6) * s.r, Math.random() < 0.5 ? 0xff7a1a : 0xffd23f, rand(-0.5, 0.5), rand(2, 5), 0, rand(0.1, 0.2), 0.4, true, 0); s.mark.material.uniforms.p.value = 1; }
    }
    if (s.t >= s.delay + Math.max(s.dur, s.linger || 0, s.kind === 'beam' ? 0.12 : 0)) {
      lifted.remove(s.mark); if (s.prop) lifted.remove(s.prop);
      G.strikes.splice(i, 1);
    }
  }
  if (G.vs) leave();
}

// moving wall of water: Fish's super and the beach tsunami
let WAVE_GEO = null;
function addWave(x, dir, speed, dmg, hurts, color = 0x3fa9f5) {
  if (!WAVE_GEO) {
    // cross-section of a breaking wave: a long back slope, a crest, and a lip curling over the front
    const sh = new THREE.Shape();
    sh.moveTo(-2.3, 0); sh.lineTo(-1.2, 0.8); sh.lineTo(-0.3, 1.65); sh.lineTo(0.35, 2.0); sh.lineTo(0.95, 1.9); sh.lineTo(1.15, 1.5); sh.lineTo(0.75, 1.55); sh.lineTo(0.45, 1.1); sh.lineTo(0.5, 0.5); sh.lineTo(0.8, 0); sh.closePath();
    WAVE_GEO = new THREE.ExtrudeGeometry(sh, { depth: 10, bevelEnabled: false });
    WAVE_GEO.translate(0, 0, -5);
  }
  const mesh = new THREE.Group();
  const body = new THREE.Mesh(WAVE_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 }));
  mesh.add(body);
  for (let z = -4.6; z <= 5.2; z += 0.62) {            // foam along the crest and the curling lip
    const f = Ball(rand(0.24, 0.36), 0xffffff, 0.7 + rand(-0.15, 0.2), 1.95 + rand(-0.1, 0.1), z + 0.3, true); mesh.add(f);
    if (Math.random() < 0.7) mesh.add(Ball(rand(0.16, 0.24), 0xdff4ff, 1.1 + rand(-0.1, 0.1), 1.55 + rand(-0.15, 0.1), z + 0.5, true));
    if (Math.random() < 0.5) mesh.add(Ball(rand(0.14, 0.22), 0xffffff, 0.85 + rand(-0.1, 0.2), 0.12, z + 0.4, true));
  }
  mesh.add(B(1.1, 0.04, 10, 0xdff4ff, -2.6, 0.03, 0.3, true));     // the wash it drags behind it
  mesh.scale.x = dir;
  mesh.position.z = 0.3;
  scene.add(mesh);
  G.waves.push(stamp({ x, dir, speed, dmg, hurts, mesh, hit: new Set() }));
}

function updateWaves(dt) {
  for (let i = G.waves.length - 1; i >= 0; i--) {
    const w = G.waves[i];
    enter(w);
    w.x += w.dir * w.speed * dt;
    w.mesh.position.x = w.x; w.mesh.position.y = Math.sin(G.time * 14) * 0.06 + G.lift; w.mesh.scale.y = 1 + Math.sin(G.time * 9) * 0.05;
    if (Math.random() < 0.7) burst(w.x + w.dir * 0.9, 1.7, rand(-3.5, 3.8), 0xeaf7ff, 1, 2.5, 0.16, true);
    if (Math.random() < 0.4) splash(w.x + w.dir * 0.8, 0.2, rand(-3.5, 3.8), 2);
    for (const f of G.fighters) {
      if (!isTarget(f) || w.hit.has(f) || f.y > 1.3 || f.y < -1.2 || Math.abs(f.x - w.x) > 0.9) continue;
      if (w.hurts === 'enemy' && f.team !== 'enemy') continue;
      w.hit.add(f);
      damage(f, w.dmg, w.dir, { down: true, knock: 9 });
    }
    if (w.hurts === 'enemy') for (const b of [...G.world.breakables]) if (Math.abs(b.x - w.x) < 0.8) hitBreakable(b, 3);
    if (Math.abs(w.x - G.camX) > 18) { scene.remove(w.mesh); G.waves.splice(i, 1); }
  }
  if (G.vs) leave();
}

// ---------------------------------------------------------------- pickups
function dropPickup(kind, x, z) {
  let mesh;
  if (kind === 'food') { mesh = new THREE.Group(); mesh.add(B(0.42, 0.34, 0.42, 0xd32f2f)); mesh.add(B(0.08, 0.16, 0.08, 0x2e8b3d, 0, 0.24, 0)); }
  else if (kind === 'power') mesh = Ball(0.24, 0x35e0ff, 0, 0, 0, true);
  else if (kind === 'gold') mesh = B(0.32, 0.32, 0.1, 0xffd23f, 0, 0, 0, true);
  else { mesh = new THREE.Group(); mesh.add(B(0.3, 0.6, 0.12, 0xffffff, 0, 0, 0, true)); mesh.add(B(0.2, 0.2, 0.1, 0x9aa0a8, 0, 0.4, 0)); mesh.scale.setScalar(1.5); }
  scene.add(mesh);
  const ring = flatMesh(TEX.ring, { food: 0xff6a5a, power: 0x35e0ff, gold: 0xffd23f }[kind] || 0xffffff, 1);
  scene.add(ring);
  G.pickups.push({ kind, x: clamp(x, G.minX + 0.5, G.maxX - 0.5), z: clamp(z, G.world.zMin, G.world.zMax), mesh, ring, t: 0 });
}

function updatePickups(dt) {
  const p = G.player;
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const k = G.pickups[i];
    const p = G.players.filter(isTarget).sort((a, b) => Math.hypot(a.x - k.x, a.z - k.z) - Math.hypot(b.x - k.x, b.z - k.z))[0] || G.player;      // whoever is nearest picks it up
    k.t += dt;
    k.mesh.position.set(k.x, 0.55 + Math.sin(k.t * 4) * 0.12, k.z);
    k.mesh.rotation.y += dt * 3;
    k.ring.position.set(k.x, 0.05, k.z); k.ring.scale.setScalar((k.kind === 'usb' ? 1.6 : 1) * (1 + 0.15 * Math.sin(k.t * 6)));
    if (k.t > 0.4 && isTarget(p) && Math.hypot(p.x - k.x, p.z - k.z) < 0.9 && p.y < 1) {
      if (k.kind === 'food') p.hp = Math.min(p.maxHp, p.hp + 30);
      else if (k.kind === 'power') addPower(35);
      else if (k.kind === 'gold') { G.score += 500; if (STORY) { save.coins += COIN; G.coinsGot += COIN; store(); } }
      else { G.score += 1000; levelComplete(); }
      sfx('pick');
      burst(k.x, 0.8, k.z, 0xffffff, 6, 3, 0.12, true);
      scene.remove(k.mesh); scene.remove(k.ring); G.pickups.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- player
// one of the hero's extra moves (running attack or heavy attack)
function heroMove(p, m) {
  setState(p, 'attack');
  p.atk = m; p.inCombo = false; p.buffer = false; p.hitI = 0; p.seen = new Set(); p.runT = 0;
  if (m.invuln) p.invuln = Math.max(p.invuln, m.invuln);
  sfx('swing');
}

function startAttack(p, i) {
  setState(p, 'attack');
  p.combo_i = i; p.atk = p.combo[i]; p.buffer = false; p.inCombo = true; p.hitI = 0; p.seen = new Set();
  if (p.def.id === 'motion') { const k = 1 - 0.3 * (G.power / 100); p.atk = { ...p.atk, dur: p.atk.dur * k, hit: p.atk.hit * k }; }   // faster as power builds
  sfx('swing');
}

function act(p, state, dur, at, fn, pose) {
  setState(p, state, dur);
  p.actAt = at; p.actFn = fn; p.pose = pose || state;
}

function raiseSkeleton(x, z, life) {
  const allies = G.fighters.filter((f) => f.ally && f.alive);
  if (allies.length >= 6) removeFighter(allies[0]);
  // Necro's own skeletons are quicker and hit harder than the wild ones
  const s = spawnFighter({ ...ENEMIES.skeleton, speed: 4.6, dmg: 11 }, 'player', clamp(x, G.minX + 0.5, G.maxX - 0.5), clamp(z, G.world.zMin, G.world.zMax));
  s.ally = true; s.lifeT = life;
  setState(s, 'rise', 0.6);
  burst(s.x, 0.2, s.z, 0x7dff6b, 8, 3, 0.16, true);
  decal(s.x, s.z, 1.6, 4); groundRing(s.x, s.z, 0x7dff6b, 1.8, 0.4);
  flash(s.x, 0.4, s.z, 0x7dff6b, 1.6, { tex: 'soft', life: 0.45, grow: 0.6 });
}

function beamAttack(p, len, zr, dmg, thick, color) {
  const x0 = p.x + p.face * 1.3, y = p.y + 1.3;
  fx(B(len, thick, thick, color, x0 + p.face * len / 2, y, p.z, true), 0.1);
  fx(B(len, thick * 0.35, thick * 0.35 + 0.02, 0xffffff, x0 + p.face * len / 2, y, p.z + 0.02, true), 0.1);
  flash(x0, y, p.z + 0.05, color, 1.2 + thick * 2.5, { life: 0.12 });
  flash(x0, y, p.z + 0.05, 0xffffff, 0.6 + thick * 1.5, { tex: 'soft', life: 0.1 });
  for (const t of G.fighters) {
    if (t.team === p.team || !isTarget(t)) continue;
    const dx = (t.x - p.x) * p.face;
    if (dx > 0 && dx < len && Math.abs(t.z - p.z) < zr && damage(t, dmg, p.face, { knock: 2.5 })) addPower(0);
  }
  for (const br of [...G.world.breakables]) { const dx = (br.x - p.x) * p.face; if (dx > 0 && dx < len && Math.abs(br.z - p.z) < zr) hitBreakable(br, 1); }
}

const SPECIAL = {
  // The Fish winds up with a growing ball of water in the hand, then hurls it
  fish(p) {
    act(p, 'special', 0.5, 0.2, () => {
      shoot({ x: p.x + p.face * 0.8, y: p.y + 1.25, z: p.z, vx: p.face * 14, team: 'player', dmg: 26, r: 0.5, pierce: 1, color: 0x4fc3ff, size: [0.62, 0.62, 0.62], ball: true, down: true, knock: 6, trail: 0xbfe9ff, splash: true });
      sfx('shoot');
    });
    const ball = Ball(0.5, 0x7fd8ff, 0, 0, 0, true);
    lifted.add(ball);
    p.actTick = () => {
      const k = Math.min(1, p.st / 0.2);
      ball.visible = p.st < 0.2; ball.scale.setScalar(0.15 + k * 0.5);
      ball.position.set(p.x - p.face * 0.5, p.y + 1.4, p.z + 0.25);
      if (ball.visible) part(ball.position.x + rand(-0.5, 0.5), ball.position.y + rand(-0.5, 0.5), p.z + 0.25, 0xbfe9ff, 0, 0, 0, 0.07, 0.16, true, 0);
    };
    p.actEnd = () => lifted.remove(ball);
  },
  // Necro plants the staff and a skeleton climbs out of the ground
  necro(p) { act(p, 'special', 0.55, 0.25, () => { raiseSkeleton(p.x + p.face * 1.6, p.z + rand(-0.8, 0.8), 18); sfx('special'); }); },
  // T-Train bends forward and the launcher on the back fires over the shoulder
  train(p) {
    act(p, 'special', 0.5, 0.2, () => {
      const x = p.x + p.face * 0.9, y = p.y + 1.9;
      shoot({ x, y, z: p.z, vx: p.face * 8.5, vy: 5, grav: 1, team: 'player', dmg: 24, r: 0.35, explode: 2.3, color: 0xd81b78, size: [0.38, 0.38, 0.38], ball: true, trail: 0xff9ad0 });
      flash(x, y, p.z, 0xffd27a, 1.3, { life: 0.12 }); steam(x, y, p.z, 4);
      G.shake = Math.max(G.shake, 0.12); sfx('shoot');
    });
  },
  // Gundarax fires three exploding lasers from the wrists
  gundarax(p) {
    act(p, 'special', 0.4, 0.14, () => {
      for (const vz of [-2.5, 0, 2.5]) shoot({ x: p.x + p.face * 0.9, y: p.y + 1.35, z: p.z, vx: p.face * 13, vz, team: 'player', dmg: 12, r: 0.3, explode: 1.3, color: 0x35e0ff, size: [0.8, 0.1, 0.1], trail: 0x9ff2ff });
      flash(p.x + p.face * 1.0, p.y + 1.35, p.z, 0x35e0ff, 1.3, { life: 0.12 });
      sfx('laser');
    });
  },
  // Motion Man skids to a stop and fires the rifle
  motion(p) { act(p, 'special', 0.34, 0.12, () => { beamAttack(p, 12, 0.75, 16, 0.22, 0x40ff60); p.kx = -p.face * 3.5; dust(p.x + p.face * 0.5, p.z, 4); sfx('laser'); }); },
  // Yannekinesis flicks a gravity ball out of the gauntlet; it holds whatever it hits
  yann(p) {
    act(p, 'special', 0.4, 0.14, () => {
      shoot({ x: p.x + p.face * 0.8, y: p.y + 1.4, z: p.z, vx: p.face * 11, team: 'player', dmg: 14, r: 0.5, pierce: 3, stun: 1.6, color: 0xc060ff, size: [0.6, 0.6, 0.6], ball: true, trail: 0xe0a0ff, implode: true });
      flash(p.x + p.face * 0.9, p.y + 1.4, p.z, 0xc060ff, 1.1, { tex: 'ring', life: 0.2, grow: 1.5 });
      sfx('shoot');
    });
  },
};

const SUPER = {
  // both fists come down and the ground throws up a tidal wave
  fish(p) {
    p.invuln = 1.0;
    act(p, 'super', 0.85, 0.32, () => {
      G.shake = 0.4; sfx('boom');
      groundRing(p.x + p.face * 0.6, p.z, 0x7fd8ff, 4, 0.5);
      splash(p.x + p.face * 0.6, 0.3, p.z, 18);
      addWave(p.x + p.face, p.face, 15, 70, 'enemy');
      addWave(p.x - p.face, -p.face, 15, 70, 'enemy');        // and one rolls out behind The Fish too
    });
  },
  // Necro raises both claws and five skeletons break out around them
  necro(p) {
    p.invuln = 1.2;
    act(p, 'super', 1.0, 0.4, () => {
      for (let i = 0; i < 5; i++) raiseSkeleton(p.x + Math.cos(i * 1.26) * 2.2, p.z + Math.sin(i * 1.26) * 1.6, 20);
      strike({ x: p.x, z: p.z, r: 3.2, delay: 0.05, dmg: 22, hurts: 'enemy', kind: 'slam', color: 0x7dff6b });
      groundRing(p.x, p.z, 0x7dff6b, 6, 0.6);
    });
  },
  train(p) {
    setState(p, 'super', 1.5);
    p.pose = 'charge'; p.invuln = 1.9;
    const train = makeTrain(); lifted.add(train); lifted.ride(p, train);
    const hit = new Set();
    p.rig.root.visible = false; p.hidden = true;
    p.actTick = () => {
      p.vx = p.face * 15;
      train.position.set(p.x, p.y, p.z); train.rotation.y = p.face > 0 ? 0 : Math.PI;
      if (Math.random() < 0.7) steam(p.x + p.face * 0.9, 3.0, p.z, 1);
      if (Math.random() < 0.5) dust(p.x - p.face * 1.2, p.z, 1);
      for (const t of G.fighters) if (t.team === 'enemy' && isTarget(t) && !hit.has(t) && Math.abs(t.x - p.x) < 1.8 + t.radius && Math.abs(t.z - p.z) < 1.2) { hit.add(t); damage(t, 70, p.face, { down: true, knock: 11 }); G.shake = 0.2; }
      for (const b of [...G.world.breakables]) if (Math.abs(b.x - p.x) < 1.8 && Math.abs(b.z - p.z) < 1.3) hitBreakable(b, 9);
    };
    p.actEnd = () => { lifted.remove(train); p.hidden = false; p.rig.root.visible = true; };
  },
  gundarax(p) {
    p.invuln = 1.5;
    act(p, 'super', 1.2, 0.36, () => {
      const foes = G.fighters.filter((f) => f.team === 'enemy' && isTarget(f));
      for (let i = 0; i < 9; i++) {
        const t = foes.length ? foes[i % foes.length] : null;
        strike({ x: t ? t.x + rand(-0.6, 0.6) : p.x + p.face * rand(2, 9), z: t ? t.z + rand(-0.4, 0.4) : rand(-3, 3), r: 1.5, delay: 0.3 + i * 0.1, dmg: t && t.boss ? 16 : 21, hurts: 'enemy', kind: 'beam', color: 0x35e0ff });
      }
    });
  },
  // Motion Man runs on the spot to charge up, then fires the mega laser
  motion(p) {
    setState(p, 'super', 1.6);
    p.pose = 'super'; p.invuln = 1.8;
    let tick = 0;
    p.actTick = (dt) => {
      if (p.st < 0.64) { if (Math.random() < 0.35) groundRing(p.x, p.z, 0x40ff60, 1.8, 0.25); if (Math.random() < 0.5) dust(p.x - p.face * 0.3, p.z, 1); return; }
      tick -= dt;
      if (tick <= 0) { tick = 0.1; beamAttack(p, 14, 1.4, 8, 1.0, 0x40ff60); G.shake = 0.12; }
    };
  },
  // Yannekinesis floats up inside a green dome of gravity waves that heals and protects
  yann(p) {
    act(p, 'super', 0.8, 0.25, () => {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.5);
      p.invuln = 5; p.shieldT = 5; p.shieldWave = 0;
      if (!p.shield) {
        p.shield = new THREE.Group();
        const dome = Ball(1.4, 0x5dff7a);
        dome.material = new THREE.MeshBasicMaterial({ color: 0x5dff7a, transparent: true, opacity: 0.28, depthWrite: false });
        p.shield.add(dome);
        for (const [rx, rz] of [[0.5, 0.3], [-0.6, 0.8], [1.3, -0.4]]) { const w = flatMesh(TEX.ring, 0x9dffb0, 3.1); w.rotation.set(-Math.PI / 2 + rx, 0, rz); p.shield.add(w); }
        p.shield.position.y = 1.15;
        p.rig.root.add(p.shield);
      }
      p.shield.visible = true;
      for (const f of G.fighters) if (f.ally && isTarget(f)) f.hp = f.maxHp;
      groundRing(p.x, p.z, 0x5dff7a, 5, 0.6);
      for (let i = 0; i < 14; i++) part(p.x + rand(-1, 1), rand(0.2, 0.6), p.z + rand(-0.8, 0.8), 0x9dffb0, 0, rand(2, 4), 0, 0.08, 0.7, true, 0);
    });
  },
};

// the fourteen unlockable heroes keep their moves in heroes.js; they are added to the same four tables as the first six
const LIVE = {};
{
  const H = initHeroes({ G, scene: lifted, VIEW, rand, clamp, lerp, pick, part, burst, flash, groundRing, slash, steam, dust, splash, decal, geyser, fx, shoot, strike, addWave, explosion, hurtArea,
    areaHit, meleeHit, damage, setState, act, isTarget, addPower, foeAhead, hitBreakable, spawnFighter, removeFighter, tintRig, vanish, sfx, banner });
  Object.assign(COMBOS, H.COMBOS); Object.assign(MOVES, H.MOVES); Object.assign(SPECIAL, H.SPECIAL); Object.assign(SUPER, H.SUPER); Object.assign(LIVE, H.LIVE);
}

function updatePlayer(p, dt) {
  const c = p.def, input = p.ctl;         // this player's own controls
  if (p.out) return;
  if (p.shieldT > 0) {
    p.shieldT -= dt;
    p.shield.rotation.y += dt * 2; p.shield.rotation.x = Math.sin(G.time * 1.7) * 0.15;
    p.shieldWave -= dt;
    if (p.shieldWave <= 0) {                // every gravity wave off the dome hurts whoever is standing near it, bosses too
      p.shieldWave = 0.5; groundRing(p.x, p.z, 0x5dff7a, 3.4, 0.6);
      for (const t of G.fighters) if (t.team === 'enemy' && isTarget(t) && Math.hypot(t.x - p.x, t.z - p.z) < 2.4 + t.radius) damage(t, 8, Math.sign(t.x - p.x) || 1, { knock: 3 });
    }
    if (p.shieldT <= 0) p.shield.visible = false;
    else for (const t of G.fighters) if (t.team === 'enemy' && isTarget(t) && !t.boss && Math.hypot(t.x - p.x, t.z - p.z) < 1.5 && t.state !== 'down') damage(t, 6, Math.sign(t.x - p.x) || 1, { down: true, knock: 6 });
  }
  const mx = input.x, mz = input.y;
  if (G.vs && (p.state === 'idle' || p.state === 'walk')) {
    if (p.base > 0 && mz > 0.5 && input.pressed('jump')) { p.dropT = 0.3; vsFloor(p, 0); sfx('jump'); }      // down + jump: drop through the platform
    if (p.y > 0.05) { setState(p, 'air'); p.airAtk = false; p.jumps = 1; }                                    // that, or walked off its edge
  }
  const free = p.state === 'idle' || p.state === 'walk';
  if (free || p.state === 'air') {
    p.vx = mx * c.speed; p.vz = mz * c.speed * 0.75;
    if (mx) p.face = Math.sign(mx);
    if (c.id === 'motion' && (mx || mz)) {
      addPower(8 * dt);
      // speed lines trail behind, longer and brighter as the power bar fills
      if (Math.random() < 0.2 + G.power / 140) fx(B(0.4 + G.power / 50, 0.03, 0.03, G.power >= 100 ? 0xeaffea : 0x40ff60, p.x - p.face * rand(0.7, 1.5), p.y + rand(0.4, 1.8), p.z + rand(-0.35, 0.35), true), 0.12);
    }
  }
  const M = MOVES[c.id];
  if (free) {
    p.state = mx || mz ? 'walk' : 'idle';
    p.runT = Math.abs(mx) > 0.6 ? (p.runT || 0) + dt : 0;                 // how long the hero has been running
    if (input.pressed('jump')) { setState(p, 'air'); p.vy = 10.5; p.y = 0.01; p.airAtk = false; p.jumps = 1; sfx('jump'); }
    else if (input.pressed('attack')) { if (p.runT >= 0.45) heroMove(p, M.run); else startAttack(p, 0); }
    else if (input.pressed('special')) {
      const cost = c.id === 'motion' ? 20 : 25;
      if (G.power >= cost) { G.power -= cost; SPECIAL[c.id](p); sfx('sp_' + c.id); } else sfx('ui');
    } else if (input.pressed('super')) {
      if (G.power >= 100) { G.power = 0; sfx('su_' + c.id); banner(c.super.toUpperCase() + '!', '', 1); SUPER[c.id](p); if (!G.vs) Pets.fire(p); } else sfx('ui');
    }
  } else if (p.state === 'air') {
    if (c.fly) {
      if (input.pressed('jump') && p.jumps < 3) { p.vy = 8; p.jumps++; sfx('jump'); }
      if (input.down('jump') && p.vy < -1.2 && !p.airAtk) p.vy = -1.2;
    }
    const am = M.air;
    if (input.pressed('attack') && !p.airAtk && p.y > 0.4) {
      p.airAtk = true; p.seen = new Set(); sfx('swing');
      if (am.vy !== undefined) p.vy = am.vy;
      if (am.lift) p.vy = Math.max(p.vy, am.lift);
    }
    if (p.airAtk) {
      if (am.vx !== undefined) { p.vx = p.face * am.vx; p.vz = 0; }
      if (am.tick) am.tick(p, dt);
      if (am.dmg) {
        const o = { range: c.reach, dmg: am.dmg * c.power, knock: am.knock, down: true, seen: p.seen };
        if (am.area) areaHit(p, am.area, o); else meleeHit(p, o);
      }
    }
    if (p.y <= 0) { const landed = p.airAtk; setState(p, 'idle'); p.airAtk = false; p.landT = 0.13; dust(p.x, p.z, 3); if (landed && am.land) am.land(p); }
  } else if (p.state === 'attack') {
    const a = p.atk;
    const times = a.hits || (a.hit !== undefined ? [a.hit] : []);
    p.vx = p.st < (a.lungeFor ?? times[0] ?? 0) ? p.face * (a.lunge ?? 2) : 0; p.vz = 0;
    const o = { range: c.reach + (a.reach || 0), dmg: (a.dmg || 0) * c.power, knock: a.knock, down: a.down, launch: a.launch, stun: a.stun };
    while (p.hitI < times.length && p.st >= times[p.hitI]) {
      p.hitI++;
      if (a.dmg) { if (a.area) areaHit(p, a.area, o); else meleeHit(p, o); }
      if (a.fx) a.fx(p);
    }
    if (a.sweep && p.st >= a.sweep[0] && p.st <= a.sweep[1]) meleeHit(p, { ...o, seen: p.seen });
    if (a.tick) a.tick(p, dt);
    if (input.pressed('attack')) p.buffer = true;
    if (p.st >= a.dur) {
      if (p.inCombo && p.buffer && p.combo_i < 2) startAttack(p, p.combo_i + 1);
      else if (p.inCombo && !p.buffer && input.down('attack')) heroMove(p, M.heavy);      // still holding the button: finish with the heavy attack
      else setState(p, 'idle');
    }
  } else if (p.state === 'special' || p.state === 'super') {
    p.vx = p.vz = 0;
    if (p.actFn && p.st >= p.actAt) { const fn = p.actFn; p.actFn = null; fn(); }
    if (p.actTick) p.actTick(dt);
    if (p.st >= p.dur) setState(p, 'idle');
  } else if (p.state === 'hurt') {
    p.vx = p.vz = 0;
    if (p.st >= p.dur) setState(p, 'idle');
  } else if (p.state === 'held') {
    const h = p.hold;
    p.vx = p.vz = p.vy = 0;
    if (input.pressed('attack') || input.pressed('jump') || input.pressed('special')) { h.t -= 0.22; flash(p.x + rand(-0.4, 0.4), p.y + rand(0.8, 1.6), p.z + 0.3, 0xffffff, 0.7, { life: 0.1 }); sfx('swing'); }
    h.t -= dt;
    if (h.kind === 'grab') {
      const c = h.by;
      if (!c.alive || c.state !== 'move' || !c.move || c.move.type !== (h.move || 'grab')) h.t = 0;
      else {
        if (h.roll) { const a = c.yaw || 0; p.x = c.x + Math.cos(a) * 0.9 * c.scale; p.z = c.z - Math.sin(a) * 0.5 * c.scale; p.y = 0.25; p.tumble = (p.tumble || 0) + dt * 13; }      // dragged round in a death roll
        else { p.x = c.x + c.face * 0.95 * c.scale; p.z = c.z + 0.05; p.y = 0.3; p.face = -c.face; }
        h.tick -= dt;
        if (h.tick <= 0) { h.tick = 0.4; p.hp -= h.dmg || 2; p.flashT = 0.08; G.hits++; sfx('hit'); if (p.hp <= 0) { kill(p, c.face); return; } }      // the squeeze
      }
    } else {
      p.y += (1.7 - p.y) * Math.min(1, dt * 4);
      h.mesh.position.set(p.x, p.y + 1.0, p.z); h.mesh.scale.setScalar(1.75 + Math.sin(G.time * 9) * 0.06);
    }
    if (h.t <= 0) {
      const bubble = h.kind === 'bubble';
      if (bubble) { splash(p.x, p.y + 1, p.z, 12); sfx('splash'); }
      setState(p, p.y > 0.4 ? 'air' : 'idle'); p.airAtk = false; p.invuln = 0.7;
    }
  } else if (p.state === 'down') {
    p.vx = p.vz = 0;
    if (p.groundT > (G.vs ? VS.floor : 0.6)) { setState(p, 'getup', 0.3); p.invuln = G.vs ? VS.wake : 1.3; }
  } else if (p.state === 'getup') {
    if (p.st >= p.dur) setState(p, 'idle');
  } else if (p.state === 'dead') {
    p.vx = p.vz = 0;
    if (!G.vs && p.groundT > 1.3) {         // (versus: they stay down, and the round is over)
      if (G.lives > 0) { G.lives--; p.hp = p.maxHp; p.invuln = 2.5; setState(p, 'getup', 0.3); banner('GET UP!', '', 1); }
      else if (G.players.some((q) => q !== p && !q.out && q.state !== 'dead')) {
        // out of lives, but a partner is still standing: sit this arena out
        p.out = true; p.hidden = true; banner(`${p.def.name} IS DOWN`, 'clear the arena to bring them back', 2.4);
      }
      else if (G.mode === 'play' && G.players.every((q) => q.out || (q.state === 'dead' && q.groundT > 1.3))) { if (secretRun()) startSecret(); else setMode('over'); }
    }
  }
}

// ---------------------------------------------------------------- AI
// An angry Proberman's two extra probes take turns firing at the hero.
function probeFire(f, dt) {
  f.orbitT = (f.orbitT ?? 2.5) - dt;
  const p = G.player;
  if (f.orbitT > 0 || !isTarget(p) || f.hidden) return;
  f.orbitT = 3.2;
  const g = f.orbit[(f.orbitN = (f.orbitN || 0) + 1) % 2].position, dx = p.x - g.x, dy = p.y + 1 - g.y, dz = p.z - g.z, d = Math.hypot(dx, dy, dz) || 1;
  shoot({ x: g.x, y: g.y, z: g.z, vx: (dx / d) * 7, vy: (dy / d) * 7, vz: (dz / d) * 7, team: 'enemy', dmg: f.def.dmg * 0.5, color: 0x35ff9a, size: [0.3], ball: true, trail: 0x35ff9a, life: 2.5 });
  flash(g.x, g.y, g.z, 0x35ff9a, 1.2, { life: 0.12 }); sfx('laser');
}

// Self-destruct: one robot at a time, and only some robots are the type to do it.
const willBlow = (f) => f.fuse === undefined && !f.boss && !f.rival && f.team === 'enemy' && hasExtra(f, 'boom') && (f.bomber ??= Math.random() < 0.65 || !!G.forceExtra) && !G.fighters.some((e) => e.fuse !== undefined);
function lightFuse(f) { f.fuse = 3.0; f.beep = 0; f.move = null; setState(f, 'hurt', 0.5); sfx('warn'); hint('boom'); }

function updateAI(f, dt) {
  if (f.orbit && f.state !== 'dead') probeFire(f, dt);
  if (f.angry && Math.random() < (f.furious ? 0.4 : 0.14)) flash(f.x + rand(-0.4, 0.4) * f.scale, f.y + rand(1.2, 2.2) * f.scale, f.z + 0.2, 0xff2a2a, rand(0.4, 0.8), { tex: 'soft', life: 0.3, vy: 1.5 });
  if (f.fuse !== undefined) {
    f.fuse -= dt; f.beep -= dt;
    // a red ring under it shows how far the blast will reach, filling as the fuse burns down
    if (!f.fuseMark) { f.fuseMark = new THREE.Mesh(PLANE, warnMat(0xff2a2a, false)); f.fuseMark.rotation.x = -Math.PI / 2; f.fuseMark.scale.setScalar(4.6); scene.add(f.fuseMark); }
    f.fuseMark.position.set(f.x, 0.05, f.z); f.fuseMark.material.uniforms.p.value = clamp(1 - f.fuse / 3, 0, 1); f.fuseMark.material.uniforms.t.value = G.time;
    if (f.beep <= 0) { f.beep = 0.08 + f.fuse * 0.1; f.flashT = 0.06; sfx('beep'); flash(f.x, f.y + 2.05 * f.scale, f.z, 0xff2a2a, 1.1, { tex: 'soft', life: 0.1 }); }
    if (Math.random() < 0.3) part(f.x + rand(-0.3, 0.3), f.y + rand(0.8, 1.6), f.z, Math.random() < 0.5 ? 0xffe14a : 0xff8a1a, rand(-2, 2), rand(1, 4), rand(-1, 1), 0.06, 0.3, true);
    if (f.fuse <= 0) {
      const x = f.x, z = f.z;
      G.score += f.def.score || 0;
      for (let i = 0; i < 10; i++) part(x, f.y + 0.8, z, pick([0x6f7f78, 0x4f5c57, 0x1c1e20]), rand(-6, 6), rand(3, 9), rand(-3, 4), rand(0.14, 0.28), 1.0);
      removeFighter(f);
      explosion(x, z, 2.3, 15, 'all');
      return;
    }
  } else if (f.def.extra && !f.boss && f.team === 'enemy' && f.hp < f.maxHp * 0.55 && isTarget(f) && f.y <= 0 && f.state !== 'down' && hasExtra(f, 'boom')) {
    if (willBlow(f)) lightFuse(f);
  }
  if (f.lifeT !== undefined && isTarget(f)) { f.lifeT -= dt; if (f.lifeT <= 0) { burst(f.x, 1, f.z, 0xe8e4d0, 8, 3, 0.16); removeFighter(f); return; } }
  if (f.script && f.state !== 'dead') { f.script(f, dt); return; }      // story test build: this one is following a script, not fighting
  switch (f.state) {
    case 'rise': if (f.st >= f.dur) setState(f, 'idle'); break;
    case 'hurt': f.vx = f.vz = 0; if (f.st >= f.dur) setState(f, 'idle'); break;
    case 'down': f.vx = f.vz = 0; if (f.groundT > 0.7) setState(f, 'getup', 0.35); break;
    case 'getup': if (f.st >= f.dur) setState(f, 'idle'); break;
    case 'dead':
      f.vx = f.vz = 0;
      if (f.groundT > 1.1) {
        if (f.def.look.kind === 'robot') {          // scrapped: a pop, a puff of smoke and loose parts
          flash(f.x, 0.5, f.z, 0xffaa22, 1.8, { tex: 'soft', life: 0.2 }); steam(f.x, 0.6, f.z, 3); sfx('break');
          for (let i = 0; i < 7; i++) part(f.x, 0.4, f.z, pick([0x6f7f78, 0x4f5c57, 0x1c1e20]), rand(-4, 4), rand(2, 6), rand(-2, 3), rand(0.12, 0.24), 0.8);
        }
        removeFighter(f);
      }
      break;
    case 'flyoff':
      // lifts off on the jets and heads out over the sea
      f.y += dt * (1.5 + f.st * 2.2); f.z -= dt * f.st * f.st * 5; f.x += dt * f.st * 3; f.face = 1; f.invuln = 9;
      part(f.x - 0.3, f.y + 1.2, f.z, Math.random() < 0.5 ? 0xffd23f : 0xff8a1a, rand(-1, 1), rand(-4, -1), rand(-0.5, 0.5), 0.16, 0.4, true, 0);
      if (f.st > 3) removeFighter(f);
      break;
    case 'reboard': f.invuln = 0; f.vx = f.vz = f.vy = 0; break;      // beaten: the finale walks them through the escape
    case 'windup': f.vx = f.vz = 0; if (f.st >= f.dur) setState(f, 'attack', 0.35); break;
    case 'attack':
      f.vx = f.vz = 0;
      if (!f.hitDone && f.st >= 0.1) {
        f.hitDone = true;
        if (f.def.ranged) enemyShoot(f, f.def.ranged, f.def.dmg);
        else { meleeHit(f, { range: f.def.range * f.scale, dmg: f.def.dmg, knock: 3, down: false }); sfx('swing'); }
      }
      if (f.st >= f.dur) { setState(f, 'idle'); f.cd = f.def.cd * rand(0.7, 1.4); }
      break;
    case 'move': updateMove(f, dt); break;
    default: think(f, dt);
  }
}

function think(f, dt) {
  f.vx = f.vz = 0;
  const spd = f.def.speed;
  if (f.entering === 'door') {
    f.vz = spd * 1.4; f.state = 'walk';
    if (G.world.doorRise) { f.sink = clamp((-3.95 - f.z) * 2.6, 0, 2.4); if (f.sink > 0) f.vz = spd * 0.55; }      // climbing up out of a manhole
    if (f.z >= -2.6) { f.entering = null; f.sink = 0; }
    return;
  }
  if (f.entering === 'burst') {
    // smashes up through a manhole in the road
    if (!f.burst) {
      f.burst = true; f.y = 0.01; f.vy = 10.5; f.sink = 2.6 * f.scale; f.state = 'air';
      const mh = G.world.manhole;
      if (mh) { mh.cover.visible = false; part(mh.x, 0.3, mh.z, 0x3a3a42, rand(-2, 2), 13, rand(1, 3), 0.9, 1.6); }
      G.shake = 0.6; sfx('boom'); dust(f.x, f.z, 12); groundRing(f.x, f.z, 0x7dff6b, 5, 0.5);
      for (let i = 0; i < 14; i++) part(f.x + rand(-0.6, 0.6), 0.2, f.z + rand(-0.4, 0.4), pick([0x6a6d76, 0x4a4a52, 0x7dff6b]), rand(-5, 5), rand(4, 10), rand(-3, 4), rand(0.14, 0.3), 1.0);
    }
    f.sink = Math.max(0, f.sink - dt * 9); f.state = 'air'; f.invuln = 0.2;
    if (f.y <= 0 && f.vy <= 0) { f.entering = null; f.sink = 0; f.state = 'idle'; f.landT = 0.35; G.shake = 0.5; sfx('boom'); dust(f.x, f.z, 10); groundRing(f.x, f.z, 0xffffff, 5, 0.5); }
    return;
  }
  if (f.entering === 'wade') {
    // walks up out of the sea, water streaming off
    f.vz = spd * 1.15; f.state = 'walk'; f.face = -1; f.invuln = 0.2;
    f.sink = clamp((-5.0 - f.z) * 0.5, 0, 2.2 * f.scale);
    if (f.sink > 0.05 && Math.random() < 0.6) splash(f.x + rand(-0.5, 0.5), 0.1, f.z + 0.3, 2);
    if (f.z >= -2.4) { f.entering = null; f.sink = 0; }
    return;
  }
  if (f.entering === 'jet') {
    // comes in low over the water on the jets and sets down
    f.jetT = (f.jetT || 0) + dt;
    const k = clamp(f.jetT / 1.7, 0, 1), e = 1 - (1 - k) * (1 - k);
    f.x = f.jet[0] + (f.jet[3] - f.jet[0]) * e; f.z = f.jet[2] + (0 - f.jet[2]) * e; f.y = f.jet[1] * (1 - e) + Math.sin(k * Math.PI) * 1.2; f.vy = 0;
    f.state = 'air'; f.face = -1; f.invuln = 0.2;
    part(f.x + 0.4, f.y + 1.2, f.z, Math.random() < 0.5 ? 0xffd23f : 0xff8a1a, rand(1, 3), rand(-2, 0), rand(-0.5, 0.5), 0.14, 0.35, true, 0);
    if (f.z < -5.5 && Math.random() < 0.5) splash(f.x, 0.1, f.z, 2);
    if (k >= 1) { f.entering = null; f.y = 0; f.state = 'idle'; f.landT = 0.35; G.shake = 0.5; sfx('boom'); dust(f.x, f.z, 10); groundRing(f.x, f.z, 0xffd23f, 5, 0.5); }
    return;
  }
  if (f.entering === 'bay') {
    // thrown in along an arc: bots out of the robot's belly bay, Evil Shark out of its cockpit
    const b = f.bay;
    f.bayT += dt;
    const k = clamp(f.bayT / b[5], 0, 1);
    f.x = lerp(b[0], b[3], k); f.z = lerp(b[2], b[4], k); f.y = b[1] * (1 - k * k) + Math.sin(k * Math.PI) * b[6]; f.vy = 0;
    f.state = 'air'; f.invuln = 0.2; f.face = Math.sign(G.player.x - f.x) || -1;
    if (k >= 1) {
      f.entering = null; f.y = 0; f.state = 'idle'; f.landT = 0.3; dust(f.x, f.z, f.boss ? 10 : 4);
      if (f.boss) { G.shake = 0.5; sfx('boom'); groundRing(f.x, f.z, 0xffd23f, 5, 0.5); }
    }
    return;
  }
  if (f.entering === 'drop') {
    f.state = 'air';
    if (f.y <= 0) { f.entering = null; f.state = 'idle'; f.landT = 0.35; G.shake = 0.5; sfx('boom'); dust(f.x, f.z, 10); groundRing(f.x, f.z, 0xffffff, 5, 0.5); }
    return;
  }
  if (f.entering === 'side') {
    const cx = G.arena ? G.arena.cx : G.camX;
    f.face = Math.sign(cx - f.x) || 1; f.vx = f.face * spd * 1.5; f.state = 'walk';
    if (Math.abs(f.x - cx) < VIEW - 0.6) f.entering = null;
    return;
  }
  const t = nearestFoe(f);
  if (!t) {
    f.state = 'idle';
    if (f.ally) { const p = G.player, dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz); if (d > 2.5) { f.vx = (dx / d) * spd; f.vz = (dz / d) * spd; f.face = Math.sign(dx) || 1; f.state = 'walk'; } }
    return;
  }
  const dx = t.x - f.x, dz = t.z - f.z;
  f.face = dx >= 0 ? 1 : -1;
  f.cd -= dt;
  if (f.fuse !== undefined) {
    const d = Math.hypot(dx, dz) || 1;
    if (d > 0.8) { f.vx = (dx / d) * spd * 2.2; f.vz = (dz / d) * spd * 2.2; f.state = 'walk'; f.anim += dt; }
    else { f.state = 'idle'; f.fuse = Math.min(f.fuse, 0.4); }           // reached you: a moment to knock it away
    return;
  }
  if (f.boss && f.def.anger && !f.angry && f.hp < f.maxHp * 0.5 && f.y <= 0 && !G.anger) { startAnger(f); return; }
  if (f.boss && f.angry && !f.furious && onHard() && f.hp < f.maxHp * 0.25 && f.y <= 0 && !G.anger) { goFurious(f); return; }
  if (f.boss) {
    if (f.def.taunt && !f.taunted) { f.taunted = true; startMove(f, 'taunt'); return; }      // shows off once before the fight
    if (f.cd <= 0) { startMove(f); return; }
  }
  const ranged = !!f.def.ranged;
  const want = ranged ? f.def.keep : f.def.range * f.scale * 0.75 + t.radius;
  const inRange = ranged ? Math.abs(dz) < 0.5 && Math.abs(dx) < f.def.keep + 3 : Math.abs(dx) < f.def.range * f.scale + t.radius && Math.abs(dz) < 0.6;
  if (!f.boss && f.cd <= 0) {
    if (f.plan === undefined) f.plan = Math.random() < 0.55;          // decided once per attack: one of the extra attacks, or the basic one
    const ex = pickExtra(f, dx, dz);
    if (ex || inRange) {
      if (mayAttack(f)) { f.waiting = false; f.plan = undefined; if (ex) startMove(f, ex); else setState(f, 'windup', 0.35); return; }
      f.cd = rand(0.25, 0.5); f.waiting = true;                        // someone else's turn: hang back
    }
  }
  const tx = t.x - f.face * (want + (f.waiting && !ranged ? 0.9 : 0)), tz = t.z + (ranged ? 0 : f.zOff);
  const ex = tx - f.x, ez = tz - f.z, d = Math.hypot(ex, ez);
  if (d > 0.15) { const s = spd * (f.cd > 0.5 && d < 2 ? 0.5 : 1); f.vx = (ex / d) * s; f.vz = (ez / d) * s; f.state = 'walk'; } else f.state = 'idle';
}

// Taking turns: only a couple of regular enemies may be mid-attack at once, so a crowd cannot all hit together.
function mayAttack(f) {
  if (f.team !== 'enemy') return true;
  let n = 0;
  for (const e of G.fighters) if (e !== f && e.team === 'enemy' && !e.boss && e.alive && (e.state === 'windup' || e.state === 'attack' || e.state === 'move')) n++;
  const turns = rules().turns;
  return n < (G.boss && G.boss.alive ? Math.max(1, turns - 1) : turns);
}

// On Hard every extra attack is in use from the first fight, and the ones marked 'hard' join them.
const arenaNow = () => (G.forceExtra || onHard() || (G.arena && G.arena.type === 'boss') ? 9 : G.arenaIdx);
const extraOpen = ([type, from, only]) => (!only || onHard() || G.forceExtra === type) && arenaNow() >= from && (!G.forceExtra || G.forceExtra === type);
const hasExtra = (f, type) => !!f.def.extra && f.def.extra.some((e) => e[0] === type && extraOpen(e));

// A regular enemy's extra attacks unlock as the stage goes on; this picks one that suits where the target is standing.
function pickExtra(f, dx, dz) {
  const ex = f.def.extra;
  if (!ex) return null;
  const ax = Math.abs(dx), az = Math.abs(dz), ok = [];
  for (const e of ex) {
    const type = e[0];
    if (!extraOpen(e)) continue;
    if (type === 'rollback') { if (ax < 2.0 && az < 1.0 && (f.rollCd || 0) < G.time) return type; continue; }      // always backs off when crowded
    if (type === 'grab') { if (ax < 1.9 * f.scale && az < 0.7 && (G.player.grabCd || 0) < G.time && (f.plan || G.forceExtra)) return type; continue; }
    if (type === 'blunder') { if (ax < 2.6 && az < 0.9 && (f.rollCd || 0) < G.time) return type; continue; }       // point blank is what it is for
    if (type === 'chain' && ax < 3.6 && az < 1.0) ok.push(type);
    if (type === 'charge' && ax > 1.8 && ax < 6.5 && az < 1.3) ok.push(type);
    if (type === 'burst' && ax > 2.2 && ax < f.def.keep + 3 && az < 0.5) ok.push(type);
    if (type === 'fist' && ax > 2.2 && ax < 5.6 && az < 0.6) ok.push(type);
    if (type === 'lunge' && ax > 1.6 && ax < 4.2 && az < 0.6) ok.push(type);
    if (type === 'burrow' && ax > 2.8 && ax < 9) ok.push(type);
    if (type === 'tailsweep' && ax < 2.3 && az < 1.1 && (f.rollCd || 0) < G.time) ok.push(type);
    if (type === 'leap' && ax > 2.0 && ax < 7.5 && az < 1.6) ok.push(type);
    if (type === 'finrang' && ax > 2.5 && ax < 7.5 && az < 0.6) ok.push(type);
    if (type === 'lasersweep' && ax > 2.2 && ax < 8 && az < 3 && (f.kegCd || 0) < G.time) ok.push(type);
    if (type === 'bigbubble' && ax > 2.5 && ax < f.def.keep + 3 && az < 0.5) ok.push(type);
    if (type === 'jet' && ax > 1.5 && ax < 8.5 && az < 0.45) ok.push(type);
    if (type === 'rollbomb' && ax > 1.3 && ax < 7.5 && az < 1.4) ok.push(type);
    if (type === 'bottle' && ax > 2.6 && ax < 8.5 && az < 2.8 && (f.kegCd || 0) < G.time && (G.fireCd || 0) < G.time) ok.push(type);
    if (type === 'ricochet' && ax > 2.4 && ax < f.def.keep + 4 && az > 0.7 && (f.kegCd || 0) < G.time) { if (f.plan || G.forceExtra) return type; continue; }      // for when you have stepped out of its lane
    if (type === 'magnet' && ax > 2.4 && ax < 7 && az < 0.8 && (f.kegCd || 0) < G.time) ok.push(type);
    if (type === 'mortar' && ax > 3 && ax < 10 && az < 3.2 && (f.kegCd || 0) < G.time) { if (az > 0.6 && (f.plan || G.forceExtra)) return type; ok.push(type); }      // its answer to you leaving its lane
    if (type === 'whirl' && ax > 1.5 && ax < 6.5 && az < 2.6 && (f.kegCd || 0) < G.time) ok.push(type);
    if (type === 'chainshot' && ax > 2.6 && ax < f.def.keep + 4 && az < 1.5 && (f.kegCd || 0) < G.time) ok.push(type);
    if (type === 'shellspin' && ax > 2 && ax < 9 && (f.kegCd || 0) < G.time) ok.push(type);
    if (type === 'bubblewall' && ax > 3.2 && ax < 9.5 && (f.kegCd || 0) < G.time && (G.wallCd || 0) < G.time) { if (az > 0.6 && (f.plan || G.forceExtra)) return type; ok.push(type); }
    if (type === 'deathroll') { if (ax > 1.2 && ax < 4.6 && az < 0.7 && (G.player.grabCd || 0) < G.time && (f.kegCd || 0) < G.time && (f.plan || G.forceExtra)) return type; continue; }
    if (type === 'roaddive' && ax > 2.5 && ax < 9.5 && (f.kegCd || 0) < G.time) ok.push(type);
    if (type === 'keg' && ax > 3 && ax < 9 && az < 2.6 && (f.kegCd || 0) < G.time) ok.push(type);
    if (type === 'spread' && ax > 2.0 && ax < f.def.keep + 3 && az < 1.5) ok.push(type);
    if (type === 'charged' && ax > 2.6 && ax < f.def.keep + 3 && az < 0.5) ok.push(type);
  }
  return ok.length && (f.plan || G.forceExtra) ? pick(ok) : null;
}

function loseHelmet(f) {
  f.unmasked = true;
  for (const m of f.rig.tags.helmet || []) m.visible = false;
  for (const m of f.rig.tags.hair || []) m.visible = true;
  const hy = f.y + 2.3 * f.scale;
  for (let i = 0; i < 8; i++) part(f.x, hy, f.z, i % 2 ? 0x4a5856 : 0x23292a, rand(-5, 5), rand(3, 8), rand(-2, 3), rand(0.16, 0.3), 1.0);
  flash(f.x, hy, f.z, 0xffffff, 2.2, { life: 0.2 }); G.shake = Math.max(G.shake, 0.3); sfx('break');
}

// ---- boss anger: at half health the fight stops for a moment, the boss shows its temper, then comes back faster with a new move
const ANGER = {
  // beats its chest, eyes burn red, steam bursts from its back
  gorilla(f, t) {
    const S = f.scale, hx = f.x + f.face * 0.35 * S, hy = f.y + 2.05 * S;
    if (t < 2.1 && Math.floor(t / 0.26) !== Math.floor((t - 0.017) / 0.26)) { sfx('hit'); G.shake = Math.max(G.shake, 0.12); flash(f.x + f.face * 0.5 * S, f.y + 1.45 * S, f.z + 0.3, 0xffffff, 1.3, { life: 0.1 }); }
    flash(hx, hy, f.z + 0.3, 0xff2a2a, 0.5 + Math.min(1, t) * 0.5, { tex: 'soft', life: 0.06 });
    if (t > 0.9 && Math.random() < 0.6) steam(f.x - f.face * 0.7 * S, f.y + rand(1.5, 2.2) * S, f.z, 2);
  },
  // snaps both shotguns shut, then the fuses on its back catch
  tribomb(f, t) {
    const S = f.scale;
    for (const [at, side] of [[0.5, -1], [0.95, 1]]) if (t >= at && t - 0.017 < at) { sfx('ui'); sfx('hit'); spark(f.x + f.face * 0.9 * S, f.y + 1.4 * S, f.z + side * 0.35, false, 0xffe14a); }
    if (t > 1.3) {
      if (t - 0.017 <= 1.3) sfx('special');
      for (let i = 0; i < 2; i++) part(f.x - f.face * 0.35 * S + rand(-0.3, 0.3), f.y + rand(1.5, 2.2) * S, f.z + rand(-0.4, 0.4), pick([0xffd23f, 0xff8a1a, 0xff5a1a]), rand(-0.6, 0.6), rand(1.5, 4), 0, rand(0.08, 0.16), 0.4, true, 0);
    }
  },
  // two more probes rise out of the floor and circle it
  prober(f, t) {
    if (!f.orbit) {
      f.orbit = [0, 1].map(() => { const g = new THREE.Group(); g.add(Ball(0.2, 0x1c2a24), Ball(0.09, 0x35ff9a, 0.17, 0.02, 0, true), B(0.56, 0.04, 0.56, 0x35ff9a, 0, 0, 0, true)); scene.add(g); return g; });
      sfx('special');
    }
    f.orbitUp = Math.min(1, t / 1.6);
    if (Math.random() < 0.4) part(f.x + rand(-1.2, 1.2), f.y + rand(0, 1.5), f.z + rand(-0.6, 0.6), 0x35ff9a, 0, rand(1, 3), 0, 0.06, 0.4, true, 0);
  },
  // slams the alarm: the helmet comes off and the whole factory goes red
  nick(f, t) {
    const W = G.world;
    if (t >= 0.6 && !W.alarm) { W.alarm = new THREE.AmbientLight(0xff1a1a, 0); scene.add(W.alarm); sfx('warn'); G.shake = Math.max(G.shake, 0.3); flash(f.x + f.face * 0.8, f.y + 1.2 * f.scale, f.z, 0xff2a2a, 2.2, { life: 0.15 }); }
    if (t >= 1.2 && f.def.helmet && !f.unmasked) loseHelmet(f);
    if (W.alarm && Math.floor(t / 0.4) !== Math.floor((t - 0.017) / 0.4)) sfx('beep');
  },
  // slurps down a whole bowl and swells up
  noodle(f, t) {
    const S = f.scale, hx = f.x + f.face * 0.3 * S, hy = f.y + 2.0 * S;
    if (t < 1.4) { for (let i = 0; i < 2; i++) { const a = rand(-0.6, 0.6); part(hx + f.face * 1.3, hy - 0.5 + a, f.z + rand(-0.3, 0.3), i ? 0xf2d16b : 0xffe9a0, -f.face * 6, 1.2 - a * 2, 0, 0.09, 0.2, true, 0); } if (Math.floor(t / 0.3) !== Math.floor((t - 0.017) / 0.3)) sfx('swing'); }
    if (t >= 1.5 && !f.swelled) { f.swelled = true; f.rig.root.scale.multiplyScalar(1.14); f.scale *= 1.12; f.radius *= 1.12; sfx('boom'); G.shake = Math.max(G.shake, 0.3); flash(f.x, f.y + 1.4 * S, f.z, 0xffe9a0, 4, { tex: 'ring', life: 0.3, grow: 1.6 }); }
  },
  // whistles, and the kraken's arms rise behind the ship
  golddevil(f, t) {
    const W = G.world;
    if (t >= 0.4 && t - 0.017 < 0.4) { sfx('whistle'); flash(f.x + f.face * 0.4, f.y + 2.1 * f.scale, f.z, 0xffffff, 1.2, { tex: 'ring', life: 0.4, grow: 3 }); }
    if (t > 0.6 && W.krakenAlert !== undefined) { W.krakenAlert = 1; W.krakenX = f.x; }
    if (t > 1.0 && Math.random() < 0.25) splash(f.x + rand(-7, 7), 0.4, -5.6, 3);
  },
  // the helmet lamp turns red and the sea comes in ankle-deep
  diver(f, t) {
    const W = G.world, S = f.scale;
    flash(f.x + f.face * 0.3 * S, f.y + 2.0 * S, f.z + 0.3, 0xff2a2a, 0.6 + Math.min(1, t) * 0.7, { tex: 'soft', life: 0.06 });
    if (t > 0.8) {
      if (!W.flood) { W.flood = new THREE.Mesh(new THREE.PlaneGeometry(30, 9.6), new THREE.MeshBasicMaterial({ color: 0x3fa9f5, transparent: true, opacity: 0, depthWrite: false })); W.flood.rotation.x = -Math.PI / 2; W.flood.position.set(G.arena ? G.arena.cx : f.x, 0.14, 0.1); W.flood.renderOrder = 1; scene.add(W.flood); sfx('splash'); }
      W.flood.material.opacity = Math.min(0.34, (t - 0.8) * 0.3);
      if (Math.random() < 0.5) splash(f.x + rand(-8, 8), 0.15, rand(-3, 3.4), 2);
    }
  },
  // the jets flare gold and it lifts off the sand
  evilshark(f, t) {
    f.y = Math.min(1.7, t * 1.1);
    if (t < 0.1) { dust(f.x, f.z, 3); groundRing(f.x, f.z, 0xffd23f, 4, 0.4); }
    for (let i = 0; i < 2; i++) part(f.x - f.face * 0.3 + rand(-0.3, 0.3), f.y + 1.1, f.z + rand(-0.3, 0.3), Math.random() < 0.5 ? 0xffd23f : 0xfff2a0, rand(-1.5, 1.5), rand(-6, -3), rand(-1, 1), 0.16, 0.35, true, 0);
    if (Math.random() < 0.2) flash(f.x + rand(-0.8, 0.8), f.y + rand(0.6, 2.4), f.z + 0.3, 0xffd23f, rand(0.8, 1.5), { life: 0.15 });
  },
  // the cannon overheats and its whole body glows
  crocboss(f, t) {
    const S = f.scale;
    if (t < 0.05) sfx('super');
    f.flashT = Math.sin(t * 34) > 0.5 ? 0.04 : 0;
    flash(f.x + rand(-0.6, 0.6) * S, f.y + rand(0.5, 2.0) * S, f.z + 0.3, 0xff7a1a, rand(0.8, 1.6), { tex: 'soft', life: 0.12 });
    if (Math.random() < 0.6) steam(f.x - f.face * 0.2 * S, f.y + 2.2 * S, f.z - 0.5, 2);
    if (Math.random() < 0.3) spark(f.x + f.face * 0.6 * S, f.y + 2.0 * S, f.z - 0.4, false, 0xffe14a);
  },
  // signals the wrecked robot, and its eye lights up again
  sharkpilot(f, t, dt) {
    const F = G.finale;
    if (!F || F.gone) return;
    F.R.heat = 1; F.R.jaw = Math.min(0.9, t * 0.6); F.R.update(G.time, dt);
    const e = seatOf(F.R);
    if (t >= 0.7 && t - 0.017 < 0.7) { sfx('roar'); G.shake = Math.max(G.shake, 0.3); }
    if (t > 0.7) flash(e.x, e.y, e.z + 0.5, 0xff2a2a, 1.6 + Math.sin(t * 20) * 0.5, { tex: 'soft', life: 0.07 });
  },
};

function startAnger(f) {
  f.angry = true; f.move = null; setState(f, 'move'); f.pose = f.def.anger.pose || 'taunt'; f.dur = 3; f.st = 0; f.vx = f.vz = f.kx = 0;
  f.face = Math.sign(G.player.x - f.x) || f.face;
  G.anger = { f, t: 0, did: false };
  musicTempo(1.12);
  G.cine = { t: 0, dur: 3.0, f };
  $('banner').classList.add('hide'); G.bannerT = 0;
  sfx('warn');
  // whatever was in the air is wiped, so the fight restarts cleanly
  for (const sh of G.shots) scene.remove(sh.mesh);
  G.shots = [];
  for (const st of G.strikes) { scene.remove(st.mark); if (st.prop) scene.remove(st.prop); }
  G.strikes = [];
}

// Hard only: with a quarter of its health left an angry boss goes furious. No pause this time: a roar, and straight into
// a harder version of its anger move, which it keeps using in that form.
function goFurious(f) {
  const D = f.def;
  f.furious = true; D.cd *= 0.85;
  G.white = Math.max(G.white, 0.55); G.shake = Math.max(G.shake, 0.6); sfx('roar'); musicTempo(1.2);
  banner(`${D.name} IS FURIOUS!`, '', 1.6);
  $('boss').classList.add('furious');
  groundRing(f.x, f.z, 0xff2a2a, 9, 0.5); flash(f.x, f.y + 1.4 * f.scale, f.z, 0xffd23f, 6, { tex: 'ring', life: 0.4, grow: 2 });
  for (const p of G.players || [G.player]) if (p && isTarget(p)) p.invuln = Math.max(p.invuln, 0.6);
  startMove(f, D.anger.move);
}

function updateAnger(dt) {
  const A = G.anger, f = A.f, D = f.def;
  A.t += dt; f.st += dt; f.anim += dt;
  if (ANGER[D.anger.fx]) ANGER[D.anger.fx](f, A.t, dt);
  if (!A.did && A.t > 2.2) {
    A.did = true;
    G.white = 0.85; G.shake = 0.7; sfx('roar');
    banner(`${D.name} IS ANGRY!`, '', 1.8);
    $('boss').classList.add('angry');
    groundRing(f.x, f.z, 0xff2a2a, 9, 0.5); flash(f.x, f.y + 1.4 * f.scale, f.z, 0xff5a4a, 6, { tex: 'ring', life: 0.4, grow: 2 });
    // regular enemies are thrown clear
    for (const e of G.fighters) if (e.team === 'enemy' && !e.boss && isTarget(e)) { setState(e, 'down'); e.kx = (Math.sign(e.x - f.x) || 1) * 8; e.vy = 6; e.y = 0.01; }
  }
  if (A.t >= 3.0) {
    G.anger = null;
    D.cd *= 0.72; D.speed *= 1.18; D.moves = [...D.moves, D.anger.move, D.anger.move];      // faster, and the new move comes up often
    G.player.invuln = Math.max(G.player.invuln, 0.8);
    startMove(f, D.anger.move);
  }
}

// a ridge of dust that runs along the ground the whole depth of the street: it has to be jumped
function shockwave(x, dir, dmg, team) {
  const z0 = G.world.zMin - 0.4, z1 = G.world.zMax + 0.5, hit = new Set();
  let lx = x, gone = 0;
  G.emitters.push({ life: 1.25, tick(dt) {
    lx += dir * 9 * dt; gone += 9 * dt;
    const h = 0.55 * Math.max(0.25, 1 - gone / 12);
    fx(B(0.22, h * 1.5, z1 - z0, 0xfff2c8, lx, h * 0.75, (z0 + z1) / 2, true), 0.034); fx(B(0.5, 0.03, z1 - z0, 0xff8a1a, lx + dir * 0.45, 0.04, (z0 + z1) / 2, true), 0.034);
    for (let i = 0; i < 4; i++) part(lx, 0.1, rand(z0, z1), pick([0xc9b89a, 0xe8dcc0, 0x9a9388]), rand(-1, 1) - dir * 2, rand(2, 5), 0, rand(0.1, 0.22), 0.4);
    for (const e of G.fighters) if (e.team !== team && isTarget(e) && !hit.has(e) && Math.abs(e.x - lx) < 0.45 && e.y < 0.45) { hit.add(e); damage(e, dmg, dir, { down: true, knock: 5 }); }
  } });
}

function startMove(f, forced) {
  let m = forced || pick(f.def.moves);
  if (!forced && m === f.lastMove) m = pick(f.def.moves);
  if (m === 'summon' && G.fighters.filter((e) => e.team === 'enemy' && e.alive).length > 3) m = 'swing';
  if (!forced) f.lastMove = m;
  if (!f.boss) hint(m);
  setState(f, 'move');
  f.move = { type: m, ph: 0, t: 0, hit: new Set(), armored: m === 'charge' || m === 'slam' || m === 'flyby' || m === 'taunt' || m === 'spin' || m === 'leapslam' || m === 'tripledive' || m === 'flamespin' };
  f.pose = 'walk';
}

function updateMove(f, dt) {
  const m = f.move, t = nearestFoe(f), S = f.scale, D = f.def;
  if (!m) { setState(f, 'idle'); return; }
  m.t += dt; f.vx = f.vz = 0;
  const next = (pose, dur = 0.5) => { m.ph++; m.t = 0; f.st = 0; f.dur = dur; f.pose = pose; f.telegraph = false; };
  const done = () => { f.move = null; setState(f, 'idle'); f.cd = D.cd * rand(0.7, 1.3); f.plan = undefined; };
  if (!t && m.ph === 0) return done();
  const aim = () => { if (t) f.face = t.x >= f.x ? 1 : -1; };
  switch (m.type) {
    case 'swing': case 'whip': {
      const range = D.range * S;
      if (m.ph === 0) {
        aim();
        const dx = t.x - f.x, dz = t.z - f.z;
        if ((Math.abs(dx) < range * 0.85 && Math.abs(dz) < 0.5) || m.t > 2.2) { next('windup', 0.5); f.telegraph = true; }
        else { const ex = t.x - f.face * range * 0.7 - f.x, d = Math.hypot(ex, dz) || 1; f.vx = (ex / d) * D.speed * 1.3; f.vz = (dz / d) * D.speed * 1.3; f.pose = 'walk'; }
      } else if (m.ph === 1) { f.telegraph = true; if (m.t > 0.5) next('atk1', 0.4); }
      else {
        if (!m.did && m.t > 0.12) {
          m.did = true; sfx('swing');
          meleeHit(f, { range: range + 0.3, dmg: D.dmg, knock: 8, down: true, zr: 1.0 });
          if (m.type === 'whip') {
            // the arm stretches out in a long wobbly lash
            for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9; fx(B(range / 9 + 0.04, 0.2 - u * 0.1, 0.2 - u * 0.1, i % 2 ? 0xf2d16b : 0xffe9a0, f.x + f.face * u * range, 1.5 * S + Math.sin(u * Math.PI * 2) * 0.3, f.z + Math.sin(u * 7) * 0.12, true), 0.1 + u * 0.08); }
            flash(f.x + f.face * range, 1.5 * S, f.z, 0xffe9a0, 1.4, { life: 0.12 }); sfx('special');
          }
        }
        if (m.t > 0.45) done();
      }
      break;
    }
    case 'charge': {
      const fast = f.boss ? 12 : 8.5, run = f.boss ? 0.8 : 0.5;
      if (m.ph === 0) {
        aim(); f.pose = 'crouch'; f.telegraph = true;
        if (!f.boss && t) f.vz = clamp(t.z - f.z, -1, 1) * 2;                 // shuffles into the target's lane while winding up
        if (m.t > (f.boss ? 0.7 : 0.6)) next('charge', run);
      }
      else if (m.ph === 1) {
        f.vx = f.face * fast;
        if (Math.random() < 0.5) burst(f.x - f.face, 0.2, f.z, 0xcccccc, 1, 2, 0.2);
        for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && !m.hit.has(e) && Math.abs(e.x - f.x) < 1.0 * S && Math.abs(e.z - f.z) < 0.9 && e.y < 1.5) { m.hit.add(e); damage(e, D.dmg * 1.2, f.face, { down: true, knock: 9 }); }
        if (m.t > run) next(f.boss ? 'idle' : 'hurt', 0.5);               // a regular enemy stumbles to a stop, wide open
      } else if (m.t > (f.boss ? 0.5 : 0.7)) done();
      break;
    }
    case 'chain': {
      // a biker's chain: whirled overhead, then swept low and wide. Jump it.
      const reach = 2.7, link = (x, y, z, i = 0) => fx(B(i % 2 ? 0.2 : 0.3, 0.14, i % 2 ? 0.3 : 0.2, i % 2 ? 0xaab0bc : 0xdfe3ea, x, y, z), dt * 1.5);      // each link lasts exactly one drawn frame, so the chain is solid and leaves no trail
      if (m.ph === 0) {
        aim();
        const dx = t.x - f.x, dz = t.z - f.z;
        if ((Math.abs(dx) < reach * 0.8 && Math.abs(dz) < 0.6) || m.t > 1.5) { next('chainwind', 0.6); f.telegraph = true; }
        else { const ex = t.x - f.face * reach * 0.6 - f.x, d = Math.hypot(ex, dz) || 1; f.vx = (ex / d) * D.speed * 1.3; f.vz = (dz / d) * D.speed * 1.3; f.pose = 'walk'; }
      } else if (m.ph === 1) {
        f.telegraph = true;
        for (let i = 0; i < 11; i++) { const a = G.time * 22 - i * 0.2, u = 0.25 + i * 0.13; link(f.x + Math.cos(a) * u, f.y + 2.3 + i * 0.015, f.z + Math.sin(a) * u * 0.6, i); }
        if (Math.random() < 0.25) sfx('swing');
        if (m.t > 0.6) { next('chainswing', 0.45); sfx('chain'); }
      } else {
        const k = clamp(m.t / 0.24, 0, 1), a = 2.3 - k * 3.4;                   // round from the near side, across the front, to the far side
        if (k < 1 || m.t < 0.3) for (let i = 1; i <= 13; i++) { const u = (i / 13) * reach; link(f.x + f.face * Math.cos(a) * u, f.y + 0.75 - (i / 13) * 0.25, f.z + Math.sin(a) * u, i); }
        if (!m.did && m.t > 0.12) {
          m.did = true;
          flash(f.x + f.face * reach * 0.6, f.y + 0.6, f.z + 0.1, 0xd8dce6, 3.4, { tex: 'arc', life: 0.16, grow: 0.25, rot: -0.2 * f.face, flip: f.face });
          for (const e of G.fighters) {
            const ex = (e.x - f.x) * f.face;
            if (e.team !== f.team && isTarget(e) && ex > -0.4 && ex < reach + e.radius && Math.abs(e.z - f.z) < 1.2 && e.y < 0.7) damage(e, D.dmg * 1.15, f.face, { down: true, knock: 6 });
          }
        }
        if (m.t > 0.55) done();
      }
      break;
    }
    case 'fist': {
      // a robot's rocket fist: the forearm fires off, flies out and comes back. Step out of its lane.
      const reach = 5.2, fly = 0.8;
      if (m.ph === 0) { aim(); f.pose = 'fistaim'; f.telegraph = true; if (m.t > 0.55) { next('fistaim', 1); sfx('launch'); } }
      else if (m.ph === 1) {
        if (!f.prop) {
          f.prop = new THREE.Group();
          f.prop.add(P(0.12, 0.14, 0.5, 0x6f7f78, -0.3, 0, 0, 8).rotateZ(Math.PI / 2), B(0.36, 0.32, 0.32, 0x1c1e20, 0.1, 0, 0), B(0.1, 0.34, 0.34, 0xffaa00, -0.08, 0, 0), P(0.02, 0.13, 0.5, 0xffc84a, -0.8, 0, 0, 8, true).rotateZ(Math.PI / 2));
          scene.add(f.prop); f.rig.foreR.visible = false;
        }
        const u = Math.sin(Math.min(1, m.t / fly) * Math.PI) * reach, x = f.x + f.face * (0.7 + u), y = f.y + 1.32 * S, back = m.t > fly / 2;
        f.prop.position.set(x, y, f.z); f.prop.rotation.y = f.face > 0 ? 0 : Math.PI;
        f.prop.children[3].visible = !back;
        if (Math.random() < 0.6) flash(x - f.face * 0.6, y, f.z, 0xd8d8d8, 0.35, { tex: 'soft', solid: true, life: 0.3, grow: 1.6, op: 0.5 });
        for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && !m.hit.has(e) && Math.abs(e.x - x) < 0.6 + e.radius && Math.abs(e.z - f.z) < 0.7 && Math.abs(e.y + 1.1 - y) < 1.3) { m.hit.add(e); damage(e, D.dmg, f.face, { knock: 5 }); }
        if (m.t > fly) { scene.remove(f.prop); f.prop = null; f.rig.foreR.visible = true; sfx('hit'); next('idle', 0.4); }
      } else if (m.t > 0.4) done();
      break;
    }
    case 'probering':
      // angry Proberman: three rings of beams round the hero, each tighter than the last. Slip out through a gap.
      if (m.ph === 0) { aim(); f.pose = 'super'; f.telegraph = true; if (m.t > 0.55 && t) {
        next('super', 1); sfx('laser');
        const cx = clamp(t.x, G.minX + 1, G.maxX - 1), cz = t.z, col = D.probeColor || 0x35ff9a;
        const ring = (r, n, delay, off) => { for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2, z = cz + Math.sin(a) * r * 0.62; if (z > G.world.zMin - 0.7 && z < G.world.zMax + 0.7) strike({ x: cx + Math.cos(a) * r, z, r: 0.85, delay, dmg: D.dmg * 0.9, hurts: 'player', kind: 'beam', color: col, beam: D.probeColor }); } };
        ring(3.7, 7, 1.05, 0); ring(2.4, 5, 1.55, 0.5); ring(1.1, 3, 2.05, 0.2);
        // furious: then the middle goes too, and the outer ring fires a second time
        if (f.furious) { strike({ x: cx, z: cz, r: 1.0, delay: 2.5, dmg: D.dmg * 0.9, hurts: 'player', kind: 'beam', color: col, beam: D.probeColor }); ring(3.7, 7, 2.75, 0.45); }
      } }
      else if (m.t > (f.furious ? 3.1 : 2.4)) done();
      break;
    case 'furnace':
      // angry Nick: the furnaces dump fire in a line along the hero's lane, twice. Step up or down out of it.
      if (m.ph === 0) { aim(); f.pose = 'super'; f.telegraph = true; if (m.t > 0.55) { next('super', 1); m.fired = 0; sfx('warn'); } }
      else {
        const lines = f.furious ? 4 : 2, gap = f.furious ? 0.75 : 0.95;       // furious: four lines of fire, closer together
        if (m.fired < lines && m.t >= m.fired * gap && t) {
          m.fired++;
          const cx = G.arena ? G.arena.cx : f.x, z = clamp(t.z, G.world.zMin + 0.3, G.world.zMax - 0.3);
          for (let i = 0; i < 8; i++) strike({ x: cx - 5.6 + i * 1.6, z, r: 0.95, delay: 0.85 + i * 0.05, dur: 1.0, dmg: D.dmg * 0.6, hurts: 'player', kind: 'fire', color: 0xff7a1a });
        }
        if (m.t > (f.furious ? 3.9 : 2.7)) done();
      }
      break;
    case 'lasso': {
      // angry Noodle: an arm shoots the length of the lane, wraps the hero and drags them in for a wallop
      const reach = 7.5;
      if (m.ph === 0) {
        if (m.t < 0.35) aim();
        f.pose = 'windup'; f.telegraph = true;
        if (!f.mark) { f.mark = new THREE.Mesh(PLANE, warnMat(0xff2a2a, true)); f.mark.rotation.x = -Math.PI / 2; f.mark.rotation.z = Math.PI / 2; f.mark.scale.set(1.3, reach, 1); scene.add(f.mark); }
        f.mark.position.set(f.x + f.face * (0.6 + reach / 2), 0.05, f.z); f.mark.material.uniforms.p.value = clamp(m.t / 0.75, 0, 1); f.mark.material.uniforms.t.value = G.time;
        if (m.t > 0.75) {
          scene.remove(f.mark); f.mark = null; next('atk1', 0.5); sfx('special');
          for (let i = 0; i < 14; i++) { const u = (i + 0.5) / 14; fx(B(reach / 14 + 0.04, 0.2 - u * 0.08, 0.2 - u * 0.08, i % 2 ? 0xf2d16b : 0xffe9a0, f.x + f.face * (0.6 + u * reach), 1.45 * S + Math.sin(u * Math.PI * 3) * 0.25, f.z + Math.sin(u * 9) * 0.1, true), 0.14 + u * 0.1); }
          for (const e of G.fighters) {
            const ex = (e.x - f.x) * f.face;
            if (e.team === f.team || !isTarget(e) || ex < 0.5 || ex > reach + 0.6 || Math.abs(e.z - f.z) > 0.8 || e.y > 1.3) continue;
            if (damage(e, D.dmg * 0.5, -f.face, { stun: 0.7 })) { e.kx = -f.face * Math.max(0, ex - 1.8) * 7.2; m.got = true; }       // reeled in
          }
        }
      } else if (m.ph === 1) {
        if (m.t > 0.4) {
          if (m.got) { m.type = 'swing'; m.ph = 1; m.t = 0.25; f.st = 0; f.dur = 0.5; f.pose = 'windup'; }
          else if (f.furious && !m.again) { m.again = true; m.ph = 0; m.t = 0.3; f.st = 0; aim(); }       // furious: missed, so it turns and throws the other arm straight away
          else next('idle', 0.5);
        }
      } else if (m.t > 0.5) done();
      break;
    }
    case 'krakenstrike':
      // angry Gold Devil: a whistle, and two of the kraken's arms come down on the deck together
      if (m.ph === 0) { aim(); f.pose = 'taunt'; f.telegraph = true; if (m.t > 0.6 && t) {
        next('taunt', 1); sfx('whistle');
        const side = Math.random() < 0.5 ? -1 : 1;
        // furious: four arms instead of two, coming down one after another across the deck
        (f.furious ? [t.x, t.x + side * 2.7, t.x - side * 2.7, t.x + side * 5.4] : [t.x, t.x + side * 2.7]).forEach((x, i) => strike({ x: clamp(x, G.minX + 0.8, G.maxX - 0.8), hw: 0.8, z1: 4.2, delay: 1.25 + i * (f.furious ? 0.3 : 0.12), dmg: D.dmg, hurts: 'player', kind: 'tentacle', color: 0x9a6ad0 }));
        if (G.world.krakenAlert !== undefined) { G.world.krakenAlert = 1.8; G.world.krakenX = t.x; }
      } }
      else if (m.t > (f.furious ? 2.4 : 1.7)) done();
      break;
    case 'whirlpool': {
      // angry Deep Sea: a whirlpool that drags the hero in, then blows. Walk out against the pull, or jump.
      const R = 5.5;
      if (m.ph === 0) { aim(); f.pose = 'super'; f.telegraph = true; if (m.t > 0.6) { next('crouch', 1); m.c = [f.x + f.face * 1.4 * S, f.z]; G.shake = Math.max(G.shake, 0.3); sfx('boom'); } }
      else if (m.ph === 1) {
        const [x, z] = m.c;
        if (!f.mark) { f.mark = new THREE.Mesh(PLANE, warnMat(0x35a8ff, false)); f.mark.rotation.x = -Math.PI / 2; f.mark.scale.set(R * 2, R * 1.3, 1); scene.add(f.mark); }
        f.mark.position.set(x, 0.17, z); f.mark.material.uniforms.p.value = clamp(m.t / 2.4, 0, 1); f.mark.material.uniforms.t.value = G.time;
        for (let i = 0; i < 3; i++) { const a = G.time * 5 + i * 2.1, r = R * (1 - ((m.t * 0.7 + i * 0.33) % 1)); part(x + Math.cos(a) * r, 0.2, z + Math.sin(a) * r * 0.62, i ? 0xdff4ff : 0xffffff, -Math.sin(a) * 2.5, 0.5, Math.cos(a) * 1.5, 0.1, 0.3, true, 0); }
        for (const e of G.fighters) {
          if (e.team === f.team || !isTarget(e) || e.y > 0.05 || e.state === 'down') continue;
          const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz / 0.65);
          if (d < R && d > 0.5) { const pull = f.furious ? 1.25 : 1; e.x += (dx / d) * 3.3 * pull * dt; e.z += (dz / d) * 2.6 * pull * dt; }
        }
        if (m.t > 2.4) {
          scene.remove(f.mark); f.mark = null; next('idle', 0.7); geyser(x, z); sfx('boom'); G.shake = Math.max(G.shake, 0.3);
          // furious: it pulls harder, and four more spouts go up in a ring round the first
          if (f.furious) for (let i = 0; i < 4; i++) { const a = 0.6 + i * Math.PI / 2; strike({ x: clamp(x + Math.cos(a) * 3.3, G.minX + 0.6, G.maxX - 0.6), z: clamp(z + Math.sin(a) * 2.1, G.world.zMin + 0.3, G.world.zMax - 0.3), r: 1.3, delay: 0.75, dmg: D.dmg * 0.9, hurts: 'player', kind: 'geyser', color: 0x35a8ff }); }
          for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.hypot(e.x - x, e.z - z) < 1.9 + e.radius && e.y < 1.2) damage(e, D.dmg * 1.3, Math.sign(e.x - x) || 1, { down: true, knock: 4, launch: 10 });
        }
      } else if (m.t > 0.7) done();
      break;
    }
    case 'tripledive': {
      // angry Evil Shark: three bombing passes in a row, back and forth, before it lands
      const cx = G.arena ? G.arena.cx : G.camX;
      f.pose = 'air'; f.vy = 0;
      if (m.ph === 0) { f.y = Math.min(2.9, f.y + dt * 8); if (f.y >= 2.9) { next('air', 1); m.dir = f.x > cx ? -1 : 1; m.drop = 0.1; m.pass = 0; f.face = m.dir; } }
      else if (m.ph === 1) {
        f.y = 2.9 + Math.sin(m.t * 6) * 0.15; f.vx = m.dir * 11;
        if (t) f.vz = clamp((t.z - f.z) * 2.5, -4, 4);
        m.drop -= dt;
        if (m.drop <= 0) {
          m.drop = 0.27; sfx('shoot'); strike({ x: f.x + m.dir * 1.2, z: f.z, r: 1.3, delay: 0.75, dmg: D.dmg, hurts: 'player', kind: D.flyDrop || 'bomb', from: [f.x, f.y, f.z] });
          // furious: twice the load, the second lot thrown out to one side then the other
          if (f.furious) { m.alt = -(m.alt || 1); strike({ x: f.x + m.dir * 1.2, z: clamp(f.z + m.alt * 2.3, G.world.zMin + 0.2, G.world.zMax - 0.2), r: 1.3, delay: 0.9, dmg: D.dmg, hurts: 'player', kind: D.flyDrop || 'bomb', from: [f.x, f.y, f.z] }); }
        }
        if ((f.x - (cx + m.dir * (VIEW - 0.8))) * m.dir > 0 || m.t > 1.8) {
          if (++m.pass >= 3) next('air', 1);
          else { m.dir = -m.dir; f.face = m.dir; m.t = 0; m.drop = 0.3; flash(f.x, f.y + 1, f.z, 0xffd23f, 2.4, { life: 0.15 }); sfx('swing'); }
        }
      } else { f.y = Math.max(0, f.y - dt * 10); if (f.y <= 0) { dust(f.x, f.z, 6); G.shake = Math.max(G.shake, 0.2); f.landT = 0.25; done(); } }
      break;
    }
    case 'flamespin': {
      // angry Croc Bot: plants its feet and turns twice on the spot with the flamethrower running. Get outside the ring.
      const R = 4.4;
      if (m.ph === 0) {
        f.pose = 'aim'; f.telegraph = true;
        if (!f.mark) { f.mark = new THREE.Mesh(PLANE, warnMat(0xff2a2a, false)); f.mark.rotation.x = -Math.PI / 2; f.mark.scale.set(R * 2, R * 1.5, 1); scene.add(f.mark); }
        f.mark.position.set(f.x, 0.05, f.z); f.mark.material.uniforms.p.value = clamp(m.t / 0.85, 0, 1); f.mark.material.uniforms.t.value = G.time;
        if (m.t > 0.85) { scene.remove(f.mark); f.mark = null; next('special', 1); m.tick = 0; m.a0 = f.face > 0 ? 0 : Math.PI; sfx('super'); }
      } else if (m.ph === 1) {
        const a = m.a0 + (m.t / 2.2) * Math.PI * 4, dx = Math.cos(a), dz = -Math.sin(a);
        f.yaw = a; f.spinYaw = true;
        if (f.furious && t) { const ex = t.x - f.x, ez = t.z - f.z, d = Math.hypot(ex, ez) || 1; f.vx = (ex / d) * 1.9; f.vz = (ez / d) * 1.9; }      // furious: it walks after you while it turns
        m.tick -= dt;
        if (m.tick <= 0) {
          m.tick = 0.05;
          shoot({ x: f.x + dx * 0.9 * S, y: f.y + 1.8 * S, z: f.z + dz * 0.6 * S, vx: dx * rand(8.5, 10), vy: rand(-6.5, -5), vz: dz * rand(5.5, 6.5), team: 'enemy', dmg: D.dmg * 0.3, color: Math.random() < 0.5 ? 0xff7a1a : 0xffd23f, size: [rand(0.35, 0.6)], ball: true, life: 0.42, knock: 3 });
        }
        G.shake = Math.max(G.shake, 0.06);
        if (m.t > 2.2) { f.spinYaw = false; f.yaw = undefined; aim(); next('hurt', 0.9); m.armored = false; steam(f.x, f.y + 2.2 * S, f.z, 6); }       // overheated: open for a moment
      } else if (m.t > 0.9) done();
      break;
    }
    case 'lastmissiles': {
      // angry Evil Shark in the finale: points, and the wrecked robot coughs out a few last missiles
      const F = G.finale, ok = F && !F.gone;
      if (m.ph === 0) { aim(); f.pose = 'taunt'; f.telegraph = true; if (m.t > 0.6) { next('taunt', 1); m.fired = 0; if (ok) { F.R.jaw = 1; F.R.heat = 1; } sfx('roar'); } }
      else {
        const shots = f.furious ? 7 : 4;                                 // furious: nearly twice as many
        if (ok && m.fired < shots && m.t >= 0.2 + m.fired * 0.32 && t) { m.fired++; robotMissile(clamp(t.x + rand(-2.4, 2.4), F.cx - VIEW, F.cx + VIEW), clamp(t.z + rand(-1.6, 1.6), -3.2, 3.4), m.fired % 2 ? 'mouth' : 'podA', 1.2); }
        if (m.t > 0.2 + shots * 0.32 + 0.6 || !ok) { if (ok) { F.R.jaw = 0.45; F.R.heat = 0; } done(); }
      }
      break;
    }
    case 'leapslam':
      // angry Robot Gorilla: a leap right across the arena, and a shockwave each way from where it lands. Leave the ring, then jump.
      if (m.ph === 0) {
        aim(); f.pose = 'crouch'; f.telegraph = true;
        if (!m.to && m.t > 0.35 && t) { m.to = [clamp(t.x, G.minX + 1, G.maxX - 1), clamp(t.z, G.world.zMin + 0.4, G.world.zMax - 0.4)]; strike({ x: m.to[0], z: m.to[1], r: 2.3, delay: 1.1, dmg: D.dmg * 1.3, hurts: 'player', kind: 'slam' }); }
        if (m.t > 0.7 && m.to) { m.from = [f.x, f.z]; next('air', 0.75); sfx('jump'); dust(f.x, f.z, 8); }
      } else if (m.ph === 1) {
        const k = clamp(m.t / 0.75, 0, 1);
        f.x = lerp(m.from[0], m.to[0], k); f.z = lerp(m.from[1], m.to[1], k); f.y = Math.sin(k * Math.PI) * 4.6 + 0.01; f.vy = 0;
        if (k >= 1) {
          f.y = 0; G.shake = Math.max(G.shake, 0.7); dust(f.x, f.z, 14);
          shockwave(f.x, 1, D.dmg, f.team); shockwave(f.x, -1, D.dmg, f.team);
          if (f.furious && (m.leaps = (m.leaps || 0) + 1) < 3) { m.ph = 0; m.t = 0.2; m.to = null; f.st = 0; f.pose = 'crouch'; }      // furious: three leaps, one after another
          else next('crouch', 0.7);
        }
      } else if (m.t > 0.7) done();
      break;
    case 'carpet':
      // angry Tri Bomb: both guns empty into the sky and a row of bombs comes down across the whole street, with gaps to stand in
      if (m.ph === 0) { aim(); f.pose = 'aim'; f.telegraph = true; if (m.t > 0.6) {
        next('super', 0.4); m.fired = 0; m.list = [];
        const cx = G.arena ? G.arena.cx : f.x, dir = Math.random() < 0.5 ? 1 : -1;
        for (let i = 0; i < 6; i++) for (const z of i % 2 ? [0.2] : [-2.2, 2.6]) m.list.push([cx + dir * (-5.25 + i * 2.1), z]);
        // furious: a second row right behind the first, landing where the gaps were
        if (f.furious) for (let i = 0; i < 6; i++) for (const z of i % 2 ? [-2.2, 2.6] : [0.2]) m.list.push([cx + dir * (-5.25 + i * 2.1), z, 0.5]);
      } }
      else if (m.ph === 1) {
        if (m.fired < m.list.length && m.t >= m.fired * 0.13) {
          const [x, z, late = 0] = m.list[m.fired], side = m.fired++ % 2 ? -0.4 : 0.4, gx = f.x + f.face * 1.3 * S, gy = f.y + 2.4 * S;
          f.st = 0; sfx('shoot'); G.shake = Math.max(G.shake, 0.1);
          flash(gx, gy, f.z + side, 0xffaa22, 1.5, { life: 0.1 }); if (m.fired % 3 === 0) steam(gx, gy, f.z + side, 2);
          strike({ x, z, r: 1.4, delay: 1.3 + late, dmg: D.dmg, hurts: 'player', kind: 'bomb', from: [gx, gy, f.z + side] });
        }
        if (m.fired >= m.list.length && m.t > m.list.length * 0.13 + 0.9) done();
      }
      break;
    case 'tailsweep':
      // a croc bot's tail: a full spin that hits all the way round. Back off, or jump it.
      if (m.ph === 0) { aim(); f.pose = 'crouch'; f.telegraph = true; f.rollCd = G.time + 6; if (m.t > 0.5) { next('tailspin', 0.36); sfx('swing'); } }
      else if (m.ph === 1) {
        if (!m.did && m.t > 0.12) {
          m.did = true;
          groundRing(f.x, f.z, 0x7dff6b, 4.6, 0.3); flash(f.x, f.y + 0.6, f.z, 0xd8ffe0, 4.4, { tex: 'ring', life: 0.2, grow: 0.3 });
          for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.hypot(e.x - f.x, e.z - f.z) < 2.1 * S + e.radius && e.y < 0.7) damage(e, D.dmg, Math.sign(e.x - f.x) || 1, { down: true, knock: 6 });
        }
        if (m.t > 0.36) next('crouch', 0.5);
      } else if (m.t > 0.5) done();
      break;
    case 'leap':
      // a croc bot's leaping bite: it crouches, a ring marks where it will land, then it pounces. Move when it crouches.
      if (m.ph === 0) {
        aim(); f.pose = 'crouch'; f.telegraph = true;
        if (!m.to && m.t > 0.25 && t) m.to = [clamp(t.x, G.minX + 0.5, G.maxX - 0.5), t.z];        // where the target was a moment into the crouch
        if (m.to) {
          if (!f.mark) { f.mark = new THREE.Mesh(PLANE, warnMat(0xff2a2a, false)); f.mark.rotation.x = -Math.PI / 2; f.mark.scale.setScalar(2.7); scene.add(f.mark); }
          f.mark.position.set(m.to[0], 0.05, m.to[1]); f.mark.material.uniforms.p.value = clamp((m.t - 0.25) / 0.95, 0, 1); f.mark.material.uniforms.t.value = G.time;
        }
        if (m.t > 0.7 && m.to) { m.from = [f.x, f.z]; next('pounce', 0.5); sfx('jump'); }
      } else if (m.ph === 1) {
        const k = clamp(m.t / 0.5, 0, 1);
        f.x = lerp(m.from[0], m.to[0], k); f.z = lerp(m.from[1], m.to[1], k); f.y = Math.sin(k * Math.PI) * 2.3 + 0.01; f.vy = 0;
        f.face = m.to[0] >= m.from[0] ? 1 : -1;
        if (f.mark) { f.mark.material.uniforms.p.value = clamp((0.45 + m.t) / 0.95, 0, 1); f.mark.material.uniforms.t.value = G.time; }
        if (k >= 1) {
          f.y = 0; if (f.mark) { scene.remove(f.mark); f.mark = null; }
          next('crouch', 0.6); sfx('boom'); G.shake = Math.max(G.shake, 0.2); dust(f.x, f.z, 8); groundRing(f.x, f.z, 0xffffff, 3.2, 0.3);
          flash(f.x + f.face * 0.6, 1.0, f.z, 0xffffff, 1.8, { life: 0.14 });
          for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.hypot(e.x - f.x, e.z - f.z) < 1.35 + e.radius && e.y < 1.2) damage(e, D.dmg * 1.3, Math.sign(e.x - f.x) || f.face, { down: true, knock: 6 });
        }
      } else if (m.t > 0.6) done();
      break;
    case 'finrang': {
      // a shark bot's fin, thrown like a boomerang: it hits on the way out and again on the way back
      const reach = 6.5, fly = 1.35;
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; if (m.t > 0.5) { next('atk1', 3); sfx('swing'); } }
      else if (m.ph === 1) {
        if (!f.prop) {
          f.prop = new THREE.Group();
          for (const a of [0, 2.2]) { const fin = P(0.01, 0.26, 0.85, 0xe0a81c, 0, 0, 0, 4); fin.scale.z = 0.22; fin.rotation.x = Math.PI / 2; const arm = new THREE.Group(); arm.add(fin); fin.position.z = 0.38; arm.rotation.y = a; f.prop.add(arm); }
          f.prop.add(Ball(0.12, 0xf2f2f2));
          scene.add(f.prop);
        }
        const k = clamp(m.t / fly, 0, 1), u = Math.sin(k * Math.PI) * reach, x = f.x + f.face * (0.8 + u), y = f.y + 1.05 * S, z = f.z + Math.sin(k * Math.PI * 2) * 0.5;
        f.prop.position.set(x, y, z); f.prop.rotation.y = G.time * 26;
        if (Math.random() < 0.5) flash(x, y, z, 0xffe9a0, 0.6, { tex: 'arc', life: 0.1 });
        if (k > 0.5 && !m.back) { m.back = true; m.hit.clear(); }                                 // turning for home: it can hit the same hero again
        for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && !m.hit.has(e) && Math.abs(e.x - x) < 0.55 + e.radius && Math.abs(e.z - z) < 0.75 && Math.abs(e.y + 1.0 - y) < 1.2) { m.hit.add(e); damage(e, D.dmg * 0.9, k < 0.5 ? f.face : -f.face, { knock: 3 }); }
        if (k >= 1) { scene.remove(f.prop); f.prop = null; sfx('pick'); next('idle', 0.4); }
      } else if (m.t > 0.4) done();
      break;
    }
    case 'lasersweep': {
      // a shark bot drags its laser along the ground, right across the street. It cannot be sidestepped: jump it.
      const far = 8.5, speed = 7.5, z0 = G.world.zMin - 0.4, z1 = G.world.zMax + 0.5;
      if (m.ph === 0) { if (!m.aimed) { m.aimed = true; aim(); m.dir = f.face; f.kegCd = G.time + 7; } }
      f.pose = 'windup';
      if (m.ph < 2) {
        const tt = m.ph === 0 ? 0 : m.t, lx = f.x + m.dir * (1.2 + tt * speed);
        if (!f.prop) {
          f.prop = new THREE.Group();
          f.prop.add(B(0.14, 0.08, z1 - z0, 0xff2a2a, 0, 0.1, (z0 + z1) / 2, true), B(0.4, 0.03, z1 - z0, 0xff8a6a, 0, 0.05, (z0 + z1) / 2, true), B(0.05, 0.05, 1, 0xff2a2a, 0, 0, 0, true));
          scene.add(f.prop);
        }
        f.prop.position.set(lx, 0, 0);
        // the beam from its wrist down to the line
        const beam = f.prop.children[2], wx = f.x + m.dir * 0.8 * S - lx, wy = f.y + 1.2 * S, len = Math.hypot(wx, wy);
        beam.position.set(wx / 2, wy / 2, f.z); beam.scale.set(len, 0.07, 0.07); beam.rotation.z = Math.atan2(wy, wx);
        const live = m.ph === 1;
        f.prop.children[0].visible = live || Math.floor(G.time * 12) % 2 === 0; f.prop.children[1].visible = live;       // blinks as a warning, then burns
        if (live) {
          if (Math.random() < 0.7) part(lx, 0.1, rand(z0, z1), Math.random() < 0.5 ? 0xff8a1a : 0xffe14a, rand(-1, 1), rand(1, 4), rand(-1, 1), 0.06, 0.3, true);
          for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && !m.hit.has(e) && Math.abs(e.x - lx) < 0.4 && e.y < 0.5) { m.hit.add(e); damage(e, D.dmg * 1.1, m.dir, { knock: 3, stun: 0.4 }); }
          if (m.t * speed > far) { scene.remove(f.prop); f.prop = null; next('idle', 0.5); }
        } else { f.telegraph = true; if (m.t > 0.75) { next('windup', 2); sfx('laser'); } }
      } else if (m.t > 0.5) done();
      break;
    }
    case 'grab': {
      // a crab's grab: claws wide, then a snap that holds the hero until they mash free
      const p = t && t.isPlayer ? t : G.player;
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; if (m.t > 0.5) {
        next('atk1', 0.3); sfx('swing');
        const ex = (p.x - f.x) * f.face;
        if (isTarget(p) && p.state !== 'held' && p.state !== 'down' && !(p.invuln > 0) && ex > -0.2 && ex < 1.9 * S && Math.abs(p.z - f.z) < 0.8 && p.y < 0.6 && (p.grabCd || 0) < G.time) {
          setState(p, 'held'); p.hold = { kind: 'grab', by: f, t: 1.5, tick: 0.35 }; m.got = true; sfx('hit');
          banner('GRABBED!', 'mash a button', 1.2);
        }
      } }
      else if (m.ph === 1) {
        if (m.got) { f.pose = 'hold'; if (p.state !== 'held' || !p.hold || p.hold.by !== f) next('hurt', 0.7); }      // the hero broke free: the crab reels
        else if (m.t > 0.5) done();
      } else if (m.t > 0.7) done();
      break;
    }
    case 'burrow':
      // digs under the sand, tunnels to the target and bursts up beneath them. Keep moving while the sand ripples.
      if (m.ph === 0) {
        f.burrowed = true; f.pose = 'crouch'; f.sink = clamp(m.t / 0.5, 0, 1) * 2.3 * S; if (m.t > 0.15) f.invuln = 0.2;
        if (Math.random() < 0.7) dust(f.x + rand(-0.5, 0.5), f.z + rand(-0.3, 0.3), 1);
        if (m.t > 0.5) { next('crouch', 1); f.hidden = true; }
      } else if (m.ph === 1) {
        f.invuln = 0.2; f.hidden = true;
        if (m.t < 1.25 && t) {
          const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 1, step = Math.min(6.5 * dt, d);
          f.x = clamp(f.x + (dx / d) * step, G.minX + 0.5, G.maxX - 0.5); f.z = clamp(f.z + (dz / d) * step, G.world.zMin, G.world.zMax);
        }
        if (!f.mark) { f.mark = new THREE.Mesh(PLANE, warnMat(0xff2a2a, false)); f.mark.rotation.x = -Math.PI / 2; f.mark.scale.setScalar(2.6); scene.add(f.mark); }
        f.mark.position.set(f.x, 0.05, f.z); f.mark.material.uniforms.p.value = clamp(m.t / 1.7, 0, 1); f.mark.material.uniforms.t.value = G.time;
        if (Math.random() < 0.6) part(f.x + rand(-0.6, 0.6), 0.05, f.z + rand(-0.4, 0.4), 0xe3c88a, rand(-1, 1), rand(1.5, 3.5), rand(-0.5, 0.5), rand(0.08, 0.16), 0.4);
        if (m.t > 1.7) {
          scene.remove(f.mark); f.mark = null; f.hidden = false; f.sink = 0; f.burrowed = false; f.y = 0.01; f.vy = 7.5;
          next('atk1', 0.4); sfx('boom'); G.shake = Math.max(G.shake, 0.2);
          groundRing(f.x, f.z, 0xe3c88a, 3.4, 0.4); dust(f.x, f.z, 10);
          for (let i = 0; i < 12; i++) part(f.x + rand(-0.6, 0.6), 0.2, f.z + rand(-0.4, 0.4), pick([0xe3c88a, 0xc9a45c, 0xf2e0a8]), rand(-4, 4), rand(4, 9), rand(-3, 3), rand(0.1, 0.22), 0.8);
          for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.hypot(e.x - f.x, e.z - f.z) < 1.3 + e.radius && e.y < 1.0) damage(e, D.dmg * 1.3, Math.sign(e.x - f.x) || 1, { down: true, knock: 4, launch: 9 });
        }
      } else if (m.t > 0.8) done();
      break;
    case 'bigbubble':
      // a big slow bubble that carries the hero up into the air. Pop it with a hit before it arrives.
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; if (m.t > 0.6) {
        next('atk1', 0.4); sfx('special');
        shoot({ x: f.x + f.face * 1.0, y: f.y + 1.0, z: f.z, vx: f.face * 3.2, team: 'enemy', dmg: 4, r: 0.6, life: 4.5, color: 0xbfe9ff, trap: true, pop: true, splash: true,
          build: () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 8), new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.42, depthWrite: false })), Ball(0.1, 0xffffff, -0.25, 0.3, 0.42, true), Ball(0.05, 0xffffff, -0.05, 0.45, 0.42, true)); return g; } });
      } }
      else if (m.t > 0.6) { done(); f.cd += 0.5; }
      break;
    case 'jet': {
      // a hard jet of water straight along the crab's lane; the strip shows where
      const len = 9;
      if (m.ph === 0) {
        if (!m.aimed) { m.aimed = true; aim(); }
        f.pose = 'windup'; f.telegraph = true;
        if (!f.mark) { f.mark = new THREE.Mesh(PLANE, warnMat(0xff2a2a, true)); f.mark.rotation.x = -Math.PI / 2; f.mark.rotation.z = Math.PI / 2; f.mark.scale.set(1.2, len, 1); scene.add(f.mark); }
        f.mark.position.set(f.x + f.face * (0.7 + len / 2), 0.05, f.z); f.mark.material.uniforms.p.value = clamp(m.t / 0.85, 0, 1); f.mark.material.uniforms.t.value = G.time;
        if (m.t > 0.85) {
          scene.remove(f.mark); f.mark = null; next('atk1', 0.4); sfx('laser'); f.kx = -f.face * 3;
          const cx = f.x + f.face * (0.7 + len / 2), y = f.y + 0.95;
          fx(B(len, 0.5, 0.5, 0xbfe9ff, cx, y, f.z, true), 0.16); fx(B(len, 0.24, 0.24, 0xffffff, cx, y, f.z, true), 0.2);
          for (let i = 0; i < 9; i++) splash(f.x + f.face * (1 + i), 0.3, f.z + rand(-0.3, 0.3), 3);
          for (const e of G.fighters) { const ex = (e.x - f.x) * f.face; if (e.team !== f.team && isTarget(e) && ex > 0.3 && ex < len + 0.7 && Math.abs(e.z - f.z) < 0.7 && e.y < 1.3) damage(e, D.dmg * 1.3, f.face, { down: true, knock: 7 }); }
        }
      } else if (m.t > 0.7) done();
      break;
    }
    case 'lunge':
      // a pirate's lunge: a quick step back, then a fast stab that carries them well forward
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; f.vx = -f.face * 1.2; if (m.t > 0.42) { next('lunge', 0.24); sfx('swing'); } }
      else if (m.ph === 1) {
        f.vx = f.face * 13;
        if (Math.random() < 0.6) flash(f.x + f.face * 0.9, f.y + 1.25, f.z, 0xffffff, 0.9, { tex: 'arc', life: 0.1, rot: -1.57 * f.face, flip: f.face });
        for (const e of G.fighters) { const ex = (e.x - f.x) * f.face; if (e.team !== f.team && isTarget(e) && !m.hit.has(e) && ex > -0.3 && ex < 1.6 + e.radius && Math.abs(e.z - f.z) < 0.7 && Math.abs(e.y - f.y) < 1.4) { m.hit.add(e); damage(e, D.dmg * 1.1, f.face, { knock: 6 }); } }
        if (m.t > 0.24) next('crouch', 0.5);
      } else if (m.t > 0.5) done();                                         // over-reached: open for a moment
      break;
    case 'rollbomb':
      // rolls a lit bomb along the deck. Hit it and it rolls back the way it came.
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true;
        if (t) { f.vz = clamp(t.z - f.z, -1, 1) * 2.4; if (Math.abs(t.x - f.x) < 3.2) f.vx = -f.face * 3.2; }      // backs off and lines up first
        if (m.t > 0.55) {
        next('atk1', 0.4);
        shoot({ x: f.x + f.face * 0.8, y: 0.32, z: f.z, vx: f.face * 5.5, team: 'enemy', dmg: 13, r: 0.36, life: 2.6, bomb: true, hurtsAll: true, explode: 1.8, color: 0xff8822, trail: 0xffaa22, spin: true,
          build: () => { const g = new THREE.Group(); g.add(Ball(0.3, 0x151515), B(0.07, 0.2, 0.07, 0x8a6a3a, 0, 0.32, 0), Ball(0.09, 0xffc84a, 0, 0.44, 0, true)); return g; } });
        sfx('swing');
      } }
      else if (m.t > 0.45) done();
      break;
    case 'blunder': {
      // a short, wide blast up close: get out of the cone, or behind it
      const reach = 2.9;
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; f.rollCd = G.time + 3.5; if (m.t > 0.55) {
        next('atk1', 0.3); f.kx = -f.face * 5; sfx('boom'); G.shake = Math.max(G.shake, 0.15);
        const x = f.x + f.face * 0.9 * S, y = f.y + 1.2 * S;
        flash(x, y, f.z, 0xffd27a, 2.4, { life: 0.12 }); flash(x + f.face * 0.5, y, f.z, 0xffffff, 1.4, { tex: 'soft', life: 0.1 });
        for (let i = 0; i < 9; i++) part(x, y, f.z, 0xffe9a0, f.face * rand(9, 14), rand(-1.5, 1.5), rand(-4, 4), 0.07, 0.22, true, 0);
        for (let i = 0; i < 4; i++) flash(x + f.face * rand(0.2, 1.4), y + rand(-0.2, 0.3), f.z + rand(-0.4, 0.4), 0xd8d8d8, rand(0.5, 0.9), { tex: 'soft', solid: true, life: rand(0.4, 0.7), grow: 1.6, op: 0.5, vy: 0.6 });
        for (const e of G.fighters) { const ex = (e.x - f.x) * f.face; if (e.team !== f.team && isTarget(e) && ex > 0 && ex < reach + e.radius && Math.abs(e.z - f.z) < 0.5 + ex * 0.4 && Math.abs(e.y - f.y) < 1.6) damage(e, D.dmg * (ex < 1.6 ? 1.4 : 1.0), f.face, { down: true, knock: 7 }); }
      } }
      else if (m.t > 0.9) done();                                           // reloading
      break;
    }
    case 'keg':
      // lobs a powder keg at where you are standing; the ring shows where it lands, and it hurts pirates too
      if (m.ph === 0) { aim(); f.pose = 'toss'; f.telegraph = true; f.kegCd = G.time + 7; if (m.t > 0.5 && t) {
        next('atk1', 0.4); sfx('swing');
        strike({ x: clamp(t.x, G.minX + 1, G.maxX - 1), z: t.z, r: 1.7, delay: 1.15, dmg: 12, kind: 'keg', from: [f.x, f.y + 2.0 * S, f.z], arc: 3 });
      } }
      else if (m.t > 0.6) { done(); f.cd += 0.5; }
      break;
    case 'spread':
      // three bolts in a fan: stand between the lines
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; if (m.t > 0.5) { next('atk1', 0.3); for (const vz of [-2.4, 0, 2.4]) enemyShoot(f, D.ranged, D.dmg * 0.6, vz); } }
      else if (m.t > 0.55) done();
      break;
    case 'charged':
      // gathers a big, slow shot that knocks you down. Hit it while it charges.
      if (m.ph === 0) {
        aim(); f.pose = 'windup'; f.telegraph = true;
        const x = f.x + f.face * 0.95 * S, y = f.y + 1.2 * S;
        flash(x, y, f.z, 0xffaa00, 0.3 + m.t * 0.9, { tex: 'soft', life: 0.07 });
        if (Math.random() < 0.5) { const a = rand(0, 6.3); part(x + Math.cos(a) * 0.9, y + Math.sin(a) * 0.9, f.z, 0xffd27a, -Math.cos(a) * 4, -Math.sin(a) * 4, 0, 0.06, 0.2, true, 0); }
        if (m.t > 1.1) { next('atk1', 0.3); const sh = enemyShoot(f, 'bigbolt', D.dmg * 1.8); sh.r = 0.55; sfx('boom'); f.kx = -f.face * 3; }
      } else if (m.t > 0.7) { done(); f.cd += 0.6; }
      break;
    case 'burst':
      // three shots in a row, then a pause to close in on
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; if (m.t > 0.5) { next('atk1', 0.2); m.n = 0; } }
      else if (m.ph === 1) {
        if (m.n < 3 && m.t > m.n * 0.2) { m.n++; f.st = 0; enemyShoot(f, D.ranged, D.dmg * 0.55); }
        if (m.t > 0.7) next('idle', 0.4);
      } else if (m.t > 0.4) { done(); f.cd += 0.8; }                    // a longer breather after a burst
      break;
    case 'deathroll': {
      // Hard only: a low lunge with the jaws open. If it catches you it rolls you over and over until you mash free.
      const p = t && t.isPlayer ? t : G.player;
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; f.kegCd = G.time + 7; if (m.t > 0.55) { next('pounce', 0.3); sfx('swing'); } }
      else if (m.ph === 1) {
        f.vx = f.face * 11;
        const ex = (p.x - f.x) * f.face;
        if (isTarget(p) && p.state !== 'held' && p.state !== 'down' && !(p.invuln > 0) && ex > -0.3 && ex < 1.7 * S && Math.abs(p.z - f.z) < 0.75 && p.y < 0.6 && (p.grabCd || 0) < G.time) {
          setState(p, 'held'); p.hold = { kind: 'grab', move: 'deathroll', by: f, t: 2.0, tick: 0.3, dmg: 3, roll: true }; m.got = true; sfx('hit');
          banner('DEATH ROLL!', 'mash a button', 1.2);
          next('deathroll', 1); m.a0 = f.face > 0 ? 0 : Math.PI;
        } else if (m.t > 0.3) next('crouch', 0.6);                       // missed: flat on its belly for a moment
      } else if (m.ph === 2) {
        if (m.got) {
          f.yaw = m.a0 + m.t * 11; f.spinYaw = true;
          if (Math.random() < 0.8) dust(f.x + rand(-1, 1), f.z + rand(-0.6, 0.6), 1);
          G.shake = Math.max(G.shake, 0.08);
          if (p.state !== 'held' || !p.hold || p.hold.by !== f) { f.spinYaw = false; f.yaw = undefined; next('hurt', 0.9); }
        } else if (m.t > 0.6) done();
      } else if (m.t > 0.9) done();
      break;
    }
    case 'roaddive':
      // Hard only: dives under the road with only its fin showing, runs you down, then goes quiet and bursts up beneath you
      if (m.ph === 0) {
        f.burrowed = true; f.pose = 'crouch'; f.kegCd = G.time + 9; f.sink = clamp(m.t / 0.45, 0, 1) * 2.6 * S; if (m.t > 0.15) f.invuln = 0.2;
        if (Math.random() < 0.7) dust(f.x + rand(-0.5, 0.5), f.z + rand(-0.3, 0.3), 1);
        if (m.t > 0.45) { next('crouch', 1); f.hidden = true; m.hits = new Map(); sfx('splash'); }
      } else if (m.ph === 1) {
        f.invuln = 0.2; f.hidden = true;
        if (!f.prop) { f.prop = new THREE.Group(); const fin = P(0.0, 0.42, 1.0, 0x5a6a7a, 0, 0.5, 0, 4); fin.scale.z = 0.16; f.prop.add(fin, B(0.5, 0.06, 0.1, 0x35e0ff, 0.1, 0.1, 0, true)); scene.add(f.prop); }
        if (t) {
          const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 1, step = Math.min(7.2 * dt, d);
          f.x = clamp(f.x + (dx / d) * step, G.minX + 0.5, G.maxX - 0.5); f.z = clamp(f.z + (dz / d) * step, G.world.zMin, G.world.zMax);
          if (Math.abs(dx) > 0.2) f.face = dx > 0 ? 1 : -1;
        }
        f.prop.position.set(f.x, 0, f.z); f.prop.rotation.y = f.face > 0 ? 0 : Math.PI;
        if (Math.random() < 0.8) part(f.x - f.face * 0.4, 0.1, f.z + rand(-0.2, 0.2), Math.random() < 0.5 ? 0xffe14a : 0x9aa0aa, -f.face * rand(1, 4), rand(1.5, 4), rand(-1.5, 1.5), 0.07, 0.3, true);
        for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.hypot(e.x - f.x, e.z - f.z) < 0.6 + e.radius && e.y < 0.9 && (m.hits.get(e) || 0) < G.time) { m.hits.set(e, G.time + 0.7); damage(e, D.dmg * 0.5, f.face, { knock: 3 }); }
        if (m.t > 1.6) { scene.remove(f.prop); f.prop = null; next('crouch', 1); }
      } else if (m.ph === 2) {
        f.invuln = 0.2; f.hidden = true;
        if (!f.mark) { f.mark = new THREE.Mesh(PLANE, warnMat(0xff2a2a, false)); f.mark.rotation.x = -Math.PI / 2; f.mark.scale.setScalar(3.0); scene.add(f.mark); }
        f.mark.position.set(f.x, 0.05, f.z); f.mark.material.uniforms.p.value = clamp(m.t / 0.5, 0, 1); f.mark.material.uniforms.t.value = G.time;
        if (m.t > 0.5) {
          scene.remove(f.mark); f.mark = null; f.hidden = false; f.sink = 0; f.burrowed = false; f.y = 0.01; f.vy = 9;
          next('atk1', 0.4); sfx('boom'); G.shake = Math.max(G.shake, 0.25);
          groundRing(f.x, f.z, 0x9aa0aa, 3.8, 0.4); dust(f.x, f.z, 10); decal(f.x, f.z, 2.2, 5);
          for (let i = 0; i < 12; i++) part(f.x + rand(-0.6, 0.6), 0.2, f.z + rand(-0.4, 0.4), pick([0x4a4a55, 0x6a6a75, 0x2a2a30]), rand(-4, 4), rand(4, 9), rand(-3, 3), rand(0.1, 0.22), 0.8);
          for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.hypot(e.x - f.x, e.z - f.z) < 1.5 + e.radius && e.y < 1.0) damage(e, D.dmg * 1.5, Math.sign(e.x - f.x) || 1, { down: true, knock: 4, launch: 10 });
        }
      } else if (m.t > 0.9) done();
      break;
    case 'shellspin':
      // Hard only: pulls into its shell and slides about the beach like a puck, bouncing off the edges, then pops out dizzy
      if (m.ph === 0) {
        aim(); f.pose = 'shell'; f.telegraph = true; f.kegCd = G.time + 8;
        if (Math.random() < 0.6) dust(f.x + rand(-0.5, 0.5), f.z + rand(-0.3, 0.3), 1);
        if (m.t > 0.6) {
          next('shell', 1); m.armored = true; m.hits = new Map(); m.tick = 0; sfx('launch');
          const ex = t ? t.x - f.x : f.face, ez = t ? t.z - f.z : 0, d = Math.hypot(ex, ez) || 1;
          m.dx = ex / d; m.dz = ez / d;
          if (Math.abs(m.dz) < 0.35) { m.dz = (m.dz < 0 ? -1 : 1) * 0.35; const k = Math.hypot(m.dx, m.dz); m.dx /= k; m.dz /= k; }      // never dead straight: it has to come off an edge
        }
      } else if (m.ph === 1) {
        const lo = G.world.zMin + 0.3, hi = G.world.zMax - 0.3, x0 = G.minX + 0.7, x1 = G.maxX - 0.7;
        let hitEdge = false;
        if (f.z <= lo && m.dz < 0 || f.z >= hi && m.dz > 0) { m.dz = -m.dz; hitEdge = true; }
        if (f.x <= x0 && m.dx < 0 || f.x >= x1 && m.dx > 0) { m.dx = -m.dx; hitEdge = true; }
        if (hitEdge) { flash(f.x, 0.4, f.z, 0xffffff, 1.6, { life: 0.12 }); dust(f.x, f.z, 4); sfx('thunk'); }
        f.vx = m.dx * 8.2; f.vz = m.dz * 8.2;
        f.yaw = m.t * 24; f.spinYaw = true;
        if ((m.tick -= dt) <= 0) { m.tick = 0.1; dust(f.x, f.z, 1); flash(f.x, 0.35, f.z, 0xffffff, 2.6 * S, { tex: 'ring', life: 0.12, grow: 0.2 }); }
        for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.hypot(e.x - f.x, e.z - f.z) < 1.0 * S + e.radius && e.y < 0.8 && (m.hits.get(e) || 0) < G.time) { m.hits.set(e, G.time + 0.7); damage(e, D.dmg * 1.1, Math.sign(m.dx) || 1, { down: true, knock: 7 }); }
        if (m.t > 2.3) { f.spinYaw = false; f.yaw = undefined; aim(); next('hurt', 1.0); m.armored = false; }
      } else {
        if (Math.random() < 0.3) flash(f.x + rand(-0.4, 0.4), f.y + 1.9 * S, f.z, 0xffe14a, 0.3, { life: 0.12 });
        if (m.t > 1.0) done();
      }
      break;
    case 'bubblewall':
      // Hard only: a row of bubbles right across the beach, drifting toward you, with one gap in it (two bubbles wide)
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; f.kegCd = G.time + 8; G.wallCd = G.time + 3.5; if (m.t > 0.7) {
        next('atk1', 0.4); sfx('special'); sfx('bubble');
        const zs = []; for (let z = G.world.zMin + 0.45; z < G.world.zMax - 0.2; z += 1.12) zs.push(z);
        // the gap is never right where the target is standing
        let gap = Math.floor(rand(0, zs.length - 1));
        if (t && Math.abs(zs[gap] + 0.56 - t.z) < 1.3) gap = (gap + 3) % (zs.length - 1);
        zs.forEach((z, i) => { if (i !== gap && i !== gap + 1) shoot({ x: f.x + f.face * 1.1, y: 0.75, z, vx: f.face * 3.6, team: 'enemy', dmg: D.dmg * 0.9, r: 0.42, rz: 0.2, life: 3.6, color: 0xbfe9ff, pop: true, splash: true, knock: 4,
          build: () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 7), new THREE.MeshBasicMaterial({ color: 0x6fc8ff, transparent: true, opacity: 0.62, depthWrite: false })), Ball(0.11, 0xffffff, -0.2, 0.22, 0.32, true), Ball(0.05, 0xffffff, -0.02, 0.36, 0.3, true)); return g; } }); });
      } }
      else if (m.t > 0.8) { done(); f.cd += 0.6; }
      break;
    case 'whirl':
      // Hard only: spins across the deck with both blades out, turning after you as it goes, then stands there dizzy
      if (m.ph === 0) { aim(); f.pose = 'crouch'; f.telegraph = true; f.kegCd = G.time + 7; if (m.t > 0.55) { next('whirl', 1); m.armored = true; m.dx = f.face; m.dz = 0; m.tick = 0; m.hits = new Map(); sfx('swing'); } }
      else if (m.ph === 1) {
        if (t) { const ex = t.x - f.x, ez = t.z - f.z, d = Math.hypot(ex, ez) || 1, k = Math.min(1, dt * 2.6); m.dx += (ex / d - m.dx) * k; m.dz += (ez / d - m.dz) * k; }
        const d = Math.hypot(m.dx, m.dz) || 1;
        f.vx = (m.dx / d) * 5.6; f.vz = (m.dz / d) * 5.6;
        f.yaw = m.t * 17; f.spinYaw = true;
        if ((m.tick -= dt) <= 0) { m.tick = 0.14; flash(f.x, f.y + 1.2 * S, f.z, 0xffffff, 3.4 * S, { tex: 'ring', life: 0.14, grow: 0.25 }); sfx('swing'); }
        if (Math.random() < 0.7) part(f.x + rand(-1.3, 1.3), 0.1, f.z + rand(-0.8, 0.8), 0xc9b89a, rand(-2, 2), rand(1, 3), 0, 0.08, 0.3, false);
        for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.hypot(e.x - f.x, e.z - f.z) < 1.5 * S + e.radius && e.y < 1.0 && (m.hits.get(e) || 0) < G.time) { m.hits.set(e, G.time + 0.5); damage(e, D.dmg * 0.75, Math.sign(e.x - f.x) || 1, { knock: 6 }); }
        if (m.t > 1.5) { f.spinYaw = false; f.yaw = undefined; aim(); next('hurt', 1.0); m.armored = false; }
      } else {
        if (Math.random() < 0.3) flash(f.x + rand(-0.4, 0.4), f.y + 2.4 * S, f.z, 0xffe14a, 0.3, { life: 0.12 });      // seeing stars
        if (m.t > 1.0) done();
      }
      break;
    case 'chainshot':
      // Hard only: two cannonballs on a chain, low and wide along the deck. Too wide to sidestep in time: jump it.
      if (m.ph === 0) {
        aim(); f.pose = 'windup'; f.telegraph = true; f.kegCd = G.time + 6;
        const W = 1.5, x0 = f.x + f.face * 1.0 * S;
        for (let i = 0; i < 9; i++) flash(x0 + f.face * (0.6 + i * 0.75 + ((m.t * 3) % 1) * 0.75), 0.12, f.z + (i % 2 ? W : -W), 0xff5a5a, 0.22, { tex: 'soft', life: dt * 1.5 });
        if (m.t > 0.7) {
          next('atk1', 0.3); sfx('gun'); sfx('chain'); f.kx = -f.face * 3;
          const build = () => {
            const g = new THREE.Group();
            for (const z of [-W, W]) { const b = Ball(0.3, 0x24242c, 0, 0, z); b.userData.ball = true; b.add(B(0.1, 0.62, 0.1, 0x4a4a55, 0, 0, 0)); g.add(b); }
            for (let i = -4; i <= 4; i++) g.add(B(0.1, i % 2 ? 0.14 : 0.07, 0.24, 0x9aa0aa, 0, 0, i * 0.27));
            return g;
          };
          shoot({ x: x0, y: 0.5, z: f.z, vx: f.face * 7.5, team: 'enemy', dmg: D.dmg * 1.4, color: 0x9aa0aa, r: 0.4, rz: W, down: true, knock: 6, life: 2.4, build, spin: 'roll' });
          flash(x0, 0.9, f.z, 0xffe9a0, 1.6, { life: 0.12 });
        }
      } else if (m.t > 0.7) { done(); f.cd += 0.5; }
      break;
    case 'magnet': {
      // Hard only: holds out a magnet and drags you down its lane into a punch. Step up or down out of the lane, or hit it first.
      const hx = f.x + f.face * 0.85 * S, hy = f.y + 1.3 * S;
      if (m.ph === 0) {
        aim(); f.pose = 'magnet'; f.telegraph = true; f.kegCd = G.time + 6;
        if (!f.prop) {
          f.prop = new THREE.Group();
          f.prop.add(B(0.14, 0.5, 0.16, 0xd0342a, -0.1, 0, 0), B(0.3, 0.13, 0.16, 0xd0342a, 0.1, 0.19, 0), B(0.3, 0.13, 0.16, 0xd0342a, 0.1, -0.19, 0), B(0.12, 0.14, 0.17, 0xdfe6ea, 0.3, 0.19, 0), B(0.12, 0.14, 0.17, 0xdfe6ea, 0.3, -0.19, 0));
          scene.add(f.prop); sfx('zap');
        }
        if (m.t > 0.5) { next('magnet', 1.25); m.hum = 0; }
      } else if (m.ph === 1) {
        f.telegraph = true;
        const e = t && Math.abs(t.z - f.z) < 0.9 && Math.abs(t.x - f.x) < 7.5 && (t.x - f.x) * f.face > 0 ? t : null;
        if (e && e.state !== 'down' && e.state !== 'dead' && e.state !== 'held') {
          e.kx = -f.face * 5.2;
          // crackling line from the magnet to whoever it has hold of
          const n = 7, ty = e.y + 1.1 * e.scale;
          for (let i = 1; i < n; i++) { const k = i / n; flash(hx + (e.x - hx) * k, hy + (ty - hy) * k + rand(-0.22, 0.22), f.z + (e.z - f.z) * k, i % 2 ? 0x7ad8ff : 0xffffff, 0.2, { tex: 'soft', life: dt * 1.5 }); }
          if (Math.random() < 0.5) flash(e.x, ty, e.z, 0x7ad8ff, 1.6, { tex: 'ring', life: 0.2, grow: -0.8 });
          if (Math.abs(e.x - f.x) < 1.5 * S + e.radius) { next('atk1', 0.35); sfx('swing'); m.punch = true; }
        }
        if ((m.hum -= dt) <= 0) { m.hum = 0.3; sfx('zap'); }
        if (m.ph === 1 && m.t > 1.25) next('idle', 0.6);                // nothing caught: it stands there cooling off
      } else if (m.punch) {
        if (!m.did && m.t > 0.1) { m.did = true; for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.abs(e.x - f.x) < 1.9 * S + e.radius && (e.x - f.x) * f.face > -0.3 && Math.abs(e.z - f.z) < 0.9) damage(e, D.dmg * 1.3, f.face, { down: true, knock: 7 }); }
        if (m.t > 0.5) done();
      } else if (m.t > 0.6) done();
      if (f.prop) { f.prop.position.set(hx, hy, f.z); f.prop.rotation.y = f.face > 0 ? 0 : Math.PI; f.prop.visible = m.ph < 2; }
      break;
    }
    case 'mortar':
      // Hard only: points its blaster at the sky and drops two shells, one on you and one where you are heading
      if (m.ph === 0) {
        aim(); f.pose = 'mortar'; f.telegraph = true; f.kegCd = G.time + 7;
        if (m.t > 0.55 && t) {
          next('mortar', 0.5); m.n = 0; m.tx = t.x; m.tz = t.z;
          m.lead = Math.abs(t.vx) > 0.5 ? Math.sign(t.vx) : t.face;
        }
      } else if (m.ph === 1) {
        if (m.n < 2 && m.t > m.n * 0.28) {
          const x = clamp(m.tx + m.lead * m.n * 2.6, G.minX + 0.8, G.maxX - 0.8), from = [f.x + f.face * 0.3 * S, f.y + 2.5 * S, f.z];
          strike({ x, z: clamp(m.tz + (m.n ? rand(-0.8, 0.8) : 0), G.world.zMin + 0.4, G.world.zMax - 0.4), r: 1.35, delay: 1.25, dmg: D.dmg * 1.5, hurts: 'player', kind: 'bomb', from, arc: 6.5 });
          flash(from[0], from[1], from[2], 0xffaa00, 1.2, { life: 0.1 }); sfx('launch'); f.st = 0; m.n++;
        }
        if (m.t > 0.9) next('idle', 0.5);
      } else if (m.t > 0.5) { done(); f.cd += 0.6; }
      break;
    case 'bottle':
      // Hard only: lobs a burning bottle at where you stand, and the street there burns for a few seconds
      if (m.ph === 0) {
        aim(); f.pose = 'toss'; f.telegraph = true; f.kegCd = G.time + 9; G.fireCd = G.time + 3.5;
        flash(f.x - f.face * 0.3 * S, f.y + 2.3 * S, f.z, 0xffb02a, 0.45 + Math.sin(m.t * 40) * 0.1, { tex: 'soft', life: 0.07 });
        if (m.t > 0.6 && t) {
          next('atk1', 0.4); sfx('swing');
          strike({ x: clamp(t.x, G.minX + 1, G.maxX - 1), z: t.z, r: 1.45, delay: 0.95, dur: 3.2, dmg: 8, burn: 3, hurts: 'player', kind: 'bottle', color: 0xff7a1a, from: [f.x, f.y + 2.2 * S, f.z], arc: 3 });
        }
      } else if (m.t > 0.6) { done(); f.cd += 0.5; }
      break;
    case 'ricochet': {
      // Hard only: when you are out of its lane it banks a shot off the kerb. The dotted line shows the way it will go.
      if (m.ph === 0) {
        aim(); f.pose = 'windup'; f.telegraph = true; f.kegCd = G.time + 5;
        const x0 = f.x + f.face * 0.9 * S, y0 = f.y + 1.15 * S;
        if (m.wall === undefined && t) {
          // bank it off the far kerb from where the target stands, so that it comes back through them
          m.wall = t.z >= f.z ? G.world.zMax - 0.15 : G.world.zMin + 0.15;
          const ddx = t.x - x0, ddz = 2 * m.wall - t.z - f.z, d = Math.hypot(ddx, ddz) || 1;
          m.vx = (ddx / d) * 10.5; m.vz = (ddz / d) * 10.5;
          if (Math.abs(m.vx) < 5) { m.vx = f.face * 5; }
        }
        if (m.wall !== undefined) {
          // marching dots along the path: out to the kerb and back
          let x = x0, z = f.z, vz = m.vz; const step = 0.55, k = step / Math.hypot(m.vx, m.vz), off = (m.t * 3) % 1;
          x += m.vx * k * off; z += vz * k * off;
          for (let i = 0; i < 16; i++) {
            if (z > G.world.zMax - 0.15 && vz > 0 || z < G.world.zMin + 0.15 && vz < 0) vz = -vz;
            flash(x, 0.12, z, 0xff5a5a, 0.22, { tex: 'soft', life: dt * 1.5 });
            x += m.vx * k; z += vz * k;
          }
          if (m.t > 0.7) {
            next('atk1', 0.3);
            const sh = enemyShoot(f, D.ranged, D.dmg * 1.1, m.vz);
            sh.vx = m.vx; sh.bounce = 2; sh.life = 2.6; sh.trail = 0xff9adf;
          }
        } else if (m.t > 0.7) done();
      } else if (m.t > 0.6) { done(); f.cd += 0.4; }
      break;
    }
    case 'rollback':
      // tumbles away when crowded, comes up shooting; open to a hit as it stands
      if (m.ph === 0) { aim(); m.dir = -f.face; f.rollCd = G.time + 5; next('tuck', 0.42); sfx('jump'); }
      else if (m.ph === 1) {
        const lim = G.arena ? G.arena.cx + m.dir * (VIEW + 0.8) : f.x + m.dir * 99;
        if ((lim - f.x) * m.dir > 0.2) f.vx = m.dir * 8.5;
        f.tumble = (m.t / 0.42) * Math.PI * 2;
        if (Math.random() < 0.6) dust(f.x, f.z, 1);
        if (m.t > 0.42) { f.tumble = 0; aim(); next('crouch', 0.35); }
      } else if (m.ph === 2) { aim(); if (m.t > 0.35) { next('atk1', 0.4); enemyShoot(f, D.ranged, D.dmg); } }
      else if (m.t > 0.4) done();
      break;
    case 'shoot': case 'spray':
      if (m.ph === 0) { aim(); f.pose = 'aim'; f.telegraph = true; if (m.t > 0.45) next('special', 0.5); }
      else {
        if (!m.did) {
          m.did = true;
          const second = m.type === 'spray', kind = second ? D.shot2 : D.shot;
          const n = (second ? D.shots2 : D.shots) || 1, sp = SHOTS[kind].speed;
          const base = t ? clamp(((t.z - f.z) / Math.max(1, Math.abs(t.x - f.x))) * sp, -3, 3) : 0;
          for (let i = 0; i < n; i++) { const sh = enemyShoot(f, kind, D.dmg * (second ? 0.55 : 0.8), base + (i - (n - 1) / 2) * (second ? 1.1 : 1.7)); if (second && sh) { sh.vx *= rand(0.7, 1.15); sh.y += rand(-0.5, 0.5); } }
          sfx('shoot');
        }
        if (m.t > 0.5) done();
      }
      break;
    case 'slam':
      if (m.ph === 0) {
        aim(); f.pose = 'crouch'; f.telegraph = true;
        if (m.t > 0.4) {
          next('air', 1);
          f.vy = 13; f.y = 0.01;
          m.vx = t ? t.x - f.x : 0; m.vz = t ? t.z - f.z : 0;
          strike({ x: f.x + m.vx, z: f.z + m.vz, r: 2.3, delay: 1.0, dmg: D.dmg * 1.3, hurts: 'player', kind: 'slam' });
        }
      } else if (m.ph === 1) { f.vx = m.vx; f.vz = m.vz; if (f.y <= 0 && m.t > 0.3) next('crouch', 0.5); }
      else if (m.t > 0.5) done();
      break;
    case 'bombs':
      if (m.ph === 0) { aim(); f.pose = 'aim'; f.telegraph = true; if (m.t > 0.5) { next('super', 0.4); m.fired = 0; } }
      else {
        // each blast lobs three bombs; a boss with two guns fires one after the other
        const volleys = D.volleys || 1;
        if (m.fired < volleys && m.t >= m.fired * 0.42 && t) {
          const v = m.fired++;
          f.st = 0; sfx('shoot'); G.shake = Math.max(G.shake, 0.12);
          // Gold Devil signals the other ship instead, and its cannons answer
          const far = D.broadside, gx = far ? t.x + rand(-7, 7) : f.x + f.face * 1.3 * S, gy = far ? 1.5 : f.y + 2.4 * S, gz = far ? -13 : f.z + (v % 2 ? -0.4 : 0.4);
          if (far) { sfx('boom'); flash(f.x, f.y + 2.5 * S, f.z, 0xff2a2a, 1.8, { life: 0.15 }); }
          flash(gx, gy, gz, 0xffaa22, 1.6, { life: 0.12 }); steam(gx, gy, gz, 3);
          for (let i = 0; i < 3; i++) {
            const aimed = i === 0 && v === 0;
            strike({ x: clamp(t.x + (aimed ? 0 : rand(-3.5, 3.5)), G.minX, G.maxX), z: clamp(t.z + (aimed ? 0 : rand(-2.4, 2.4)), -3.2, 3.4), r: 1.4, delay: 1.0 + i * 0.18, dmg: D.dmg, hurts: 'player', kind: 'bomb', from: [gx, gy, gz] });
          }
        }
        if (m.t > volleys * 0.42 + 0.35 || !t) done();
      }
      break;
    case 'summon':
      if (m.ph === 0) { f.pose = 'super'; f.telegraph = true; if (m.t > 0.6) next('idle', 0.4); }
      else {
        if (!m.did) { m.did = true; sfx('warn'); const cx = G.arena ? G.arena.cx : G.camX; for (const s of [-1, 1]) spawnEnemy(G.level.mooks[0], cx + s * (VIEW + 2.5), rand(-2, 3), 'side'); }
        if (m.t > 0.4) done();
      }
      break;
    // The Croc Bot braces and pours fire from the shoulder cannon; globs of it land ahead and keep burning
    case 'flame': {
      const mx = f.x + f.face * 0.9 * S, my = f.y + 1.95 * S, mz = f.z - f.face * 0.5;
      if (m.ph === 0) {
        aim(); f.pose = 'aim'; f.telegraph = true;
        if (!m.did && m.t > 0.2) { m.did = true; for (let i = 0; i < 3; i++) strike({ x: f.x + f.face * (2.2 + i * 1.7), z: f.z + rand(-0.3, 0.3), r: 1.1, delay: 0.8 + i * 0.16, dur: 1.5, dmg: D.dmg * 0.55, hurts: 'player', kind: 'fire', color: 0xff7a1a, from: [mx, my, mz] }); }
        if (m.t > 0.7) { next('special', 1.2); m.tick = 0; sfx('super'); }
      } else {
        m.tick -= dt;
        if (m.tick <= 0) {
          m.tick = 0.06;
          shoot({ x: mx, y: my, z: mz, vx: f.face * rand(8, 10.5), vy: rand(-7.6, -6), vz: f.face * 1.2 + rand(-0.6, 0.6), team: 'enemy', dmg: D.dmg * 0.35, color: Math.random() < 0.5 ? 0xff7a1a : 0xffd23f, size: [rand(0.35, 0.6)], ball: true, life: 0.42, knock: 3 });
          part(mx, my, mz, 0xffe27a, f.face * rand(3, 6), rand(-1, 1), rand(-1, 1), 0.2, 0.25, true, 0);
        }
        G.shake = Math.max(G.shake, 0.06);
        if (m.t > 1.15) done();
      }
      break;
    }
    // Deep Sea drives the harpoon into the ground and water bursts up under the hero, again and again
    case 'geysers':
      if (m.ph === 0) { aim(); f.pose = 'super'; f.telegraph = true; if (m.t > 0.55) { next('crouch', 1); m.fired = 0; G.shake = Math.max(G.shake, 0.3); sfx('boom'); groundRing(f.x + f.face * 0.8 * S, f.z, 0x9fe0ff, 3.5, 0.4); splash(f.x + f.face * 0.8 * S, 0.2, f.z, 8); } }
      else {
        if (m.fired < 4 && m.t >= 0.2 + m.fired * 0.42 && t) { m.fired++; strike({ x: clamp(t.x + rand(-0.4, 0.4), G.minX, G.maxX), z: t.z + rand(-0.3, 0.3), r: 1.15, delay: 0.8, dmg: D.dmg * 0.9, hurts: 'player', kind: 'geyser', color: 0x4fc3ff }); }
        if (m.t > 0.2 + 4 * 0.42 + 0.5 || !t) done();
      }
      break;
    // The Noodle whirls across the deck with both arms out, then staggers, dizzy
    case 'spin':
      if (m.ph === 0) { aim(); f.pose = 'windup'; f.telegraph = true; if (m.t > 0.55) { next('spin', 1); m.tick = 0; sfx('special'); } }
      else if (m.ph === 1) {
        if (t) { const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 1; f.vx = (dx / d) * 5.2; f.vz = (dz / d) * 3.4; }
        m.tick -= dt;
        if (m.tick <= 0) {
          m.tick = 0.4; m.hit.clear(); sfx('swing'); groundRing(f.x, f.z, D.spinColor || 0xf2d16b, 2.6 * S, 0.3);
          for (const e of G.fighters) if (e.team !== f.team && isTarget(e) && Math.hypot(e.x - f.x, (e.z - f.z) * 1.6) < 1.75 * S && e.y < 1.6) damage(e, D.dmg * 0.7, e.x >= f.x ? 1 : -1, { down: true, knock: 8 });
        }
        if (Math.random() < 0.5) burst(f.x + rand(-1, 1) * S, 0.2, f.z + rand(-0.6, 0.6), 0xe8dcc0, 1, 2, 0.16);
        if (m.t > 1.9) { next('hurt', 1); m.armored = false; }
      } else { f.face = Math.sin(m.t * 9) > 0 ? 1 : -1; if (m.t > 0.9) done(); }
      break;
    // Proberman calls beams down on wherever the hero is standing
    case 'probes':
      if (m.ph === 0) { aim(); f.pose = 'super'; f.telegraph = true; if (m.t > 0.5) { next('super', 1); m.fired = 0; } }
      else {
        if (m.fired < 4 && m.t >= m.fired * 0.38 && t) { m.fired++; sfx('laser'); strike({ x: t.x + rand(-0.3, 0.3), z: t.z + rand(-0.2, 0.2), r: 1.25, delay: 0.75, dmg: D.dmg, hurts: 'player', kind: 'beam', color: D.probeColor || 0x35ff9a, beam: D.probeColor }); if (D.probeColor) flash(f.x - f.face * 0.2 * S, f.y + 2.5 * S, f.z, D.probeColor, 1.6, { life: 0.15 }); }
        if (m.t > 4 * 0.38 + 0.4 || !t) done();
      }
      break;
    // Proberman vanishes and reappears behind the hero, then swings
    case 'teleport':
      if (m.ph === 0) {
        f.pose = 'crouch'; f.telegraph = true;
        if (m.t > 0.4) { next('crouch', 1); f.hidden = true; f.invuln = 0.6; flash(f.x, f.y + 1.4 * S, f.z, 0x35ff9a, 3, { tex: 'ring', life: 0.3, grow: -0.85 }); groundRing(f.x, f.z, 0x35ff9a, 2.5, 0.3); sfx('special'); }
      } else if (m.t > 0.35) {
        if (t) {
          const cx = G.arena ? G.arena.cx : G.camX;
          f.x = clamp(t.x - t.face * 1.8, cx - VIEW, cx + VIEW); f.z = t.z; f.face = t.x >= f.x ? 1 : -1;
        }
        f.hidden = false;
        flash(f.x, f.y + 1.4 * S, f.z, 0x35ff9a, 0.6, { tex: 'ring', life: 0.3, grow: 4 }); groundRing(f.x, f.z, 0x35ff9a, 2.5, 0.3);
        m.type = 'swing'; m.ph = 1; m.t = 0.15; f.st = 0; f.dur = 0.5; f.pose = 'windup';      // straight into the wind-up
      }
      break;
    // Nick sweeps the floor with three laser lines from the rifles
    case 'barrage':
      if (m.ph === 0) { aim(); f.pose = 'aim'; f.telegraph = true; if (m.t > 0.5) next('special', 1.2); }
      else {
        if (!m.did && t) {
          m.did = true; sfx('laser');
          [-2.4, 0, 2.4].forEach((dx, i) => strike({ x: clamp(t.x + dx + rand(-0.4, 0.4), G.minX, G.maxX), hw: 0.5, z1: 4, delay: 0.7 + i * 0.28, dur: 0.25, dmg: D.dmg, hurts: 'player', kind: 'laser' }));
          for (const z of [-1, 1]) flash(f.x + f.face * 2 * S, f.y + 2.1 * S, f.z + z * 1.1 * S, 0xffaa22, 1.2, { life: 0.12 });
        }
        if (m.t > 1.2) done();
      }
      break;
    // showing off before the fight: a chest beat, or wings thrown open
    case 'taunt':
      f.pose = 'taunt';
      if (!m.did) { m.did = true; sfx('warn'); G.shake = Math.max(G.shake, 0.25); groundRing(f.x, f.z, 0xffffff, 4, 0.5); }
      if (D.fireRoar && m.t > 0.2 && m.t < 1.1) for (let i = 0; i < 2; i++) part(f.x + f.face * 0.9 * S, f.y + 2.0 * S, f.z - f.face * 0.8, i ? 0xffd23f : 0xff7a1a, f.face * rand(1, 4), rand(4, 9), rand(-1, 1), rand(0.16, 0.3), 0.4, true, 0);   // a jet of fire into the air
      if (m.t > 1.3) { done(); f.cd = 0.7; }
      break;
    // takes off, crosses the arena dropping bombs, then lands
    case 'flyby':
      f.pose = 'air'; f.vy = 0;
      if (m.ph === 0) {
        f.y = Math.min(2.9, f.y + dt * 8);
        if (f.y >= 2.9) { next('air', 1); m.dir = f.x > (G.arena ? G.arena.cx : G.camX) ? -1 : 1; m.drop = 0; f.face = m.dir; }
      } else if (m.ph === 1) {
        f.y = 2.9 + Math.sin(m.t * 6) * 0.15; f.vx = m.dir * 8.5;
        if (t) f.vz = clamp((t.z - f.z) * 2, -3, 3);
        m.drop -= dt;
        if (m.drop <= 0) { m.drop = 0.3; sfx('shoot'); strike({ x: f.x + m.dir * 1.2, z: f.z, r: 1.3, delay: 0.75, dmg: D.dmg, hurts: 'player', kind: D.flyDrop || 'bomb', from: [f.x, f.y, f.z] }); }
        const edge = (G.arena ? G.arena.cx : G.camX) + m.dir * (VIEW - 0.8);
        if ((f.x - edge) * m.dir > 0 || m.t > 2.2) next('air', 1);
      } else {
        f.y = Math.max(0, f.y - dt * 10);
        if (f.y <= 0) { dust(f.x, f.z, 6); G.shake = Math.max(G.shake, 0.2); f.landT = 0.25; done(); }
      }
      break;
    default: done();
  }
}

// ---------------------------------------------------------------- physics for everyone
function physics(f, dt) {
  if (G.vs) vsFloor(f, dt);
  f.st += dt; f.anim += dt;
  if (f.landT > 0) f.landT -= dt;
  if (f.invuln > 0) f.invuln -= dt;
  if (f.flashT > 0) f.flashT -= dt;
  f.x += (f.vx + f.kx) * dt; f.z += f.vz * dt;
  f.kx *= Math.exp(-(f.y > 0 ? 1.5 : 7) * dt);
  if ((f.y > 0 || f.vy > 0) && f.state !== 'held') {
    f.vy -= GRAV * dt; f.y += f.vy * dt;
    if (f.y <= 0) {
      const impact = f.vy;
      f.y = 0; f.vy = 0;
      if (f.state === 'down' || f.state === 'dead') {
        dust(f.x, f.z, 3);
        if (!f.bounced && impact < -4) { f.bounced = true; f.vy = -impact * 0.32; f.y = 0.01; }   // one bounce before lying still
      }
    }
  } else if (f.state === 'down' || f.state === 'dead') f.groundT += dt;
  if (f.state === 'flyoff' || f.state === 'reboard') return;
  const W = G.world;
  if (!f.entering) {
    if (f.isPlayer || f.ally) f.x = clamp(f.x, G.minX, G.maxX);
    else if (G.arena) f.x = clamp(f.x, G.arena.cx - VIEW - 0.4, G.arena.cx + VIEW + 0.4);
    const zmax = W.zMaxAt(f.x);
    f.z = clamp(f.z, W.zMin, zmax);
    // broken rail on the pirate ship: walk or get knocked through it and you go overboard
    if (zmax > W.zMax && f.z > W.zMax + 0.55 && f.y <= 0.3) {
      burst(f.x, 0.2, 4.6, 0x9fd8ff, 14, 6, 0.2, true); sfx('break');
      if (f.isPlayer) {
        banner('OVERBOARD!', '', 1);
        f.z = 1.5; f.y = 0;
        if (isTarget(f)) { f.invuln = 0; damage(f, 15, -f.face, { down: true, knock: 0 }); f.invuln = 1.5; }
      } else if (f.boss) { f.z = 1.5; damage(f, 30, 1, {}); }
      else { if (f.team === 'enemy') G.score += f.def.score || 0; removeFighter(f); }
    }
  }
}

function separate() {
  const fs = G.fighters;
  for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
    const a = fs[i], b = fs[j];
    if (a.team !== b.team || a.isPlayer || b.isPlayer || a.entering || b.entering) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = a.radius + b.radius + 0.35;
    if (d < min && d > 0.001) { const p = ((min - d) / d) * 0.5 * 0.2; a.x -= dx * p; a.z -= dz * p; b.x += dx * p; b.z += dz * p; }
  }
}

// ---------------------------------------------------------------- arenas & waves
function genWaves(i) {
  const L = G.level, k = G.levelIdx, out = [];
  for (let w = 0; w < 2; w++) {
    const n = Math.min(6, 3 + Math.floor((k + i) / 2) + w), wave = [];
    for (let j = 0; j < n; j++) wave.push(Math.random() < 0.3 ? L.mooks[1] : L.mooks[0]);
    out.push(wave);
  }
  return out;
}

function queueWave(a, types) {
  let wait = 0.3;
  // in Neon Retro City the first biker of each wave skids up on a motorbike
  if (G.world.vans && G.world.night && a.spawnX !== null && types.length) { rideIn(a, types[0]); types = types.slice(1); wait = 1.6; }
  types.forEach((type, i) => a.queue.push({ type, t: wait + i * 0.7 }));
  a.qT = 0;
}

function rideIn(a, type) {
  a.rides = (a.rides || 0) + 1;
  const side = a.rides % 2 ? 1 : -1;
  const bike = makeBike(pick([0x8a1c1c, 0x2a4fd8, 0x6a2a8a, 0xc9a227]));
  const x0 = a.cx + side * 17, x1 = a.spawnX + side * (2.7 + Math.floor((a.rides - 1) / 2) * 1.7);
  bike.rotation.y = side > 0 ? Math.PI : 0;
  bike.position.set(x0, 0.14, -5.0);
  scene.add(bike);
  G.rides.push({ bike, x0, x1, t: 0, dur: 1.5, type, side });
}

function updateRides(dt) {
  for (let i = G.rides.length - 1; i >= 0; i--) {
    const r = G.rides[i];
    r.t += dt;
    const k = Math.min(1, r.t / r.dur), e = 1 - (1 - k) * (1 - k);
    r.bike.position.x = r.x0 + (r.x1 - r.x0) * e;
    r.bike.rotation.z = k > 0.6 ? Math.sin((k - 0.6) * 7.8) * 0.18 : 0;             // leans into the skid
    if (k > 0.55 && k < 1 && Math.random() < 0.7) flash(r.bike.position.x + r.side * 0.6, 0.3, -5.0, 0xb8b0a8, 0.6, { tex: 'soft', solid: true, life: 0.35, grow: 1.5, op: 0.5, vy: 0.5 });
    if (k < 1) continue;
    const rider = r.bike.getObjectByName('rider');
    if (rider) r.bike.remove(rider);
    r.bike.rotation.z = 0.22;                                                         // parked on its stand
    if (G.mode === 'play') spawnEnemy(r.type, r.x1 - r.side * 0.2, -4.7, 'door');
    G.rides.splice(i, 1);
  }
}

function startArena(a) {
  G.arena = a; a.wave = 0; a.queue = [];
  $('go').classList.add('hide');
  const L = G.level;
  if (a.type === 'mook') {
    a.waves = genWaves(G.arenaIdx);
    if (G.tale) storyArena(a);
    queueWave(a, a.waves[0]);
    if (G.tale) storyGuests(a);
    if (rare('lost') && !G.rareSeen && G.arenaIdx >= 1) a.queue.push({ type: lostType(), t: 2.6, lost: true });
    return;
  }
  a.waves = [[]];
  G.track = 'boss'; music('boss');
  if (a.type === 'boss' && L.finale) { startFinale(a); return; }
  if (a.type === 'boss' && G.tale && G.tale.race) { startRace(a); return; }      // stage 6 with Evil Shark locked up: no boss, a countdown
  const type = (G.tale && G.tale.cast && G.tale.cast[a.type]) || (a.type === 'mid' ? L.mid : L.boss);
  const drop = a.type === 'boss' && BOSSES[type].dropIn;      // some bosses land from above
  const how = BOSSES[type].enter;                              // others wade out of the sea or jet in over it
  const mh = G.world.manhole;
  const b = how === 'burst' && mh ? spawnEnemy(type, mh.x, mh.z, 'burst') : how === 'wade' ? spawnEnemy(type, a.cx + 2.5, -10.5, 'wade') : spawnEnemy(type, drop || how ? a.cx + 2.5 : a.cx + VIEW + 2.5, 0, how || (drop ? 'drop' : 'side'));
  if (drop) { b.y = 14; b.state = 'air'; }
  if (how === 'jet') { b.jet = [a.cx + 17, 6.5, -24, a.cx + 2.5]; b.x = b.jet[0]; b.y = b.jet[1]; b.z = b.jet[2]; b.state = 'air'; }
  b.cd = Math.max(b.cd, 2.4);
  G.cine = { t: 0, dur: 2.2, f: b };                           // the camera pushes in on the boss for its entrance
  G.boss = b;
  $('boss').classList.remove('hide');
  bossFace(portrait(renderer, b.def.look, 0xc01818), b.def.name);
  banner(a.type === 'mid' ? 'MID BOSS' : 'BOSS', b.def.name, 2.2);
  sfx('warn');
  if (a.type === 'boss') queueWave(a, [L.mooks[0], L.mooks[1]]);
  if (G.tale) { if (a.type === 'boss') storyBoss(a); storyGuests(a); }
}

function updateArenas(dt) {
  const A = G.world.arenas, a = G.arena;
  if (!a) {
    const next = A[G.arenaIdx];
    if (next && G.players.some((q) => !q.out && q.x >= next.cx - 2)) startArena(next);
    return;
  }
  a.qT += dt;
  while (a.queue.length && a.queue[0].t <= a.qT) {
    const q = a.queue.shift();
    let f = null;
    if (G.finale && G.finale.ph === 'wave') finaleSpawn(q.type);
    else if (a.spawnX !== null && Math.random() < 0.65) f = spawnEnemy(q.type, a.spawnX + rand(-0.4, 0.4), G.world.doorZ, 'door', q.face);
    else f = spawnEnemy(q.type, a.cx + (Math.random() < 0.5 ? -1 : 1) * (VIEW + rand(2, 3.5)), rand(-2.5, 3), 'side', q.face);
    if (f) rareSpawn(f, q);
    if (f && q.rival) dressRival(f);
    if (f && q.guest) dressGuest(f, q.guest);
  }
  if (G.finale && G.finale.ph !== 'done') return;
  if (G.race && !updateRace(dt, a)) return;
  if (a.queue.length || foesAlive()) return;
  if (a.wave < a.waves.length - 1) { a.wave++; queueWave(a, a.waves[a.wave]); return; }
  // arena cleared
  G.arena = null; G.arenaIdx++;
  for (const q of G.players) if (q.out) {
    // a partner who ran out of lives rejoins once the arena is clear
    const m8 = G.players.find(isTarget) || q;
    q.out = false; q.hidden = false; q.hp = q.maxHp * 0.5; q.invuln = 2.5; q.x = m8.x - 1; q.z = m8.z; q.y = 0; setState(q, 'getup', 0.3);
    banner(`${q.def.name} IS BACK!`, '', 1.6);
  }
  if (a.type !== 'mook') { G.boss = null; $('boss').classList.add('hide'); G.track = G.level.track || G.level.theme; music(G.track); }
  if (a.type === 'boss') {
    if (G.level.usb) { dropPickup('usb', a.cx, 0.5); banner('GRAB THE USB!', '', 2.5); }
    else levelComplete();
  } else { $('go').classList.remove('hide'); for (const q of G.players) if (isTarget(q)) q.hp = Math.min(q.maxHp, q.hp + 10); sfx('pick'); }
}

// ---------------------------------------------------------------- the branching story and the Rival (test build)
// Only runs when STORY is on: G.tale is null otherwise, and every hook into this section checks it first.
// G.tale holds what has happened so far in this stage. The outcome itself is kept in the save (save.route), one letter
// per stage, so the ending can be put together from all five. The words are in ROUTES and RIVALS in data.js.
const rname = (R) => (R.title.startsWith('THE ') ? `${R.name} ${R.title}` : `${R.name}, ${R.title}`);
const scripted = (f, pose) => { f.move = null; setState(f, 'move'); f.pose = pose; f.dur = 1; f.vx = f.vz = f.kx = 0; };       // hands a fighter over to f.script

function storyLevel() {
  G.tale = null;
  if (!STORY) return;
  const i = G.levelIdx, T = G.tale = { notes: [], noteT: 2.6, clueT: 0, crystals: 0, done: '', by: null, made: false, met: false, bike: null, gd: null, booms: [] };
  if (prize('gold')) G.lives++;
  // what the earlier stages left behind is said once, at the start
  const note = (k, ab) => { if (got(k) && (!ab || got(k) === ab)) T.notes.push(ROUTES[k][got(k)].next); };
  if (i === 1) note(0);
  if (i === 3) note(2, 'B');
  if (i === 4) { note(1); note(3); }
  // who the earlier outcomes send into this stage, and into which fights
  const six = i === ROUTES.length;                            // stage 6 is put together from all five outcomes
  T.arrive = ARRIVALS.filter((ar) => ar.stage === i && ar.if[0] !== i && (six ? fate : got)(ar.if[0]) === ar.if[1]).map((ar) => ({ ...ar, at: ar.pick ? [pick(ar.fights)] : ar.fights }));
  for (const ar of T.arrive) if (ar.note) T.notes.push(ar.note);
  if (i === 3) { T.notes.push(['CLUE', ROUTES[3].clue]); addCrystals(); }
  if (six) {
    for (let k = 0; k < ROUTES.length; k++) T.notes.push(G.level.changes[k][fate(k)]);
    T.cast = { mid: fate(0) === 'A' ? 'engineguard' : 'bigbomb' };          // Tri Bomb: caught, the engine has its own guard; escaped, he is the guard
    G.level.hazards = fate(1) === 'A' ? [] : ['surge'];                      // Nick: spared, he has shut the valves
    G.hzT = 20;                                                              // the first surge waits for the opening banners
    G.world.engine.on = fate(3) === 'A' ? 0.5 : 1;                           // the crystals: smashed, the engine runs at half strength
    T.race = fate(4) === 'A';                                                // Evil Shark: caught, the engine starts itself and is raced, not fought
    T.bombT = 5;
  }
}

function setOutcome(i, ab, wait = 0) {
  const T = G.tale;
  if (!T || T.done) return;
  T.done = ab; save.route[i] = ab; store();
  const R = ROUTES[i][ab];
  // the harder outcome is not all bad: it leaves a trophy that works from the next stage on
  const won = ab === 'B' && TROPHIES[i];
  if (won) T.notes.unshift([won.how, `${won.note}, from the next stage on`, true]);
  if (wait) { T.notes.unshift([R.name, R.sub, true]); T.noteT = wait; } else { banner(R.name, R.sub, 3.2); T.noteT = 3.4; }
  sfx(ab === 'A' ? 'pick' : 'warn');
}

function updateStory(dt) {
  const T = G.tale, i = G.levelIdx, b = G.boss;
  // one line at a time, and never over another banner
  if (T.clueT > 0) { T.clueT -= dt; if (T.clueT <= 0) T.notes.push(['CLUE', ROUTES[i].clue]); }
  T.noteT -= dt;
  if (T.notes.length && T.noteT <= 0 && G.bannerT <= 0 && G.mode === 'play') { const [text, sub] = T.notes.shift(); banner(text, sub, 3.2); T.noteT = 3.4; }
  for (let k = T.booms.length - 1; k >= 0; k--) { const m = T.booms[k]; m.t -= dt; if (m.t <= 0) { T.booms.splice(k, 1); explosion(m.x, m.z, 1.7, 10, 'enemy'); } }
  for (const f of G.fighters) {
    if (f.tag) f.tag.position.set(f.x, f.y + 2.15 * f.scale + 0.45, f.z);
    if (f.halo) { f.halo.position.set(f.x, 0.06, f.z); f.halo.rotation.z += dt * 2; f.halo.visible = !f.hidden && f.state !== 'dead'; }
    if (f.assist && isTarget(f) && !f.entering && f.state !== 'down' && G.mode === 'play') {
      f.assistT -= dt;
      const t = f.assistT <= 0 && nearestFoe(f);
      if (t) { f.assistT = 4; f.face = Math.sign(t.x - f.x) || 1; ASSIST[f.assist](f, t); }
    }
  }
  if (b && b.def.bigBomb && isTarget(b) && !b.entering && G.mode === 'play' && (T.bombT -= dt) <= 0) {
    // stage 6, Tri Bomb as the mid boss: the bigger bomb he has been building, one for each hero, with a wide ring to get out of
    const [every, r, dmg] = b.def.bigBomb;
    T.bombT = every;
    for (const q of G.players) if (isTarget(q)) strike({ x: q.x, z: q.z, r, delay: 1.6, dmg, hurts: 'player', kind: 'bomb', from: [b.x, b.y + 2.6, b.z], arc: 7 });
    if (!T.bombSaid) { T.bombSaid = true; banner('THE BIG BOMB!', 'get out of the red ring', 1.8); }
    sfx('warn');
  }
  if (i === 0 && b && T.bike && !b.runs && !T.done && b.def.look.kind === 'tribomb' && isTarget(b) && b.hp < b.maxHp * 0.22 && b.y <= 0 && (b.state === 'idle' || b.state === 'walk' || b.state === 'hurt')) startGetaway(b);
  if (T.gd) updateRescue(dt);
}

// a regular fight begins: the stage before may have changed how big it is, or who else turns up
function storyArena(a) {
  if (G.levelIdx !== 1 || G.arenaIdx !== 0) return;
  if (got(0) === 'A' && a.waves.length > 1) a.waves.pop();                       // Tri Bomb talked: the factory door is thinly guarded
}
// any fight begins: the rival may walk in, and so may whoever the earlier outcomes sent (ARRIVALS in data.js)
function storyGuests(a) {
  const T = G.tale, i = G.levelIdx, n = G.arenaIdx, R = save.rival, mook = a.type === 'mook';
  if (!Number.isFinite(a.qT)) a.qT = 0;
  if (R && !T.made && !T.met && n >= 1 && mook) { T.met = true; a.queue.push({ type: R.type, t: 3.4, rival: true, face: R.v }); }
  // an outcome decided in this very stage (the crystals) can send someone into its own last fight
  const now = ARRIVALS.filter((ar) => ar.stage === i && ar.if[0] === i && T.done === ar.if[1]).map((ar) => ({ ...ar, at: ar.fights }));
  for (const ar of [...T.arrive, ...now]) {
    if (!ar.at.includes(n)) continue;
    const k = ar.n || 1;
    if (ar.ally) for (let j = 0; j < k; j++) spawnAlly(ar.ally, j);
    if (ar.foe) for (let j = 0; j < k; j++) a.queue.push({ type: ar.foe, t: 2.6 + j * 0.9 });
    if (ar.guest) a.queue.push({ type: ar.guest, t: 4.5, guest: ar.say });
    if (ar.say && !ar.guest) {
      // said before anything left over from the start of the stage, but after the outcome that caused it
      let at = 0;
      while (T.notes[at] && T.notes[at][2]) at++;
      T.notes.splice(at, 0, [ar.say[0], ar.say[1], true]);
      T.noteT = Math.min(T.noteT, mook ? 0.6 : 2.4);
    }
  }
}
// a boss from an earlier stage back as an extra enemy: worn out, so nothing like the first fight
function dressGuest(f, say) {
  f.hp = f.maxHp = Math.round(f.maxHp * 0.3); f.def.anger = null; f.taunted = true; f.def.score = 2000;
  banner(say[0], say[1], 2.8); sfx('roar');
}
// someone on the heroes' side for a while (STORY_ALLIES in data.js): a green ring under their feet says so
function haloOn(f, color) {
  if (f.halo) scene.remove(f.halo);
  f.halo = flatMesh(TEX.rune, color, 2.2 * f.scale); f.halo.position.set(f.x, -9, f.z); scene.add(f.halo);
}
// recolours one fighter: tint multiplies the painted colours, lift adds a glow on top. Each recoloured material is made once.
const TINTS = new Map();
function tintRig(rig, tint = 0xffffff, lift = 0) {
  for (const m of rig.meshes) {
    const src = m.userData.m;
    if (m.userData.pulse || !src.isMeshLambertMaterial) continue;
    const key = `${src.uuid}:${tint}:${lift}`;
    if (!TINTS.has(key)) { const c = src.clone(); c.color.multiply(new THREE.Color(tint)); c.emissive = new THREE.Color(lift); TINTS.set(key, c); }
    m.userData.m = m.material = TINTS.get(key);
  }
}
function spawnAlly(key, j = 0) {
  const A = STORY_ALLIES[key], base = BOSSES[A.base] || ENEMIES[A.base], p = G.player;
  const look = { ...base.look, v: j % (base.variants || 1), scale: A.scale || base.look.scale || 1 };
  const s = spawnFighter({ ...base, boss: false, extra: undefined, ranged: undefined, anger: null, hp: A.hp, dmg: A.dmg, look }, 'player', clamp(p.x - 1.8 - j * 1.1, G.minX + 0.5, G.maxX - 0.5), j % 2 ? 1.9 : -1.5);
  s.ally = true; s.lifeT = A.life; s.face = 1; s.invuln = 1.2; s.assist = A.assist; s.assistT = 2.5;
  haloOn(s, 0x6bff8a);
  burst(s.x, 1, s.z, 0x6bff8a, 10, 4, 0.16, true); flash(s.x, 1, s.z, 0x6bff8a, 2.4, { tex: 'soft', life: 0.3 });
  return s;
}
// what the bigger helpers do every few seconds, on top of ordinary punches
const ASSIST = {
  bombs(f, t) { explosion(t.x, t.z, 2.0, 16, 'enemy'); },                       // Tri Bomb: a bomb on the nearest enemy
  switch(f, t) {
    // Nick: powers down one robot outright; with no robots about, a spread of bolts
    const bot = G.fighters.find((e) => e.team === 'enemy' && !e.boss && !e.rival && isTarget(e) && !e.entering && METAL.includes(e.def.look.kind) && Math.abs(e.x - f.x) < 9);
    if (bot) {
      for (let i = 0; i < 8; i++) part(bot.x, bot.y + rand(0.6, 1.6), bot.z, i % 2 ? 0xffe14a : 0x9fe0ff, rand(-5, 5), rand(1, 6), rand(-3, 3), 0.07, 0.4, true);
      flash(bot.x, 1.2, bot.z, 0x9fe0ff, 2.2, { life: 0.15 }); sfx('zap');
      damage(bot, bot.hp + 1, Math.sign(bot.x - f.x) || 1, { down: true, by: f });
    } else { for (const vz of [-1.5, 0, 1.5]) shoot({ x: f.x + f.face * 1.1, y: f.y + 1.5, z: f.z, vx: f.face * 11, vz, team: 'player', ally: true, dmg: 7, color: 0xffaa00, size: [0.5, 0.14, 0.14], life: 1.6 }); sfx('zap'); }
  },
  slam(f, t) {
    // Gold Devil: a ground slam when they are close, a fan of coins when they are not
    if (Math.hypot(t.x - f.x, t.z - f.z) < 3) { areaHit(f, 3, { dmg: 16, down: true, knock: 6 }); groundRing(f.x, f.z, 0xffd23f, 6, 0.45); dust(f.x, f.z, 8); G.shake = Math.max(G.shake, 0.3); sfx('boom'); }
    else { for (const vz of [-1.2, 0, 1.2]) shoot({ x: f.x + f.face * 1.1, y: f.y + 1.5, z: f.z, vx: f.face * 9, vz, team: 'player', ally: true, dmg: 6, color: 0xffd23f, size: [0.3, 0.3, 0.1], life: 1.8 }); sfx('coin'); }
  },
};
// enemies that only exist on some paths (STORY_FOES in data.js) are made from an ordinary enemy and added to the list
if (STORY) for (const [key, c] of Object.entries(STORY_FOES)) {
  const b = ENEMIES[c.base];
  ENEMIES[key] = { ...b, name: c.name, hp: Math.round(b.hp * c.hp), dmg: b.dmg * c.dmg, speed: b.speed * (c.speed || 1), score: Math.round(b.score * 1.5), glow: c.glow, tint: c.tint, lift: c.lift,
    extra: c.all ? b.extra.map(([m, , only]) => [m, 0, only]) : b.extra, look: { ...b.look, scale: c.scale || 1 } };
}

// the last fight of the stage begins
function storyBoss(a) {
  const T = G.tale, i = G.levelIdx;
  if (i <= 2) T.clueT = 3.4;
  if (i === 0) {
    // Tri Bomb's own bike, parked at the edge of the fight
    const bike = T.bike = makeBike(0xc9a227), rider = bike.getObjectByName('rider');
    if (rider) bike.remove(rider);
    T.bikeZ = -2.4; bike.scale.setScalar(1.25); bike.position.set(a.cx + VIEW - 1.0, 0.14, T.bikeZ); bike.rotation.z = 0.22;
    scene.add(bike);
  }
  if (i === 3) {
    // any crystal pile still standing is his now
    const left = G.world.breakables.filter((q) => q.crystal);
    for (const q of left) { scene.remove(q.mesh); G.world.breakables.splice(G.world.breakables.indexOf(q), 1); }
    setOutcome(3, left.length ? 'B' : 'A', 2.8);
  }
  if (i === ROUTES.length && G.boss) {
    // stage 6: his final form is as strong as the engine he is wired into
    const b = G.boss, k = G.level.bossHp[fate(3)];
    b.hp = b.maxHp = Math.round(b.maxHp * k);
    if (fate(3) === 'B') a.queue.push({ type: 'crystalbot', t: 3.5 });
  }
}

// ---- stage 1: nearly beaten, Tri Bomb makes a run for his bike. Knock him down first and he is caught.
function startGetaway(b) {
  const T = G.tale;
  scripted(b, 'walk'); b.runs = 1; b.runT = 0;
  banner('TRI BOMB RUNS FOR HIS BIKE!', 'stop him!', 2.6); sfx('warn');
  b.script = (f, dt) => {
    if (f.state === 'hurt' && f.st < f.dur) { f.vx = f.vz = 0; return; }       // a heavy hit stops him in his tracks
    f.state = 'move';
    const bx = T.bike.position.x, dx = bx - 0.9 - f.x, dz = T.bikeZ + 0.35 - f.z, d = Math.hypot(dx, dz);
    if (f.runs === 1) {
      f.pose = 'walk'; f.face = Math.sign(dx) || 1;
      if (d > 0.3) { f.vx = (dx / d) * 3.8; f.vz = (dz / d) * 3.8; } else { f.runs = 2; f.runT = 0; }
    } else if (f.runs === 2) {
      // kicking it into life: the last chance to stop him
      f.vx = f.vz = 0; f.pose = 'crouch'; f.face = 1; f.runT += dt;
      T.bike.rotation.z = 0.22 * Math.max(0, 1 - f.runT * 2) + Math.sin(G.time * 45) * 0.025;
      if (Math.random() < 0.5) flash(bx - 1.0, 0.35, T.bikeZ, 0xb8b0a8, 0.5 + f.runT * 0.25, { tex: 'soft', solid: true, life: 0.4, grow: 1.6, op: 0.5, vx: -1.5, vy: 0.6 });
      if (f.runT > 2.6) { f.runs = 3; f.runT = 0; f.safe = true; f.entering = 'gone'; setOutcome(0, 'B'); sfx('roar'); }
    } else {
      f.runT += dt; f.vx = f.vz = 0;
      T.bike.position.x += (3 + f.runT * 16) * dt; T.bike.rotation.z = 0;
      f.x = T.bike.position.x - 0.15; f.z = T.bikeZ; f.sink = -0.5; f.pose = 'crouch'; f.face = 1;
      if (Math.random() < 0.7) flash(f.x - 1.2, 0.3, T.bikeZ, 0xb8b0a8, 0.7, { tex: 'soft', solid: true, life: 0.4, grow: 1.6, op: 0.5, vy: 0.5 });
      if (f.runT > 1.5) { removeFighter(f); scene.remove(T.bike); T.bike = null; }
    }
  };
}

// ---- beaten, but not simply knocked flat: Nick gives up, Gold Devil's ship starts to go, a rival runs for it
function storyDown(t) {
  const kind = t.def.look.kind, R = save.rival;
  if (t === G.boss && !t.yielded && !G.tale.done) {
    if (kind === 'nick' && G.levelIdx === 1) { startYield(t); return true; }
    if (kind === 'golddevil' && G.levelIdx === 2) { startRescue(t); return true; }
  }
  if (t.rival && R && !R.scars) {
    // the first time a rival is beaten they get away, marked
    R.scars = 1; R.title = 'THE SCARRED'; store();
    G.score += 1000; t.hp = 1;
    banner(R.name, 'runs for it... scarred!', 2.6); sfx('pick'); burst(t.x, 1.2, t.z, 0xff5a4a, 12, 5, 0.16, true);
    runOff(t);
    return true;
  }
  return false;
}
function storyKill(t) {
  const T = G.tale, kind = t.def.look.kind;
  if (t === G.boss && !T.done) { if (kind === 'tribomb' && G.levelIdx === 0) setOutcome(0, 'A', 1.4); if (kind === 'nick' && G.levelIdx === 1) setOutcome(1, 'B', 1.4); }
  if (t.rival) rivalEnd(t);
  if (t.isPlayer) rivalWin(t);
}

// stage 2: Nick kneels and his robots power down. Leave him alone for a few seconds and he is spared; hit him and he is not.
function startYield(t) {
  scripted(t, 'crouch'); t.yielded = true; t.yielding = true; t.hp = 1; t.invuln = 1.0; t.yT = 0;
  G.arena.queue.length = 0;
  for (const f of G.fighters) if (f.team === 'enemy' && !f.boss && f.alive && f.state !== 'dead') { f.hp = 0; f.fuse = undefined; f.move = null; setState(f, 'dead'); f.vy = 3; f.y = Math.max(f.y, 0.01); }
  G.slowT = 0.7; G.shake = 0.4; sfx('warn');
  banner('NICK GIVES UP!', 'walk away... or finish it and take his power core', 3.4);
  t.script = (f, dt) => {
    f.state = 'move'; f.vx = f.vz = 0; f.face = Math.sign(G.player.x - f.x) || 1; f.yT += dt;
    f.pose = f.yielding ? 'crouch' : 'idle';
    if (f.yielding && f.yT > 5) { f.yielding = false; f.safe = true; f.team = 'none'; setOutcome(1, 'A'); }
  };
}

// stage 3: the ship is about to blow. Its captain is thrown to one end; the way off (a glowing ring) is at the other.
// Stand by him and he gets up and follows. The stage ends at the ring, or when the time runs out.
const overboard = (f) => { f.state = 'move'; f.pose = 'walk'; f.vx = 0; f.vz = 6.5; if (f.z > 4.6) { burst(f.x, 0.2, 4.6, 0x9fd8ff, 10, 6, 0.2, true); sfx('splash'); removeFighter(f); } };
function startRescue(t) {
  const T = G.tale, a = G.arena, side = t.x >= a.cx ? 1 : -1;
  scripted(t, 'down'); t.yielded = true; t.hp = 1; t.safe = true; t.entering = 'gone';
  const g = T.gd = { f: t, t: 10, side, x0: t.x, z0: t.z, x: a.cx + side * (VIEW - 1.0), z: 0.4, jx: a.cx - side * (VIEW - 1.5), fly: 0, freeT: 0, free: false, sec: 0 };
  g.mark = flatMesh(TEX.rune, 0xffe14a, 2.8); g.mark.position.set(g.jx, 0.06, 0.4); scene.add(g.mark);
  a.queue.length = 0;
  for (const f of G.fighters) if (f.team === 'enemy' && !f.boss && f.alive && f.state !== 'dead') { scripted(f, 'walk'); f.safe = true; f.entering = 'gone'; f.script = overboard; }      // the crew does not wait
  G.slowT = 0.8; G.shake = 0.6; sfx('boom');
  banner('THE SHIP IS GOING TO BLOW!', 'jump clear with the treasure... or save its captain', 3);
  t.script = (f, dt) => {
    f.state = 'move';
    if (g.fly < 1) {
      g.fly = Math.min(1, g.fly + dt / 0.7);
      f.x = lerp(g.x0, g.x, g.fly); f.z = lerp(g.z0, g.z, g.fly); f.sink = -Math.sin(g.fly * Math.PI) * 2.2; f.pose = 'down'; f.vx = f.vz = 0;
      if (g.fly >= 1) { f.sink = 0; dust(f.x, f.z, 8); G.shake = Math.max(G.shake, 0.3); sfx('thunk'); }
      return;
    }
    if (!g.free) { f.pose = 'down'; f.vx = f.vz = 0; return; }
    // on his feet: he stays right behind whoever got him up
    const p = G.player, dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz);
    f.face = Math.sign(dx) || 1;
    if (d > 1.3) { f.pose = 'walk'; f.vx = (dx / d) * 6.2; f.vz = (dz / d) * 6.2; } else { f.pose = 'idle'; f.vx = f.vz = 0; }
  };
}
function updateRescue(dt) {
  const T = G.tale, g = T.gd, f = g.f;
  if (g.fly < 1 || T.done) return;
  g.t -= dt; g.mark.rotation.z += dt * 2;
  const up = G.players.filter(isTarget), sec = Math.ceil(g.t);
  if (sec !== g.sec && sec <= 7 && sec >= 0) { g.sec = sec; banner(`THE SHIP BLOWS IN ${sec}`, g.free ? 'run for the ring!' : 'the ring is the way off', 1.3); if (sec <= 5) sfx('beep'); }
  if (!g.free) {
    if (up.some((q) => Math.abs(q.x - f.x) < 1.5 && Math.abs(q.z - f.z) < 1.4)) {
      g.freeT += dt;
      if (Math.random() < 0.4) flash(f.x + rand(-0.6, 0.6), rand(0.4, 1.6), f.z + 0.2, 0xffe14a, 0.5, { tex: 'soft', life: 0.3, vy: 1.5 });
    } else g.freeT = Math.max(0, g.freeT - dt);
    if (g.freeT > 1.2) { g.free = true; banner('GOLD DEVIL IS UP!', 'now run for the ring!', 1.6); sfx('pick'); }
  }
  const out = up.some((q) => Math.abs(q.x - g.jx) < 1.1);
  if (!out && g.t > 0) return;
  if (!out) { G.white = 1; G.shake = 1; sfx('boom'); sfx('crash'); for (const q of up) { q.hp = Math.max(1, q.hp - 20); q.flashT = 0.2; } }       // too slow: thrown clear by the blast
  setOutcome(2, g.free ? 'A' : 'B');
  scene.remove(g.mark); f.team = 'none';
  f.script = (q) => { q.state = 'move'; q.vx = q.vz = 0; q.pose = g.free ? 'idle' : 'down'; };
}

// stage 4: three piles of tide crystals between the fights. Smash all three before the last fight.
function crystalPile(x, z, hp, more = {}) {
  const g = new THREE.Group();
  for (const [r, h, px, pz, c] of [[0.3, 1.6, 0, 0, 0x5ad8ff], [0.22, 1.1, -0.5, 0.15, 0x9fe0ff], [0.24, 1.25, 0.46, -0.1, 0x35b8ff], [0.18, 0.75, 0.15, 0.42, 0x9fe0ff], [0.16, 0.6, -0.25, -0.4, 0x5ad8ff]]) g.add(P(0, r, h, c, px, h / 2, pz, 5, true));
  g.position.set(x, 0, z); scene.add(g);
  const b = { kind: 'crystal', x, z, hp, maxHp: hp, r: 0.8, drop: 'power', mesh: g, colors: [0x5ad8ff, 0x9fe0ff], shake: 0, ...more };
  G.world.breakables.push(b);
  return b;
}
function addCrystals() {
  const A = G.world.arenas;
  for (const k of [0, 2, 4]) crystalPile((A[k].cx + A[k + 1].cx) / 2, -2.5, 6, { crystal: true });
}

// ---- stage 6, Evil Shark locked up: the Tide Engine starts itself. No boss: a power crystal stands in front of each of its
// three cores, enemies keep coming, and a clock runs. Smash all three and it stops. Each time the clock runs out the hall
// floods (a wave to jump) and the clock starts again, shorter.
function startRace(a) {
  const W = G.world, C = G.level.race, ab = fate(3);
  const R = G.race = { t: C.time[ab], max: C.time[ab], left: 3, sec: -1, spawnT: 2.5, cap: C.cap[ab], done: false, endT: 0,
    types: ab === 'B' ? [...G.level.mooks, 'crystalbot'] : G.level.mooks };
  for (const c of W.engine.cores) {
    for (const b of [...W.breakables]) if (Math.abs(b.x - c.x) < 2 && b.z < 0) { scene.remove(b.mesh); W.breakables.splice(W.breakables.indexOf(b), 1); }     // nothing in the way
    const pile = crystalPile(c.x, -2.6, C.hp, { core: c });
    pile.mesh.scale.setScalar(1.25);
    c.feed = B(0.1, 0.06, 2.0, 0x5ad8ff, c.x, 0.06, -3.5, true); scene.add(c.feed);          // the cable from the crystal to its core
  }
  G.boss = null;
  $('boss').classList.remove('hide'); bossFace(coreIcon(), 'TIDE ENGINE');
  banner('THE ENGINE IS STARTING!', 'smash its three power crystals', 3.2); sfx('warn'); G.shake = Math.max(G.shake, 0.4);
  queueWave(a, [G.level.mooks[0], G.level.mooks[1]]);
  storyGuests(a);
}
let CORE_ICON = null;
function coreIcon() {
  if (CORE_ICON) return CORE_ICON;
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = '#062430'; g.fillRect(0, 0, 48, 48);
  g.fillStyle = '#35b8ff'; g.beginPath(); g.moveTo(24, 4); g.lineTo(38, 24); g.lineTo(24, 44); g.lineTo(10, 24); g.closePath(); g.fill();
  g.fillStyle = '#9fe0ff'; g.beginPath(); g.moveTo(24, 4); g.lineTo(31, 24); g.lineTo(24, 44); g.lineTo(20, 24); g.closePath(); g.fill();
  return (CORE_ICON = c.toDataURL());
}
function raceCore(b) {
  const R = G.race, c = b.core;
  R.left--; c.dead = true;
  if (c.feed) { scene.remove(c.feed); c.feed = null; }
  burst(c.x, c.y, c.z + 1.2, 0x9fe0ff, 22, 7, 0.22, true); flash(c.x, c.y, c.z + 1.2, 0xffffff, 3.2, { life: 0.2 }); G.shake = Math.max(G.shake, 0.5); sfx('boom');
  if (R.left > 0) { banner(`CORE ${3 - R.left} OF 3 IS OUT`, `${R.left} to go`, 1.8); return; }
  // all three: the engine runs down and everything it was powering drops
  R.done = true; G.world.engine.on = 0;
  G.arena.queue.length = 0;
  for (const f of G.fighters) if (f.team === 'enemy' && f.alive && f.state !== 'dead') { f.hp = 0; f.fuse = undefined; f.move = null; setState(f, 'dead'); f.vy = 3; f.y = Math.max(f.y, 0.01); }
  G.slowT = 1.1; G.white = 1; G.hitstop = 0.3;
  banner('THE TIDE ENGINE STOPS!', '', 2.4);
}
// returns true once the race is over and the stage can end
function updateRace(dt, a) {
  const R = G.race, C = G.level.race;
  if (R.done) { R.endT += dt; return R.endT > 2.2; }
  if (!G.players.some(isTarget)) return false;
  R.t -= dt;
  R.spawnT -= dt;
  if (R.spawnT <= 0 && a.queue.length + G.fighters.filter((f) => f.team === 'enemy' && f.alive).length < R.cap) { R.spawnT = 2.8; a.queue.push({ type: pick(R.types), t: a.qT }); }
  const sec = Math.max(0, Math.ceil(R.t));
  if (sec !== R.sec) {
    R.sec = sec;
    $('bossname').textContent = `TIDE ENGINE  ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if (sec === 30 || sec === 10) banner(`${sec} SECONDS!`, 'smash the power crystals', 1.4);
    if (sec <= 10 && sec > 0) sfx('beep');
  }
  if (R.t <= 0) {
    // too slow: the engine fires and the hall floods. It is not the end; the clock starts again, shorter.
    banner('THE ENGINE FIRES!', 'JUMP THE WAVE, then keep smashing', 2.2); sfx('boom'); G.white = 0.7; G.shake = Math.max(G.shake, 0.8);
    addWave(G.camX + 17, -1, 10, C.surge, 'all', 0x35c8ff);
    R.t = R.max = C.again;
  }
  return false;
}

// stage 5: hit while he gloats beside the storm drain
function sharkCaught(t) {
  const F = G.finale;
  t.catchable = false; F.caught = true; F.ct = 0;
  G.hitstop = 0.25; G.slowT = 0.9; G.white = 0.8; G.shake = 0.6; sfx('boom');
  burst(t.x, 1.4, t.z, 0xffe14a, 22, 7, 0.22, true);
  setOutcome(4, 'A');
}

// ---- the ending: one picture for each stage's outcome, then how it adds up
const STILL = { cam: [-1.0, 2.5, 10.6], at: [0.8, 1.3, -1.0], fov: 40 };
Object.assign(CARDS, {
  endTriA: { level: 0, x: 60, ...STILL, cast: [['hero', -2.6, 0.6, 1, 'idle'], [1, -4.0, -0.6, 1, 'idle'], ['tribomb', 0.4, 0, -1, 'crouch'], ['biker', 2.8, -1.2, -1, 'down', 1], ['biker', 4.4, 0.9, -1, 'down', 1, { v: 1 }]] },
  endTriB: { level: 0, x: 60, ...STILL, cast: [['tribomb', 0.4, 0, 1, 'taunt', 0.6], ['biker', -2.4, 0.8, 1, 'taunt', 0.5], ['bikerGun', 2.8, -1.0, -1, 'taunt', 0.5, { v: 1 }], ['biker', 4.6, 0.8, -1, 'idle', 0, { v: 2 }]] },
  endNickA: { level: 1, x: 40, ...STILL, cast: [['hero', -2.6, 0.5, 1, 'victory', 0.6], ['nick', 0.6, 0, -1, 'idle'], ['robot', 2.8, -1.0, -1, 'idle'], ['robot', 4.4, 0.8, -1, 'idle', 0, { v: 1 }]] },
  endNickB: { level: 1, x: 40, ...STILL, cast: [['robot', -2.8, 0.6, 1, 'walk'], ['robotGun', -0.8, -1.0, 1, 'walk', 0, { v: 1 }], ['robot', 1.2, 0.8, 1, 'walk', 0, { v: 2 }], ['robot', 3.2, -0.8, 1, 'walk'], ['robotGun', 5.0, 0.4, 1, 'walk', 0, { v: 1 }]] },
  endGoldA: { level: 3, x: 52, ...STILL, cast: [['hero', -2.8, 0.6, 1, 'idle'], ['golddevil', 0.4, 0, -1, 'taunt', 0.6], ['pirate', 2.8, -1.0, -1, 'taunt', 0.5], ['pirateGun', 4.4, 0.9, -1, 'idle', 0, { v: 1 }]] },
  endGoldB: { level: 3, x: 52, ...STILL, cast: [['golddevil', 0.8, 0.2, -1, 'crouch']] },
  endCrabA: { level: 3, x: 20, ...STILL, cast: [['hero', -2.6, 0.5, 1, 'victory', 0.6], ['crab', 0.8, -0.6, -1, 'down', 1], ['crab', 2.8, 1.0, -1, 'down', 1, { v: 2 }], ['crabSpit', 4.4, -1.4, -1, 'down', 1, { v: 1 }]] },
  endCrabB: { level: 3, x: 20, ...STILL, cast: [['crab', -1.6, 0.6, 1, 'taunt', 0.5], ['crab', 0.8, -0.8, -1, 'taunt', 0.6, { v: 2 }], ['crabSpit', 2.8, 1.0, -1, 'windup', 0.6, { v: 1 }], ['crab', 4.6, -0.4, -1, 'taunt', 0.4, { v: 1 }]] },
  endSharkA: { level: 4, x: 30, ...STILL, cast: [['hero', -2.4, 0.6, 1, 'victory', 0.6], [1, -3.8, -0.8, 1, 'victory', 0.5], ['evilshark', 1.0, 0, -1, 'down', 1], [2, 3.4, 0.6, -1, 'victory', 0.6]] },
  tideIntro: { level: 5, x: 20, ...STILL, cast: [['hero', -2.6, 0.6, 1, 'idle'], [1, -4.2, -0.6, 1, 'idle'], ['crocbot', 2.6, -0.8, -1, 'idle'], ['sharkbot', 4.4, 0.8, -1, 'idle', 0, { v: 1 }]] },
  tideEnd: { level: 5, x: 130, ...STILL, cast: [['hero', -2.4, 0.6, 1, 'victory', 0.6], [1, -3.8, -0.8, 1, 'victory', 0.5], [2, 4.7, 0.9, -1, 'victory', 0.6], ['tideshark', 1.0, -0.2, -1, 'down', 1]],
    setup(W) { W.engine.on = W.engine.k = 0; } },          // the engine has stopped: its cores are dark
  tideEndA: { level: 5, x: 130, ...STILL, cast: [['hero', -2.4, 0.6, 1, 'victory', 0.6], [1, -3.8, -0.8, 1, 'victory', 0.5], [2, 3.4, 0.8, -1, 'victory', 0.6]],
    setup(W) { W.engine.on = W.engine.k = 0; for (const c of W.engine.cores) c.dead = true; } },      // the race was won: every core is out
  epilogue: { level: 4, x: 42, ...STILL, cast: [] },      // who stands in it is decided by tideCards()
  endTally: { level: 0, x: 84, ...STILL, cast: [['hero', -0.4, 1.0, 1, 'victory', 0.6], [1, -2.2, 0, 1, 'victory', 0.5], [2, 1.4, 0, -1, 'victory', 0.6], [3, -3.8, 0.9, 1, 'idle'], [4, 3.0, 0.9, -1, 'idle'], [5, 4.6, -0.2, -1, 'idle']] },
});
// the pictures after stage 6: how the last fight ended, then the city, with everyone who was spared standing in it
function tideCards() {
  const r = ROUTES.map((_, i) => fate(i)), as = r.filter((x) => x === 'A').length;
  const cast = [['hero', -1.4, 0.9, 1, 'victory', 0.6], [1, -3.0, -0.3, 1, 'victory', 0.5], [2, -4.6, 0.9, 1, 'idle']];
  let x = 0.8;
  [['tribomb', 'idle'], ['nick', 'idle'], ['golddevil', 'taunt']].forEach(([who, pose], k) => { if (r[k] === 'A') { cast.push([who, x, k % 2 ? 0.9 : -0.6, -1, pose, 0.5]); x += 2.3; } });
  if (r[3] === 'A') cast.push(['crab', x > 3 ? 2.0 : 3.4, 2.3, -1, 'idle']);
  CARDS.epilogue.cast = cast;
  return [{ card: r[4] === 'A' ? 'tideEndA' : 'tideEnd', lines: [STAGE6.end[r[4]]] },
    { card: 'epilogue', lines: [STAGE6.epilogue.find(([most]) => as <= most)[1], `YOUR STORY: ${r.join(' ')}`] },
    { card: 'epilogue', big: true, lines: ['THE END'] }];
}
function endingCards() {
  const r = ROUTES.map((_, i) => got(i) || 'B'), key = r.join(''), as = r.filter((x) => x === 'A').length, R = save.rival;
  if (!save.ends.includes(key)) { save.ends.push(key); store(); }
  const cards = r.map((ab, i) => { const [card, line] = ROUTES[i][ab].end; return { card, lines: [line] }; });
  cards.push({ card: 'endTally', lines: [`YOUR STORY: ${r.join(' ')}     ENDINGS SEEN: ${save.ends.length} OF ${2 ** ROUTES.length}`,
    R ? `${rname(R)} IS STILL OUT THERE...` : save.beaten ? `RIVALS BEATEN FOR GOOD: ${save.beaten}` : 'NO RIVAL IS AFTER YOU.'] });
  cards.push({ card: 'end', big: true, lines: [ENDINGS.find(([most]) => as <= most)[1]] });
  cards.push({ card: 'sewer', lines: ['But under the city, the TIDE ENGINE is still there...', got(4) === 'A' ? 'It is set to start by itself at high tide.' : 'And Evil Shark is on his way to it.'] });
  return cards;
}

// ---- the secret path: on Hard, with Nick the only one spared, losing the last fight of stage 5 is not the end.
// Only the pictures exist so far: the prison under the sea, Nick opening it, the drowned city, and a year gone.
const SECRET_ROUTE = ['B', 'A', 'B', 'B'];
const secretRun = () => STORY && onHard() && !!G.finale && SECRET_ROUTE.every((ab, i) => got(i) === ab);
const SECRET_CARDS = [
  { card: 'secPrison', lines: ['Evil Shark wins. The heroes are locked in his prison, deep under the sea.', 'Days pass. Then weeks. Then months...'] },
  { card: 'secNick', lines: ['Then, one day, the lock clicks.', 'It is NICK. "You let me walk away. I pay my debts."'] },
  { card: 'secFlood', lines: ['They come up into daylight.', 'BEACHSIDE CITY is under the sea. The Big Tide came, and nobody stopped it.'] },
  { card: 'secYear', lines: ['NICK: "It took me a long time to find you."', '"You have been missing for a whole YEAR."'] },
  { card: 'secEnd', big: true, lines: ['SECRET STAGE 6', 'TO BE CONTINUED'] },
];
function startSecret() {
  if (G.secretGo) return;
  G.secretGo = true; save.secret = true; store();
  // once this frame is over: the fight is cleared away to make room for the pictures
  queueMicrotask(() => { G.secretGo = false; showCards('MISSING', SECRET_CARDS, () => { buildTitle(); setMode('title'); }); });
}
// a steel cell below ground, seen through its bars. full: the wall already carries a year of scratches
function prisonCell(x, m, full) {
  const steel = mkTex('cut-cell', 64, 64, (g) => {
    g.fillStyle = '#1b2a33'; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = '#10191f'; g.lineWidth = 2; g.strokeRect(1, 1, 62, 62); g.strokeRect(1, 1, 31, 31);
    g.fillStyle = '#3a5563'; for (const [px, py] of [[5, 5], [57, 5], [5, 57], [57, 57], [27, 27], [36, 36]]) g.fillRect(px, py, 2, 2);
    g.fillStyle = 'rgba(80,200,160,.10)'; for (let i = 0; i < 7; i++) g.fillRect((i * 19) % 64, (i * 29) % 50, 2, 14);       // weed and rust runs
  });
  steel.repeat.set(6, 2.5);
  // 11 wide, 4.6 high, 5.2 deep: the back wall is at z -8.2, the bars at z -3
  const Y = -5.8, box = new THREE.Mesh(new THREE.BoxGeometry(11, 4.6, 5.2), new THREE.MeshBasicMaterial({ map: steel, side: THREE.BackSide, fog: false }));
  box.position.set(x, Y + 2.3, -5.6); scene.add(box);
  scene.add(B(11, 0.06, 5.2, 0x16232b, x, Y + 0.02, -5.6), B(2.6, 0.24, 1.0, 0x3a4a55, x - 3.9, Y + 0.5, -7.6), B(0.1, 0.5, 0.9, 0x2a3640, x - 5.0, Y + 0.25, -7.6), B(0.1, 0.5, 0.9, 0x2a3640, x - 2.8, Y + 0.25, -7.6));
  // the window: open sea outside
  const win = pool(scene, x + 3.0, Y + 2.6, -8.16, 1.0, 1.0, 0x35a0ff, 0.75, true); win.material.fog = false;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.1, 6, 18), new THREE.MeshLambertMaterial({ color: 0x4a5a66 })); ring.position.set(x + 3.0, Y + 2.6, -8.12); scene.add(ring);
  // bars across the front
  for (let dx = -5.4; dx <= 5.41; dx += 0.6) scene.add(B(0.08, 4.6, 0.08, 0x0c1216, x + dx, Y + 2.3, -3.05));
  scene.add(B(11, 0.1, 0.1, 0x0c1216, x, Y + 3.6, -3.05), B(11, 0.1, 0.1, 0x0c1216, x, Y + 0.7, -3.05));
  // the way out, in the end wall, behind a gate
  scene.add(B(0.08, 3.2, 1.8, 0x04070a, x + 5.45, Y + 1.6, -5.6));
  m.door = new THREE.Group();
  for (let dz = -0.8; dz <= 0.81; dz += 0.32) m.door.add(B(0.07, 3.2, 0.07, 0x55656f, 0, 1.6, dz));
  m.door.add(B(0.07, 0.1, 1.8, 0x55656f, 0, 2.8, 0), B(0.07, 0.1, 1.8, 0x55656f, 0, 0.6, 0));
  m.door.position.set(x + 5.36, Y, -5.6); scene.add(m.door);
  m.lamp = new THREE.PointLight(0x9fd8ff, 7, 14, 1.2); m.lamp.position.set(x, Y + 3.6, -5.0); scene.add(m.lamp);
  // one scratch on the wall for every day
  m.marks = [];
  for (let i = 0; i < 120; i++) {
    const grp = (i / 5) | 0, k = i % 5, gx = x - 2.4 + (grp % 6) * 0.62, gy = Y + 3.8 - ((grp / 6) | 0) * 0.42;
    const b = k < 4 ? B(0.03, 0.26, 0.02, 0xd8e2e6, gx + k * 0.1, gy, -8.17, true) : B(0.03, 0.5, 0.02, 0xd8e2e6, gx + 0.15, gy, -8.165, true);
    if (k === 4) b.rotation.z = 1.0;
    b.visible = !!full; scene.add(b); m.marks.push(b);
  }
}
// Beachside City a year later: the sea stands over the street, and a small boat carries the two of them
function floodSet(x, m) {
  const H = m.H = 2.5;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(260, 70), new THREE.MeshBasicMaterial({ color: 0x2f86bd, transparent: true, opacity: 0.9 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(x, H, -8); scene.add(sea);
  m.boat = new THREE.Group();
  m.boat.add(B(4.2, 0.3, 1.4, 0x8a5a2e, 0, 0.05, 0), B(4.4, 0.12, 0.12, 0x6b4a2a, 0, 0.26, 0.67), B(4.4, 0.12, 0.12, 0x6b4a2a, 0, 0.26, -0.67), B(0.5, 0.36, 1.1, 0x6b4a2a, 2.2, 0.12, 0), B(0.5, 0.36, 1.1, 0x6b4a2a, -2.2, 0.12, 0));
  scene.add(m.boat);
  m.drift = [[-5.5, -1.5, 0xa9793f], [4.8, 2.6, 0xd32f2f], [7.5, -2.4, 0xa9793f], [-8.5, 2.0, 0x7a8088]].map(([dx, z, c]) => { const b = B(0.8, 0.5, 0.8, c, x + dx, H, z); b.rotation.y = rand(0, 3); scene.add(b); return b; });
  for (const q of m.cast[1].rig.tags.helmet || []) q.visible = false;
}
function floodTick(m, t) {
  const x = m.def.x, H = m.H, bob = Math.sin(t * 1.6) * 0.06;
  m.boat.position.set(x + 0.2 + t * 0.12, H + bob, 1.0); m.boat.rotation.z = Math.sin(t * 1.1) * 0.03;
  m.cast.forEach((f, i) => { f.x = m.boat.position.x + (i ? 1.2 : -1.2); f.z = 1.0; f.y = H + 0.2 + bob; });
  m.drift.forEach((b, i) => { b.position.y = H - 0.12 + Math.sin(t * 1.3 + i * 2) * 0.05; b.rotation.z = Math.sin(t + i) * 0.08; });
}
const FLOOD_CAST = [['hero', -0.75, 1.0, 1, 'idle'], ['nick', 0.75, 1.0, -1, 'idle']];
Object.assign(CARDS, {
  secPrison: { level: 4, x: 60, dur: 9.5, cues: [0, 4.6],
    shots: [
      { t: 3.4, cam: [1.2, -3.4, -0.6], cam2: [0.6, -3.5, -1.3], at: [0.2, -4.0, -7.0], fov: 46 },          // through the bars
      { t: 99, cam: [4.6, -3.6, -3.5], cam2: [4.0, -3.5, -3.7], at: [-1.2, -3.3, -8.2], fov: 46 },          // the wall filling up with days
    ],
    cast: [['hero', -0.6, -6.6, 1, 'crouch', 0.5, { y: -5.8 }]],
    setup(W, m) { prisonCell(m.def.x, m, false); sfx('clang'); },
    act(m, t, dt) {
      const x = m.def.x, [hero] = m.cast;
      if (t > 3.4 && t < 7.4) { const k = kk(t, 3.4, 7.4) * 4, back = Math.floor(k) % 2; run(hero, x + (back ? 1.2 : -2.2), -6.8, x + (back ? -2.2 : 1.2), -6.8, k % 1, dt, 0.7); }      // pacing the cell
      else { pose(hero, 'crouch', 0.5); if (t >= 7.4) hero.face = -1; }
      hero.y = -5.8;
      const days = kk(t, 2.2, 9.0);
      m.marks.forEach((b, i) => { b.visible = i < days * days * m.marks.length; });
      m.lamp.intensity = 4.5 + 2.5 * Math.sin(t * t * 0.55);                 // day and night, faster and faster
      if (Math.random() < 0.25) part(x + 3.0 + rand(-0.7, 0.7), -4.0, -8.1, 0xcfeaff, 0, rand(0.5, 1.1), 0, 0.05, 0.9, true, 0);      // bubbles past the window
      if (cue(m, t, 'drip', 5.0)) sfx('bubble');
    } },
  secNick: { level: 4, x: 60, dur: 8, cues: [0, 3.2],
    shots: [
      { t: 2.4, cam: [-2.4, -3.4, -0.6], cam2: [-1.8, -3.5, -1.2], at: [2.8, -4.0, -6.2], fov: 46 },        // through the bars, towards the gate
      { t: 99, cam: [-4.8, -3.5, -3.6], cam2: [-4.2, -3.5, -3.9], at: [3.6, -4.0, -6.2], fov: 46 },         // inside, as he walks in
    ],
    cast: [['hero', -0.4, -6.8, 1, 'crouch', 0.5, { y: -5.8 }], ['nick', 6.3, -5.6, -1, 'idle', 0, { y: -5.8 }]],
    setup(W, m) { prisonCell(m.def.x, m, true); for (const q of m.cast[1].rig.tags.helmet || []) q.visible = false; },
    act(m, t, dt) {
      const x = m.def.x, [hero, nick] = m.cast;
      if (cue(m, t, 'lock', 1.3)) { sfx('clang'); G.shake = 0.3; }
      if (cue(m, t, 'open', 2.0)) { sfx('chain'); flash(x + 5.2, -4.2, -5.6, 0xffe8b0, 3.5, { tex: 'soft', life: 0.5 }); }
      m.door.position.y = -5.8 + kk(t, 2.0, 2.9) * 3.4;                       // the gate slides up
      if (t < 2.8) { nick.x = x + 6.3; nick.z = -5.6; pose(nick, 'idle'); nick.face = -1; }
      else if (t < 4.6) run(nick, x + 6.3, -5.6, x + 2.4, -6.2, kk(t, 2.8, 4.6), dt, 0.8);
      else { pose(nick, 'idle'); nick.face = -1; }
      if (t < 1.3) pose(hero, 'crouch', 0.5); else if (t < 5.4) { pose(hero, 'idle'); hero.face = 1; } else pose(hero, 'victory', kk(t, 5.4, 6.4) * 0.6);
      hero.y = nick.y = -5.8;
      m.lamp.intensity = 6 + kk(t, 2.0, 3.0) * 3;
    } },
  secFlood: { level: 4, x: 64, dur: 7.5, cues: [0, 3.4],
    shots: [
      { t: 3.6, cam: [0.8, 4.6, 7.6], cam2: [0.5, 5.6, 10.5], at: [0.5, 4.0, 1.0], fov: 40 },               // on the boat as they come up, pulling back
      { t: 99, cam: [-7.5, 6.4, 10.5], cam2: [-6.0, 5.8, 9.5], at: [3.0, 2.6, -5.0], fov: 46 },              // the whole street, under water
    ],
    cast: FLOOD_CAST,
    setup(W, m) { floodSet(m.def.x, m); sfx('splash'); },
    act(m, t) { floodTick(m, t); const [hero, nick] = m.cast; pose(hero, 'idle'); hero.face = t > 1.4 && t < 2.6 ? -1 : 1; pose(nick, 'idle'); nick.face = -1; },
  },
  secYear: { level: 4, x: 64, dur: 6, cues: [0, 2.6],
    shots: [{ t: 99, cam: [-1.2, 5.3, 12.4], cam2: [0, 5.0, 10.6], at: [0.6, 4.3, 1.0], fov: 36 }],
    cast: FLOOD_CAST,
    setup(W, m) { floodSet(m.def.x, m); },
    act(m, t) { floodTick(m, t); const [hero, nick] = m.cast; if (t < 3.6) pose(hero, 'idle'); else pose(hero, 'crouch', 0.5); hero.face = 1; pose(nick, 'idle'); nick.face = -1; },
  },
  secEnd: { level: 4, x: 64, cam: [-7.5, 6.4, 10.5], at: [3.0, 2.6, -5.0], fov: 46, cast: FLOOD_CAST,
    setup(W, m) { floodSet(m.def.x, m); },
    tick(m) { floodTick(m, m.t); } },
});

// ---- the Rival: one regular enemy at a time who has beaten a hero, and comes back for more
// save.rival = { type, v (which face), name, title, hero (who they beat), wins, scars }
function nameTag(f, R) {
  if (f.tag) scene.remove(f.tag);
  const gold = R.wins > 1, c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '30px ' + getComputedStyle(document.body).fontFamily; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 8; g.strokeStyle = '#07070d'; g.strokeText(R.name, 128, 34, 240);
  g.fillStyle = gold ? '#ffc533' : '#ff5a4a'; g.fillText(R.name, 128, 34, 240);
  const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter;
  f.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, fog: false, transparent: true })); f.tag.scale.set(2.6, 0.65, 1); f.tag.renderOrder = 9;
  f.tag.position.set(f.x, -9, f.z);
  scene.add(f.tag);
  haloOn(f, gold ? 0xffc533 : 0xff3a2a);
}
// leaves the fight: an optional gloat, then off the side of the screen
function runOff(f, gloat = 0) {
  scripted(f, 'taunt'); f.safe = true; f.gloat = gloat;
  const side = f.x >= G.camX ? 1 : -1;
  f.script = (q, dt) => {
    q.state = 'move'; q.gloat -= dt;
    if (q.gloat > 0) { q.pose = 'taunt'; q.vx = q.vz = 0; q.face = Math.sign(G.player.x - q.x) || 1; return; }
    q.pose = 'walk'; q.entering = 'gone'; q.face = side; q.vx = side * 7; q.vz = 0;
    if (Math.abs(q.x - G.camX) > VIEW + 3) removeFighter(q);
  };
}
// a hero has just been knocked out: whoever did it is remembered (or, if it was the rival again, promoted)
function rivalWin(p) {
  const T = G.tale;
  let f = T.by, R = save.rival;
  const ok = (e) => e && e.alive && e.team === 'enemy' && !e.boss && !e.safe && !e.ally && e.fuse === undefined && e.state !== 'dead' && ENEMIES[e.type];
  if (!ok(f)) f = G.fighters.filter((e) => ok(e) && Math.hypot(e.x - p.x, e.z - p.z) < 7).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  if (!f) return;
  if (f.rival && R) { R.wins++; R.title = 'THE UNBEATEN'; }
  else if (R) return;                                  // there is only ever one rival
  else {
    R = save.rival = { type: f.type, v: f.def.look.v || 0, name: pick(RIVALS.names[f.def.look.kind] || ['NOBODY']), title: Math.random() < 0.5 && RIVALS.hero[p.def.id] ? RIVALS.hero[p.def.id] : pick(RIVALS.titles), hero: p.def.id, wins: 1, scars: 0 };
    T.made = true;
  }
  store();
  f.rival = true; nameTag(f, R);
  banner(rname(R), R.wins > 1 ? 'beat you again!' : 'will remember this!', 3); sfx('roar');
  runOff(f, 1.5);
}
// the rival walks in: bigger, tougher, named, and with every attack unlocked once promoted
function dressRival(f) {
  const R = save.rival;
  if (!R) return;
  f.rival = true;
  f.hp = f.maxHp = Math.round(f.maxHp * (2.2 + 0.5 * (R.wins - 1) + 0.4 * R.scars));
  f.def.dmg *= 1.15 + 0.12 * (R.wins - 1); f.def.score = 1500;
  f.scale *= 1.15; f.rig.root.scale.multiplyScalar(1.15); f.radius *= 1.15;
  if (R.wins > 1 && f.def.extra) f.def.extra = f.def.extra.map(([m]) => [m, 0]);
  nameTag(f, R);
  banner(rname(R), R.scars ? 'is back, and angry!' : 'is back!', 3); sfx('roar'); G.shake = Math.max(G.shake, 0.3);
}
// beaten a second time: gone for good
function rivalEnd(t) {
  const R = save.rival;
  if (!R) return;
  save.rival = null; save.beaten = (save.beaten || 0) + 1; store();
  G.score += 5000;
  for (const q of G.players) if (isTarget(q)) q.hp = q.maxHp;
  banner(`${R.name} IS FINISHED`, '+5000 and a full heal', 3); sfx('super');
  burst(t.x, 1.4, t.z, 0xffc533, 20, 7, 0.2, true);
}

// ---------------------------------------------------------------- level 5 finale: Flying Evil Shark Robot
// It hovers over the back of the plaza and sends down five waves of bots, with a missile barrage after each one. Then it
// slams down on the plaza, Evil Shark jumps out to fight, and once beaten climbs back in for one last getaway.
const HOVER_Y = 3.3, HOVER_Z = -9.6, LAND_Z = -8.6, REST_Y = 0.15 + 1.28 * ROBOT;
const smoke = (x, y, z, size = 0.7, dark = true) => flash(x + rand(-0.2, 0.2), y, z, dark ? pick([0x2a2a30, 0x3a3a42, 0x4a4a52]) : 0xd8d8d8, size, { tex: 'soft', solid: true, life: rand(0.7, 1.2), grow: 2.2, op: 0.6, vx: rand(-0.4, 0.4), vy: rand(0.9, 1.9) });
const pop = (x, y, z, size) => {
  flash(x, y, z, 0xffaa22, size, { tex: 'soft', life: 0.28 }); flash(x, y, z, 0xffffff, size * 0.6, { life: 0.18 }); flash(x, y, z, 0xffd27a, size * 0.5, { tex: 'ring', life: 0.3, grow: 2.5 });
  for (let i = 0; i < 6; i++) part(x, y, z, pick([0xffd23f, 0xff8a1a, 0xf2f2f2, 0x6a6470]), rand(-5, 5), rand(1, 7), rand(-3, 3), size * 0.07, 0.9, i < 3);
  sfx('boom'); G.shake = Math.max(G.shake, 0.3);
};
const seatOf = (R) => { const a = R.at('seatA'), b = R.at('seatB'); return a.z > b.z ? a : b; };     // the cockpit on the side facing the fight

function startFinale(a) {
  const R = makeSharkRobot();
  scene.add(R.root, R.beam, R.pool, R.shadow);
  G.finale = {
    // story: with the crystals smashed it has one wave fewer in it
    ph: 'arrive', t: 0, wave: got(3) === 'A' ? 1 : 0, R, cx: a.cx, hx: a.cx + 1, x: a.cx + 16, y: 9, z: -58, yaw: -Math.PI / 2 - 0.3, pitch: 0, roll: 0,
    ax: G.player.x, az: G.player.z, shots: 0, list: [], total: 1, potT: 9, fxT: 0, landed: false, pilot: null, gone: false,
    light: { x: a.cx, y: 2.6, z: 1.5, color: 0xfff2c0, power: 0 },
  };
  G.world.lights.push(G.finale.light);
  $('boss').classList.remove('hide'); $('boss').classList.add('waves');
  bossFace(snapshot(renderer, 'robot', makeSharkRobot().root, [4.0, 0, 0], [7.4, 1.2, 8.6], 0xc01818), 'SHARK ROBOT');
  banner('FINAL BOSS', 'FLYING EVIL SHARK ROBOT', 3);
  sfx('flyover');
}

function finaleWave() {
  const F = G.finale, L = G.level;
  F.wave++; F.ph = 'wave'; F.t = 0; F.potT = rand(4, 6);
  const types = [];
  const n = Math.max(2, 2 + F.wave + (got(1) === 'A' ? -1 : got(1) === 'B' ? 1 : 0));      // story test build: Nick switched some off, or the factory never stopped
  for (let i = 0; i < n; i++) types.push(i % 3 === 2 ? L.mooks[1] : L.mooks[0]);
  F.total = types.length;
  queueWave(G.arena, types);
  banner(`WAVE ${F.wave} / 5`, '', 1.5);
}

// the bots drop out of its belly bay, climb up out of the storm drain, or run in from the street
function finaleSpawn(type) {
  const F = G.finale, sw = G.world.sewer, r = Math.random();
  if (r < 0.5) {
    const b = F.R.at('bay');
    const f = spawnEnemy(type, b.x, b.z, 'bay');
    f.y = b.y; f.state = 'air'; f.bayT = 0;
    f.bay = [b.x, b.y, b.z, clamp(b.x + rand(-4.5, 4.5), F.cx - VIEW + 1, F.cx + VIEW - 1), rand(-2.6, 2.4), 0.95, 1.0];
    F.bayT = 0.8;
  } else if (r < 0.72 && sw) spawnEnemy(type, sw.x + rand(-0.5, 0.5), sw.z + 0.2, 'door');
  else spawnEnemy(type, F.cx + (Math.random() < 0.5 ? -1 : 1) * (VIEW + rand(3.4, 4.6)), rand(-2.5, 3), 'side');
}

function robotMissile(x, z, from, delay = 1.15) {
  const m = G.finale.R.at(from);
  flash(m.x, m.y, m.z, 0xffc84a, 2.4, { tex: 'soft', life: 0.15 });
  for (let i = 0; i < 3; i++) smoke(m.x, m.y, m.z, 0.6, false);
  sfx('launch');
  strike({ x, z, r: 1.4, delay, dmg: 14, hurts: 'player', kind: 'missile', from: [m.x, m.y, m.z], arc: 2.6 });
}

function updateFinale(dt) {
  const F = G.finale;
  $('hud').classList.toggle('cine', !!F && ['arrive', 'roar', 'board', 'liftoff', 'flee'].includes(F.ph));
  if (!F || F.ph === 'done') return;
  F.t += dt; F.fxT -= dt;
  const R = F.R, p = G.player, W = G.world, t = G.time;
  const to = (k, want, sp) => { F[k] += (want - F[k]) * Math.min(1, dt * sp); };
  const hover = () => {
    to('x', F.hx + Math.sin(t * 0.5) * 2.2, 1.5); to('y', HOVER_Y + Math.sin(t * 1.7) * 0.18, 2); to('z', HOVER_Z, 2);
    to('yaw', -Math.PI, 3); to('roll', Math.sin(t * 1.1) * 0.05, 3); to('pitch', Math.sin(t * 0.8) * 0.03, 3);
    R.thrust = 1; R.spot = 1; R.sway = 1;
  };
  const wreckSmoke = (rate) => {
    if (F.fxT > 0) return;
    F.fxT = rate;
    const e = R.at(pick(['engineA', 'engineB', 'top', 'top']));
    smoke(e.x + rand(-0.6, 0.6), e.y, e.z, rand(0.8, 1.4));
    if (Math.random() < 0.25) { const n = R.at(pick(['top', 'mouth', 'engineA'])); spark(n.x + rand(-1, 1), n.y, n.z + 0.4, false, 0xffe14a); }
  };
  to('ax', clamp(p.x, F.cx - VIEW, F.cx + VIEW), 2.5); to('az', p.z, 2.5);
  R.bay = 0;

  switch (F.ph) {
    case 'arrive': {
      // in from far out over the sea, banking round to hang over the plaza
      const k = clamp(F.t / 3.2, 0, 1), e = 1 - Math.pow(1 - k, 3), turn = smooth((k - 0.45) / 0.55);
      F.x = lerp(F.cx + 16, F.hx, e); F.z = lerp(-58, HOVER_Z, e); F.y = lerp(9, HOVER_Y, e) + Math.sin(k * Math.PI) * 1.2;
      F.yaw = lerp(-Math.PI / 2 - 0.3, -Math.PI, turn); F.roll = Math.sin(clamp((k - 0.45) / 0.55, 0, 1) * Math.PI) * 0.4; F.pitch = -0.12 * (1 - k);
      R.thrust = 1; R.spot = k > 0.75 ? 1 : 0;
      if (k >= 1) { F.ph = 'roar'; F.t = 0; sfx('roar'); G.shake = 0.7; }
      break;
    }
    case 'roar':
      hover(); R.jaw = F.t < 1.2 ? 1 : 0; R.heat = F.t < 1.2 ? 0.8 : 0;
      if (F.t < 1.2) G.shake = Math.max(G.shake, 0.2);
      if (F.t > 1.7) finaleWave();
      break;
    case 'wave':
      hover();
      F.bayT = (F.bayT || 0) - dt; R.bay = G.arena.queue.length || F.bayT > 0 ? 1 : 0;
      // from the third wave on it takes pot shots while its troops fight
      F.potT = F.wave >= 3 ? F.potT - dt : 9;
      R.jaw = F.potT < 0.5 ? 1 : 0; R.heat = F.potT < 0.5 ? 0.8 : 0;
      if (F.potT <= 0) { F.potT = rand(5, 7); robotMissile(p.x, p.z, 'mouth', 1.25); }
      if (!G.arena.queue.length && !foesAlive() && F.t > 1) {
        F.ph = 'missiles'; F.t = 0; F.shots = 0; F.pods = F.wave % 2 === 0;
        if (F.pods) {
          // the wing pods lay a pattern across the whole plaza: stand in the gaps
          const dir = Math.random() < 0.5 ? 1 : -1;
          F.list = [];
          for (let i = 0; i < 6; i++) for (const z of i % 2 ? [0.2] : [-2.2, 2.6]) F.list.push([F.cx + dir * (-5.25 + i * 2.1), z]);
        } else F.list = Array(4 + F.wave * 2).fill(null);
        banner(F.pods ? 'MISSILE PODS!' : 'MISSILES!', '', 1.2); sfx('warn');
      }
      break;
    case 'missiles': {
      hover();
      const n = F.list.length, gap = F.pods ? 0.2 : 0.3, firing = F.shots < n;
      R.jaw = !F.pods && firing ? 1 : 0; R.heat = firing ? 1 : 0;
      if (firing && F.t > 0.9 + F.shots * gap) {
        const q = F.list[F.shots];
        if (q) robotMissile(q[0], q[1], F.shots % 2 ? 'podA' : 'podB', 1.3);
        else robotMissile(clamp(p.x + rand(-3, 3), F.cx - VIEW, F.cx + VIEW), clamp(p.z + rand(-2, 2), -3.2, 3.4), 'mouth');
        F.shots++;
      }
      if (!firing && F.t > 0.9 + n * gap + 1.8) {
        if (F.wave < 5) { finaleWave(); break; }
        F.ph = 'slam'; F.t = 0; banner('LOOK OUT!', '', 1.6); sfx('warn'); sfx('roar');
        strike({ x: F.hx, z: -3.6, r: 4.6, delay: 1.75, dmg: 26, hurts: 'player', kind: 'slam' });
      }
      break;
    }
    case 'slam':
      R.spot = 0;
      if (!F.landed) {
        to('x', F.hx, 4); to('z', LAND_Z, 4); to('yaw', -Math.PI, 4); to('roll', 0, 4);
        if (F.t < 1.5) { to('y', 5.4, 3); to('pitch', 0.3, 4); R.jaw = 1; R.heat = 1; R.thrust = 1; }      // rears up...
        else { F.y -= dt * 21; to('pitch', -0.12, 10); R.thrust = 0.2; }                                 // ...and drops
        if (F.t >= 1.5 && F.y <= REST_Y) {
          F.landed = true; F.landT = F.t; F.y = REST_Y; F.x = F.hx; F.z = LAND_Z;
          R.thrust = 0; R.jaw = 0.45; R.heat = 0; R.sway = 0; R.burn();
          G.shake = 1.1; G.white = 0.5; sfx('crash');
          groundRing(F.x, -5.2, 0xffffff, 13, 0.6);
          for (let i = 0; i < 14; i++) dust(F.x + rand(-7, 7), rand(-5.4, -3.8), 2);
          for (let i = 0; i < 24; i++) part(F.x + rand(-6, 6), 0.4, LAND_Z + rand(1, 3.4), pick([0xd8cfc4, 0x9a9388, 0x6a6d76, 0xe0a81c]), rand(-6, 6), rand(4, 12), rand(1, 6), rand(0.15, 0.4), 1.5);
          if (W.smashFountain) W.smashFountain();
          const cr = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: TEX.soft, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false, fog: false }));
          cr.rotation.x = -Math.PI / 2; cr.position.set(F.x, 0.175, LAND_Z); cr.scale.set(19, 8, 1); cr.renderOrder = 1; scene.add(cr);
        }
      } else {
        to('roll', -0.12, 6); to('pitch', -0.04, 6);
        wreckSmoke(0.1);
        if (F.t > F.landT + 0.5) R.canopy = 1;
        if (F.t > F.landT + 1.0) {
          // the cockpit lifts and Evil Shark jumps out
          const s = seatOf(R);
          const b = spawnEnemy('sharkpilot', s.x, s.z, 'bay');
          b.y = s.y; b.state = 'air'; b.bayT = 0; b.bay = [s.x, s.y, s.z, F.cx - 2.4, -1.2, 1.0, 2.6]; b.cd = 1.6;
          if (got(3) === 'B') b.hp = b.maxHp = Math.round(b.maxHp * 1.25);            // story test build: he kept his crystals
          G.boss = b; bossFace(portrait(renderer, b.def.look, 0xc01818), b.def.name); $('boss').classList.remove('waves');
          G.cine = { t: 0, dur: 2.0, f: b };
          F.ph = 'duel'; F.t = 0; banner('EVIL SHARK', 'comes out to fight!', 2.2); sfx('warn');
        }
      }
      break;
    case 'duel': {
      wreckSmoke(0.16);
      const b = G.boss;
      if (b && b.state === 'reboard') {
        F.ph = 'board'; F.t = 0; F.pilot = b; b.pose = 'hurt'; b.poseT = 0;
        G.hitstop = 0.3; G.slowT = 1.1; G.white = 1; G.shake = 0.6; sfx('boom');
        burst(b.x, 1.5, b.z, 0xffe14a, 24, 7, 0.25, true);
        banner('EVIL SHARK', 'runs back to the robot!', 2.4);
      }
      break;
    }
    case 'board': {
      const f = F.pilot;
      wreckSmoke(0.16);
      if (F.t < 0.7) { f.pose = 'hurt'; f.y = Math.max(0, f.y - dt * 9); F.from = [f.x, f.y, f.z]; }
      else if (!f.hidden) {
        // jets back up into the cockpit
        const k = clamp((F.t - 0.7) / 0.9, 0, 1), s = seatOf(R);
        f.pose = 'air'; f.face = Math.sign(s.x - F.from[0]) || 1;
        f.x = lerp(F.from[0], s.x, k); f.z = lerp(F.from[2], s.z, k); f.y = lerp(F.from[1], s.y - 1.2, k) + Math.sin(k * Math.PI) * 2.2;
        part(f.x, f.y + 1.2, f.z, Math.random() < 0.5 ? 0xffd23f : 0xff8a1a, rand(-1, 1), rand(-4, -1), rand(-0.5, 0.5), 0.16, 0.4, true, 0);
        if (k >= 1) { f.hidden = true; R.canopy = 0; sfx('pick'); }
      }
      if (F.t > 2.3) { F.ph = 'liftoff'; F.t = 0; sfx('roar'); if (G.tale) { G.tale.notes.push(['CLUE', ROUTES[4].clue]); G.tale.noteT = 0; } }
      break;
    }
    case 'liftoff': {
      // it drags itself back into the air, smoking, and turns for the open sea
      const k = clamp(F.t / 2.4, 0, 1);
      R.thrust = 0.4 + Math.random() * 0.7; R.sway = 1; R.jaw = 0.2;
      F.y = REST_Y + 3.2 * smooth(k) + Math.sin(t * 31) * 0.04;
      to('roll', Math.sin(t * 7) * 0.09, 5); to('pitch', 0.1, 3);
      F.yaw = -Math.PI - (Math.PI / 2) * smooth((k - 0.3) / 0.7);
      wreckSmoke(0.07);
      if (k < 0.5 && Math.random() < 0.5) dust(F.x + rand(-5, 5), rand(-5.4, -4), 1);
      if (k >= 1) { F.ph = 'flee'; F.t = 0; F.pops = 0; F.hit = false; banner('EVIL SHARK', 'flies off in the robot...', 2); }
      break;
    }
    case 'flee': {
      if (!F.gone) {
        if (!F.hit) {
          // limping away over the water, coming apart as it goes
          F.z -= dt * (3 + F.t * 9); F.y += dt * 0.5; F.roll = Math.sin(t * 6) * 0.14; R.thrust = 0.3 + Math.random() * 0.8;
          wreckSmoke(0.05);
          if (F.t > 0.5 + F.pops * 0.45 && F.pops < 2) { F.pops++; const e = R.at(F.pops % 2 ? 'engineA' : 'top'); pop(e.x, e.y, e.z, 4 + F.pops * 2); }
          if (F.t > 1.6) {
            F.hit = true; F.vy = 2.5; F.pt = 0; F.ej = [F.x, F.y + 1.5, F.z];
            pop(F.x, F.y, F.z, 14); G.white = 0.7; G.shake = 0.8; sfx('crash');
            banner('THE ROBOT IS GOING DOWN!', '', 2.2);
          }
        } else {
          // engines gone: it noses over into the sea
          F.vy -= dt * 9; F.y += F.vy * dt; F.z -= dt * 9; F.pitch -= dt * 0.75; F.roll += dt * 1.4; R.thrust = 0; R.sway = 0;
          if (F.fxT <= 0) { F.fxT = 0.05; smoke(F.x, F.y + 1, F.z, 2.4); flash(F.x + rand(-2, 2), F.y + rand(-1, 1), F.z, 0xff8a1a, rand(2, 4), { tex: 'soft', life: 0.25 }); }
          if (F.y < -0.6) {
            F.gone = true; scene.remove(R.root, R.beam, R.pool, R.shadow);
            flash(F.x, 1.5, F.z, 0xffffff, 16, { tex: 'soft', life: 0.4 }); flash(F.x, 0.5, F.z, 0x9fe0ff, 12, { tex: 'ring', life: 0.6, grow: 3 });
            for (let i = 0; i < 26; i++) part(F.x + rand(-3, 3), 0, F.z, i % 3 ? 0xdff4ff : 0x9fe0ff, rand(-5, 5), rand(9, 22), rand(-2, 2), rand(0.4, 0.9), 1.8, true);
            G.shake = 0.7; sfx('crash'); sfx('splash');
          }
        }
      }
      if (F.hit) {
        // Evil Shark bails out, jets back to the plaza and dives down the storm drain
        // story test build: he lands where he can be reached and takes a moment longer over it. Hit him then and he is caught.
        const T = G.tale, f = F.pilot, sw = W.sewer, lx = sw.x + 2.2, lz = T ? Math.max(sw.z + 0.7, W.zMin + 0.4) : sw.z + 0.7, GY = 0.15, more = T ? 1.3 : 0;
        F.pt += dt;
        if (F.caught) {
          f.pose = 'down'; f.poseT = 1; f.y = Math.max(0, f.y - dt * 3); F.ct += dt;
          if (F.ct > 1.8 && F.gone) { f.safe = true; f.team = 'none'; F.light.power = 0; F.ph = 'done'; }
        } else if (F.pt < 1.9) {
          const k = F.pt / 1.9;
          f.hidden = false; f.pose = 'air'; f.face = -1;
          f.x = lerp(F.ej[0], lx, k); f.z = lerp(F.ej[2], lz, k); f.y = lerp(F.ej[1], GY, k * k) + Math.sin(k * Math.PI) * 2.2;
          part(f.x + 0.3, f.y + 1.2, f.z, Math.random() < 0.5 ? 0xffd23f : 0xff8a1a, rand(-1, 1), rand(-3, 0), rand(-2, 0), 0.16, 0.4, true, 0);
        } else if (!F.down) {
          F.down = true; f.x = lx; f.z = lz; f.y = GY;
          dust(lx, lz, 10); groundRing(lx, lz, 0xffd23f, 4, 0.5); G.shake = Math.max(G.shake, 0.4); sfx('boom');
          banner('EVIL SHARK', T ? 'heads for the storm drain!' : 'escapes into the sewers!', 3);
        } else if (F.pt < 3.3 + more) { f.pose = F.pt < 2.2 ? 'crouch' : 'taunt'; f.poseT = clamp((F.pt - 2.2) / 1.1, 0, 1); f.face = Math.sign(p.x - f.x) || 1; f.y = GY; f.catchable = !!T; }
        else if (F.pt < 3.9 + more) {
          const k = (F.pt - 3.3 - more) / 0.6;
          f.catchable = false;
          f.pose = 'air'; f.face = -1; f.x = lerp(lx, sw.x, k); f.z = lerp(lz, sw.z, k); f.y = GY + Math.sin(k * Math.PI) * 1.5;
        } else {
          f.x = sw.x; f.z = sw.z; f.y = GY; f.sink = (F.pt - 3.9 - more) * 10;
          if (!F.plop) { F.plop = true; burst(sw.x, 0.4, sw.z, 0x7dff6b, 16, 5, 0.16, true); flash(sw.x, 0.6, sw.z, 0x7dff6b, 3, { tex: 'soft', life: 0.3 }); sfx('splash'); if (T) setOutcome(4, 'B'); }
          if (f.sink > 4.6 && F.gone) { removeFighter(f); F.light.power = 0; F.ph = 'done'; }
        }
      }
      break;
    }
  }
  if (F.gone) return;
  R.root.position.set(F.x, F.y, F.z); R.root.rotation.set(F.roll, F.yaw, F.pitch);
  R.aim[0] = F.ax; R.aim[1] = F.az < -3.9 ? 0.15 : 0.02; R.aim[2] = F.az;
  R.update(t, dt);
  F.light.x = F.ax; F.light.z = F.az + 1.2; F.light.power = 0.55 * R.cur.spot;
}

// ---------------------------------------------------------------- level hazards (the "Dangers" list)
function updateHazards(dt) {
  const W = G.world, p = G.player, hz = G.level.hazards;
  for (const b of W.boats) {
    for (const f of G.fighters) {
      if (!isTarget(f) || f.y > 1.2 || Math.hypot(f.x - b.x, f.z - b.z) > 0.95 || (f.propCd || 0) > G.time) continue;
      f.propCd = G.time + 0.8;
      damage(f, 9, Math.sign(f.x - b.x) || 1, { down: true, knock: 4 });
      f.vz = 0; f.z = Math.max(f.z, -2.2);
    }
  }
  if (G.tsu > 0) {
    G.tsu -= dt;
    if (G.tsu <= 0) {
      const sewer = G.level.theme === 'sewer';             // in the tunnels it is a surge of sewer water
      banner(sewer ? 'WATER SURGE!' : 'TSUNAMI!', 'JUMP!', 1.4); sfx('warn'); G.shake = Math.max(G.shake, 0.3); addWave(G.camX + 17, -1, 9, sewer ? 11 : 14, 'all', sewer ? 0x4fc79a : 0x2a8fd6); G.tsuBack = 3.2;
    }
  }
  if (G.tsuBack > 0) { G.tsuBack -= dt; if (G.tsuBack <= 0) W.tideWant = 0; }
  if (!hz.length || !isTarget(p)) return;
  G.hzT -= dt;
  if (G.hzT > 0) return;
  G.hzT = rand(3.2, 5.5);
  G.hzN++;
  const kind = hz[G.hzN % hz.length];
  const nearX = () => clamp(p.x + rand(-4, 4), G.camX - VIEW, G.camX + VIEW);
  if (kind === 'fire') {
    for (let i = 0; i < 2; i++) strike({ x: i ? nearX() : p.x, z: i ? rand(-3, 3.2) : p.z, r: 1.2, delay: 1.2 + i * 0.3, dur: 1.1, dmg: 10, kind: 'fire', color: 0xff7a1a });   // lands and keeps burning for a moment
  } else if (kind === 'steam') {
    const xs = W.steamXs.filter((x) => Math.abs(x - G.camX) < VIEW + 1);
    if (xs.length) {
      const x = pick(xs), pipe = W.steamPipes.find((sp) => sp.x === x);
      if (pipe) pipe.shake = 1.0;                       // the pipe rattles and hisses before it blows
      strike({ x, hw: 0.7, z1: 1.2, delay: 1.0, dur: 1.3, dmg: 8, kind: 'steam', color: 0xffffff, down: false }); sfx('break');
    }
  } else if (kind === 'tentacle') {
    const tx = p.x + rand(-1.5, 1.5);
    strike({ x: tx, hw: 0.8, z1: 4.2, delay: 1.3, dmg: 14, kind: 'tentacle', color: 0x9a6ad0 });
    W.krakenAlert = 1.6; W.krakenX = tx; sfx('warn');
    G.hzT = rand(8, 12);   // kraken slams are rare
  } else if (kind === 'tsunami') {
    // the sea drains away from the beach, then the wave comes through
    if (G.hzN % 2 === 0) { W.tideWant = 1; G.tsu = 1.9; banner('THE TIDE IS GOING OUT...', '', 1.5); sfx('warn'); G.hzT = 9; }
  } else if (kind === 'surge') {
    // stage 6 with the valves open: the pipes rumble, then a wave comes down the tunnel. Not during the countdown, which has its own.
    if (G.race) { G.hzT = 4; return; }
    G.tsu = 1.9; banner('THE PIPES ARE RUMBLING...', 'a surge is coming', 1.5); sfx('warn'); G.shake = Math.max(G.shake, 0.2); G.hzT = rand(13, 17);
  } else if (kind === 'laser') {
    // a shark sniper leans out of an upstairs window, takes aim, and fires down at the street
    const want = p.x + rand(-2, 2), sx = W.sniperAt ? W.sniperAt(want, 1.2) : want; if (W.sniperAt) G.sniperT = 2.7;
    strike({ x: sx, hw: 0.5, z1: 4, delay: 1.2, dur: 0.25, dmg: 12, kind: 'laser' });
    G.hzT = rand(8, 12);   // window snipers are rare
  }
}

// ---------------------------------------------------------------- frame
function poseOf(f) {
  switch (f.state) {
    case 'attack': return f.isPlayer ? [f.atk.pose, f.st / f.atk.dur] : ['atk1', f.st / f.dur];
    case 'air': return [f.airAtk ? (f.isPlayer ? MOVES[f.def.id].air.pose : 'airkick') : 'air', (f.vy + 10) / 20];
    case 'hurt': return [f.hurtPose || 'hurt', 0];
    case 'idle': case 'walk': return [f.landT > 0 ? 'crouch' : f.state, 0];
    case 'down': case 'dead': return ['down', f.st / 0.25];
    case 'getup': return ['getup', f.st / f.dur];
    case 'special': case 'super': case 'move': return [f.pose, f.st / (f.dur || 1)];
    case 'rise': return ['super', 0];
    case 'held': return [f.hold && f.hold.kind === 'bubble' ? 'air' : 'hurt', 0.5];
    case 'flyoff': return ['air', 0];
    case 'reboard': return [f.pose || 'air', f.poseT || 0];
    default: return [f.state, 0];
  }
}

function syncFighter(f) {
  const r = f.rig.root;
  const up = G.vs ? f.base : 0;          // versus: drawn on its own floor
  standOn(f);
  if (f.isPlayer && LIVE[f.def.id]) LIVE[f.def.id](f, f.rig.tags);           // a hero whose body changes with its moves (grows, stretches, hides inside something)
  const rise = f.state === 'rise' ? -1.9 * (1 - f.st / f.dur) : 0;
  r.position.set(f.x, f.y + up + rise - (f.sink || 0), f.z);
  r.rotation.y = f.yaw ?? (f.face > 0 ? 0 : Math.PI);
  r.rotation.z = f.tumble || 0;
  if (f.tumble) { const h = 0.6 * f.scale; r.position.x += f.face * h * Math.sin(f.tumble); r.position.y += h * (1 - Math.cos(f.tumble)); }
  const [pose, p] = poseOf(f);
  poseRig(f.rig, pose, f.anim, p);
  setFlash(f.rig, f.flashT > 0 || (f.telegraph && Math.floor(G.time * 14) % 2 === 0));
  const blink = f.invuln > 0 && !(f.shieldT > 0) && f.state !== 'super' && Math.floor(G.time * 20) % 2 === 0;
  r.visible = !f.hidden && !blink && !(f.state === 'dead' && f.groundT > 0.5 && Math.floor(G.time * 16) % 2 === 0);
  r.updateMatrixWorld(true);
  const showCast = r.visible && f.state !== 'rise' && f.y < 6 && !(f.sink > 0.05) && opt().gfx !== 'low';
  let cm = castM;
  if (up) { const k = (0.035 + up) / 0.035, e = castUp.copy(castM).elements; e[12] *= k; e[13] *= k; e[14] *= k; cm = castUp; }      // on a platform, the shadow falls on the platform
  for (const c of f.casts) { c.sm.visible = showCast; if (showCast) c.sm.matrix.multiplyMatrices(cm, c.src.matrixWorld); }
  const s = f.radius * 1.9 * Math.max(0.4, 1 - f.y * 0.12);
  f.shadow.position.set(f.x, up + 0.03, f.z); f.shadow.scale.setScalar(s);
  f.shadow.visible = !f.hidden && f.state !== 'rise' && f.state !== 'flyoff' && f.y < 3 && !(f.sink > 0.05);
  if (f.ring) {
    f.ring.position.set(f.x, up + 0.045, f.z); f.ring.rotation.z += 0.012;
    f.ring.material.opacity = (0.55 + 0.2 * Math.sin(G.time * 3)) * Math.max(0, 1 - f.y * 0.5);
    f.ring.visible = f.state !== 'dead';
  }
  if (f.orbit) f.orbit.forEach((g, i) => {
    const a = G.time * 3 + i * Math.PI;
    g.position.set(f.x + Math.cos(a) * 1.3 * f.scale, f.y + up + (0.2 + 1.3 * (f.orbitUp ?? 1)) * f.scale + Math.sin(G.time * 5 + i) * 0.1, f.z + Math.sin(a) * 0.8 * f.scale);
    g.rotation.y = -a; g.visible = !f.hidden && f.alive;
  });
  if (f.bar) {
    f.barT -= 1 / 60;
    const on = f.barT > 0 && f.alive && f.state !== 'dead', k = clamp(f.hp / f.maxHp, 0, 1), w = 1.05, y = f.y + up + 2.2 * f.scale + (f.def.look.kind === 'crab' ? -0.5 : 0);
    f.bar.back.visible = f.bar.fill.visible = on;
    if (on) {
      f.bar.back.position.set(f.x, y, f.z); f.bar.back.scale.set(w + 0.07, 0.17, 1);
      f.bar.fill.position.set(f.x - w / 2, y, f.z); f.bar.fill.scale.set(Math.max(0.001, w * k), 0.1, 1);
      f.bar.fill.material = FOE_FILL[k > 0.6 ? 2 : k > 0.3 ? 1 : 0];
    }
  }
  const tags = f.rig.tags;
  if (tags.blade) { const on = f.bladeOn || f.state === 'attack' || (f.state === 'air' && f.airAtk) || f.state === 'victory'; for (const m of tags.blade) m.visible = on; }
  if (tags.flame) for (const m of tags.flame) { m.visible = true; m.scale.y = 0.7 + Math.random() * 0.6; }
  if (tags.jet) { const on = f.y > 0.05 || f.state === 'super' || (f.state === 'attack' && f.atk.lunge > 7); for (const m of tags.jet) { m.visible = on; m.scale.y = 0.75 + Math.random() * 0.5; } }
  // glowing parts (goggles, chest emblem) burn brighter as the power bar fills
  if (f.rig.pulse.length) {
    const k = !f.isPlayer ? 1 : G.power >= 100 ? 0.8 + 0.2 * Math.sin(G.time * 18) : 0.4 + 0.5 * (G.power / 100);
    for (const q of f.rig.pulse) q.mat.color.copy(q.base).multiplyScalar(k);
  }
  if (G.vs) leave();
}

function updateLamps() {
  const W = G.world;
  if (!G.lamps.length) return;
  const near = W.lights.map((l) => [Math.abs(l.x - G.camX), l]).sort((a, b) => a[0] - b[0]);
  G.lamps.forEach((pl, i) => {
    const e = near[i];
    if (!e) { pl.intensity = 0; return; }
    const k = Math.max(0, 1 - e[0] / 9);
    pl.position.set(e[1].x, e[1].y, e[1].z); pl.color.setHex(e[1].color); pl.intensity = 16 * e[1].power * k * k;
  });
}

// ---------------------------------------------------------------- versus: two heroes against each other on the rooftop ring
// A match is the best of three rounds. G.vs.ph says where a round is: 'intro' (the round is called, nobody can move or
// be hurt), 'fight' (the clock runs), 'ko' (it is settled: the winner poses, then the next round or the winner's screen)
// and 'end' (the winner's screen is up).
function loadVersus() {
  clearScene();
  if (camera.view) camera.clearViewOffset();
  G.menu = null;
  G.cine = null; G.clearZoom = 0; G.camLift = 0; G.anger = null; $('boss').classList.remove('waves', 'angry', 'furious'); $('boss').classList.add('hide');
  G.arenaIdx = 0; G.arena = null; G.boss = null; G.finale = null; G.race = null; G.tale = null; G.rare = null;
  G.level = { name: 'ROOFTOP RING', hazards: [] };
  G.vs = { t: 0, round: 1, wins: [0, 0], ph: 'intro', pt: 0, lead: 0, clock: VS_TIME, winner: -1, keep: null }; leave();
  // who is at the controls of each side: null for a person, or a computer opponent (player 1's side only ever has one in a test)
  G.vs.cpu = (G.cpuTest || [0, vsCpu()]).map((lv) => (lv ? makeCpu(lv) : null));
  const W = G.world = buildRing(scene);
  setShadowDir(W.sunOff); CAST.opacity = 0.42;
  W.fx = FXAPI;
  G.lamps = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 10, 1.6); scene.add(l); return l; });
  G.vs.keep = new Set(scene.children);            // the arena itself: all that is left standing between rounds
  G.camX = W.cx; G.minX = W.cx - VIEW; G.maxX = W.cx + VIEW;
  input.coop = !G.vs.cpu[1]; input.online = net.p2;          // against the computer, every key and every controller is player 1's
  G.players = [];
  vsRound();
  const [p, p2] = G.players;
  document.body.dataset.vs = '1';
  $('p2').classList.remove('hide'); $('p2').classList.remove('down'); $('me').classList.remove('down');
  $('pname').textContent = p.def.name; $('stage').style.setProperty('--hero', css(RING[p.def.id]));
  $('pface').style.backgroundImage = `url(${portrait(renderer, p.def.look, RING[p.def.id])})`;
  $('p2name').textContent = p2.def.name; $('stage').style.setProperty('--hero2', css(RING[p2.def.id]));
  $('p2face').style.backgroundImage = `url(${portrait(renderer, p2.def.look, RING[p2.def.id])})`;
  G.score = 0; G.lives = 0; HUD.lives = 0; $('lives').textContent = '';
  G.hits = 0; G.levelT = 0; G.combo = 0; G.comboT = 0; G.comboMax = 0; G.bossGhost = 1;
  $('hint').classList.add('hide'); G.hintT = 0;
  G.track = 'seafront';
  setMode('play');
  G.vs.lead = 1.7;
  banner('VERSUS', `${p.def.name}  VS  ${p2.def.name}`, 1.7);
  $('intro').classList.remove('go');
}
// a new round: whatever the last one left on the roof is swept away, and both heroes start again from their corners
function vsRound() {
  const V = G.vs, W = G.world, power = G.players.map((q) => q.power);       // what is in each power bar carries over
  for (const c of [...scene.children]) if (!V.keep.has(c)) scene.remove(c);
  G.fighters = []; G.shots = []; G.strikes = []; G.waves = []; G.parts = []; G.pickups = []; G.emitters = emitList(); G.rides = [];
  G.hitstop = 0; G.slowT = 0; G.shake = 0; G.white = V.round > 1 || V.pt ? 0.5 : 0;
  // player 2 never got to pick (no second set of controls yet): the first unlocked hero that is not player 1's
  const picks = [G.charIdx, G.charIdx2 ?? Math.max(0, CHARACTERS.findIndex((c, i) => i !== G.charIdx && heroOpen(c)))];
  G.players = [];
  picks.forEach((ci, i) => {
    G.side = i; G.lift = 0;
    const q = spawnFighter({ ...CHARACTERS[ci] }, 'player', W.cx + (i ? 3.4 : -3.4), 0.4);
    q.isPlayer = true; q.pi = i; q.ctl = i ? input.p2 : input; q.face = i ? -1 : 1;
    q.combo = COMBOS[q.def.id] || COMBOS.base;
    q.ring = flatMesh(TEX.rune, RING[q.def.id] || 0xffffff, 2.2);
    q.power = power[i] || 0;
    scene.add(q.ring);
    G.players.push(q);
  });
  leave();
  G.player = G.players[0];
  G.hpGhost = 1; G.hp2Ghost = 1;
  V.ph = 'intro'; V.pt = 0; V.lead = 0.35; V.clock = VS_TIME; V.winner = -1;
}
// the round is settled: `w` is the winner's side, or -1 if nobody won it
function vsRoundOver(w, text) {
  const V = G.vs;
  V.ph = 'ko'; V.pt = 0; V.winner = w;
  if (w >= 0) V.wins[w]++;
  banner(text, w < 0 ? 'NOBODY TAKES THE ROUND' : `${G.players[w].def.name} TAKES THE ROUND`, 2.4);
  G.slowT = 0.6; G.shake = Math.max(G.shake, 0.4); sfx('boom');
}
function vsMatchOver(w) {
  const V = G.vs, [p, p2] = G.players;
  V.ph = 'end'; V.winner = w;
  $('vswho').textContent = V.cpu[w] ? 'THE COMPUTER WINS!' : V.cpu[1 - w] ? 'YOU WIN!' : `PLAYER ${w + 1} WINS!`; $('vsend').style.setProperty('--win', css(RING[G.players[w].def.id]));
  $('vsn1').textContent = p.def.name; $('vsr1').textContent = `${V.wins[0]} ROUND${V.wins[0] === 1 ? '' : 'S'}`;
  $('vsn2').textContent = p2.def.name; $('vsr2').textContent = `${V.wins[1]} ROUND${V.wins[1] === 1 ? '' : 'S'}`;
  G.vsEndIdx = 0; G.vsEndT = 1.2; G.overZoom = 0; G.bannerT = 0; $('banner').classList.add('hide');
  showVsEnd();
  setMode('vsend');
}

function updateVersus(dt) {
  const V = G.vs, W = G.world, P = G.players;
  G.time += dt; V.t += dt;
  G.player = P[0];
  if (G.hitstop > 0) { G.hitstop -= dt; return; }
  // the round: called, fought, settled
  const was = V.pt; V.pt += dt;
  if (V.ph === 'intro') {
    if (was < V.lead && V.pt >= V.lead) { banner(V.wins[0] === VS_WINS - 1 && V.wins[1] === VS_WINS - 1 ? 'FINAL ROUND' : `ROUND ${V.round}`, '', 1.2); sfx('beep'); }
    if (V.pt >= V.lead + 1.2) { V.ph = 'fight'; banner('FIGHT!', '', 0.7); sfx('whistle'); }
  } else if (V.ph === 'fight') {
    const down = P.map((q) => q.hp <= 0);
    V.clock = Math.max(0, V.clock - dt);
    if (down[0] || down[1]) vsRoundOver(down[0] && down[1] ? -1 : down[0] ? 1 : 0, down[0] && down[1] ? 'DOUBLE K.O.!' : 'K.O.!');
    else if (V.clock <= 0) {
      // time is up: whoever has more of their health left takes the round
      const a = P[0].hp / P[0].maxHp, b = P[1].hp / P[1].maxHp;
      vsRoundOver(Math.abs(a - b) < 0.005 ? -1 : a > b ? 0 : 1, 'TIME UP!');
    }
  } else if (V.ph === 'ko' && V.pt >= 3.4) {
    const w = V.winner;
    if (w >= 0 && V.wins[w] >= VS_WINS) vsMatchOver(w);
    else { if (w >= 0) V.round++; vsRound(); return; }       // a round nobody won is fought again
  }
  const live = V.ph === 'fight';
  for (const q of P) {
    standOn(q); vsRides(q);
    const ctl = q.ctl, cpu = V.cpu[q.pi];
    if (!live) q.ctl = NOCTL;
    else if (cpu) { cpu.think(q, P[1 - q.pi], dt, W.cx, (W.zMin + W.zMax) / 2); q.ctl = cpu.ctl; }      // the computer works this hero's buttons
    updatePlayer(q, dt);
    q.ctl = ctl;
    // back in control for a moment: whatever string of hits they were in is over
    const caught = q.state === 'hurt' || q.state === 'held' || (q.state === 'down' && q.y > 0.05);
    if (caught || q.state === 'down' || q.state === 'getup') {
      q.freeT = 0;
      if (caught && live && (q.lockT = (q.lockT || 0) + dt) > VS.lock && q.chain < q.maxHp * VS.chain) vsBreak(q);
    } else if ((q.freeT = (q.freeT || 0) + dt) >= VS.free) { q.chain = 0; q.lockT = 0; }
    // the winner of the round, once they have finished whatever they were doing
    if (!live && V.pt > 0.9 && q.pi === V.winner && q.y <= 0 && (q.state === 'idle' || q.state === 'walk')) { setState(q, 'victory'); q.vx = q.vz = 0; }
  }
  for (const f of [...G.fighters]) if (!f.isPlayer && f.alive) { standOn(f); updateAI(f, dt); }
  for (const f of G.fighters) if (f.alive) { standOn(f); physics(f, dt); }
  leave();
  G.fighters = G.fighters.filter((f) => f.alive);
  separate();
  updateShots(dt); updateStrikes(dt); updateWaves(dt); updatePickups(dt); updateParts(dt);
  runEmitters(dt);
  leave();
  W.camX = G.camX; W.heroX = G.player.x;
  W.update(dt);
}

function updatePlay(dt) {
  if (G.vs) { updateVersus(dt); return; }
  G.time += dt;
  if (G.mode === 'play') G.levelT += dt;
  const W = G.world, A = W.arenas, P = G.players, up = P.filter((q) => !q.out);
  const p = G.player = P.find(isTarget) || G.player;         // "the player" for anything that needs one target: whoever is still standing
  // camera + walkable range: it follows the middle of the group
  const next = A[G.arenaIdx];
  const mid = up.reduce((a, q) => a + q.x, 0) / (up.length || 1);
  const target = G.arena ? G.arena.cx : clamp(mid, 8, next ? next.cx : W.length - 8);
  G.camX += (target - G.camX) * Math.min(1, dt * 5);
  G.minX = G.camX - VIEW;
  G.maxX = (G.arena ? G.arena.cx : next ? next.cx : W.length - 8) + VIEW;
  if (P.length > 1) G.maxX = Math.min(G.maxX, G.camX + VIEW);             // two players cannot leave each other off the screen

  if (G.hitstop > 0) { G.hitstop -= dt; return; }
  if (G.anger) {
    updateAnger(dt); updateParts(dt);
    runEmitters(dt);
    W.camX = G.camX; W.heroX = p.x; W.update(dt);
    return;
  }

  for (const q of P) updatePlayer(q, dt);
  for (const f of [...G.fighters]) if (!f.isPlayer && f.alive) updateAI(f, dt);
  for (const f of G.fighters) if (f.alive) physics(f, dt);
  G.fighters = G.fighters.filter((f) => f.alive);
  separate();
  Pets.update(dt); updateRare(dt); if (G.tale) updateStory(dt);
  updateShots(dt); updateStrikes(dt); updateWaves(dt); updatePickups(dt); updateParts(dt); updateRides(dt);
  runEmitters(dt);
  if (G.mode === 'play') { updateArenas(dt); updateFinale(dt); updateHazards(dt); }
  W.camX = G.camX; W.heroX = G.player.x;
  if (buff('nap') && isTarget(p) && G.mode === 'play') p.hp = Math.min(p.maxHp, p.hp + dt * 0.7);           // the cat's nap rubs off
  if (W.sunMoves) { setShadowDir(W.sunOff); CAST.opacity = 0.42 * W.shadowK; }      // late in the day the shadows stretch, then fade
  if (W.alarm) W.alarm.intensity = 0.9 + 0.6 * Math.sin(G.time * 7);          // the factory alarm, once Nick has hit it
  if (W.flyover) { W.flyover = false; sfx('flyover'); G.shake = Math.max(G.shake, 0.18); }
  if (W.burn !== undefined) {
    // the ship catches fire as the captain loses
    const a = G.arena, on = a && a.type === 'boss' && G.boss;
    const want = on ? 0.2 + 0.8 * (1 - clamp(G.boss.hp / G.boss.maxHp, 0, 1)) : G.arenaIdx > 5 ? 1 : 0;
    W.burn += (want - W.burn) * Math.min(1, dt * 1.5);
  }
  W.update(dt);
  for (const b of W.breakables) { if (b.shake > 0) { b.shake -= dt; b.mesh.position.x = b.x + Math.sin(G.time * 80) * 0.06; } else b.mesh.position.x = b.x; }
}

const SEGS = [...document.querySelectorAll('#bosssegs i')], VSPIPS = [...document.querySelectorAll('#vswins i')];
function updateHud() {
  const p = G.players[0], hp = clamp(p.hp / p.maxHp, 0, 1), max = G.power >= 100, p2 = G.players[1];
  if (p2) {
    const h2 = p2.out ? 0 : clamp(p2.hp / p2.maxHp, 0, 1);
    G.hp2Ghost = h2 >= G.hp2Ghost ? h2 : Math.max(h2, G.hp2Ghost - 0.006);
    $('hp2fill').style.width = h2 * 100 + '%'; $('hp2ghost').style.width = G.hp2Ghost * 100 + '%';
    $('p2').classList.toggle('down', !!p2.out); $('me').classList.toggle('down', !!p.out);
    if (G.vs) {
      // versus: each hero has their own power; between them, the round clock and the rounds each has won
      const V = G.vs, m2 = p2.power >= 100, secs = Math.ceil(V.clock), wins = V.wins.join();
      $('pw2fill').style.width = p2.power + '%'; $('pw2').classList.toggle('max', m2);
      $('p2label').textContent = m2 ? 'SUPER!' : V.cpu[1] ? 'CPU' : 'P2'; $('p2label').classList.toggle('max', m2);
      if (HUD.vsSecs !== secs) { HUD.vsSecs = secs; $('vstime').textContent = String(secs).padStart(2, '0'); }
      $('vstime').classList.toggle('low', V.ph === 'fight' && secs <= 10);
      if (HUD.vsWins !== wins) { HUD.vsWins = wins; VSPIPS.forEach((el, i) => el.classList.toggle('won', i < 2 ? V.wins[0] >= 2 - i : V.wins[1] >= i - 1)); }
    }
  }
  // the white part of a bar is the health just lost; it drains away a moment after the hit
  G.hpGhost = hp >= G.hpGhost ? hp : Math.max(hp, G.hpGhost - 0.006);
  $('hpfill').style.width = hp * 100 + '%'; $('hpghost').style.width = G.hpGhost * 100 + '%';
  $('pwfill').style.width = G.power + '%';
  $('pw').classList.toggle('max', max); $('pwlabel').classList.toggle('max', max);
  $('pwlabel').textContent = G.vs ? (max ? 'SUPER!' : 'P1') : max ? 'POWER MAX!' : 'POWER';
  if (G.mode === 'play') document.body.dataset.power = max ? 'max' : '';
  if (HUD.lives !== G.lives) { HUD.lives = G.lives; $('lives').textContent = `x${G.lives}`; }
  if (HUD.score !== G.score) { HUD.score = G.score; $('score').innerHTML = `<small>SCORE</small>${String(G.score).padStart(6, '0')}`; }
  if (STORY && HUD.coins !== save.coins) { HUD.coins = save.coins; $('coins').classList.remove('hide'); $('coins').textContent = `COINS ${save.coins}`; }
  const F = G.finale;
  if (F && $('boss').classList.contains('waves')) {
    // the robot's bar is five segments, one for each wave, emptying from the right
    const a = G.arena, left = a ? a.queue.length + G.fighters.filter((f) => f.team === 'enemy' && f.alive).length : 0;
    const now = F.ph === 'wave' ? 0.3 + 0.7 * clamp(left / F.total, 0, 1) : F.ph === 'missiles' ? 0.3 * (1 - F.shots / Math.max(1, F.list.length)) : 1;
    SEGS.forEach((el, i) => { const w = 5 - i; el.style.width = (w < F.wave || F.ph === 'slam' ? 0 : w === F.wave ? now : 1) * 100 + '%'; });
  } else if (G.boss) {
    const k = clamp(G.boss.hp / G.boss.maxHp, 0, 1);
    G.bossGhost = k >= G.bossGhost ? k : Math.max(k, G.bossGhost - 0.006);
    $('bossfill').style.width = k * 100 + '%'; $('bossghost').style.width = G.bossGhost * 100 + '%';
  } else if (G.race) {
    // the countdown: the bar is the time left, and behind it how many cores are still lit
    const R = G.race;
    $('bossfill').style.width = (R.done ? 0 : clamp(R.t / R.max, 0, 1)) * 100 + '%'; $('bossghost').style.width = (R.left / 3) * 100 + '%';
  }
  if (G.comboT > 0) G.comboT -= 1 / 60;
  const showCombo = G.comboT > 0 && G.combo >= 3 && G.mode === 'play';
  if (showCombo !== HUD.combo || (showCombo && HUD.comboN !== G.combo)) {
    HUD.combo = showCombo; $('combo').classList.toggle('hide', !showCombo);
    if (showCombo && HUD.comboN !== G.combo) { HUD.comboN = G.combo; $('combon').textContent = G.combo; $('combo').classList.remove('bump'); void $('combo').offsetWidth; $('combo').classList.add('bump'); }
  }
  if (G.hintT > 0) { G.hintT -= 1 / 60; if (G.hintT <= 0) $('hint').classList.add('hide'); }
  if (G.bannerT > 0) { G.bannerT -= 1 / 60; if (G.bannerT <= 0) $('banner').classList.add('hide'); }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  input.poll();
  // watching a friend's game online: this device shows their picture and sends its buttons, and runs nothing of its own
  if (net.role === 'guest' && net.on) { if (input.pressed('mute')) net.mute(); net.frame(); input.endFrame(); last = now; return; }
  const real = Math.min(1 / 30, (now - last) / 1000);
  const dt = real * (G.slowT > 0 ? 0.3 : 1);                  // slow motion for a boss's final hit
  if (G.slowT > 0) G.slowT -= real;
  G.white = Math.max(0, G.white - real * 2.2); POST.uniforms.white.value = G.white * (opt().flash ? 0.85 : 0.25);
  last = now;

  if (input.pressed('mute')) { setMuted(!isMuted()); save.muted = isMuted(); store(); }
  switch (G.mode) {
    case 'title':
      if (input.any()) { sfx('ui'); G.vsOn = false; buildSelect(); setMode('select'); }      // from the title it is the story again; VERSUS is one press away
      break;
    case 'select':
    {
      const side = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0), n = CHARACTERS.length;
      if (side) { if (G.pickP) G.charIdx2 = (G.charIdx2 + side + n) % n; else G.charIdx = (G.charIdx + side + n) % n; sfx('ui'); showSelect(); }
      if (input.pressed('special') && !net.p2) { if (G.vsOn) stepCpu(); else toggleCoop(); }      // online, the second player is the friend
      if (input.pressed('super')) toggleVs();
      if (input.pressed('pause') && G.pickP) { G.pickP = 0; sfx('ui'); showSelect(); }
      else if (input.any() && !heroOpen(CHARACTERS[picking()])) { sfx('warn'); $('clock').classList.remove('pulse'); void $('clock').offsetWidth; $('clock').classList.add('pulse'); }      // locked: nothing happens
      else if (input.any()) {
        sfx('pick');
        if (two() && !G.pickP) { G.pickP = 1; if (G.charIdx2 === undefined || G.charIdx2 === G.charIdx) G.charIdx2 = (G.charIdx + 1) % n; showSelect(); }
        else if (G.vsOn) loadVersus();
        else openPet();
      }
      break;
    }
    case 'pet': {
      const dx = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0), dy = (input.pressed('down') ? 1 : 0) - (input.pressed('up') ? 1 : 0);
      if (dx || dy) stepPet(dx, dx ? 0 : dy);
      if (input.pressed('special')) { if (shopPet().id === 'cat') stepBuff(1); }
      else if (input.pressed('pause')) { sfx('ui'); G.pickP = 0; showSelect(); setMode('select'); }
      else if (input.any()) { if (input.pressed('start') || !buyPet()) { sfx('pick'); openSetup(); } }      // on a pet that is not owned yet, attack buys it; start moves on
      break;
    }
    case 'setup': {
      const step = (input.pressed('down') ? 1 : 0) - (input.pressed('up') ? 1 : 0), side = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0);
      if (step) { G.stageIdx = clamp(G.stageIdx + step, 0, Math.min(save.cleared, LEVELS.length - 1)); sfx('ui'); showSetup(); }
      if (side) { const ks = Object.keys(DIFF); save.diff = ks[clamp(ks.indexOf(save.diff) + side, 0, ks.length - 1)]; store(); sfx('ui'); showSetup(); }
      if (input.pressed('pause')) { sfx('ui'); openPet(); }
      else if (input.any()) { sfx('pick'); beginGame(); }
      break;
    }
    case 'settings': {
      G.optT -= dt;
      const step = (input.pressed('down') ? 1 : 0) - (input.pressed('up') ? 1 : 0), side = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0);
      if (step) { G.optIdx = (G.optIdx + step + OPTS.length) % OPTS.length; sfx('ui'); showOpts(); }
      if (side) stepOpt(G.optIdx, side);
      if (G.optT <= 0 && (input.any() || input.pressed('pause'))) { sfx('ui'); G.optBack(); }
      break;
    }
    case 'net':
      if (input.pressed('pause')) netDo('back');
      break;
    case 'help':
      G.helpT -= dt;
      if (G.helpT <= 0 && (input.any() || input.pressed('pause'))) { sfx('ui'); if (G.helpPage === 0) helpPage(1); else { const n = G.helpNext; G.helpNext = null; n(); } }
      break;
    case 'story':
      G.storyT -= dt;
      if (G.storyT <= 0 && input.any()) { sfx('ui'); nextCard(); }
      break;
    case 'play':
      if (input.pressed('pause')) { setMode('pause'); break; }
      updatePlay(dt);
      break;
    case 'clear':
      updatePlay(dt);
      G.clearT += dt;
      if (G.clearT > 9 || (G.clearT > 2.2 && input.any())) afterClear();      // stays up long enough to read; a button moves on
      break;
    case 'pause':
      if (input.pressed('pause')) setMode('play');
      else {
        const step = (input.pressed('down') ? 1 : 0) - (input.pressed('up') ? 1 : 0);
        if (step) { G.pauseIdx = (G.pauseIdx + step + PM.length) % PM.length; sfx('ui'); showPause(); }
        if (input.any()) pauseDo(PM[G.pauseIdx].dataset.pm);
      }
      break;
    case 'vsend':
      updatePlay(dt);
      G.vsEndT -= dt; G.overZoom = Math.min(1, G.overZoom + dt * 0.7);
      if (G.vsEndT <= 0) {
        const step = (input.pressed('down') ? 1 : 0) - (input.pressed('up') ? 1 : 0);
        if (step) { G.vsEndIdx = (G.vsEndIdx + step + VM.length) % VM.length; sfx('ui'); showVsEnd(); }
        if (input.any()) vsEndDo(VM[G.vsEndIdx].dataset.vm);
      }
      break;
    case 'over':
      G.overT -= dt; G.overZoom = Math.min(1, G.overZoom + dt * 0.7);
      if (G.overT <= 0) {
        const items = overItems(), step = (input.pressed('down') ? 1 : 0) - (input.pressed('up') ? 1 : 0);
        if (step) { G.overIdx = (G.overIdx + step + items.length) % items.length; sfx('ui'); showOver(); }
        if (input.any()) overDo(items[G.overIdx].dataset.ov);
      }
      break;
  }
  input.endFrame();

  if (G.menu) {
    updateMenu(dt);
  } else if (G.player) {
    for (const f of G.fighters) syncFighter(f);
    updateHud();
    let sx = 0, sy = 0;
    if (G.shake > 0) { G.shake -= dt; if (opt().shake) { sx = rand(-1, 1) * G.shake * 0.8; sy = rand(-1, 1) * G.shake * 0.8; } }
    updateLamps();
    // the camera pushes in for boss entrances and for the victory pose
    let zoom = 0, fx = G.camX, fy = 1.25;
    if (G.cine) { const c = G.cine; c.t += dt; zoom = Math.min(0.45, Math.sin(Math.min(1, c.t / c.dur) * Math.PI) * 0.9); fx = c.f.x; fy = 1.1 + 0.6 * c.f.scale + Math.min(3, c.f.y) * 0.6; if (c.t >= c.dur) G.cine = null; }
    if (G.zoomOn) { zoom = 1; fx = G.zoomOn.x; fy = 1.5; }      // close-up used when checking animations
    if (G.mode === 'over') { const k = G.overZoom; zoom = 0.7 * k * k * (3 - 2 * k); fx = G.player.x; fy = 2.4; }             // closes in on the fallen hero
    if (G.mode === 'clear') { G.clearZoom = Math.min(1, G.clearZoom + dt * 1.2); zoom = 0.8 * G.clearZoom * G.clearZoom * (3 - 2 * G.clearZoom); fx = G.player.x; fy = 2.5; }   // framed low so the banner does not cover the hero
    let cx = G.camX + (fx - G.camX) * zoom * 0.85;
    if (G.mode === 'vsend') {
      // versus: over to the winner, who stands to the left of the winner's panel
      const k = G.overZoom, s = k * k * (3 - 2 * k), w = G.players[G.vs.winner];
      zoom = 0.6 * s; fy = 1.6 + w.base; cx = G.camX + (w.x + 2.3 - G.camX) * s;
    }
    camera.fov = 38 - 15 * zoom; camera.updateProjectionMatrix();
    // in the finale it pulls back and tilts up to take in the robot
    const F = G.finale, wantLift = F && F.ph !== 'done' && F.ph !== 'duel' && F.ph !== 'board' && !F.gone ? 1 : G.sniperT > 0 ? 0.4 : 0;
    if (G.sniperT > 0) G.sniperT -= dt;
    G.camLift += (wantLift - G.camLift) * Math.min(1, dt * 1.6);
    const lift = G.camLift * (1 - zoom);
    camera.position.set(cx + sx, 5.3 - 2.0 * zoom + 0.3 * lift + sy, 10.4 - 1.2 * zoom + 2.6 * lift);
    camera.lookAt(cx + sx, 1.25 + (fy - 1.25) * zoom + 1.25 * lift + sy, 0);
    if (G.world && G.world.roll) camera.rotateZ(G.world.roll);                         // the deck rocks at sea
  }
  renderer.info.reset();
  renderer.setRenderTarget(RT);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
  net.frame();                 // hosting online: send the friend whatever changed on screen this frame
}

// ---------------------------------------------------------------- boot
initInput(initAudio);
setMuted(save.muted);
wireMenus();
applyOpts();
paintLogo($('logo'));
// keep a copy of the game in the browser so it works offline once installed to a home screen (not inside the Android app or an embedded page)
if ('serviceWorker' in navigator && window.top === window.self && document.querySelector('link[rel="manifest"]') && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('./sw.js').catch(() => {});
buildTitle();
setMode('title');
const q = new URLSearchParams(location.search);
if (q.has('unlock')) { save.cleared = LEVELS.length; G.allOpen = true; }          // every stage, hero and pet open, for this visit only
if (STORY && q.has('route')) save.route = q.get('route').toUpperCase().split('').map((c) => (c === 'A' || c === 'B' ? c : null));      // testing: &route=AB-BA sets the outcomes so far
if (q.has('char')) G.charIdx = clamp(+q.get('char') || 0, 0, CHARACTERS.length - 1);
// testing shortcuts: ?level=3 starts on stage 3, &char=0..5 picks the fighter, &arena=5 skips to that fight (5 = final boss)
if (STORY && q.has('secret')) startSecret();                 // testing: plays the secret path's pictures straight away
else if (q.has('card')) showCards('PREVIEW', [{ card: q.get('card'), lines: ['Card preview: ' + q.get('card')] }], () => { buildTitle(); setMode('title'); });
else if (q.has('select')) { buildSelect(); setMode('select'); }
else if (q.has('versus')) {            // testing: ?versus&char=0&char2=3 goes straight to a versus fight
  if (q.has('char2')) G.charIdx2 = clamp(+q.get('char2') || 0, 0, CHARACTERS.length - 1);
  // &cpu=0..3 says who player 2 is (0 a person); &cpu1 puts a computer on player 1's side as well, to watch two of them fight
  if (q.has('cpu') || q.has('cpu1')) G.cpuTest = [clamp(+q.get('cpu1') || 0, 0, 3), clamp(+q.get('cpu') || 0, 0, 3)];
  loadVersus();
}
else if (q.has('level')) {
  loadLevel(clamp((+q.get('level') || 1) - 1, 0, LEVELS.length - 1));
  if (q.has('arena')) {
    G.arenaIdx = clamp(+q.get('arena') || 0, 0, 5);
    G.player.x = G.world.arenas[G.arenaIdx].cx - 5; G.camX = G.player.x;
  }
}
requestAnimationFrame(frame);
