'use strict';
/* Lightkeep cannons: powder, iron and stone.
   Nothing here slides down from a high pitch and nothing rings, so nothing goes "pew" or "ping".
   The weight sits at 100 to 400 Hz, just above the music's bass synth. Anything lower is a thump of a few hundredths of a second. */
const CANNON = (() => {
  const SR = 44100, ROOM = .34, any = (a, b) => a + Math.random() * (b - a);

  /* ---------- parts of a gunshot ---------- */
  // Everything one gun makes runs through here: a steep cut below the weight and a soft top. "hot" adds drive, for the boom only,
  // because a driven boom would smother the crack if they shared it.
  function barrel(S, { drive = 1.8, cut = 108, top = 6500, hall = .3 } = {}) {
    const sum = S.gain(1), hot = S.gain(1), sh = S.c.createWaveShaper(), out = S.gain(ROOM, S.mix), lp = S.filt('lowpass', top, -3, out), h2 = S.filt('highpass', cut, 2.33, lp), h1 = S.filt('highpass', cut, -5.33, h2);
    sh.curve = shaperCurve(drive); sh.oversample = '2x'; hot.connect(sh); sh.connect(sum); sum.connect(h1); if (hall) out.connect(S.gain(hall, S.hall)); return { sum, hot };
  }
  // Powder gas: noise that starts wide and closes down. f = [at the bang, after ft, at the end]. Low noise is naturally quiet, so it is brought up as it closes.
  function gas(S, to, t, { d = .4, g = 1, f = [4200, 1100, 400], ft = .05, a = .0008, rough = .5 } = {}) {
    const s = S.c.createBufferSource(), churn = S.gain(1, to), amp = S.gain(0, churn), b = S.filt('lowpass', f[0], -3, amp), up = x => g * Math.sqrt(9000 / x); s.buffer = S.nb; s.loop = true; s.connect(b);
    b.frequency.setValueAtTime(f[0], t); b.frequency.exponentialRampToValueAtTime(f[1], t + ft); b.frequency.exponentialRampToValueAtTime(f[2] || f[1], t + d);
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(up(f[0]), t + a); amp.gain.exponentialRampToValueAtTime(up(f[1]) * .8, t + ft); amp.gain.setTargetAtTime(0, t + ft, Math.max(.008, (d - ft) / 4)); if (rough) { const n = S.c.createBufferSource(); n.buffer = S.nb; n.loop = true; n.connect(S.filt('lowpass', 48, -3, S.gain(rough * 38, churn.gain))); n.start(t, Math.random() * 1.5); n.stop(t + d * 1.8); } // turbulence, so it tears like a blast instead of hissing
    s.start(t, Math.random() * 1.5); s.stop(t + d * 1.8);
  }
  const crack = (S, b, t, g = 1, f = [8000, 2400], d = .04) => gas(S, b.sum, t, { d, g, f, ft: d * .6, a: .0005 });
  // The boom: air being shoved. It drops a short way, very fast, then stays low. Its pitch is shaken by noise, so it is a thud and never a note.
  function boom(S, b, t, { f = [265, 150, 124], d = .2, g = 1, hold = .022 } = {}) {
    const a = S.gain(0, b.hot), o = S.c.createOscillator(), n = S.c.createBufferSource(), nl = S.filt('lowpass', 60, -3, S.gain(400, o.frequency)); n.buffer = S.nb; n.loop = true; n.connect(nl); n.start(t, Math.random()); n.stop(t + d * 2);
    o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + .028); o.frequency.exponentialRampToValueAtTime(f[2], t + .028 + d);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .0012); a.gain.setValueAtTime(g, t + hold); a.gain.setTargetAtTime(0, t + hold, d / 3.5); o.connect(a); o.start(t); o.stop(t + d * 2 + .05);
  }
  // A shove in the chest, gone before the bass synth would notice.
  function shove(S, t, g = .2, f = [98, 82], d = .045) { const a = S.gain(0, S.gain(ROOM, S.mix)), o = S.c.createOscillator(); o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + d); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .004); a.gain.setValueAtTime(g, t + d * .4); a.gain.linearRampToValueAtTime(0, t + d); o.connect(a); o.start(t); o.stop(t + d + .02); }
  // Rolling echo: a roar whose strength wanders like thunder.
  function thunder(S, b, t, { d = 1.4, g = .3, f = [900, 240] } = {}) {
    const s = S.c.createBufferSource(), a = S.gain(0, b.sum), l = S.filt('lowpass', f[0], -3, a), n = 30, k = new Float32Array(n); s.buffer = S.nb; s.loop = true; s.connect(l); l.frequency.setValueAtTime(f[0], t); l.frequency.exponentialRampToValueAtTime(f[1], t + d);
    let w = 1; for (let i = 0; i < n; i++) { const x = i / (n - 1), cut = f[0] * Math.pow(f[1] / f[0], x); w += (any(.3, 1.4) - w) * .55; k[i] = g * w * Math.sqrt(9000 / cut) * Math.pow(1 - x, 2.2) * Math.min(1, i / 2); } a.gain.setValueCurveAtTime(k, t, d); s.start(t, Math.random()); s.stop(t + d + .02);
  }
  const slap = (S, b, t, g, f = 2200) => { gas(S, b.sum, t, { d: .2, g, f: [f, f * .45, 300], ft: .04, a: .006 }); boom(S, b, t, { f: [200, 160, 144], d: .08, g: g * .8, hold: .01 }); }; // one bounce off a wall
  const knock = (S, b, t, f, g, d = .06, q = 7) => S.noise(t, d, g * 5, 'bandpass', f, f * .94, q, { to: b.sum }); // wood and iron, too short to ring

  /* ---------- the guns ---------- */
  const GUNS = [
    { id: 'field', name: 'Field Gun', note: 'Tight, Punchy and Quick to Clear', secs: 1, make(S, v) {
      const b = barrel(S, { hall: .16 }); crack(S, b, 0, 1.15); boom(S, b, 0, { f: [285 * v, 168 * v, 142 * v], d: .15 }); gas(S, b.sum, 0, { d: .28, g: .8, f: [5000, 1500, 480], ft: .055 }); gas(S, b.sum, 0, { d: .3, g: .95, f: [900, 540, 270], ft: .07, a: .002 }); thunder(S, b, .06, { d: .65, g: .12, f: [1100, 320] });
    } },
    { id: 'bombard', name: 'Siege Bombard', note: 'A Slow, Heavy Boom With a Long Roar', secs: 2.2, make(S, v) {
      const b = barrel(S, { drive: 2.1, cut: 104, top: 5200, hall: .32 }); shove(S, 0, .28); crack(S, b, 0, .85, [6000, 1700], .06); boom(S, b, 0, { f: [238 * v, 150 * v, 128 * v], d: .3, g: 1.1, hold: .04 }); gas(S, b.sum, 0, { d: .55, g: .76, f: [3400, 1150, 380], ft: .1 }); gas(S, b.sum, 0, { d: .75, g: 1.15, f: [720, 440, 230], ft: .13, a: .003 }); slap(S, b, .18, .24, 1500); slap(S, b, .35, .14, 1100); knock(S, b, .2, 300 * v, .3); thunder(S, b, .1, { d: 1.9, g: .27, f: [900, 220] });
    } },
    { id: 'thunder', name: 'Castle Thunder', note: 'A Hard Crack That Rolls Off the Walls', secs: 2.7, make(S, v) {
      const b = barrel(S, { top: 7000, hall: .4 }); shove(S, 0, .18); crack(S, b, 0, 1.5, [9000, 2600], .055); boom(S, b, 0, { f: [280 * v, 162 * v, 136 * v], d: .18 }); gas(S, b.sum, 0, { d: .36, g: .9, f: [5600, 1700, 500], ft: .065 }); gas(S, b.sum, 0, { d: .42, g: 1, f: [920, 520, 240], ft: .08, a: .002 }); [[.12, .42], [.215, .34], [.34, .26], [.51, .19], [.74, .13]].forEach(([t, g], i) => slap(S, b, t * any(.94, 1.06), g, 2800 - i * 380)); thunder(S, b, .13, { d: 2.4, g: .27, f: [1300, 250] });
    } },
    { id: 'mortar', name: 'Iron Mortar', note: 'A Deep, Hollow Thoomp, Hardly Any Crack', secs: 1.6, make(S, v) {
      const b = barrel(S, { top: 4000, hall: .22 }); shove(S, 0, .24); crack(S, b, 0, .5, [3600, 1100], .05); S.noise(0, .5, 7, 'bandpass', 188 * v, 174 * v, 3.6, { to: b.sum, a: .003 }); S.noise(0, .38, 8, 'bandpass', 350 * v, 322 * v, 3.4, { to: b.sum, a: .003 }); S.noise(0, .28, 5, 'bandpass', 540 * v, 500 * v, 3.4, { to: b.sum, a: .003 }); boom(S, b, 0, { f: [226 * v, 168 * v, 146 * v], d: .24, g: 1, hold: .04 }); gas(S, b.sum, .005, { d: .42, g: .6, f: [1900, 850, 320], ft: .1, a: .012 }); thunder(S, b, .1, { d: 1.25, g: .17, f: [800, 240] });
    } },
    { id: 'grid', name: 'Grid Cannon', note: 'A Real Cannon With a Low Synth Growl', secs: 1.7, make(S, v) {
      const b = barrel(S, { drive: 2, top: 6000, hall: .25 }); shove(S, 0, .18); crack(S, b, 0, 1.05); boom(S, b, 0, { f: [280 * v, 164 * v, 138 * v], d: .17 }); gas(S, b.sum, 0, { d: .34, g: .74, f: [4600, 1400, 450], ft: .06 }); gas(S, b.sum, 0, { d: .38, g: .85, f: [860, 500, 250], ft: .07, a: .002 });
      const a = S.gain(0, b.hot), l = S.filt('lowpass', 2000, 1, a); l.frequency.setValueAtTime(2000, 0); l.frequency.exponentialRampToValueAtTime(260, .42); a.gain.setValueAtTime(0, 0); a.gain.linearRampToValueAtTime(.15, .006); a.gain.setValueAtTime(.15, .1); a.gain.setTargetAtTime(0, .1, .13); for (const m of [50, 57, 62]) for (const d of [-13, 0, 12]) S.osc('sawtooth', hz(m), 0, .9, l, d); thunder(S, b, .1, { d: 1.3, g: .2, f: [1000, 260] });
    } },
    { id: 'broadside', name: 'Broadside', note: 'A Blast, Then the Gun Slams Back', secs: 1.9, make(S, v) {
      const b = barrel(S, { drive: 1.9, hall: .28 }); shove(S, 0, .18); crack(S, b, 0, 1.2); boom(S, b, 0, { f: [282 * v, 164 * v, 140 * v], d: .17 }); gas(S, b.sum, 0, { d: .36, g: .82, f: [5000, 1450, 460], ft: .06 }); gas(S, b.sum, 0, { d: .4, g: .95, f: [880, 510, 250], ft: .075, a: .002 }); boom(S, b, .135, { f: [212, 160, 142], d: .1, g: .6, hold: .012 }); for (const [f, g] of [[310, .6], [470, .5], [690, .34], [1150, .16]]) knock(S, b, .135, f * v, g, .09, 7); for (let i = 0; i < 8; i++) knock(S, b, .2 + i * any(.03, .05), any(420, 1500), any(.08, .2), .03, 5); slap(S, b, .27, .17, 1500); thunder(S, b, .13, { d: 1.45, g: .21, f: [1050, 260] });
    } }
  ];
  // A shell landing: a dull crump and some falling stone, in place of the old bell and chimes.
  const LANDING = { id: 'landing', secs: 1, make(S, v) { const b = barrel(S, { cut: 116, top: 5200, hall: .2 }); crack(S, b, 0, .55, [5200, 1600], .035); boom(S, b, 0, { f: [244 * v, 172 * v, 150 * v], d: .1, g: .8, hold: .012 }); gas(S, b.sum, 0, { d: .25, g: .62, f: [3400, 1100, 420], ft: .05 }); gas(S, b.sum, 0, { d: .24, g: .75, f: [820, 500, 300], ft: .06, a: .002 }); for (let i = 0; i < 11; i++) knock(S, b, .05 + Math.pow(Math.random(), 1.5) * .42, any(260, 1100), any(.08, .3), any(.03, .07), 2.5); thunder(S, b, .05, { d: .5, g: .1, f: [900, 300] }); } };

  // The same field gun from across the water: the air has eaten the crack, and the echo arrives with the shot.
  const DISTANT = { id: 'distant', secs: 1.7, make(S, v) { const b = barrel(S, { drive: 1.6, cut: 112, top: 1500, hall: .8 }); boom(S, b, 0, { f: [235 * v, 166 * v, 146 * v], d: .17, g: .8, hold: .03 }); gas(S, b.sum, 0, { d: .36, g: .75, f: [1700, 800, 300], ft: .08, a: .006 }); gas(S, b.sum, 0, { d: .36, g: .8, f: [620, 420, 250], ft: .08, a: .006 }); slap(S, b, .15, .2, 900); slap(S, b, .29, .11, 700); thunder(S, b, .1, { d: 1.2, g: .18, f: [700, 240] }); } };

  /* ---------- explosions ---------- */
  // Falling stone, scattered left and right.
  const stones = (S, b, t, n, d, g) => { for (let i = 0; i < n; i++) { const x = Math.pow(Math.random(), 1.6), f = any(210, 1250); S.noise(t + x * d, any(.03, .11), 5 * g * any(.25, 1) * (1 - x * .7), 'bandpass', f, f * .85, any(1.6, 3.4), { to: b.sum, pan: any(-.7, .7) }); } };
  // An enemy shell bursting on your walls. It happens about once a second, so it has to leave the bass synth alone too.
  const BURST = { id: 'burst', secs: 1.8, make(S, v) { const b = barrel(S, { drive: 2, cut: 106, top: 5400, hall: .34 }); shove(S, 0, .24); crack(S, b, 0, .8, [6000, 1800], .05); boom(S, b, 0, { f: [252 * v, 152 * v, 130 * v], d: .24, hold: .034 }); gas(S, b.sum, 0, { d: .5, g: .8, f: [3900, 1200, 380], ft: .09 }); gas(S, b.sum, 0, { d: .62, g: 1.05, f: [760, 450, 235], ft: .11, a: .002 }); stones(S, b, .09, 20, .95, .26); thunder(S, b, .1, { d: 1.5, g: .2, f: [850, 230] }); } };
  // A ship or a tower going up: a blast, a second on its heels, then a long roar with a lot of stone coming down.
  const RUIN = { id: 'ruin', secs: 2.9, make(S, v) { const b = barrel(S, { drive: 2.2, cut: 102, top: 6000, hall: .42 }); shove(S, 0, .42, [98, 72], .08); crack(S, b, 0, 1.15, [7600, 2200], .06); boom(S, b, 0, { f: [246 * v, 148 * v, 126 * v], d: .32, g: 1.15, hold: .05 }); gas(S, b.sum, 0, { d: .75, g: .95, f: [4600, 1300, 360], ft: .12 }); gas(S, b.sum, 0, { d: .95, g: 1.25, f: [760, 440, 225], ft: .15, a: .003 }); boom(S, b, .14, { f: [226, 158, 136], d: .2, g: .8, hold: .03 }); gas(S, b.sum, .14, { d: .5, g: .7, f: [3000, 1000, 340], ft: .09, a: .004 }); stones(S, b, .2, 36, 1.9, .34); thunder(S, b, .15, { d: 2.6, g: .36, f: [1000, 220] }); } };

  // The castle gate going up: the bar comes off, four hauls on the chain over grinding stone, then it locks at the top. js/gate.js moves at the same times. Dull iron and wood, nothing that rings.
  const GATE = { id: 'gate', secs: 3.2, loud: 2.2, make(S, v) {
    const b = barrel(S, { drive: 1.5, cut: 106, top: 3400, hall: .5 }); boom(S, b, 0, { f: [205, 158, 138], d: .12, g: .6 }); gas(S, b.sum, 0, { d: .2, g: .35, f: [1500, 650, 300], ft: .05, a: .003 });
    for (const t of [.06, .46, .86, 1.26]) { gas(S, b.sum, t, { d: .42, g: .5, f: [520, 380, 250], ft: .26, a: .05, rough: .8 }); for (let k = 0; k < 5; k++) knock(S, b, t + k * .062, any(330, 760), .2 + k * .03, .04, 3); boom(S, b, t + .33, { f: [178, 146, 132], d: .07, g: .42, hold: .008 }); }
    boom(S, b, 1.78, { f: [225, 160, 136], d: .2, hold: .02 }); gas(S, b.sum, 1.78, { d: .3, g: .6, f: [2200, 800, 320], ft: .06 }); for (const f of [260, 390, 610]) knock(S, b, 1.78, f, .4, .09, 4); thunder(S, b, 1.82, { d: 1.2, g: .14, f: [700, 240] });
  } };

  /* ---------- levels ---------- */
  // Set by measurement against the battle music. fire: one shot sits just above the music. land: a shell landing stays under the shot that sent it.
  // far: the enemy's guns sit behind yours. burst: an enemy shell landing (size .8) is just under one of your shots, and a small ship going down (size 1.2) just over. ruin: the big ones.
  // crowd: how the samples page tapers its volley, shot by shot.
  const MIX = { fire: .85, land: .45, far: .42, burst: s => .3 + s * .55, ruin: 1.4, crowd: .78 };
  // The same taper for real play: each shot is quieter the more has just been fired, so a volley builds up without burying the music, and recovers in half a second.
  const heat = {}; function taper(k, keep = .66) { const n = performance.now(), h = heat[k] || (heat[k] = { v: 0, t: 0 }); h.v = h.v * Math.exp((h.t - n) / 250) + 1; h.t = n; return Math.pow(keep, h.v - 1); }
  function filter(x, sr, shelf, f, q, db = 0) { // one standard filter section
    const w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, db / 40), r = 2 * Math.sqrt(A) * al, B = shelf ? [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r)] : [(1 + c) / 2, -(1 + c), (1 + c) / 2], D = shelf ? [A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r] : [1 + al, -2 * c, 1 - al];
    const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], o = (B[0] * v + B[1] * x1 + B[2] * x2 - D[1] * y1 - D[2] * y2) / D[0]; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; } return y;
  }
  // How loud it sounds: ear-weighted level (the broadcast standard's curve) over a sliding window. Returns the loudest window.
  function loudness(b, win = .2, secs = 99) {
    const sr = b.sampleRate, L = [0, 1].map(c => filter(filter(b.getChannelData(Math.min(c, b.numberOfChannels - 1)).subarray(0, Math.ceil(sr * secs)), sr, true, 1682, .707, 4), sr, false, 38, .5)), W = Math.floor(sr * win), H = Math.floor(W / 8), P = []; for (let i = 0; i < L[0].length; i += H) { let e = 0; for (let k = i; k < Math.min(i + H, L[0].length); k++) e += L[0][k] ** 2 + L[1][k] ** 2; P.push(e); } let best = 0; for (let i = 0; i < P.length; i++) { let e = 0; for (let k = i; k < Math.min(i + 8, P.length); k++) e += P[k]; if (e > best) best = e; } return Math.sqrt(best / (2 * W));
  }
  function level(b, target, secs = .7) { const k = target / (loudness(b, .2, secs) + 1e-9); /* the loudest moment is nearly always at the start */ for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { const x = d[i] * k, a = Math.abs(x); d[i] = a < .8 ? x : Math.sign(x) * (.8 + .18 * Math.tanh((a - .8) / .18)); } } return b; }
  // Several takes of each, never quite the same twice.
  async function takes(gun, n = 3, target = .24) { await makeHall(SR, 2, .6); const out = []; for (let i = 0; i < n; i++) { await slice(); const S = new Studio(gun.secs, { sr: SR, clean: true, hall: 2, bright: .6, bpm: 120 }); gun.make(S, .96 + .04 * i + any(-.012, .012)); const b = await S.c.startRendering(); await slice(); out.push(level(b, target, gun.loud)); } return out; }
  return { GUNS, LANDING, DISTANT, BURST, RUIN, GATE, MIX, gun: id => GUNS.find(g => g.id === id), taper, takes, level, loudness, filter };
})();
