'use strict';
/* Lightkeep synth studio: instruments that play into an OfflineAudioContext, so every cue is a finished, mixed recording
   (unison saws, formant choir, pipe organ, taiko, hall reverb, side-chain) that costs almost nothing at play time. */

/* Recording the music is heavy work, so it is cut into slices of a few milliseconds with a drawn frame between them.
   Call "await slice()" before a piece of work, and "if (late()) await slice()" inside a long one. */
const SLICE = { ms: 10, end: 0, line: Promise.resolve(), stalled: false };
const nextFrame = () => new Promise(r => {
  if (document.hidden || SLICE.stalled) { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); return; } // nothing is being drawn, so just let events through
  const t = setTimeout(() => { SLICE.stalled = true; r(); }, 90); requestAnimationFrame(() => { SLICE.stalled = false; clearTimeout(t); setTimeout(r); });
});
const late = () => performance.now() > SLICE.end;
const slice = () => SLICE.line = SLICE.line.then(() => late() ? nextFrame().then(() => { SLICE.end = performance.now() + SLICE.ms; }) : undefined);
// Phones and small computers record at a lower rate: a quarter less work and memory, and no difference on their speakers.
const RATE = (navigator.deviceMemory || (matchMedia('(pointer: coarse)').matches ? 4 : 8)) <= 4 ? 24000 : 32000;

const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const arr = v => Array.isArray(v) ? v : [v];

const shaperCurve = k => { const c = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; };
const CURVE = { soft: shaperCurve(1.4), warm: shaperCurve(2.6), hard: shaperCurve(7), fuzz: (() => { const c = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; c[i] = .8 * Math.tanh(x * 5) + .2 * Math.sin(x * 9); } return c; })() };

