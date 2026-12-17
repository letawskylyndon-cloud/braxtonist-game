// The computer opponent in a versus fight. It plays by working the same buttons a second player would: everything it
// does goes through `ctl`, which stands in for a controller, so it can do nothing a person could not do.
// The three levels differ only in how they play (how fast they decide, how long their combos are, whether they
// keep their distance or get out of the way): none of them hits harder or has more health.

const FREE = ['idle', 'walk'], STUCK = ['hurt', 'down', 'getup', 'held'];

// think: seconds it pauses after doing something.  recover: seconds to get going again after being hit or floored
//   (a person mashing a button is out at once; a beginner takes a moment).
// hit: how often it attacks when it could.  full: how often a string of hits goes all the way to the last one, which floors them.
// heavy: how often a string ends early on the heavy attack instead.  confirm: gives up on a string that is hitting nothing.
// bait: how often it waits just out of reach of a swing and steps in when it has missed, instead of walking into it.
// react: seconds it takes to see that a swing has missed.
// special, air: how often it uses those instead when in range.  poke: a special from a distance.  dash: a running attack when it has the run-up.
// superUse: how readily it spends a full meter.  rest: how often it just stands there for a moment after doing something.
// space: backs off while the other hero is getting up, instead of swinging at someone who cannot be hit.
// dodge: how often it steps out of the way of an attack or a super.  mash: how hard it struggles when held.
export const CPU = [
  null,
  { name: 'EASY', think: [0.4, 0.7], recover: [0.25, 0.55], hit: 0.65, full: 0.35, heavy: 0, confirm: false, bait: 0, react: 0.3, special: 0.05, air: 0.04, poke: 0.01, dash: 0.1, superUse: 0.15, rest: 0.25, space: false, dodge: 0, mash: 0.04 },
  { name: 'NORMAL', think: [0.24, 0.42], recover: [0.14, 0.38], hit: 0.72, full: 0.7, heavy: 0.1, confirm: false, bait: 0.45, react: 0.08, special: 0.1, air: 0.07, poke: 0.03, dash: 0.4, superUse: 0.6, rest: 0.12, space: true, dodge: 0.25, mash: 0.14 },
  { name: 'HARD', think: [0.12, 0.22], recover: [0, 0.07], hit: 0.85, full: 0.9, heavy: 0.15, confirm: true, bait: 0.9, react: 0.02, special: 0.08, air: 0.04, poke: 0.05, dash: 0.6, superUse: 1, rest: 0, space: true, dodge: 0.5, mash: 0.3 },
];

