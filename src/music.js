// Chiptune music, written as data and played live through the Web Audio API: there are no audio files.
// Each track is eight bars: a chord per bar, a bass pattern, an arpeggio, drums, and a lead tune built from one-bar motifs
// that are moved onto each bar's chord, so the tune always fits the harmony.
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
};
// root: MIDI note of the key. chords: scale step of each bar's chord. motifs: eighth notes as steps above the chord's root
// ('-' holds the note, '.' is a rest). bass: eighth notes the same way. drums: sixteenth notes, kick / snare / hat.
const TRACKS = {
  title: { bpm: 118, root: 48, scale: 'major', chords: [0, 4, 5, 3, 0, 4, 3, 4], form: 'ABACABCD', leadOct: 2,
    motifs: { A: '4 - 4 5 7 - 5 4', B: '7 - 4 - 2 - 4 -', C: '9 - 7 9 11 - 9 7', D: '7 - - 4 7 - . .' },
    bass: '0 . 0 0 . 0 4 .', arp: { every: 2, tones: [0, 2, 4, 2] },
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' } },
  story: { bpm: 84, root: 57, scale: 'minor', chords: [0, 5, 3, 4], form: 'ABAB', leadOct: 1, leadVol: 0.05,
    motifs: { A: '4 - - - 2 - - -', B: '0 - - - - - 2 -' },
    bass: '0 . . . . . . .', arp: { every: 2, tones: [0, 2, 4, 7, 4, 2, 4, 2], oct: 0, vol: 0.045 } },
  city: { bpm: 124, root: 57, scale: 'minor', chords: [0, 5, 2, 6, 0, 5, 2, 6], form: 'ABACABCD', leadOct: 1,
    motifs: { A: '4 - 2 4 7 - 4 2', B: '4 - 2 0 2 - 4 -', C: '7 - 6 4 2 - 4 -', D: '0 - - - 2 4 . .' },
    bass: '0 0 7 0 0 0 7 0', arp: { every: 1, tones: [0, 2, 4, 7] },
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' } },
  factory: { bpm: 108, root: 52, scale: 'phrygian', chords: [0, 0, 1, 0, 0, 0, 5, 6], form: 'ABACABCD', leadOct: 1,
    motifs: { A: '0 . 0 . 4 . 3 .', B: '0 . 0 2 4 . 2 .', C: '7 . 6 . 4 . 2 1', D: '0 - - - . . 4 4' },
    bass: '0 . 0 0 . 0 0 .', bassWave: 'sawtooth', bassVol: 0.09,
    drums: { k: 'x.....x.x.......', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' } },
  ship: { bpm: 138, root: 50, scale: 'dorian', chords: [0, 0, 6, 6, 0, 0, 3, 4], form: 'ABACABCD', leadOct: 2,
    motifs: { A: '0 2 4 2 4 7 4 2', B: '4 2 0 2 4 - 4 -', C: '7 6 4 6 7 - 4 -', D: '2 4 2 0 0 - . .' },
    bass: '0 . 4 . 0 . 4 .', arp: { every: 4, tones: [4, 2, 4, 2], vol: 0.03 },
    drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' } },
  beach: { bpm: 112, root: 48, scale: 'major', chords: [0, 3, 4, 0, 5, 3, 4, 0], form: 'ABACABCD', leadOct: 2,
    motifs: { A: '4 . 4 2 . 4 . 2', B: '0 2 4 . 7 . 4 .', C: '7 . 6 4 . 2 . 4', D: '2 . 1 0 - - . .' },
    bass: '0 . . 0 . 4 . .', arp: { every: 2, tones: [0, 4, 2, 4] },
    drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.xxx.x.x.xxx.x.' } },
  seafront: { bpm: 132, root: 54, scale: 'minor', chords: [0, 0, 5, 6, 0, 0, 3, 4], form: 'ABACABCD', leadOct: 1,
    motifs: { A: '7 - 4 7 9 - 7 4', B: '7 - 6 4 6 - 4 2', C: '9 - 7 9 11 - 9 7', D: '4 - 2 - 4 - . .' },
    bass: '0 0 0 0 0 0 0 7', arp: { every: 1, tones: [0, 4, 2, 4] },
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx' } },
  boss: { bpm: 152, root: 50, scale: 'harmonic', chords: [0, 0, 5, 4, 0, 0, 3, 4], form: 'ABACABCD', leadOct: 2,
    motifs: { A: '7 4 7 9 7 4 2 4', B: '7 - 6 - 4 - 6 -', C: '9 7 9 11 9 7 4 7', D: '11 - - - 9 7 6 4' },
    bass: '0 0 7 0 0 7 0 7', bassWave: 'sawtooth', bassVol: 0.09, arp: { every: 1, tones: [0, 2, 4, 2] },
    drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' } },
};
for (const T of Object.values(TRACKS)) {
  T.bass = T.bass.split(' ');
  for (const k in T.motifs) T.motifs[k] = T.motifs[k].split(' ');
}
// short tunes played once: [MIDI note, beat it starts on, beats it lasts]
const JINGLES = {
  clear: { bpm: 150, wave: 'square', notes: [[67, 0, 0.5], [72, 0.5, 0.5], [76, 1, 0.5], [79, 1.5, 1], [76, 2.5, 0.5], [79, 3, 0.5], [84, 3.5, 2.5], [64, 1.5, 1], [72, 3.5, 2.5]] },
  over: { bpm: 80, wave: 'triangle', notes: [[64, 0, 1], [62, 1, 1], [60, 2, 1], [57, 3, 2.5], [45, 3, 2.5]] },
};

let ctx = null, out = null, pre = null, noise = null, muted = false, pending, cur = null, tempo = 1, ducked = 1, vol = 1;
const level = () => (muted ? 0 : 0.6 * ducked * vol);
const setOut = () => { if (out) out.gain.setTargetAtTime(level(), ctx.currentTime, 0.08); };
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export function initMusic(audio) {
  ctx = audio;
  // all music goes through `pre`; `out` after it is this device's own volume and mute
  pre = ctx.createGain(); out = ctx.createGain(); out.gain.value = level(); pre.connect(out).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  setInterval(tick, 40);
  if (pending !== undefined) { const n = pending; pending = undefined; music(n); }
}
export const musicState = () => ({ track: cur ? cur.name : null, step: cur ? cur.step : 0, tempo, level: level(), running: !!ctx && ctx.state === 'running' });      // for the test scripts
export function muteMusic(v) { muted = v; setOut(); }
export function musicVolume(v) { vol = v; setOut(); }
export function duck(on) { ducked = on ? 0.35 : 1; setOut(); }                // quieter behind the pause menu
export function tapMusic(dest) { const g = ctx.createGain(); g.gain.value = 0.6; pre.connect(g).connect(dest); }      // online play: the music as the friend hears it
export function musicTempo(k) { tempo = k; }                                  // an angry boss speeds it up

// Switch to a track by name (the same name again does nothing; null stops the music).
export function music(name) {
  if (!ctx) { pending = name; return; }
  if (cur && cur.name === name) return;
  if (cur) { const g = cur.gain; g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); setTimeout(() => g.disconnect(), 900); cur = null; }
  tempo = 1;
  if (!name || !TRACKS[name]) return;
  const gain = ctx.createGain(); gain.gain.value = 0; gain.gain.setTargetAtTime(1, ctx.currentTime + 0.12, 0.08); gain.connect(pre);
  cur = { name, T: TRACKS[name], gain, step: 0, next: ctx.currentTime + 0.25 };
}

export function jingle(name) {
  const J = JINGLES[name];
  if (!ctx || !J) return;
  const beat = 60 / J.bpm, t0 = ctx.currentTime + 0.05;
  for (const [n, at, len] of J.notes) voice(pre, J.wave, n, t0 + at * beat, len * beat * 0.95, 0.07);
}

function voice(dest, type, midi, t, len, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = hz(midi);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.setTargetAtTime(vol * 0.6, t + 0.02, 0.08); g.gain.setTargetAtTime(0, t + len, 0.02);
  o.connect(g).connect(dest); o.start(t); o.stop(t + len + 0.15);
}
function kick(dest, t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.1);
  g.gain.setValueAtTime(0.36, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  o.connect(g).connect(dest); o.start(t); o.stop(t + 0.16);
}
function hiss(dest, t, freq, vol, len) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'highpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(dest); s.start(t); s.stop(t + len + 0.02);
}

function playStep(c, step, t, d) {
  const T = c.T, bar = (step / 16) | 0, s = step % 16, ch = T.chords[bar], g = c.gain, scale = SCALES[T.scale];
  const note = (deg, oct) => T.root + 12 * oct + scale[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7);
  const D = T.drums;
  if (D) { if (D.k[s] === 'x') kick(g, t); if (D.s[s] === 'x') hiss(g, t, 1500, 0.16, 0.11); if (D.h[s] === 'x') hiss(g, t, 7000, 0.05, 0.03); }
  if (s % 2 === 0) {
    const b = T.bass[s / 2];
    if (b !== '.') voice(g, T.bassWave || 'triangle', note(ch + +b, 0), t, d * 1.8, T.bassVol ?? 0.17);
    // lead: one motif per bar, moved onto the bar's chord; a note lasts through any '-' that follows it
    const m = T.motifs[T.form[bar]], i = s / 2, tok = m[i];
    if (tok !== '.' && tok !== '-') { let n = 1; while (i + n < 8 && m[i + n] === '-') n++; voice(g, 'square', note(ch + +tok, T.leadOct ?? 1), t, d * 2 * n * 0.92, T.leadVol ?? 0.06); }
  }
  const A = T.arp;
  if (A && s % A.every === 0) voice(g, 'square', note(ch + A.tones[(s / A.every) % A.tones.length], A.oct ?? 1), t, d * A.every * 0.8, A.vol ?? 0.028);
}

// Notes are booked a fraction of a second ahead on the audio clock, so the beat stays steady even if a frame runs long.
function tick() {
  if (!cur || ctx.state !== 'running') return;
  const T = cur.T, d = 60 / (T.bpm * tempo) / 4;
  if (cur.next < ctx.currentTime - 0.3) cur.next = ctx.currentTime + 0.05;      // the page was asleep: pick up from now
  while (cur.next < ctx.currentTime + 0.18) { playStep(cur, cur.step, cur.next, d); cur.step = (cur.step + 1) % (T.chords.length * 16); cur.next += d; }
}
