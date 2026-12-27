// Spoločné jadro: ukladanie, zvuk, čísla, obchod, menu a herná slučka.
const G = { games: {}, order: [], cur: null };
const $ = id => document.getElementById(id);
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function el(tag, txt, cls) { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; }

G.fmt = n => {
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1).replace('.', ',') : String(Math.floor(n));
  const u = ['', ' tis.', ' mil.', ' mld.', ' bil.', ' bld.', ' tril.', ' trld.'], e = Math.floor(Math.log10(n) / 3);
  if (e >= u.length) return n.toExponential(1).replace('.', ',').replace('e+', ' e');
  const v = n / 10 ** (e * 3); return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)).toString().replace('.', ',') + u[e];
};

// --- uloženie ---
const KEY = 'tri-hry-v1'; let S = {};
try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; }
G.save = () => { try { if (G.cur) S[G.cur.id].seen = Date.now(); localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
G.state = g => { const s = S[g.id] ||= {}; const d = { coins: 0, lv: {}, own: {}, boost: 0, time: 0, visits: 0, seen: 0, ...g.fresh() }; for (const k in d) if (s[k] === undefined) s[k] = d[k]; return s; };

// --- zvuk ---
let AC = null; G.mute = !!S.mute;
G.tone = (f, d = .08, type = 'sine', v = .12, to = f, at = 0) => {
  if (G.mute || !AC) return; const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .02);
};
const NOTE = [523, 587, 659, 784, 880, 1047, 1175, 1319]; let step = 0, lastPluck = 0;
G.pluck = () => { const n = performance.now(); if (n - lastPluck < 45) return; if (n - lastPluck > 900) step = 0; lastPluck = n; G.tone(NOTE[step++ % NOTE.length], .16, 'triangle', .11); };
G.chime = () => [523, 659, 784, 1047].forEach((f, i) => G.tone(f, .35, 'triangle', .1, f, i * .08));
G.boom = () => { G.tone(150, .7, 'sawtooth', .16, 32); G.tone(90, .9, 'sine', .3, 30); };
// šumové zvuky: chrumknutie, dopad, svist
let NB = null; G.hit = (f = 1400, d = .08, v = .2, to = f * .4, type = 'bandpass', Q = .9) => { if (G.mute || !AC) return; if (!NB) { NB = AC.createBuffer(1, AC.sampleRate * .6, AC.sampleRate); const a = NB.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; } const t = AC.currentTime, s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = NB; b.type = type; b.Q.value = Q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(b).connect(g).connect(AC.destination); s.start(t, Math.random() * .4, d + .03); };
G.buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

// --- plátno a efekty ---
const cv = $('cv'), cx = cv.getContext('2d'); G.W = 0; G.H = 0; G.dpr = 1;
G.layer = (w, h, f, k = G.dpr) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k)); const x = c.getContext('2d'); x.scale(k, k); f(x, w, h); return c; };
function resize() {
  if (!G.cur) return; const r = $('stage').getBoundingClientRect(); if (!r.width) return;
  G.dpr = Math.min(G.eco ? 1.5 : 2, devicePixelRatio || 1); $('game').classList.toggle('slim', !!G.cur.flat); G.W = r.width; G.H = r.height; cv.width = Math.round(r.width * G.dpr); cv.height = Math.round(r.height * G.dpr); G.fit?.(G.W, G.H); G.cur.resize(G.W, G.H);
}
const watch = new ResizeObserver(resize); watch.observe($('stage'));
G.fx = [];
G.say = (x, y, t, c = '#fff', s = 18) => { if (G.fx.length > 90) G.fx.shift(); G.fx.push({ k: 't', x, y, t, c, s, a: 0, d: .9 }); };
G.bits = (x, y, c, n = 8, v = 130) => { for (let i = 0; i < n && G.fx.length < 260; i++) { const a = rand(TAU), q = rand(v * .4, v); G.fx.push({ k: 'b', x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - 50, c, r: rand(2, 5), a: 0, d: rand(.4, .8) }); } };
function drawFx(x, dt) {
  x.textAlign = 'center';
  G.fx = G.fx.filter(p => { p.a += dt; const q = p.a / p.d; if (q >= 1) return false; x.globalAlpha = 1 - q * q;
    if (p.k === 'c') { if (p.a < 0) return true; const e = q * q * (3 - 2 * q), X = lerp(p.x, p.tx, e) + Math.sin(q * Math.PI) * p.vx, Y = lerp(p.y, p.ty, e) + Math.sin(q * Math.PI) * p.vy; x.globalAlpha = 1; const w = Math.abs(Math.cos(p.a * 13 + p.vx)) * .75 + .25, r = p.r; x.fillStyle = '#5b3205'; x.beginPath(); x.ellipse(X, Y, r * w + 2, r + 2, 0, 0, TAU); x.fill(); x.fillStyle = '#ffb91f'; x.beginPath(); x.ellipse(X, Y, r * w, r, 0, 0, TAU); x.fill(); x.fillStyle = '#ffe88a'; x.beginPath(); x.ellipse(X, Y, r * w * .6, r * .6, 0, 0, TAU); x.fill(); return true; }
    if (p.k === 't') { x.font = `800 ${p.s}px "Baloo 2",sans-serif`; x.lineJoin = 'round'; x.lineWidth = 5; x.strokeStyle = '#1a1020'; const y = p.y - q * 42; x.strokeText(p.t, p.x, y); x.fillStyle = p.c; x.fillText(p.t, p.x, y); }
    else { p.vy += 320 * dt; p.x += p.vx * dt; p.y += p.vy * dt; x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.r * (1 - q * .6), 0, TAU); x.fill(); } return true; });
  x.globalAlpha = 1;
}
// mince vyletia z miesta a zosypú sa do počítadla hore
let coinT = 0; G.toHud = (x, y, n = 5) => { const c = $('coin').firstElementChild.getBoundingClientRect(), o = cv.getBoundingClientRect(), tx = c.left - o.left + c.width / 2, ty = c.top - o.top + c.height / 2; for (let i = 0; i < n && G.fx.length < 220; i++) G.fx.push({ k: 'c', x: x + rand(-9, 9), y: y + rand(-9, 9), tx, ty, vx: rand(-70, 70), vy: rand(10, 60), r: rand(6.5, 8.5), a: -i * .035, d: rand(.5, .72) }); clearTimeout(coinT); coinT = setTimeout(() => { const e = $('coin'); e.classList.remove('hop'); void e.offsetWidth; e.classList.add('hop'); }, 520); };
let bigT = 0; G.big = (t, ms = 1500) => { $('big').textContent = t; $('big').classList.add('on'); clearTimeout(bigT); bigT = setTimeout(() => $('big').classList.remove('on'), ms); };
G.tip = t => { if ($('tip').textContent !== t) $('tip').textContent = t; };

