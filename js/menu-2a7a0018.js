'use strict';
/* Lightkeep battle set-up: who wears which colours, where the fight is, how it is drawn. The same rows sit on the title and the pause sheet. */

const press = (b, on) => b.setAttribute('aria-pressed', !!on);
const GFX_ROW = [['Auto', 'auto'], ['Low', 3], ['Med', 2], ['High', 1], ['Ultra', 0]]; // the numbers are places in QUALITY

/* Saved games: one siege for each theatre, written at the start of every round and when a sector is won.
     sector, round, score, strike, diff   where it stands
     low                                  the easiest difficulty used on the way, which is what the crown shows
     from                                 score and strike when the sector began, for a retry
     field                                the battlefield itself (keepRound in game.js). Without one, the sector starts with its flyover */
const Saves = {
  all() {
    const now = store.get('saves', null), a = now || {}, old = now ? null : store.get('save', null), out = {}, num = (v, d, hi) => clamp(Number.isFinite(+v) ? +v : d, 0, hi); if (old) a[theatre(old.th).id] = old; // earlier versions kept a single save
    for (const T of THEATRES) { const s = a[T.id], n = Math.floor(s && s.sector); if (!(n >= 1 && n <= 3)) continue; const round = Math.max(1, Math.floor(num(s.round, 1, 99))); out[T.id] = { sector: n, round, score: num(s.score, 0, 1e9), strike: num(s.strike, 0, 100), diff: DIFF[s.diff] ? s.diff : null, low: DIFF[s.low] ? s.low : null, at: num(s.at, 0, 1e15), from: Array.isArray(s.from) ? [num(s.from[0], 0, 1e9), num(s.from[1], 0, 100)] : null, field: round > 1 && s.field || null }; } return out;
  },
  put(th, s) { const a = this.all(); if (s) a[th] = { ...s, at: Date.now() }; else delete a[th]; store.set('saves', a); },
  begun: s => !!s && (s.sector > 1 || s.round > 1 || s.score > 0),
  here() { const s = this.all()[TH.id]; return this.begun(s) ? s : null; },
  // What Continue offers: the siege in the chosen theatre or, if there is none, the latest from anywhere.
  best() { const L = Object.entries(this.all()).map(([th, s]) => ({ th, ...s })).filter(this.begun); return L.find(s => s.th === TH.id) || L.sort((a, b) => b.at - a.at)[0] || null; },
  stage: s => `Sector ${s.sector}${s.round > 1 ? `, Round ${s.round}` : ''}`
};
// The difficulty shown is the one the offered siege was played on. Choosing another one still counts.
function followRun() { const s = Saves.best(); if (s && s.diff !== null) G.diff = s.diff; }
// Starting afresh where a siege is under way takes a second press.
let askedAt = 0, askT; const plainStart = () => { clearTimeout(askT); askedAt = 0; $('playBtn').textContent = 'Start the Siege'; };
function mayStart() {
  const s = Saves.here(), n = performance.now(); if (!s) return true; if (askedAt) { if (n - askedAt < 450) return false; plainStart(); return true; } // a double click is not an answer
  askedAt = n; $('playBtn').innerHTML = `Start Over?<small>Replaces ${Saves.stage(s)}</small>`; clearTimeout(askT); askT = setTimeout(plainStart, 5000); Snd.init(); Snd.turn(); return false;
}
function initMenus() {
  Pal.load(store.get('pal', null)); TH = theatre(store.get('theatre', 'reach'));
  Pal.onApply(() => { // things that keep their own copy of a colour
    const y = C.ice, f = C.amber, h = C.rose; shellMats.me.color.setRGB(y.r * 3.4 + .4, y.g * 3.8 + .4, y.b * 4 + .6, THREE.LinearSRGBColorSpace); shellMats.foe.color.setRGB(f.r * 5 + .4, f.g * 3.6 + .3, f.b * 4 + .1, THREE.LinearSRGBColorSpace); shellMats.fire.color.setRGB(h.r * 5 + .5, h.g * 5 + .3, h.b * 5 + .3, THREE.LinearSRGBColorSpace); Flames.touch();
  });
  document.querySelectorAll('.cols').forEach(d => {
    d.setAttribute('role', 'group'); d.setAttribute('aria-label', d.dataset.side === 'you' ? 'Your Colours' : 'Enemy Colours'); d.innerHTML = PALETTES.map(p => `<button data-id="${p.id}" style="--a:${p.ui[0]};--b:${p.ui[1]}"><i class="chip"></i></button>`).join('');
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Pal.choose(d.dataset.side, b.dataset.id); store.set('pal', Pal.cur); Snd.init(); Snd.turn(); drawMenus(); });
  });
  document.querySelectorAll('.gfx').forEach(d => {
    d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Graphics'); d.innerHTML = GFX_ROW.map(([n, q]) => `<button data-q="${q}">${n}</button>`).join('');
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Snd.init(); Snd.turn(); Quality.set(b.dataset.q === 'auto' ? 'auto' : +b.dataset.q); drawQuality(); });
  });
  $('maps').innerHTML = THEATRES.map(T => `<button data-th="${T.id}" aria-label="${T.name}: ${T.tag}"><canvas></canvas><i class="won" hidden></i></button>`).join('') + '<button class="dice" data-th="?" data-tip="Surprise Me" aria-label="Surprise Me"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 6h3l8 8h5M2 14h3l2.500-2.500M10.500 8.500L13 6h5M15.500 3.500L18 6l-2.500 2.500M15.500 11.500L18 14l-2.500 2.500"/></svg></button>';
  $('maps').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.th === TH.id) return; Snd.init(); Snd.click(); setTheatre(b.dataset.th === '?' ? pick(THEATRES.filter(T => T !== TH)).id : b.dataset.th, true); });
  addEventListener('click', e => { if (e.detail) e.target.closest?.('button')?.blur(); }); // a mouse click leaves no button holding the keyboard, so Space and Enter stay with the game
  // Hover hints need a mouse. On a touch screen, a tap shows the same hint for as long as it takes to read.
  let told; addEventListener('click', e => { const b = e.target.closest?.('[data-tip]'); if (told) told.classList.remove('tell'); if (!b || matchMedia('(hover: hover)').matches) return; told = b; b.classList.add('tell'); clearTimeout(b.tellT); b.tellT = setTimeout(() => b.classList.remove('tell'), readTime(b.dataset.tip) * 1000 + 600); });
  // Sheets open at their top. Where one goes on below the edge it shows a bar (phones hide their own), and where it fits there is nothing to drag.
  for (const e of ['help', 'home', 'pause'].map($)) {
    const b = document.createElement('i'); b.className = 'scroll-bar'; e.after(b); let was = false; const draw = () => { const on = e.classList.contains('on'); if (on && !was) e.scrollTop = 0; was = on; const H = e.clientHeight, all = e.scrollHeight, over = on && all > H + 2, h = Math.max(36, H * H / all); e.style.touchAction = over ? '' : 'none'; b.style.display = over && e.offsetWidth === e.clientWidth ? 'block' : 'none'; if (over) { b.style.height = h + 'px'; b.style.transform = `translateY(${e.offsetTop + 6 + (H - 12 - h) * e.scrollTop / (all - H)}px)`; } };
    new MutationObserver(draw).observe(e, { attributes: true, attributeFilter: ['class'] }); e.addEventListener('scroll', draw, { passive: true }); addEventListener('resize', draw);
  }
  setInterval(drawQuality, 700); Pal.apply();
}
// show: rebuild the title scene there. Without it the change waits for the next sector to load.
function setTheatre(id, show) { TH = theatre(id); store.set('theatre', TH.id); if (show) { followRun(); plainStart(); drawDiff(); toTitle(); Post.flash(C.cool, .22); } drawMenus(); }
const drawDiff = () => document.querySelectorAll('#diff button').forEach((b, i) => press(b, i === G.diff));
function drawMenus() {
  const won = store.get('won', {}), saved = Saves.all(), run = Saves.best(); $('contBtn').hidden = !run; if (run) $('contBtn').querySelector('small').textContent = (run.th === TH.id ? '' : theatre(run.th).name + ', ') + Saves.stage(run);
  document.querySelectorAll('.cols button').forEach(b => { const s = b.parentNode.dataset.side, o = s === 'you' ? 'foe' : 'you', p = Pal.by(b.dataset.id), taken = Pal.cur[o] === p.id, t = taken ? `${p.name}: Swap Sides` : p.name; press(b, Pal.cur[s] === p.id); b.classList.toggle('taken', taken); b.dataset.tip = t; b.setAttribute('aria-label', t); });
  document.querySelectorAll('#maps button:not(.dice)').forEach(b => { const T = theatre(b.dataset.th), w = won[T.id]; press(b, T === TH); drawChart(b.firstChild, T); b.lastChild.hidden = w === undefined; b.dataset.tip = `${T.name}: ${Saves.begun(saved[T.id]) ? `Saved at ${Saves.stage(saved[T.id])}` : DIFF[w] ? `Conquered on ${DIFF[w].name}` : T.tag}`; });
  $('thName').textContent = TH.name; $('thTag').textContent = TH.tag; drawQuality();
}
function drawQuality() {
  const { mode, level, gov, name } = Quality, fps = Math.round(gov.fps);
  document.querySelectorAll('.gfx button').forEach(b => { const q = b.dataset.q; press(b, q === String(mode)); b.classList.toggle('live', mode === 'auto' && q === String(level)); });
  if (!$('pause').classList.contains('on')) return; const all = c => document.querySelectorAll(c);
  all('.now').forEach(e => { e.textContent = `${mode === 'auto' ? `Auto Is Using ${QUALITY[level].name}` : `Fixed at ${QUALITY[level].name}`}${fps ? `, ${fps} Frames per Second` : ''}. Drawn by ${name}.`; });
  all('.tip').forEach(e => { e.textContent = Quality.soft ? 'This Browser Is Drawing Without a Graphics Card. Turn on Hardware Acceleration in Its Settings.' : Quality.modest && !matchMedia('(pointer: coarse)').matches ? 'That Is the Built-In Graphics Chip. If This Computer Also Has a Graphics Card, Set This Browser to High Performance in the System Graphics Settings, Then Restart It.' : ''; });
}

