'use strict';
/* Lightkeep graphics quality. Five levels, chosen automatically from the measured frame rate. The player can fix any of the
   first four; Lite is a safety net that only Auto uses, for computers that would otherwise struggle.

   px      most pixels drawn per frame (the picture is scaled up to fill the window)
   s       anti-aliasing samples
   mirror  reflections in water and wet stone
   shadow  shadow map size, 0 = none
   lite    reflections and shadows take turns, each refreshed every other frame
   fx      share of sparks, rubble, dust and weather
   flat    plain night sky without clouds, and no light streaks */
const QUALITY = [
  { name: 'Ultra', px: 3.7e6, s: 4, mirror: 1, shadow: 2048, lite: 0, fx: 1, flat: 0 },
  { name: 'High', px: 1.7e6, s: 4, mirror: 1, shadow: 2048, lite: 0, fx: 1, flat: 0 },
  { name: 'Med', px: 1.1e6, s: 2, mirror: 1, shadow: 1536, lite: 1, fx: .8, flat: 0 },
  { name: 'Low', px: .72e6, s: 2, mirror: 1, shadow: 1024, lite: 1, fx: .55, flat: 0 },
  { name: 'Lite', px: .42e6, s: 0, mirror: 0, shadow: 0, lite: 1, fx: .3, flat: 1 }
];

