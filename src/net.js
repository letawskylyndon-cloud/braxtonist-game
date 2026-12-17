// Online play: two devices, one game.
//
// The host's device runs the whole game, exactly as it does for two players on one keyboard. It sends the friend's device
// a live picture and the sound of the game (the same way a video call works), plus every change to what is written on
// screen (health bars, menus, text). The friend's device shows all that and sends back its button presses, which drive
// player 2. Nothing about the fight itself has to be kept in step between the two devices, so anything added to the game
// later works online without extra code here.
//
// The two devices find each other with a four-letter room code through the free PeerJS pairing service. After that the
// picture, sound and controls go straight from one device to the other.
import { input } from './input.js';

const PROTO = 1;                                       // both devices must speak the same version of the messages below
const ROOM = 'fishfight-1-';                           // what a room is called at the pairing service, before its code
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';            // no I or O: they look like 1 and 0
const ACTS = ['attack', 'jump', 'special', 'super', 'start', 'pause', 'left', 'right', 'up', 'down'];
const MENU = ['left', 'right', 'attack', 'jump', 'start'];      // what the friend may press in a menu that is theirs to use
const SKIP = new Set(['net']);                         // layers of the page that are each device's own
const CHUNK = 15000, QUIET = 9;                        // longest single message; seconds of silence before the other side counts as gone
// testing: &peer=localhost:9000 uses a pairing server on this computer instead of the public one
const TEST = new URLSearchParams(location.search).get('peer');
const OPTS = TEST ? { host: TEST.split(':')[0], port: +TEST.split(':')[1] || 9000, path: '/', secure: false, debug: 0 } : { debug: 0 };

export const net = {
  role: null,              // 'host' or 'guest' while a room is open or being joined
  state: 'off',            // off, opening, waiting (room open, nobody in it), joining, on, error
  code: '', error: '',
  on: false,               // the other player is connected right now
  get p2() { return this.role === 'host' && this.on; },       // this device is hosting and the friend is player 2
  host, join, leave, frame, mute,
};

let H = null;              // what the game hands over: { stage, canvas, audio(), mode(), guestMenu(), muted(), change(), guest(here), joined(), closed(why) }
let peer = null, conn = null, call = null, stream = null, video = null, timer = 0, misses = 0, heard = false, sendSeq = 0;
const parts = new Map();

const changed = () => H && H.change();
const rnd = (n, set = LETTERS) => Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join('');

let lib = null;
function loadLib() {
  return lib || (lib = new Promise((ok, no) => {
    if (window.Peer) { ok(); return; }
    const s = document.createElement('script');
    s.src = new URL('../vendor/peerjs.min.js', import.meta.url).href;
    s.onload = () => (window.Peer ? ok() : no(new Error('no library')));
    s.onerror = () => { lib = null; no(new Error('no library')); };
    document.head.append(s);
  }));
}

// ---------------------------------------------------------------- messages
// Everything is sent as text. A long message (the whole screen, when the friend first joins) goes in pieces.
function send(m) {
  if (!conn || !conn.open) return;
  const s = JSON.stringify(m);
  try {
    if (s.length <= CHUNK) { conn.send(s); return; }
    const id = ++sendSeq, n = Math.ceil(s.length / CHUNK);
    for (let i = 0; i < n; i++) conn.send(JSON.stringify({ t: 'part', id, i, n, d: s.slice(i * CHUNK, (i + 1) * CHUNK) }));
  } catch { /* the connection went away mid-send; the silence check below notices */ }
}
function receive(raw) {
  let m;
  try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
  if (!m || typeof m !== 'object') return;
  heard = true;
  if (m.t === 'part') {
    if (typeof m.d !== 'string' || !(m.n > 1 && m.n <= 4000) || !(m.i >= 0 && m.i < m.n)) return;
    let p = parts.get(m.id);
    if (!p) { if (parts.size > 4) parts.clear(); p = { got: 0, list: new Array(m.n) }; parts.set(m.id, p); }
    if (p.list.length !== m.n || p.list[m.i] !== undefined) return;
    p.list[m.i] = m.d; p.got++;
    if (p.got === m.n) { parts.delete(m.id); receive(p.list.join('')); }
    return;
  }
  if (net.role === 'host') fromGuest(m); else if (net.role === 'guest') fromHost(m);
}

