// The fourteen unlockable heroes: their basic attacks, extra moves, specials and supers.
// main.js lends its helpers through `api` and adds what comes back to its own tables (COMBOS, MOVES, SPECIAL, SUPER), so these
// heroes are driven by exactly the same code as the first six. LIVE holds a small function per hero that runs every frame for
// bodies that change with their moves: growing, stretching, or hiding inside something else.
import * as THREE from 'three';
import { B, Ball, P } from './models.js';

export function initHeroes(api) {
  const { G, scene, VIEW, rand, clamp, lerp, pick, part, burst, flash, groundRing, slash, steam, dust, splash, decal, fx, shoot, strike, hurtArea,
    areaHit, meleeHit, damage, setState, act, isTarget, addPower, foeAhead, hitBreakable, spawnFighter, removeFighter, tintRig, vanish, sfx, banner } = api;
  const COMBOS = {}, MOVES = {}, SPECIAL = {}, SUPER = {}, LIVE = {};

  // ---------------------------------------------------------------- shared helpers
  const shake = (v) => { G.shake = Math.max(G.shake, v); };
  const foes = () => G.fighters.filter((t) => t.team === 'enemy' && isTarget(t) && !t.entering);
  // a regular enemy that can be picked up, carried off or removed (never a boss, the rival, anyone the story is using, or another hero in a versus fight)
  const soft = (t) => !t.boss && !t.isPlayer && !t.rival && !t.yielding && !t.script && !t.safe && !t.catchable && t.fuse === undefined && !t.def.reboard && !t.def.flyoff;
  // one hit from hero p on enemy t, scaled by the hero's power
  const hit = (p, t, dmg, o = {}) => {
    if (!damage(t, dmg * p.def.power, o.dir ?? (Math.sign(t.x - p.x) || p.face), { ...o, by: p })) return false;
    addPower(o.gain ?? dmg * 0.3);
    return true;
  };
  // something the hero rides in, carries or wears during a move: it goes into the scene and stays on the hero's own floor
  const ride = (p, m) => { scene.add(m); scene.ride(p, m); return m; };
  const later = (sec, fn) => { let done = false; G.emitters.push({ life: sec + 0.05, tick() { if (!done && this.life <= 0.05) { done = true; fn(); } } }); };
  // something that stays in the scene for a while: tick(t, dt) every frame, then it is taken away and `end` runs
  function prop(mesh, life, tick, end) {
    scene.add(mesh);
    let t = 0, done = false;
    const stop = () => { if (done) return; done = true; scene.remove(mesh); if (end) end(); };
    G.emitters.push({ life, tick(dt) { if (done) return; t += dt; if (tick) tick(t, dt); if (t >= life - 0.02) stop(); } });
    return stop;
  }
  const glass = (r, color, op = 0.4) => { const m = Ball(r, color); m.material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }); return m; };
  // a straight streak of light between two points
  function bolt(a, b, color, th = 0.1, life = 0.14) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 0.01;
    const m = B(th, th, len, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, true);
    m.lookAt(b[0], b[1], b[2]);
    fx(m, life);
  }
  // pins an enemy where `at(t, k, dt)` puts it for `life` seconds (k runs 0 to 1); `end` runs when the time is up, if it is still there
  function carry(t, life, at, end) {
    let s = 0;
    setState(t, 'hurt', life + 0.2); t.hurtPose = 'hurt';
    G.emitters.push({ life: life + 0.1, tick(dt) {
      if (s < 0) return;
      if (!t.alive || t.state === 'dead') { s = -1; return; }
      s += dt;
      if (s >= life) { s = -1; if (end) end(t); return; }
      if (t.state !== 'hurt') { setState(t, 'hurt', life - s + 0.2); t.hurtPose = 'hurt'; }
      at(t, s / life, dt); t.vy = 0; t.kx = 0; t.vx = t.vz = 0;
    } });
  }
  // grows or shrinks the whole hero toward k times their normal size
  const size = (p, k, rate = 0.25) => { p.sizeK = (p.sizeK ?? 1) + (k - (p.sizeK ?? 1)) * rate; p.rig.root.scale.setScalar(p.scale * p.sizeK); };
  // something the hero rides or hides inside during an air attack is taken away the moment that attack is over
  const dropRide = (p) => { if (p.ride && !(p.state === 'air' && p.airAtk)) { scene.remove(p.ride); p.ride = null; if (p.rideHid) { p.rideHid = false; p.hidden = false; } } };
  const atkOf = (p) => (p.state === 'attack' ? p.atk : null);
  const zClamp = (z) => clamp(z, G.world.zMin + 0.3, G.world.zMax - 0.3);
  const mid = () => (G.arena ? G.arena.cx : G.camX);
  // throws a prop in an arc and runs `land` where it comes down
  function lob(mesh, from, to, time, arc, land) {
    prop(mesh, time, (t) => { const k = Math.min(1, t / time); mesh.position.set(lerp(from[0], to[0], k), lerp(from[1], 0.2, k) + Math.sin(k * Math.PI) * arc, lerp(from[2], to[2], k)); mesh.rotation.z -= 0.3; }, land);
  }

  // ================================================================ BTO: the farm robot
  const GRN = 0x2f8a2a, YEL = 0xf2c81c, ORG = 0xe8742a;
  COMBOS.bto = [
    { dur: 0.3, hit: 0.13, dmg: 10, knock: 2.5, pose: 'atk1', fx: (p) => flash(p.x + p.face * 1.1, p.y + 1.3, p.z, YEL, 0.9, { tex: 'ring', life: 0.16, grow: 1.6 }) },
    { dur: 0.3, hit: 0.13, dmg: 10, knock: 2.5, pose: 'atk2', fx: (p) => flash(p.x + p.face * 1.1, p.y + 1.3, p.z, YEL, 0.9, { tex: 'ring', life: 0.16, grow: 1.6 }) },
    { dur: 0.54, hit: 0.22, dmg: 18, knock: 10, down: true, pose: 'atk1', lunge: 5.5, fx: (p) => { groundRing(p.x + p.face * 0.9, p.z, YEL, 2.6, 0.3); dust(p.x + p.face, p.z, 5); shake(0.22); sfx('clang'); } },
  ];
  MOVES.bto = {
    // the back rockets fire him straight into the ground
    air: { pose: 'airdive', vx: 2, vy: -16, dmg: 10, knock: 5,
      tick: (p) => { part(p.x - p.face * 0.3 + rand(-0.2, 0.2), p.y + 2.1, p.z, Math.random() < 0.5 ? 0xff7a1a : 0xffd23f, rand(-1, 1), rand(4, 8), rand(-1, 1), 0.13, 0.25, true, 0); },
      land: (p) => { areaHit(p, 2.6, { dmg: 16 * p.def.power, knock: 7, down: true }); groundRing(p.x, p.z, 0xff9a2a, 4.6, 0.45); dust(p.x, p.z, 10); decal(p.x, p.z, 2.2, 5); shake(0.4); sfx('boom'); p.landT = 0.3; } },
    // tractor wheels fold out of the hands, the rockets light, and he ploughs through the line
    run: { dur: 0.64, pose: 'dash', lunge: 12.5, lungeFor: 0.46, sweep: [0.05, 0.48], dmg: 15, knock: 10, down: true, wheels: true, tick: (p) => {
      if (p.st > 0.46) return;
      part(p.x - p.face * 0.7, p.y + 1.4, p.z + rand(-0.25, 0.25), Math.random() < 0.5 ? 0xff7a1a : 0xffd23f, -p.face * rand(3, 6), rand(-0.5, 1), 0, 0.14, 0.22, true, 0);
      if (Math.random() < 0.5) dust(p.x - p.face * 0.6, p.z, 1);
    } },
    // both round shields clap together: the ring of sound stuns everyone in front
    heavy: { dur: 0.72, hit: 0.3, pose: 'heavy', lunge: 0, fx: (p) => {
      for (const t of foes()) { const dx = (t.x - p.x) * p.face; if (dx > -0.3 && dx < 3.6 && Math.abs(t.z - p.z) < 1.6) hit(p, t, 17, { stun: 1.4, knock: 3, dir: p.face }); }
      for (let i = 0; i < 3; i++) flash(p.x + p.face * (0.9 + i * 0.9), p.y + 1.3, p.z, YEL, 1.2 + i * 0.8, { tex: 'ring', life: 0.22 + i * 0.05, grow: 1.4 });
      shake(0.3); sfx('clang');
    } },
  };
  // a bottle of yellow oil: it bursts where it lands and leaves a slick that enemies slip over
  SPECIAL.bto = (p) => {
    act(p, 'special', 0.5, 0.2, () => {
      const t = foeAhead(p, 7.5, 2), x = t ? t.x : p.x + p.face * 4.5, z = t ? t.z : p.z;
      const bottle = new THREE.Group(); bottle.add(P(0.14, 0.14, 0.4, YEL, 0, 0, 0, 6, true), P(0.05, 0.1, 0.2, 0xfff2a8, 0, 0.3, 0, 6, true));
      sfx('swing');
      lob(bottle, [p.x + p.face * 0.6, p.y + 1.9, p.z], [x, 0, z], 0.42, 2.4, () => {
        for (let i = 0; i < 14; i++) part(x, 0.3, z, i % 3 ? YEL : 0xfff2a8, rand(-5, 5), rand(2, 7), rand(-3, 3), 0.1, 0.55, true);
        flash(x, 0.7, z, YEL, 2.6, { tex: 'soft', life: 0.22, grow: 0.8 }); sfx('break'); sfx('splash');
        for (const f of foes()) if (Math.hypot(f.x - x, f.z - z) < 1.9 + f.radius) hit(p, f, 17, { knock: 2.5, stun: 0.5 });
        const cd = new Map(), slick = P(1.6, 1.6, 0.03, YEL, x, 0.04, z, 14, true);
        prop(slick, 3.6, () => {
          for (const f of foes()) if (f.y < 0.4 && Math.hypot(f.x - x, f.z - z) < 1.5 + f.radius && (cd.get(f) || 0) < G.time) { cd.set(f, G.time + 1.3); hit(p, f, 5, { down: true, knock: 2.5, gain: 1 }); }
          if (Math.random() < 0.2) part(x + rand(-1.3, 1.3), 0.08, z + rand(-1, 1), 0xfff2a8, 0, rand(0.5, 1.5), 0, 0.06, 0.3, true, 0);
        });
      });
    });
  };
  function combineHeader() {
    const g = new THREE.Group(), reel = new THREE.Group();
    g.add(B(1.0, 0.75, 4.6, GRN, 0, 0.45, 0), B(1.4, 0.12, 4.6, 0x256e22, 0.3, 0.1, 0), B(1.0, 1.05, 0.14, YEL, 0.15, 0.6, 2.36), B(1.0, 1.05, 0.14, YEL, 0.15, 0.6, -2.36), B(0.5, 0.5, 0.5, 0x256e22, -0.6, 0.6, 0));
    reel.position.set(0.8, 0.98, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, x = Math.cos(a) * 0.62, y = Math.sin(a) * 0.62;
      reel.add(B(0.08, 0.08, 4.4, ORG, x, y, 0));
      for (let z = -2; z <= 2.01; z += 0.8) reel.add(B(0.04, 0.3, 0.04, 0x2a2a2e, x, y - 0.15, z));
    }
    for (const z of [-2.2, 0, 2.2]) for (let i = 0; i < 3; i++) { const sp = B(1.3, 0.05, 0.05, ORG, 0, 0, z); sp.rotation.z = (i * Math.PI) / 3; reel.add(sp); }
    g.add(reel); g.userData.reel = reel;
    return g;
  }
  // the front of a combine harvester unfolds ahead of him and he drives it down the street
  SUPER.bto = (p) => {
    setState(p, 'super', 1.9);
    p.pose = 'charge'; p.invuln = 2.3;
    const head = combineHeader(), cd = new Map();
    let grind = false;
    ride(p, head);
    p.actTick = (dt) => {
      p.vx = p.face * (grind ? 1.2 : 11);                     // it slows right down while it is chewing on a boss
      grind = false;
      const hx = clamp(p.x + p.face * 1.7, G.camX - VIEW - 0.4, G.camX + VIEW + 0.4);
      head.position.set(hx, 0, 0.2); head.rotation.y = p.face > 0 ? 0 : Math.PI;
      head.userData.reel.rotation.z -= dt * 14;
      for (let i = 0; i < 2; i++) part(hx + rand(-0.4, 0.8) * p.face, rand(0.6, 1.6), rand(-2, 2.4), Math.random() < 0.7 ? 0xf2d27a : 0xc9a040, -p.face * rand(1, 5), rand(2, 6), rand(-1, 1), 0.07, 0.5, false);
      if (Math.random() < 0.4) dust(p.x - p.face, p.z, 1);
      for (const t of foes()) {
        if (Math.abs(t.x - hx) >= 1.4 + t.radius) continue;
        if (!soft(t)) grind = true; else t.x = clamp(t.x + p.face * 9 * dt, G.minX + 0.6, G.maxX - 0.6);      // regular enemies are swept along in the reel
        if ((cd.get(t) || 0) < G.time) { cd.set(t, G.time + 0.36); hit(p, t, soft(t) ? 12 : 18, { down: true, knock: 3, launch: 9, dir: p.face, gain: 0 }); shake(0.2); }
      }
      for (const b of [...G.world.breakables]) if (Math.abs(b.x - hx) < 1.6) hitBreakable(b, 9);
    };
    p.actEnd = () => { scene.remove(head); burst(head.position.x, 1, 0.2, YEL, 10, 5, 0.16); };
  };
  LIVE.bto = (p, tags) => { const a = atkOf(p); for (const m of tags.wheel || []) m.visible = !!(a && a.wheels); };

  // ================================================================ TALENTI: every sport at once
  const GOLD = 0xe0a81c;
  const BALLS = [
    () => { const g = new THREE.Group(); g.add(Ball(0.3, 0xe8782a), B(0.62, 0.04, 0.04, 0x15151a), B(0.04, 0.62, 0.04, 0x15151a)); return g; },                     // basketball
    () => { const g = new THREE.Group(); g.add(Ball(0.28, 0xf4f4f6)); for (const [x, y, z] of [[0.2, 0.1, 0.1], [-0.15, 0.18, -0.1], [0, -0.22, 0.14], [-0.1, 0, 0.24], [0.1, 0, -0.24]]) g.add(B(0.14, 0.14, 0.14, 0x15151a, x, y, z)); return g; },   // football
    () => { const g = new THREE.Group(), b = Ball(0.24, 0x7a4a22); b.scale.x *= 1.6; g.add(b, B(0.3, 0.03, 0.06, 0xf4f4f6, 0, 0.23, 0)); return g; },         // American football
    () => { const g = new THREE.Group(); g.add(P(0.26, 0.26, 0.12, 0x15151a, 0, 0, 0, 10)); return g; },                                                              // hockey puck
  ];
  COMBOS.talenti = [
    { dur: 0.24, hit: 0.1, dmg: 9, knock: 1.5, pose: 'atk1', fx: (p) => slash(p, 0xf6d05a, 2.4, -0.8) },
    { dur: 0.24, hit: 0.1, dmg: 9, knock: 2, pose: 'atk2', fx: (p) => slash(p, 0xffffff, 2.4, 0.6) },
    // the third hit is a football kicked point blank
    { dur: 0.46, hit: 0.19, dmg: 10, knock: 6, down: true, pose: 'atk3', fx: (p) => {
      const s = shoot({ x: p.x + p.face * 0.9, y: p.y + 0.5, z: p.z, vx: p.face * 15, vy: 2.5, team: 'player', dmg: 8 * p.def.power, r: 0.4, down: true, knock: 6, build: BALLS[1], life: 0.3, spin: true, color: 0xf4f4f6 });
      s.from = p; flash(p.x + p.face * 0.9, p.y + 0.5, p.z, 0xffffff, 0.9, { life: 0.1 });
    } },
  ];
  MOVES.talenti = {
    // slam dunk: comes down with the basketball, which bounces away
    air: { pose: 'airdive', vx: 4, vy: -15, dmg: 10, knock: 5, land: (p) => {
      areaHit(p, 2.3, { dmg: 15 * p.def.power, knock: 6, down: true });
      groundRing(p.x, p.z, 0xe8782a, 3.6, 0.4); dust(p.x, p.z, 6); shake(0.3); sfx('boom');
      const ball = BALLS[0](); let vy = 9;
      prop(ball, 0.9, (t, dt) => { vy -= 26 * dt; ball.position.set(p.x + p.face * (0.6 + t * 3), Math.max(0.3, (ball.position.y || 0.3) + vy * dt), p.z); if (ball.position.y <= 0.3 && vy < 0) vy = -vy * 0.6; ball.rotation.z -= dt * 8; });
    } },
    // slide tackle
    run: { dur: 0.55, pose: 'dash', lunge: 11.5, lungeFor: 0.38, sweep: [0.05, 0.42], dmg: 13, knock: 5, down: true, tick: (p) => { if (p.st < 0.4 && Math.random() < 0.6) dust(p.x - p.face * 0.4, p.z, 1); } },
    // slapshot: a puck along the ground that goes through three of them
    heavy: { dur: 0.62, hit: 0.28, pose: 'atk2', lunge: 0, fx: (p) => {
      const s = shoot({ x: p.x + p.face * 1.0, y: 0.3, z: p.z, vx: p.face * 21, team: 'player', dmg: 19 * p.def.power, r: 0.45, pierce: 2, down: true, knock: 7, build: BALLS[3], color: 0xdff4ff, trail: 0xdff4ff, life: 0.8 });
      s.from = p; slash(p, 0xf6d05a, 2.8, 0.2); flash(p.x + p.face, 0.4, p.z, 0xdff4ff, 1.4, { life: 0.12 }); sfx('clang');
    } },
  };
  // home run: a baseball batted straight down the street
  SPECIAL.talenti = (p) => {
    act(p, 'special', 0.45, 0.2, () => {
      const s = shoot({ x: p.x + p.face * 1.0, y: p.y + 1.3, z: p.z, vx: p.face * 25, team: 'player', dmg: 24, r: 0.38, pierce: 1, down: true, knock: 9, color: 0xffffff, size: [0.3], ball: true, trail: 0xf6d05a, life: 0.9 });
      s.from = p; slash(p, 0xf6d05a, 3.0, -0.3); flash(p.x + p.face * 1.1, p.y + 1.3, p.z, 0xffffff, 1.6, { life: 0.12 }); sfx('clang'); shake(0.12);
    }, 'atk1');
  };
  // one ball after another from every sport, all over the stage
  SUPER.talenti = (p) => {
    p.invuln = 3.2;
    act(p, 'super', 2.9, 0.25, () => {});
    let next = 0.25, n = 0;
    p.actTick = () => {
      if (p.st < next || n >= 16) return;
      next += 0.16;
      const list = foes(), t = list.length ? list[n % list.length] : null, k = n++ % 4;
      const x = t ? t.x + rand(-0.5, 0.5) : G.camX + rand(-VIEW + 1, VIEW - 1), z = t ? t.z + rand(-0.3, 0.3) : rand(G.world.zMin + 0.5, G.world.zMax - 0.5);
      strike({ x, z, r: 1.5, delay: 0.5, dmg: (t && t.boss ? 9 : 12) * p.def.power, hurts: 'enemy', kind: 'toss', prop: BALLS[k](), from: [p.x + p.face * 0.4, p.y + 2.4, p.z], arc: 4.5, hue: [0xe8782a, 0xffffff, 0xc98a4a, 0xdff4ff][k], color: 0xf6d05a });
      sfx('swing');
    };
  };

  // ================================================================ OBSIDHEIDEN: the rock monster
  const BLUE = 0x3aa0ff, ROCK = 0x17181c;
  const rocks = (x, z, n = 6) => { for (let i = 0; i < n; i++) part(x + rand(-0.4, 0.4), rand(0.2, 0.8), z + rand(-0.3, 0.3), i % 3 ? ROCK : BLUE, rand(-4, 4), rand(3, 8), rand(-3, 3), rand(0.1, 0.2), 0.6, i % 3 === 0); };
  COMBOS.obsid = [
    { dur: 0.34, hit: 0.15, dmg: 11, knock: 3, pose: 'atk1', fx: (p) => flash(p.x + p.face * 1.2, p.y + 1.4, p.z, BLUE, 1.2, { life: 0.12 }) },
    { dur: 0.34, hit: 0.15, dmg: 11, knock: 3, pose: 'atk2', fx: (p) => flash(p.x + p.face * 1.2, p.y + 1.4, p.z, BLUE, 1.2, { life: 0.12 }) },
    { dur: 0.58, hit: 0.24, dmg: 19, knock: 9, down: true, pose: 'atk3', fx: (p) => { groundRing(p.x + p.face * 1.1, p.z, BLUE, 3, 0.35); rocks(p.x + p.face * 1.1, p.z); decal(p.x + p.face * 1.1, p.z, 1.6, 4); shake(0.3); sfx('boom'); } },
  ];
  MOVES.obsid = {
    air: { pose: 'airdive', vx: 0, vy: -19, dmg: 10, knock: 5, land: (p) => {
      areaHit(p, 2.9, { dmg: 18 * p.def.power, knock: 7, down: true });
      groundRing(p.x, p.z, BLUE, 5, 0.45); rocks(p.x, p.z, 12); dust(p.x, p.z, 8); decal(p.x, p.z, 2.6, 6); shake(0.45); sfx('boom'); p.landT = 0.3;
    } },
    run: { dur: 0.62, pose: 'dash', lunge: 11, lungeFor: 0.45, sweep: [0.05, 0.47], dmg: 16, knock: 11, down: true, tick: (p) => { if (p.st < 0.45 && Math.random() < 0.5) rocks(p.x - p.face * 0.5, p.z, 1); } },
    // suplex: picks one up, carries them over the top and plants them on the ground behind
    heavy: { dur: 0.95, hit: 0.2, pose: 'heavy', lunge: 0,
      fx: (p) => {
        const t = foeAhead(p, 2.6, 1.2);
        p.held = null; p.threw = false;
        if (!t) return;
        sfx('special');
        if (!soft(t)) { hit(p, t, 22, { dir: p.face, knock: 3 }); flash(t.x, t.y + 1.2 * t.scale, t.z, BLUE, 2.4, { life: 0.16 }); shake(0.25); return; }
        p.held = t; setState(t, 'hurt', 1.2); t.hurtPose = 'hurt';
      },
      tick: (p) => {
        const t = p.held;
        if (!t || !t.alive || p.threw) return;
        const k = clamp((p.st - 0.2) / 0.42, 0, 1), a = k * Math.PI;
        t.x = p.x + p.face * Math.cos(a) * 1.3; t.y = 0.25 + Math.sin(a) * 2.5; t.z = p.z; t.vy = 0; t.kx = 0; t.tumble = a * 1.2;
        if (k < 1) return;
        p.threw = true; t.tumble = 0; t.y = 0.3; t.invuln = 0;
        if (t.state !== 'hurt') setState(t, 'hurt', 0.3);
        hit(p, t, 24, { down: true, knock: 3, launch: 5, dir: -p.face, gain: 10 });
        for (const f of foes()) if (f !== t && Math.hypot(f.x - t.x, f.z - t.z) < 2.0 + f.radius) hit(p, f, 12, { down: true, knock: 5 });
        groundRing(t.x, t.z, BLUE, 3.6, 0.4); rocks(t.x, t.z, 8); decal(t.x, t.z, 2, 5); shake(0.45); sfx('boom');
      } },
  };
  // punches the ground: a row of rock spikes comes up one after another, straight ahead
  SPECIAL.obsid = (p) => {
    act(p, 'special', 0.62, 0.25, () => {
      const seen = new Set(), face = p.face, x0 = p.x, z = p.z;
      shake(0.3); sfx('boom'); groundRing(x0 + face * 0.6, z, BLUE, 2, 0.3);
      for (let i = 0; i < 6; i++) later(i * 0.07, () => {
        const x = x0 + face * (1.5 + i * 1.25), h = 1.5 + i * 0.12, sp = new THREE.Group();
        sp.add(P(0.02, 0.42, h, ROCK, 0, h / 2, 0, 5), P(0.02, 0.2, h * 0.6, BLUE, 0.1, h * 0.3, 0.12, 4, true), P(0.02, 0.26, h * 0.7, 0x22242a, -0.28, h * 0.35, -0.1, 5));
        sp.position.set(x, -h, z); sp.rotation.z = -face * 0.12;
        prop(sp, 0.75, (t) => { sp.position.y = -h * (t < 0.1 ? 1 - t / 0.1 : t > 0.5 ? (t - 0.5) / 0.25 : 0); });
        rocks(x, z, 3); sfx('break');
        for (const f of foes()) if (!seen.has(f) && Math.abs(f.x - x) < 0.9 + f.radius && Math.abs(f.z - z) < 1.1) { seen.add(f); hit(p, f, 20, { down: true, knock: 2, launch: 10, dir: face }); }
        for (const b of [...G.world.breakables]) if (Math.abs(b.x - x) < 0.9 && Math.abs(b.z - z) < 1.1) hitBreakable(b, 3);
      });
    }, 'crouch');
  };
  // turns into a giant ball of obsidian and rolls wherever the stick points
  SUPER.obsid = (p) => {
    setState(p, 'super', 3.4);
    p.pose = 'crouch'; p.invuln = 3.8; p.hidden = true;
    const ball = new THREE.Group(), R = 1.25, cd = new Map();
    ball.add(Ball(R, ROCK));
    for (let i = 0; i < 9; i++) { const c = B(0.08, rand(0.6, 1.2), 0.08, BLUE, 0, 0, 0, true); c.position.setFromSphericalCoords(R * 0.98, rand(0.3, 2.8), rand(0, 6.28)); c.lookAt(0, 0, 0); c.rotateX(rand(0, 3)); ball.add(c); }
    ride(p, ball);
    let dx = p.face, dz = 0;
    p.actTick = (dt) => {
      const ix = p.ctl.x, iz = p.ctl.y;
      if (ix || iz) { const d = Math.hypot(ix, iz); dx = ix / d; dz = iz / d; if (ix) p.face = Math.sign(ix); }
      if (p.x <= G.minX + 0.05 && dx < 0 || p.x >= G.maxX - 0.05 && dx > 0) { dx = -dx; p.face = Math.sign(dx) || p.face; shake(0.25); sfx('boom'); }      // off the edge of the screen and back
      p.vx = dx * 10; p.vz = dz * 7;
      ball.position.set(p.x, R, p.z); ball.rotation.z -= (p.vx * dt) / R; ball.rotation.x += (p.vz * dt) / R;
      if (Math.random() < 0.5) dust(p.x - dx * 0.8, p.z, 1);
      shake(0.08);
      for (const t of foes()) if (Math.hypot(t.x - p.x, t.z - p.z) < 1.5 + t.radius && (cd.get(t) || 0) < G.time) { cd.set(t, G.time + 0.55); hit(p, t, 21, { down: true, knock: 8, launch: 7, gain: 0 }); shake(0.25); }
      for (const b of [...G.world.breakables]) if (Math.hypot(b.x - p.x, b.z - p.z) < 1.5 + b.r) hitBreakable(b, 9);
    };
    p.actEnd = () => { scene.remove(ball); p.hidden = false; rocks(p.x, p.z, 12); groundRing(p.x, p.z, BLUE, 3, 0.35); };
  };

  // ================================================================ GROWTHMITE: changes size
  const LIME = 0x5dff3a;
  COMBOS.mite = [
    { dur: 0.2, hit: 0.08, dmg: 7, knock: 1.2, pose: 'atk1', lunge: 4, size: 0.55 },
    { dur: 0.26, hit: 0.1, dmg: 9, knock: 2, pose: 'atk2', size: 1 },
    { dur: 0.54, hit: 0.23, dmg: 18, knock: 9, down: true, pose: 'atk1', reach: 0.9, size: 1.75, fx: (p) => { groundRing(p.x + p.face * 1.4, p.z, LIME, 3, 0.3); dust(p.x + p.face * 1.4, p.z, 5); shake(0.3); } },
  ];
  // makes an enemy smaller and weaker in every way, for good
  function shrink(t) {
    if (t.shrunk) return;
    t.shrunk = true;
    flash(t.x, t.y + 1.1 * t.scale, t.z, LIME, 3, { tex: 'ring', life: 0.35, grow: -0.85 });
    for (let i = 0; i < 8; i++) part(t.x + rand(-0.6, 0.6), t.y + rand(0.3, 1.8), t.z, LIME, 0, rand(-3, -1), 0, 0.07, 0.4, true, 0);
    if (t.boss) { t.def.dmg *= 0.75; later(8, () => { t.def.dmg /= 0.75; t.shrunk = false; }); return; }      // a boss only loses some bite for a while
    if (t.isPlayer) { t.def.power *= 0.75; later(8, () => { t.def.power /= 0.75; t.shrunk = false; }); return; }      // versus: so does another hero
    t.scale *= 0.55; t.rig.root.scale.multiplyScalar(0.55); t.radius *= 0.55;
    t.def.dmg *= 0.5; if (t.def.speed) t.def.speed *= 0.75; t.hp = Math.ceil(t.hp * 0.75);
  }
  MOVES.mite = {
    // grows huge in the air and drops
    air: { pose: 'airdive', vx: 0, vy: -16, area: 1.9, dmg: 10, knock: 5, size: 1.9, land: (p) => { areaHit(p, 3.0, { dmg: 17 * p.def.power, knock: 7, down: true }); groundRing(p.x, p.z, LIME, 5, 0.45); dust(p.x, p.z, 9); decal(p.x, p.z, 2.4, 5); shake(0.4); sfx('boom'); p.landT = 0.3; } },
    // shrinks to almost nothing and zips straight through them
    run: { dur: 0.4, pose: 'dash', lunge: 20, lungeFor: 0.26, sweep: [0, 0.28], dmg: 11, knock: 1, stun: 0.7, invuln: 0.34, size: 0.3, tick: (p) => { if (p.st < 0.28) part(p.x, p.y + 0.4, p.z, LIME, 0, rand(0, 2), 0, 0.08, 0.25, true, 0); } },
    // shrinks one enemy until there is nothing left of them. It is a finisher: it only works on a regular enemy that is down
    // to half health or less. A healthier one is hurt and left small and weak (as the Shrink Ray does); a boss just takes the hit.
    heavy: { dur: 0.9, hit: 0.3, pose: 'special', lunge: 0, fx: (p) => {
      const t = foeAhead(p, 3.6, 1.3);
      flash(p.x + p.face * 1.1, p.y + 1.4, p.z, LIME, 1.4, { tex: 'ring', life: 0.25, grow: 1.6 }); sfx('special');
      if (!t) return;
      bolt([p.x + p.face * 0.9, p.y + 1.4, p.z], [t.x, t.y + 1.0 * t.scale, t.z], LIME, 0.14, 0.2);
      if (!soft(t)) { hit(p, t, 22, { dir: p.face, knock: 2 }); return; }
      if (t.hp > t.maxHp * 0.5) { if (hit(p, t, 20, { dir: p.face, knock: 2, stun: 0.7 }) && t.alive && t.state !== 'dead') shrink(t); return; }
      const s0 = t.rig.root.scale.x;
      t.safe = true; setState(t, 'hurt', 1.2); addPower(8);
      prop(new THREE.Group(), 0.6, (s) => { const k = Math.max(0.02, 1 - s / 0.58); t.rig.root.scale.setScalar(s0 * k); t.vx = t.vz = t.kx = 0; if (Math.random() < 0.5) part(t.x + rand(-0.4, 0.4), t.y + rand(0, 1.2) * k, t.z, LIME, 0, rand(1, 3), 0, 0.06, 0.3, true, 0); },
        () => { t.safe = false; flash(t.x, 0.3, t.z, LIME, 1.2, { life: 0.2 }); sfx('pick'); vanish(t, p.face); });
    } },
  };
  // a ray from the gauntlets: the enemy it touches is hurt, and smaller and weaker from then on
  SPECIAL.mite = (p) => {
    act(p, 'special', 0.45, 0.16, () => {
      const t = foeAhead(p, 9.5, 1.5), a = [p.x + p.face * 0.9, p.y + 1.4, p.z];
      sfx('laser');
      if (!t) { bolt(a, [p.x + p.face * 9, p.y + 1.4, p.z], LIME, 0.12, 0.16); return; }
      bolt(a, [t.x, t.y + 1.0 * t.scale, t.z], LIME, 0.2, 0.2); bolt(a, [t.x, t.y + 1.0 * t.scale, t.z], 0xffffff, 0.07, 0.2);
      hit(p, t, 15, { stun: 0.7, knock: 1.5, dir: p.face });
      if (t.alive && t.state !== 'dead') shrink(t);
    });
  };
  // leaps off the top of the screen, comes back enormous, and stomps from one side of the street to the other
  SUPER.mite = (p) => {
    const HOP = 0.42, N = 5, UP = 0.4;
    setState(p, 'super', UP + N * HOP + 0.15);
    p.pose = 'air'; p.invuln = UP + N * HOP + 0.6; p.giant = true;
    const xs = [...Array(N)].map((_, i) => clamp(lerp(G.camX - VIEW + 1.5, G.camX + VIEW - 1.5, i / (N - 1)), G.minX + 0.5, G.maxX - 0.5)), x0 = p.x, z = zClamp(0.4);
    let done = 0;
    p.face = 1;
    p.actTick = () => {
      const t = p.st - UP;
      p.vy = 0;
      if (t < 0) { p.y = 14 * (p.st / UP); p.x = x0; return; }
      const seg = Math.min(N, Math.floor(t / HOP)), f = t / HOP - seg;
      while (done < seg) {
        const x = xs[done++];
        p.x = x; p.y = 0; p.z = z;
        areaHit(p, 3.3, { dmg: 32 * p.def.power, knock: 8, down: true, launch: 8 });
        groundRing(x, z, LIME, 7, 0.5); dust(x, z, 12); decal(x, z, 3.2, 6); shake(0.6); sfx('boom');
      }
      if (seg >= N) { p.x = xs[N - 1]; p.y = 0; return; }
      p.z = z;
      if (seg === 0) { p.x = xs[0]; p.y = 14 * (1 - f * f); } else { p.x = lerp(xs[seg - 1], xs[seg], f); p.y = Math.sin(f * Math.PI) * 4.2; }
    };
    p.actEnd = () => { p.giant = false; p.y = Math.min(p.y, 0.01); };
  };
  LIVE.mite = (p) => {
    const a = atkOf(p);
    size(p, p.giant ? (p.st > 0.3 ? 3.4 : 1) : a && a.size ? a.size : p.state === 'air' && p.airAtk ? MOVES.mite.air.size : 1, p.giant ? 0.5 : 0.3);
  };

  // ================================================================ FLEXAR: stretches and reshapes
  const RED = 0xd8262a;
  COMBOS.flexar = [
    { dur: 0.24, hit: 0.1, dmg: 9, knock: 2, pose: 'atk1', reach: 0.5, limb: 'foreR', big: 2.5 },
    { dur: 0.26, hit: 0.11, dmg: 9, knock: 2.5, pose: 'atk2', reach: 0.5, limb: 'foreL', big: 2.5 },
    { dur: 0.5, hit: 0.21, dmg: 17, knock: 9, down: true, pose: 'atk3', reach: 0.8, limb: 'kneeR', big: 2.6, fx: (p) => { flash(p.x + p.face * 1.6, p.y + 1.0, p.z, RED, 2, { tex: 'ring', life: 0.2, grow: 1.5 }); shake(0.2); } },
  ];
  function anvil() {
    const g = new THREE.Group(), BLK = 0x1a1a1e;
    g.add(B(2.4, 0.7, 1.3, BLK, 0, 1.75, 0), B(1.0, 0.7, 0.9, BLK, 0, 1.05, 0), B(1.8, 0.7, 1.2, BLK, 0, 0.35, 0), B(0.9, 0.45, 0.9, BLK, 1.55, 1.8, 0), B(2.44, 0.1, 1.34, GOLD, 0, 2.12, 0), B(1.84, 0.1, 1.24, RED, 0, 0.05, 0), B(0.5, 0.5, 1.34, GOLD, 0, 1.75, 0));
    return g;
  }
  MOVES.flexar = {
    // turns into a giant anvil and falls
    air: { pose: 'airdive', vx: 0, vy: -21,
      tick: (p) => {
        if (!p.ride) { p.ride = ride(p, anvil()); p.rideHid = true; p.hidden = true; p.invuln = Math.max(p.invuln, 0.6); sfx('clang'); }
        p.ride.position.set(p.x, p.y, p.z);
      },
      land: (p) => {
        areaHit(p, 3.0, { dmg: 21 * p.def.power, knock: 8, down: true });
        groundRing(p.x, p.z, GOLD, 5.5, 0.45); dust(p.x, p.z, 10); decal(p.x, p.z, 2.6, 6); shake(0.55); sfx('clang'); sfx('boom'); p.landT = 0.35;
        const m = p.ride; p.ride = null; p.rideHid = false;
        if (m) prop(m, 0.22, () => { m.position.set(p.x, 0, p.z); }, () => { p.hidden = false; burst(p.x, 1, p.z, RED, 8, 4, 0.14); });
      } },
    // hooks both arms on something behind, leans back, and fires himself like a slingshot
    run: { dur: 0.62, pose: 'dash', lunge: 0, sweep: [0.18, 0.46], dmg: 14, knock: 9, down: true, sling: true, invuln: 0.3, tick: (p) => {
      p.vx = p.st < 0.18 ? -p.face * 3 : p.st < 0.44 ? p.face * 23 : 0;
      if (p.st > 0.18 && p.st < 0.44) fx(B(0.9, 0.05, 0.05, Math.random() < 0.5 ? RED : GOLD, p.x - p.face * rand(0.6, 1.4), p.y + rand(0.6, 1.7), p.z + rand(-0.3, 0.3), true), 0.12);
    } },
    // the arm coils like a spring and sends them into the sky
    heavy: { dur: 0.62, hit: 0.26, pose: 'heavy', lunge: 3, dmg: 20, knock: 2.5, down: true, launch: 15, limb: 'foreR', long: 3.2, fx: (p) => { for (let i = 0; i < 4; i++) flash(p.x + p.face * 1.0, p.y + 1.2 + i * 0.6, p.z, i % 2 ? GOLD : RED, 1.4 - i * 0.2, { tex: 'ring', life: 0.2 + i * 0.04, grow: 1.3 }); } },
  };
  // both hands turn into giant hammers on long arms and come together in front of him
  SPECIAL.flexar = (p) => {
    const L = 5.2, arms = new THREE.Group(), sides = [-1, 1].map((s) => { const a = new THREE.Group(); a.add(B(1, 0.22, 0.22, RED, 0.5, 0, 0), B(0.8, 0.95, 0.7, GOLD, 1.0, 0, 0), B(0.84, 0.3, 0.74, 0x1a1a1e, 1.0, 0, 0)); a.userData.s = s; arms.add(a); return a; });
    const place = () => {
      const st = p.st, out = clamp(st / 0.14, 0.05, 1) * (st > 0.44 ? clamp(1 - (st - 0.44) / 0.24, 0.05, 1) : 1), close = clamp((st - 0.14) / 0.2, 0, 1);
      arms.position.set(p.x, p.y + 1.35, p.z); arms.rotation.y = p.face > 0 ? 0 : Math.PI;
      for (const a of sides) {
        a.position.z = a.userData.s * lerp(2.1, 0.4, close * close);
        a.children[0].scale.x = L * out; a.children[0].position.x = (L * out) / 2;
        a.children[1].position.x = a.children[2].position.x = L * out;
      }
    };
    act(p, 'special', 0.7, 0.34, () => {
      for (const t of foes()) {
        const dx = (t.x - p.x) * p.face;
        if (dx < 0.4 || dx > L + 1 || Math.abs(t.z - p.z) > 2.2) continue;
        if (hit(p, t, 21, { stun: 1.2, knock: 2.5, dir: p.face })) t.z += (p.z - t.z) * 0.7;
      }
      for (const b of [...G.world.breakables]) { const dx = (b.x - p.x) * p.face; if (dx > 0.4 && dx < L + 1 && Math.abs(b.z - p.z) < 2.2) hitBreakable(b, 3); }
      flash(p.x + p.face * L, p.y + 1.35, p.z, GOLD, 3.4, { life: 0.18 }); flash(p.x + p.face * L, p.y + 1.35, p.z, 0xffffff, 2.4, { tex: 'ring', life: 0.25, grow: 2 });
      shake(0.4); sfx('clang'); sfx('boom');
    });
    ride(p, arms); place();
    p.actTick = place;
    p.actEnd = () => scene.remove(arms);
  };
  // a three-headed tank in his colours parks in the middle of the stage, spins, and punches and kicks out of its barrels
  SUPER.flexar = (p) => {
    setState(p, 'super', 4.2);
    p.pose = 'crouch'; p.invuln = 4.6; p.hidden = true;
    p.x = clamp(mid(), G.minX + 0.5, G.maxX - 0.5); p.z = zClamp(0.3);
    const tank = new THREE.Group(), top = new THREE.Group(), BLK = 0x1a1a1e, cd = new Map();
    tank.add(B(3.0, 0.7, 2.2, BLK, 0, 0.55, 0), B(3.3, 0.5, 0.5, 0x2a2a30, 0, 0.3, 1.0), B(3.3, 0.5, 0.5, 0x2a2a30, 0, 0.3, -1.0), B(3.04, 0.12, 2.24, RED, 0, 0.92, 0), B(3.34, 0.08, 0.54, GOLD, 0, 0.56, 1.0), B(3.34, 0.08, 0.54, GOLD, 0, 0.56, -1.0));
    top.position.y = 1.0; top.add(P(0.85, 1.0, 0.6, BLK, 0, 0.3, 0, 10), P(0.5, 0.85, 0.3, RED, 0, 0.75, 0, 10), Ball(0.3, GOLD, 0, 0.95, 0, true));
    const limbs = [0, 1, 2].map((j) => {
      const g = new THREE.Group(), arm = B(1, 0.2, 0.2, RED, 0.5, 0, 0), end = j === 2 ? B(0.75, 0.42, 0.42, RED, 0, 0, 0) : Ball(0.38, RED);
      g.rotation.y = (j * Math.PI * 2) / 3; g.position.y = 0.35;
      g.add(P(0.2, 0.2, 1.4, GOLD, 0.9, 0, 0, 8).rotateZ(Math.PI / 2), P(0.26, 0.26, 0.18, BLK, 1.6, 0, 0, 8).rotateZ(Math.PI / 2), arm, end);
      if (j === 2) end.add(B(0.3, 0.14, 0.46, GOLD, 0.3, -0.14, 0));
      top.add(g);
      return { g, arm, end, a0: (j * Math.PI * 2) / 3 };
    });
    tank.add(top); tank.position.set(p.x, 0, p.z); ride(p, tank);
    burst(p.x, 1, p.z, RED, 12, 5, 0.16); sfx('clang');
    p.actTick = (dt) => {
      top.rotation.y += dt * 2.3;
      tank.position.y = Math.abs(Math.sin(p.st * 22)) * 0.03;
      limbs.forEach((L, j) => {
        const ext = Math.max(0, Math.sin(p.st * 7.5 + j * 2.1)) * 5.4, a = top.rotation.y + L.a0, dx = Math.cos(a), dz = -Math.sin(a);
        L.arm.scale.x = 1.6 + ext; L.arm.position.x = 1.6 + ext / 2 - 0.8; L.end.position.x = 1.8 + ext;
        if (ext < 0.8) return;
        for (const t of foes()) {
          const rx = t.x - p.x, rz = t.z - p.z, along = rx * dx + rz * dz, perp = Math.abs(rx * dz - rz * dx);
          if (along < 0.6 || along > 2.2 + ext || perp > 0.8 + t.radius || (cd.get(t) || 0) > G.time) continue;
          cd.set(t, G.time + 0.42);
          hit(p, t, 13, { knock: 6, down: Math.random() < 0.35, dir: Math.sign(dx) || 1, gain: 0 }); shake(0.12);
        }
      });
      for (const t of foes()) if (Math.hypot(t.x - p.x, t.z - p.z) < 1.5 + t.radius && (cd.get(t) || 0) < G.time) { cd.set(t, G.time + 0.42); hit(p, t, 10, { knock: 7, down: true, gain: 0 }); }
    };
    p.actEnd = () => { scene.remove(tank); p.hidden = false; burst(p.x, 1, p.z, GOLD, 12, 5, 0.16); };
  };
  LIVE.flexar = (p) => {
    dropRide(p);
    const a = atkOf(p), r = p.rig;
    for (const n of ['foreR', 'foreL', 'kneeR']) r[n].scale.set(1, 1, 1);
    if (!a) return;
    if (a.sling && p.st < 0.2) { r.foreR.scale.set(1.1, 2.6, 1.1); r.foreL.scale.set(1.1, 2.6, 1.1); return; }
    if (!a.limb) return;
    const k = clamp(1 - Math.abs(p.st - a.hit) / 0.13, 0, 1);
    if (a.long) r[a.limb].scale.set(1.25, 1 + (a.long - 1) * k, 1.25); else r[a.limb].scale.setScalar(1 + (a.big - 1) * k);
  };

  // ================================================================ HOTSCOPE: two burning pistols
  const FIRE = 0xff5a2a;
  const flame = (x, y, z, vx, n = 4) => { for (let i = 0; i < n; i++) part(x, y + rand(-0.1, 0.1), z + rand(-0.12, 0.12), Math.random() < 0.5 ? 0xff7a1a : 0xffd23f, vx * rand(0.6, 1.2), rand(-0.5, 1.5), rand(-1, 1), rand(0.1, 0.18), 0.22, true, 0); };
  const bullet = (p, o = {}) => { const s = shoot({ x: p.x + p.face * 1.0, y: p.y + 1.25, z: p.z, vx: p.face * 21, team: 'player', dmg: 7 * p.def.power, r: 0.3, color: 0xffd27a, size: [0.5, 0.08, 0.08], knock: 2, life: 0.6, ...o }); s.from = p; return s; };
  COMBOS.hotscope = [
    { dur: 0.22, hit: 0.09, dmg: 8, knock: 1.5, pose: 'atk1' },
    { dur: 0.24, hit: 0.1, dmg: 9, knock: 2.5, pose: 'atk2', reach: 0.9, fx: (p) => { flame(p.x + p.face * 1.2, p.y + 1.3, p.z, p.face * 6); flash(p.x + p.face * 1.2, p.y + 1.3, p.z, FIRE, 1.1, { life: 0.1 }); sfx('gun'); } },
    { dur: 0.46, hit: 0.2, dmg: 16, knock: 9, down: true, pose: 'atk3', reach: 1.3, fx: (p) => { flame(p.x + p.face * 1.2, p.y + 1.3, p.z, p.face * 9, 10); flash(p.x + p.face * 1.4, p.y + 1.3, p.z, 0xffd23f, 1.8, { life: 0.12 }); p.kx = -p.face * 2.5; shake(0.15); sfx('gun'); } },
  ];
  MOVES.hotscope = {
    // hangs in the air firing both guns at the ground ahead
    air: { pose: 'airdive', lift: 4.5, tick: (p, dt) => {
      p.gunT = (p.gunT || 0) - dt;
      if (p.vy < -2.5 && p.y > 1.2) p.vy = -2.5;
      if (p.gunT > 0 || p.y < 0.7) return;
      p.gunT = 0.09;
      bullet(p, { y: p.y + 1.0, vx: p.face * rand(8, 11), vy: -12, z: p.z + rand(-0.3, 0.3), grav: 0.05, dmg: 5 * p.def.power, life: 0.8, color: 0xff9a2a });
      flash(p.x + p.face * 0.9, p.y + 1.0, p.z, FIRE, 0.7, { life: 0.07 }); sfx('gun');
    } },
    // slides on his knees, shooting as he goes
    run: { dur: 0.56, pose: 'dash', lunge: 10, lungeFor: 0.4, hits: [0.08, 0.18, 0.28, 0.38], fx: (p) => { bullet(p, { y: p.y + 0.9 }); flash(p.x + p.face * 1.0, p.y + 0.9, p.z, FIRE, 0.8, { life: 0.07 }); sfx('gun'); }, tick: (p) => {
      if (p.st > 0.42) return;
      meleeHit(p, { range: p.def.reach, dmg: 9 * p.def.power, knock: 4, down: true, seen: p.seen });      // the slide itself takes the legs from under anyone in the way
      if (Math.random() < 0.5) dust(p.x - p.face * 0.4, p.z, 1);
    } },
    // both guns pour out flame in a wide sweep
    heavy: { dur: 0.82, hits: [0.18, 0.28, 0.38, 0.48, 0.58, 0.68], pose: 'special', lunge: 0, fx: (p) => {
      const last = p.hitI >= 6;
      for (const t of foes()) { const dx = (t.x - p.x) * p.face; if (dx > 0 && dx < 3.9 && Math.abs(t.z - p.z) < 1.3) hit(p, t, last ? 7 : 4, { knock: last ? 7 : 1, down: last, stun: 0.35, dir: p.face }); }
      for (const b of [...G.world.breakables]) { const dx = (b.x - p.x) * p.face; if (dx > 0 && dx < 3.9 && Math.abs(b.z - p.z) < 1.3) hitBreakable(b, 1); }
      for (let i = 0; i < 3; i++) flame(p.x + p.face * (1.1 + i), p.y + 1.25, p.z + rand(-0.5, 0.5), p.face * 8, 3);
      sfx('fwoosh');
    } },
  };
  const burnAt = (x, z, r = 1.6, dur = 2.5) => strike({ x, z, r, delay: 0.02, dur, dmg: 4, burn: 4, hurts: 'enemy', kind: 'fire', noBreak: true });
  // a big burning round: it explodes, and the ground stays alight
  SPECIAL.hotscope = (p) => {
    act(p, 'special', 0.45, 0.16, () => {
      const s = shoot({ x: p.x + p.face * 1.0, y: p.y + 1.3, z: p.z, vx: p.face * 15, team: 'player', dmg: 20, r: 0.38, explode: 2.0, color: FIRE, size: [0.5], ball: true, trail: 0xffd23f, life: 0.75, onEnd: (q) => burnAt(q.x, q.z) });
      s.from = p; flame(p.x + p.face * 1.1, p.y + 1.3, p.z, p.face * 7, 8); p.kx = -p.face * 3; sfx('gun'); shake(0.15);
    });
  };
  function turretMesh() {
    const g = new THREE.Group(), head = new THREE.Group(), BLK = 0x1c1c20;
    for (const a of [0, 2.09, 4.19]) { const leg = B(0.08, 0.8, 0.08, BLK, Math.cos(a) * 0.35, 0.36, Math.sin(a) * 0.35); leg.rotation.z = -Math.cos(a) * 0.5; leg.rotation.x = Math.sin(a) * 0.5; g.add(leg); }
    head.position.y = 0.95;
    head.add(B(0.7, 0.5, 0.55, 0xf2f2f2, 0, 0, 0), B(0.72, 0.14, 0.57, RED, 0, 0.1, 0), P(0.09, 0.09, 0.9, BLK, 0.7, 0.05, 0.14, 8).rotateZ(Math.PI / 2), P(0.09, 0.09, 0.9, BLK, 0.7, 0.05, -0.14, 8).rotateZ(Math.PI / 2), P(0.12, 0.16, 0.7, BLK, 0, 0.55, 0, 8), Ball(0.1, FIRE, 0, 0.92, 0, true));
    g.add(head); g.userData.head = head;
    return g;
  }
  // sets a turret down: it fires along the street both ways and calls fire down from above
  SUPER.hotscope = (p) => {
    p.invuln = 1.0;
    act(p, 'super', 0.7, 0.3, () => {
      const x = clamp(p.x + p.face * 1.1, G.minX + 0.5, G.maxX - 0.5), z = p.z, tur = turretMesh(), head = tur.userData.head;
      let side = 0.2, sky = 0.35, n = 0;
      tur.position.set(x, 0, z);
      groundRing(x, z, FIRE, 3, 0.4); dust(x, z, 6); sfx('clang');
      prop(tur, 5.0, (t, dt) => {
        side -= dt; sky -= dt;
        head.rotation.y += dt * 3;
        if (side <= 0) {
          side = 0.3;
          const dir = n++ % 2 ? -1 : 1;
          shoot({ x: x + dir * 0.9, y: 1.0, z, vx: dir * 16, team: 'player', ally: true, from: p, dmg: 7 * p.def.power, r: 0.4, pierce: 4, knock: 3, color: FIRE, size: [0.8, 0.16, 0.16], trail: 0xffd23f, life: 1.2 });
          flash(x + dir * 0.9, 1.0, z, FIRE, 1.0, { life: 0.08 }); sfx('gun');
        }
        if (sky <= 0) {
          sky = 0.5;
          const list = foes(), f = list.length ? pick(list) : null;
          strike({ x: f ? f.x : G.camX + rand(-VIEW, VIEW), z: f ? f.z : rand(G.world.zMin, G.world.zMax), r: 1.3, delay: 0.45, dur: 0.6, dmg: 10 * p.def.power, burn: 3, hurts: 'enemy', kind: 'fire' });
          flash(x, 2.0, z, 0xffd23f, 1.2, { life: 0.1 }); part(x, 1.9, z, FIRE, 0, 16, 0, 0.16, 0.3, true, 0);
        }
      }, () => { burst(x, 0.8, z, 0x9aa0a8, 10, 5, 0.16); steam(x, 1, z, 5); sfx('break'); });
    }, 'crouch');
  };

  // ================================================================ SHAQ LIGHT: the knight of light
  const PUR = 0xa050ff, WHITE = 0xffffff;
  COMBOS.shaq = [
    { dur: 0.3, hit: 0.13, dmg: 10, knock: 2, pose: 'atk1', fx: (p) => slash(p, PUR, 2.6, -0.9) },
    { dur: 0.3, hit: 0.13, dmg: 10, knock: 2.5, pose: 'atk2', fx: (p) => slash(p, PUR, 2.6, 0.5) },
    { dur: 0.52, hit: 0.22, dmg: 18, knock: 9, down: true, pose: 'atk3', fx: (p) => { slash(p, WHITE, 3.2, -0.4, 0.2); slash(p, PUR, 2.8, 0.4, 0.22); flash(p.x + p.face * 1.5, p.y + 1.3, p.z, WHITE, 1.6, { life: 0.12 }); shake(0.2); } },
  ];
  MOVES.shaq = {
    // belly flop
    air: { pose: 'airdive', vx: 2, vy: -16, dmg: 9, knock: 5, land: (p) => { areaHit(p, 2.7, { dmg: 16 * p.def.power, knock: 7, down: true }); groundRing(p.x, p.z, WHITE, 4.6, 0.45); dust(p.x, p.z, 10); decal(p.x, p.z, 2.2, 5); shake(0.4); sfx('boom'); p.landT = 0.38; } },
    // a dash that leaves a strip of light on the ground: it burns whoever stands in it
    run: { dur: 0.5, pose: 'dash', lunge: 15, lungeFor: 0.3, sweep: [0, 0.32], dmg: 10, knock: 3, tick: (p, dt) => {
      p.trailT = (p.trailT || 0) - dt;
      if (p.st > 0.3 || p.trailT > 0) return;
      p.trailT = 0.045;
      const x = p.x, z = p.z, m = B(0.75, 0.05, 0.7, WHITE, x, 0.07, z, true), cd = new Map();
      prop(m, 1.7, (t) => {
        m.scale.z = 0.7 * (1 - t / 1.8); m.scale.y = 0.05 + Math.abs(Math.sin(t * 20)) * 0.04;
        for (const f of foes()) if (f.y < 0.6 && Math.abs(f.x - x) < 0.5 + f.radius && Math.abs(f.z - z) < 0.75 && (cd.get(f) || 0) < G.time) { cd.set(f, G.time + 0.6); hit(p, f, 3, { stun: 0.25, knock: 0.5, gain: 0.6 }); }
        if (Math.random() < 0.08) part(x + rand(-0.3, 0.3), 0.1, z + rand(-0.3, 0.3), 0xe0c8ff, 0, rand(1, 2.5), 0, 0.06, 0.4, true, 0);
      });
    } },
    // a beam of white light comes straight down
    heavy: { dur: 0.7, hit: 0.25, pose: 'heavy', lunge: 0, fx: (p) => {
      const t = foeAhead(p, 6.5, 1.8), x = t ? t.x : p.x + p.face * 2.5, z = t ? t.z : p.z;
      strike({ x, z, r: 1.5, delay: 0.2, dmg: 23 * p.def.power, hurts: 'enemy', kind: 'beam', beam: WHITE, color: WHITE });
      flash(p.x, p.y + 2.6, p.z, WHITE, 1.4, { life: 0.14 }); sfx('special');
    } },
  };
  // a purple ray straight ahead that jumps from the enemy it hits to the next one
  SPECIAL.shaq = (p) => {
    act(p, 'special', 0.45, 0.16, () => {
      let a = [p.x + p.face * 0.9, p.y + 1.4, p.z], t = foeAhead(p, 15, 1.3);
      sfx('laser');
      if (!t) { bolt(a, [p.x + p.face * 13, p.y + 1.4, p.z], PUR, 0.16, 0.16); return; }
      const done = new Set();
      for (let i = 0; i < 4 && t; i++) {
        const b = [t.x, t.y + 1.1 * t.scale, t.z], m = [(a[0] + b[0]) / 2 + rand(-0.3, 0.3), (a[1] + b[1]) / 2 + rand(-0.4, 0.4), (a[2] + b[2]) / 2];
        bolt(a, m, PUR, 0.16, 0.2); bolt(m, b, PUR, 0.16, 0.2); bolt(a, b, WHITE, 0.05, 0.2);
        flash(b[0], b[1], b[2], PUR, 1.8, { life: 0.16 });
        done.add(t); hit(p, t, [17, 13, 11, 9][i], { stun: 0.6, knock: 2, dir: p.face });
        a = b;
        const from = t;
        t = foes().filter((f) => !done.has(f) && Math.hypot(f.x - from.x, f.z - from.z) < 7).sort((q, r) => Math.hypot(q.x - from.x, q.z - from.z) - Math.hypot(r.x - from.x, r.z - from.z))[0];
      }
    });
  };
  // a cross of purple light comes down in the middle of the stage and throws rays of light in every direction
  SUPER.shaq = (p) => {
    p.invuln = 1.3;
    act(p, 'super', 0.9, 0.3, () => {
      const x = clamp(mid(), G.minX + 1, G.maxX - 1), z = zClamp(0.2), cross = new THREE.Group(), cd = new Map();
      cross.add(B(0.6, 4.6, 0.6, PUR, 0, 2.3, 0, true), B(2.6, 0.6, 0.6, PUR, 0, 3.1, 0, true), B(0.24, 4.3, 0.64, WHITE, 0, 2.3, 0, true), B(2.3, 0.24, 0.64, WHITE, 0, 3.1, 0, true));
      let ray = 0.5, landed = false;
      sfx('special');
      prop(cross, 5.6, (t, dt) => {
        cross.position.set(x, t < 0.35 ? 13 * (1 - (t / 0.35) ** 2) : Math.sin(t * 3) * 0.08, z);
        cross.scale.setScalar(t > 5.2 ? Math.max(0.05, (5.6 - t) / 0.4) : 1);
        if (t < 0.35) return;
        if (!landed) { landed = true; groundRing(x, z, PUR, 7, 0.6); dust(x, z, 12); decal(x, z, 2.6, 6); shake(0.55); sfx('boom'); for (const f of foes()) if (Math.hypot(f.x - x, f.z - z) < 2.4 + f.radius) hit(p, f, 28, { down: true, knock: 8, launch: 7, gain: 0 }); }
        for (const f of foes()) if (Math.hypot(f.x - x, f.z - z) < 1.3 + f.radius && (cd.get(f) || 0) < G.time) { cd.set(f, G.time + 0.9); hit(p, f, 11, { down: true, knock: 7, gain: 0 }); }
        ray -= dt;
        if (ray > 0) return;
        ray = 0.26;
        const a = rand(0, Math.PI * 2), dx = Math.cos(a), dz = Math.sin(a) * 0.55, L = 13, n = Math.hypot(dx, dz), ux = dx / n, uz = dz / n;
        bolt([x, 1.4, z], [x + ux * L, 1.4, z + uz * L], Math.random() < 0.5 ? WHITE : 0xe0c8ff, 0.22, 0.16);
        flash(x, 3.1, z, WHITE, 2.2, { life: 0.1 });
        for (const f of foes()) { const rx = f.x - x, rz = f.z - z, along = rx * ux + rz * uz; if (along > 0.5 && along < L && Math.abs(rx * uz - rz * ux) < 0.7 + f.radius) hit(p, f, 9, { knock: 3, stun: 0.4, dir: Math.sign(ux) || 1, gain: 0 }); }
      }, () => { burst(x, 2, z, PUR, 14, 6, 0.16, true); flash(x, 2.4, z, WHITE, 4, { tex: 'ring', life: 0.3, grow: 2 }); });
    });
  };

  // ================================================================ TRIX PERFECTIONIST
  const TBLUE = 0x3a6aff;
  COMBOS.trix = [
    { dur: 0.26, hit: 0.11, dmg: 9, knock: 2, pose: 'atk1', reach: 0.2, fx: (p) => slash(p, TBLUE, 2.4, 0.2) },
    { dur: 0.26, hit: 0.11, dmg: 9, knock: 2.5, pose: 'atk2', reach: 0.2, fx: (p) => slash(p, 0xf6d05a, 2.4, -0.2) },
    { dur: 0.5, hit: 0.21, dmg: 17, knock: 9, down: true, pose: 'atk3', reach: 0.3, fx: (p) => { slash(p, TBLUE, 3.0, 0, 0.2); slash(p, WHITE, 2.4, 0.5, 0.2); } },
  ];
  function building(kind) {
    const g = new THREE.Group(), parts = [];
    const add = (m) => { parts.push({ m, home: m.position.clone(), rot: m.rotation.clone(), dir: [m.position.x * 0.5 + rand(-0.8, 0.8), rand(0.3, 1.3), m.position.z * 0.8 + rand(-0.8, 0.8)], spin: [rand(-5, 5), rand(-5, 5), rand(-5, 5)] }); g.add(m); };
    if (kind === 'bus') {
      for (let i = 0; i < 4; i++) { const x = -1.95 + i * 1.3; add(B(1.28, 1.0, 1.5, 0xd8202a, x, 0.9, 0)); add(B(1.28, 0.95, 1.5, 0xc01a22, x, 1.9, 0)); add(B(0.9, 0.42, 1.54, 0xbfe9ff, x, 1.05, 0)); add(B(0.9, 0.42, 1.54, 0xbfe9ff, x, 2.0, 0)); }
      for (const x of [-1.6, 1.6]) for (const z of [-0.7, 0.7]) add(P(0.36, 0.36, 0.22, 0x15151a, x, 0.36, z, 10).rotateX(Math.PI / 2));
      add(B(5.24, 0.1, 1.56, 0xf2f2f2, 0, 1.41, 0)); add(B(5.3, 0.12, 1.5, 0xa01018, 0, 2.43, 0));
    } else {
      for (const x of [-0.8, 0.8]) for (const y of [0.55, 1.6]) for (const z of [-0.65, 0.65]) add(B(1.58, 1.04, 1.28, 0xf2e2c0, x, y, z));
      for (const s of [-1, 1]) { const r = B(2.3, 0.2, 2.9, 0xc0392b, s * 0.85, 2.7, 0); r.rotation.z = -s * 0.62; add(r); }
      add(B(0.5, 1.0, 0.1, 0x7a4a22, 0, 0.5, 1.32)); add(B(0.5, 0.5, 0.1, 0xbfe9ff, -0.95, 1.55, 1.32)); add(B(0.5, 0.5, 0.1, 0xbfe9ff, 0.95, 1.55, 1.32)); add(B(0.4, 0.8, 0.4, 0x8a5a4a, 0.9, 3.2, -0.4));
    }
    return { g, parts };
  }
  MOVES.trix = {
    air: { pose: 'airdive', vx: 9, vy: -12, dmg: 12, knock: 6, tick: (p) => { if (Math.random() < 0.4) slash(p, TBLUE, 2.2, rand(-0.5, 0.5), 0.12, 0.6); }, land: (p) => groundRing(p.x, p.z, TBLUE, 3, 0.3) },
    // a flying kick along a perfectly straight line
    run: { dur: 0.46, pose: 'dash', lunge: 16, lungeFor: 0.28, sweep: [0, 0.3], dmg: 13, knock: 7, down: true, tick: (p) => { if (p.st < 0.28) fx(B(0.9, 0.04, 0.04, 0xf6d05a, p.x - p.face * 0.6, p.y + 1.0, p.z, true), 0.3); } },
    // shuts one enemy in a bubble that hurts them for as long as it lasts
    heavy: { dur: 0.6, hit: 0.22, pose: 'special', lunge: 0, fx: (p) => {
      const t = foeAhead(p, 3.4, 1.3);
      sfx('bubble');
      if (!t) { flash(p.x + p.face * 1.4, p.y + 1.3, p.z, 0x9fe0ff, 1.6, { tex: 'ring', life: 0.25, grow: 1.5 }); return; }
      if (!soft(t)) { hit(p, t, 20, { dir: p.face, knock: 2 }); splash(t.x, t.y + 1.2, t.z, 8); return; }
      const orb = glass(1.0 * Math.max(1, t.scale), 0x7fd8ff, 0.38), x = t.x, z = t.z;
      let bite = 0.5;
      scene.add(orb); addPower(6);
      carry(t, 3.0, (f, k, dt) => {
        f.x = x; f.z = z; f.y += (0.9 + Math.sin(k * 20) * 0.15 - f.y) * Math.min(1, dt * 6);
        orb.position.set(f.x, f.y + 1.0 * f.scale, f.z);         bite -= dt;
        if (bite <= 0) { bite = 0.5; f.invuln = 0; hit(p, f, 4, { stun: 3.2 - k * 3, knock: 0.01, gain: 1.5 }); f.kx = 0; }
      }, (f) => { hit(p, f, 5, { down: true, knock: 3 }); });
      prop(new THREE.Group(), 3.15, () => { if (!t.alive || t.state === 'dead') orb.visible = false; }, () => { scene.remove(orb); if (orb.visible) { splash(orb.position.x, orb.position.y, orb.position.z, 12); sfx('splash'); } });
    } },
  };
  // a pen thrown hard enough to go through three of them
  SPECIAL.trix = (p) => {
    act(p, 'special', 0.36, 0.13, () => {
      const pen = () => { const g = new THREE.Group(); g.add(B(0.7, 0.07, 0.07, TBLUE, 0, 0, 0, true), B(0.14, 0.05, 0.05, 0xf6d05a, 0.42, 0, 0, true), B(0.12, 0.09, 0.09, 0xf2f2f2, -0.36, 0, 0, true)); if (p.face < 0) g.rotation.y = Math.PI; return g; };
      const s = shoot({ x: p.x + p.face * 0.9, y: p.y + 1.35, z: p.z, vx: p.face * 23, team: 'player', dmg: 21, r: 0.36, pierce: 2, knock: 3, build: pen, color: TBLUE, trail: 0x9fc0ff, life: 0.8 });
      s.from = p; flash(p.x + p.face * 0.9, p.y + 1.35, p.z, TBLUE, 0.9, { life: 0.08 }); sfx('swing');
    });
  };
  // throws a small house or a red double-decker bus down, lets it smash to pieces, then puts every piece back
  SUPER.trix = (p) => {
    p.invuln = 3.0;
    act(p, 'super', 2.7, 0.3, () => {
      const kind = Math.random() < 0.5 ? 'bus' : 'house', { g, parts } = building(kind), x = clamp(p.x + p.face * 4.5, G.minX + 2.5, G.maxX - 2.5), z = zClamp(0.2), HW = VIEW * 0.9;
      let hit1 = false, hit2 = false;
      g.position.set(x, 13, z);
      banner(kind === 'bus' ? 'DOUBLE-DECKER!' : 'HOUSE CALL!', '', 0.9);
      prop(g, 2.35, (t) => {
        g.position.y = t < 0.4 ? 13 * (1 - (t / 0.4) ** 2) : 0;
        if (t >= 0.4 && !hit1) {
          hit1 = true;
          hurtArea({ x, hw: HW, z0: -9, z1: 9, dmg: 40 * p.def.power, hurts: 'enemy', down: true });
          for (const b of [...G.world.breakables]) if (Math.abs(b.x - x) < HW) hitBreakable(b, 9);
          for (let i = -2; i <= 2; i++) dust(x + i * 1.3, z, 4);
          groundRing(x, z, 0xffffff, 9, 0.5); decal(x, z, 3.4, 6); shake(0.7); sfx('boom'); sfx('break');
        }
        const e = t < 0.4 ? 0 : t < 1.2 ? 1 - (1 - clamp((t - 0.4) / 0.5, 0, 1)) ** 2 : 1 - clamp((t - 1.2) / 0.55, 0, 1) ** 2;
        for (const q of parts) {
          q.m.position.set(q.home.x + q.dir[0] * e * 3.2, lerp(q.home.y, 0.25, e) + Math.sin(e * Math.PI) * 1.4 * q.dir[1], q.home.z + q.dir[2] * e * 1.5);
          q.m.rotation.set(q.rot.x + q.spin[0] * e, q.rot.y + q.spin[1] * e, q.rot.z + q.spin[2] * e);
        }
        if (t >= 1.75 && !hit2) {
          hit2 = true;                                              // back together, exactly as it was
          for (const f of foes()) if (!f.boss && f.state === 'down' && Math.abs(f.x - x) < HW) setState(f, 'hurt', 0.2);      // whoever the fall flattened is caught by the second hit too
          hurtArea({ x, hw: HW, z0: -9, z1: 9, dmg: 30 * p.def.power, hurts: 'enemy', down: true });
          flash(x, 1.6, z, 0xffffff, 6, { tex: 'ring', life: 0.3, grow: 1.6 }); flash(x, 1.6, z, 0xf6d05a, 4, { life: 0.2 });
          banner('PERFECT.', '', 0.9); shake(0.3); sfx('pick'); sfx('clang');
        }
        if (t > 2.1) g.scale.setScalar(Math.max(0.05, (2.35 - t) / 0.25));
      }, () => burst(x, 1.4, z, 0xf6d05a, 16, 6, 0.14, true));
    });
  };

  // ================================================================ POWER PUNCH: the boxer
  const CYAN = 0x35e0ff;
  COMBOS.punch = [
    { dur: 0.18, hit: 0.07, dmg: 7, knock: 1.2, pose: 'atk1' },
    { dur: 0.22, hit: 0.09, dmg: 9, knock: 2, pose: 'atk2' },
    { dur: 0.46, hit: 0.19, dmg: 17, knock: 3, down: true, launch: 11, pose: 'atk3', lunge: 3, fx: (p) => { flash(p.x + p.face * 1.0, p.y + 1.9, p.z, CYAN, 1.8, { life: 0.14 }); flash(p.x + p.face * 1.0, p.y + 1.5, p.z, WHITE, 1.2, { tex: 'ring', life: 0.2, grow: 1.8 }); } },
  ];
  MOVES.punch = {
    // superman punch: the landing lets off a small pulse of blue energy
    air: { pose: 'airdive', vx: 10, vy: -10, dmg: 12, knock: 7, land: (p) => { areaHit(p, 1.9, { dmg: 9 * p.def.power, knock: 4, down: true }); groundRing(p.x, p.z, CYAN, 3.2, 0.35); flash(p.x, 0.6, p.z, CYAN, 2.2, { tex: 'soft', life: 0.2 }); sfx('zap'); } },
    // ducks under and works the body: three quick hits on the way through
    run: { dur: 0.5, pose: 'dash', lunge: 9, lungeFor: 0.4, hits: [0.12, 0.22, 0.32], dmg: 6, knock: 1, stun: 0.5, invuln: 0.3, fx: (p) => flash(p.x + p.face * 0.9, p.y + 1.0, p.z, CYAN, 0.9, { life: 0.08 }) },
    // grabs one and bites their ear, then shoves them off
    heavy: { dur: 1.0, hit: 0.18, pose: 'special', lunge: 1,
      fx: (p) => {
        const t = foeAhead(p, 2.3, 1.1);
        p.held = null; p.bites = 0;
        if (!t) return;
        if (!soft(t)) { hit(p, t, 20, { dir: p.face, knock: 2 }); flash(t.x, t.y + 1.6 * t.scale, t.z, WHITE, 1.2, { life: 0.12 }); return; }
        p.held = t; setState(t, 'hurt', 1.1); t.hurtPose = 'hurt';
      },
      tick: (p) => {
        const t = p.held;
        if (!t || !t.alive || t.state === 'dead') return;
        if (p.bites > 3) return;
        t.x = p.x + p.face * 0.75; t.z = p.z; t.y = 0.1; t.vy = 0; t.kx = 0;
        if (p.st < 0.34 + p.bites * 0.19) return;
        t.invuln = 0;
        if (p.bites < 3) { hit(p, t, 6, { stun: 1, knock: 0.01, gain: 3 }); flash(t.x, t.y + 1.7 * t.scale, t.z, WHITE, 0.9, { life: 0.1 }); for (let i = 0; i < 3; i++) part(t.x, t.y + 1.7 * t.scale, t.z, 0xff5a4a, rand(-2, 2), rand(1, 3), rand(-1, 1), 0.06, 0.3); }
        else { hit(p, t, 7, { down: true, knock: 8, dir: p.face }); p.held = null; }
        p.bites++;
      } },
  };
  // dives forward, both fists first
  SPECIAL.punch = (p) => {
    setState(p, 'special', 0.5);
    p.pose = 'dash'; p.invuln = Math.max(p.invuln, 0.3);
    const seen = new Set();
    p.actTick = () => {
      if (p.st > 0.34) return;
      p.vx = p.face * 17;
      meleeHit(p, { range: p.def.reach + 0.5, dmg: 22 * p.def.power, knock: 9, down: true, seen });
      flash(p.x - p.face * 0.3, p.y + 1.1, p.z, CYAN, 1.5, { tex: 'soft', life: 0.16, grow: 0.2, op: 0.6 });
    };
  };
  // grows to about twice the size for seven seconds: half as strong again, and a little faster
  // (the design asked for two and a half times, but at that size his head is off the top of the screen)
  SUPER.punch = (p) => {
    p.invuln = 1.3;
    act(p, 'super', 0.8, 0.3, () => {
      if (!p.big) { p.big = { power: p.def.power, speed: p.def.speed, reach: p.def.reach, radius: p.radius }; p.def.power *= 1.5; p.def.speed *= 1.12; p.def.reach *= 1.9; p.radius *= 1.9; }
      p.bigEnd = G.time + 7;
      groundRing(p.x, p.z, CYAN, 6, 0.6); flash(p.x, p.y + 1.5, p.z, CYAN, 5, { tex: 'ring', life: 0.4, grow: 1.5 }); shake(0.4); sfx('boom');
    });
  };
  LIVE.punch = (p) => {
    const on = p.big && p.bigEnd > G.time && p.state !== 'dead';
    if (p.big && !on) { Object.assign(p.def, { power: p.big.power, speed: p.big.speed, reach: p.big.reach }); p.radius = p.big.radius; p.big = null; steam(p.x, p.y + 1.5, p.z, 6); sfx('ui'); }
    size(p, on ? 2.1 : 1, 0.12);
    if (on && p.bigEnd - G.time < 1.2 && Math.floor(G.time * 12) % 2) p.rig.root.scale.setScalar(p.scale * p.sizeK * 0.94);      // flickers just before it wears off
  };

  // ================================================================ BUBBLE BOY
  const AQUA = 0x4fd8ff, PALE = 0xbfe9ff;
  const bubbles = (x, y, z, n = 5, sp = 1) => { for (let i = 0; i < n; i++) flash(x + rand(-0.4, 0.4), y + rand(-0.3, 0.3), z, PALE, rand(0.25, 0.5), { tex: 'ring', life: rand(0.4, 0.8), grow: 0.3, vx: rand(-1, 1) * sp, vy: rand(0.6, 2) }); };
  COMBOS.bubble = [
    { dur: 0.26, hit: 0.11, dmg: 9, knock: 2, pose: 'atk1', fx: (p) => flash(p.x + p.face * 1.9, p.y + 1.2, p.z, AQUA, 0.8, { life: 0.1 }) },
    { dur: 0.26, hit: 0.11, dmg: 9, knock: 2.5, pose: 'atk2', fx: (p) => flash(p.x + p.face * 1.9, p.y + 1.2, p.z, AQUA, 0.8, { life: 0.1 }) },
    // the last thrust blows a bubble on the spear tip, which pops
    { dur: 0.5, hit: 0.22, dmg: 16, knock: 8, down: true, pose: 'atk1', reach: 0.5, fx: (p) => { const x = p.x + p.face * 2.2; flash(x, p.y + 1.2, p.z, PALE, 2.0, { tex: 'ring', life: 0.22, grow: 1.4 }); splash(x, p.y + 1.2, p.z, 10); bubbles(x, p.y + 1.2, p.z, 6, 2); sfx('splash'); } },
  ];
  MOVES.bubble = {
    // rides a bubble down; it pops when it lands
    air: { pose: 'air', vx: 3, vy: -8,
      tick: (p) => { if (!p.ride) { p.ride = ride(p, glass(0.85, 0x7fd8ff, 0.45)); sfx('bubble'); } p.vy = Math.max(p.vy, -9); p.ride.position.set(p.x, p.y - 0.55, p.z); if (Math.random() < 0.3) bubbles(p.x, p.y, p.z, 1); },
      land: (p) => { areaHit(p, 2.6, { dmg: 16 * p.def.power, knock: 6, down: true }); splash(p.x, 0.4, p.z, 16); bubbles(p.x, 0.6, p.z, 8, 3); groundRing(p.x, p.z, PALE, 4.4, 0.4); sfx('splash'); shake(0.25); } },
    // surfs forward on a rolling bubble
    run: { dur: 0.58, pose: 'dash', lunge: 11, lungeFor: 0.42, sweep: [0.05, 0.44], dmg: 12, knock: 6, down: true, tick: (p) => { if (p.st < 0.42) { bubbles(p.x - p.face * 0.4, 0.4, p.z, 1); if (Math.random() < 0.4) part(p.x - p.face * 0.3, 0.1, p.z + rand(-0.3, 0.3), PALE, -p.face * rand(1, 3), rand(1, 3), 0, 0.08, 0.3, true); } } },
    // a stream of tiny bubbles from the open hand
    heavy: { dur: 0.82, hits: [0.14, 0.2, 0.26, 0.32, 0.38, 0.44, 0.5, 0.56, 0.62], pose: 'special', lunge: 0, fx: (p) => {
      const s = shoot({ x: p.x + p.face * 0.9, y: p.y + 1.3, z: p.z, vx: p.face * rand(9, 13), vy: rand(-0.8, 1.4), vz: rand(-2, 2), team: 'player', dmg: 4 * p.def.power, r: 0.28, knock: 1, color: PALE, size: [rand(0.2, 0.34)], ball: true, life: 0.7 });
      s.from = p; if (p.hitI % 3 === 1) sfx('bubble');
    } },
  };
  // carries a regular enemy up out of sight in a bubble and drops them somewhere else on the stage
  function floatAway(p, t) {
    const orb = glass(1.05 * Math.max(1, t.scale), 0x7fd8ff, 0.4);
    scene.add(orb); t.safe = true; sfx('bubble'); addPower(5);
    carry(t, 1.5, (f, k, dt) => { f.y += dt * (2 + k * 9); f.x += Math.sin(k * 14) * dt * 1.2; orb.position.set(f.x, f.y + 1.0 * f.scale, f.z); if (Math.random() < 0.3) bubbles(f.x, f.y, f.z, 1); }, (f) => {
      scene.remove(orb);
      f.safe = false; f.x = clamp(mid() + rand(-VIEW + 1, VIEW - 1), G.minX + 0.5, G.maxX - 0.5); f.z = rand(G.world.zMin + 0.5, G.world.zMax - 0.5); f.y = 10; f.vy = -4; f.invuln = 0;
      setState(f, 'hurt', 2); f.hurtPose = 'hurt2';
      let landed = false;
      prop(new THREE.Group(), 2.2, () => {
        if (landed || !f.alive || f.y > 0.05) return;
        landed = true; f.invuln = 0; if (f.state === 'down') setState(f, 'hurt', 0.2);
        hit(p, f, 20, { down: true, knock: 3, launch: 5, gain: 4 }); splash(f.x, 0.3, f.z, 10); dust(f.x, f.z, 6); shake(0.25); sfx('boom');
      });
    });
    prop(new THREE.Group(), 1.7, () => { if (!t.alive) { scene.remove(orb); } });
  }
  SPECIAL.bubble = (p) => {
    act(p, 'special', 0.45, 0.16, () => {
      const s = shoot({ x: p.x + p.face * 0.9, y: p.y + 1.2, z: p.z, vx: p.face * 8.5, team: 'player', dmg: 24, r: 0.55, knock: 3, life: 1.7, color: PALE,
        build: () => glass(0.5, 0x9fe0ff, 0.5), onHit: (t) => { if (!soft(t)) return false; floatAway(p, t); return true; }, onEnd: (q) => { splash(q.x, q.y, q.z, 8); } });
      s.from = p; bubbles(p.x + p.face * 0.9, p.y + 1.2, p.z, 4); sfx('bubble');
    });
  };
  function bubbleMonster() {
    const g = new THREE.Group(), DEEP = 0x1c3aa8;
    g.add(glass(2.3, AQUA, 0.5), glass(1.7, 0x2a8cff, 0.35));
    for (const s of [-1, 1]) {
      g.add(Ball(0.42, 0xffffff, 1.7, 0.7, s * 0.75, true), Ball(0.2, DEEP, 2.02, 0.7, s * 0.75, true));
      const horn = P(0.02, 0.36, 1.3, DEEP, 0.3, 2.3, s * 1.1, 6); horn.rotation.x = s * 0.5; g.add(horn);
      g.add(glass(0.85, AQUA, 0.5)); g.children[g.children.length - 1].position.set(1.2, -0.5, s * 2.3);
    }
    g.add(B(0.3, 0.5, 1.5, DEEP, 2.0, -0.3, 0, true));
    for (let i = 0; i < 4; i++) g.add(B(0.2, 0.24, 0.22, 0xffffff, 2.12, -0.12, -0.56 + i * 0.37, true));
    for (let i = 0; i < 8; i++) { const b = glass(rand(0.25, 0.5), PALE, 0.5); b.position.set(rand(-2.8, -0.5), rand(-1.6, 2.2), rand(-2.2, 2.2)); g.add(b); }
    return g;
  }
  // swells into a bubble monster as tall as the street and goes right across the stage
  SUPER.bubble = (p) => {
    setState(p, 'super', 2.3);
    p.pose = 'charge'; p.invuln = 2.7; p.hidden = true;
    const mon = bubbleMonster(), dir = p.face, seen = new Set(), x0 = G.camX - dir * (VIEW + 3.5), x1 = G.camX + dir * (VIEW + 3.5);
    mon.rotation.y = dir > 0 ? 0 : Math.PI;
    ride(p, mon);
    p.actTick = () => {
      const k = clamp(p.st / 2.2, 0, 1), x = lerp(x0, x1, k);
      mon.position.set(x, 2.3 + Math.sin(p.st * 9) * 0.2, 0.2); mon.scale.set(1 + Math.sin(p.st * 11) * 0.05, 1 - Math.sin(p.st * 11) * 0.05, 1);
      bubbles(x - dir * 2, rand(0.5, 3.5), rand(-2, 2), 2, 2); shake(0.12);
      if (Math.random() < 0.3) splash(x + rand(-1, 1), 0.2, rand(-2, 2), 3);
      for (const t of foes()) if (!seen.has(t) && Math.abs(t.x - x) < 2.4 + t.radius) { seen.add(t); hit(p, t, 62, { down: true, knock: 10, launch: 9, dir, gain: 0 }); }
      for (const b of [...G.world.breakables]) if (Math.abs(b.x - x) < 2.4) hitBreakable(b, 9);
    };
    p.actEnd = () => { scene.remove(mon); p.hidden = false; splash(p.x, 1, p.z, 10); };
  };
  LIVE.bubble = dropRide;

  // ================================================================ UNOVA: the sorceress
  const MINT = 0x4aff8a, MAG = 0xe83aa8;
  const sparkle = (x, y, z, c = MINT, n = 6) => { for (let i = 0; i < n; i++) part(x + rand(-0.4, 0.4), y + rand(-0.4, 0.4), z + rand(-0.2, 0.2), i % 3 ? c : 0xffffff, rand(-1.5, 1.5), rand(0, 2.5), 0, 0.07, rand(0.25, 0.5), true, 0); };
  const spark = (p, big) => {
    const s = shoot({ x: p.x + p.face * 0.9, y: p.y + 1.35, z: p.z, vx: p.face * 15, team: 'player', dmg: (big ? 17 : 9) * p.def.power, gain: 0.5, r: big ? 0.5 : 0.38, pierce: big ? 1 : 0, down: big, knock: big ? 7 : 1.5, color: MINT, size: [big ? 0.5 : 0.32], ball: true, trail: 0xbfffd0, life: big ? 0.38 : 0.33 });
    s.from = p; flash(p.x + p.face * 0.9, p.y + 1.35, p.z, MINT, big ? 1.4 : 0.9, { life: 0.1 }); sfx('zap');
  };
  COMBOS.unova = [
    { dur: 0.26, hit: 0.1, pose: 'atk1', lunge: 0, fx: (p) => spark(p, false) },
    { dur: 0.26, hit: 0.1, pose: 'atk2', lunge: 0, fx: (p) => spark(p, false) },
    { dur: 0.5, hit: 0.2, pose: 'atk3', lunge: 0, fx: (p) => spark(p, true) },
  ];
  // an original monster for her to ride: a round magenta fuzzball with odd eyes and a big square-toothed grin
  function fuzzball() {
    const g = new THREE.Group(), body = Ball(0.95, MAG, 0, 0.9, 0);
    body.scale.y *= 0.85; g.add(body);
    g.add(Ball(0.3, 0xffffff, 0.72, 1.25, -0.3, true), Ball(0.13, 0x15151a, 0.98, 1.27, -0.3, true), Ball(0.17, 0xffffff, 0.8, 1.2, 0.36, true), Ball(0.08, 0x15151a, 0.95, 1.2, 0.36, true));
    g.add(B(0.2, 0.26, 1.0, 0x5a1040, 0.86, 0.72, 0));
    for (let i = 0; i < 5; i++) g.add(B(0.1, 0.16, 0.16, 0xfff8e0, 0.95, 0.78 - (i % 2) * 0.1, -0.38 + i * 0.19, true));
    for (const s of [-1, 1]) { const h = P(0.02, 0.14, 0.4, 0xffd23f, 0.1, 1.85, s * 0.42, 5); h.rotation.x = s * 0.4; g.add(h); g.add(B(0.4, 0.2, 0.34, 0xb02a80, 0.15, 0.1, s * 0.45), Ball(0.24, MAG, 0.2, 0.75, s * 0.98)); }
    for (let i = 0; i < 6; i++) { const t = P(0.01, 0.07, 0.3, 0xff7ad0, rand(-0.5, 0.3), 1.7 + rand(-0.1, 0.1), rand(-0.5, 0.5), 4); t.rotation.z = rand(-0.5, 0.5); g.add(t); }
    return g;
  }
  MOVES.unova = {
    // rides a magenta monster down out of the sky
    air: { pose: 'air', vx: 2, vy: -14,
      tick: (p) => { if (!p.ride) { p.ride = ride(p, fuzzball()); sparkle(p.x, p.y, p.z, MAG, 8); sfx('special'); } p.ride.position.set(p.x, p.y - 1.5, p.z); p.ride.rotation.y = p.face > 0 ? 0 : Math.PI; },
      land: (p) => {
        areaHit(p, 2.8, { dmg: 17 * p.def.power, knock: 7, down: true });
        groundRing(p.x, p.z, MAG, 4.8, 0.45); dust(p.x, p.z, 8); shake(0.4); sfx('boom');
        const m = p.ride, x = p.x, z = p.z; p.ride = null;
        if (m) { m.position.set(x, 0, z); prop(m, 0.6, (t) => { m.scale.set(1 + Math.sin(t * 14) * 0.08, 1 - Math.sin(t * 14) * 0.08, 1); }, () => sparkle(x, 1, z, MAG, 10)); }      } },
    // vanishes in sparkles and steps out further along, hitting whoever she passed through
    run: { dur: 0.4, hit: 0.12, pose: 'dash', lunge: 0, invuln: 0.4, fx: (p) => {
      const x0 = p.x, x1 = clamp(p.x + p.face * 5, G.minX + 0.5, G.maxX - 0.5);
      for (const t of foes()) if ((t.x - x0) * p.face > -0.3 && (t.x - x1) * p.face < 0.6 && Math.abs(t.z - p.z) < 1.2) hit(p, t, 12, { stun: 0.7, knock: 1, dir: p.face });
      sparkle(x0, p.y + 1.1, p.z, MINT, 10); p.x = x1; sparkle(x1, p.y + 1.1, p.z, MINT, 10);
      bolt([x0, p.y + 1.1, p.z], [x1, p.y + 1.1, p.z], MINT, 0.08, 0.18); sfx('special');
    } },
    // lifts one enemy into the air and throws four strikes of green energy at them
    heavy: { dur: 1.0, hit: 0.15, pose: 'special', lunge: 0,
      fx: (p) => {
        const t = foeAhead(p, 5.5, 1.5);
        p.held = null; p.bolts = 0;
        sfx('special');
        if (!t) { sparkle(p.x + p.face * 1.2, p.y + 1.4, p.z); return; }
        if (!soft(t)) { hit(p, t, 22, { dir: p.face, knock: 2 }); flash(t.x, t.y + 1.2 * t.scale, t.z, MINT, 2.6, { tex: 'ring', life: 0.3, grow: -0.85 }); return; }
        p.held = t; p.heldX = t.x; p.heldZ = t.z; setState(t, 'hurt', 1.2); t.hurtPose = 'hurt';
      },
      tick: (p, dt) => {
        const t = p.held;
        if (!t || !t.alive || t.state === 'dead' || p.bolts > 3) return;
        t.x = p.heldX; t.z = p.heldZ; t.y = Math.min(2.1, t.y + dt * 8); t.vy = 0; t.kx = 0;
        if (Math.random() < 0.5) part(t.x + rand(-0.4, 0.4), t.y, t.z, MINT, 0, rand(1, 3), 0, 0.06, 0.3, true, 0);
        if (p.st < 0.36 + p.bolts * 0.16) return;
        const last = p.bolts === 3, b = [t.x, t.y + 1.0 * t.scale, t.z];
        bolt([p.x + p.face * 0.7, p.y + 1.5, p.z + (p.bolts % 2 ? 0.3 : -0.3)], b, MINT, 0.14, 0.14); flash(b[0], b[1], b[2], MINT, 1.6, { life: 0.12 });
        t.invuln = 0;
        if (t.state !== 'hurt') setState(t, 'hurt', 1);
        hit(p, t, last ? 8 : 6, last ? { down: true, knock: 7, dir: p.face } : { stun: 1, knock: 0.01, gain: 3 });
        if (last) p.held = null;
        p.bolts++; sfx('zap');
      } },
  };
  // a green copy of herself: enemies go for it instead while she gets a little health back
  SPECIAL.unova = (p) => {
    act(p, 'special', 0.5, 0.2, () => {
      if (p.decoy && p.decoy.alive) removeFighter(p.decoy);
      const d = p.decoy = spawnFighter({ ...p.def, hp: 9999 }, 'player', clamp(p.x + p.face * 1.7, G.minX + 0.5, G.maxX - 0.5), p.z);
      d.ally = true; d.lifeT = 5; d.taunt = true; d.face = p.face;
      d.script = (f) => { f.vx = f.vz = 0; if (f.state !== 'hurt' || f.st >= f.dur) f.state = 'idle'; };
      tintRig(d.rig, 0x40ff80, 0x0c5a24);
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.12);
      sparkle(d.x, 1.2, d.z, MINT, 12); sparkle(p.x, p.y + 1.2, p.z, 0xffffff, 6); groundRing(d.x, d.z, MINT, 2.4, 0.4);
    });
  };
  function critter(kind, x, z, dir) {
    const g = new THREE.Group();
    if (kind === 'frog') g.add(Ball(0.26, 0x3fbf4a, 0, 0.22, 0), Ball(0.09, 0xffffff, 0.12, 0.44, 0.12, true), Ball(0.09, 0xffffff, 0.12, 0.44, -0.12, true), B(0.3, 0.08, 0.5, 0x2f8a2a, -0.05, 0.06, 0));
    else g.add(Ball(0.24, 0xf4f4f6, 0, 0.24, 0), Ball(0.16, 0xf4f4f6, 0.2, 0.44, 0), B(0.06, 0.34, 0.07, 0xf4f4f6, 0.16, 0.72, 0.07), B(0.06, 0.34, 0.07, 0xf4f4f6, 0.16, 0.72, -0.07), Ball(0.09, 0xffffff, -0.24, 0.26, 0, true));
    g.rotation.y = dir > 0 ? 0 : Math.PI;
    prop(g, 3.2, (t, dt) => { x += dir * dt * 5.5; g.position.set(x, Math.abs(Math.sin(t * 9)) * 0.55, z); });
  }
  const SPELLS = [
    { c: 0x4fc3ff, o: { dmg: 12, down: true, knock: 6, splash: true } },                 // water
    { c: 0xff7a1a, o: { dmg: 14, explode: 1.6 } },                                         // fire
    { c: 0xbfe9ff, o: { dmg: 9, stun: 2.2, knock: 0.5 } },                                 // ice
    { c: 0xffffff, o: { dmg: 8, pierce: 4, down: true, knock: 13 } },                      // wind
  ];
  // the whole stage goes into chaos: fire out of the ground, enemies floating or turned into frogs and rabbits, and a spell of every kind
  SUPER.unova = (p) => {
    setState(p, 'super', 3.6);
    p.pose = 'super'; p.invuln = 4.0;
    const list = foes().filter(soft).sort(() => Math.random() - 0.5);
    list.slice(0, 2).forEach((t, i) => later(0.3 + i * 0.5, () => {
      if (!t.alive || t.state === 'dead' || !soft(t)) return;
      const kind = i % 2 ? 'rabbit' : 'frog', dir = t.x < G.camX ? -1 : 1;
      flash(t.x, t.y + 1, t.z, MINT, 3, { life: 0.2 }); sparkle(t.x, t.y + 1, t.z, 0xffffff, 12); steam(t.x, t.y + 1, t.z, 5); sfx('pick');
      critter(kind, t.x, t.z, dir); vanish(t, dir);
    }));
    list.slice(2, 5).forEach((t, i) => later(0.2 + i * 0.3, () => {
      if (!t.alive || t.state === 'dead' || !soft(t)) return;
      const x = t.x, z = t.z;
      carry(t, 2.0, (f, k, dt) => { f.x = x; f.z = z; f.y = Math.min(2.8, f.y + dt * 5) + Math.sin(k * 25) * 0.02; f.tumble = k * 12; }, (f) => { f.tumble = 0; hit(p, f, 14, { down: true, knock: 4, gain: 0 }); });
    }));
    let spell = 0.3, fire = 0.4, n = 0;
    p.actTick = (dt) => {
      spell -= dt; fire -= dt;
      if (Math.random() < 0.25) flash(G.camX + rand(-VIEW, VIEW), rand(0.5, 4), rand(-2, 2), pick([MINT, MAG, 0x4fc3ff, 0xffd23f]), rand(0.6, 1.4), { life: 0.3 });
      if (fire <= 0) {
        fire = 0.5;
        const f = Math.random() < 0.6 ? pick(foes()) : null, x = f ? f.x : G.camX + rand(-VIEW, VIEW), z = f ? f.z : rand(G.world.zMin, G.world.zMax);
        strike({ x, z, r: 1.3, delay: 0.4, dur: 0.5, dmg: 16 * p.def.power, burn: 3, hurts: 'enemy', kind: 'erupt', hue: 0xff7a1a, color: 0xff7a1a });
        later(0.4, () => { for (let i = 0; i < 16; i++) part(x + rand(-0.5, 0.5), rand(0, 0.4), z + rand(-0.4, 0.4), i % 2 ? 0xff7a1a : 0xffd23f, rand(-1, 1), rand(6, 13), rand(-1, 1), rand(0.12, 0.2), rand(0.4, 0.7), true, 0.6); decal(x, z, 1.6, 4); });
      }
      if (spell > 0 || p.st > 3.4) return;
      spell = 0.26;
      const S = SPELLS[n++ % 4], t = pick(foes()), a = [p.x + p.face * 0.6, p.y + 2.2, p.z];
      let vx = p.face * 14, vy = -2, vz = rand(-2, 2);
      if (t) { const dx = t.x - a[0], dy = t.y + 1 - a[1], dz = t.z - a[2], d = Math.hypot(dx, dy, dz) || 1; vx = (dx / d) * 15; vy = (dy / d) * 15; vz = (dz / d) * 15; p.face = Math.sign(dx) || p.face; }
      const s = shoot({ x: a[0], y: a[1], z: a[2], vx, vy, vz, team: 'player', r: 0.42, color: S.c, size: [0.42], ball: true, trail: S.c, life: 1.4, knock: 2, ...S.o, dmg: S.o.dmg * p.def.power });
      s.from = p; flash(a[0], a[1], a[2], S.c, 1.3, { life: 0.1 }); sfx('zap');
    };
  };
  LIVE.unova = dropRide;

  // ================================================================ NINJA FAST: the fastest hero there is
  const NGOLD = 0xf2c81c;
  const streak = (p, n = 2) => { for (let i = 0; i < n; i++) fx(B(rand(0.7, 1.4), 0.035, 0.035, i % 2 ? NGOLD : WHITE, p.x - p.face * rand(0.5, 1.3), p.y + rand(0.35, 1.85), p.z + rand(-0.35, 0.35), true), 0.12); };
  const cut = (p, rot, size = 2.1) => { slash(p, NGOLD, size, rot, 0.11, 1.0); slash(p, WHITE, size * 0.7, rot, 0.08, 1.05); };
  COMBOS.ninja = [
    { dur: 0.19, hit: 0.05, dmg: 6, knock: 1, pose: 'atk1', lunge: 3, fx: (p) => cut(p, 0.5) },
    { dur: 0.19, hit: 0.05, dmg: 6, knock: 1, pose: 'atk2', lunge: 3, fx: (p) => cut(p, -0.5) },
    // a spin with both swords out: three cuts, and the last one sends them flying
    { dur: 0.42, hits: [0.07, 0.15, 0.23], pose: 'atk3', lunge: 4, lungeFor: 0.23, fx: (p) => {
      const last = p.hitI === 3;
      meleeHit(p, { range: p.def.reach + 0.25, zr: 1.0, dmg: (last ? 9 : 5) * p.def.power, knock: last ? 8 : 0.6, down: last });
      cut(p, [0.9, -0.9, 0][p.hitI - 1], 2.5); if (p.hitI > 1) sfx('swing');
    } },
  ];
  function ninjaStaff() {
    const g = new THREE.Group();
    g.add(B(2.3, 0.07, 0.07, 0x6a4a2a), B(0.3, 0.09, 0.09, NGOLD), B(0.22, 0.1, 0.1, NGOLD, 1.1, 0, 0, true), B(0.22, 0.1, 0.1, NGOLD, -1.1, 0, 0, true));
    return g;
  }
  function ninjaStar(r = 0.3) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) { const b = B(r * 2, r * (i < 2 ? 0.42 : 0.3), 0.05, i < 2 ? NGOLD : 0xffe88a, 0, 0, 0, true); b.rotation.z = (i * Math.PI) / 2 + (i < 2 ? 0 : Math.PI / 4); if (i >= 2) b.scale.x = r * 1.3; g.add(b); }
    g.add(Ball(r * 0.22, 0x3a2a08, 0, 0, 0, true));
    return g;
  }
  MOVES.ninja = {
    // spins his staff under him on the way down and bounces off whoever it lands on, up to three times
    air: { pose: 'airdive', vx: 5, vy: -13, dmg: 11, knock: 3, area: 1.25,
      tick: (p, dt) => {
        if (!p.ride) { p.ride = ride(p, ninjaStaff()); p.hops = 0; p.up = false; }
        p.ride.position.set(p.x + p.face * 0.2, p.y + 0.12, p.z); p.ride.rotation.z -= dt * 26 * p.face;
        const n = [...p.seen].filter((t) => t.def).length;
        if (n > (p.seen.n || 0)) {              // the staff came down on someone: up he goes again
          p.seen.n = n;
          if (p.hops < 3) { p.hops++; p.vy = 9.5; p.up = true; flash(p.x, p.y + 0.1, p.z, NGOLD, 1.6, { tex: 'ring', life: 0.18, grow: 1.6 }); sfx('thunk'); }
        }
        if (p.up && p.vy < 0) { p.up = false; p.seen = new Set(); p.vy = Math.min(p.vy, -9); }
      },
      land: (p) => { dust(p.x, p.z, 4); flash(p.x, 0.2, p.z, NGOLD, 1.2, { tex: 'ring', life: 0.16, grow: 1.5 }); } },
    // gone in a blink: straight through everyone in the way
    run: { dur: 0.32, pose: 'dash', lunge: 27, lungeFor: 0.2, sweep: [0.02, 0.22], dmg: 13, knock: 2, stun: 0.7, invuln: 0.32, reach: 0.3,
      tick: (p) => { if (p.st < 0.22) { streak(p, 3); if (Math.random() < 0.5) dust(p.x - p.face * 0.5, p.z, 1); } } },
    // a knife on a chain: it runs out along the street and drags everyone it touches back to him
    heavy: { dur: 0.6, hit: 0.14, pose: 'heavy', lunge: 0, fx: (p) => {
      const R = 7.5, y = p.y + 1.25;
      const got = foes().filter((t) => { const dx = (t.x - p.x) * p.face; return dx > 0.2 && dx < R + t.radius && Math.abs(t.z - p.z) < 1.4 && Math.abs(t.y - p.y) < 1.7; });
      const far = got.length ? Math.max(...got.map((t) => (t.x - p.x) * p.face)) : R, bx = p.x + p.face * (far + 0.3);
      bolt([p.x + p.face * 0.8, y, p.z], [bx, y, p.z], 0xb8c0c8, 0.05, 0.3);
      fx(B(0.5, 0.06, 0.16, NGOLD, bx, y, p.z, true), 0.3); flash(bx, y, p.z, NGOLD, 1.2, { life: 0.12 }); sfx('chain');
      got.sort((u, v) => (u.x - v.x) * p.face).forEach((t, i) => {
        const pull = soft(t);
        if (!hit(p, t, 14, { stun: 1.0, knock: pull ? 0.01 : 7, dir: -p.face }) || !pull || !t.alive || t.state === 'dead') return;
        const x0 = t.x, z0 = t.z, x1 = p.x + p.face * (1.0 + i * 0.55);
        if ((x0 - x1) * p.face <= 0) return;
        carry(t, 0.26, (f, k) => { f.x = lerp(x0, x1, k * k * (3 - 2 * k)); f.z = lerp(z0, zClamp(p.z + (i % 2 ? 0.25 : -0.25)), k); });
      });
    } },
  };
  // five gold stars thrown in a fan
  SPECIAL.ninja = (p) => {
    act(p, 'special', 0.34, 0.11, () => {
      const hits = [new Set(), new Set()];          // thrown from right up close, no more than two of the five land on the same enemy
      for (let i = -2; i <= 2; i++) {
        const s = shoot({ x: p.x + p.face * 0.8, y: p.y + 1.3, z: p.z, vx: p.face * (17 - Math.abs(i)), vz: i * 2.6, team: 'player', dmg: 12 * p.def.power, r: 0.34, pierce: 1, knock: 2, color: NGOLD, build: () => ninjaStar(), spin: true, trail: NGOLD, life: 0.75 });
        s.from = p; s.hit = hits[Math.abs(i) % 2];
      }
      flash(p.x + p.face * 0.9, p.y + 1.3, p.z, NGOLD, 1.3, { life: 0.1 });
    });
  };
  // both swords out: he crosses the whole screen five times, faster than anyone can follow, while gold stars come down
  SUPER.ninja = (p) => {
    const N = 5, T = 0.36, lo = Math.max(G.minX + 0.6, mid() - VIEW + 0.8), hi = Math.min(G.maxX - 0.6, mid() + VIEW - 0.8), z0 = p.z;
    setState(p, 'super', N * T + 0.25);
    p.pose = 'dash'; p.invuln = N * T + 0.7; p.bladeOn = true;
    let dir = p.x < (lo + hi) / 2 ? -1 : 1, pass = -1, seen = null, x0 = p.x, star = 0;
    p.actTick = (dt) => {
      if (p.st >= N * T) { p.pose = 'victory'; return; }
      const i = Math.floor(p.st / T), k = clamp(p.st / T - i, 0, 1);
      if (i !== pass) { pass = i; seen = new Set(); x0 = p.x; dir = -dir; p.face = dir; const t = pick(foes()); p.z = t ? zClamp(t.z) : z0; sfx('swing'); }
      p.x = lerp(x0, dir > 0 ? hi : lo, k); p.vy = 0;
      streak(p, 3); if (Math.random() < 0.35) cut(p, rand(-1, 1), 2.3);
      for (const t of foes()) {
        if (seen.has(t) || Math.abs(t.x - p.x) > 1.5 + t.radius || Math.abs(t.z - p.z) > 2.6) continue;
        seen.add(t); hit(p, t, 11, { stun: 0.6, knock: 2, dir, gain: 0, ...(i === N - 1 ? { down: true, knock: 9, launch: 8 } : {}) });
      }
      for (const b of [...G.world.breakables]) if (Math.abs(b.x - p.x) < 1.2) hitBreakable(b, 3);
      star -= dt;
      if (star > 0) return;
      star = 0.2;
      const f = Math.random() < 0.5 ? pick(foes()) : null, x = f ? f.x + rand(-0.4, 0.4) : mid() + rand(-VIEW, VIEW), z = f ? f.z : rand(G.world.zMin, G.world.zMax);
      strike({ x, z, r: 1.0, delay: 0.4, dmg: 8 * p.def.power, hurts: 'enemy', kind: 'toss', prop: ninjaStar(0.42), hue: NGOLD, color: NGOLD });
    };
    p.actEnd = () => { p.bladeOn = false; };
  };
  LIVE.ninja = dropRide;

  // ================================================================ MOOD MAN: every feeling at once
  const SAD = 0x4fa8ff, MAD = 0xff3a2a, JOY = 0xffd23f, FEAR = 0xa04aff;
  const tears = (p, n = 4) => { for (let i = 0; i < n; i++) part(p.x + p.face * 0.25, p.y + 1.72, p.z + (i % 2 ? 0.12 : -0.12), i % 3 ? SAD : 0xbfe9ff, p.face * rand(0.5, 4), rand(1, 3.5), rand(-1, 1), 0.07, 0.45, true); };
  // feeling better: a little health back
  const cheer = (p, n) => {
    if (p.hp <= 0 || p.state === 'dead') return;
    p.hp = Math.min(p.maxHp, p.hp + n);
    for (let i = 0; i < 5; i++) part(p.x + rand(-0.4, 0.4), p.y + rand(0.3, 1.2), p.z + rand(-0.2, 0.2), i % 2 ? 0x7dff8a : JOY, 0, rand(1.5, 3), 0, 0.08, 0.5, true, 0);
  };
  const felt = (seen) => [...seen].some((t) => t.def);         // did that reach a fighter (and not just a crate)?
  COMBOS.mood = [
    // sad: he cries, and the tears fly
    { dur: 0.3, hit: 0.13, dmg: 8, knock: 1.5, pose: 'atk1', fx: (p) => { tears(p, 7); flash(p.x + p.face * 1.0, p.y + 1.4, p.z, SAD, 1.1, { tex: 'soft', life: 0.16 }); } },
    // angry: two red fists
    { dur: 0.36, hits: [0.09, 0.22], dmg: 7, knock: 1.8, pose: 'atk2', fx: (p) => { const z = p.z + (p.hitI % 2 ? 0.15 : -0.15); flash(p.x + p.face * 1.05, p.y + 1.35, z, MAD, 1.4, { life: 0.1 }); flash(p.x + p.face * 1.05, p.y + 1.35, z, WHITE, 0.8, { tex: 'ring', life: 0.14, grow: 1.6 }); } },
    // happy: a kick with a glowing yellow leg, and landing it makes him feel a little better
    { dur: 0.5, hit: 0.2, pose: 'atk3', lunge: 4, fx: (p) => {
      const seen = new Set();
      meleeHit(p, { range: p.def.reach + 0.2, dmg: 15 * p.def.power, knock: 9, down: true, seen });
      flash(p.x + p.face * 1.1, p.y + 1.3, p.z, JOY, 1.9, { life: 0.14 }); flash(p.x + p.face * 1.1, p.y + 1.3, p.z, WHITE, 1.2, { tex: 'ring', life: 0.2, grow: 1.8 });
      for (let i = 0; i < 4; i++) part(p.x + p.face * 0.8, p.y + 1.2, p.z, JOY, p.face * rand(1, 4), rand(0, 3), rand(-1, 1), 0.08, 0.3, true);
      if (felt(seen)) cheer(p, 2);
    } },
  ];
  MOVES.mood = {
    // fear: he is gone from the air in a purple flicker, and on the ground the same moment
    air: { pose: 'airdive', vx: 0,
      tick: (p) => {
        const x0 = p.x, y0 = p.y;
        for (let i = 0; i < 8; i++) part(x0 + rand(-0.3, 0.3), y0 + rand(0.2, 1.6), p.z, i % 2 ? FEAR : 0xd9b8ff, rand(-2, 2), rand(-1, 2), 0, 0.09, 0.4, true, 0);
        flash(x0, y0 + 1, p.z, FEAR, 2.2, { life: 0.16 });
        p.x = clamp(p.x + p.face * 1.2, G.minX + 0.5, G.maxX - 0.5); p.y = 0; p.vy = 0;
        bolt([x0, y0 + 1, p.z], [p.x, 1, p.z], FEAR, 0.12, 0.16);
      },
      land: (p) => {
        areaHit(p, 2.5, { dmg: 16 * p.def.power, knock: 6, down: true });
        groundRing(p.x, p.z, FEAR, 4.6, 0.4); flash(p.x, 1, p.z, FEAR, 3, { life: 0.2 });
        for (let i = 0; i < 10; i++) part(p.x + rand(-0.5, 0.5), rand(0.2, 1.6), p.z + rand(-0.3, 0.3), i % 2 ? FEAR : 0xd9b8ff, rand(-3, 3), rand(1, 4), rand(-2, 2), 0.09, 0.45, true, 0.3);
        shake(0.25); sfx('zap');
      } },
    // slides forward on his knees in floods of tears
    run: { dur: 0.6, pose: 'dash', lunge: 11.5, lungeFor: 0.44, sweep: [0.05, 0.46], dmg: 12, knock: 6, down: true,
      tick: (p) => {
        if (p.st > 0.46) return;
        tears(p, 1);
        if (Math.random() < 0.6) part(p.x - p.face * 0.4, 0.08, p.z + rand(-0.3, 0.3), SAD, -p.face * rand(0.5, 2), rand(0.5, 1.5), 0, 0.09, 0.4, true);
        if (Math.random() < 0.25) groundRing(p.x - p.face * 0.3, p.z, 0x9fd0ff, 1.2, 0.3);
      } },
    // dances it out: three waves of sound roll off him, and if anyone felt them he feels better
    heavy: { dur: 1.15, hits: [0.25, 0.5, 0.75], pose: 'heavy', lunge: 0, fx: (p) => {
      const i = p.hitI, last = i === 3, c = [SAD, JOY, MAD][i - 1], seen = new Set();
      if (i === 1) p.moved = false;
      areaHit(p, 2.7, { dmg: (last ? 9 : 6) * p.def.power, knock: last ? 7 : 2, down: last, seen });
      if (felt(seen)) p.moved = true;
      groundRing(p.x, p.z, c, 5.6, 0.45); flash(p.x, p.y + 1.2, p.z, c, 3.2, { tex: 'ring', life: 0.3, grow: 1.8 });
      for (let k = 0; k < 5; k++) { const a = rand(0, 6.28); part(p.x + Math.cos(a) * 0.8, p.y + rand(0.8, 1.8), p.z + Math.sin(a) * 0.5, c, Math.cos(a) * 3, rand(1, 2.5), Math.sin(a) * 2, 0.12, 0.5, true, 0); }
      sfx('special');
      if (last && p.moved) cheer(p, 4);
    } },
  };
  // sings, loud: the sound hangs in a half circle in front of him for three seconds and hurts whoever stands in it
  SPECIAL.mood = (p) => {
    act(p, 'special', 0.7, 0.18, () => {
      const x = p.x, z = p.z, dir = p.face, R = 3.8, cd = new Map(), cols = [SAD, MAD, JOY, FEAR];
      let n = 0, beat = 0;
      prop(new THREE.Group(), 3, (t, dt) => {
        beat -= dt;
        if (beat <= 0) {
          beat = 0.25;
          const c = cols[n++ % 4], a = rand(-1.3, 1.3), d = rand(1, R);
          flash(x + dir * 0.5, 1.5, z, c, 1.0, { tex: 'ring', life: 0.5, grow: 5.5, vx: dir * 4 });
          part(x + dir * Math.cos(a) * d, rand(0.6, 2.2), z + Math.sin(a) * d * 0.6, c, 0, 1.2, 0, 0.14, 0.7, true, 0);
          if (n % 2) groundRing(x + dir * 1.7, z, c, 4.4, 0.45);
        }
        for (const f of foes()) {
          if ((f.x - x) * dir < -0.3 || Math.hypot(f.x - x, f.z - z) > R + f.radius || (cd.get(f) || 0) > G.time) continue;
          cd.set(f, G.time + 0.5); hit(p, f, 5, { stun: 0.25, knock: 0.8, dir, gain: 1.5 });
        }
      });
    });
  };
  // leaps up over the middle left of the screen and lets it all out: an angry red yell that fills the whole stage
  SUPER.mood = (p) => {
    const UP = 0.4, HOLD = 1.5, DOWN = 0.3, H = 2.7;
    setState(p, 'super', UP + HOLD + DOWN);
    p.pose = 'air'; p.invuln = UP + HOLD + DOWN + 0.5;
    const x0 = p.x, z0 = p.z, x1 = clamp(mid() - VIEW * 0.45, G.minX + 0.6, G.maxX - 0.6), z1 = zClamp(0.3);
    let yells = 0;
    p.actTick = () => {
      const t = p.st;
      p.vy = 0;
      if (t < UP) { const k = t / UP; p.x = lerp(x0, x1, k); p.z = lerp(z0, z1, k); p.y = H * Math.sin((k * Math.PI) / 2); p.face = 1; return; }
      if (t > UP + HOLD) { p.pose = 'air'; p.y = Math.max(0, H * (1 - (t - UP - HOLD) / DOWN)); return; }
      p.x = x1; p.z = z1; p.y = H; p.pose = 'super'; p.face = 1;
      shake(0.2);
      if (Math.random() < 0.5) flash(p.x + 0.4, p.y + 1.6, p.z, MAD, 1.2, { tex: 'ring', life: 0.45, grow: 9, vx: rand(4, 10), vy: rand(-3, 1) });
      if (Math.random() < 0.3) flash(p.x - 0.2, p.y + 1.6, p.z, 0xff7a5a, 1.0, { tex: 'ring', life: 0.4, grow: 7, vx: -rand(3, 7), vy: rand(-3, 1) });
      const due = Math.floor((t - UP - 0.15) / 0.42) + 1;
      while (yells < Math.min(3, due)) {
        const last = ++yells === 3;
        flash(p.x, p.y + 1.6, p.z, MAD, 6, { tex: 'ring', life: 0.5, grow: 5 }); shake(0.5); sfx('boom');
        for (const f of foes()) {
          const hx = f.x, hy = f.y + 1.75 * f.scale, hz = f.z;
          // (versus: the yell reaches every floor of the arena, so it lands as if from the floor each of them is standing on)
          const lift = G.lift;
          if (G.vs) G.lift = f.base;
          const got = hit(p, f, last ? 24 : 18, { stun: 0.7, knock: 1, gain: 0, ...(last ? { down: true, knock: 6, launch: 7 } : {}) });
          G.lift = lift;
          if (!got) continue;
          flash(hx, hy, hz, MAD, 2.4, { life: 0.2 }); flash(hx, hy, hz, WHITE, 1.5, { tex: 'ring', life: 0.25, grow: 2.2 }); burst(hx, hy, hz, MAD, 8, 6, 0.12, true);
        }
      }
    };
    p.actEnd = () => { p.y = Math.min(p.y, 0.01); };
  };

  // ================================================================ MORPHER: turns parts of himself into animals, and then all of himself
  const MYEL = 0xffc81e, BONE = 0xfff2c8;
  COMBOS.morph = [
    // tiger claws
    { dur: 0.24, hit: 0.09, dmg: 8, knock: 1.5, pose: 'atk1', part: 'claw', fx: (p) => { for (const r of [-0.3, 0, 0.3]) slash(p, BONE, 1.5, 0.5 + r, 0.13, 0.9 + r * 0.4); } },
    // a T. rex head, for the bite
    { dur: 0.36, hit: 0.16, dmg: 11, knock: 2, pose: 'atk2', part: 'rex', lunge: 3, fx: (p) => {
      flash(p.x + p.face * 1.25, p.y + 1.5, p.z, WHITE, 1.4, { life: 0.1 }); sfx('thunk');
      for (let i = 0; i < 4; i++) part(p.x + p.face * 1.2, p.y + 1.5, p.z, WHITE, p.face * rand(0, 3), rand(1, 4), rand(-2, 2), 0.06, 0.3, true);
    } },
    // turns round and lets fly with a donkey's back legs
    { dur: 0.54, hit: 0.24, dmg: 17, knock: 12, down: true, launch: 7, pose: 'atk3', part: 'hoof', lunge: 0, fx: (p) => { flash(p.x + p.face * 1.1, p.y + 0.9, p.z, WHITE, 1.8, { tex: 'ring', life: 0.2, grow: 1.8 }); dust(p.x + p.face * 0.6, p.z, 4); sfx('thunk'); } },
  ];
  function cheetah() {
    const g = new THREE.Group(), C1 = 0xe8b040, C2 = 0x2a2018, PALE = 0xfff2d8, legs = [];
    g.add(B(1.35, 0.42, 0.42, C1, 0, 0.78, 0), B(0.9, 0.12, 0.36, PALE, 0, 0.6, 0), Ball(0.27, C1, 0.82, 1.02, 0), B(0.26, 0.18, 0.26, PALE, 1.0, 0.94, 0), B(0.07, 0.07, 0.1, C2, 1.14, 0.99, 0));
    for (const z of [-0.14, 0.14]) g.add(B(0.08, 0.14, 0.08, C1, 0.74, 1.3, z), B(0.05, 0.06, 0.04, C2, 0.98, 1.09, z * 1.6));
    for (let i = 0; i < 9; i++) g.add(B(0.1, 0.1, 0.44, C2, -0.55 + (i % 5) * 0.27, 0.8 + ((i * 7) % 3) * 0.07, 0));
    for (const [x, ph] of [[0.5, 0], [-0.5, Math.PI]]) for (const z of [-0.15, 0.15]) {
      const l = new THREE.Group(); l.position.set(x, 0.64, z); l.userData.ph = ph + (z > 0 ? 0.6 : 0);
      l.add(B(0.13, 0.62, 0.13, C1, 0, -0.31, 0), B(0.2, 0.08, 0.15, C2, 0.04, -0.6, 0)); g.add(l); legs.push(l);
    }
    const tail = B(0.8, 0.1, 0.1, C1, -1.02, 0.95, 0); tail.rotation.z = -0.4; g.add(tail, B(0.16, 0.12, 0.12, C2, -1.4, 1.11, 0));
    g.userData.legs = legs; g.scale.setScalar(1.25);
    return g;
  }
  function hawk() {
    const g = new THREE.Group(), body = new THREE.Group(), BR = 0x7a4a22, BR2 = 0x4a2a12, wings = [];
    body.add(B(1.0, 0.36, 0.4, BR, 0, 0, 0), B(0.6, 0.1, 0.34, 0xf4ede0, 0.1, -0.16, 0), Ball(0.24, 0xf4ede0, 0.6, 0.1, 0), B(0.22, 0.1, 0.1, MYEL, 0.88, 0.05, 0), B(0.55, 0.06, 0.5, BR2, -0.72, 0, 0));
    for (const s of [-1, 1]) {
      body.add(B(0.05, 0.06, 0.04, 0x15151a, 0.72, 0.16, s * 0.2), B(0.07, 0.3, 0.07, MYEL, 0.15, -0.3, s * 0.1));
      const w = new THREE.Group(); w.position.set(0, 0.1, s * 0.18); w.userData.s = s;
      w.add(B(0.6, 0.06, 1.2, BR, -0.1, 0, s * 0.6), B(0.4, 0.05, 0.5, BR2, -0.25, 0, s * 1.35)); body.add(w); wings.push(w);
    }
    body.rotation.z = -0.75; g.add(body);
    g.userData.wings = wings;
    return g;
  }
  function turtleShell() {
    const g = new THREE.Group(), top = Ball(0.95, 0xa8281c, 0, 0.5, 0);
    top.scale.y *= 0.62; g.add(top, P(0.98, 0.9, 0.2, 0xd9a010, 0, 0.26, 0, 10), Ball(0.26, MYEL, 0, 1.0, 0));
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.add(Ball(0.24, MYEL, Math.cos(a) * 0.55, 0.78, Math.sin(a) * 0.55)); }
    return g;
  }
  // the whole beast: a red dragon with a ram's horns, four arms, a turtle's shell with four spears growing out of it, and a club of a tail
  function beast() {
    const g = new THREE.Group(), R1 = 0xc8281c, R2 = 0x8a1a12, Y1 = 0xffc81e, Y2 = 0xd9a010, HORN = 0xe0a81c;
    const body = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group(), arms = [];
    for (const s of [-1, 1]) {
      g.add(P(0.3, 0.2, 1.2, R1, 0.05, 0.75, s * 0.42, 6), B(0.75, 0.22, 0.42, R2, 0.25, 0.11, s * 0.42));
      for (const z of [-0.13, 0, 0.13]) g.add(B(0.18, 0.1, 0.07, BONE, 0.68, 0.08, s * 0.42 + z));
    }
    g.add(P(0.5, 0.72, 0.6, Y2, 0, 1.45, 0, 8), P(0.53, 0.53, 0.14, 0x6a3a1a, 0, 1.78, 0, 8), B(0.12, 0.2, 0.26, Y1, 0.5, 1.78, 0));
    body.position.y = 1.8;
    body.add(P(0.78, 0.5, 1.25, R1, 0, 0.7, 0, 8), B(0.3, 1.05, 0.72, Y1, 0.42, 0.62, 0));
    for (let i = 0; i < 4; i++) body.add(B(0.32, 0.03, 0.74, Y2, 0.43, 0.25 + i * 0.26, 0));
    const sh = Ball(0.8, R2, -0.5, 0.72, 0); sh.scale.x *= 0.6; body.add(sh);
    for (const [y, z] of [[1.12, 0], [0.72, 0.42], [0.72, -0.42], [0.32, 0], [0.72, 0]]) body.add(Ball(0.22, Y1, -0.86 + Math.abs(z) * 0.25 + Math.abs(y - 0.72) * 0.2, y, z));
    for (const [up, s] of [[1, 1], [1, -1], [0, 1], [0, -1]]) {
      const sp = new THREE.Group(); sp.position.set(-0.5, 0.75 + up * 0.35, s * 0.3); sp.rotation.set(s * 0.75, 0, up ? 0.45 : 1.2);
      sp.add(P(0.07, 0.1, 1.9, R2, 0, 0.95, 0, 5), P(0.11, 0.11, 0.12, Y2, 0, 0.95, 0, 5), P(0.004, 0.1, 0.42, Y1, 0, 2.1, 0, 5)); body.add(sp);
    }
    head.position.set(0.25, 1.55, 0);
    head.add(B(0.6, 0.55, 0.6, R1, 0, 0.3, 0), B(0.55, 0.3, 0.44, R1, 0.5, 0.2, 0), B(0.5, 0.1, 0.4, R2, 0.45, 0.0, 0), B(0.1, 0.16, 0.1, Y1, 0.72, 0.4, 0));
    for (const x of [0.3, 0.45, 0.6]) for (const z of [-0.17, 0.17]) head.add(B(0.05, 0.09, 0.04, BONE, x, 0.07, z));
    for (const s of [-1, 1]) {
      head.add(B(0.16, 0.08, 0.02, Y1, 0.14, 0.42, s * 0.31, true), B(0.26, 0.06, 0.06, R2, 0.14, 0.5, s * 0.3));
      for (let i = 0; i < 5; i++) { const a = 2.2 - i * 0.78, h = B(0.24, 0.15 - i * 0.02, 0.15 - i * 0.015, HORN, -0.12 + Math.cos(a) * 0.3, 0.52 + Math.sin(a) * 0.3, s * (0.36 + i * 0.03)); h.rotation.z = a - Math.PI / 2; head.add(h); }
    }
    body.add(head);
    for (const [y, len, i] of [[1.15, 1, 0], [0.62, 0.8, 1]]) for (const s of [-1, 1]) {
      const a = new THREE.Group(); a.position.set(0.05, y, s * (0.74 - i * 0.12)); a.userData.s = s; a.userData.i = i;
      a.add(Ball(0.3 - i * 0.06, R1), P(0.2, 0.17, 0.7 * len, R1, 0, -0.35 * len, 0, 6), P(0.22, 0.2, 0.5 * len, Y1, 0, -0.85 * len, 0, 6), Ball(0.24 * len, R2, 0, -1.15 * len, 0));
      for (const z of [-0.1, 0, 0.1]) a.add(P(0.045, 0.004, 0.38, BONE, 0.06, -1.42 * len, z, 4));
      body.add(a); arms.push(a);
    }
    g.add(body);
    tail.position.set(-0.4, 1.5, 0);
    for (let i = 0; i < 5; i++) tail.add(B(0.5, 0.42 - i * 0.05, 0.42 - i * 0.05, i % 2 ? R2 : R1, -0.25 - i * 0.45, -0.1 - i * 0.12, 0));
    tail.add(Ball(0.44, Y2, -2.62, -0.72, 0));
    for (const [y, z] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) tail.add(Ball(0.16, Y1, -2.7, -0.72 + y, z));
    g.add(tail);
    g.userData = { body, head, tail, arms };
    return g;
  }
  const FORMS = { cheetah, hawk, shell: turtleShell, beast };
  MOVES.morph = {
    // a hawk, wings folded, straight down at them
    air: { pose: 'airdive', vx: 10, vy: -15, dmg: 13, knock: 6,
      tick: (p) => { if (Math.random() < 0.4) part(p.x - p.face * 0.5, p.y + 1.2, p.z + rand(-0.3, 0.3), 0x7a4a22, -p.face * rand(1, 3), rand(0, 2), rand(-1, 1), 0.08, 0.4, false, 0.3); },
      land: (p) => {
        areaHit(p, 2.0, { dmg: 11 * p.def.power, knock: 5, down: true });
        dust(p.x, p.z, 8); groundRing(p.x, p.z, MYEL, 3.4, 0.35); shake(0.25); sfx('thunk');
        for (let i = 0; i < 8; i++) part(p.x + rand(-0.4, 0.4), rand(0.3, 1.2), p.z, i % 2 ? 0x7a4a22 : 0xf4ede0, rand(-3, 3), rand(2, 5), rand(-2, 2), 0.08, 0.6, false, 0.4);
      } },
    // a cheetah: nothing on the street is quicker off the mark
    run: { dur: 0.52, pose: 'dash', form: 'cheetah', lunge: 17, lungeFor: 0.4, sweep: [0.03, 0.42], dmg: 13, knock: 6, down: true, invuln: 0.2, reach: 0.4,
      tick: (p) => { if (p.st < 0.4 && Math.random() < 0.6) dust(p.x - p.face * 0.8, p.z, 1); } },
    // a frog's tongue the length of the street reels one of them in, and a gorilla's arm is waiting for them
    heavy: { dur: 0.95, hit: 0.16, pose: 'heavy', part: 'ape', lunge: 0,
      fx: (p) => {
        const R = 9, t = foeAhead(p, R, 1.5), mouth = () => [p.x + p.face * 0.35, p.y + 1.72, p.z];
        const b = t ? [t.x, t.y + 1.1 * t.scale, t.z] : [p.x + p.face * R, p.y + 1.5, p.z];
        bolt(mouth(), b, 0xff6a9a, 0.1, 0.24); flash(b[0], b[1], b[2], 0xff9ab8, 0.9, { tex: 'soft', life: 0.2 }); sfx('jump');
        p.upper = false;
        if (!t) return;
        if (!soft(t)) { hit(p, t, 10, { dir: -p.face, knock: Math.abs(t.x - p.x) > 2.2 ? 6 : 0.5, stun: 0.7 }); return; }
        if (!hit(p, t, 8, { stun: 1, knock: 0.01 }) || !t.alive || t.state === 'dead') return;
        const x0 = t.x, z0 = t.z;
        carry(t, 0.3, (f, k) => { f.x = lerp(x0, p.x + p.face * 1.05, k); f.z = lerp(z0, p.z, k); f.y = Math.sin(k * Math.PI) * 0.5; bolt(mouth(), [f.x, f.y + 1.1 * f.scale, f.z], 0xff6a9a, 0.1, 0.03); });
      },
      tick: (p) => {
        if (p.upper || p.st < 0.58) return;
        p.upper = true;
        let any = false;
        for (const t of foes()) {
          const dx = (t.x - p.x) * p.face;
          if (dx < -0.3 || dx > p.def.reach + 0.7 + t.radius || Math.abs(t.z - p.z) > 1.1 || Math.abs(t.y - p.y) > 1.7) continue;
          if (hit(p, t, 19, { down: true, launch: 13, knock: 3, dir: p.face })) any = true;
        }
        flash(p.x + p.face * 1.0, p.y + 2.0, p.z, WHITE, 1.6, { tex: 'ring', life: 0.2, grow: 1.8 });
        if (any) { shake(0.3); sfx('boom'); } else sfx('swing');
      } },
  };
  // pulls everything into a turtle's shell and slides down the street in it, over anyone in the way
  SPECIAL.morph = (p) => {
    setState(p, 'special', 0.8);
    p.pose = 'crouch'; p.invuln = Math.max(p.invuln, 0.95); p.form = 'shell';
    const cd = new Map();
    p.actTick = () => {
      if (p.st > 0.68) return;
      p.vx = p.face * 13;
      if (Math.random() < 0.5) dust(p.x - p.face * 0.7, p.z, 1);
      for (const t of foes()) {
        if (Math.abs(t.x - p.x) > 1.2 + t.radius || Math.abs(t.z - p.z) > 1.2 || Math.abs(t.y - p.y) > 1.7 || (cd.get(t) || 0) > G.time) continue;
        cd.set(t, G.time + 0.4); hit(p, t, 14, { down: true, knock: 4, launch: 6, dir: p.face });
      }
      for (const b of [...G.world.breakables]) if (Math.abs(b.x - p.x) < 1.3 && Math.abs(b.z - p.z) < 1.3) hitBreakable(b, 3);
    };
    p.actEnd = () => { p.form = null; };
  };
  // beast form: the tail goes round, then fire, then the claws
  SUPER.morph = (p) => {
    const D = 3.9;
    setState(p, 'super', D);
    p.pose = 'crouch'; p.invuln = D + 0.5; p.form = 'beast'; p.beastAct = 'rise'; p.swipeT = 9;
    let tailN = 0, fireT = 0, swipes = 0;
    const faceFoe = () => { const fs = foes(); if (!fs.length) return; const t = fs.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a)); if (Math.abs(t.x - p.x) > 0.3) p.face = Math.sign(t.x - p.x); };
    const ahead = (f, near, far, zr) => { const dx = (f.x - p.x) * p.face; return dx > near && dx < far + f.radius && Math.abs(f.z - p.z) < zr && Math.abs(f.y - p.y) < 2.4; };
    p.actTick = (dt) => {
      const t = p.st;
      p.swipeT += dt;
      if (t < 0.45) return;
      if (t < 1.45) {
        p.beastAct = 'spin'; shake(0.15);
        while (tailN < Math.min(3, Math.floor((t - 0.45) / 0.33) + 1)) {
          const last = ++tailN === 3;
          areaHit(p, 3.7, { dmg: 8 * p.def.power, knock: last ? 6 : 2, down: last, launch: 6 });
          groundRing(p.x, p.z, MYEL, 7.4, 0.35); dust(p.x + rand(-2, 2), p.z, 4); sfx('swing');
        }
        return;
      }
      if (t < 2.7) {
        if (p.beastAct !== 'fire') { p.beastAct = 'fire'; faceFoe(); sfx('fwoosh'); }
        if (Math.random() < 0.7) { const d = rand(1.6, 6.8); flash(p.x + p.face * d, p.y + Math.max(0.5, 3.0 - d * 0.42) + rand(-0.3, 0.3), p.z + rand(-0.6, 0.6), pick([0xff7a1a, 0xffb02a, 0xff4a1a]), rand(1.0, 1.9), { tex: 'soft', life: 0.2, grow: 0.6 }); }
        for (let i = 0; i < 4; i++) part(p.x + p.face * 1.3, p.y + 3.0, p.z + rand(-0.15, 0.15), pick([0xff7a1a, 0xffd23f, 0xff3a1a]), p.face * rand(9, 15), rand(-7.5, -4), rand(-1.6, 1.6), rand(0.16, 0.3), rand(0.3, 0.5), true, 0);
        fireT -= dt;
        if (fireT > 0) return;
        fireT = 0.21;
        for (const f of foes()) if (ahead(f, 0.6, 7.5, 1.7)) hit(p, f, 4, { stun: 0.3, knock: 1.2, dir: p.face, gain: 0 });
        return;
      }
      if (p.beastAct !== 'claw') { p.beastAct = 'claw'; faceFoe(); }
      if (t < 3.7) p.vx = p.face * 5;
      while (swipes < Math.min(3, Math.floor((t - 2.8) / 0.32) + 1)) {
        const last = ++swipes === 3;
        p.swipeT = 0;
        for (const f of foes()) if (ahead(f, -0.5, 3.4, 1.8)) hit(p, f, last ? 14 : 10, { stun: 0.5, knock: 3, dir: p.face, gain: 0, ...(last ? { down: true, knock: 10, launch: 9 } : {}) });
        for (const r of [-0.3, 0, 0.3]) flash(p.x + p.face * 2.2, p.y + 2.0 + r * 1.5, p.z, BONE, 3.2, { tex: 'arc', life: 0.16, grow: 0.25, rot: (0.5 + r) * p.face, flip: p.face });
        shake(0.3); sfx('swing');
      }
    };
    p.actEnd = () => { p.form = null; p.beastAct = null; };
  };
  // which animal he is at the moment, and which parts of him are
  LIVE.morph = (p, tags) => {
    const a = atkOf(p), busy = p.state === 'special' || p.state === 'super';
    if (!busy) p.form = null;
    const form = a && a.form ? a.form : p.state === 'air' && p.airAtk ? 'hawk' : p.form || null;
    if (form !== (p.shape || null)) {
      if (p.ride) { scene.remove(p.ride); p.ride = null; }
      if (p.shape) p.hidden = false;
      p.shape = form;
      if (form) { p.ride = ride(p, FORMS[form]()); p.hidden = true; p.shapeT = G.time; }
      steam(p.x, p.y + 1.1, p.z, 4); flash(p.x, p.y + 1.1, p.z, MYEL, 1.6, { life: 0.12 });
    }
    for (const k of ['claw', 'rex', 'hoof', 'ape']) for (const q of tags[k] || []) q.visible = !!a && a.part === k;
    const m = p.ride;
    if (!m) return;
    const t = G.time - p.shapeT, U = m.userData, yaw = p.face > 0 ? 0 : Math.PI;
    m.position.set(p.x, p.y, p.z); m.rotation.y = yaw;
    if (form === 'cheetah') { for (const l of U.legs) l.rotation.z = Math.sin(t * 34 + l.userData.ph) * 0.95; m.position.y = p.y + Math.abs(Math.sin(t * 34)) * 0.12; }
    else if (form === 'hawk') { m.position.y = p.y + 0.9; for (const w of U.wings) w.rotation.x = -w.userData.s * (0.55 + Math.sin(t * 40) * 0.12); }
    else if (form === 'shell') { m.rotation.y = t * 22; m.position.y = p.y + Math.abs(Math.sin(t * 20)) * 0.06; }
    else if (form === 'beast') {
      const act = p.beastAct, sw = Math.sin(clamp(1 - p.swipeT / 0.28, 0, 1) * Math.PI);
      m.scale.setScalar(0.85 * clamp(t / 0.4, 0.15, 1));
      if (act === 'spin') m.rotation.y = yaw - t * 15;
      U.tail.rotation.z = act === 'spin' ? 0.25 : Math.sin(t * 3) * 0.1; U.tail.rotation.y = act === 'spin' ? 0 : Math.sin(t * 2.5) * 0.3;
      U.body.rotation.z = act === 'fire' ? -0.22 : act === 'claw' ? -0.12 - sw * 0.15 : 0;
      U.head.rotation.z = act === 'fire' ? -0.25 + Math.sin(t * 30) * 0.03 : Math.sin(t * 2) * 0.06;
      for (const arm of U.arms) {
        const s = arm.userData.s, i = arm.userData.i;
        arm.rotation.z = act === 'claw' ? 0.5 + sw * (i ? 1.0 : 1.7) : act === 'spin' ? 1.2 : 0.45 + Math.sin(t * 3 + i) * 0.12;
        arm.rotation.x = -s * (act === 'spin' ? 0.9 : 0.25 + i * 0.2);
      }
    }
  };

  return { COMBOS, MOVES, SPECIAL, SUPER, LIVE };
}
