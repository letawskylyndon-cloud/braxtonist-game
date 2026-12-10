// Keyboard, touch and controller input, for one or two players.
// Actions: attack, jump, special, super, start, pause, mute, left/right/up/down.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  KeyJ: 'attack', KeyZ: 'attack', Space: 'jump', KeyX: 'jump',
  KeyK: 'special', KeyC: 'special', KeyL: 'super', KeyV: 'super',
  Enter: 'start', KeyP: 'pause', Escape: 'pause', KeyM: 'mute',
};
// Two players on one keyboard, during a fight only (menus keep the keys above): player 1 on the left, player 2 on the right.
const CO1 = { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', KeyF: 'attack', KeyG: 'jump', Space: 'jump', KeyR: 'special', KeyT: 'super' };
const CO2 = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyK: 'attack', KeyL: 'jump', KeyI: 'special', KeyO: 'super' };
// a controller: face buttons in the usual layout (X hit, A jump, B special, Y super), D-pad or left stick to move
const PAD = { 0: 'jump', 1: 'special', 2: 'attack', 3: 'super', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const SHARED = ['start', 'pause', 'mute'];            // these always count for player 1, whoever presses them

const mk = () => ({ held: new Set(), just: new Set(), pad: new Set(), stick: { x: 0, y: 0 }, padStick: { x: 0, y: 0 } });
const PL = [mk(), mk()];
const view = (S) => {
  const on = (a) => S.held.has(a) || S.pad.has(a);
  return {
    get x() { const k = (on('right') ? 1 : 0) - (on('left') ? 1 : 0); return k || S.stick.x || S.padStick.x; },
    get y() { const k = (on('down') ? 1 : 0) - (on('up') ? 1 : 0); return k || S.stick.y || S.padStick.y; },
    down: on,
    pressed: (a) => S.just.has(a),
  };
};
const v0 = view(PL[0]), v1 = view(PL[1]);
let wake = () => {};

function press(a, who = 0) { const S = PL[SHARED.includes(a) ? 0 : who]; if (!S.held.has(a)) S.just.add(a); S.held.add(a); }
function release(a, who = 0) { PL[SHARED.includes(a) ? 0 : who].held.delete(a); }

function poll() {
  const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((g) => g && g.connected);
  const mode = document.body.dataset.mode, playing = mode === 'play';
  const now = [new Set(), new Set()];
  for (const S of PL) S.padStick = { x: 0, y: 0 };
  pads.forEach((gp, i) => {
    // one controller in a two-player game belongs to player 2 (player 1 has the keyboard); with two, they take one each
    const who = !input.coop || input.online || !playing ? 0 : pads.length >= 2 ? Math.min(i, 1) : 1;
    gp.buttons.forEach((b, n) => {
      if (!b.pressed) return;
      let a = PAD[n];
      if (n === 9) a = playing || mode === 'pause' ? 'pause' : 'start';       // Start pauses in a fight and confirms in a menu
      if (n === 1 && !playing) a = 'pause';                                  // B backs out of a menu
      if (a) now[SHARED.includes(a) ? 0 : who].add(a);
    });
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (Math.abs(ax) > 0.3) PL[who].padStick.x = ax;
    if (Math.abs(ay) > 0.3) PL[who].padStick.y = ay;
    if (!playing) { if (ax < -0.6) now[0].add('left'); if (ax > 0.6) now[0].add('right'); if (ay < -0.6) now[0].add('up'); if (ay > 0.6) now[0].add('down'); }      // the stick steps through menus
  });
  PL.forEach((S, i) => { for (const a of now[i]) if (!S.pad.has(a)) { S.just.add(a); wake(); } S.pad = now[i]; });
}

export const input = {
  get x() { return v0.x; },
  get y() { return v0.y; },
  down: v0.down,
  pressed: v0.pressed,
  any: () => v0.pressed('start') || v0.pressed('attack') || v0.pressed('jump'),
  endFrame() { for (const S of PL) S.just.clear(); },
  press, release, poll,
  p2: v1,                // player 2 reads the same way: input.p2.x, input.p2.pressed('attack') ...
  coop: false, lefty: false,
  // Online play (net.js). While `online` is set, player 2 is a friend on another device: everything pressed on this
  // device is player 1's, and player 2's buttons arrive through remote().
  online: false,
  remote(st) {
    const S = PL[1];
    if (!st) { S.held.clear(); S.just.clear(); S.stick = { x: 0, y: 0 }; return; }
    for (const a of st.j) S.just.add(a);
    S.held = new Set(st.h); S.stick = { x: st.x, y: st.y };
  },
  remoteMenu(list) { for (const a of list) { PL[0].just.add(a); wake(); } },      // the friend's press in a menu counts as player 1's
};

export function initInput(onFirstGesture) {
  let first = true;
  const gesture = () => { if (first) { first = false; onFirstGesture(); } };
  wake = gesture;
  // which player and action each key went down as, so it comes up as the same one even if the screen changed meanwhile
  const downAs = new Map();
  addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;          // typing in the code box is not playing
    const split = input.coop && !input.online && document.body.dataset.mode === 'play';
    const who = split && CO2[e.code] ? 1 : 0;
    const a = split ? CO1[e.code] || CO2[e.code] || (SHARED.includes(KEYS[e.code]) ? KEYS[e.code] : null) : KEYS[e.code];
    if (!a) return;
    e.preventDefault();
    gesture();
    if (!e.repeat) { downAs.set(e.code, [a, who]); press(a, who); }
  });
  addEventListener('keyup', (e) => { const d = downAs.get(e.code); if (d) { release(d[0], d[1]); downAs.delete(e.code); } });
  addEventListener('blur', () => { for (const S of PL) S.held.clear(); downAs.clear(); });

  // touch: buttons (player 1)
  for (const el of document.querySelectorAll('[data-act]')) {
    const a = el.dataset.act;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); gesture(); press(a); el.classList.add('on'); });
    const up = (e) => { e.preventDefault(); release(a); el.classList.remove('on'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
  }

  // touch: virtual stick anywhere on the side of the screen the buttons are not on
  const pad = document.getElementById('stick');
  const nub = document.getElementById('nub');
  let id = null, ox = 0, oy = 0;
  addEventListener('pointerdown', (e) => {
    gesture();
    if (e.pointerType === 'mouse' || id !== null || (input.lefty ? e.clientX < innerWidth * 0.55 : e.clientX > innerWidth * 0.45)) return;
    if (document.body.dataset.mode !== 'play') return;
    id = e.pointerId; ox = e.clientX; oy = e.clientY;
    pad.style.display = 'block'; pad.style.left = ox + 'px'; pad.style.top = oy + 'px';
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const d = Math.hypot(dx, dy), max = 44;
    if (d > max) { dx *= max / d; dy *= max / d; }
    nub.style.transform = `translate(${dx}px,${dy}px)`;
    PL[0].stick = { x: Math.abs(dx) > 10 ? dx / max : 0, y: Math.abs(dy) > 10 ? dy / max : 0 };
  });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; PL[0].stick = { x: 0, y: 0 }; pad.style.display = 'none'; nub.style.transform = '';
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
