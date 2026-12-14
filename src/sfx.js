// Tiny synthesized sound effects (no audio files needed). The music lives in music.js.
import { initMusic, muteMusic, musicVolume, tapMusic } from './music.js';

let ctx = null, noise = null, muted = false, fx = null, fxOut = null, fxVol = 1, tap = null;

export function initAudio() {
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // every sound effect goes through `fx`; `fxOut` after it is this device's own volume and mute
    fx = ctx.createGain(); fxOut = ctx.createGain(); fxOut.gain.value = muted ? 0 : fxVol; fx.connect(fxOut).connect(ctx.destination);
    initMusic(ctx);
  } catch { ctx = null; }
}
export function setMuted(v) { muted = !!v; if (fxOut) fxOut.gain.value = muted ? 0 : fxVol; muteMusic(muted); }                // sound effects and music together
export const isMuted = () => muted;
export function setVolumes(music, effects) { fxVol = effects; if (fxOut) fxOut.gain.value = muted ? 0 : effects; musicVolume(music); }
// Online play: the game's sound as a stream for the friend's device. It is taken before this device's own volume and
// mute, so the host can play in silence while the friend still hears everything.
export function audioStream() {
  if (!ctx) return null;
  if (!tap) { tap = ctx.createMediaStreamDestination(); fx.connect(tap); tapMusic(tap); }
  return tap.stream;
}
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