function fail(text) {
  const h = H;
  shut();
  net.state = 'error'; net.error = text;
  if (h) h.change();
}
function shut() {
  clearInterval(timer); timer = 0;
  stopMirror();
  try { if (conn && conn.open) conn.send(JSON.stringify({ t: 'bye' })); } catch { /* already gone */ }
  if (stream) for (const t of stream.getVideoTracks()) t.stop();
  const p = peer;
  peer = null; conn = null; call = null; stream = null; parts.clear();
  if (p) setTimeout(() => { try { p.destroy(); } catch { /* nothing to tidy */ } }, 150);      // a moment for the goodbye to go out
  input.remote(null);
  net.role = null; net.state = 'off'; net.on = false; net.code = ''; net.error = '';
}
// Leave the room (host: closes it). A friend who was watching a host's game needs the page loaded afresh afterwards,
// because their copy of the menus was overwritten with the host's; the game does that (see closed in main.js).
function leave() {
  const was = net.role === 'guest' && net.on, h = H;
  shut();
  if (was && h) h.closed('YOU LEFT THE GAME'); else if (h) h.change();
}
function watch() {
  clearInterval(timer); misses = 0; heard = true;
  timer = setInterval(() => {
    if (!net.on) return;
    send({ t: 'ping' });
    misses = heard ? 0 : misses + 1; heard = false;
    if (misses < QUIET) return;
    if (net.role === 'host') guestGone(); else lost('LOST THE CONNECTION TO THE GAME');
  }, 1000);
}

