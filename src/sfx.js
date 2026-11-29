// Tiny synthesized sound effects (no audio files needed). The music lives in music.js.
import { initMusic, muteMusic, musicVolume } from './music.js';

let ctx = null, noise = null, muted = false, fx = null, fxVol = 1;

export function initAudio() {
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    fx = ctx.createGain(); fx.gain.value = fxVol; fx.connect(ctx.destination);       // every sound effect goes through this, so they have one volume
    initMusic(ctx);
  } catch { ctx = null; }
}
export function setMuted(v) { muted = !!v; muteMusic(muted); }                // sound effects and music together
export const isMuted = () => muted;
export function setVolumes(music, effects) { fxVol = effects; if (fx) fx.gain.value = effects; musicVolume(music); }
// no sound while the game is in the background
document.addEventListener('visibilitychange', () => { if (ctx) { if (document.hidden) ctx.suspend(); else ctx.resume(); } });

function tone(type, f0, f1, dur, vol = 0.15) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(fx); o.start(t); o.stop(t + dur);
}
function hiss(dur, vol = 0.2, freq = 1200) {
  const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), t = ctx.currentTime;
  s.buffer = noise; f.type = 'lowpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(fx); s.start(t); s.stop(t + dur);
}

const SOUNDS = {
  swing: () => hiss(0.08, 0.06, 3000),
  hit: () => { hiss(0.1, 0.25, 900); tone('square', 180, 60, 0.1, 0.1); },
  hurt: () => tone('sawtooth', 300, 90, 0.2, 0.14),
  jump: () => tone('square', 260, 520, 0.12, 0.07),
  shoot: () => tone('square', 900, 200, 0.14, 0.08),
  laser: () => tone('sawtooth', 1400, 300, 0.25, 0.09),
  boom: () => { hiss(0.45, 0.4, 500); tone('sine', 120, 30, 0.4, 0.3); },
  break: () => hiss(0.2, 0.3, 1800),
  pick: () => { tone('square', 660, 660, 0.07, 0.08); setTimeout(() => ctx && tone('square', 990, 990, 0.1, 0.08), 70); },
  special: () => tone('triangle', 300, 900, 0.25, 0.14),
  super: () => { tone('sawtooth', 120, 900, 0.6, 0.16); hiss(0.6, 0.15, 2500); },
  warn: () => { tone('square', 500, 500, 0.12, 0.08); setTimeout(() => ctx && tone('square', 500, 500, 0.12, 0.08), 180); },
  flyover: () => { hiss(1.3, 0.2, 600); tone('sawtooth', 110, 55, 1.2, 0.09); },
  roar: () => { tone('sawtooth', 90, 38, 1.1, 0.2); tone('square', 61, 30, 1.1, 0.1); hiss(1.0, 0.25, 420); },
  launch: () => { hiss(0.35, 0.16, 2200); tone('sawtooth', 500, 140, 0.3, 0.05); },
  crash: () => { hiss(0.9, 0.5, 380); tone('sine', 90, 22, 0.9, 0.4); tone('square', 140, 40, 0.35, 0.12); },
  splash: () => hiss(0.5, 0.25, 2600),
  whistle: () => { tone('sine', 1700, 2700, 0.28, 0.1); setTimeout(() => ctx && tone('sine', 2700, 1900, 0.3, 0.1), 260); },
  beep: () => tone('square', 1250, 1250, 0.05, 0.05),
  ui: () => tone('square', 520, 780, 0.08, 0.07),
};

export function sfx(name) {
  if (!ctx || muted) return;
  if (ctx.state === 'suspended') ctx.resume();
  SOUNDS[name]?.();
}
