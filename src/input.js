// Keyboard + touch input. Actions: attack, jump, special, super, start, pause, left/right/up/down.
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

function press(a) { if (!held.has(a)) just.add(a); held.add(a); }
function release(a) { held.delete(a); }

export const input = {
  get x() { const k = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0); return k || stick.x; },
  get y() { const k = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0); return k || stick.y; },
  down: (a) => held.has(a),
  pressed: (a) => just.has(a),
  any: () => just.has('start') || just.has('attack') || just.has('jump'),
  endFrame() { just.clear(); },
  press, release,
};

export function initInput(onFirstGesture) {
  let first = true;
  const gesture = () => { if (first) { first = false; onFirstGesture(); } };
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
    if (e.pointerType === 'mouse' || id !== null || e.clientX > innerWidth * 0.45) return;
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