// ---------------------------------------------------------------- hosting
async function host(hooks) {
  if (net.state !== 'off' && net.state !== 'error') return;
  H = hooks; net.role = 'host'; net.state = 'opening'; net.error = ''; net.on = false; changed();
  if (navigator.onLine === false) { fail('NO INTERNET CONNECTION.'); return; }
  try { await loadLib(); } catch { fail('ONLINE PLAY COULD NOT START ON THIS DEVICE.'); return; }
  if (net.role !== 'host' || net.state !== 'opening') return;           // cancelled meanwhile
  if (!window.RTCPeerConnection || !H.canvas.captureStream) { fail('THIS DEVICE CANNOT HOST A GAME. TRY JOINING INSTEAD.'); return; }
  stream = new MediaStream(H.canvas.captureStream(30).getVideoTracks());
  for (const t of stream.getVideoTracks()) t.contentHint = 'motion';
  openRoom(0);
}
function openRoom(tries) {
  net.code = rnd(4);
  const me = peer = new window.Peer(ROOM + net.code, OPTS);
  me.on('open', () => { if (peer === me && net.state === 'opening') { net.state = 'waiting'; changed(); } });
  me.on('connection', (c) => { if (peer === me) knock(c); });
  // the pairing service dropped us: a game already being played carries on, and we ask to be listed again for anyone joining late
  me.on('disconnected', () => { if (peer === me) setTimeout(() => { if (peer === me && !me.destroyed) { try { me.reconnect(); } catch { /* next time */ } } }, 3000); });
  me.on('error', (e) => {
    if (peer !== me) return;
    if (e.type === 'unavailable-id' && net.state === 'opening' && tries < 6) { peer = null; try { me.destroy(); } catch { /* fine */ } openRoom(tries + 1); return; }      // that code is taken: try another
    if (net.state === 'opening') fail(e.type === 'browser-incompatible' ? 'THIS DEVICE CANNOT PLAY ONLINE.' : 'CANNOT REACH THE ONLINE SERVICE. CHECK YOUR INTERNET.<br>ONLINE PLAY WORKS IN THE APP AND ON THE WEBSITE.');
  });
}
// someone has typed our room code
function knock(c) {
  if (conn && misses >= 2) guestGone();              // the last friend has gone quiet: this is most likely them coming back
  if (conn) { c.on('open', () => { try { c.send(JSON.stringify({ t: 'full' })); } catch { /* gone */ } setTimeout(() => c.close(), 800); }); return; }
  conn = c;
  c.on('data', (d) => { if (conn === c) receive(d); });
  c.on('close', () => { if (conn === c) guestGone(); });
  c.on('error', () => { if (conn === c) guestGone(); });
  c.on('open', () => {
    if (conn !== c) return;
    send({ t: 'hi', v: PROTO });
    const a = stream.getAudioTracks().length ? null : H.audio();          // the game's sound, once it has any
    if (a) for (const t of a.getAudioTracks()) stream.addTrack(t);
    try { call = peer.call(c.peer, stream); tune(call); } catch { /* no picture this time: the controls still work, and joining again retries it */ }
    net.on = true; net.state = 'on';
    input.remote({ h: [], j: [], x: 0, y: 0 });
    startMirror();
    watch();
    H.guest(true); changed();
  });
}
function guestGone() {
  const c = conn, k = call;
  if (!c) return;
  conn = null; call = null;
  try { c.close(); } catch { /* gone */ }
  try { if (k) k.close(); } catch { /* gone */ }
  stopMirror(); clearInterval(timer); timer = 0;
  input.remote(null);
  net.on = false; net.state = 'waiting';                     // the room stays open, so they can come back with the same code
  H.guest(false); changed();
}
// a sharp picture that keeps its frame rate when the connection is poor
function tune(k) {
  const set = () => {
    const pc = k.peerConnection;
    if (!pc) return;
    for (const s of pc.getSenders()) {
      if (!s.track || s.track.kind !== 'video') continue;
      const p = s.getParameters();
      if (!p.encodings || !p.encodings.length) p.encodings = [{}];
      p.encodings[0].maxBitrate = 3000000; p.degradationPreference = 'maintain-framerate';
      s.setParameters(p).catch(() => {});
    }
  };
  set(); setTimeout(set, 1500);
}
function fromGuest(m) {
  if (m.t === 'bye') { guestGone(); return; }
  if (m.t !== 'in' || !net.on) return;
  const ok = (l) => (Array.isArray(l) ? l.filter((a) => ACTS.includes(a)) : []), num = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  const h = ok(m.h), j = ok(m.j), mode = H.mode();
  if (H.guestMenu()) input.remoteMenu(j.filter((a) => MENU.includes(a)));                       // their turn in a menu: it counts as player 1's press
  else if (j.includes('pause') && (mode === 'play' || mode === 'pause')) input.remoteMenu(['pause']);      // either player can pause
  input.remote({ h: h.filter((a) => a !== 'pause' && a !== 'start'), j: j.filter((a) => a !== 'pause' && a !== 'start'), x: num(m.x), y: num(m.y) });
}