export function makeCpu(level) {
  const L = CPU[level];
  const held = new Set(), just = new Set();
  const s = { mx: 0, my: 0, wait: 0.5, after: 0, combo: 0, tapT: 0, finish: false, hold: 0, air: 0, rest: 0, side: 0, sideZ: 0, flee: 0, held: 0, sawSuper: false, wasStuck: false };
  const ctl = { get x() { return s.mx; }, get y() { return s.my; }, down: (a) => held.has(a), pressed: (a) => just.has(a) };
  const between = ([a, b]) => a + Math.random() * (b - a);
  // something has been started: once it is over there is a pause before the next decision, and now and then a longer one
  const acted = (busy) => { s.after = between(L.think); s.wait = busy + s.after; if (Math.random() < L.rest) s.rest = busy + 0.5 + Math.random() * 0.7; };

  // one frame: `me` is the hero it plays, `op` the other one, `mid` and `zMid` the middle of the arena (side to side, and front to back)
  function think(me, op, dt, mid, zMid) {
    const room = me.z < zMid ? 1 : -1;               // the way with more floor to step into
    just.clear(); s.mx = s.my = 0;
    s.wait -= dt; s.tapT -= dt; s.rest -= dt; s.side -= dt; s.flee -= dt;
    if (s.hold > 0 && (s.hold -= dt) <= 0) held.delete('attack');
    const dx = op.x - me.x, adx = Math.abs(dx), dz = op.z - me.z, dir = Math.sign(dx) || me.face;
    // heights here are all measured from the floor this hero stands on (see the "versus" notes in main.js)
    const myAlt = me.y, opAlt = op.y, opOnFloor = op.y + (me.base || 0) - (op.base || 0) < 0.3;
    const free = FREE.includes(me.state), reach = me.def.reach;
    if (STUCK.includes(me.state)) {
      // hit, floored or held: whatever it was doing is over, and it takes a moment to get going again
      s.combo = 0; s.air = 0; s.hold = 0; s.rest = 0; held.clear();
      if (!s.wasStuck) { s.wasStuck = true; s.wait = between(L.recover); }
      if (me.state === 'held' && Math.random() < L.mash) just.add('attack');
      return;
    }
    s.wasStuck = false;
    if (!free && me.state !== 'air') s.wait = Math.max(s.wait, s.after);          // in the middle of a move: the pause comes after it
    // the other hero cannot be hit right now (on the floor, getting up, or just back on their feet)
    const opOut = op.state === 'down' || op.state === 'getup' || op.invuln > 0.12;
    // a super coming its way: the better levels get out from in front of it
    if (op.state === 'super') { if (!s.sawSuper) { s.sawSuper = true; if (Math.random() < L.dodge) s.flee = 1.1; } } else s.sawSuper = false;
    // they are swinging this way: each time they start, it either waits it out or walks on in
    const swinging = op.state === 'attack' && op.face === -dir, atk = (swinging && op.atk) || {};
    if (!swinging) s.sawSwing = false; else if (!s.sawSwing) { s.sawSwing = true; s.bait = Math.random() < L.bait; s.evade = Math.random() < L.dodge; }
    // It keeps just out of reach of a swing, and steps in once a hit of the string has missed, if it can get there and land
    // its own before their next one. It does not wait for ever.
    const missed = swinging && op.st >= (typeof atk.hit === 'number' ? atk.hit : 0.15) + L.react;
    const untilNext = Math.max(0, (atk.dur || 0.3) - op.st) + 0.07;
    const canPunish = missed && Math.max(0, adx - reach - 0.35) / me.def.speed + 0.1 < untilNext;
    s.held = swinging && s.bait && !canPunish && adx > reach + 0.4 ? s.held + dt : 0;
    const hold = s.held > 0 && s.held < 1.4 ? op.def.reach + (atk.reach || 0) + (atk.lunge ? 0.5 : 0) + (me.radius || 0.35) + 0.3 : 0;      // where their swing stops short
    // a running attack covers too much ground to back away from: step right out of its lane
    if (swinging && s.evade && atk.lunge >= 8 && adx > 1.2 && adx < 5 && Math.abs(dz) < 0.9 && s.side <= 0) { s.evade = false; s.side = 0.6; s.sideZ = room; }
    if (s.side > 0 && Math.abs(dz) > 1.05) s.side = 0;

    // ---- where to stand
    if ((free || me.state === 'air') && s.rest <= 0) {
      const above = opAlt > myAlt + 1 && opOnFloor;                                 // they are up on a platform: get right under them to jump up
      const want = above ? 0.3 : opOut && L.space ? 2.6 : reach * 0.75;
      if (s.flee > 0) { s.mx = -dir; s.my = room; }
      else if (s.side > 0) s.my = s.sideZ;                                           // stepping out of the way of a swing
      else if (hold && !above) { if (adx > hold + 0.25) s.mx = dir; else if (adx < hold - 0.1) s.mx = -dir; if (Math.abs(dz) > 0.3) s.my = Math.sign(dz); }
      else {
        if (adx > want + 0.2) s.mx = dir; else if (!above && opOut && L.space && adx < want - 0.7) s.mx = -dir;
        else if (free && me.face !== dir && adx > 0.15) s.mx = dir;                  // turn to face them
        if (Math.abs(dz) > 0.3) s.my = Math.sign(dz);
      }
    }
    if (!free || s.wait > 0 || s.rest > 0 || s.flee > 0) {
      // not deciding anything new: carry on with the string of hits, or the attack at the top of a jump
      // one more press for each hit of the string, made once that hit has started (pressed any sooner, it would be lost)
      if (me.state === 'attack' && s.combo > 0) {
        if (me.atk !== s.step) { s.step = me.atk; s.due = true; s.tapT = 0.06; }
        else if (s.due && s.tapT <= 0) {
          s.due = false;
          const landing = op.state === 'hurt' || op.state === 'down' || adx < reach + 0.6;
          if (L.confirm && !landing) s.combo = 0;                                  // swinging at nothing: stop
          else {
            just.add('attack'); s.combo--;
            if (s.combo === 0 && s.finish) { held.add('attack'); s.hold = 1.2; }   // keeps the button down: the string ends on the heavy attack
          }
        }
      }
      if (s.air > 0 && (s.air -= dt) <= 0 && me.state === 'air') just.add('attack');
      return;
    }

    // ---- what to do
    const r = Math.random(), level = Math.abs(opAlt - myAlt) < 1.2;
    // they are on the floor below, or up on a platform: go to them
    if (me.base > 0 && opAlt < myAlt - 1) { s.my = 1; just.add('jump'); acted(0.3); return; }
    if (opAlt > myAlt + 1 && opOnFloor) { if (adx < 0.8) { just.add('jump'); acted(0.5); } return; }
    if (opOut && L.space) return;
    // a swing reaches a little behind as well, so standing right on top of them counts whichever way it faces
    const inRange = adx < reach + 0.4 && Math.abs(dz) < 0.7 && level && (me.face === dir || adx < 0.35);
    // a special coming its way: the better levels sometimes step out of its lane
    if (op.state === 'special' && op.face === -dir && Math.abs(dz) < 0.8 && adx > reach + 0.4 && r < L.dodge * 0.5) { s.side = 0.6; s.sideZ = room; acted(0.3); return; }
    if (me.power >= 100 && level && adx < (L.space ? 5 : 7) && Math.abs(dz) < 1.4 && Math.random() < L.superUse) { just.add('super'); acted(0.5); return; }
    if (inRange) {
      if (r < L.hit) {
        // a string of hits: all the way to the one that floors them, or cut short, sometimes onto the heavy attack
        const steps = (me.combo && me.combo.length) || 3, whole = Math.random() < L.full;
        s.finish = !whole && Math.random() < L.heavy / Math.max(0.01, 1 - L.full);
        s.combo = (whole ? steps : 1 + Math.floor(Math.random() * (steps - 1))) - 1; s.step = null; s.due = false;
        just.add('attack');
        if (s.combo === 0 && s.finish) { held.add('attack'); s.hold = 1.2; }
        acted(0.2);
      } else {
        const r2 = Math.random();
        if (r2 < L.special * 3 && me.power >= 25) { just.add('special'); acted(0.5); }
        else if (r2 < L.air * 3) { just.add('jump'); s.air = 0.25; acted(0.8); }
        else acted(0);
      }
    }
    else if (adx > 2.2 && adx < 6.5 && level && me.power >= 25 && r < L.poke) { just.add('special'); acted(0.6); }
    else if (me.runT >= 0.45 && adx < 3.2 && adx > 1.2 && Math.abs(dz) < 0.7 && level && r < L.dash) { just.add('attack'); acted(0.4); }
    else if (adx > 1.5 && adx < 3.5 && level && r < L.air * 0.2) { just.add('jump'); s.air = 0.3; acted(0.8); }
  }
  return { ctl, think, level, name: L.name };
}