/* Keep My Sieges. On claude.ai the game runs inside another page, and there an iPhone or iPad forgets every siege once the browser closes. At its own address it keeps them.
   So these players are met at the gate with the way there. Stay Here lifts the gate, and the button in the corner shows the card again. It has to be a plain link: claude.ai opens those outside its page, and nothing else.
   On My Home Screen. At its own web address the game can have an icon, as an app has. Opened from there it fills the screen, and Safari never clears its saves away,
   as it does with those of a page after a week without a visit. There is nothing to offer inside another page, on a computer, or once it was opened from that icon. (By size, because an iPhone or iPad can say it is a Mac.) */
const homely = () => { const apple = Quality.apple && Quality.phone; return self !== top ? apple ? 'away' : '' : navigator.standalone || matchMedia('(display-mode: standalone)').matches ? '' : apple ? Math.min(screen.width, screen.height) < 600 ? 'iphone' : 'ipad' : /Android/.test(navigator.userAgent) ? 'android' : ''; };
function offerHome() { const on = homely(), b = $('homeBtn'); b.hidden = !on; if (on !== 'away') return; b.firstChild.innerHTML = '<path d="M11.500 3H17v5.500M17 3l-8 8M8 4.500H3.500v12h12V12"/>'; b.lastChild.textContent = 'Keep My Sieges'; }
function openHome() { drawHome(); $('home').classList.add('on'); }
function shutHome() { $('home').classList.remove('on'); if (self !== top) store.set('told', 1); } // told: not twice in one visit. An iPhone forgets this too, so the next visit starts with it again
// The steps are Apple's own for iOS 26 and 27. An iPhone hides Share behind three dots or, from iOS 27 on, behind three lines. An iPad shows Share, and hides the rest of its list.
function drawHome() {
  const on = homely() || 'iphone', away = on === 'away', icon = (what, d) => `<svg viewBox="0 0 24 24" role="img" aria-label="${what}"><path d="${d}"/></svg>`, dots = (what, d) => `<svg viewBox="0 0 24 24" role="img" aria-label="${what}"><path stroke-width="3.600" d="${d}"/></svg>`, share = icon('Share', 'M12 15V3M7.500 7 12 2.500 16.500 7M8 10.500H5.500V21h13V10.500H16');
  const steps = { iphone: [`Tap the Share Button ${share} in Safari. It May Be Behind ${icon('Three Lines', 'M3 6.500h18M3 12h18M3 17.500h11')} or ${dots('Three Dots', 'M5 12v.01M12 12v.01M19 12v.01')}.`, 'Scroll Down to \u201cAdd to Home Screen\u201d, Then Tap \u201cAdd\u201d.'], ipad: [`Tap the Share Button ${share} in Safari, Then \u201cView More\u201d.`, 'Choose \u201cAdd to Home Screen\u201d, Then \u201cAdd\u201d.'], android: [`Tap the Browser\u2019s Menu ${dots('Three Dots', 'M12 5v.01M12 12v.01M12 19v.01')}.`, 'Choose \u201cAdd to Home Screen\u201d or \u201cInstall App\u201d.'] }[on] || [];
  $('homeH').textContent = away ? 'Keep My Sieges' : 'On My Home Screen'; $('homeWhy').textContent = away ? 'This Page Forgets Your Sieges Once the Browser Closes. At Lightkeep\u2019s Own Address They Stay, and the Game Can Have Its Own Icon.' : 'Lightkeep Can Have Its Own Icon, Just Like an App. Then It Fills the Whole Screen, and Your Sieges Are Safe There.';
  $('homeSteps').hidden = away; $('homeThere').hidden = !away; $('homeClose').textContent = away ? 'Stay Here' : 'Got It'; $('homeClose').classList.toggle('go', !away); $('homeNote').textContent = (away ? '' : 'The Icon Starts Fresh. ') + 'Sieges You Began Here Stay Here.';
  $('homeSteps').innerHTML = [...steps, 'From Now On, Open Lightkeep With Its Icon.'].map(s => `<li>${s}</li>`).join(''); $('homeIcon').src = 'icons/icon-192.png'; // only fetched when someone looks
  $('homeNote').hidden = on === 'android' || !(Saves.best() || store.get('best', 0) || Object.keys(store.get('won', null) || {}).length); // on an iPhone or iPad the icon has a storage of its own
}