// ---- the mirror: what is written on the host's screen, copied to the friend's
// Whenever part of the page changes it is noted here, and a few dozen times a second the changes are sent in one go.
let obs = null, roots = [], rootSet = new Set(), dirtyHtml = new Set(), dirtyAttr = new Map(), dirtyStage = false, dirtyBody = false, lastFlush = 0;
const layerOf = (el) => { const l = el.closest('.layer'); return l && rootSet.has(l) ? l : null; };
function startMirror() {
  stopMirror();
  roots = [...H.stage.children].filter((l) => l.classList.contains('layer') && l.id && !SKIP.has(l.id));
  rootSet = new Set(roots);
  obs = new MutationObserver(note);
  obs.observe(H.stage, { subtree: true, attributes: true, childList: true, characterData: true });
  obs.observe(document.body, { attributes: true, attributeFilter: ['data-mode', 'data-power', 'data-vs'] });
  send({ t: 'dom', mode: document.body.dataset.mode || '', power: document.body.dataset.power || '', vs: document.body.dataset.vs ? 1 : 0, vars: H.stage.getAttribute('style') || '',
    layers: roots.map((l) => [l.id, l.className, l.getAttribute('style') || '', l.innerHTML]) });
}
function note(list) {
  for (const r of list) {
    if (r.type === 'attributes') {
      if (r.target === H.stage) dirtyStage = true;
      else if (r.target === document.body) dirtyBody = true;
      else if (layerOf(r.target)) { let s = dirtyAttr.get(r.target); if (!s) dirtyAttr.set(r.target, s = new Set()); s.add(r.attributeName); }
    } else {
      const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (el && el !== H.stage && layerOf(el)) dirtyHtml.add(el);
    }
  }
}
function stopMirror() {
  if (obs) obs.disconnect();
  obs = null; dirtyHtml.clear(); dirtyAttr.clear(); dirtyStage = dirtyBody = false;
}
// where an element is: the nearest thing above it with a name, then which child, and which child of that...
function pathOf(el) {
  const idx = [];
  let e = el;
  while (!e.id) { const p = e.parentElement; idx.unshift(Array.prototype.indexOf.call(p.children, e)); e = p; }
  return [e.id, ...idx];
}
function flush(now) {
  if (!obs || now - lastFlush < 45) return;
  note(obs.takeRecords());                         // anything seen but not yet handed over
  if (!dirtyHtml.size && !dirtyAttr.size && !dirtyStage && !dirtyBody) return;
  const dc = conn && conn.dataChannel;
  if (dc && dc.bufferedAmount > 400000) return;            // the friend's connection is behind: let the changes pile up into fewer, newer ones
  lastFlush = now;
  const o = [], whole = [...dirtyHtml].filter((el) => el.isConnected), inside = (el) => whole.some((w) => w !== el && w.contains(el));
  const tops = whole.filter((el) => !inside(el));
  for (const el of tops) o.push(['h', pathOf(el), el.innerHTML]);
  for (const [el, names] of dirtyAttr) {
    if (!el.isConnected || inside(el)) continue;           // it is part of a piece being sent whole anyway
    const p = pathOf(el);
    for (const n of names) o.push(['a', p, n, el.getAttribute(n)]);
  }
  if (dirtyStage) o.push(['v', H.stage.getAttribute('style') || '']);
  if (dirtyBody) o.push(['b', document.body.dataset.mode || '', document.body.dataset.power || '', document.body.dataset.vs ? 1 : 0]);
  dirtyHtml.clear(); dirtyAttr.clear(); dirtyStage = dirtyBody = false;
  if (o.length) send({ t: 'ops', o });
}

