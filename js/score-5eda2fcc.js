'use strict';
/* Lightkeep score and sound effects. Original music in D minor: one theme, eight cues, each composed for its phase.
   Cues are rendered once in the background, then played as finished recordings. */

const CH = { Dm: [38, [50, 57, 62, 65]], Dm9: [38, [53, 57, 60, 64]], C: [36, [52, 55, 60, 67]], F: [41, [53, 57, 60, 65]], Bb: [34, [53, 58, 62, 65]], Bbm7: [34, [53, 57, 62, 65]], Gm: [43, [50, 55, 58, 62]], Gm9: [43, [53, 57, 58, 62]], Am: [33, [52, 57, 60, 64]], A: [33, [52, 57, 61, 64]], Eb: [39, [51, 55, 58, 63]], G: [31, [50, 55, 59, 62]], D: [38, [50, 57, 62, 66]], Dhi: [38, [57, 62, 65, 69]] };
const prog = s => s.split(' ').map(k => CH[k]);
const THEME = [[0, 3, 62], [3, 1, 65], [4, 4, 69], [8, 2, 67], [10, 1, 65], [11, 1, 64], [12, 4, 65], [16, 3, 70], [19, 1, 69], [20, 2, 67], [22, 2, 70], [24, 4, 69], [28, 2, 67], [30, 2, 64]];
const THEME_CH = 'Dm Dm C F Bb Gm Am A';
// "x" hit, "o" softer, "g" ghost, "." rest; one character per step
const hits = (S, t, st, s, f) => { let i = 0; for (const c of s) { if (c === ' ') continue; if (c !== '.') f(t + i * st, c === 'x' ? 1 : c === 'o' ? .6 : .28, i); i++; } };
// Riffs are written for D minor; over other chords each note is nudged into the key, so a minor third never lands on a major chord.
const KEY = new Set([2, 4, 5, 7, 9, 10, 0]);
const fit = (r, o) => { const n = r + o, on = x => KEY.has(((x % 12) + 12) % 12); if (o % 12 === 0 || o === 7) return n; if (r % 12 === 9 && o === 3) return n + 1; if (on(n)) return n; return on(n + 1) && [3, 10, -2].includes(o) ? n + 1 : on(n - 1) ? n - 1 : n + 1; };
// Bass lines: semitones from the root, "-" holds, "." rests, "!" accents
const line = (S, t, st, root, s, o = {}) => { const k = s.trim().split(/\s+/); k.forEach((x, i) => { if (x === '.' || x === '-') return; let n = 1; while (k[i + n] === '-') n++; const acc = x.endsWith('!'); S.bass(t + i * st, st * n * (n > 1 ? .95 : .78), fit(root, parseInt(x)), { g: (o.g || .5) * (acc ? 1.1 : .85), cut: (o.cut || 900) * (acc ? 1.7 : 1), drive: o.drive ?? 1, q: o.q ?? 5 }); }); };
const theme = (S, t0, f, notes = THEME) => notes.forEach(([b, d, m]) => f(t0 + b * S.b, d * S.b, m));
const fillA = (S, t, g = .5) => [0, 1, 2, 3, 4.5, 6, 7].forEach((x, i) => S.tom(t + x * S.s, [180, 180, 150, 150, 120, 95, 80][i], g * (.7 + i * .06), -.5 + i * .16));
const fillB = (S, t, g = .5) => { for (let i = 0; i < 6; i++) S.tom(t + i * S.b / 3, 170 - i * 16, g, .5 - i * .18); for (let i = 0; i < 4; i++) S.snare(t + S.b * 2 + i * S.s, g * (.35 + i * .15), .1); };
const roll = (S, t, beats, g = .4) => { const n = beats * 8; for (let i = 0; i < n; i++) { if (i < n / 2 && i % 2) continue; S.snare(t + i * S.b / 8, g * (.15 + .85 * i / n), .07); } };