// --- peniaze a vylepšenia ---
G.mult = () => { const s = G.cur.s; return (s.own.x2 ? 2 : 1) * (s.boost > Date.now() ? 2 : 1); };
G.earn = n => { const v = n * G.mult(); G.cur.s.coins += v; return v; };
const lv = id => G.cur.s.lv[id] || 0;
function dock() {
  const d = $('dock'); d.replaceChildren(); G.cur.btn = G.cur.ups.map(u => {
    const b = el('button'), t = el('div'), n = el('b', u.name), i = el('span'), c = el('strong'), a = el('u'); a.append(icon(u.id)); t.append(n, i); b.append(a, t, c); d.append(b);
    b.onclick = () => { const s = G.cur.s, l = lv(u.id), k = u.cost(l); if (l >= (u.max?.() ?? 1e9)) return u.full && G.tip(u.full); if (s.coins < k) { G.tone(160, .1, 'square', .05); return; }
      s.coins -= k; s.lv[u.id] = l + 1; u.buy?.(); G.tone(440, .12, 'triangle', .14, 880); G.buzz(8); G.save(); paint(); }; return { u, b, i, c };
  }); paint();
}
function paint() {
  const g = G.cur, s = g.s; $('coin').lastChild.textContent = G.fmt(s.coins);
  for (const { u, b, i, c } of g.btn) { const l = lv(u.id), m = l >= (u.max?.() ?? 1e9), k = u.cost(l); i.textContent = u.info(l); c.textContent = m ? (u.full ? 'Plné' : 'Max') : G.fmt(k); b.className = m ? 'max' : s.coins >= k ? 'ok' : ''; }
  const q = g.goal(); $('goal').firstElementChild.style.width = clamp(q.v, 0, 1) * 100 + '%'; $('goal').lastElementChild.textContent = q.t;
  for (const id of ['act', 'act2']) { const a = g[id]?.(); $(id).hidden = !a; if (a) { $(id).textContent = a.t; $(id).className = a.wait ? 'pill wait' : 'pill'; } }
}
G.paint = paint;