// ---------------------------------------------------------------- joining
async function join(code, hooks) {
  if (net.state !== 'off' && net.state !== 'error') return;
  code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  H = hooks; net.role = 'guest'; net.state = 'joining'; net.error = ''; net.code = code; net.on = false; changed();
  if (code.length !== 4) { fail('THE ROOM CODE IS FOUR LETTERS.'); return; }
  if (navigator.onLine === false) { fail('NO INTERNET CONNECTION.'); return; }
  try { await loadLib(); } catch { fail('ONLINE PLAY COULD NOT START ON THIS DEVICE.'); return; }
  if (net.role !== 'guest' || net.state !== 'joining') return;
  if (!window.RTCPeerConnection) { fail('THIS DEVICE CANNOT PLAY ONLINE.'); return; }
  const me = peer = new window.Peer(ROOM + 'p2-' + rnd(10, 'abcdefghijklmnopqrstuvwxyz0123456789'), OPTS);
  setTimeout(() => { if (peer === me && net.state === 'joining') fail('NO ANSWER FROM THAT ROOM. CHECK THE CODE AND TRY AGAIN.'); }, 20000);
  me.on('open', () => {
    if (peer !== me) return;
    const c = conn = me.connect(ROOM + code, { reliable: true, serialization: 'raw' });
    c.on('data', (d) => { if (conn === c) receive(d); });
    c.on('close', () => { if (conn === c) lost(net.on ? 'THE GAME HAS ENDED' : 'COULD NOT JOIN THAT ROOM.'); });
    c.on('error', () => { if (conn === c) lost(net.on ? 'LOST THE CONNECTION TO THE GAME' : 'COULD NOT JOIN THAT ROOM.'); });
  });
  me.on('call', (k) => { if (peer !== me) return; call = k; k.answer(); k.on('stream', (s) => show(s, k)); });
  me.on('error', (e) => {
    if (peer !== me || net.on) return;
    fail(e.type === 'peer-unavailable' ? 'NO GAME FOUND WITH THAT CODE.' : e.type === 'browser-incompatible' ? 'THIS DEVICE CANNOT PLAY ONLINE.' : 'CANNOT REACH THE ONLINE SERVICE. CHECK YOUR INTERNET.<br>ONLINE PLAY WORKS IN THE APP AND ON THE WEBSITE.');
  });
}
// the connection ended without us asking
function lost(why) {
  if (net.role !== 'guest') return;
  if (!net.on) { fail(why); return; }
  const h = H;
  shut();
  h.closed(why);
}
function fromHost(m) {
  if (m.t === 'hi') {
    if (net.on) return;
    if (m.v !== PROTO) { fail('BOTH PLAYERS NEED THE SAME VERSION OF THE GAME.'); return; }
    net.on = true; net.state = 'on';
    startGuest(); watch();
    H.joined(); changed();
  } else if (m.t === 'full') fail('THAT GAME ALREADY HAS TWO PLAYERS.');
  else if (m.t === 'bye') lost('THE HOST ENDED THE GAME');
  else if (!net.on) return;
  else if (m.t === 'dom') applyAll(m);
  else if (m.t === 'ops' && Array.isArray(m.o)) for (const op of m.o) { try { applyOp(op); } catch { /* one bad change is not worth stopping for */ } }
}