const noiseCache = {};
function noiseData(sr) { if (noiseCache[sr]) return noiseCache[sr]; const d = new Float32Array(sr * 2); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return noiseCache[sr] = d; }
const irCache = {};
async function makeHall(sr, secs = 3, bright = .55) { // a stone hall: early slaps off the walls, then a darkening tail
  const key = sr + '_' + secs + '_' + bright; if (irCache[key]) return; const n = Math.floor(sr * secs), out = [];
  for (let ch = 0; ch < 2; ch++) {
    const d = new Float32Array(n); let lp = 0;
    for (let i = 0; i < n; i++) { if (i % 4096 === 0 && late()) await slice(); const t = i / n, k = bright * Math.pow(1 - t, 2.2) + .03; lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * Math.exp(-t * 6.2) * Math.min(1, i / (sr * .012)) * (1 + (1 - k)); }
    for (let e = 0; e < 9; e++) { const p = Math.floor(sr * (.011 + e * .0093 + Math.random() * .006)); if (p < n) d[p] += (Math.random() < .5 ? -1 : 1) * .5 * Math.pow(.76, e); } out.push(d);
  } irCache[key] = out;
}
const BUSES = ['duck', 'growl', 'warm', 'drum', 'hall', 'echo', 'mix'];
class Studio {
  constructor(secs, { sr = RATE, bpm = 120, hall = 3, bright = .55, echo = .75, clean = false, stems = false } = {}) {
    const c = this.c = new OfflineAudioContext(stems ? BUSES.length * 2 : 2, Math.ceil(secs * sr), sr); this.sr = sr; this.secs = secs; this.b = 60 / bpm; this.s = this.b / 4; this.bar = this.b * 4;
    const nb = this.nb = c.createBuffer(1, sr * 2, sr); nb.copyToChannel(noiseData(sr), 0);
    if (stems) { // dry pass: every bus goes to its own pair of channels, effects come later
      const m = c.createChannelMerger(BUSES.length * 2); m.connect(c.destination); BUSES.forEach((k, i) => { const g = this[k] = this.gain(1); g.channelCount = 2; g.channelCountMode = 'explicit'; const s = c.createChannelSplitter(2); g.connect(s); s.connect(m, 0, i * 2); s.connect(m, 1, i * 2 + 1); }); this.stems = true; return;
    }
    const out = c.createWaveShaper(); out.curve = CURVE.soft; out.connect(c.destination);
    const glue = c.createDynamicsCompressor(); glue.threshold.value = -15; glue.ratio.value = 2; glue.attack.value = .02; glue.release.value = .16; glue.knee.value = 14; this.level = this.gain(1, out);
    // master tone: tame the sub, open the top
    const eq = [['highpass', 30, .7, 0], ['lowshelf', 85, .7, -5], ['peaking', 320, .8, -1.5], ['peaking', 2300, .7, 2.5], ['highshelf', 4200, .7, 7]].reduce((n, [ty, f, q, g]) => { const b = this.filt(ty, f, q); b.gain.value = g; n.connect(b); return b; }, glue); eq.connect(this.level);
    this.mix = this.gain(clean ? .9 : .62, clean ? out : glue);
    const v = c.createConvolver(), ir = irCache[sr + '_' + hall + '_' + bright], ib = c.createBuffer(2, ir[0].length, sr); ib.copyToChannel(ir[0], 0); ib.copyToChannel(ir[1], 1); v.buffer = ib;
    const hp = this.filt('highpass', 170, .5); this.hall = c.createDelay(.1); this.hall.delayTime.value = .018; this.hall.connect(hp); hp.connect(v); v.connect(this.gain(.5, this.mix));
    // stereo ping-pong echo, darkening on each repeat
    this.echo = this.gain(1); const L = c.createDelay(2), R = c.createDelay(2), t = this.b * echo, mg = c.createChannelMerger(2), lp = this.filt('lowpass', 3200, .4), fb = this.gain(.46); L.delayTime.value = R.delayTime.value = t; this.echo.connect(L); L.connect(R); R.connect(lp); lp.connect(fb); fb.connect(L); L.connect(mg, 0, 0); R.connect(mg, 0, 1); mg.connect(this.gain(.55, this.mix)); mg.connect(this.gain(.18, this.hall));
    this.duck = this.gain(1, this.mix);
    this.drum = c.createWaveShaper(); this.drum.curve = CURVE.warm; this.drum.connect(this.gain(.8, this.mix));
    this.growl = this.gain(1.3); const ds = c.createWaveShaper(); ds.curve = CURVE.fuzz; ds.oversample = '2x'; const dl = this.filt('lowpass', 7000, .5), dh = this.filt('highpass', 70, .5); this.growl.connect(ds); ds.connect(dl); dl.connect(dh); dh.connect(this.gain(.5, this.duck));
    this.warm = this.gain(1); const ws = c.createWaveShaper(); ws.curve = CURVE.warm; this.warm.connect(ws); ws.connect(this.duck);
  }
  gain(v, to) { const g = this.c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  filt(type, f, q = .7, to) { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; }
  pan(p, to) { const n = this.c.createStereoPanner(); n.pan.value = p; if (to) n.connect(to); return n; }
  osc(type, f, t0, t1, to, det = 0) { const o = this.c.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(Math.max(0, t0 - Math.random() * .03)); o.stop(Math.max(.01, t1)); return o; }
  env(p, t, a, d, r, g, dec = 0, sus = 1) { p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); if (dec) { p.setTargetAtTime(g * sus, t + a, dec / 3); } if (!dec) p.setValueAtTime(g, Math.max(t + a, t + d)); p.setTargetAtTime(0, Math.max(t + a, t + d), r / 4); }
  sidechain(t, depth = .5, rel = .26) { if (this.stems) return; const p = this.duck.gain; p.setValueAtTime(1 - depth, t); p.linearRampToValueAtTime(1, t + rel); }
  send(node, o) { if (o.hall) node.connect(this.gain(o.hall, this.hall)); if (o.echo) node.connect(this.gain(o.echo, this.echo)); }