// --- okná ---
G.sheet = (title, text, build) => { const s = el('section'); s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', title); s.append(el('h2', title)); if (text) s.append(el('p', text)); build?.(s); $('sheet').replaceChildren(s); $('sheet').hidden = false; };
G.close = () => { $('sheet').hidden = true; $('sheet').replaceChildren(); if (G.cur) paint(); };
G.row = (s, ...b) => { const r = el('div', null, 'row'); for (const [t, f, main] of b) { const e = el('button', t, main ? 'main' : ''); e.onclick = () => f(e); r.append(e); } s.append(r); return r; };
G.credits = () => { const d = el('div'); d.id = 'sheet'; d.style.position = 'fixed'; const s = el('section'); s.append(el('h2', 'Voľné zdroje v hrách'));
  for (const [n, t, u] of [['3D modely KayKit od Kay Lousberg', 'CC0, voľné aj na komerčné použitie', 'https://kaylousberg.com'], ['Three.js', 'MIT', 'https://threejs.org'], ['Phosphor Icons', 'MIT', 'https://phosphoricons.com'], ['Písma Baloo 2 a Nunito', 'SIL Open Font License', 'https://fonts.google.com']]) { const p = el('p'), a = el('a', n); a.href = u; a.target = '_blank'; a.rel = 'noopener'; p.append(a, el('br'), t); s.append(p); }
  s.append(el('p', 'Kvety, obrie jedlo, príšerky, hríby, strelcov, plamene, kryštály, celý Wrongverse a zvuky vytvára kód hier.')); G.row(s, ['Zavrieť', () => d.remove(), 1]); d.append(s); d.onclick = e => { if (e.target === d) d.remove(); }; document.body.append(d); };
$('sheet').onclick = e => { if (e.target === $('sheet') && !G.locked) G.close(); };
function shop() {
  const g = G.cur, s = g.s;
  G.sheet('Skúšobný obchod', 'Nič neplatíš. Ťuknutím si vyskúšaš, čo by nákup v hotovej hre spravil.', box => {
    const item = (t, d, p, f, off) => { const b = el('button', null, 'buy'), a = el('span', t); a.append(el('small', d)); b.append(a, el('b', off ? 'Máš' : p)); b.disabled = off; b.onclick = () => { f(); G.chime(); G.save(); shop(); }; box.append(b); };
    item('Dvojitý zisk na 3 minúty', 'V hotovej hre za pozretie reklamy', 'Video', () => { s.boost = Math.max(Date.now(), s.boost) + 18e4; });
    item('Dvojitý zisk navždy', 'Platí pre všetko, čo zarobíš', '4,99 €', () => { s.own.x2 = 1; }, s.own.x2);
    item(g.helper[0], g.helper[1], '2,99 €', () => { s.own.help = 1; g.buyHelp?.(); }, s.own.help);
    item('Štartovací balíček', 'Peniaze na najbližších pár vylepšení', '1,99 €', () => { s.coins += Math.max(200, 4 * Math.min(...g.ups.filter(u => lv(u.id) < (u.max?.() ?? 1e9)).map(u => u.cost(lv(u.id))))); });
    G.row(box, [G.mute ? 'Zapnúť zvuk' : 'Vypnúť zvuk', () => { G.mute = !G.mute; S.mute = G.mute; G.save(); shop(); }], [G.eco ? 'Krajší obraz' : 'Šetriť telefón', () => { S.look = G.eco ? 'hq' : 'eco'; G.save(); location.reload(); }], ['Začať odznova', wipe], ['Hrať ďalej', G.close, 1]);
  });
}
function wipe() { G.sheet('Začať odznova?', 'Postup v tejto hre sa vymaže.', b => G.row(b, ['Nie', G.close, 1], ['Áno, vymazať', () => { const g = G.cur; delete S[g.id]; G.close(); g.s = G.state(g); g.start(); resize(); dock(); G.save(); }])); }

// --- menu ---
const dur = t => t < 3 ? 'ešte nehrané' : `hrané ${t < 60 ? 'pod minútu' : Math.round(t / 60) + ' min'}, otvorené ${G.vis}×`;
G.menu = () => {
  G.save(); G.cur = null; G.close(); $('game').hidden = true; $('menu').hidden = false; const c = $('cards'); c.replaceChildren();
  for (const id of G.order) { const g = G.games[id], b = el('button', null, 'card'), v = el('img'), d = el('div'), t = S[id]?.time || 0; G.vis = S[id]?.visits || 0; v.src = 'p-' + id + '.jpg'; v.alt = '';
    d.append(el('b', g.name), el('span', g.line), el('small', dur(t))); b.append(v, d); c.append(b); b.onclick = () => G.play(id); }
};
G.play = async id => {
  if (G.busy) return; G.busy = 1;
  try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch (e) {}
  const g = G.games[id]; for (const k in g.theme) document.documentElement.style.setProperty('--' + k, g.theme[k]);
  if (!g.ready) { $('load').hidden = false; try { await G.gfx(); await g.load(p => { $('bar').style.width = p * 100 + '%'; }); g.build(); g.ready = 1; } catch (e) { console.error(e); $('load').hidden = true; G.busy = 0; $('fail').hidden = false; return; } $('load').hidden = true; }
  G.busy = 0; G.cur = g; $('menu').hidden = true; $('game').hidden = false;
  g.s = G.state(g); g.s.visits++; G.fx = []; G.tip(''); $('big').classList.remove('on'); g.start(); resize(); dock();
  const away = g.s.seen ? Math.min(4 * 3600, (Date.now() - g.s.seen) / 1000) : 0, got = away > 60 ? away * g.rate() * .5 * G.mult() : 0;
  if (got >= 1) { g.s.coins += got; G.sheet('Vitaj späť', `Kým si tu nebol, zarobilo sa ti ${G.fmt(got)}.`, b => G.row(b, ['Super', G.close, 1])); }
  G.save();
};
$('back').onclick = G.menu; $('shop').onclick = shop; $('act').onclick = () => G.cur.act().f(); $('act2').onclick = () => G.cur.act2().f();

// --- vstup ---
const P = G.P = { on: false, x: 0, y: 0, ox: 0, oy: 0 };
const at = e => { const r = cv.getBoundingClientRect(); P.x = e.clientX - r.left; P.y = e.clientY - r.top; };
cv.addEventListener('pointerdown', e => { at(e); P.on = true; P.ox = P.x; P.oy = P.y; try { cv.setPointerCapture(e.pointerId); } catch (_) {} G.cur?.down?.(P.x, P.y); });
cv.addEventListener('pointermove', e => { const a = P.x, b = P.y; at(e); G.cur?.move?.(a, b, P.x, P.y); });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { P.on = false; G.cur?.up?.(); });
G.keys = {}; addEventListener('keydown', e => { G.keys[e.key] = 1; if (e.key === 'Escape' && !G.locked) G.close(); }); addEventListener('keyup', e => { delete G.keys[e.key]; });