const CUES = {
  // 88 bpm. Bells, monks and a waking machine; theme first on a lone horn, then the full hall.
  title: {
    bpm: 88, bars: 24, tail: 5, rms: .125, loop: true, hall: 4, echo: .75, dyn: [[0, 1.05], [8, 1], [16, 1.1]], make(S) {
      const P = [...prog('Dm Dm Bb C Dm Dm Bb C'), ...prog(THEME_CH), ...prog(THEME_CH)], B = S.bar;
      P.forEach(([root, ch], i) => {
        const t = i * B, full = i >= 16; S.syn(t, B * .98, [root - 12, root], { v: 3, det: 9, wide: .3, a: .25, r: .5, f: [110, full ? 420 : 240, 150], ft: B * .5, fd: B * .4, q: 1.4, g: .17 }); S.pad(t, B, ch, { g: full ? .13 : .1, f: [260, full ? 1500 : 700 + i * 30, 360] });
        if (i < 8 || full) S.choir(t, B * .92, full ? ch : [root + 12, root + 19], { g: full ? .13 : .1, vowel: full ? 'ah' : 'oo', a: .8, r: 1.2 });
        const A = [0, 2, 1, 3, 2, 4, 3, 1], pool = [...ch, ch[0] + 12]; for (let k = 0; k < 16; k++) { const m = pool[A[(k * (i % 2 ? 3 : 1) + (k >> 3)) % 8]] + (k % 5 === 4 ? 12 : 0); if (i < 4 && k % 2) continue; S.arp(t + k * S.s, m + 12, 900 + i * 80 + 600 * Math.sin(i * .8 + k * .2), { g: .06 + Math.min(.045, i * .003) + (k % 6 === 0 ? .025 : 0) }); }
        if (full) { for (let k = 0; k < 8; k++) S.bass(t + k * S.b / 2, S.b * .32, root + (k % 4 === 3 ? 12 : 0), { g: .34, cut: 480 + k * 40, drive: .35 }); hits(S, t, S.s, i % 2 ? 'x.....o.x..o..xx' : 'x.....o.....o...', (a, g) => S.taiko(a, g * .8, 66)); S.clap(t + 2 * S.b, .34); hits(S, t, S.s, '..o...o...o...oo', (a, g) => S.hat(a, g * .13)); }
        else if (i >= 8) hits(S, t, S.s, i % 2 ? 'x...........o.x.' : 'x...............', (a, g) => S.taiko(a, g * .5, 58));
      });
      S.braam(0, 3.4, 26, .34); S.braam(4 * B, 3, 22, .3); S.taiko(0, .9, 54); S.taiko(4 * B, .8, 54); S.crash(0, .14, 3.5); [[2, 62], [2.75, 65], [6, 69], [6.75, 67]].forEach(([b, m]) => S.brass(b * B, B * .62, [m, m - 12], { g: .13, bright: 1300, a: .25, r: .6, echo: .2 })); S.bell(0, 62, .34, 6); S.bell(4 * B, 57, .26, 6); S.bell(8 * B, 62, .28, 6); S.bell(12 * B, 65, .18, 5); S.bell(16 * B, 50, .4, 6);
      theme(S, 8 * B, (t, d, m) => S.brass(t, d * .96, m, { g: .15, bright: 1050, a: .09, echo: .14 })); theme(S, 16 * B, (t, d, m) => { S.brass(t, d * .97, [m, m - 12], { g: .25, bright: 2300 }); S.strings(t, d * .95, m + 12, { g: .075, a: .06, f: [900, 3800, 2200], fd: .6, r: .3 }); });
      S.swell(7 * B, B, .1); S.swell(15 * B, B, .22); S.crash(16 * B, .26, 3); S.crash(20 * B, .16, 2.4); fillB(S, 23 * B + S.b, .34);
    }
  },
  // 120 bpm, 12.5 s, written to the camera path: taiko, rising strings, theme, hit on landing.
  fly: {
    bpm: 120, bars: 6.25, tail: 3, rms: .15, hall: 3.6, make(S) {
      const b = S.b; S.braam(0, 2.4, 26, .55); S.crash(0, .32, 3); S.taiko(0, 1, 60); S.bell(0, 50, .22, 5);
      for (const [x, g] of [[3, .6], [3.5, .7], [4, 1], [6, .6], [7, .6], [7.5, .7], [8, 1], [9.5, .6], [10, .7], [11, .6], [11.33, .7], [11.66, .8], [12, 1], [13.5, .7], [14, .7], [15, .7], [15.5, .8], [16, 1]]) S.taiko(x * b, g * .9, 66 + (x * 2 % 3) * 9); for (let i = 0; i < 16; i++) S.taiko((17 + i * .4375) * b, .4 + i * .035, 64 + (i % 3) * 12);
      const seg = [[4, 'Dm'], [8, 'Bb'], [12, 'F'], [16, 'Gm'], [18, 'C'], [20, 'Gm'], [22, 'A']]; for (let k = 16; k < 96; k++) { const bt = k / 4, ch = CH[seg.filter(s => s[0] <= bt).pop()[1]][1], a = [0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 2, 0, 1, 0, 2][k % 16], acc = [0, 3, 6, 10, 13].includes(k % 16); S.strings(k * S.s, S.s * .6, [ch[a] + 12, ch[a]], { g: (acc ? .15 : .07) * (.5 + bt / 26), f: [700 + bt * 60, 2400 + bt * 160, 900] }); }
      seg.forEach(([x, k], i) => { const d = ((seg[i + 1] || [24])[0] - x) * b; S.syn(x * b, d, [CH[k][0] - 12, CH[k][0]], { v: 5, det: 12, a: .05, f: [120, 500 + i * 160, 260], ft: d * .6, fd: .4, g: .24, to: S.warm }); if (i > 1) S.choir(x * b, d * .95, CH[k][1], { g: .13, a: .2, r: .6 }); });
      [[8, 3, 62], [11, 1, 65], [12, 4, 69], [16, 2, 70], [18, 2, 72], [20, 2, 74], [22, 2, 76]].forEach(([x, d, m]) => S.brass(x * b, d * b * .97, [m, m - 12], { g: .27, bright: 2100 })); S.riser(20 * b, 4 * b, 57, .13); roll(S, 22 * b, 2, .3);
      S.braam(24 * b, 1.1, 26, .6); S.brass(24 * b, 1.1, [50, 57, 62, 69, 74], { g: .34, bright: 2900 }); S.choir(24 * b, 1.1, [62, 69, 74], { g: .16, a: .03, r: 1.4 }); S.crash(24 * b, .4, 3); S.taiko(24 * b, 1, 56); S.kick(24 * b, .9, 0);
    }
  },
  // 108 bpm, swung. A cool, unhurried machine groove while you set the guns.
  build: {
    bpm: 108, bars: 16, tail: 3.5, rms: .115, loop: true, echo: .75, make(S) {
      const P = prog('Dm9 Dm9 Bbm7 Bbm7 Gm9 Gm9 Am C Dm9 Dm9 F F Gm9 Bbm7 Am A'), sw = S.s * .17, at = (t, k) => t + k * S.s + (k % 2 ? sw : 0);
      const BL = ['0! . . 0 . . 12! . 0 . 7 . . 10! . 12', '0! . . 0 . . 12! . 3 - . 0 . -2! . .', '0! . . 0 . . 12! . . 7 . 0! . . 10 .', '0! . 0 . . 3! . 5 - . 3 . 0! . -2 .'];
      P.forEach(([root, ch], i) => {
        const t = i * S.bar, r = root > 40 ? root - 12 : root; BL[(i * 3 + (i >> 2)) % 4].split(' ').forEach((x, k, a) => { if (x === '.' || x === '-') return; const acc = x.endsWith('!'); S.bass(at(t, k), S.s * (a[k + 1] === '-' ? 1.8 : .75), fit(r, parseInt(x)), { g: acc ? .5 : .38, cut: (acc ? 1050 : 560) + 200 * Math.sin(i * .7), drive: .55, q: 7 }); });
        hits(S, t, S.s, i % 4 === 3 ? 'x..o..x...x..o..' : i % 2 ? 'x.....x...x.....' : 'x..o......x.....', (a, g) => S.kick(a, g * .85, .32 * g)); if (i > 0) for (const k of [4, 12]) { S.clap(t + k * S.s, .34); S.snare(t + k * S.s, .2, .14); }
        for (let k = 0; k < 16; k++) S.hat(at(t, k), [.09, .025, .06, .035][k % 4] * (k === 14 ? 1.4 : 1), k === 14 && i % 2 ? 1 : 0, k % 2 ? .35 : -.2); hits(S, t, S.s, i % 2 ? '...o..o....o....' : '......o.....o..g', (a, g) => S.rim(a, g * .2));
        if (i >= 2) hits(S, t, S.s, i % 2 ? 'x..x..x...x..x..' : 'x..x....x.x...x.', (a, g, k) => S.syn(at(t, k), S.s * .55, ch.map(n => n + 12), { v: 4, det: 14, a: .004, r: .07, f: [900, 1500 + 900 * Math.sin(i * .4 + k * .3) ** 2, 600], ft: .01, fd: .12, q: 1.6, g: .085, hall: .16, echo: k > 9 ? .22 : 0 })); if (i % 2 === 0) S.choir(t, S.bar * 1.9, ch.slice(1), { g: .06, vowel: 'oo', a: 1, r: 1 });
      });
      for (let k = 0; k * 3 < 16 * 16 - 2; k++) { const st = k * 3, ch = P[Math.floor(st / 16)][1], c = [...ch, ch[1] + 12]; if (st > 63) S.arp(at(0, st), c[[0, 2, 4, 1, 3][k % 5]] + 12, 1100 + 900 * Math.sin(st * .035), { g: .075, echo: .45 }); }
      S.lead(4 * S.bar, [[.5, .5, 74], [1, .5, 77], [1.5, 1.5, 76], [3.5, .5, 72], [4, 2.5, 74]], { g: .085, cut: 2300, echo: .5 }); S.lead(10 * S.bar, [[0, .75, 77], [.75, .75, 76], [1.5, .5, 72], [2, 1.5, 74], [4, .5, 69], [4.5, .5, 72], [5, .5, 74], [5.5, 2, 77]], { g: .085, cut: 2500, echo: .5 }); fillA(S, 7 * S.bar + S.b * 2, .3); fillB(S, 15 * S.bar + S.b, .28); S.swell(15 * S.bar, S.bar, .12); S.bell(0, 74, .1, 3); S.bell(8 * S.bar, 69, .1, 3);
    }
  },
  // 128 bpm, 32 bars in four sections: riff, theme, half-time gothic breakdown, breakbeat finale.
  combat: {
    bpm: 128, bars: 32, tail: 3, rms: .165, loop: true, echo: .75, hall: 2.6, dyn: [[0, .92], [8, 1.02], [15.5, .7], [16, .82], [22, 1, .8], [24, 1.15]], make(S) {
      const P = prog('Dm Dm Dm Dm Bb Bb C C ' + THEME_CH + ' Dm Dm Eb Eb Bb Bb C A Dm Dm F F Gm Gm Bb A'), s = S.s, B = S.bar;
      const R = ['0! . 0 . 0 3! . 0 . 0 . 5! - 3 . 0', '0! . 0 . 0 3! . 0 . 7! - 5 . 3 . -2', '0! . . 0 . . 0! . . 0 . . 12! . 10 7', '0! 0 . 0 . 12! . 0 . 10! . 7 5! . 3 -2'], O = '0 . 0 12! . 0 12! . 0 . 0 12! . 12! 0 12';
      P.forEach(([root, ch], i) => {
        const t = i * B, r = root > 40 ? root - 12 : root, sec = i >> 3, q = i % 8;
        if (sec === 0) { line(S, t, s, r, R[[0, 1, 0, 2, 3, 1, 0, 2][q]], { cut: 950 + q * 110 }); hits(S, t, s, q % 4 === 3 ? 'x...x...x..ox.o.' : q % 2 ? 'x...x...x...x.o.' : 'x...x...x...x...', (a, g) => S.kick(a, g, .5 * g)); }
        if (sec === 1) { line(S, t, s, r, O, { cut: 1050, g: .46 }); hits(S, t, s, q === 7 ? 'x...x...x.......' : 'x...x...x...x..o', (a, g) => S.kick(a, g, .5 * g)); }
        if (sec < 2) { if (!(sec === 1 && q === 7)) for (const k of [4, 12]) { S.snare(t + k * s, .46); S.clap(t + k * s, .2); } if (q % 2) S.snare(t + 15 * s, .12, .08); for (let k = 0; k < 16; k++) k % 4 === 2 ? S.hat(t + k * s, .13, 1, .25) : S.hat(t + k * s, [.07, .04, 0, .055][k % 4], 0, k % 8 > 3 ? -.3 : .3); }
        if (sec === 0 && q > 3) { hits(S, t, s, 'x..x..x...x.x...', a => S.strings(a, s * .7, ch.map(n => n + 12), { g: .16 })); for (let k = 0; k < 16; k++) S.arp(t + k * s, [...ch, ch[2] + 12][(q * 16 + k) % 5] + 12, 1500 + q * 200, { g: .05 }); }
        if (sec === 1 && q > 3) S.choir(t, B * .95, ch, { g: .15, a: .12, r: .4 }); if (sec === 1) hits(S, t, s, '..x..x....x..x..', (a, g, k) => S.strings(a, s * .6, ch[k % 4] + 12, { g: .1 }));
        if (sec === 2) { // half-time: growls in three against the drums' four
          hits(S, t, s, q % 2 ? 'x..x......x.....' : 'x......x..x.....', (a, g) => S.kick(a, g, .6)); if (q < 7) S.snare(t + 8 * s, .75, .42); S.taiko(t + 8 * s, .6, 90); hits(S, t, s, q % 2 ? '......o...o.ooxx' : '......o.....o.o.', (a, g) => S.taiko(a, g * .7, 78));
          const T = B / 12; for (let k = 0; k < 12; k++) if (k % 6 !== 5) S.bass(t + k * T, T * .85, fit(r, k === 9 || k === 10 ? 7 : k > 6 && q % 2 ? 3 : 0), { g: .5, cut: [2400, 700, 1500][k % 3], q: 8, drive: 1.15 });
          S.organ(t, B * .97, ch, { g: .17 }); S.choir(t, B * .95, ch.map(n => n + (q > 3 ? 12 : 0)), { g: .17, a: .1, r: .5 }); for (let k = 0; k < 8; k++) S.hat(t + k * 2 * s, k % 2 ? .05 : .09); if (q % 2 === 0) S.bell(t, 62 + (q === 2 ? 1 : 0), .2, 3);
        }
        if (sec === 3) {
          line(S, t, s, r, R[[2, 0, 3, 1][q % 4]], { cut: 1300 + q * 120 }); hits(S, t, s, q % 2 ? 'x..x..x...x..x..' : 'x.....x..xx.....', (a, g) => S.kick(a, g, .5)); hits(S, t, s, q === 7 ? '....x...........' : q % 2 ? '....x..g.g..x..o' : '....x..g.g..x.g.', (a, g) => S.snare(a, .55 * g, g > .5 ? .2 : .07)); for (let k = 0; k < 16; k++) S.hat(t + k * s, [.1, .05, .08, .05][k % 4], k === 10 ? 1 : 0, Math.sin(k) * .4);
          for (let k = 0; k < 16; k++) { const c = [...ch, ch[0] + 12, ch[1] + 12, ch[2] + 12], z = k < 7 ? k : 12 - k; S.arp(t + k * s, c[Math.abs(z) % 7] + 12, 1900 + q * 260 + (k % 3 === 0 ? 1200 : 0), { g: k % 3 === 0 ? .1 : .06 }); } hits(S, t, s, q % 2 ? '...x..x.....x...' : 'x..x........x.x.', a => S.brass(a, s * .8, ch, { g: .26, bright: 2700, a: .01, r: .1 }));
        }
      });
      theme(S, 8 * B, (t, d, m) => { S.brass(t, d * .96, [m, m - 12], { g: .33, bright: 2500 }); S.strings(t, d * .9, m + 12, { g: .09, a: .03, f: [900, 4200, 2600], fd: .5, r: .2 }); });
      S.lead(24 * B, [[0, 1.5, 81], [1.5, .5, 79], [2, 1, 77], [3, 1, 74], [4, 3, 77], [7, .5, 76], [7.5, .5, 77], [8, 1.5, 84], [9.5, .5, 81], [10, 2, 77], [12, 3, 81], [16, 1.5, 82], [17.5, .5, 81], [18, 1, 79], [19, 1, 74], [20, 3, 79], [23, .5, 77], [23.5, .5, 79], [24, 2, 82], [26, 2, 77], [28, 3.5, 76]], { g: .13, cut: 4000 });
      for (const [b, g] of [[0, .36], [8, .36], [16, .4], [24, .4], [28, .22], [12, .2]]) S.crash(b * B, g, 2.4); fillA(S, 3 * B + 2 * S.b, .4); fillA(S, 7 * B + 2 * S.b, .5); fillB(S, 15 * B + S.b, .5); fillA(S, 27 * B + 2 * S.b, .45); fillB(S, 31 * B + S.b, .55); S.swell(7 * B, B, .16); S.swell(15 * B, B, .2); S.riser(22 * B, 2 * B, 57, .15); roll(S, 23 * B, 4, .42); S.swell(31 * B, B, .2); S.braam(16 * B, B * 1.6, 26, .4);
    }
  },
  // 12/8 at 104. The second battle: a galloping cathedral, organ against taiko.
  siege: {
    bpm: 104, bars: 24, tail: 3.5, rms: .16, loop: true, echo: 1, hall: 3.2, dyn: [[0, .92], [8, .84], [14, .95, .8], [16, 1.14]], make(S) {
      const P = prog('Dm Dm C C Bb Bb A A Dm C Bb F Gm Dm Eb A Dm F C Gm Bb F Gm A'), T = S.b / 3, B = S.bar;
      const G = ['0! . 0 0! . 0 0! . 0 3! . 5', '0! . 0 0 . 0 7! . 5 3! . 0', '0! 0 0 0! . 0 0! 0 0 12! . 10', '0! . 0 12! . 0 10! . 0 7! 5 3'];
      P.forEach(([root, ch], i) => {
        const t = i * B, r = root > 40 ? root - 12 : root, sec = i >> 3, q = i % 8; line(S, t, T, r, G[(q + sec) % 4], { cut: 800 + sec * 260 + q * 40, g: .48 });
        hits(S, t, T, sec === 1 ? 'x.....x..o..' : q % 2 ? 'x..x..x..x.o' : 'x..x..x..x..', (a, g) => S.kick(a, g, .45 * g)); if (sec !== 1) { S.snare(t + 3 * T, .42); if (!(q === 7)) S.snare(t + 9 * T, .46); } else S.snare(t + 6 * T, .62, .36); for (let k = 0; k < 12; k++) if (k % 3 !== 1) S.hat(t + k * T, k % 3 ? .06 : .1, k === 11 ? 1 : 0, k % 2 ? .3 : -.3);
        hits(S, t, S.b * 2 / 3, q % 2 ? 'xoxoxo' : 'x.o.o.', (a, g) => S.taiko(a, g * .55, 82)); // two against three
        const N = [ch[0], ch[1], ch[2], ch[3], ch[2] + 12, ch[3], ch[2], ch[1]], den = sec === 1 ? 12 : 24; for (let k = 0; k < den; k++) S.organ(t + k * B / den, B / den * .8, N[(k * (q % 2 ? 1 : 3)) % 8] + 12 + (k % 8 === 4 ? 12 : 0), { g: sec === 1 ? .09 : .075, r: .06, hall: .3, a: .006 }); if (sec > 0) S.organ(t, B * .96, [r, r + 12, ...ch.slice(1)], { g: .13 });
        if (sec === 1) S.choir(t, B * .95, ch.map(n => n + 12), { g: .18, a: .08, r: .5 }); if (sec === 2) { S.choir(t, B * .95, ch, { g: .13, a: .08, r: .4 }); hits(S, t, T, q % 2 ? 'x..x.x..x.x.' : 'x.x..x.x..x.', a => S.brass(a, T * .8, ch.map(n => n + 12), { g: .2, bright: 2800, a: .01, r: .09 })); }
      });
      const M = [[0, 2, 74], [2, 1, 72], [3, 1, 70], [4, 3, 72], [7, 1, 67], [8, 2, 70], [10, 1, 69], [11, 1, 65], [12, 4, 69], [16, 2, 67], [18, 1, 70], [19, 1, 74], [20, 3, 77], [23, 1, 74], [24, 2, 75], [26, 2, 70], [28, 2, 73], [30, 2, 76]]; theme(S, 8 * B, (t, d, m) => S.brass(t, d * .96, [m, m - 12], { g: .28, bright: 2100 }), M);
      S.lead(16 * B, [[0, 2, 81], [2, .67, 79], [2.67, .67, 77], [3.33, .67, 76], [4, 3, 77], [7, 1, 72], [8, 2, 76], [10, 1, 79], [11, 1, 84], [12, 4, 82], [16, 1.33, 82], [17.33, 1.33, 81], [18.67, 1.33, 77], [20, 3, 81], [24, 2, 79], [26, 2, 82], [28, 3.6, 85]], { g: .125, cut: 3600 }); for (const b of [0, 8, 16, 20]) S.crash(b * B, .32, 2.5); S.bell(0, 62, .22, 4); S.bell(8 * B, 50, .3, 5); S.riser(14 * B, 2 * B, 57, .13); for (const b of [7, 15, 23]) for (let k = 0; k < 6; k++) S.tom(b * B + (6 + k) * T, 175 - k * 17, .5, -.5 + k * .2);
    }
  },
  // 128 bpm, 30 s: exactly one repair phase. Every four bars another gear engages.
  repair: {
    bpm: 128, bars: 16, tail: 3, rms: .135, loop: true, echo: .75, dyn: [[0, .7], [4, .85], [8, 1], [12, 1.12], [14, 1.25, .8]], make(S) {
      const P = prog('Dm Dm F F Gm Gm Bb Bb Dhi Dhi Eb Eb Gm Gm A A'), s = S.s, B = S.bar, V = [0, 2, 1, 0, 2, 1, 0, 3, 1, 2, 0, 1, 3, 2, 1, 2];
      P.forEach(([root, ch], i) => {
        const t = i * B, r = root > 40 ? root - 12 : root, g4 = i >> 2; for (let k = 0; k < 8; k++) S.rim(t + k * 2 * s, k % 2 ? .13 : .22, k % 2 ? .5 : -.5);
        for (let k = 0; k < 16; k++) { const acc = [0, 3, 6, 9, 12, 14].includes(k); if (g4 === 0 && !acc && k % 2) continue; S.strings(t + k * s, s * .6, [ch[V[k]] + 12, ...(g4 > 1 ? [ch[V[k]] + 24] : [])], { g: (acc ? .15 : .075) * (1 + g4 * .12), f: [600 + i * 60, 1700 + i * 220, 700 + i * 50] }); }
        if (g4 === 0) hits(S, t, s, 'x.......x.......', a => S.bass(a, s * 5, r, { g: .4, cut: 380, drive: .3 })); else if (g4 === 1) line(S, t, s, r, '0! . . 0 . . 0! . . 0 . . 0! . 0 .', { cut: 620, g: .42, drive: .6 }); else line(S, t, s, r, i % 2 ? '0! 0 12 0 0! 0 12 0 0! 0 12 0 0! 7 10 12' : '0! 0 12 0 0! 0 12 0 0! 0 12 0 0! 0 12 0', { cut: 800 + (i - 8) * 150, g: .42, drive: .9 });
        if (g4 === 0) hits(S, t, s, i % 2 ? 'x.....o...o.....' : 'x...............', (a, g) => S.taiko(a, g * .8, 64)); if (g4 === 1) { hits(S, t, s, i % 2 ? 'x.....x...o.....' : 'x.........x.....', (a, g) => S.kick(a, g * .9, .35)); S.clap(t + 8 * s, .4); S.snare(t + 8 * s, .3, .3); hits(S, t, s, '..o...o...o..oo.', (a, g) => S.hat(a, g * .11)); }
        if (g4 > 1) { hits(S, t, s, i === 15 ? 'x...x...x.x.xxxx' : 'x...x...x...x...', (a, g) => S.kick(a, g * .95, .42)); for (let k = 0; k < 16; k++) S.hat(t + k * s, k % 4 === 2 ? .12 : .05, k % 4 === 2 ? 1 : 0, k % 2 ? .3 : -.3); if (i < 14) for (const k of [4, 12]) S.snare(t + k * s, .4); S.brass(t, s * 1.4, ch, { g: .26, bright: 1600 + i * 110, a: .015, r: .16 }); if (i % 2) S.brass(t + 11 * s, s * 1.2, ch.map(n => n + 2 * (i === 13)), { g: .2, bright: 2200, a: .015, r: .12 }); S.choir(t, B * .95, ch, { g: .10 + (i - 8) * .008, a: .3, r: .4, vowel: i > 11 ? 'ah' : 'oh' }); }
        S.pad(t, B, ch, { g: .07, f: [260, 500 + i * 60, 300] });
      });
      S.crash(8 * B, .3, 2.4); S.crash(12 * B, .26, 2); S.swell(7 * B, B, .16); S.riser(12 * B, 4 * B, 57, .15); roll(S, 14 * B, 8, .4); fillA(S, 11 * B + S.b * 2, .4); S.bell(0, 74, .12, 3); S.bell(4 * B, 77, .12, 3); S.bell(8 * B, 81, .12, 3); S.bell(12 * B, 82, .12, 3);
    }
  },
  // 116 bpm. The theme turned to major over organ, bells and the whole choir.
  victory: {
    bpm: 116, bars: 16, tail: 5, rms: .16, loop: true, hall: 4, echo: .75, make(S) {
      const P = prog('D D C G Bb C D D D D C G Bb C D D'), B = S.bar, M = [[0, 3, 62], [3, 1, 66], [4, 4, 69], [8, 2, 67], [10, 1, 64], [11, 1, 67], [12, 4, 71], [16, 3, 70], [19, 1, 74], [20, 2, 72], [22, 2, 76], [24, 7.5, 74]];
      P.forEach(([root, ch], i) => {
        const t = i * B, two = i > 7, r = root > 40 ? root - 12 : root; S.organ(t, B * .98, [r, r + 12, ...ch.slice(1)], { g: .2, hall: .7 }); S.choir(t, B * .96, ch.map(n => n + (two ? 12 : 0)), { g: .19, a: .1, r: .7 }); S.syn(t, B * .97, [r - 12, r], { v: 5, det: 12, a: .03, f: [160, 900, 400], ft: .2, fd: B * .6, g: .26, to: S.warm });
        hits(S, t, S.s, i % 2 ? 'x.....o.x..o..xx' : 'x.....o.x...o...', (a, g) => S.taiko(a, g * .8, 70)); if (two) { hits(S, t, S.s, i % 2 ? 'x...x...x...x.o.' : 'x...x...x...x...', (a, g) => S.kick(a, g * .9, .35)); for (const k of [4, 12]) { S.snare(t + k * S.s, .42, .28); S.clap(t + k * S.s, .2); } for (let k = 0; k < 16; k++) S.hat(t + k * S.s, k % 4 === 2 ? .1 : .045, k % 4 === 2 ? 1 : 0); line(S, t, S.s, r, '0 . 0 12! . 0 12! . 0 . 0 12! . 12! 0 12', { cut: 900, g: .34, drive: .5 }); } else if (i > 1) S.snare(t + 8 * S.s, .4, .4);
        const c = [...ch, ch[1] + 12, ch[2] + 12, ch[3] + 12]; for (let k = 0; k < 16; k++) S.arp(t + k * S.s, c[[0, 2, 4, 6, 5, 3, 1, 3][(k * (i % 2 ? 3 : 1)) % 8]] + 12, 2100 + 900 * Math.sin(i + k * .3), { g: k % 3 ? .05 : .085 });
      });
      for (const o of [0, 8]) theme(S, o * B, (t, d, m) => { S.brass(t, d * .97, [m, m - 12, m + (o ? 12 : 0)], { g: .34, bright: 2700 }); S.strings(t, d * .95, m + 12, { g: .1, a: .05, f: [900, 4200, 2600], fd: .6, r: .3 }); }, M); for (const [b, m] of [[0, 74], [1, 69], [2, 76], [3, 71], [4, 77], [5, 76], [6, 74], [8, 62], [12, 65], [14, 74]]) S.bell(b * B, m, .22, 4); for (const b of [0, 4, 8, 12]) S.crash(b * B, .34, 3); fillB(S, 7 * B + S.b, .5); fillB(S, 15 * B + S.b, .45); S.braam(0, 1.6, 26, .3);
    }
  },
  defeat: {
    bpm: 60, bars: 3.5, tail: 5, rms: .115, hall: 4, make(S) {
      [['Dm', 0, 3], ['C', 3, 2.4], ['Bb', 5.4, 2.6], ['A', 8, 5]].forEach(([k, t, d], i) => { const [r, ch] = CH[k]; S.organ(t, d, [r - (r > 34 ? 12 : 0), r, ...ch], { g: .24, r: .5 }); S.choir(t, d, ch, { g: .15, vowel: i > 1 ? 'oo' : 'oh', a: .3, r: 1 }); S.syn(t, d, r - (r > 34 ? 12 : 0), { v: 5, det: 18, a: .1, r: .8, f: [90, 420, 120], ft: .4, fd: d, g: .3, to: S.growl }); S.taiko(t, .9, 52); }); S.braam(0, 2.6, 26, .5); S.bell(0, 50, .4, 6); S.bell(5.4, 50, .3, 6); S.bell(9, 45, .36, 6); S.brass(8, 1.6, 64, { g: .14, bright: 800 }); S.brass(9.6, 2.8, 62, { g: .14, bright: 700, r: 1 });
    }
  }
};