const later = (ms, fn) => setTimeout(() => ctx && (!muted || tap) && fn(), ms);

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
  // enemy weapons each have their own voice
  zap: () => { tone('square', 1500, 500, 0.1, 0.07); tone('sawtooth', 700, 250, 0.12, 0.04); },
  gun: () => { hiss(0.09, 0.3, 2400); tone('square', 220, 70, 0.08, 0.1); },
  bubble: () => { tone('sine', 300, 720, 0.14, 0.12); later(70, () => tone('sine', 520, 980, 0.08, 0.07)); },
  thunk: () => { tone('square', 150, 50, 0.1, 0.14); hiss(0.07, 0.2, 800); },
  coin: () => { tone('square', 1320, 1320, 0.05, 0.06); later(50, () => tone('square', 1760, 1760, 0.09, 0.06)); },
  fwoosh: () => { hiss(0.35, 0.22, 900); tone('sawtooth', 160, 70, 0.3, 0.05); },
  clang: () => { tone('square', 820, 760, 0.07, 0.07); tone('triangle', 1240, 1180, 0.12, 0.06); hiss(0.05, 0.18, 4000); },      // hitting metal
  chain: () => { for (let i = 0; i < 4; i++) later(i * 28, () => tone('square', 1900 - i * 160, 1500 - i * 160, 0.03, 0.045)); hiss(0.14, 0.1, 5000); },
  // each hero's special (sp_) and super (su_)
  sp_fish: () => { hiss(0.3, 0.2, 1400); tone('sine', 520, 180, 0.28, 0.1); },
  su_fish: () => { hiss(1.1, 0.3, 700); tone('sine', 70, 150, 1.0, 0.25); later(250, () => hiss(0.8, 0.2, 2200)); },
  sp_necro: () => { tone('triangle', 620, 150, 0.4, 0.13); for (let i = 0; i < 4; i++) later(120 + i * 45, () => tone('square', 900 + i * 90, 700, 0.03, 0.04)); },
  su_necro: () => { for (const f of [147, 175, 220]) tone('sawtooth', f, f * 0.97, 1.0, 0.06); for (let i = 0; i < 8; i++) later(i * 70, () => tone('square', 800 + (i % 3) * 200, 600, 0.03, 0.04)); },
  sp_train: () => { tone('square', 130, 60, 0.12, 0.16); hiss(0.18, 0.25, 1000); },
  su_train: () => { for (const f of [440, 554]) tone('square', f, f, 0.5, 0.07); later(560, () => { for (const f of [440, 554]) tone('square', f, f, 0.8, 0.07); }); for (let i = 0; i < 7; i++) later(i * 130, () => hiss(0.09, 0.14, 900)); },
  sp_gundarax: () => { tone('sawtooth', 1600, 400, 0.12, 0.08); later(90, () => tone('sawtooth', 1800, 500, 0.12, 0.08)); },
  su_gundarax: () => { tone('sawtooth', 200, 1400, 0.5, 0.1); for (let i = 0; i < 8; i++) later(450 + i * 70, () => tone('square', 1700, 600, 0.06, 0.06)); },
  sp_motion: () => { [660, 880, 1100, 1320].forEach((f, i) => later(i * 35, () => tone('square', f, f, 0.05, 0.07))); },
  su_motion: () => { tone('square', 300, 2400, 0.7, 0.09); later(650, () => { tone('sawtooth', 1800, 300, 0.5, 0.1); hiss(0.4, 0.18, 3500); }); },
  sp_yann: () => { tone('sine', 220, 90, 0.2, 0.2); later(180, () => tone('sine', 90, 260, 0.25, 0.16)); },
  su_yann: () => { tone('sine', 60, 110, 1.1, 0.28); for (const f of [660, 990, 1320]) later(300, () => tone('triangle', f, f * 1.02, 0.8, 0.04)); },
  ui: () => tone('square', 520, 780, 0.08, 0.07),
  // the eleven story-build heroes
  sp_bto: () => { tone('square', 180, 120, 0.1, 0.12); hiss(0.2, 0.2, 2400); },
  su_bto: () => { tone('sawtooth', 60, 95, 1.6, 0.16); for (let i = 0; i < 12; i++) later(i * 130, () => { tone('square', 110, 70, 0.08, 0.08); hiss(0.1, 0.12, 900); }); },
  sp_talenti: () => { tone('square', 900, 1800, 0.05, 0.1); later(60, () => hiss(0.12, 0.2, 5000)); },
  su_talenti: () => { for (const [i, f] of [523, 659, 784, 1047].entries()) later(i * 110, () => tone('square', f, f, 0.14, 0.08)); later(520, () => hiss(0.9, 0.12, 3000)); },
  sp_obsid: () => { tone('sine', 110, 40, 0.35, 0.3); hiss(0.3, 0.2, 500); },
  su_obsid: () => { tone('sine', 50, 30, 1.4, 0.32); hiss(1.4, 0.2, 380); },
  sp_mite: () => { tone('sine', 900, 2600, 0.3, 0.1); tone('triangle', 1800, 5000, 0.3, 0.04); },
  su_mite: () => { tone('sine', 2400, 200, 0.5, 0.1); later(420, () => tone('sine', 70, 35, 0.8, 0.3)); },
  sp_flexar: () => { tone('sawtooth', 200, 600, 0.18, 0.09); later(200, () => tone('square', 160, 60, 0.12, 0.16)); },
  su_flexar: () => { tone('sawtooth', 80, 160, 0.9, 0.12); for (let i = 0; i < 10; i++) later(300 + i * 160, () => tone('square', 300 + (i % 3) * 120, 150, 0.07, 0.07)); },
  sp_hotscope: () => { tone('square', 240, 60, 0.14, 0.16); hiss(0.25, 0.25, 1800); },
  su_hotscope: () => { tone('square', 500, 250, 0.1, 0.1); later(120, () => tone('square', 750, 375, 0.1, 0.1)); later(300, () => hiss(0.8, 0.22, 1400)); },
  sp_shaq: () => { tone('sawtooth', 1400, 2400, 0.16, 0.07); tone('sine', 700, 1200, 0.3, 0.1); },
  su_shaq: () => { for (const f of [392, 494, 587, 784]) tone('triangle', f, f * 1.01, 1.4, 0.06); later(350, () => tone('sine', 60, 40, 0.6, 0.3)); },
  sp_trix: () => { tone('square', 1500, 3000, 0.07, 0.07); later(70, () => tone('square', 2000, 1000, 0.05, 0.05)); },
  su_trix: () => { tone('sawtooth', 600, 80, 0.45, 0.12); later(1500, () => { for (const [i, f] of [784, 988, 1175].entries()) later(i * 60, () => tone('square', f, f, 0.1, 0.07)); }); },
  sp_punch: () => { hiss(0.2, 0.22, 1600); tone('square', 300, 120, 0.12, 0.12); },
  su_punch: () => { for (let i = 0; i < 3; i++) later(i * 110, () => tone('square', 1200, 1100, 0.09, 0.09)); later(380, () => tone('sawtooth', 90, 300, 0.6, 0.14)); },
  sp_bubble: () => { tone('sine', 400, 1100, 0.2, 0.14); later(120, () => tone('sine', 700, 1500, 0.12, 0.08)); },
  su_bubble: () => { for (let i = 0; i < 9; i++) later(i * 90, () => tone('sine', 300 + i * 90, 700 + i * 110, 0.12, 0.08)); tone('sine', 70, 130, 1.4, 0.22); },
  sp_unova: () => { for (const [i, f] of [880, 1320, 1760].entries()) later(i * 50, () => tone('triangle', f, f * 1.5, 0.12, 0.07)); },
  su_unova: () => { for (let i = 0; i < 14; i++) later(i * 110, () => tone(['triangle', 'square', 'sine'][i % 3], 400 + ((i * 577) % 1400), 300 + ((i * 331) % 1200), 0.12, 0.06)); tone('sawtooth', 110, 220, 1.6, 0.07); },
  sp_ninja: () => { for (let i = 0; i < 5; i++) later(i * 22, () => { hiss(0.05, 0.08, 6000); tone('triangle', 2400 - i * 120, 1500, 0.05, 0.05); }); },
  su_ninja: () => { for (let i = 0; i < 5; i++) later(i * 360, () => { hiss(0.22, 0.16, 5200); tone('sawtooth', 1500, 280, 0.2, 0.07); }); tone('triangle', 1760, 2640, 0.3, 0.08); },
  sp_mood: () => { for (const [i, f] of [392, 494, 587, 784].entries()) later(i * 110, () => { tone('sine', f, f * 1.02, 0.3, 0.1); tone('triangle', f * 2, f * 2.04, 0.2, 0.04); }); },
  su_mood: () => { tone('sawtooth', 300, 620, 0.4, 0.1); later(400, () => { tone('sawtooth', 620, 360, 1.5, 0.16); tone('square', 310, 180, 1.5, 0.08); hiss(1.5, 0.2, 2400); }); },
  sp_morph: () => { tone('square', 180, 90, 0.5, 0.1); hiss(0.6, 0.16, 900); },
  su_morph: () => { tone('sawtooth', 160, 60, 0.5, 0.14); later(450, () => { tone('sawtooth', 110, 45, 1.2, 0.2); tone('square', 74, 34, 1.2, 0.1); hiss(1.1, 0.25, 500); }); later(1500, () => hiss(1.2, 0.22, 1800)); },
};

export function sfx(name) {
  if (!ctx || (muted && !tap)) return;          // muted: nothing to make, unless a friend online is listening
  if (ctx.state === 'suspended') ctx.resume();
  SOUNDS[name]?.();
}