// ---- the friend's side of the mirror
// What arrives is put on the page as words and pictures only: anything that could run as a program is taken out first.
const BAD = new Set(['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'link', 'meta', 'base', 'form', 'style', 'template', 'portal']);
const okAttr = (n, v) => !/^on/i.test(n) && n !== 'srcdoc' && !(/(^|:)(href|src|action|formaction|data|poster)$/i.test(n) && /^\s*(javascript|vbscript|data:text\/html)/i.test(String(v)));
let mine = new Map();                                   // this device's own drawings (the title logo), which the host cannot send
function setHTML(el, html) {
  const t = document.createElement('template');
  t.innerHTML = String(html);
  for (const e of [...t.content.querySelectorAll('*')]) {
    if (BAD.has(e.localName)) { e.remove(); continue; }
    for (const a of [...e.attributes]) if (!okAttr(a.name, a.value)) e.removeAttribute(a.name);
  }
  el.replaceChildren(t.content);
  for (const c of el.querySelectorAll('canvas[id]')) { const own = mine.get(c.id); if (own) c.replaceWith(own); }
}
function layer(id) {
  const el = typeof id === 'string' && !SKIP.has(id) ? document.getElementById(id) : null;
  return el && el.parentElement === H.stage && el.classList.contains('layer') ? el : null;
}
function setVars(style) {
  const tmp = document.createElement('i');
  tmp.style.cssText = String(style);
  for (let i = 0; i < tmp.style.length; i++) { const p = tmp.style[i]; if (p.startsWith('--') && p !== '--px') H.stage.style.setProperty(p, tmp.style.getPropertyValue(p)); }
}
// (`vs`: a versus fight is on, which lays the health bars out differently. A host on an older version does not say.)
function setBody(mode, power, vs) {
  document.body.dataset.mode = String(mode).replace(/[^a-z]/g, ''); document.body.dataset.power = power === 'max' ? 'max' : '';
  if (vs) document.body.dataset.vs = '1'; else delete document.body.dataset.vs;
}
function applyAll(m) {
  if (!Array.isArray(m.layers)) return;
  for (const [id, cls, style, html] of m.layers) {
    const el = layer(id);
    if (!el) continue;
    el.className = String(cls);
    if (!el.classList.contains('layer')) el.classList.add('layer');
    if (style) el.setAttribute('style', String(style)); else el.removeAttribute('style');
    setHTML(el, html);
  }
  setVars(m.vars); setBody(m.mode, m.power, m.vs);
}
function applyOp(op) {
  const [k, p, a, b] = op;
  if (k === 'v') { setVars(p); return; }
  if (k === 'b') { setBody(p, a, b); return; }
  if (!Array.isArray(p)) return;
  let el = typeof p[0] === 'string' ? document.getElementById(p[0]) : null;
  if (!el || !H.stage.contains(el) || el === H.stage) return;
  const top = el.closest('.layer');
  if (!top || top.parentElement !== H.stage || SKIP.has(top.id)) return;
  for (let i = 1; i < p.length && el; i++) el = el.children[p[i]];
  if (!el) return;
  if (k === 'h') setHTML(el, a);
  else if (k === 'a' && typeof a === 'string' && okAttr(a, b)) {
    if (b === null || b === undefined) el.removeAttribute(a);
    else if (a === 'class' && el === top) { el.className = String(b); el.classList.add('layer'); }
    else el.setAttribute(a, String(b));
  }
}

// ---- the friend's picture and controls
let tapOn = null, lastIn = '', lastSent = 0;
function startGuest() {
  mine = new Map([...H.stage.querySelectorAll('.layer canvas[id]')].map((c) => [c.id, c]));
  video = document.createElement('video');
  video.id = 'netvid'; video.autoplay = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.muted = !!H.muted();
  H.canvas.after(video);
  // Buttons drawn on a mirrored menu were made by the host's page, so nothing is listening on them here.
  // A tap on one is read from what it says it does (data-act) and goes to the host like any other button press.
  H.stage.addEventListener('pointerdown', (e) => {
    const lay = e.target.closest && e.target.closest('.layer');
    if (!lay || SKIP.has(lay.id) || !net.on) return;
    e.stopPropagation(); e.preventDefault();
    // (RESUME on the pause menu is the one other button that is theirs: either player can pause and carry on)
    const el = e.target.closest('[data-act]'), a = el ? el.dataset.act : e.target.closest('[data-pm="resume"]') ? 'pause' : null;
    if (!ACTS.includes(a)) return;
    input.press(a); tapOn = a;
  }, true);
  const up = () => { if (tapOn) { input.release(tapOn); tapOn = null; } };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}
function show(s, k) {
  if (!video) return;
  if (video.srcObject !== s) video.srcObject = s;
  try { for (const r of k.peerConnection.getReceivers()) { r.playoutDelayHint = 0; r.jitterBufferTarget = 0; } } catch { /* older browsers: the picture is a touch later */ }
  // a phone may refuse sound until the screen is touched: start silent, and turn the sound on at the next touch
  video.play().catch(() => {
    const want = video.muted;
    video.muted = true; video.play().catch(() => {});
    addEventListener('pointerdown', () => { video.muted = want; video.play().catch(() => {}); }, { once: true, capture: true });
  });
}
function mute(v) { if (video) video.muted = v === undefined ? !video.muted : !!v; return video ? video.muted : false; }

// Called once a frame by the game. Host: send what changed on screen. Friend: send the buttons held right now.
function frame() {
  if (!net.on) return;
  const now = performance.now();
  if (net.role === 'host') { flush(now); return; }
  const h = ACTS.filter((a) => input.down(a)), j = ACTS.filter((a) => input.pressed(a));
  const x = Math.round(input.x * 100) / 100, y = Math.round(input.y * 100) / 100, key = h.join() + '|' + x + '|' + y;
  if (key === lastIn && !j.length && now - lastSent < 400) return;      // nothing new; said again now and then in case a message was lost
  lastIn = key; lastSent = now;
  send({ t: 'in', h, j, x, y });
}