// --- slučka ---
let last = 0, tick = 0, saveT = 0;
G.S = () => S; G.step = dt => { const g = G.cur; g.s.time += dt; g.update(dt); };
let touch = 0, dirty = false, heat = 0, rest = false; for (const e of ['pointerdown', 'pointermove', 'keydown']) addEventListener(e, () => { touch = performance.now(); }, { passive: true });
function frame(t) {
  requestAnimationFrame(frame); const g = G.cur, past = t - last;
  // V pokoji a pod otvoreným oknom stačí menej snímok; telefón tak chladne.
  const busy = G.P.on || t - touch < 2e4, calm = !$('sheet').hidden, live = G.P.on || t - touch < 5e3, fps = calm ? 10 : G.eco ? (busy ? (g?.flat && live && !rest ? G.cap || 60 : 30) : 15) : 60;
  if (past < 1000 / fps - 5) return; last = t; if (!g || !G.W) return;
  // náročnejšia hra: po 4 minútach naplno si telefón 2 minúty oddýchne pri 30 snímkach
  if (G.eco && g.heavy) { heat = Math.max(0, heat + Math.min(.2, past / 1000) * (fps === 60 ? 1 : -1.5)); if (heat > 240) rest = true; else if (heat < 60) rest = false; } else { rest = false; heat = 0; }
  const real = Math.min(.2, past / 1000 || 0), dt = Math.min(.07, real);
  for (let r = real; r > 1e-4; r -= .05) G.step(Math.min(.05, r)); if (G.cur !== g) return;
  g.sync(dt); G.render(g.view, dt, busy && !calm ? 1 / fps : 0);
  const fl = G.eco || g.flat ? G.grade.flash.value : 0, paint2 = g.hud2d || G.fx.length || fl > .01 || G.P.on || t - touch < 1500;
  if (paint2 || dirty) { cx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, G.W, G.H); if (fl > .01) { cx.fillStyle = `rgba(255,245,219,${Math.min(1, fl)})`; cx.fillRect(0, 0, G.W, G.H); } g.draw?.(cx, G.W, G.H); drawFx(cx, dt); }
  dirty = paint2;
  if ((tick += real) > .2) { tick = 0; paint(); } if ((saveT += real) > 5) { saveT = 0; G.save(); }
}
addEventListener('pagehide', G.save); document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });
G.add = g => { G.games[g.id] = g; G.order.push(g.id); };
let mw = 0; addEventListener('resize', () => { if (!G.cur && Math.abs(innerWidth - mw) > 4) { mw = innerWidth; G.menu(); } });
G.boot = () => { mw = innerWidth; const h = self.claude?.hot; const go = d => { if (d?.S) S = d.S; G.eco = S.look ? S.look === 'eco' : matchMedia('(pointer:coarse)').matches; G.menu(); requestAnimationFrame(frame); }; h?.snapshot?.(() => ({ S })); h?.ready ? h.ready(go) : go(h?.data); const v = /^\?v=(\d{1,12})-(\d{1,3})$/.exec(location.search); if (v) { G.duel = { s: +v[1], n: +v[2] }; G.play('wrongverse'); } };