  // Unison synth voice; m may be a chord. f = [start, peak, settle] filter path.
  syn(t, d, m, { g = .1, type = 'sawtooth', v = 5, det = 13, wide = .75, a = .008, dec = 0, sus = 1, r = .14, f = [600, 2600, 1200], ft = .03, fd = .35, q = .9, to, hall = 0, echo = 0, vib = 0, steep = false, pan = 0 } = {}) {
    const end = t + d + r * 1.6 + .02, amp = this.gain(0, pan ? this.pan(pan, this.duck) : (typeof to === 'string' ? this[to] : to) || this.duck), lp = this.filt('lowpass', f[0], q, amp); let into = lp; if (steep) into = this.filt('lowpass', f[0], .6, lp);
    for (const x of steep ? [lp, into] : [lp]) { x.frequency.setValueAtTime(f[0], t); x.frequency.exponentialRampToValueAtTime(f[1], t + ft); if (f[2]) x.frequency.exponentialRampToValueAtTime(f[2], t + ft + fd); }
    this.env(amp.gain, t, a, d, r, g / Math.sqrt(arr(m).length * v / 3), dec, sus); this.send(amp, { hall, echo });
    wide = Math.min(1, wide * 1.3); const L = this.pan(-wide, into), R = this.pan(wide, into), M = this.pan(0, into); let lfo; if (vib) { lfo = this.gain(vib); this.osc('sine', 5.3, t, end, lfo); }
    for (const n of arr(m)) for (let i = 0; i < v; i++) { const k = v > 1 ? i / (v - 1) * 2 - 1 : 0, o = this.osc(type, hz(n), t, end, i % 3 === 0 ? L : i % 3 === 1 ? R : M, k * det + (Math.random() - .5) * 3); if (lfo) lfo.connect(o.detune); }
    return amp;
  }
  pad(t, d, ch, o = {}) { return this.syn(t, d, ch, { v: 5, det: 16, a: .7, r: 1.4, f: [280, 900, 420], ft: d * .5, fd: d * .5, hall: .5, g: .13, ...o }); }
  brass(t, d, m, { g = .2, bright = 1900, ...o } = {}) { return this.syn(t, d, m, { v: 6, det: 9, wide: .5, a: .045, r: .22, f: [260, bright, bright * .55], ft: Math.min(.16, d * .4), fd: .5, q: .8, to: 'warm', hall: .42, vib: d > .7 ? 5 : 0, g, ...o }); }
  braam(t, d, m, g = .5) { for (const [n, k] of [[m, 1], [m + 7, .5], [m + 12, .7]]) this.syn(t, d, n, { v: 7, det: 22, wide: .9, a: .03, r: .9, f: [90, 1500, 160], ft: .12, fd: d, q: 1.6, to: 'growl', hall: .5, g: g * k }); this.tone(t, d + .5, hz(m - 12), hz(m - 12), g * .7, 'sine'); }
  strings(t, d, m, o = {}) { return this.syn(t, d, m, { v: 4, det: 15, wide: .7, a: .006, r: .09, f: [900, 3600, 1300], ft: .012, fd: .12, q: .6, hall: .3, g: .09, ...o }); }
  arp(t, m, cut, o = {}) { return this.syn(t, .05, m, { v: 3, det: 8, wide: .6, a: .002, dec: .16, sus: .12, r: .12, f: [cut * 1.6, cut * 1.7, Math.max(120, cut * .3)], ft: .002, fd: .13, q: 6, echo: .32, hall: .1, g: .11, pan: Math.sin(t * 5.1 + m) * .8, ...o }); }
  bass(t, d, m, { g = .5, cut = 900, drive = 1, q = 5 } = {}) { // sub + snarling mid through the shaper
    const f = hz(m), end = t + d + .12, amp = this.gain(0), a2 = this.gain(0, this.duck), lp = this.filt('lowpass', cut, q, amp), lp2 = this.filt('lowpass', cut, .6, lp); amp.connect(this.gain(drive, this.growl)); amp.connect(this.gain(.3, this.duck));
    for (const x of [lp, lp2]) { x.frequency.setValueAtTime(cut, t); x.frequency.exponentialRampToValueAtTime(Math.max(90, cut * .22), t + Math.min(.32, d + .06)); } this.env(amp.gain, t, .004, d, .07, g * .5); this.env(a2.gain, t, .006, d, .07, g * .42);
    this.osc('sawtooth', f, t, end, lp2, -6); this.osc('sawtooth', f, t, end, lp2, 7); this.osc('square', f, t, end, this.gain(.6, lp2)); this.osc('sine', f, t, end, a2);
  }
  choir(t, d, ch, { g = .12, vowel = 'ah', a = .35, r = .8, hall = .7 } = {}) {
    const F = { ah: [[640, 7, 1], [1080, 9, .7], [2620, 11, .32], [3400, 12, .18]], oh: [[430, 7, 1], [820, 9, .55], [2500, 11, .14]], oo: [[330, 6, 1], [760, 9, .3], [2300, 11, .07]] }[vowel];
    const amp = this.gain(0, this.duck), end = t + d + r * 1.5; this.send(amp, { hall }); this.env(amp.gain, t, a, d, r, g * 2.4 / Math.sqrt(arr(ch).length)); const src = this.gain(1), lfo = this.gain(16); this.osc('sine', 5.1, t, end, lfo); for (const [f, q, k] of F) { const b = this.filt('bandpass', f, q, this.gain(k * 1.5, amp)); src.connect(b); } src.connect(this.filt('lowpass', 500, .5, this.gain(.12, amp)));
    const L = this.pan(-.7, src), R = this.pan(.7, src); for (const n of arr(ch)) for (let i = 0; i < 4; i++) { const o = this.osc('sawtooth', hz(n), t, end, i % 2 ? L : R, (i - 1.5) * 9 + (Math.random() - .5) * 5); lfo.connect(o.detune); }
  }
  organ(t, d, ch, { g = .14, hall = .55, a = .03, r = .22 } = {}) {
    if (!this.pw) { const h = [0, 1, .85, .55, .6, .12, .32, .06, .42, 0, .1, 0, .16, 0, 0, 0, .14]; this.pw = this.c.createPeriodicWave(new Float32Array(h.length), new Float32Array(h)); }
    const amp = this.gain(0, this.duck), end = t + d + r * 1.6; this.send(amp, { hall }); this.env(amp.gain, t, a, d, r, g / Math.sqrt(arr(ch).length)); const L = this.pan(-.5, amp), R = this.pan(.5, amp); for (const n of arr(ch)) { this.osc(this.pw, hz(n), t, end, L, -3); this.osc(this.pw, hz(n), t, end, R, 4); }
  }
  bell(t, m, g = .2, dec = 3.5, o = {}) { const f = hz(m), out = this.gain(1, this.duck); this.send(out, { hall: .6, ...o }); for (const [r, k, dd] of [[.5, .5, 1], [1, 1, .9], [1.19, .45, .6], [1.5, .35, .5], [2, .5, .45], [2.51, .25, .3], [3.01, .2, .25], [4.1, .15, .16], [5.4, .1, .1]]) { const a = this.gain(0, out); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g * k * .5, t + .003); a.gain.exponentialRampToValueAtTime(.0002, t + dec * dd); this.osc('sine', f * r, t, t + dec * dd, a); } }
  // Singing mono lead with portamento and late vibrato. notes: [beat, beats, midi]
  lead(t0, notes, { g = .13, glide = .07, cut = 3200, oct = 0, hall = .3, echo = .3 } = {}) {
    const tA = t0 + notes[0][0] * this.b, l = notes[notes.length - 1], tE = t0 + (l[0] + l[1]) * this.b + .4, amp = this.gain(0, this.warm), lp = this.filt('lowpass', cut, 1.4, amp); this.send(amp, { hall, echo }); const O = [['sawtooth', -7], ['sawtooth', 6], ['square', 0]].map(([w, d]) => this.osc(w, hz(notes[0][2] + oct), tA, tE, lp, d)); const lfo = this.gain(0); this.osc('sine', 5.6, tA, tE, lfo); O.forEach(o => lfo.connect(o.detune));
    for (const [bt, d, m] of notes) { const t = t0 + bt * this.b, e = t + d * this.b; O.forEach(o => { o.frequency.setTargetAtTime(hz(m + oct), Math.max(tA, t), glide / 3); }); amp.gain.setTargetAtTime(g, t, .015); amp.gain.setTargetAtTime(g * .72, t + .12, .15); amp.gain.setTargetAtTime(0, e - .05, .035); lfo.gain.setTargetAtTime(0, t, .02); if (d > .8) lfo.gain.setTargetAtTime(17, t + .3, .2); lp.frequency.setTargetAtTime(cut, t, .02); lp.frequency.setTargetAtTime(cut * .55, t + .1, .3); }
  }
  tone(t, d, f0, f1, g, type = 'sine', to, a = .004) { const amp = this.gain(0, to || this.duck); amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(g, t + a); amp.gain.exponentialRampToValueAtTime(.0003, t + d); const o = this.osc(type, f0, t, t + d, amp); o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + d * .8); return amp; }
  noise(t, d, g, type, f0, f1, q = .8, { to, a = .002, hall = 0, pan = 0, echo = 0 } = {}) { const s = this.c.createBufferSource(); s.buffer = this.nb; s.loop = true; const amp = this.gain(0, pan ? this.pan(pan, to || this.drum) : to || this.drum), b = this.filt(type, f0, q, amp); s.connect(b); b.frequency.setValueAtTime(f0, t); if (f1 !== f0) b.frequency.exponentialRampToValueAtTime(f1, t + d); amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(g, t + a); amp.gain.exponentialRampToValueAtTime(.0003, t + d); this.send(amp, { hall, echo }); s.start(t, Math.random() * 1.9); s.stop(t + d + .02); return amp; }

  /* drums */
  kick(t, g = 1, depth = .5) { const a = this.gain(0, this.drum), o = this.osc('sine', 48, t, t + .45, a); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(58, t + .055); o.frequency.exponentialRampToValueAtTime(43, t + .3); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g * .82, t + .002); a.gain.setTargetAtTime(0, t + .07, .07); this.noise(t, .014, g * .7, 'highpass', 2500, 2500); this.noise(t, .05, g * .3, 'bandpass', 420, 160, 1); if (depth) this.sidechain(t, depth); }
  taiko(t, g = .8, f = 74) { const a = this.gain(0, this.drum), o = this.osc('sine', f, t, t + 1.2, a); this.send(a, { hall: .4 }); o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + .07); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .003); a.gain.exponentialRampToValueAtTime(.0004, t + 1); this.noise(t, .12, g * .6, 'lowpass', 900, 200, .7, { hall: .35 }); this.noise(t, .03, g * .22, 'bandpass', 2600, 1800, 1.2); }
  snare(t, g = .5, gate = .22) { this.noise(t, gate, g, 'bandpass', 1900, 1300, .5, { hall: .3 }); this.noise(t, gate * .6, g * .6, 'highpass', 5200, 4200, .5); this.tone(t, .13, 230, 165, g * .7, 'triangle', this.drum); }
  clap(t, g = .4) { for (const [o, k] of [[0, .6], [.011, .7], [.023, 1]]) this.noise(t + o, o === .023 ? .19 : .02, g * k, 'bandpass', 1350, 1150, 1.1, { hall: .3 }); }
  hat(t, g = .1, open = 0, pan = .2) { this.noise(t, open ? .26 : .038, g, 'highpass', 8200, 7600, .8, { pan }); }
  rim(t, g = .2, pan = -.3) { this.tone(t, .05, 1720, 1650, g * .5, 'triangle', this.pan(pan, this.drum)); this.noise(t, .018, g, 'bandpass', 3100, 2900, 3, { pan, hall: .15 }); }
  tom(t, f, g = .5, pan = 0) { const a = this.gain(0, this.pan(pan, this.drum)), o = this.osc('sine', f, t, t + .5, a); this.send(a, { hall: .25 }); o.frequency.setValueAtTime(f * 1.7, t); o.frequency.exponentialRampToValueAtTime(f, t + .06); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .002); a.gain.exponentialRampToValueAtTime(.0004, t + .42); this.noise(t, .05, g * .3, 'bandpass', 900, 500, .8, { pan }); }
  crash(t, g = .3, d = 2.2) { this.noise(t, d, g, 'highpass', 5200, 3600, .4, { hall: .4 }); this.noise(t, d * .5, g * .5, 'bandpass', 6400, 4800, 2, { pan: .4 }); }
  swell(t, d, g = .25) { const s = this.c.createBufferSource(); s.buffer = this.nb; s.loop = true; const a = this.gain(0, this.mix), f = this.filt('bandpass', 900, .5, a); s.connect(f); f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(8000, t + d); a.gain.setValueAtTime(.0004, t); a.gain.exponentialRampToValueAtTime(g, t + d * .97); a.gain.linearRampToValueAtTime(0, t + d); this.send(a, { hall: .3 }); s.start(t); s.stop(t + d + .02); }
  riser(t, d, m, g = .12) { this.swell(t, d, g * 1.6); const amp = this.gain(0, this.duck), lp = this.filt('lowpass', 300, 3, amp); this.send(amp, { hall: .4 }); lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(6500, t + d); amp.gain.setValueAtTime(.0004, t); amp.gain.exponentialRampToValueAtTime(g, t + d * .97); amp.gain.linearRampToValueAtTime(0, t + d); for (const k of [-14, 0, 13]) { const o = this.osc('sawtooth', hz(m), t, t + d, lp, k); o.frequency.setValueAtTime(hz(m), t); o.frequency.exponentialRampToValueAtTime(hz(m + 12), t + d); } }
  async render(rms, loop) { return finish(await this.c.startRendering(), this.sr, rms, loop); }
}
// Needs its hall made first: await makeHall(sr, hall, bright).
// Level a recording and fold the tail past the loop point back on to the start, so loops have no seam.
async function finish(b, sr, rms, loop) {
  const n = loop ? Math.floor(loop * sr) : b.length;
  await slice(); if (loop) { const o = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: sr }); for (let c = 0; c < 2; c++) { if (late()) await slice(); const s = b.getChannelData(c), d = o.getChannelData(c); d.set(s.subarray(0, n)); for (let i = n; i < s.length; i++) d[i - n] += s[i]; } b = o; }
  let e = 0, pk = 0; const L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < n; i++) { if (i % 16384 === 0 && late()) await slice(); const l = L[i], r = R[i]; e += l * l + r * r; const m = Math.max(l < 0 ? -l : l, r < 0 ? -r : r); if (m > pk) pk = m; }
  const k = rms ? rms / Math.sqrt(e / (2 * n) + 1e-9) : .9 / (pk + 1e-9); for (const d of [L, R]) for (let i = 0; i < n; i++) { if (i % 16384 === 0 && late()) await slice(); const x = d[i] * k, a = x < 0 ? -x : x; d[i] = a < .7 ? x : (x < 0 ? -1 : 1) * (.7 + .28 * Math.tanh((a - .7) / .28)); } return b;
}

