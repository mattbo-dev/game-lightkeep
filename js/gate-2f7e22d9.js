'use strict';
/* Lightkeep gate. Browsers allow no sound before the first click, so the game opens with a click worth making:
   the portcullis goes up and the theme begins with it. The battle is already running behind the bars. */
const Gate = (() => {
  const B = document.body, el = $('gate'), bars = $('bars'), arch = $('arch'), btn = $('gateBtn'), HAULS = [.06, .46, .86, 1.26]; // seconds: the four pulls on the chain, as in the CSS and in CANNON.GATE
  let armed = false, asked = false, rising = false, light = '';
  const lit = a => `rgba(${light},${a})`, shut = () => B.classList.contains('gated');

  /* ---------- drawing: once, on two sheets that then only slide and grow ---------- */
  function sheet(cv) { const W = innerWidth, H = innerHeight, d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(8e6 / (W * H))); cv.width = Math.round(W * d); cv.height = Math.round(H * d); const c = cv.getContext('2d'); c.scale(cv.width / W, cv.height / H); return [c, W, H]; }
  function drawBars() {
    const [c, W, H] = sheet(bars), step = clamp(Math.min(W, H) * .13, 56, 112), w = step * .17, foot = step * .62, n = Math.ceil(W / step / 2) + 1, X = Array.from({ length: n * 2 }, (_, i) => W / 2 + (i - n + .5) * step), Y = []; for (let y = H - foot - step * .3; y > -step; y -= step) Y.push(y);
    const iron = (x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); [[0, '#0a1822'], [.3, '#27475d'], [.55, '#11232f'], [1, '#02060a']].forEach(s => g.addColorStop(...s)); return g; };
    c.lineWidth = 1.2; c.strokeStyle = lit(.5); const h = w * .4;
    for (const y of Y) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, y + h, W, h * .7); c.fillStyle = iron(0, y - h, 0, y + h); c.fillRect(0, y - h, W, h * 2); c.beginPath(); c.moveTo(0, y - h); c.lineTo(W, y - h); c.moveTo(0, y + h); c.lineTo(W, y + h); c.stroke(); }
    for (const x of X) { // uprights, each ending in a spike
      c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x + w / 2, 0, w * .3, H - foot); c.beginPath(); c.moveTo(x - w / 2, -4); c.lineTo(x - w / 2, H - foot); c.lineTo(x - w, H - foot * .74); c.lineTo(x, H - 5); c.lineTo(x + w, H - foot * .74); c.lineTo(x + w / 2, H - foot); c.lineTo(x + w / 2, -4); c.fillStyle = iron(x - w / 2, 0, x + w / 2, 0); c.fill(); c.stroke();
    }
    const s = w * .3; c.lineWidth = 1.4; c.strokeStyle = lit(.95); c.fillStyle = '#02070c'; for (const x of X) for (const y of Y) { c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath(); c.fill(); c.stroke(); } // a lit stud on every crossing
  }
  function drawArch() {
    const [c, W, H] = sheet(arch), side = clamp(W * .07, 12, 140), top = clamp(H * .05, 12, 56), spring = H * .44, cx = W / 2, rx = Math.max(1, cx - side), ry = Math.max(1, spring - top), deep = clamp(Math.min(W, H) * .085, 26, 88);
    const way = () => { c.moveTo(cx - rx, H + 9); c.lineTo(cx - rx, spring); c.ellipse(cx, spring, rx, ry, 0, PI, TAU); c.lineTo(cx + rx, H + 9); c.closePath(); };
    let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, stone = (a = 1) => { const k = (.7 + r() * .6) * a; return `rgb(${12 * k | 0},${22 * k | 0},${31 * k | 0})`; };
    c.save(); c.beginPath(); c.rect(0, 0, W, H); way(); c.clip('evenodd'); c.fillStyle = '#040a10'; c.fillRect(0, 0, W, H); c.lineWidth = 1; c.strokeStyle = lit(.13);
    const row = clamp(H * .075, 30, 64); for (let y = 0, i = 0; y < H; y += row, i++) for (let x = -row * (i % 2 ? 1.1 : .2); x < W;) { const b = row * (1.5 + r() * .9); c.fillStyle = stone(); c.fillRect(x, y, b, row); c.strokeRect(x, y, b, row); x += b; }
    // the ring of arch stones, then the jambs below it
    const N = 2 * Math.round(clamp(PI * (rx + ry) / 2 / (deep * .95), 7, 25)) >> 1 | 1; c.strokeStyle = lit(.34); c.lineWidth = 1.2;
    for (let i = 0; i < N; i++) { const a = PI + PI * i / N, b = PI + PI * (i + 1) / N, key = i === N >> 1, e = deep * (key ? 1.35 : 1); c.beginPath(); c.ellipse(cx, spring, rx, ry, 0, a, b); c.ellipse(cx, spring, rx + e, ry + e, 0, b, a, true); c.closePath(); c.fillStyle = stone(key ? 2.1 : 1.55); c.fill(); c.stroke(); }
    for (let y = spring, i = 0; y < H; y += deep, i++) for (const s of [-1, 1]) { const b = deep * (i % 2 ? .72 : 1); c.fillStyle = stone(1.55); c.fillRect(s < 0 ? cx - rx - b : cx + rx, y, b, deep); c.strokeRect(s < 0 ? cx - rx - b : cx + rx, y, b, deep); }
    c.restore();
    c.save(); c.beginPath(); way(); c.clip(); for (const [l, a] of [[46, .22], [26, .3], [12, .4]]) { c.beginPath(); way(); c.lineWidth = l; c.strokeStyle = `rgba(0,3,6,${a})`; c.stroke(); } c.restore(); // the arch throws a shadow on the gate
    c.beginPath(); way(); c.lineWidth = 2; c.strokeStyle = lit(.95); c.stroke();
  }
  const draw = () => { if (!shut() || innerWidth < 2 || innerHeight < 2) return; /* a closed side panel has no size yet; opening it brings a resize */ light = getComputedStyle(document.documentElement).getPropertyValue('--cyr').trim() || '39,208,255'; try { drawBars(); drawArch(); } catch (e) { console.warn('Gate not drawn:', e); } }; // only decoration: it must never stop the game from starting

  /* ---------- opening ---------- */
  const theme = () => Snd.cue('title', { fade: .02, bar: 1e-6 }); // from the top
  function ask() { if (asked || !shut()) return; asked = true; btn.classList.remove('on'); try { theme(); Snd.init(); } catch (e) { console.warn('No sound:', e); } if (armed) open(); } // the sound has to be switched on inside the click itself. Whatever goes wrong with it, the gate opens
  async function open() {
    try { await Snd.awake(); Snd.gate(); } catch (e) { console.warn('No gate sound:', e); } B.classList.replace('gated', 'opening'); rising = true; setTimeout(() => { rising = false; }, 2300); /* until the menu is in place */ for (const t of HAULS) setTimeout(() => shake(.16), t * 1000 + 240); setTimeout(() => shake(.34), 1780);
    setTimeout(() => { B.classList.remove('opening'); el.remove(); removeEventListener('resize', draw); }, 3000);
  }
  function arm() { if (armed) return; armed = true; if (asked) { try { theme(); } catch { } open(); } else btn.classList.add('on'); }
  return {
    get shut() { return shut(); }, open: ask, // ready: called once the title scene stands. The button waits for the theme, but no longer than a slow connection deserves.
    ready() { draw(); addEventListener('resize', draw); el.addEventListener('click', ask); addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (rising && /^(Enter| )$/.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); return; } if (!shut() || $('home').classList.contains('on')) return; /* the card in front of the gate has its own keys */ if (e.repeat) { e.stopImmediatePropagation(); return; } if (e.key.length > 1 && !/^(Enter|Arrow)/.test(e.key)) return; e.preventDefault(); e.stopImmediatePropagation(); ask(); }, true); const wait = ms => new Promise(r => setTimeout(r, ms)); Promise.all([Promise.race([Snd.first, wait(8000)]), wait(900)]).then(arm); }
  };
})();