/* ---------- effects: stone, iron and light ---------- */
const rnd = (a, b) => a + Math.random() * (b - a);
// Effects made of dozens of small sounds leave them in S.todo, so they can be built a few at a time.
const rubble = (S, t, n, d, g) => { for (let i = 0; i < n; i++) S.todo.push(() => { const x = t + Math.pow(Math.random(), 1.6) * d, f = rnd(180, 1100); S.noise(x, rnd(.03, .12), g * rnd(.2, 1) * (1 - (x - t) / d * .7), 'bandpass', f, f * .7, rnd(1, 3), { to: S.mix, pan: rnd(-.7, .7), hall: .12 }); }); };
const shards = (S, t, n, d, g, lo = 1700, hi = 6200) => { for (let i = 0; i < n; i++) S.todo.push(() => { const x = t + Math.pow(Math.random(), 1.4) * d, f = rnd(lo, hi); S.tone(x, rnd(.05, .22), f, f * rnd(.55, .96), g * rnd(.2, 1), Math.random() < .5 ? 'sine' : 'triangle', S.pan(rnd(-.8, .8), S.mix)); }); };
const blast = (S, t, k) => { S.noise(t, .05, .8 * k, 'highpass', 1800, 900, .5, { to: S.mix }); S.noise(t, .5 + k * .5, .95 * k, 'lowpass', 2600 + k * 900, 70, .6, { to: S.mix, hall: .5 }); S.tone(t, .6 + k * .5, 150, 27, .95 * k, 'sine', S.mix); S.tone(t, .22, 330, 60, .4 * k, 'triangle', S.warm); S.noise(t, .16 + k * .2, .75 * k, 'bandpass', 1500, 420, .6, { to: S.mix, hall: .25 }); S.noise(t + .012, .3 * k + .1, .28 * k, 'highpass', 3200, 1700, .5, { to: S.mix }); };
const FX = {
  fire: [5, CANNON.gun('field')], // to try another gun, use its id from js/cannon.js: field, bombard, thunder, mortar, grid or broadside
  efire: [4, CANNON.DISTANT],
  hit: [5, CANNON.LANDING],
  boom: [4, CANNON.BURST],
  bigboom: [3, CANNON.RUIN],
  gate: [1, CANNON.GATE],
  splash: [3, 1.1, S => { S.noise(0, .5, .4, 'bandpass', 900, 380, .6, { to: S.mix, hall: .4, a: .02 }); S.tone(0, .22, 190, 112, .4, 'sine', S.mix); for (let i = 0; i < 14; i++) S.todo.push(() => { const f = rnd(700, 2600); S.noise(.05 + Math.pow(Math.random(), 1.4) * .5, rnd(.02, .06), rnd(.12, .34), 'bandpass', f, f * .8, 2.5, { to: S.mix, pan: rnd(-.7, .7) }); }); }],
  crash: [4, 1.5, S => { S.noise(0, .16, 1, 'bandpass', 1300, 380, .6, { to: S.mix, hall: .35 }); S.tone(0, .2, 150, 84, .5, 'sine', S.mix); rubble(S, .01, 80, 1.05, 1); }],
  place: [3, .8, S => { S.noise(0, .09, .8, 'lowpass', 900, 160, .9, { to: S.mix, hall: .35 }); S.tone(0, .16, 150, 62, .9, 'sine', S.mix); S.noise(.012, .05, .35, 'bandpass', 2300, 1600, 2.5, { to: S.mix }); const m = pick([62, 65, 69]); for (const k of [0, 7, 12]) S.tone(.05, .42, hz(m + k) * .97, hz(m + k), .06, 'sawtooth', S.filt('lowpass', 1800, .7, S.mix), .05); }],
  gun: [1, 1.6, S => { S.noise(0, .14, .9, 'lowpass', 1100, 120, .9, { to: S.mix, hall: .5 }); S.tone(0, .3, 120, 40, 1, 'sine', S.mix); S.bell(.02, 50, .3, 1); for (let i = 0; i < 4; i++) S.noise(.16 + i * .07, .03, .4, 'bandpass', 1700 + i * 260, 1500, 5, { to: S.mix }); S.syn(.3, .5, [50, 57, 62], { a: .2, r: .4, f: [200, 2400, 700], ft: .3, g: .22, hall: .4 }); }],
  turn: [3, .35, S => { const v = rnd(.92, 1.1); for (let i = 0; i < 3; i++) S.noise(i * .026, .018, .5, 'bandpass', (1900 + i * 420) * v, 1700, 6, { to: S.mix }); S.tone(.05, .1, 620 * v, 930 * v, .1, 'triangle', S.mix); }],
  bad: [1, .4, S => { for (const f of [92, 97, 138]) S.tone(0, .22, f, f * .82, .3, 'sawtooth', S.filt('lowpass', 700, 2, S.mix)); S.noise(0, .06, .3, 'lowpass', 500, 200, .8, { to: S.mix }); }],
  hover: [1, .4, S => { S.tone(0, .16, hz(81), hz(81), .16, 'sine', S.mix); S.tone(0, .1, hz(88), hz(88), .07, 'sine', S.mix); S.noise(0, .02, .1, 'highpass', 6000, 6000, .7, { to: S.mix, hall: .3 }); }],
  click: [1, 1.2, S => { [62, 69, 74].forEach((m, i) => S.syn(i * .045, .05, m, { v: 3, a: .002, dec: .2, sus: .1, r: .25, f: [2600, 3000, 500], ft: .01, fd: .2, g: .26, hall: .5, echo: .2 })); S.tone(0, .14, 120, 50, .6, 'sine', S.mix); }],
  seal: [1, 3.4, S => { S.noise(0, .3, .8, 'lowpass', 1300, 90, .8, { to: S.mix, hall: .6 }); S.tone(0, .5, 105, 34, 1, 'sine', S.mix); for (let i = 0; i < 5; i++) S.noise(i * .035, .03, .3, 'bandpass', 1300 + i * 90, 1100, 5, { to: S.mix }); S.choir(.06, 1.3, [62, 69, 74, 77], { g: .3, a: .12, r: 1.1 }); [62, 69, 74, 77, 81, 86].forEach((m, i) => S.bell(.08 + i * .07, m, .2, 1.8)); S.brass(.06, .9, [50, 57, 62], { g: .26, bright: 1700, r: .5 }); }],
  tick: [1, .3, S => { S.tone(0, .06, 1250, 1180, .4, 'triangle', S.mix); S.noise(0, .02, .5, 'bandpass', 2600, 2400, 5, { to: S.mix }); S.tone(0, .16, 74, 46, .7, 'sine', S.mix); }],
  tock: [1, .9, S => { S.bell(0, 74, .4, .8); S.tone(0, .3, 80, 40, .9, 'sine', S.mix); }],
  ready: [1, 1.8, S => { S.taiko(0, 1, 62); S.taiko(.14, .5, 62); S.brass(0, .5, [50, 57], { g: .4, bright: 1200, r: .4 }); }],
  aim: [1, 1.8, S => { S.taiko(0, 1, 70); S.taiko(.14, .5, 70); S.taiko(.27, .6, 78); S.brass(0, .5, [53, 60], { g: .42, bright: 1500, r: .4 }); }],
  charge: [1, 3.4, S => { S.brass(0, 1.1, [50, 57, 62, 69], { g: .55, bright: 2900, r: .8, a: .02 }); S.braam(0, .9, 38, .4); S.taiko(0, 1, 54); S.crash(0, .5, 2.6); blast(S, 0, .7); S.choir(0, 1, [62, 69, 74], { g: .3, a: .02, r: 1 }); }],
  sweep: [1, 1.8, S => { S.swell(0, .9, .6); S.noise(.85, .7, .4, 'lowpass', 2400, 120, .8, { to: S.mix, hall: .5 }); S.tone(.85, .6, 90, 34, .7, 'sine', S.mix); }],
  beam: [1, 4, S => { const amp = S.gain(.75, S.warm); amp.gain.setValueAtTime(.75, 2.3); amp.gain.linearRampToValueAtTime(0, 3.12); const f = S.filt('lowpass', 200, 3, amp); f.frequency.setValueAtTime(200, 0); f.frequency.exponentialRampToValueAtTime(5200, .3); f.frequency.setValueAtTime(5200, 2.3); f.frequency.exponentialRampToValueAtTime(150, 3.1); const l = S.gain(30); S.osc('sine', 13, 0, 3.2, l); for (const m of [26, 38, 45, 50, 57]) for (const d of [-14, 0, 13]) l.connect(S.osc('sawtooth', hz(m), 0, 3.2, S.gain(.12, f), d).detune); S.noise(0, 3, .5, 'bandpass', 3000, 1400, .5, { to: S.mix, a: .25, hall: .5 }); S.choir(.05, 2.4, [62, 69, 74, 81], { g: .35, a: .15, r: .6 }); blast(S, 0, .9); S.tone(0, 3, 55, 41, .8, 'sine', S.mix); }],
  shield: [1, 4.2, S => { blast(S, 0, .9); shards(S, 0, 110, 1.7, .1, 1500, 7600); S.noise(0, 1.2, .5, 'highpass', 6500, 2600, .5, { to: S.mix, hall: .7 }); for (const m of [74, 69, 65, 62, 57]) S.tone(.05, 1.8, hz(m + 12), hz(m - 12), .11, 'sawtooth', S.filt('lowpass', 2600, 1, S.hall)); S.braam(.1, 1.4, 27, .35); }],
  critical: [1, 3.6, S => { S.riser(0, 2.6, 50, .4); for (let i = 0; i < 15; i++) { const t = 2.55 * (1 - Math.pow(1 - i / 15, 1.7)); S.taiko(t, .4 + i * .04, 52 + i * 2.5); } S.choir(0, 2.5, [62, 63, 69, 70], { g: .26, a: 1.8, r: .1 }); S.syn(0, 2.55, [38, 39], { v: 7, det: 30, a: .2, r: .05, f: [120, 3600, 3600], ft: 2.5, g: .4, to: S.growl }); shards(S, .4, 40, 2, .05); }],
  mega: [1, 7, S => { blast(S, 0, 1); blast(S, .09, 1); blast(S, .34, .8); blast(S, .8, .6); S.tone(0, 4.5, 88, 16, 1, 'sine', S.mix); S.noise(0, 5.5, .8, 'lowpass', 2400, 38, .6, { to: S.mix, hall: .7 }); S.noise(.02, 2.2, .4, 'highpass', 5000, 1500, .5, { to: S.mix, hall: .7 }); rubble(S, .2, 90, 4.2, .5); shards(S, .05, 120, 3, .07); S.braam(0, 2.6, 26, .6); }],
  thunder: [2, 5, S => { S.noise(0, .12, .5, 'bandpass', 1400, 500, .5, { to: S.mix, hall: .5 }); for (let i = 0; i < 7; i++) S.noise(i * rnd(.15, .4), rnd(.9, 2.2), rnd(.3, .8), 'lowpass', rnd(180, 420), 40, .8, { to: S.mix, a: .08, hall: .5, pan: rnd(-.6, .6) }); }],
  rocket: [2, 1.9, S => { blast(S, 0, .6); shards(S, .05, 46, 1.1, .07, 2400, 7600); S.noise(.1, 1.1, .2, 'bandpass', 5200, 3600, .8, { to: S.mix, hall: .5 }); }],
  runner: [1, 2, S => { const f = S.filt('lowpass', 700, 4, S.warm); f.frequency.linearRampToValueAtTime(2600, .5); f.frequency.exponentialRampToValueAtTime(240, 1.6); for (const d of [0, 12, -9]) { const o = S.osc('sawtooth', 70, 0, 1.8, S.gain(.22, f), d); o.frequency.setValueAtTime(64, 0); o.frequency.exponentialRampToValueAtTime(190, .55); o.frequency.exponentialRampToValueAtTime(82, 1.6); } S.noise(0, 1.4, .25, 'bandpass', 700, 2200, .8, { to: S.mix, a: .3 }); }],
  charged: [1, 2.6, S => { [62, 69, 74, 81].forEach((m, i) => S.syn(i * .08, .5, m, { v: 5, a: .01, dec: .5, sus: .3, r: .5, f: [600, 4200, 900], ft: .1, fd: .5, g: .26, hall: .5, echo: .25 })); S.bell(.32, 86, .3, 1.8); }]
};