// Decides when to change level. It only sees numbers, so it can be tested with made-up computers and phones (dev/slowpc.js).
// Aim: hold 60 frames a second, or 30 where a battery saver allows no more. Step down when it is really slow, climb back soon, and never fight a limit that isn't the graphics chip.
// Medium looks far better than Low, so it is judged by its average over five seconds, and 50 frames a second is good enough to stay.
// Single frames prove nothing: on a 120 Hz phone they wobble between 8, 17 and 25 ms all the time.
class Governor {
  constructor(level, cost, phone = false) { this.cost = cost; this.phone = phone; this.last = QUALITY.length - 1; this.top = phone ? 1 : 0; /* the best level it may choose. On a phone Ultra looks the same as High, and on a tablet it doubles the work, while a 60 Hz screen hides how hard that is */ this.fast = false; this.reset(level); }
  reset(level) { this.level = this.from = level; this.pinned = this.held = false; this.time = this.down = this.fps = this.gpu = this.before = this.off = this.lo = this.hi = 0; this.forget(); this.clear(1200); }
  forget() { this.delay = {}; this.fit = {}; this.left = {}; this.load = {}; this.until = this.lessons = 0; } // what it has learned about each level only holds for one window size
  clear(wait) { this.wait = wait; this.sum = this.sq = this.n = this.slow = this.quick = this.brisk = this.bad = this.good = this.calm = 0; this.past = []; }
  // ms: time since the last frame. gpu: measured graphics time or 0. restful: true when a brief hitch wouldn't matter. busy: ms of this frame that went on loading. battle: the heaviest part of the game, the real test of a level. Returns true if the level changed.
  feed(ms, gpu, restful, busy = 0, battle = false) {
    if (gpu) this.gpu = gpu; this.time += ms; this.fit[this.level] = (this.fit[this.level] || 0) + (battle ? ms : ms / 8); if (this.wait > 0) { this.wait -= ms; return false; }
    const t = Math.max(1, Math.min(ms, 100) - busy); // one long stall is a hitch, not a slow machine
    this.sum += t; this.sq += t * t; this.n++; if (t > 23) this.slow++; if (ms < 12) this.quick++; if (ms < 28) this.brisk++; if (this.sum < 1000 || this.n < 6) return false;
    const avg = this.sum / this.n, rough = this.slow / this.n, steady = this.sq / this.n - avg * avg < 9, free = this.brisk > this.n * .2; this.past.push([this.sum, this.n]); if (this.past.length > 5) this.past.shift();
    const secs = this.past.length, mean = this.past.reduce((s, p) => s + p[0], 0) / this.past.reduce((s, p) => s + p[1], 0); this.fps = 1000 / avg; this.fast = this.fast || this.quick > this.n * .1; this.sum = this.sq = this.n = this.slow = this.quick = this.brisk = 0; this.calm++; // one frame in ten under 12 ms: the screen is faster than 60 Hz
    if (this.pinned) return false; // pinned: the player has chosen this level
    if (this.held) { this.off = free ? this.off + 1 : 0; if (this.off > 2) { this.held = false; this.off = this.before = 0; this.clear(0); return false; } } // a battery saver never lets a quick frame through, so several of them mean it is off
    if (avg <= (this.held ? 35 : 19.4)) this.before = 0;
    const kind = this.held || this.level === 2 || this.phone && this.level > 2; this.bad = avg > (this.held ? 45 : kind ? 28 : 19.4) ? this.bad + 1 : 0;
    const same = !this.phone && this.before > 0 && mean > this.before * .93 && !(this.gpu >= 9.5); // on a computer: no faster than where it began, and the chip, if it tells, has little to do
    if (this.bad > 1 || (kind ? secs > 4 && mean > (this.held ? 37 : 23) : avg > 28)) return this.sink(avg, mean, secs, steady, same);
    if (same && !this.gpu && mean > 19.4 && this.level - this.from > 1 && secs > 4) { this.learn(mean); return this.go(this.from); } // a 50 Hz screen, say: two levels down and nothing gained
    return this.rise(avg, mean, rough, restful, busy, battle, steady);
  }
  // Too slow: go down a level, unless that is known not to help.
  sink(avg, mean, secs, steady, same) {
    const at30 = v => v > 31 && v < 36; this.good = this.calm = 0; if (this.time < this.until && avg > this.lo * .85 && avg < this.hi * 1.15 && (steady || !this.phone)) { this.until = Math.max(this.until, this.time + 3e5); return false; } // at this speed the lower levels are known to be no faster
    if (this.level === this.last) {
      // Nowhere left to go. Only a steady 30 even here means a battery saver, and never while the chip says it is working flat out.
      // (A chip that slows itself down to save power also reads high. That is found out when so much work could never have fitted the speed seen higher up.)
      const flatOut = this.gpu > 17 && !(this.before && this.gpu * this.cost(this.from) / this.cost(this.level) > this.before * 1.6);
      if (!this.held && this.bad > 2 && steady && at30(avg) && !flatOut) { const back = at30(this.before); this.held = true; this.before = 0; if (back) return this.go(this.from); this.clear(0); return false; } // from now on 30 is the aim
      if (secs > 2 && same) { this.learn(mean); return this.go(this.from); } return false; // a computer that is no faster down here gets its picture back. A phone struggling along at 25 stays put: more work would only make it hotter
    }
    if (this.gpu && this.gpu < 9.5 && !this.phone && !(same && steady && at30(avg) && at30(this.before))) { this.bad = 0; return false; } // the chip has time to spare for 60 a second, so it isn't the problem: a capped display or a busy processor. Phones misreport this, so there only the frame rate counts
    if (!this.before) { this.before = avg; this.from = this.level; }
    // Failed within 15 seconds of being tried: wait longer each time before the next try. Fine for a while first: try again soon.
    // Only battle counts in full. In calmer moments, when levels are tried, even one that is hopeless in battle looks fine.
    // Where it shows when things get lighter (a timer, or a fast screen that isn't at its limit) the wait may grow quickly. Elsewhere trying is the only way to find out, so it stays short for the first three minutes. After that a level that misses by far waits longest.
    const L = this.level, was = this.delay[L] || 0, shows = this.gpu && !this.phone || this.fast && this.load[L] > 10, far = avg > (this.held ? 48 : 44);
    this.delay[L] = this.fit[L] > 15e3 ? 0 : L < 2 ? Math.min(1800, was * 3 || (this.phone ? 300 : 60)) : shows ? Math.min(600, was * 2.5 || 30) : was < 90 ? was + 30 : Math.min(far ? 600 : 300, was * (far ? 4 : 2)); this.fit[L] = 0; this.left[L] = this.down = this.time;
    const to = this.level + (avg > 44 ? 2 : 1); return this.go(Math.min(this.last, this.level < 2 ? Math.min(2, to) : to)); // never past Medium without trying it
  }
  // Quick enough: go up a level when that looks promising.
  rise(avg, mean, rough, restful, busy, battle, steady) {
    const up = this.level - 1, high = up < 2; this.good = busy ? 0 : (this.phone && this.fast && high ? avg <= 10 : avg <= 17.9 && rough <= .04) ? this.good + 1 : Math.max(0, this.good - 1); if (up < this.top || busy) return false;
    const room = this.gpu * this.cost(up) / this.cost(this.level), load = !this.phone && this.gpu || mean; // room: the graphics time one level up would take, 0 where it isn't known
    const wait = restful && load < this.load[up] * .85 ? 12 : this.delay[up] || 12, gone = (this.time - (this.left[up] || 0)) / 1e3; // seconds. No need for a long wait once things run clearly lighter than they did at the last try (calm moments are compared with calm moments)
    if (gone < wait || this.time - this.down < 12e3) return false;
    if (high) { if (this.held || !restful || !(this.phone ? room < 15 && this.good >= (this.fast ? 20 : 12) : room ? room < 11.8 && this.good > 2 : this.good > 11)) return false; } // a fast phone must hold 100 a second before it tries High
    else if (this.calm < 3 || mean > (this.held ? 35 : steady ? 21.4 : 20.4) /* an even 20.8 ms is a 48 Hz screen, not a slow chip */ || !this.phone && room > (this.held ? 28 : up > 2 ? 13 : 15.5) || !restful && (battle || wait > 100 || gone < Math.max(75, wait))) return false; // a computer that can tell it would fail doesn't try, and a level that keeps failing is only tried in calm moments
    if (restful) this.load[up] = load; return this.go(up);
  }
  learn(speed) { const fresh = this.time > this.until; this.lo = fresh ? speed : Math.min(this.lo, speed); this.hi = fresh ? speed : Math.max(this.hi, speed); this.until = this.time + 6e5 * ++this.lessons; }
  go(l) { if (l === this.level) return false; this.level = l; this.clear(700); return true; }
}

