// Keyboard, touch and controller input. Actions: attack, jump, special, super, start, pause, left/right/up/down.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  KeyJ: 'attack', KeyZ: 'attack', Space: 'jump', KeyX: 'jump',
  KeyK: 'special', KeyC: 'special', KeyL: 'super', KeyV: 'super',
  Enter: 'start', KeyP: 'pause', Escape: 'pause', KeyM: 'mute',
};

const held = new Set();
const just = new Set();
let stick = { x: 0, y: 0 };
// a controller: face buttons in the usual layout (X hit, A jump, B special, Y super), D-pad or left stick to move
const PAD = { 0: 'jump', 1: 'special', 2: 'attack', 3: 'super', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
let padHeld = new Set(), padStick = { x: 0, y: 0 }, wake = () => {};
function poll() {
  let gp = null;
  for (const g of (navigator.getGamepads ? navigator.getGamepads() : [])) if (g && g.connected) { gp = g; break; }
  const now = new Set(), mode = document.body.dataset.mode, playing = mode === 'play';
  padStick = { x: 0, y: 0 };
  if (gp) {
    gp.buttons.forEach((b, i) => {
      if (!b.pressed) return;
      let a = PAD[i];
      if (i === 9) a = playing || mode === 'pause' ? 'pause' : 'start';       // Start pauses in a fight and confirms in a menu
      if (i === 1 && !playing) a = 'pause';                                  // B backs out of a menu
      if (a) now.add(a);
    });
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    padStick = { x: Math.abs(ax) > 0.3 ? ax : 0, y: Math.abs(ay) > 0.3 ? ay : 0 };
    if (!playing) { if (ax < -0.6) now.add('left'); if (ax > 0.6) now.add('right'); if (ay < -0.6) now.add('up'); if (ay > 0.6) now.add('down'); }      // the stick steps through menus
  }
  for (const a of now) if (!padHeld.has(a)) { just.add(a); wake(); }
  padHeld = now;
}
const on = (a) => held.has(a) || padHeld.has(a);

function press(a) { if (!held.has(a)) just.add(a); held.add(a); }
function release(a) { held.delete(a); }

export const input = {
  get x() { const k = (on('right') ? 1 : 0) - (on('left') ? 1 : 0); return k || stick.x || padStick.x; },
  get y() { const k = (on('down') ? 1 : 0) - (on('up') ? 1 : 0); return k || stick.y || padStick.y; },
  down: on,
  poll, lefty: false,
  pressed: (a) => just.has(a),
  any: () => just.has('start') || just.has('attack') || just.has('jump'),
  endFrame() { just.clear(); },
  press, release,
};

export function initInput(onFirstGesture) {
  let first = true;
  const gesture = () => { if (first) { first = false; onFirstGesture(); } };
  wake = gesture;
  addEventListener('keydown', (e) => {
    const a = KEYS[e.code];
    if (!a) return;
    e.preventDefault();
    gesture();
    if (!e.repeat) press(a);
  });
  addEventListener('keyup', (e) => { const a = KEYS[e.code]; if (a) release(a); });
  addEventListener('blur', () => held.clear());

  // touch: buttons
  for (const el of document.querySelectorAll('[data-act]')) {
    const a = el.dataset.act;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); gesture(); press(a); el.classList.add('on'); });
    const up = (e) => { e.preventDefault(); release(a); el.classList.remove('on'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
  }

  // touch: virtual stick anywhere on the left half of the screen
  const pad = document.getElementById('stick');
  const nub = document.getElementById('nub');
  let id = null, ox = 0, oy = 0;
  addEventListener('pointerdown', (e) => {
    gesture();
    if (e.pointerType === 'mouse' || id !== null || (input.lefty ? e.clientX < innerWidth * 0.55 : e.clientX > innerWidth * 0.45)) return;      // the stick takes the side the buttons are not on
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
    stick = { x: Math.abs(dx) > 10 ? dx / max : 0, y: Math.abs(dy) > 10 ? dy / max : 0 };
  });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null; stick = { x: 0, y: 0 }; pad.style.display = 'none'; nub.style.transform = '';
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