const Snd = (() => {
  let ctx, master, musG, musLP, duckG, sfxG, ambG, fieldG, fieldLP, away = true, cur, want, muted = false, started = false; const FIELD = new Set(['fire', 'efire', 'hit', 'boom', 'bigboom', 'splash', 'crash', 'runner']); /* battlefield sounds, heard from far off on the title screen */ const vol = { music: 1, fx: 1 }; const cues = {}, fx = {}, last = {}, was = {}; const status = { done: 0, total: 0, ms: {} };
  const gate = (k, ms) => { const n = performance.now(); if (n - (last[k] || -1e9) < ms) return false; last[k] = n; return true; };
  async function renderCue(k) { const q = CUES[k], bar = 240 / q.bpm, len = q.bars * bar, t = performance.now(), S = new Session(len, q.tail, q); q.make(S); cues[k] = await S.render(q.rms, q.loop ? len : 0); status.ms[k] = Math.round(performance.now() - t); status.done++; SLICE.ms = 6; if (want && want.name === k) start(); }
  // Every track ships as a recording (music/*.mp3, made by dev/record.js), so it can play the moment it is wanted. If one cannot be fetched or decoded, the game performs it itself, which takes several seconds.
  // LEAD: each file has a quarter of a second to spare at both ends, and decoding adds a hair more.
  const LEAD = .25 + 529 / 44100; let firstDone; const first = new Promise(r => firstDone = r);
  async function getCue(k) {
    const q = CUES[k], len = q.bars * 240 / q.bpm, t = performance.now(); try { const r = await fetch(`music/${k}.mp3`); if (!r.ok) throw Error(r.status); const b = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await r.arrayBuffer()); b.lead = LEAD; b.span = q.loop ? Math.floor(len * 44100) / 44100 : len + q.tail; cues[k] = b; } catch { return renderCue(k); }
    status.ms[k] = Math.round(performance.now() - t); status.done++; SLICE.ms = 6; if (want && want.name === k) start();
  }
  async function renderFx(k) { const [n, len, f] = FX[k]; if (len.make) { fx[k] = await CANNON.takes(len, n); return; } fx[k] = []; await makeHall(44100, 2, .6); for (let i = 0; i < n; i++) { await slice(); const S = new Studio(len + .15, { sr: 44100, clean: true, hall: 2, bright: .6, bpm: 120 }); S.todo = []; f(S); for (const w of S.todo) { if (late()) await slice(); w(); } fx[k].push(await S.render(0)); } }
  async function ambience() { await makeHall(RATE); await slice(); const S = new Studio(14, { hall: 3, clean: true }), n = (f, q, g, p, sp) => { const s = S.c.createBufferSource(); s.buffer = S.nb; s.loop = true; const b = S.filt('bandpass', f, q, S.gain(g, S.pan(p, S.mix))), l = S.gain(f * .45); S.osc('sine', sp, 0, 14, l); l.connect(b.frequency); s.connect(b); s.start(0, Math.random()); }; n(260, .8, .5, -.5, .13); n(420, .9, .4, .5, .09); n(1500, 1.4, .05, 0, .21); for (const m of [26, 33, 38]) S.osc('sine', hz(m), 0, 14, S.gain(.12, S.mix)); cues.amb = await S.render(.06, 11); if (ctx) startAmb(); }
  // The theme and the gate come first, because the opening click needs them. Then the other tracks in the order they will be wanted, with the effects made alongside.
  async function boot() {
    if (started) return; started = true; if (!window.OfflineAudioContext) return firstDone(); const early = ['gate', 'click', 'hover', 'bad', 'turn'], rest = Object.keys(FX).filter(k => !early.includes(k)), left = ['title', 'fly', 'build', 'combat', 'repair', 'siege', 'victory', 'defeat']; status.total = left.length;
    const next = async () => { const i = want ? left.indexOf(want.name) : -1; await getCue(left.splice(Math.max(0, i), 1)[0]); }; // whatever should be playing now jumps the queue
    try { await Promise.all([next(), ...early.map(renderFx)]); firstDone(); await Promise.all([(async () => { while (left.length) await next(); })(), ...Array.from({ length: 4 }, async () => { let k; while (k = rest.shift()) await renderFx(k); })]); await ambience(); } catch (e) { console.warn('Sound rendering stopped:', e); } finally { firstDone(); }
  }
  // After a call, an alarm or a look at another app a phone may leave the sound asleep. The next tap brings it back. Sometimes iOS says the sound is running while
  // its clock stands still: waking does nothing then, so it is put to sleep first. The second of patience is for wireless headphones, which start slowly.
  let checking = 0; function nudge() { if (ctx.state !== 'running' || hush.el && hush.el.paused) wake(); if (checking || document.hidden) return; const t = ctx.currentTime; checking = setTimeout(() => { checking = 0; if (document.hidden || ctx.state === 'running' && ctx.currentTime !== t) return; const p = ctx.suspend(); p && p.then ? p.then(wake, wake) : wake(); }, 1000); }
  // While the sound sleeps nothing may be started: it would all go off at once when it wakes.
  let woke = false, clock = -1, moved = 0; const deaf = () => { if (ctx.state === 'running') woke = true; else if (woke) return true; const n = performance.now(); if (ctx.currentTime !== clock) { clock = ctx.currentTime; moved = n; } return n - moved > 500; };
  const mood = () => { try { navigator.audioSession.type = muted ? 'ambient' : 'playback'; } catch { } }; // iPhones: play even with the silent switch on, but leave other people's music alone while muted. Inside another page this is refused, so see hush too
  function wake() { if (!ctx || document.hidden) return; const p = ctx.resume(); p && p.catch && p.catch(() => { }); hush(!muted); }
  // The silent switch of an iPhone also mutes web sound, unless a media element is playing. So one plays a second of nothing, round and round.
  function hush(on) {
    if (!hush.el) { if (!on || !/^Apple/.test(navigator.vendor || '') || !(navigator.maxTouchPoints > 1)) return; const n = 8000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => { b[o + i] = c.charCodeAt(0); }); w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); [16, 1 | 1 << 16, n, n, 1 | 8 << 16].forEach((x, i) => v.setUint32(16 + i * 4, x, true)); w(36, 'data'); v.setUint32(40, n, true); const e = hush.el = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); e.loop = true; e.setAttribute('playsinline', ''); }
    if (on) { const p = hush.el.play(); p && p.catch && p.catch(() => { }); } else hush.el.pause();
  }
  function init() {
    if (ctx) { nudge(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A || faults > 2) return; mood(); try { ctx = new A({ latencyHint: 'interactive' }); wire(); } catch (e) { faults++; console.warn('No sound:', e); try { ctx.close(); } catch { } ctx = null; } // without sound the game goes on, and the next clicks try again
  }
  let faults = 0; function wire() {
    if (!wire.on) document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) { ctx.suspend(); hush(false); } else wake(); }); wire.on = true; // no music from a tab you have left
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -7; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .12; lim.connect(ctx.destination); const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; }; master = g(muted ? 0 : .95, lim); duckG = g(1, master); musLP = ctx.createBiquadFilter(); musLP.type = 'lowpass'; musLP.frequency.value = 20000; musLP.connect(duckG); musG = g(.82 * vol.music, musLP); sfxG = g(.8 * vol.fx, master); ambG = g(.5, master); fieldLP = ctx.createBiquadFilter(); fieldLP.type = 'lowpass'; fieldLP.frequency.value = away ? 1600 : 20000; fieldLP.connect(sfxG); fieldG = g(away ? .34 : 1, fieldLP); if (want) start(); startAmb(); wake(); /* Safari starts asleep, even inside a click */
  }
  function startAmb() { if (!cues.amb || !ctx || startAmb.on) return; startAmb.on = true; const s = ctx.createBufferSource(); s.buffer = cues.amb; s.loop = true; s.connect(ambG); s.start(); }
  function cue(name, { fade = .5, bar = 0 } = {}) { if (want && want.name === name && !bar) return; want = name ? { name, bar, fade, at: performance.now() } : null; if (!name) stop(fade); else start(); }
  function stop(f = .5) { if (!cur || !ctx) return; const c = cur; cur = null; c.g.gain.cancelScheduledValues(ctx.currentTime); c.g.gain.setTargetAtTime(0, ctx.currentTime, f / 3); try { c.s.stop(ctx.currentTime + f * 1.6 + .05); } catch { } }
  function start() { try { begin(); } catch (e) { console.warn('The music failed:', e); } } // the battle goes on without it
  function begin() { if (!ctx || !want || !cues[want.name]) return; const w = want, q = CUES[w.name], b = cues[w.name], t0 = b.lead || 0, len = b.span || b.duration; stop(w.fade); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; if (q.loop) { s.loop = true; s.loopStart = t0; s.loopEnd = t0 + len; } g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + Math.min(.12, w.fade)); s.connect(g); g.connect(musG); let off = w.bar * 240 / q.bpm + (performance.now() - w.at) / 1000; if (!q.loop && off > len - .1) return; s.start(0, t0 + off % len); cur = { s, g, name: w.name }; }
  function play(k, o) { try { sing(k, o); } catch (e) { if (!play.failed) console.warn('A sound failed:', e); play.failed = true; } } // a fault in the sound must never stop the battle
  function sing(k, { pan = 0, gain = 1, rate = 1, jitter = .05, gap = 0, at = 0 } = {}) { const L = fx[k]; if (!ctx || !L || !L.length || deaf() || (gap && !gate(k, gap))) return; const s = ctx.createBufferSource(); let b; do b = L[Math.floor(Math.random() * L.length)]; while (L.length > 2 && b === was[k]); s.buffer = was[k] = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter); const g = ctx.createGain(), out = FIELD.has(k) ? fieldG : sfxG; g.gain.value = gain; s.connect(g); if (pan) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -.85, .85); g.connect(p); p.connect(out); } else g.connect(out); s.start(ctx.currentTime + at); }
  const dip = (d, r) => { if (!ctx) return; const p = duckG.gain, t = ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(1 - d, t, .015); p.setTargetAtTime(1, t + .09, r); };
  return {
    init, boot, first, awake: () => !ctx || ctx.state === 'running' ? Promise.resolve() : new Promise(r => { ctx.addEventListener('statechange', r, { once: true }); setTimeout(r, 900); }), /* the sound card takes a moment to start */ cue, play, status, cues, fxb: fx, get muted() { return muted; }, get now() { return cur && cur.name; }, mute(m) { muted = m; mood(); if (!ctx || !master) return; master.gain.setTargetAtTime(m ? 0 : .95, ctx.currentTime, .03); hush(!m); },
    distance(on) { away = on; if (!ctx) return; const t = ctx.currentTime; fieldG.gain.setTargetAtTime(on ? .34 : 1, t, .25); fieldLP.frequency.setTargetAtTime(on ? 1600 : 20000, t, .25); },
    slow(k) { if (!ctx || !musLP) return; musLP.frequency.setTargetAtTime(k ? 420 : 20000, ctx.currentTime, k ? .12 : .3); musG.gain.setTargetAtTime((k ? .6 : .82) * vol.music, ctx.currentTime, .15); },
    volume(k, v) { vol[k] = v; if (!ctx) return; (k === 'music' ? musG : sfxG).gain.setTargetAtTime((k === 'music' ? .82 : .8) * v, ctx.currentTime, .03); },
    fire: p => play('fire', { pan: p, gain: CANNON.MIX.fire * CANNON.taper('fire'), gap: 26, jitter: .03 }), efire: p => play('efire', { pan: p, gain: CANNON.MIX.far * CANNON.taper('efire', .75), gap: 70, jitter: .06 }), ding: p => play('hit', { pan: p, gain: CANNON.MIX.land * CANNON.taper('hit', .75), gap: 45, jitter: .05 }), splash: p => play('splash', { pan: p, gain: .4, gap: 45, jitter: .15 }),
    boom(s, p) { if (s > 1.7) { play('bigboom', { pan: p, gain: CANNON.MIX.ruin, gap: 70, jitter: .05 }); dip(.45, .4); } else { play('boom', { pan: p, gain: CANNON.MIX.burst(s) * CANNON.taper('boom', .68), gap: 40, jitter: .07 }); if (s > 1) dip(.2, .2); } },
    gate: () => play('gate', { gain: .52, jitter: 0 }), crash: p => play('crash', { pan: p, gain: .5, gap: 40, jitter: .16 }), place: () => play('place', { gain: .75, jitter: .04 }), gun: () => play('gun', { gain: .75 }), bad: () => play('bad', { gain: .5, gap: 90 }), turn: () => play('turn', { gain: .45 }), hover: () => play('hover', { gain: .35, gap: 40 }), click: () => play('click', { gain: .55 }), seal: () => play('seal', { gain: .7, jitter: 0 }),
    tick: n => play(n ? 'tick' : 'tock', { gain: .6, jitter: 0 }), call(n) { play(['ready', 'aim', 'charge'][n], { gain: n === 2 ? .85 : .7, jitter: 0 }); if (n === 2) dip(.4, .3); }, charged: () => play('charged', { gain: .6, jitter: 0 }), sweep: () => play('sweep', { gain: .5 }), riser: () => play('critical', { gain: .9, jitter: 0 }), beam() { play('beam', { gain: .85, jitter: 0 }); dip(.55, 1.6); }, shield() { play('shield', { gain: .9, jitter: 0 }); dip(.6, .7); }, mega() { play('mega', { gain: 1, jitter: 0 }); }, thunder: (p, g = .3) => play('thunder', { pan: p, gain: g, jitter: .2 }), rocket: p => play('rocket', { pan: p, gain: .4, gap: 60, jitter: .15 }), runner: p => play('runner', { pan: p, gain: .4, gap: 200 })
  };
})();