const Quality = (() => {
  const gl = renderer.getContext(), gpuName = (() => { try { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch { return ''; } })();
  const nice = (/^ANGLE \([^,]+, (?:ANGLE Metal Renderer: )?(.+?)(?: \(0x| Direct3D| OpenGL|, |\)$)/.exec(gpuName) || [0, gpuName.replace(/, or similar$/, '')])[1].replace(/\((?:R|TM|C)\)/gi, '').replace(/\s+/g, ' ').trim() || 'unknown graphics';
  const apple = /^Apple/.test(navigator.vendor || ''), ios = apple && navigator.maxTouchPoints > 1; // Safari's engine; and on an iPhone or iPad. An iPad says it is a Mac, and with a keyboard case it even says it has a mouse
  const soft = /swiftshader|basic render|llvmpipe|software/i.test(gpuName), modest = /intel(?!.*\barc\b)|mali|adreno|powervr|videocore/i.test(gpuName) || ios, middling = /apple|radeon(\(tm\))? (vega \d+ )?graphics|\bmx\d{3}\b|iris/i.test(gpuName) || !gpuName;
  const ua = navigator.userAgent, phone = ios || /android|iphone|ipad|ipod|mobile/i.test(ua) || matchMedia('(pointer: coarse)').matches && !/windows|cros/i.test(ua); // phones and tablets always start on Medium, whatever chip they name and wherever they ended up last time
  const guess = soft ? 4 : phone || modest ? 2 : middling ? 1 : 0, area = () => Math.max(1, innerWidth * innerHeight), ratio = i => Math.min(devicePixelRatio || 1, 2, Math.sqrt(QUALITY[i].px / area()));
  const cost = i => { const q = QUALITY[i]; return area() * ratio(i) ** 2 / 1e6 * (1 + q.s * .16) * (q.lite ? .62 : 1) * (q.flat ? .85 : 1) + .18 * (1 + (q.mirror + (q.shadow ? .6 : 0)) * (q.lite ? .5 : 1)); }; // relative weight of each level, fitted to measurements
  const memo = 'gfx.' + nice, known = store.get(memo, null); let mode = store.get('gfx.mode', 'auto'); if (!(mode >= 0 && mode < 4)) mode = 'auto'; const gov = new Governor(typeof known === 'number' && QUALITY[known] && !phone ? known : guess, cost, phone); if (mode !== 'auto') gov.level = mode;
  // A level that is too heavy can make a phone close the page, on this visit and on every one after it. So a note is left while a level is new, and taken away once it has held for 12 seconds,
  // the first battle included, or when the player leaves. If it is still there at the start, the last visit died: begin one level lower, and leave the heavy one alone for ten minutes of play.
  let proven = 9, trial = 0, fought = false, barred = 0; const died = store.get('gfx.trying', null), fell = Number.isInteger(died) && QUALITY[died] ? died : -1, note = () => { trial = 12e3; store.set('gfx.trying', gov.level); }, clean = () => { if (trial) store.set('gfx.trying', null); trial = 0; };
  if (fell >= 0) { if (mode !== 'auto' && mode <= fell) { mode = 'auto'; store.set('gfx.mode', mode); } const low = Math.min(gov.last, fell + 1); if (mode === 'auto') { gov.level = gov.from = Math.max(gov.level, low); gov.top = low; barred = 6e5; } console.warn(`The last visit ended on ${QUALITY[fell].name}, so this one starts on ${QUALITY[gov.level].name}.`); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) clean(); else if (gov.level < proven) note(); }); addEventListener('pagehide', clean);
  // Real graphics-chip time, where the browser offers it.
  let ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), lost = false; const waiting = [], recent = []; let open = null, count = 0, gpuMs = 0, saved = known, size = area();
  function apply() { const q = QUALITY[gov.level]; if (gov.level < proven && !document.hidden) note(); Post.lite = !!q.lite; Post.shadow = q.shadow; Post.fx = q.fx; Post.flat = !!q.flat; U.uFlat.value = q.flat; Weather.density(q.fx); Post.resize(Math.max(1, innerWidth), Math.max(1, innerHeight), ratio(gov.level), q.s); U.uMirrorOn.value = q.mirror; recent.length = 0; gpuMs = gov.gpu = 0; }
  // A phone that was away for long may never give the picture back. The siege is saved at the start of every round, so offer to load it again.
  let gone, lostAt = -1e9, twice = false; function giveUp() { if (!lost) return; if (document.hidden) { gone = setTimeout(giveUp, 2000); return; } const e = $('load'); e.innerHTML = '<div><p>The Picture Was Lost While You Were Away</p><button class="go" style="margin-top:18px">Bring It Back</button></div>'; e.querySelector('button').onclick = () => location.reload(); document.body.classList.remove('ready'); }
  // If the graphics driver resets, hold the battle, then carry on one level lower.
  canvas.addEventListener('webglcontextlost', () => { const n = performance.now(); twice = n - lostAt < 6e4; lostAt = n; lost = true; togglePause(true); clearTimeout(gone); gone = setTimeout(giveUp, 5000); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; clearTimeout(gone); document.body.classList.add('ready'); open = null; waiting.length = 0; ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (twice && mode !== 'auto') { mode = 'auto'; store.set('gfx.mode', mode); } /* lost twice within a minute: the chosen level is too much for this device */ if (mode === 'auto') gov.reset(Math.min(gov.last, gov.level + 1)); apply(); drawQuality(); });
  return {
    gov, name: nice, soft, modest, phone, apple, get mode() { return mode; }, get level() { return gov.level; }, get timer() { return !!ext; }, apply,
    resized() { const a = area(); if (Math.abs(a - size) > size * .15) { size = a; gov.forget(); } gov.clear(900); apply(); }, // turning a phone round changes nothing it has learned
    set(m) { mode = m; store.set('gfx.mode', m); if (m === 'auto') { const l = gov.level; gov.reset(l); } else gov.level = m; gov.clear(500); apply(); },
    begin() { if (!ext || lost || open || count++ % 5 || waiting.length > 4) return; open = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, open); },
    end() {
      if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); waiting.push(open); open = null; } if (!waiting.length || lost) return; const q = waiting[0]; if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return; waiting.shift(); const bad = gl.getParameter(ext.GPU_DISJOINT_EXT), ns = gl.getQueryParameter(q, gl.QUERY_RESULT); gl.deleteQuery(q);
      if (!bad && ns > 0) { recent.push(ns / 1e6); if (recent.length > 9) recent.shift(); if (recent.length > 3) gpuMs = [...recent].sort((a, b) => a - b)[recent.length >> 1]; }
    },
    frame(ms, restful, loading, battle) {
      if (battle && !fought) { fought = true; note(); } if (trial && (trial -= ms) <= 0) { trial = 0; proven = Math.min(proven, gov.level); store.set('gfx.trying', null); } if (barred && (barred -= ms) <= 0) { barred = 0; gov.top = phone ? 1 : 0; }
      if (mode !== 'auto') { gov.gpu = gpuMs; const l = gov.level, p = gov.pinned; gov.pinned = true; gov.feed(ms, gpuMs, false); gov.pinned = p; gov.level = l; return; } if (gov.feed(ms, gpuMs, restful, loading ? 12 : 0, battle)) { apply(); drawQuality(); } if (gov.calm === 8 && saved !== gov.level) store.set(memo, saved = gov.level); }
  };
})();