// A Session has the same instruments as a Studio, but only writes down who plays what, when. render() then records
// bar-sized groups of notes in parallel to seven dry stems and mixes them through one set of effects.
class Session {
  constructor(len, tail, q) { this.q = q; this.total = len + tail; this.b = 60 / q.bpm; this.s = this.b / 4; this.bar = this.b * 4; this.ev = []; this.sc = []; for (const k of BUSES) this[k] = k; }
  async render(rms, loop, lanes = clamp((navigator.hardwareConcurrency || 4) >> 1, 2, 12)) {
    const { sr = RATE } = this.q, G = new Map(), cell = this.bar > 2 ? this.bar / 2 : this.bar; for (const e of this.ev) { const i = Math.floor(e.t / cell + 1e-6), k = e.solo ? 'lead' + G.size : i + (e.end - e.t > 1 ? 'long' : 'short'); let g = G.get(k); if (!g) G.set(k, g = { t0: Math.max(0, (e.solo ? e.t : i * cell) - .04), end: 0, ev: [] }); g.ev.push(e); g.end = Math.max(g.end, e.end); }
    const n = Math.ceil(this.total * sr), stems = [], jobs = [...G.values()]; for (const k of BUSES) { await slice(); stems.push(new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: sr })); }
    await Promise.all(Array.from({ length: lanes }, async () => {
      let j; while (j = jobs.shift()) {
        await slice(); const S = new Studio(Math.min(this.total, j.end + .1) - j.t0, { ...this.q, stems: true }), o = Math.floor(j.t0 * sr), dt = o / sr; for (const e of j.ev) { if (late()) await slice(); S[e.f](Math.max(0, e.t - dt), ...e.a); }
        const r = await S.c.startRendering(); for (let c = 0; c < r.numberOfChannels; c++) { if (late()) await slice(); const s = r.getChannelData(c); let any = false; for (let i = 0; i < s.length; i += 97) if (s[i] !== 0) { any = true; break; } if (!any) continue; const d = stems[c >> 1].getChannelData(c & 1), m = Math.min(s.length, n - o); for (let i = 0; i < m; i++) d[o + i] += s[i]; }
      }
    }));
    await makeHall(sr, this.q.hall, this.q.bright); await slice(); const S = new Studio(this.total, this.q); BUSES.forEach((k, i) => { const s = S.c.createBufferSource(); s.buffer = stems[i]; s.connect(S[k]); s.start(0); }); this.sc.sort((a, b) => a[0] - b[0]).forEach(a => S.sidechain(...a)); for (const [bar, g, over] of this.q.dyn || []) S.level.gain.setTargetAtTime(g, bar * this.bar, (over || .05) * this.bar); return finish(await S.c.startRendering(), sr, rms, loop);
  }
}
{
  const len = { bell: a => a[3] ?? 3.5, crash: a => a[2] ?? 2.2, arp: () => .6, bass: a => a[0] + .2, kick: () => .5, taiko: () => 1.25, snare: () => .5, clap: () => .3, hat: () => .3, rim: () => .1, tom: () => .6, swell: a => a[0] + .1, riser: a => a[0] + .1, tone: a => a[0], noise: a => a[0] + .05, brass: a => a[0] + 1, strings: a => a[0] + .6, syn: a => a[0] + (a[2]?.r ?? .14) * 1.7 + .1, pad: a => a[0] + 2.5, choir: a => a[0] + (a[2]?.r ?? .8) * 1.6 + .1, organ: a => a[0] + (a[2]?.r ?? .22) * 1.7 + .1, braam: a => a[0] + 1.6 };
  for (const f of Object.keys(len)) Session.prototype[f] = function (t, ...a) { this.ev.push({ f, t, a, end: t + len[f](a) }); if (f === 'kick' && a[1] !== 0) this.sc.push([t, a[1] ?? .5]); };
  Session.prototype.lead = function (t, notes, o) { const l = notes[notes.length - 1], t0 = t + notes[0][0] * this.b; this.ev.push({ f: 'lead', t: t0, solo: true, a: [notes.map(([b, d, m]) => [b - notes[0][0], d, m]), o], end: t + (l[0] + l[1]) * this.b + .5 }); };
}