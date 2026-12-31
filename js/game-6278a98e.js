'use strict';
/* Lightkeep: phases, combat, enemy AI, cinematics, input and HUD. */


const DIFF = [{ name: 'Relaxed', fire: .62, time: 1.3, hp: .8, pts: .7 }, { name: 'Standard', fire: 1, time: 1, hp: 1, pts: 1 }, { name: 'Brutal', fire: 1.45, time: .82, hp: 1.25, pts: 1.6 }];
const G = {
  state: 'boot', t: 0, sector: 1, round: 1, score: 0, diff: DIFF[store.get('diff', 1)] ? store.get('diff', 1) : 1, shots: [], ships: [], runners: [], pylons: [], links: [], core: null, home: null,
  combo: 0, strike: 0, beam: null, timer: 0, tMax: 1, left: 0, piece: null, next: null, rot: 0, paused: false, slow: 1, vt: 0, stats: null, lastSec: 99, held: false, fireGap: 0, rockets: []
};
const now = () => U.uTime.value;
const panOf = x => clamp(x / 20, -.7, .7);

/* ---------- camera rig ---------- */
const rig = { pos: V3(0, 20, 30), look: V3(0, 0, 0), wantP: V3(0, 20, 30), wantL: V3(), rate: 2.4, shake: 0, cine: null };
// A phone on its side is all width and hardly any height. There the clock and the hints stand to the left of the field (.squat in the CSS), and the camera comes closer and looks down more steeply.
let squat = false; const room = { x0: 0, x1: 1, y0: 0, y1: 1 }; // and the part of the screen that is left for the field, in pixels
function measure() {
  squat = innerHeight < 420 && innerWidth > innerHeight * 1.7; const mark = () => document.body.classList.toggle('squat', squat); mark(); if (!squat) return;
  const box = q => document.querySelector(q).getBoundingClientRect(); room.x0 = box('#hint').right + 4; room.x1 = box('.tr').right; room.y0 = box('.tl').top + 4; room.y1 = box('#lance').top - 7; if (near() > 30) { squat = false; mark(); } // clearly farther away than the usual 29: then the usual layout is the better one. As close, or nearly, this one covers less of the land
}
const near = () => Math.max(17.5 * innerHeight / Math.max(60, room.y1 - room.y0), 43 * innerHeight / Math.max(200, room.x1 - room.x0)); // how close it can come with all the land in that room
function pose(name) { // where the camera stands, what it looks at, and how far the picture then moves right and down
  const a = camera.aspect, k = 2 * Math.tan(camera.fov * PI / 360) * a;
  if (squat) { // the numbers come from fitting the land into that room, and in battle the enemy and your keeps. There the foot of the land may lie under the controls
    const H = innerHeight, h = Math.max(60, room.y1 - room.y0), x = (room.x0 + room.x1 - innerWidth) / 2, y = (room.y0 + room.y1 - H) / 2, [vz, vd] = TH.view || [0, 0];
    if (name === 'build') { const D = near(); return [V3(0, D * .927, 12.9 + D * .375), V3(0, 0, 12.9), x, y + .48 * H / D]; }
    const D = .654 * (43 + vd) * H / (h + 24); return [V3(0, D * .633, vz + D * .774), V3(0, 0, vz), x, y + 1.58 * H / D];
  }
  if (name === 'build') { const D = Math.max(29, 37 / k); return [V3(0, D * .87, 12.9 + D * .5), V3(0, 0, 12.9)]; }
  const [vz, vd] = TH.view || [0, 0], D = Math.max(43, 41 / k + 6) + vd; return [V3(0, D * .63, 3.4 + vz + D * .77), V3(0, 0, 3.4 + vz)];
}
function goPose(n, rate = 2.4) { rig.cine = null; const [p, l, x = 0, y = 0] = pose(n); rig.sx = x; rig.sy = y; rig.wantP.copy(p); rig.wantL.copy(l); rig.rate = rate; rig.name = n; }
const shake = a => { rig.shake = Math.min(1.4, rig.shake + a * (calm ? .15 : 1)); };
function updateCamera(dt) {
  if (rig.cine) rig.cine(dt); else { const k = 1 - Math.exp(-dt * rig.rate); rig.pos.lerp(rig.wantP, k); rig.look.lerp(rig.wantL, k); }
  rig.shake = Math.max(0, rig.shake - dt * 1.7); const s = rig.shake * rig.shake * .9, t = performance.now() / 1000;
  const par = G.state === 'title' || rig.cine || mouse.touch ? 0 : rig.name === 'build' ? .2 : .6;
  camera.position.set(rig.pos.x + (Math.sin(t * 47) + Math.sin(t * 31.3)) * .5 * s + mouse.nx * par, rig.pos.y + (Math.sin(t * 53) + Math.sin(t * 37.7)) * .5 * s, rig.pos.z + Math.sin(t * 41) * .4 * s - mouse.ny * par * .5);
  camera.up.set(Math.sin(t * 29) * s * .02, 1, 0); camera.lookAt(rig.look); camera.updateMatrixWorld();
}

let fortH = 0, lift = null, slide = 0, liftKey = ''; new ResizeObserver(e => { fortH = e[0].target.offsetHeight; }).observe($('fort'));
function updateLift(dt) { // the title's controls cover the foot of the screen, so the picture slides up by half their height
  const want = G.state === 'title' && !Gate.shut ? ($('fort').offsetHeight || fortH) * .5 : rig.cine ? 0 : -(rig.sy || 0), side = rig.cine ? 0 : rig.sx || 0, q = Math.min(1, dt * 3.5); lift = lift === null ? want : lift + (want - lift) * q; slide += (side - slide) * q; if (!want && Math.abs(lift) < .5) lift = 0; if (!side && Math.abs(slide) < .5) slide = 0;
  const key = `${innerWidth} ${innerHeight} ${lift.toFixed(1)} ${slide.toFixed(1)}`; if (key === liftKey) return; liftKey = key; if (lift || slide) camera.setViewOffset(innerWidth, innerHeight, -slide, lift, innerWidth, innerHeight); else camera.clearViewOffset();
}

/* ---------- pointer ---------- */
const mouse = { nx: 0, ny: 0, x: 0, z: 8, down: false, touch: false, over: false }; const ray = new THREE.Raycaster();
const groundAt = (y = 0) => { const o = ray.ray.origin, d = ray.ray.direction; if (Math.abs(d.y) < 1e-4) return; const t = (y - o.y) / d.y; if (t > 0) { mouse.x = clamp(o.x + d.x * t, -24, 24); mouse.z = clamp(o.z + d.z * t, -24, 22); } };
function track(e) { const r = canvas.getBoundingClientRect(); mouse.nx = (e.clientX - r.left) / r.width * 2 - 1; mouse.ny = 1 - (e.clientY - r.top) / r.height * 2; mouse.touch = e.pointerType === 'touch' || e.pointerType === 'pen'; mouse.over = true; aim(); }
function aim() {
  const lift = mouse.touch && (G.state === 'repair' || G.state === 'place') ? Math.max(.14, 88 / innerHeight) : 0; /* at least 44px above the finger, or it hides the piece */ ray.setFromCamera({ x: mouse.nx, y: mouse.ny + lift }, camera); G.snap = null;
  if (G.state === 'combat') {
    const p = V3(); for (const q of [...G.pylons, G.core]) { if (!q || !q.live) continue; for (let h = .6; h < (q.kind === 'core' ? 5.4 : 5); h += .9) if (ray.ray.distanceSqToPoint(p.set(q.x, h, q.z)) < (q.kind === 'core' ? 4.6 : 1.1)) { mouse.x = q.x; mouse.z = q.z; G.snap = q; return; } }
    for (const [x, z, h, r] of TH.aimAt || []) if (ray.ray.distanceSqToPoint(p.set(x, h, z)) < r * r) { mouse.x = x; mouse.z = z; G.snap = TH; return; }
    for (const d of drifters) if (ray.ray.distanceSqToPoint(p.set(d.x, d.y + .4, d.z)) < d.r * d.r * .7) { mouse.x = d.x + d.vx; mouse.z = d.z + d.vz; G.snap = d; return; }
    // A big ship stands tall, so the water under the pointer lies well behind it. Pointing at any part of it aims at that part, at the waterline. It still has to be led.
    let near = 1.05, at = null; for (const q of G.ships) if (q.max > 2) { const b = q.body, sx = Math.sin(q.model.rotation.y), sz = Math.cos(q.model.rotation.y); for (let i = 0; i <= 6; i++) { const u = lerp(b.min.z, b.max.z, i / 6), top = i === 0 || i === 6 ? 1.3 : b.max.y; for (let h = .3; h < top; h += .55) { const e = Math.sqrt(ray.ray.distanceSqToPoint(p.set(q.x + sx * u, h, q.z + sz * u))); if (e < near) { near = e; at = [q.x + sx * u, q.z + sz * u]; } } } }
    if (at) { mouse.x = at[0]; mouse.z = at[1]; } else groundAt(.5);
  } else groundAt(G.state === 'repair' || G.state === 'place' ? .3 : 0);
}

/* ---------- pieces ---------- */
const SHAPES = { dot: [[0, 0]], i2: [[0, 0], [1, 0]], i3: [[0, 0], [1, 0], [2, 0]], l3: [[0, 0], [1, 0], [0, 1]], l4: [[0, 0], [1, 0], [2, 0], [0, 1]], j4: [[0, 0], [1, 0], [2, 0], [2, 1]], t4: [[0, 0], [1, 0], [2, 0], [1, 1]], s4: [[1, 0], [2, 0], [0, 1], [1, 1]], z4: [[0, 0], [1, 0], [1, 1], [2, 1]], i4: [[0, 0], [1, 0], [2, 0], [3, 0]], u5: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]], l5: [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]] };
const BAG = ['dot', 'dot', 'i2', 'i2', 'i2', 'i3', 'i3', 'i3', 'l3', 'l3', 'l3', 'l4', 'j4', 'l4', 'j4', 't4', 't4', 's4', 'z4', 'i4'];
const drawPiece = () => { const extra = G.sector > 1 ? ['u5', 'l5', 's4', 'z4', 't4'].slice(0, G.sector * 2) : []; let k; do k = pick([...BAG, ...extra]); while (k === G.lastKind); G.lastKind = k; let s = SHAPES[k]; for (let r = Math.floor(rand(4)); r--;) s = turn(s); return s; };
function turn(s) { const r = s.map(([x, z]) => [-z, x]), mx = Math.min(...r.map(c => c[0])), mz = Math.min(...r.map(c => c[1])); return r.map(([x, z]) => [x - mx, z - mz]); }
const ext = s => [Math.max(...s.map(c => c[0])) + 1, Math.max(...s.map(c => c[1])) + 1];
function cellsAt(s) { const [w, h] = ext(s), bx = Math.round(mouse.x - OX - w / 2), bz = Math.round(mouse.z - OZ - h / 2); return s.map(([x, z]) => [bx + x, bz + z]); }
const runnerAt = (x, z) => G.runners.some(r => r.cx === x && r.cz === z);
const free = (x, z) => inGrid(x, z) && map.type[idx(x, z)] === LAND && !map.wall[idx(x, z)] && !map.block[idx(x, z)] && !map.burn[idx(x, z)] && !runnerAt(x, z);
const SQ = [[0, 0], [1, 0], [0, 1], [1, 1]];
const cannonOk = c => c.every(([x, z]) => free(x, z) && map.terr[idx(x, z)]);

// No finger hits a square of ten pixels every time. So under a finger a piece moves over by one square where that makes it fit, or where it then closes a gap it just missed.
function magnet(s, fits, rep) {
  const [w, h] = ext(s), x = mouse.x - OX - w / 2, z = mouse.z - OZ - h / 2, X = Math.round(x), Z = Math.round(z); let best = null, top = -9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = s.map(([p, q]) => [X + a + p, Z + b + q]); if (!fits(c)) continue; const n = rep && G.gaps ? c.filter(q => G.gaps.has(idx(...q))).length : 0, v = Math.min(2, n) * 1.2 - Math.hypot(X + a - x, Z + b - z); if (v > top) { top = v; best = c; } }
  return best;
}
// A phase starts with the piece out at sea, where the last shot went. With a finger it starts at home instead: at a gap, or where a cannon fits.
let resting = null; // where a finger was still resting from the battle as building began. If it leaves without having moved, the piece comes home then
function bringHome() {
  if (!mouse.touch) return; if (down.size) { const p = down.get(who); resting = p && [p.clientX, p.clientY]; return; } resting = null; const k = G.home || homeKeep(), g = G.gaps && G.gaps.size ? [...G.gaps][0] : -1; if (G.state === 'repair') { mouse.x = g < 0 ? k.wx : wx(g % GW); mouse.z = g < 0 ? k.wz + 3 : wz((g / GW) | 0); return; }
  let near = 1e9; for (let z = 0; z < GH - 1; z++) for (let x = 0; x < GW - 1; x++) { const d = Math.hypot(x - k.x, z - k.z - 1); if (d < near && cannonOk(SQ.map(([a, b]) => [x + a, z + b]))) { near = d; mouse.x = wx(x) + .5; mouse.z = wz(z) + .5; } }
}
function updateGhost() {
  const rep = G.state === 'repair' && G.piece, pl = G.state === 'place' && G.left > 0; ghost.g.visible = !!(rep || pl) && !G.paused; if (!ghost.g.visible) return;
  const s = rep ? G.piece : SQ, fits = c => rep ? c.every(q => free(...q)) : cannonOk(c); let cs = cellsAt(s), ok = fits(cs); if (mouse.touch) { const c = magnet(s, fits, rep); if (c) { cs = c; ok = true; } } G.ghostOk = ok; G.ghostCells = cs;
  ghost.cells.forEach((c, i) => {
    const q = cs[i]; c.visible = !!q; if (!q) return; const good = rep ? free(...q) : ok, col = !good ? C.red : ok ? C.ice : C.amber;
    c.position.x += (wx(q[0]) - c.position.x) * .55; c.position.z += (wz(q[1]) - c.position.z) * .55; c.position.y = .12 + Math.sin(performance.now() / 180) * .05; if (Math.hypot(wx(q[0]) - c.position.x, wz(q[1]) - c.position.z) > 5) c.position.set(wx(q[0]), .1, wz(q[1]));
    c.m.color.copy(col).multiplyScalar(ok ? .3 : .4); c.e.color.copy(rep && !ok ? C.ice : col).multiplyScalar(ok ? 1.05 : 1.2); /* a bright outline even where it is blocked: red on the red gaps, nobody finds it */ c.scale.y = pl ? .7 : 1;
  });
}
function refreshTerritory(from) {
  const lit = map.nodes.map(n => n.on), r = computeTerritory(); G.terr = r; if (from) fillFrom = { x: from[0], z: from[1], t: now() };
  computeLeak(G.leakAt = G.state !== 'repair' ? null : r.sealed ? nextKeep() : rescueKeep()); G.gaps = new Set(); if (G.leakAt && !G.leakAt.sealed) { const c = []; gapsOf(G.leakAt, c); G.gaps = new Set(c); if (mouse.touch) for (const i of c) map.leak[i] = 2; } /* on a small screen every gap lights up, not only the one the trail runs through */ groundU.uLeakC.value.set(...(r.sealed ? [1, .56, .08] : [1, .05, .03])); updateWalls(); // red: seal this or lose. gold: another keep is nearly yours
  if (from && G.state === 'repair') map.nodes.forEach((n, i) => { if (n.on && !lit[i]) { pop(wx(n.x), 2, wz(n.z), 'Lantern lit', 'big'); ripple(wx(n.x), wz(n.z), C.gold, 1); fx.sparks(wx(n.x), .9, wz(n.z), 40, { col: C.gold, sp: 5, g: 3 }); } });
  return r;
}
// With nothing sealed, any keep will save the day. While there is time to mend it, the trail leads out of the keep that has been defended, the one with the cannons. After that, out of the one that needs the fewest bricks.
function rescueKeep() { const guns = k => map.cannons.filter(c => Math.hypot(c.x - k.x, c.z - k.z) < 8).length; let best = G.home || homeKeep(); for (const k of map.keeps) if (guns(k) > guns(best)) best = k; let n = bricksFor(best); if (n < 12 && n * 1.6 + 2 < G.timer) return best; for (const k of map.keeps) if (k !== best) { const b = bricksFor(k); if (b < n) { best = k; n = b; } } return best; }
// How many more bricks would shut a keep in: the narrowest cut between it and open ground. Each pass finds one more way out that shares no cell with those before it.
function bricksFor(k, most = 12, cells, may) { // cells: filled with the very places those bricks have to go. may: says which cells may be used, instead of any
  const N = GW * GH, thru = new Int16Array(N), flow = new Int16Array(N * 4), step = [1, -1, GW, -GW], core = [0, 1, GW, GW + 1].map(d => idx(k.x, k.z) + d);
  const near = (i, d) => { const x = i % GW, z = (i / GW) | 0; return d === 0 ? x < GW - 1 : d === 1 ? x > 0 : d === 2 ? z < GH - 1 : z > 0; }, open = i => map.type[i] === LAND && !map.wall[i], rim = i => i % GW === 0 || i % GW === GW - 1 || i >= N - GW;
  const solid = i => map.block[i] || map.burn[i] || runnerAt(i % GW, (i / GW) | 0) || may && !may(i); // no brick can go here, so any number of ways may share it
  for (let n = 0; n < most; n++) {
    const from = new Int32Array(N * 2).fill(-1), q = core.map(i => i * 2 + 1); let end = -1; for (const v of q) from[v] = v; // even: entering a cell. odd: leaving it
    for (let h = 0; h < q.length && end < 0; h++) {
      const v = q[h], i = v >> 1, go = u => { if (from[u] < 0) { from[u] = v; q.push(u); } };
      if (v & 1) { if (rim(i)) end = v; for (let d = 0; d < 4 && end < 0; d++) if (near(i, d)) { const j = i + step[d]; if (map.type[j] !== LAND) end = v; else if (open(j)) go(j * 2); } if (thru[i] > 0) go(i * 2); }
      else { if (solid(i) || thru[i] < 1) go(v + 1); for (let d = 0; d < 4; d++) if (near(i, d) && flow[(i + step[d]) * 4 + (d ^ 1)] > 0) go((i + step[d]) * 2 + 1); }
    }
    if (end < 0) { if (cells) for (let i = 0; i < N; i++) if (from[i * 2] >= 0 && from[i * 2 + 1] < 0) cells.push(i); return n; } for (let v = end; from[v] !== v; v = from[v]) { const u = from[v], a = u >> 1, b = v >> 1; if (a === b) thru[a] += u & 1 ? -1 : 1; else if (u & 1) flow[a * 4 + step.indexOf(b - a)]++; else flow[b * 4 + step.indexOf(a - b)]--; }
  } return most;
}
// The squares that would shut a keep in, as the player sees them: the holes where a wall stood before. Only where that takes no more bricks than the narrowest way of all; otherwise that way.
const stood = new Uint8Array(GW * GH);
function gapsOf(k, out) {
  const n = bricksFor(k), c = []; if (n >= 12) return; const stuck = i => map.burn[i] || map.block[i] === 2 || runnerAt(i % GW, (i / GW) | 0), beside = i => { const x = i % GW, z = (i / GW) | 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (inGrid(x + a, z + b)) { const j = idx(x + a, z + b); if (stood[j] && stuck(j)) return true; } return false; };
  if (bricksFor(k, n + 1, c, i => stood[i] || beside(i)) > n) bricksFor(k, 12, c); out.push(...c);
}
// True when no piece but a single block can go on this cell.
function onlySingleFits(i) { for (const n in SHAPES) if (n !== 'dot') { let s = SHAPES[n]; for (let r = 0; r < 4; r++) { for (const [a, b] of s) { const x = i % GW - a, z = ((i / GW) | 0) - b; if (s.every(([u, v]) => free(x + u, z + v))) return false; } s = turn(s); } } return true; }
// The next piece. When nothing is sealed and only a single block can fill a gap that has to be closed, one turns up within two draws.
// Left to chance it comes one time in ten, and most sieges that fell were one brick short, waiting for it.
let dry = 0;
function nextPiece() {
  const p = drawPiece(); if (G.state !== 'repair' || !G.terr || G.terr.sealed || p.length === 1 || G.piece.length === 1) { dry = 0; return p; }
  const gaps = []; bricksFor(rescueKeep(), 12, gaps); if (!gaps.some(onlySingleFits)) { dry = 0; return p; } if (++dry < 2 && Math.random() < .5) return p; dry = 0; G.lastKind = 'dot'; return SHAPES.dot;
}
// With one keep safe, the trail moves on to whichever other keep is closest to being shut in. One with little wall around it gets no trail, as there is nothing to mend yet.
function nextKeep() {
  let best = null, most = .5; for (const k of map.keeps) if (!k.sealed) { let hit = 0; for (let a = 0; a < 24; a++) for (let d = 1.5; d < 17; d += .5) { const x = Math.floor(k.x + 1 + Math.cos(a / 24 * TAU) * d), z = Math.floor(k.z + 1 + Math.sin(a / 24 * TAU) * d); if (!inGrid(x, z) || map.type[idx(x, z)] !== LAND) break; if (map.wall[idx(x, z)]) { hit++; break; } } if (hit / 24 > most) { most = hit / 24; best = k; } }
  return best;
}
// Why something cannot be built there.
function whyNot(cells, other) { for (const [x, z] of cells) { if (!inGrid(x, z)) continue; const i = idx(x, z); if (map.burn[i]) return ['That ground is still burning. Build there next round.', 2]; if (map.block[i] === 2) return ['A gold lantern stands there. Wall it in with a keep to charge the Sky Lance.', 2.8]; if (runnerAt(x, z)) return ['A battering ram is in the way. Wall it in to trap it.', 2]; } return other; }
function putWall(x, z, delay = 0) { const i = idx(x, z); map.wall[i] = stood[i] = 1; map.born[i] = now() + delay; }

function placePiece() {
  if (!G.piece || G.state !== 'repair') return; updateGhost(); if (!G.ghostOk) { Snd.bad(); hint(...whyNot(G.ghostCells, ['Blocked. Move it or rotate it.', 1.2])); G.refused = $('hint').textContent; return; } if (G.refused && $('hint').textContent === G.refused) unhint(); G.refused = null;
  G.ghostCells.forEach(([x, z], i) => { putWall(x, z, i * .035); fx.sparks(wx(x), .3, wz(z), 4, { sp: 3.4, col: C.cool, life: .5, size: .2 }); fx.dust(wx(x), .05, wz(z), 2, .75); }); G.stats.walls += G.ghostCells.length;
  Snd.place(); shake(.12); const c = G.ghostCells[0]; map.keeps.forEach(k => k.changed = false); refreshTerritory(c); sealEvents(); G.piece = G.next; G.next = nextPiece(); drawDock();
}
function sealEvents() {
  for (const k of map.keeps) if (k.changed) { k.changed = false; if (k.sealed) { Snd.seal(); ripple(k.wx, k.wz, C.cool, 1.4); Quads.add(0, k.wx, .08, k.wz, C.ice, 2.4, 1.1, 9); fx.sparks(k.wx, 3, k.wz, 60, { col: C.ice, sp: 7, g: 3 }); pop(k.wx, 4.6, k.wz, 'Keep sealed', 'big'); } }
  for (const r of [...G.runners]) if (map.terr[idx(r.cx, r.cz)]) { killRunner(r, 250); }
}
function rotatePiece() { if (G.state === 'repair' && G.piece) { G.piece = turn(G.piece); Snd.turn(); drawDock(); } }
function scrapPiece() { if (G.state === 'repair' && G.piece) { G.timer -= 2; G.piece = G.next; G.next = nextPiece(); Snd.bad(); drawDock(); hint('Piece scrapped: 2 seconds lost', 1.2); } }
function placeCannon() {
  if (G.state !== 'place' || G.left < 1) return; updateGhost(); if (!G.ghostOk) { Snd.bad(); hint(...whyNot(G.ghostCells, ['Cannons need a clear 2 by 2 space inside your walls', 1.6])); return; }
  const [x, z] = G.ghostCells[0], c = makeCannon(x, z); G.left--; Snd.gun(); shake(.2); fx.sparks(c.wx, .4, c.wz, 22, { col: C.ice, sp: 6 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; fx.smoke(c.wx + Math.cos(a) * .7, .1, c.wz + Math.sin(a) * .7, 1, { s: .55, life: 1.6, a: .5, col: GRIT, sp: .2, rise: .3, vx: Math.cos(a) * 1.8, vz: Math.sin(a) * 1.8, drag: 2.2 }); } Quads.add(0, c.wx, .08, c.wz, C.cool, 2.2, .7, 3); ripple(c.wx, c.wz, C.cool, .6); if (G.left) bringHome(); drawDock();
  if (G.left && !countSlots()) { hint(`No room for ${G.left} more. Bigger walls hold more cannons.`, 3); G.left = 0; drawDock(); G.timer = Math.min(G.timer, 1.8); }
  if (!G.left) G.timer = Math.min(G.timer, $('hint').classList.contains('hot') ? 1.8 : .7);
}

/* ---------- sector setup ---------- */
function clearFoes() {
  [...G.ships, ...G.runners, ...G.pylons].forEach(s => { dropModel(s.model); if (s.trail) s.trail.live = false; }); if (G.core) dropModel(G.core.model); G.links.forEach(l => dropModel(l)); G.shots.forEach(s => { s.m.removeFromParent(); s.trail.live = false; }); G.rockets.forEach(r => r.trail.live = false);
  clearTheatre(); wrecks.length = 0; G.ships = []; G.runners = []; G.pylons = []; G.links = []; G.shots = []; G.rockets = []; G.core = null; if (G.beam) { dropModel(G.beam.m); G.beam = null; } (G.rays || []).forEach(dropModel); G.rays = [];
}
function setupSector(n) {
  clearFoes(); stood.fill(0); ribbons.clear(); streaks.clear(); G.sector = n; G.round = 1; G.home = null; G.combo = 0; G.slow = 1; G.budget = 0; applyEnv(TH); buildMap(TH, n); U.uConv.value.set(0, -15.5, -1, 0); U.uConvC.value.copy(C.cool); skyU.uWin.value = 0; Far.N.u.uColor.value.copy(C.hot); buildMap.rocks[1].material.uniforms.uColor.value.copy(C.hot); Walls.mesh.u.uDown.value = 0; Post.final.grey.value = 0; U.uSweep.value.set(-99, 0, 0);
  const d = DIFF[G.diff], spots = (TH.spots || SPOTS).slice(0, Math.min(6, n * 2));
  G.pylons = spots.map(([x, z]) => makePylon(x, z, Math.round((n < 3 ? 23 + n : 18 + Math.min(n - 3, 6)) * d.hp))); G.core = makeCitadel(0, -15.6, Math.round((58 + n * 6) * d.hp)); G.links = G.pylons.map(p => makeLink(p, G.core)); refreshTerritory();
  G.stats = { shots: 0, hits: 0, sunk: 0, walls: 0, rounds: 1, t0: performance.now() }; TH.start?.(n);
}
const homeKeep = () => map.keeps[1] || map.keeps[0]; // every theatre lists its middle keep second
function spawnShip(kind, x, z) { const s = makeShip(kind, x ?? (Math.random() < .5 ? -1 : 1) * rand(17.5, 21), z ?? rand(-8, 0)); s.dir = Math.random() < .5 ? -1 : 1; if (TH.raid && kind === 'skiff' && Math.random() < TH.raid) { const a = s.dir * 6; s.path = [[a, 1.4], [a, 20.4], [-a, 20.4], [-a, 1.4], [0, -2.5]]; s.leg = 0; } G.ships.push(s); return s; }
function reinforce() {
  const n = G.sector, r = G.round, F = TH.fleet || {}, cap = 5 + n, want = Math.min(cap, 2 + n + Math.floor((r - 1) * .8) - (F.less || 0)); const list = [];
  const cruisers = Math.min(3, Math.floor(((n - 1) * .8 + r / 3) * (F.cruiser ?? 1))), carriers = Math.round((r > 1 || n > 1 ? Math.min(2, 1 + (n > 2 ? 1 : 0)) : 0) * (F.carrier ?? 1));
  for (let i = 0; i < want; i++) list.push(i < cruisers ? 'cruiser' : i < cruisers + carriers ? 'carrier' : 'skiff'); const have = {}; G.ships.forEach(s => have[s.kind] = (have[s.kind] || 0) + 1);
  for (const k of list) { if (have[k]) have[k]--; else if (G.ships.length < cap) spawnShip(k); } G.ships.forEach(s => { if (s.kind === 'carrier') s.cargo = 1 + (n > 1 ? 1 : 0); });
}

/* ---------- phases ---------- */
const phaseName = { select: 'Choose your keep', place: 'Place cannons', count: 'Stand by', combat: 'Open fire', cease: 'Cease fire', repair: 'Rebuild your walls', tally: 'Territory held' };
function setState(s, time = 0) { G.state = s; G.t = 0; G.timer = G.tMax = time; G.lastSec = 99; Snd.distance(s === 'title'); document.body.dataset.state = s; if (phaseName[s]) $('phase').textContent = tc(phaseName[s]); drawDock(); }
function sweep(hot) { U.uSweep.value.set(-24, 1, hot ? 1 : 0); G.sweepDir = 1; Snd.sweep(); }

let dolly = 0;
function toTitle() {
  setupSector(1); setState('title'); Snd.cue('title', { fade: 1.2 }); U.uReveal.value = 200; const h = G.home = homeKeep(); ringWalls(h, 0); refreshTerritory([h.x, h.z]);
  const S = []; for (let z = 0; z < GH - 1; z++) for (let x = 0; x < GW - 1; x++) if (cannonOk(SQ.map(([a, b]) => [x + a, z + b]))) S.push([x, z]); S.sort((a, b) => (a[1] - b[1]) * 3 + Math.abs(b[0] - h.x) - Math.abs(a[0] - h.x)); for (const [x, z] of S) if (map.cannons.length < 5 && cannonOk(SQ.map(([a, b]) => [x + a, z + b]))) makeCannon(x, z);
  refreshTerritory(); ['skiff', 'cruiser', 'skiff', TH.fleet && TH.fleet.carrier === 0 ? 'skiff' : 'carrier', 'skiff'].forEach((k, i) => spawnShip(k, -13 + i * 6.5, i % 2 ? rand(-8.5, -6) : rand(-1, 1)));
  let a = 0; rig.cine = dt => { a += dt * .16; dolly = Gate.shut ? 1 : Math.max(0, dolly - dt / 2.9); const w = Math.sin(a), q = clamp((camera.aspect - .6) / .8), far = smoothEnds(dolly) * 13; // starts outside the gate and moves in as it opens
    rig.pos.set(lerp(w * 5, -2.5 + w * 4, q), lerp(17, 8.2, q) + Math.sin(a * .7) * .8, lerp(47, 34, q) + Math.cos(a * .6) * 1.5 + far); rig.look.set(lerp(w, -1.2 + w * 1.5, q), lerp(-3, 4.2, q), -2); };
}
function startGame(sector, fresh, saved) {
  if (fresh) { G.score = 0; G.strike = 0; } G.low = fresh || sector === 1 && !saved ? G.diff : Math.min(G.diff, saved ? saved.low ?? saved.diff ?? G.diff : G.low ?? G.diff); Snd.init(); Snd.click(); store.set('diff', G.diff); G.bestWas = store.get('best', 0); G.entry = { th: TH.id, sector, score: G.score, strike: G.strike }; if (saved && saved.from) [G.entry.score, G.entry.strike] = saved.from;
  if (saved && saved.field) try { resumeRound(saved); return; } catch (e) { console.warn('That round could not be restored, so its sector starts again:', e); G.score = G.entry.score; G.strike = G.entry.strike; }
  setupSector(sector); flyover();
}
/* ---------- a save at the start of every round, so leaving or reloading costs a round at most ---------- */
function bank() { if (G.score > store.get('best', 0)) store.set('best', G.score); }
const roundGuns = () => 2 + (map.keeps.filter(k => k.sealed).length - 1) * (TH.perKeep || 1);
function keepRound() {
  const s = G.stats, on = a => a.reduce((o, v, i) => { if (v) o.push(i); return o; }, []); bank();
  Saves.put(TH.id, { sector: G.sector, round: G.round, score: G.score, strike: G.strike, diff: G.diff, low: G.low, from: [G.entry.score, G.entry.strike], field: { home: map.keeps.indexOf(G.home), wall: on(map.wall), burn: on(map.burn), guns: map.cannons.map(c => [c.x, c.z, c.hp]), pylons: G.pylons.map(p => p.live ? +p.hp.toFixed(2) : 0), core: +G.core.hp.toFixed(2), ships: G.ships.map(q => [q.kind, q.hp, +q.x.toFixed(1), +q.z.toFixed(1)]), rams: G.runners.map(r => [r.cx, r.cz]), stats: [s.shots, s.hits, s.sunk, s.walls] } });
}
// A damaged save must not come back as a siege that cannot end, such as a core with no health to lose. Everything in it has to be there and make sense; otherwise its sector starts again.
const intact = f => { const n = (v, a, b) => Number.isFinite(v) && v >= a && v <= b, all = (L, ok) => Array.isArray(L) && L.every(ok), cell = i => Number.isInteger(i) && n(i, 0, GW * GH - 1); return !!f && n(f.home, 0, 9) && all(f.wall, cell) && all(f.burn, cell) && all(f.guns, g => g && n(g[0], 0, GW - 2) && n(g[1], 0, GH - 2) && n(g[2], 0, 99)) && all(f.pylons, p => n(p, 0, 1e4)) && n(f.core, 0, 1e4) && all(f.ships, q => q && n(q[1], 0, 99) && n(q[2], -80, 80) && n(q[3], -80, 80)) && all(f.rams, r => r && n(r[0], 0, GW - 1) && n(r[1], 0, GH - 1)) && all(f.stats, v => n(v, 0, 1e9)); };
// Puts a saved round back as it was: the same walls, guns, wounds and wrecks, with cannons about to be placed.
function resumeRound(s) {
  const f = s.field; if (!intact(f)) throw Error('the save is damaged'); setupSector(s.sector); const K = map.keeps[f.home]; if (!K) throw Error('no home keep'); G.round = s.round; G.home = K; K.home = true; G.ring = ringOf(K);
  for (const i of f.wall) if (map.type[i] === LAND && !map.block[i]) { map.wall[i] = stood[i] = 1; map.born[i] = now() - 9; } for (const i of f.burn) if (map.type[i] === LAND) map.burn[i] = 1; for (const [x, z, hp] of f.guns) makeCannon(x, z).hp = hp;
  f.pylons.forEach((hp, i) => { const p = G.pylons[i]; if (p) { if (hp > 0) p.hp = Math.min(p.max, hp); else fellPylon(p); } }); if (!G.pylons.some(p => p.live)) { G.core.shielded = false; G.core.breakT = 1; G.core.shield.visible = false; } G.core.hp = clamp(f.core, 1, G.core.max);
  for (const [k, hp, x, z] of f.ships) if (shipKinds[k]) spawnShip(k, x, z).hp = Math.min(shipKinds[k].hp, hp); for (const [cx, cz] of f.rams) G.runners.push(Object.assign(makeRunner(wx(cx), wz(cz)), { cx, cz, px: wx(cx), pz: wz(cz), k: 1, dir: 0 }));
  [G.stats.shots, G.stats.hits, G.stats.sunk, G.stats.walls] = f.stats; if (!refreshTerritory().sealed) throw Error('no keep is sealed'); map.keeps.forEach(k => k.changed = false); U.uReveal.value = 200; toPlace(roundGuns());
}

function flyover() {
  setState('fly'); Snd.cue('fly', { fade: .3, bar: 1e-6 }); reinforce(); G.ships.forEach((s, i) => { s.x = -11 + i * 7; s.z = -5 + (i % 2) * 4; }); G.ships.forEach(s => s.way = null); drifters.forEach((d, i) => { d.x = -4 + i * 2.6; d.z = -9.2 + (i % 3) * 1.7; d.vz = 0; }); // keep the camera's route clear
  const bp = pose('build'); const P = new THREE.CatmullRomCurve3([V3(-34, 20, -42), V3(-24, 11, -27), V3(-20, 5, -9), V3(-9, 2.2, -2), V3(4, 1.9, .6), V3(14, 4.2, 6), V3(14.5, 8.5, 19), V3(5, 15, 27), bp[0]], false, 'centripetal');
  const L = new THREE.CatmullRomCurve3([V3(0, 3, -15.6), V3(0, 3.5, -15.6), V3(0, 3, -15), V3(5, 1.5, -10), V3(6, .8, 4), V3(0, 1.4, 13), V3(-3, 1, 13), V3(0, .5, 12), bp[1]], false, 'centripetal'); const T = 12.5;
  const trick = TH.id !== 'reach', at = trick ? [.2, 2.7, 4.9, 10.1, 12.9] : [.2, 2.9, 5.2, 7.6, 12.0], way = t => t - .5 * smooth(.5, 3.2, t) - .9 * smooth(4.6, 7.4, t) + 1.4 * smooth(8, 12.4, t); let ci = 0; // way: it lingers by the core and by the ships, and makes up for that over your own land // seconds. A theatre with a trick of its own leaves time to read it
  const caps = [[`${TH.name}: sector ${G.sector}`, 'Their core drives the fleet. Destroy it.'], ['Shield pylons', `${G.pylons.length} pylons guard the core. Break them first.`], trick ? ['Know this place', TH.twist] : ['Warships', 'They shell your walls. Aim ahead of them.'], ['Your keeps', 'Keep at least one fully walled in, or the sector falls.']];
  U.uReveal.value = -5; rig.cine = dt => {
    G.vt = G.t; const q = way(G.t), k = clamp(q / T), e = smoothEnds(k); P.getPoint(e, rig.pos); L.getPoint(e, rig.look); U.uReveal.value = -5 + q * 11 + (q > 5 ? (q - 5) * 20 : 0);
    while (ci < caps.length && G.t > at[ci]) { caption(...caps[ci], at[ci + 1] - at[ci]); ci++; } if (k >= 1) endFly();
  }; $('cine').classList.add('on');
}
const smoothEnds = t => lerp(t, t * t * (3 - 2 * t), .6);
function endFly() { if (G.state !== 'fly') return; $('cine').classList.remove('on'); U.uReveal.value = 200; goPose('build', 3); Snd.cue('build', { fade: 1.4 }); setState('select', 14); banner('Choose your keep', `${mouse.touch ? 'Tap' : 'Click'} one of the ${map.keeps.length === 2 ? 'two' : 'three'} castles`); if (away) holdFire(); }
function ringOf(k) { const [w, e, u, d] = TH.ring || [4, 5, 3, 4], x0 = k.x - w, x1 = k.x + e, z0 = k.z - u, z1 = k.z + d; const ring = []; for (let x = x0; x <= x1; x++) ring.push([x, z0]); for (let z = z0 + 1; z <= z1; z++) ring.push([x1, z]); for (let x = x1 - 1; x >= x0; x--) ring.push([x, z1]); for (let z = z1 - 1; z > z0; z--) ring.push([x0, z]); return ring; }
function ringWalls(k, dl = .018) { const ring = ringOf(k); ring.forEach(([x, z], i) => { if (inGrid(x, z) && map.type[idx(x, z)] === LAND && !map.block[idx(x, z)]) putWall(x, z, i * dl); }); G.ring = ring; }
function chooseKeep(k) { if (G.state !== 'select' || !k) return; G.home = k; k.home = true; Snd.seal(); shake(.3); Quads.add(0, k.wx, .08, k.wz, C.ice, 2.4, 1.2, 9); ringWalls(k); G.ring.forEach(([x, z], i) => { if (i % 2) fx.dust(wx(x), .1, wz(z), 1, 1); }); refreshTerritory([k.x, k.z]); map.keeps.forEach(q => q.changed = false); G.state = 'picked'; G.t = 0; document.body.dataset.state = 'picked'; }
function toPlace(n) { G.left = n; const room = countSlots(); if (room < G.left) G.left = room; goPose('build', 3); Snd.cue('build', { fade: .8 }); if (!G.left) { const more = map.cannons.some(c => c.active) ? 'Straight to battle' : 'Your keep will fire for you'; banner('No room for cannons', more); setState('place', readTime('No room for cannons ' + more)); } else { setState('place', 16 + n); bringHome(); banner('Place cannons', `${G.left} to place inside your walls`); } }
function countSlots() { let n = 0; const used = new Set(); for (let z = 0; z < GH - 1; z++) for (let x = 0; x < GW - 1; x++) { const c = SQ.map(([a, b]) => [x + a, z + b]); if (c.every(([a, b]) => !used.has(idx(a, b))) && cannonOk(c)) { c.forEach(([a, b]) => used.add(idx(a, b))); n++; } } return n; }
function toCount() { setState('count', 2.7); goPose('combat', 2.2); reinforce(); G.called = 0; sweep(true); Snd.cue(null, { fade: .9 }); }
function toCombat() { setState('combat', 22 + Math.min(6, G.round)); G.reserve = 1 + G.sector + (G.round >> 1); G.wave = 3; G.combo = 0; G.fireGap = 0; G.held = down.size > 0 && !!(btns & 1); /* already aiming when it starts: fire at once */ G.wide = !map.cannons.some(c => c.active); if (G.wide) hint('No cannon is inside your walls. Your keep fires.'); }
const inAir = () => G.shots.length || bombs.length || G.beam;
function toCease() { setState('cease', 5); banner('Cease fire', ''); G.held = false; } // shells and a sky lance already on their way still count
function toRepair() { if (G.beam) { dropModel(G.beam.m); G.beam = null; } for (const r of [...G.runners]) if (r.cross) killRunner(r, 0); setState('repair', Math.round((30 - Math.min(3, G.sector - 1)) * DIFF[G.diff].time)); goPose('build', 2.6); G.piece = drawPiece(); G.next = drawPiece(); sweep(false); Snd.cue('repair', { fade: .5 }); const r = refreshTerritory(); map.keeps.forEach(k => k.changed = false); bringHome(); banner('Rebuild your walls', r.sealed ? 'Your keep still holds. Close more ground.' : 'Seal a keep before time runs out'); drawDock(); if (G.wide) hint('Build wider: cannons need a wall around them too.'); else if (!G.toldBurn && map.burn.some(Boolean)) { G.toldBurn = 1; hint('Nothing can be built on burning ground until next round.', 4.5); } }
function toTally() {
  const r = refreshTerritory(); G.piece = null; if (!r.sealed) return defeat(); const nodes = map.nodes.filter(n => n.on).length, pts = Math.round((r.cells * 10 + r.sealed * 500) * DIFF[G.diff].pts); G.score += pts; if (nodes) addStrike(nodes * 25);
  for (let i = 0; i < map.burn.length; i++) if (map.burn[i]) map.burn[i]--; map.keeps.forEach(k => { if (k.sealed) { fx.sparks(k.wx, 3.5, k.wz, 80, { col: C.ice, sp: 9, g: 2, life: 1.2 }); } }); Snd.seal();
  const head = r.sealed > 1 ? `${r.sealed} keeps held` : 'Keep held', more = `${r.cells} cells enclosed. +${pts.toLocaleString()}${nodes ? `. ${nodes} gold lantern${nodes > 1 ? 's' : ''} charged the lance` : ''}`; setState('tally', Math.max(2.8, readTime(`${head} ${more}`))); banner(head, more);
}

/* ---------- combat ---------- */
function shell(from, to, mine, kind, cb) {
  const d = Math.hypot(to[0] - from.x, to[1] - from.z), m = new THREE.Mesh(shellGeo, shellMats[mine ? 'me' : kind === 'fire' ? 'fire' : 'foe']); m.position.copy(from); m.scale.setScalar(mine ? 1 : kind === 'fire' ? 1.5 : 1.2); scene.add(m);
  const g = TH.grav || { T: 1, H: 1 }, T = (mine ? .42 + d * .028 : 1 + d * .042) * g.T; const s = { m, x0: from.x, y0: from.y, z0: from.z, x1: to[0], z1: to[1], t: 0, T, H: (2 + d * .17) * g.H, ox: 0, oz: 0, mine, kind, cb, trail: streaks.add(mine ? C.ice : kind === 'fire' ? C.rose : C.amber, mine ? .16 : .2, mine ? 1.3 : 1.2) }; s.land = landing(s); G.shots.push(s); return s;
}
// Where a shell will really come down once the theatre has bent its path.
function landing(s) { if (!TH.bend) return [s.x1, s.z1]; let ox = 0, oz = 0; const h = 1 / 40, p = {}; for (let t = 0; t < 1; t += h / s.T) { p.x = lerp(s.x0, s.x1, t) + ox; p.z = lerp(s.z0, s.z1, t) + oz; const [a, b] = TH.bend(p, h, Math.sin(t * PI)); ox += a; oz += b; } return [s.x1 + ox, s.z1 + oz]; }
// What can shoot: the cannons inside sealed walls. With none there, every sealed keep fires from the crystal on its tower instead.
// So nobody is left with nothing to fire, which could stall a siege for ever: safe behind a tiny ring, with no room for cannons.
function guns() { const L = map.cannons.filter(c => c.active); return L.length ? L : map.keeps.filter(k => k.sealed); }
function tryFire() {
  if (G.state !== 'combat' || G.fireGap > 0) return false; const c = guns().filter(c => !(c.busy > 0)).sort((a, b) => (a.last || 0) - (b.last || 0))[0]; if (!c) return false; c.last = performance.now(); let f;
  if (c.b) { aimCannon(c, mouse.x, mouse.z, 1); f = V3(0, 0, 1.2).applyQuaternion(c.b.getWorldQuaternion(new THREE.Quaternion())).add(c.b.getWorldPosition(V3())); } else { f = V3(c.wx, c.model.gem.position.y, c.wz); c.yaw = Math.atan2(mouse.x - c.wx, mouse.z - c.wz); }
  const s = shell(f, [mouse.x, mouse.z], true, '', myHit); c.busy = c.T = c.b ? s.T + .12 : s.T * .6; c.recoil = 1; G.fireGap = .085; G.stats.shots++; fx.sparks(f.x, f.y, f.z, 12, { col: C.ice, sp: 5, up: .8, life: .32, size: .24, cs: 3 }); Quads.add(1, f.x, f.y, f.z, C.ice, 1.3, .14, 1.1); for (let i = 0; i < 5; i++) fx.smoke(f.x, f.y, f.z, 1, { s: .46, grow: 3.4, life: 2, a: .58, sp: .3, rise: .5, vx: Math.sin(c.yaw) * (1 + i * .9), vz: Math.cos(c.yaw) * (1 + i * .9), spread: .08, drag: 2 }); /* a jet of powder smoke that hangs and drifts */ flashLight(f.x, f.y + .4, f.z, C.ice, .8); fx.mark(s.land[0], s.land[1], C.cool, s.T, 1.1 * (TH.grav ? 1.5 : 1)); Snd.fire(panOf(c.wx)); shake(.05); ripple(c.wx, c.wz, C.cool, .22); return true;
}
function aimCannon(c, x, z, k) { const w = Math.atan2(x - c.wx, z - c.wz); let d = w - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * k; c.t.rotation.y = c.yaw; }
function addStrike(n) { const was = G.strike; G.strike = clamp(G.strike + n, 0, 100); if (was < 100 && G.strike >= 100) { Snd.charged(); if (G.state !== 'title') hint(mouse.touch ? 'Sky lance charged. In battle tap it, then drag it across them.' : 'Sky lance charged. Press Space in combat.', 3); } }
function points(n, x, y, z) { const mult = Math.min(5, 1 + Math.floor(G.combo / 6)); const p = Math.round(n * mult * DIFF[G.diff].pts); G.score += p; if (x !== undefined) pop(x, y, z, '+' + p); }
function myHit(s) {
  const x = s.m.position.x, z = s.m.position.z, y = Math.max(.1, s.m.position.y), R = TH.grav ? TH.grav.R : 1; let hit = !!s.struck;
  if (G.state !== 'title' && !s.struck) {
    if (TH.strike && TH.strike(x, z)) hit = true;
    for (const q of [...G.ships]) if (q === s.on || Math.hypot(q.x - x, q.z - z) < (.8 + q.r * .62) * R) { hurtShip(q, 1); hit = true; }
    for (const r of [...G.runners]) if (Math.hypot(r.model.position.x - x, r.model.position.z - z) < 1.4 * R) { killRunner(r, 200); hit = true; }
    for (const p of G.pylons) if (p.live && Math.hypot(p.x - x, p.z - z) < 1.9) { hurtPylon(p, 1); hit = true; }
    const c = G.core; if (c && c.live) { const d = Math.hypot(c.x - x, c.z - z); if (c.shielded && d < 6.1) { shieldHit(s.m.position); hit = true; if (rand() < .2) hint('The shield absorbs it. Break the pylons first.', 1.8); } else if (!c.shielded && d < 4.4) { hurtCore(1); hit = true; } }
  }
  if (hit) { G.combo++; G.stats.hits++; Snd.ding(panOf(x)); addStrike(1.4); fx.boom(x, y, z, C.ice, .85 * (R > 1 ? 1.5 : 1)); } else { G.combo = 0; Quads.add(0, x, .07, z, C.cool, 1.1, .6, 2); ripple(x, z, C.cool, .3); splash(x, z); Snd.splash(panOf(x)); }
}
let shI = 0; function shieldHit(p) { const c = G.core, v = V3(p.x - c.x, Math.max(.4, p.y), p.z - c.z).normalize(); shieldMat.uniforms.uH.value[shI].set(v.x, v.y, v.z, now()); shI = (shI + 1) % 4; }
function hurtShip(q, d) {
  q.hp -= d; q.hit = 1; if (q.hp > 0) { fx.cubes(q.x, .8, q.z, 7, { col: q.K.col, size: .16 }); return; }
  const i = G.ships.indexOf(q); if (i < 0) return; G.ships.splice(i, 1); q.trail.live = false; dropModel(q.model); const big = q.kind === 'skiff' ? 1.2 : 2; wrecks.push({ x: q.x, z: q.z, t: 2.4 + big, big }); splash(q.x, q.z, 1 + big * .3); fx.boom(q.x, .6, q.z, q.K.col, Math.min(1.5, big)); fx.cubes(q.x, .7, q.z, q.kind === 'skiff' ? 34 : 80, { col: q.K.col, sp: 6 * Math.sqrt(big), size: .26, spread: .8 }); Post.shock(q.x, .5, q.z, .5 * big); shake(.3 * big); Snd.boom(big, panOf(q.x)); if (G.state !== 'victory') { points(q.K.score, q.x, 1.8, q.z); G.stats.sunk++; addStrike(6); }
}
function fellPylon(p) { p.hp = 0; p.live = false; p.bar.visible = false; const i = G.pylons.indexOf(p); dropModel(G.links[i]); G.links[i] = new THREE.Group(); p.model.mesh.visible = p.head.visible = false; p.model.ruin.visible = true; Flames.drop(p.model); Flames.add(p.model, p.x + .1, 1.1, p.z, .8, C.hot); }
function hurtPylon(p, d) {
  p.hp -= d; p.hit = 1; fx.cubes(p.x, rand(1, 4), p.z, 6, { col: C.hot, size: .18 }); if (p.hp > 0 || !p.live) return; fellPylon(p); for (let h = .4; h < 5; h += .8) fx.cubes(p.x, h, p.z, 24, { col: C.hot, sp: 6, size: .3, life: 1.8, spread: .6 }); fx.boom(p.x, 1, p.z, C.hot, 2.4); fx.boom(p.x, 4.5, p.z, C.amber, 1.6); Post.shock(p.x, 2, p.z, 1.2); Post.flash(C.amber, .25); shake(.75); Snd.boom(2.4, panOf(p.x));
  if (G.state === 'victory') return; points(1000, p.x, 5, p.z); addStrike(12); const left = G.pylons.filter(q => q.live).length; drawFoe(); if (left) banner('Pylon down', left === 1 ? 'One left' : `${left} left`, 1.3); else { G.core.shielded = false; Snd.shield(); banner('Shield down', 'Hit the core', 1.8); Post.shock(0, 3, -15.6, 1.6); fx.boom(0, 5, -15.6, C.amber, 3); shake(.8); }
}
function hurtCore(d) { const c = G.core; if (!c.live || G.state === 'victory') return; c.hp -= d; c.hit = 1; fx.cubes(c.x + rand(-1, 1), 4, c.z + 1, 8, { col: C.amber, size: .22 }); shake(.1); points(60); if (c.hp <= 0) { c.live = false; victory(); } }
function killRunner(r, pts) { const i = G.runners.indexOf(r); if (i < 0) return; G.runners.splice(i, 1); r.trail.live = false; const p = r.model.position; fx.boom(p.x, .3, p.z, C.cargo, .8); fx.cubes(p.x, .3, p.z, 14, { col: C.cargo, size: .14 }); dropModel(r.model); Snd.crash(panOf(p.x)); if (pts) points(pts, p.x, 1.2, p.z); }

function smashWall(x, z) { const i = idx(x, z); if (!map.wall[i]) return false; map.wall[i] = 0; fx.cubes(wx(x), .6, wz(z), 34, { col: C.cool, sp: 5.4, size: .25, life: 2.2 }); fx.sparks(wx(x), .5, wz(z), 12, { col: C.ice, sp: 6 }); fx.dust(wx(x), .25, wz(z), 7, 1.25); fx.smoke(wx(x), .5, wz(z), 3, { s: .85, life: 2.8, a: .5, col: GRIT, rise: 1.1 }); Snd.crash(panOf(wx(x))); return true; }
function foeHit(s) {
  const p = s.m.position, x = cellX(p.x), z = cellZ(p.z), col = s.kind === 'fire' ? C.rose : C.hot; fx.boom(p.x, .2, p.z, col, 1.05); shake(.16); Snd.boom(.8, panOf(p.x)); if (G.state === 'title' || !inGrid(x, z)) return; let broke = smashWall(x, z);
  if (broke && rand() < .3 + G.sector * .05 + (TH.grav ? .22 : 0)) { const [a, b] = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]); if (inGrid(x + a, z + b)) smashWall(x + a, z + b); }
  if (s.kind === 'fire' && !TH.damp && rand() < .6) { const i = idx(x, z); if (map.type[i] === LAND && !map.block[i] && !map.wall[i]) map.burn[i] = 1; } // scorched ground: no building until the next round
  const c = map.cannons.find(c => x >= c.x && x <= c.x + 1 && z >= c.z && z <= c.z + 1); if (c) hurtCannon(c); if (broke) wallsDirty = true;
}
let wallsDirty = false;
function hurtCannon(c) { c.hp--; c.hitF = 1; if (c.hp > 0) return; fx.boom(c.wx, .6, c.wz, C.cool, 1.8); fx.cubes(c.wx, .5, c.wz, 50, { col: C.cool, size: .28, spread: .7 }); Snd.boom(1.8, panOf(c.wx)); shake(.5); pop(c.wx, 1.5, c.wz, 'Cannon lost', 'bad'); removeCannon(c); }
function foeTarget() {
  if (rand() < .1 && map.cannons.length) { const c = pick(map.cannons); return [c.wx + rand(-.5, .5), c.wz + rand(-.5, .5)]; } const near = [], any = [];
  for (let i = 0; i < map.wall.length; i++) if (map.wall[i]) { any.push(i); const x = i % GW, z = (i / GW) | 0; if (map.terr[i - 1] || map.terr[i + 1] || map.terr[i - GW] || map.terr[i + GW]) near.push(i); } const L = near.length && rand() < .85 ? near : any; if (!L.length) return map.keeps.length ? [pick(map.keeps).wx + rand(-3, 3), 13 + rand(-3, 3)] : [0, 12]; const i = pick(L); return [wx(i % GW), wz((i / GW) | 0)];
}
function foeFire(q) {
  const kind = q.kind === 'cruiser' ? 'fire' : '', y = q.kind === 'pylon' ? 5.5 : 1.1, t = G.state === 'title' ? [rand(-14, 14), rand(1, 4)] : foeTarget(), s = shell(V3(q.x, y, q.z), t, false, kind, foeHit); if (G.state !== 'title') fx.mark(s.land[0], s.land[1], kind ? C.rose : C.red, s.T, .95); Quads.add(1, q.x, y, q.z, q.kind === 'pylon' ? C.amber : q.K.col, 1.6, .2, 1.3); if (q.kind !== 'pylon') fx.smoke(q.x, y, q.z, 4, { s: .5, life: 2, a: .5, sp: .7, vz: 1.1 }); Snd.efire(panOf(q.x)); q.hit = Math.max(q.hit, .35);
}
function updateFoes(dt, fight) {
  // Shared fire budget: every enemy left alive adds to the barrage, with diminishing returns, so sinking ships always buys relief.
  const units = G.ships.length + G.pylons.filter(p => p.live).length + (G.core && !G.core.shielded ? 2 : 0); G.budget = Math.min(2, (G.budget || 0) + dt * (TH.fire || 1) * (G.sector > 2 ? .162 : G.sector > 1 ? .2 : .23) * Math.sqrt(units) * (G.sector + G.round === 2 ? .75 : 1 + .07 * (G.round - 1)) * (G.state === 'title' ? 2 : DIFF[G.diff].fire));
  const pay = () => G.budget >= 1 ? (G.budget--, true) : false;
  const rate = (G.state === 'title' ? .8 : DIFF[G.diff].fire * (1 + (G.sector - 1) * .1 + (G.round - 1) * .05)) * dt;
  for (const q of G.ships) {
    if (!q.way || Math.hypot(q.way[0] - q.x, q.way[1] - q.z) < 1.1) {
      if (q.path && q.way) q.leg = (q.leg + 1) % q.path.length; if (q.landing) { q.landing = false; if (fight && q.cargo > 0) { q.cargo--; dropRunner(q); } }
      if (fight && G.state !== 'title' && q.cargo > 0) { q.way = [clamp(q.x + rand(-7, 7), -13, 13), 2.2]; q.landing = true; } else if (q.path && G.state !== 'title') q.way = q.path[q.leg];
      else if (TH.orbit) { const [cx, cz, rx, rz] = TH.orbit, a = Math.atan2((q.z - cz) / rz, (q.x - cx) / rx) + q.dir * .34, k = q.kind === 'cruiser' ? 1.04 : 1; q.way = [cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k]; if (G.state === 'title' && q.way[1] > 3) { q.dir *= -1; q.way = [rand(-13, 13), rand(-8, 0)]; } }
      else { const [sx, s0, s1] = TH.sea || [14.5, -9.4, 1.6]; q.way = [rand(-sx, sx), rand(s0, q.kind === 'cruiser' ? -2 : s1)]; }
    }
    const dx = q.way[0] - q.x, dz = q.way[1] - q.z, L = Math.hypot(dx, dz) || 1, sp = q.K.speed * (fight ? 1 + G.sector * .06 : .7), k = Math.min(1, dt * 1.5); q.vx += (dx / L * sp - q.vx) * k; q.vz += (dz / L * sp - q.vz) * k;
    for (const [ax, az, r] of TH.avoid || []) { const a = q.x - ax, b = q.z - az, e = Math.hypot(a, b) || 1; if (e < r + 1.4) { const f = (r + 1.4 - e) * dt * 7; q.vx += (a / e + b / e * q.dir * .9) * f; q.vz += (b / e - a / e * q.dir * .9) * f; if (Math.hypot(q.way[0] - ax, q.way[1] - az) < r + 1) q.way = null; } } if (!q.way) q.way = [q.x, q.z];
    if (TH.swirl) { const [ax, az, R] = TH.swirl, a = q.x - ax, b = q.z - az, e = Math.hypot(a, b) || 1, f = Math.exp(-(e * e) / (R * R * .7)) * dt * 5.2; q.vx += (b / e - a / e * .12) * f; q.vz += (-a / e - b / e * .12) * f; }
    for (const o of G.ships) if (o !== q) { const a = q.x - o.x, b = q.z - o.z, e = Math.hypot(a, b); if (e < 2.6 && e > .01) { q.vx += a / e * dt * 3; q.vz += b / e * dt * 3; } }
    q.x += q.vx * dt; q.z += q.vz * dt; const yaw = Math.atan2(q.vx, q.vz); let d = yaw - q.model.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); q.model.rotation.y += d * Math.min(1, dt * 4); q.model.rotation.z = clamp(-d * .5, -.4, .4); const sy = seaY(q.x, q.z); q.model.position.set(q.x, sy + .08 + Math.sin(now() * 1.7 + q.ph) * .07, q.z);
    ribbons.push(q.trail, q.x - Math.sin(q.model.rotation.y) * q.r * .95, sy + .06, q.z - Math.cos(q.model.rotation.y) * q.r * .95); q.hit = Math.max(0, q.hit - dt * 3.6); q.model.u.uHit.value = q.hit; q.bar.visible = q.hp < q.max; q.bar.u.k.value = q.hp / q.max; q.bar.u.lag.value = q.lag += (q.hp / q.max - q.lag) * Math.min(1, dt * 3.2); { const z = q.bar.size * (1 + .25 * q.hit); q.bar.scale.set(z, z * 1.7, z); } if (q.bar.visible) q.bar.quaternion.copy(q.model.quaternion).invert().multiply(camera.quaternion);
    if (rand() < dt * 6 * Post.fx && TH.id !== 'moon' && TH.id !== 'caldera') { const a = q.model.rotation.y; fx.drops(q.x + Math.sin(a) * q.r * 1.1, sy + .12, q.z + Math.cos(a) * q.r * 1.1, 2, q.vx * .6, q.vz * .6, TH.id === 'fjord' ? SNOW : FOAM); } // bow wave
    if (q.hp < q.max && rand() < dt * 5 * Post.fx) fx.smoke(q.x, 1, q.z, 1, { s: .55, grow: 3.2, life: 2.8, a: .6, col: SOOT, rise: 1.5, vx: .5 });
    if (fight) { q.cool -= rate; if (q.cool <= 0 && pay()) { foeFire(q); q.cool = q.K.reload * rand(.75, 1.3); if (q.kind === 'cruiser' && rand() < .5) q.cool = .45; } }
  }
  for (const p of G.pylons) { if (!p.live) { if (rand() < dt * 3.5 * Post.fx) fx.smoke(p.x + .1, 1.3, p.z, 1, { s: .8, grow: 3.6, life: 4.2, a: .6, col: rand() < .3 ? WARM : SOOT, rise: 1.9, vx: .5, drag: .7 }); continue; } p.head.rotation.y += dt * 1.3; p.head.position.y = 5.5 + Math.sin(now() * 1.4 + p.x) * .12; p.hit = Math.max(0, p.hit - dt * 5); p.model.u.uHit.value = p.head.u.uHit.value = p.hit; p.model.u.uGlow.value = .75; p.head.u.uGlow.value = .8; p.bar.visible = p.hp < p.max; p.bar.u.k.value = p.hp / p.max; p.bar.quaternion.copy(camera.quaternion); if (fight) { p.cool -= rate; if (p.cool <= 0 && pay()) { foeFire(p); p.cool = rand(5.4, 8); } } }
  const c = G.core; if (c && c.model.parent) {
    c.core.rotation.y += dt * .8; c.core.rotation.x += dt * .5; c.core.position.y = 3.9 + Math.sin(now() * 1.2) * .15; c.rings.forEach((r, i) => { r.rotation.x += dt * (.5 + i * .3) * (i % 2 ? -1 : 1); r.rotation.y += dt * (.7 - i * .2); }); c.hit = Math.max(0, c.hit - dt * 5); c.model.u.uHit.value = c.hit * .4; c.core.u.uHit.value = c.hit; const ang = 1 + (1 - c.hp / c.max) * 2; c.core.u.uGlow.value = 1.05 + Math.sin(now() * 3 * ang) * .3; c.model.u.uGlow.value = .72; c.rings.forEach(r => r.u.uGlow.value = .9); if (G.state !== 'victory') c.beam.u.uA.value += ((G.state === 'title' || G.state === 'fly' ? 1.2 : .38) - c.beam.u.uA.value) * Math.min(1, dt * 2); c.bar.visible = !c.shielded && c.live; c.bar.u.k.value = Math.max(0, c.hp / c.max); c.bar.quaternion.copy(camera.quaternion);
    if (!c.shielded) { c.breakT = Math.min(1, c.breakT + dt * .9); shieldMat.uniforms.uBreak.value = c.breakT; if (c.breakT >= 1) c.shield.visible = false; if (fight && c.live) { c.cool -= rate; if (c.cool <= 0 && pay()) { for (let i = 0; i < 2; i++) { const t = foeTarget(), s = shell(V3(c.x, 5, c.z), t, false, G.sector > 1 && i ? 'fire' : '', foeHit); fx.mark(s.land[0], s.land[1], C.rose, s.T, .95); } Snd.efire(0); c.cool = rand(3.4, 5); } } }
  }
}
function dropRunner(q) { const x = clamp(cellX(q.x), 3, GW - 4); let z = 20; while (z < GH - 1 && map.type[idx(x, z)] !== LAND) z++; if (map.block[idx(x, z)] || map.wall[idx(x, z)]) return; const r = makeRunner(q.x, q.z); Object.assign(r, { cx: x, cz: z, px: q.x, pz: q.z, k: 0, dir: 0 }); G.runners.push(r); hint('Battering ram ashore. Shoot it, or trap it when you rebuild.', 2.6); Snd.runner(panOf(q.x)); }
// Sinking ships leave smoke and bubbles for a few seconds; scorched ground smoulders.
const wrecks = [];
function smoulder(dt) {
  for (let i = wrecks.length - 1; i >= 0; i--) { const w = wrecks[i]; w.t -= dt; if (w.t <= 0) { wrecks.splice(i, 1); continue; } if (rand() < dt * 11 * Post.fx) { fx.smoke(w.x, .2, w.z, 1, { s: .6 * w.big, grow: 3.4, life: 3, a: .62 * Math.min(1, w.t), col: SOOT, rise: 1.7, spread: .5 * w.big, vx: .5 }); if (rand() < .6) fx.smoke(w.x, .1, w.z, 1, { s: .4 * w.big, grow: 1.9, life: .8, a: .45 * Math.min(1, w.t), col: FIRE, rise: 1.2, spread: .4 * w.big }); } /* black smoke, lit from below */ if (rand() < dt * 10 * Post.fx) fx.drops(w.x + rand(-.6, .6), .05, w.z + rand(-.6, .6), 1, 0, 0); }
  if (rand() < dt * 9 * Post.fx) { const i = Math.floor(rand(map.burn.length)); for (let k = 0; k < 60; k++) { const j = (i + k * 23) % map.burn.length; if (map.burn[j]) { fx.smoke(wx(j % GW), .1, wz((j / GW) | 0), 1, { s: .42, grow: 3, life: 2.6, a: .5, col: rand() < .4 ? WARM : SOOT, rise: 1 }); break; } } }
}
function updateRunners(dt, fight) {
  for (const r of [...G.runners]) {
    r.k = Math.min(1, r.k + dt * (r.cross ? (fight ? r.cross / Math.hypot(wx(r.cx) - r.px, wz(r.cz) - r.pz) : 0) : fight || r.k < 1 ? 2.6 : 0)); if (r.cross && r.k >= 1) { r.cross = 0; if (map.wall[idx(r.cx, r.cz)]) { smashWall(r.cx, r.cz); wallsDirty = true; killRunner(r, 0); shake(.3); continue; } } const x = lerp(r.px, wx(r.cx), r.k), z = lerp(r.pz, wz(r.cz), r.k); if (r.k < 1) r.model.rotation.y = Math.atan2(wx(r.cx) - r.px, wz(r.cz) - r.pz); r.model.position.set(x, 0, z); ribbons.push(r.trail, x, .04, z); r.model.u.uGlow.value = 1 + .5 * Math.sin(now() * 9); if (fight && (r.mark = (r.mark || 0) - dt) <= 0) { r.mark = 1.1; Quads.add(0, x, .1, z, C.red, 1.7, .9, 2.4); } /* a ring now and then, or nobody finds it */ if (r.k < 1 && rand() < dt * 9 * Post.fx) fx.smoke(x, .08, z, 1, { s: .34, life: 1.1, a: .45, col: TH.id === 'fjord' ? SNOW : GRIT, rise: .3 });
    if (r.k >= 1 && fight) {
      let b = null, bd = 1e9; for (const k of map.keeps) { const d = Math.hypot(k.x - r.cx, k.z - r.cz); if (d < bd) { bd = d; b = k; } } const dx = Math.sign(b.x - r.cx), dz = Math.sign(b.z - r.cz); let s = Math.random() < .5 ? [dx || pick([-1, 1]), 0] : [0, dz || pick([-1, 1])]; if (rand() < .25) s = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]); const nx = r.cx + s[0], nz = r.cz + s[1], i = idx(nx, nz); if (!inGrid(nx, nz) || map.type[i] !== LAND || runnerAt(nx, nz) || map.block[i] === 2) continue;
      if (map.wall[i]) { smashWall(nx, nz); wallsDirty = true; killRunner(r, 0); shake(.3); continue; } if (map.block[i]) { const c = map.cannons.find(c => nx >= c.x && nx <= c.x + 1 && nz >= c.z && nz <= c.z + 1); if (c) hurtCannon(c); killRunner(r, 0); continue; } r.px = wx(r.cx); r.pz = wz(r.cz); r.cx = nx; r.cz = nz; r.k = 0;
    }
  }
}
function updateShots(dt) {
  for (let i = G.shots.length - 1; i >= 0; i--) {
    const s = G.shots[i]; if (!s) continue; s.t += dt / s.T; const t = Math.min(1, s.t), p = s.m.position; if (TH.bend) { const [a, b] = TH.bend(p, dt, Math.sin(t * PI)); s.ox += a; s.oz += b; } p.set(lerp(s.x0, s.x1, t) + s.ox, s.y0 * (1 - t) + .15 * t + 4 * s.H * t * (1 - t), lerp(s.z0, s.z1, t) + s.oz); s.m.rotation.x += dt * 9; s.m.rotation.y += dt * 7; streaks.push(s.trail, p.x, p.y, p.z);
    const c = G.core; let end = t >= 1; if (s.mine && t > .5 && c && c.shielded && c.live && (p.x - c.x) ** 2 + p.y ** 2 + (p.z - c.z) ** 2 < 32) end = true; if (!end && t > .3 && drifters.length && hitDrifter(p, s.mine)) { end = s.struck = true; } if (s.mine && G.state !== 'title' && (t >= 1 || !end && t > .35)) { const q = G.ships.find(q => inShip(q, p.x, p.y, p.z)); if (q) { s.on = q; end = true; } } if (end) { G.shots.splice(i, 1); s.m.removeFromParent(); s.trail.live = false; s.cb(s); } // on: the ship it struck, hull or sails
  }
}
function lance() {
  if (G.beam) return; const full = G.strike >= 100; if (G.state !== 'combat' || !full) { if (['select', 'picked', 'place', 'count', 'combat', 'cease', 'repair', 'tally'].includes(G.state)) { Snd.bad(); hint(full ? 'The Sky Lance is ready. It fires only in battle.' : `The Sky Lance is ${Math.floor(G.strike)}% charged. Hits and gold lanterns fill it.`); } return; }
  G.strike = 0; const m = makeBeam(C.cool, 1.15, 70, 1.4), m2 = makeBeam(C.ice, .38, 70, 1.6); m.add(m2); scene.add(m); G.beam = { m, t: 0, x: mouse.x, z: mouse.z, tick: 0 }; Snd.beam(); Post.flash(C.ice, .5); unhint(); banner('Sky lance', 'Sweep it across them', 1.2);
}
function updateLance(dt) {
  const b = G.beam; if (!b) return; b.t += dt; b.x += (mouse.x - b.x) * Math.min(1, dt * 7); b.z += (mouse.z - b.z) * Math.min(1, dt * 7); const k = Math.min(1, b.t * 6) * clamp((2.8 - b.t) * 4); b.m.position.set(b.x, 0, b.z); b.m.scale.set(k * (1 + .12 * Math.sin(b.t * 60)), 1, k); b.m.u.uA.value = 1.4 * k; shake(dt * 2.6); b.tick -= dt;
  fx.sparks(b.x, .2, b.z, 6, { col: C.ice, sp: 10, life: .7, size: .24, cs: 1.8 }); if (b.tick <= 0) { b.tick = .1; Quads.add(0, b.x, .08, b.z, C.ice, .9, .5, 3.4); if (b.t > (b.rp || 0)) { b.rp = b.t + .4; ripple(b.x, b.z, C.cool, .7); } let hit = 0; for (const q of [...G.ships]) if (Math.hypot(q.x - b.x, q.z - b.z) < 2.5) { hurtShip(q, 1); hit = 1; } for (const r of [...G.runners]) if (Math.hypot(r.model.position.x - b.x, r.model.position.z - b.z) < 2.4) killRunner(r, 200); for (const p of G.pylons) if (p.live && Math.hypot(p.x - b.x, p.z - b.z) < 2.5) { hurtPylon(p, .55); hit = 1; } const c = G.core; if (c.live && Math.hypot(c.x - b.x, c.z - b.z) < 5) { if (c.shielded) shieldHit(V3(b.x, 5, b.z)); else hurtCore(.55); } if (hit) fx.cubes(b.x, .6, b.z, 6, { col: C.hot }); }
  if (b.t > 2.8 && G.beam) { dropModel(m2of(b)); G.beam = null; }
}
const m2of = b => b.m;

/* ---------- endings ---------- */
function victory() {
  setState('victory'); G.piece = null; G.vt = 0; G.slow = .3; G.held = false; Snd.cue(null, { fade: .4 }); Snd.riser(); $('cine').classList.add('on'); caption('', ''); if (G.beam) { dropModel(G.beam.m); G.beam = null; } const c = G.core; c.bar.visible = false; c.shield.visible = false; G.blown = G.shown = false; G.rays = []; Post.flash(C.white, .7); shake(1); Post.shock(c.x, 4, c.z, 1.4);
  const t0 = performance.now() - G.stats.t0, st = G.stats; G.score += 5000 * G.sector; st.rounds = G.round; st.secs = t0 / 1000; let ang = .5; const pr = Math.max(1, 1.5 / camera.aspect);
  rig.cine = dt => {
    const v = G.vt; ang += dt * (v < 2.6 ? .32 : .10); if (v < 2.6) { const R = lerp(15, 10, smooth(0, 2.6, v)) * pr; rig.pos.set(Math.sin(ang) * R, lerp(3, 5.5, v / 2.6), c.z + Math.cos(ang) * R); rig.look.set(c.x, 4.2, c.z); }
    else { const k = 1 - Math.pow(1 - clamp((v - 2.6) / 7), 3), R = Math.min(52, lerp(15, 40, k) * lerp(1, pr, .8)); /* the castles of the background begin 56 away */ rig.pos.set(Math.sin(ang) * R, lerp(6, 17, k), lerp(c.z, 0, k) + Math.cos(ang) * R); rig.look.set(0, lerp(4.2, 5.5, k), lerp(c.z, -3, k)); if (G.rays[0]) { const q = smooth(5, 6.5, v); G.rays[0].scale.set(q + .001, 1, q + .001); } }
  };
}
function updateVictory(dt, rdt) {
  G.vt += rdt; const v = G.vt, c = G.core;
  if (!G.blown) {
    const k = v / 2.6; G.slow = .3; c.core.scale.setScalar(1 + k * .5 + Math.sin(v * 50) * .06 * k); c.core.u.uGlow.value = 1.6 + k * 2.6; c.rings.forEach((r, i) => { r.rotation.x += rdt * k * 9 * (i % 2 ? -1 : 1); r.rotation.z += rdt * k * 7; r.scale.setScalar(1 - k * .35); }); c.beam.u.uA.value = .6 + k * 1.1; shake(rdt * 1.6 * k);
    for (let i = 0; i < 5; i++) { const t = rand(TAU), u = rand(-.3, 1), r = Math.sqrt(1 - u * u), R = rand(4, 8); Sparks.add(c.x + Math.cos(t) * r * R, 4.2 + u * R, c.z + Math.sin(t) * r * R, -Math.cos(t) * r * R * 1.9, -u * R * 1.9, -Math.sin(t) * r * R * 1.9, C.amber, 1.6, .5, .16, 0, 0); }
    if (G.rays.length < Math.floor(k * 11)) { const b = makeBeam(C.amber, .09, 15, 1.1); b.position.set(c.x, 4.2, c.z); b.rotation.set(rand(-1.4, 1.4), rand(TAU), rand(-1.4, 1.4)); scene.add(b); G.rays.push(b); Snd.crash(0); Post.flash(C.amber, .06); }
    if (v >= 2.6) blowCore();
  } else {
    G.slow = v < 3 ? 1 : v < 4.4 ? .42 : Math.min(1, G.slow + rdt * .7); const w = U.uConv.value; w.z += dt * (9 + w.z * .35); w.w = Math.max(0, 1 - w.z / 110) * 1.6; skyU.uWin.value = smooth(3, 7, v); Far.N.u.uColor.value.lerpColors(C.hot, C.cool, skyU.uWin.value); buildMap.rocks[1].material.uniforms.uColor.value.copy(Far.N.u.uColor.value);
    for (const q of [...G.ships]) if (Math.hypot(q.x - w.x, q.z - w.y) < w.z) hurtShip(q, 99); G.pylons.forEach(p => { if (p.live && Math.hypot(p.x - w.x, p.z - w.y) < w.z) hurtPylon(p, 99); if (w.z > 20) p.model.u.uColor.value.lerp(C.cool, .1); }); for (const r of [...G.runners]) if (w.z > 25) killRunner(r, 0);
    G.fw = (G.fw || 0) - rdt; if (v > 4 && G.fw <= 0) { G.fw = rand(.09, .3); const s = pick([...map.cannons.map(c => [c.wx, c.wz]), ...map.keeps.map(k => [k.wx, k.wz]), [rand(-14, 14), rand(-18, -12)]]), col = pick([C.ice, C.cool, C.white, C.gold, C.ice]); G.rockets.push({ x: s[0], y: 1, z: s[1], vx: rand(-2, 2), vy: rand(13, 19), vz: rand(-2, 2), t: rand(.8, 1.15), col, trail: streaks.add(col, .14, 1.2) }); }
    if (v > 6.2 && !G.shown) { G.shown = true; showEnd(true); }
  }
}
function blowCore() {
  const c = G.core; G.blown = true; G.shown = false; G.rays.forEach(dropModel); G.rays = []; Snd.mega(); setTimeout(() => { if (G.state === 'victory') Snd.cue('victory', { fade: .1 }); }, 1500); Post.flash(C.white, 1.15); G.slow = 1; Post.shock(c.x, 4, c.z, 2.4, .7); Post.shock(c.x, 4, c.z, 1.6, 1.3); shake(1.4); U.uConv.value.set(c.x, c.z, 0, 1.6);
  for (let i = 0; i < 9; i++) fx.cubes(c.x, .6 + i * .7, c.z, 90, { col: i % 3 ? C.hot : C.amber, cs: .9, sp: 8 + i * 1.7, up: .9, size: .4, life: 3.2, spread: 2, drag: .6 }); fx.sparks(c.x, 4, c.z, 1100, { col: C.amber, sp: 26, up: .25, life: 2.2, size: .24, drag: 1.4, g: 5, cs: 1.5, spread: 1.5 }); fx.sparks(c.x, 4, c.z, 500, { col: C.white, sp: 36, up: .15, life: 1.4, size: .16, drag: 1.8, g: 3, cs: 1.2, spread: 1 }); fx.sparks(c.x, 1, c.z, 900, { col: C.hot, sp: 24, up: -.1, life: 2.6, size: .34, drag: 1.2, g: 1, cs: 1.3, spread: 2 });
  for (let i = 0; i < 4; i++) Quads.add(0, c.x, .1 + i * .02, c.z, i % 2 ? C.white : C.amber, 1.8, 1 + i * .5, 14 + i * 9); Quads.add(1, c.x, 4, c.z, C.amber, 1.6, .7, 11); Quads.add(4, c.x, 4, c.z, C.ice, 1.8, 1.3, 20); Quads.add(4, c.x, 4, c.z, C.amber, 1.4, 1.9, 30); const nb = makeBeam(C.cool, .5, 70, .9); nb.position.set(c.x, 0, c.z); nb.scale.set(.01, 1, .01); scene.add(nb); G.rays.push(nb); ripple(c.x, c.z, C.amber, 1.5); dropModel(c.model); G.rays.push(makeCrater(c.x, c.z)); for (let i = 0; i < 5; i++) flashLight(c.x + rand(-6, 6), 5, c.z + rand(0, 9), C.amber, 9);
}
function updateRockets(dt) { for (let i = G.rockets.length - 1; i >= 0; i--) { const r = G.rockets[i]; r.t -= dt; r.vy -= 9 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; streaks.push(r.trail, r.x, r.y, r.z); if (r.t <= 0) { r.trail.live = false; G.rockets.splice(i, 1); const n = 150; for (let k = 0; k < n; k++) { const u = rand(-1, 1), t = rand(TAU), q = Math.sqrt(1 - u * u), s = rand(7, 11); Sparks.add(r.x, r.y, r.z, Math.cos(t) * q * s, u * s, Math.sin(t) * q * s, k % 5 ? r.col : C.white, 2.2, rand(1.1, 2.1), .46, 1.3, 2.2); } Quads.add(1, r.x, r.y, r.z, r.col, .9, .35, 2.8); Quads.add(4, r.x, r.y, r.z, r.col, 1, .8, 5); Snd.rocket(panOf(r.x)); ripple(r.x, r.z, r.col, .5); } } }
function defeat() {
  bank(); Saves.put(TH.id, G.sector > 1 || G.entry.score > 0 ? { sector: G.sector, score: G.entry.score, strike: G.entry.strike, diff: G.diff } : null); // a fallen siege goes back to the start of its sector
  setState('defeat'); map.leak.fill(0); G.vt = 0; const k = G.home || homeKeep(); Snd.cue('defeat', { fade: .3 }); Snd.boom(2.4, 0); banner('Walls breached', '', 1.6); $('cine').classList.add('on'); caption('', ''); shake(1); Post.flash(C.red, .6); G.fell = false; G.shown = false; U.uConvC.value.copy(C.hot); const p0 = rig.pos.clone(), l0 = rig.look.clone(), pr = Math.max(1, 1.4 / camera.aspect); let a = .3;
  rig.cine = dt => { a += dt * .1; const e = smooth(0, 2.4, G.vt); rig.pos.lerpVectors(p0, V3(k.wx + Math.sin(a) * 12 * pr, 7 * pr, k.wz + Math.cos(a) * 12 * pr), e); rig.look.lerpVectors(l0, V3(k.wx, 1.5, k.wz), e); };
}
function updateDefeat(dt, rdt) {
  G.vt += rdt; const v = G.vt, k = G.home || homeKeep(); Post.final.grey.value = smooth(2.5, 5, v) * .55; if (v > 1.4) { const w = U.uConv.value; if (w.z < 0) w.set(k.wx, k.wz, 0, 1.5); w.z += dt * (5 + w.z * .4); w.w = Math.max(0, 1.5 - w.z / 60); Walls.mesh.u.uDown.value = smooth(1.6, 3, v); }
  if (v > 1.4 && v < 3.2) { map.keeps.forEach(q => { q.model.u.uDis.value = clamp((v - 1.4) / 1.6); q.model.gem.u.uDis.value = q.model.u.uDis.value; q.model.u.uColor.value.lerp(C.hot, .06); if (rand() < .5) fx.cubes(q.wx, rand(.3, 3), q.wz, 4, { col: C.hot, sp: 3, size: .22, spread: .8, life: 1.8 }); }); if (!G.fell && v > 2.2) { G.fell = true; fx.boom(k.wx, 1, k.wz, C.hot, 3); Snd.boom(2.6, 0); shake(1); for (const c of [...map.cannons]) { fx.boom(c.wx, .4, c.wz, C.hot, 1.2); fx.cubes(c.wx, .5, c.wz, 30, { col: C.hot, size: .25 }); removeCannon(c); } } }
  if (v > 4 && !G.shown) { G.shown = true; showEnd(false); }
}

/* ---------- HUD ---------- */
const pops = Array.from({ length: 16 }, () => { const d = document.createElement('div'); d.className = 'pop'; $('pops').append(d); return { d, t: 9, p: V3() }; }); let popI = 0;
function pop(x, y, z, text, cls = '') { const o = pops[popI++ % pops.length]; o.t = 0; o.p.set(x, y, z); o.d.textContent = tc(text); o.d.className = 'pop ' + cls; }
function updatePops(dt) { const v = V3(); for (const o of pops) { if (o.t > 1.3) { if (o.d.style.opacity !== '0') o.d.style.opacity = '0'; continue; } o.t += dt; v.copy(o.p); v.y += o.t * 1.4; v.project(camera); o.d.style.opacity = v.z > 1 ? 0 : String(clamp((1.3 - o.t) * 2.4)); o.d.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px,${(.5 - v.y * .5) * innerHeight}px) translate(-50%,-50%) scale(${1 + Math.max(0, .18 - o.t) * 3})`; } }
// Half a second to notice a line, then four words a second: an easy reading pace. No message goes sooner than that.
const readTime = s => .5 + String(s).split(/\s+/).filter(Boolean).length / 4;
let banT; function banner(a, b = '', secs = 1.25) { secs = Math.max(secs, readTime(`${a} ${b}`)); const e = $('banner'); e.querySelector('b').textContent = tc(a); e.querySelector('span').textContent = tc(b); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => e.classList.remove('on'), secs * 1000); }
let hintT; const baseHint = () => { const t = mouse.touch; return tc(({ select: `${t ? 'Tap' : 'Click'} one of the castles.` + (squat ? '' : ' ' + (TH.tip ? TH.twist : 'The keep you pick gets a finished wall. The others are bonus territory.')), place: !G.left ? '' : t ? 'Drag to aim, then press Place.' : 'Click to place. They must sit inside sealed walls.', combat: G.strike >= 100 ? t ? 'The Sky Lance is full. Tap it, then drag it across them.' : 'The Sky Lance is full. Press Space, then sweep it across them.' : G.round > 1 && TH.tip ? TH.tip : t ? 'Tap or hold to fire. Every cannon reloads when its shell lands.' : 'Click or hold to fire. Every cannon reloads when its shell lands.', repair: G.round % 2 === 0 && G.terr && G.terr.sealed ? 'Your keep is closed. Wall in a gold lantern with it to charge the Sky Lance.' : G.terr && G.terr.sealed && !(G.gaps && G.gaps.size) ? 'Your keep is closed. Wall in another one, or press Done.' : t ? 'Fill the glowing squares: drag to aim, then press Place. Corners may touch.' : 'Click to place, right-click or R to rotate, X to scrap a piece.' })[G.state] || ''); };
function hint(s, secs = 0) { secs = Math.max(secs, readTime(s)); $('hint').textContent = tc(s); $('hint').classList.add('hot'); clearTimeout(hintT); hintT = setTimeout(unhint, secs * 1000); }
function unhint() { clearTimeout(hintT); $('hint').classList.remove('hot'); $('hint').textContent = baseHint(); }
function caption(a, b, secs = 3.2) { const c = $('cap'); c.style.setProperty('--hold', secs + 's'); c.classList.remove('on'); void c.offsetWidth; c.querySelector('b').textContent = tc(a); c.querySelector('span').textContent = tc(b); if (a) c.classList.add('on'); }
const mini = s => { const [w, h] = ext(s); return `<i class="mini" style="grid-template-columns:repeat(${w},1fr);--w:${w};--h:${h}">${s.map(([x, z]) => `<i style="grid-area:${z + 1}/${x + 1}"></i>`).join('')}</i>`; };
function drawDock() {
  const d = $('dock'); document.body.classList.toggle('touchy', mouse.touch); if (!$('hint').classList.contains('hot')) $('hint').textContent = baseHint(); const s = G.state; let h = '';
  if (s === 'repair' && G.piece) h = `<div><small>Now</small>${mini(G.piece)}</div><div class="nx"><small>Next</small>${mini(G.next)}</div>`; else if (s === 'place') h = `<div><small>Cannons to Place</small><p class="pips">${Array.from({ length: G.left }, () => '<i class="gun"></i>').join('') || 'All Set'}</p></div>`; else if (s === 'combat' || s === 'count') { const L = guns(); h = `<div><small>${L[0] && !L[0].b ? 'The Keep Fires' : 'Cannons Ready'}</small><p class="pips" id="guns">${L.map(() => '<i class="gun"></i>').join('') || 'None'}</p></div>`; }
  d.innerHTML = h; d.hidden = !h; $('touch').hidden = !(mouse.touch && (s === 'repair' || s === 'place' && G.left)); $('rotBtn').hidden = $('scrapBtn').hidden = s !== 'repair'; $('skipPhase').hidden = !(s === 'place' || s === 'repair'); drawFoe();
}
function drawFoe() { const c = G.core; if (!c) return; $('pyl').innerHTML = G.pylons.map(p => `<i style="--k:${p.live ? Math.max(.08, p.hp / p.max) : 0}"></i>`).join(''); }
const last = {}; const put = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } };
let shownScore = 0;
function updateHud(dt) {
  shownScore += (G.score - shownScore) * Math.min(1, dt * 9); if (Math.abs(G.score - shownScore) < 1) shownScore = G.score; put('score', Math.round(shownScore).toLocaleString()); put('where', `Sector ${G.sector}, Round ${G.round}`); const m = Math.min(5, 1 + Math.floor(G.combo / 6)); put('mult', m > 1 ? `Streak ×${m}` : ''); const timed = ['select', 'place', 'combat', 'repair'].includes(G.state); const sec = Math.max(0, Math.ceil(G.timer)); put('clock', timed ? String(sec) : ''); $('bar').style.transform = `scaleX(${timed ? clamp(G.timer / G.tMax) : 0})`; document.body.classList.toggle('late', timed && G.timer < 5.05 && G.state !== 'select');
  if (timed && sec !== G.lastSec) { if (sec <= 5 && sec > 0 && G.lastSec !== 99 && G.state !== 'select') { Snd.tick(sec > 1); } G.lastSec = sec; }
  const c = G.core; if (c) { $('coreBar').style.transform = `scaleX(${clamp(c.hp / c.max)})`; put('coreTxt', c.shielded ? 'Core Shielded' : 'Core Exposed'); if (G.state === 'combat') G.pylons.forEach((p, i) => { const e = $('pyl').children[i]; if (e) e.style.setProperty('--k', p.live ? Math.max(.08, p.hp / p.max) : 0); }); }
  const g = $('guns'); if (g && G.state === 'combat') { const L = guns(); if (L.length !== g.children.length) drawDock(); else L.forEach((c, i) => g.children[i].classList.toggle('off', c.busy > 0)); }
  $('lance').style.setProperty('--k', G.strike / 100); $('lance').classList.toggle('full', G.strike >= 100);
}
function showEnd(win) {
  const s = G.stats, acc = s.shots ? Math.round(s.hits / s.shots * 100) : 0, nb = G.score > (G.bestWas || 0); bank(); const last = win && G.sector >= 3, nx = THEATRES[(THEATRES.indexOf(TH) + 1) % THEATRES.length]; if (last) { const w = store.get('won', {}); w[TH.id] = Math.max(w[TH.id] ?? -1, G.low ?? G.diff); store.set('won', w); }
  $('endH').textContent = win ? (last ? 'Theatre Conquered' : 'Sector Reclaimed') : 'The Keep Has Fallen'; $('endP').textContent = tc(win ? (last ? `All three cores in ${TH.name} are dark. Next on the map: ${nx.name}.` : `Core ${G.sector} of 3 in ${TH.name} is gone and its fleet went with it.`) : 'No keep was sealed when the clock ran out. Close the smallest gap first next time.');
  $('stats').innerHTML = [['Score', G.score.toLocaleString() + (nb ? ' (Best)' : '')], ['Accuracy', acc + '%'], ['Ships Sunk', s.sunk], ['Walls Laid', s.walls], ['Rounds', G.round]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('nextBtn').textContent = win ? (last ? 'Next Theatre' : 'Next Sector') : 'Retry Sector'; $('end').className = 'screen on ' + (win ? 'win' : 'lose'); $('cine').classList.remove('on');
  if (!win) return; const old = last && Saves.all()[nx.id], keep = old && Saves.begun(old); if (last) Saves.put(TH.id, null);
  if (keep) { G.next = { ...old, th: nx.id, resume: true }; $('endP').textContent = `All Three Cores in ${TH.name} Are Dark. Your Siege of ${nx.name} Is Waiting at ${Saves.stage(old)}.`; } // never start over a siege already under way there
  else { G.next = { th: last ? nx.id : TH.id, sector: last ? 1 : G.sector + 1 }; Saves.put(G.next.th, { sector: G.next.sector, score: G.score, strike: G.strike, diff: G.diff, low: last ? null : G.low }); }
}

/* ---------- weather ---------- */
const bolt = { next: 6, t: 9, seq: [], range: [9, 24] };
function storm(dt) { // distant lightning: two or three flickers, then thunder a beat later
  bolt.next -= dt; bolt.t += dt; if (bolt.next < 0) { bolt.next = rand(...(bolt.range || [1e9, 1e9])); bolt.t = 0; bolt.seq = [[0, 1], [.09, .35], [.16, .9], [rand(.3, .5), .6]]; const a = rand(-1.3, 1.3); U.uBolt.value.set(Math.sin(a), .32, -Math.cos(a), 0); const k = G.state === 'title' || G.state === 'fly' ? .4 : .2; setTimeout(() => Snd.thunder(Math.sin(a) * .7, k), rand(500, 1500)); }
  let w = 0; for (const [t, k] of bolt.seq) if (bolt.t > t) w = Math.max(w, k * Math.exp(-(bolt.t - t) * 13)); U.uBolt.value.w = w * (calm ? .15 : 1);
}

/* ---------- main loop ---------- */
// A closed side panel can shrink the page to nothing. Hold the battle until it is back.
const gone = () => innerWidth < 2 || innerHeight < 2, holdFire = () => { if (!G.paused) { togglePause(true); if (G.paused) tapped.quiet = Math.max(tapped.quiet, performance.now() + 700); } }; /* this pause comes by itself, perhaps under a thumb that is still firing */ let away = false, settling = 0; // away: the player has clicked on something outside the game
let seen = ''; const wide = () => innerWidth + ' x ' + innerHeight; function resize() { seen = wide(); measure(); Quality.resized(); if (gone()) holdFire(); else if (rig.name && !rig.cine) goPose(rig.name, rig.rate); }
function tick(rdt) {
  const dt = G.paused ? 0 : rdt * G.slow; U.uTime.value += dt; G.t += dt; let s = G.state; const fight = s === 'combat' || s === 'title';
  if (!G.paused) {
    if (['select', 'place', 'count', 'combat', 'cease', 'repair', 'tally'].includes(s)) G.timer -= dt; const sw = U.uSweep.value; if (sw.y > 0) { sw.x += dt * 34; if (sw.x > 26) sw.y = Math.max(0, sw.y - dt * 4); }
    updateFoes(dt, fight); updateRunners(dt, s === 'combat'); updateShots(dt); updateLance(dt); updateRockets(dt); if (s !== 'victory' && s !== 'defeat' && TH.update) TH.update(dt, fight); updateDrifters(dt, fight); updateBombs(dt); smoulder(dt); s = G.state; // a hit above may have ended the battle
    if (s === 'combat') { G.wave -= dt; if (G.wave <= 0 && G.reserve > 0 && G.timer > 5 && G.ships.length < 2 + G.sector) { G.reserve--; G.wave = 2.2; spawnShip(rand() < .12 * G.sector ? 'cruiser' : 'skiff').cool = 2; } G.fireGap -= dt; if (G.held) tryFire(); if (G.timer <= 0) toCease(); } else if (s === 'cease') { if (!inAir() || G.timer <= 0) { if (G.t > .8) toRepair(); } }
    else if (s === 'count') { const n = Math.floor(G.t / .8); if (n >= G.called && G.called < 3) { banner(['Ready', 'Aim', 'Fire!'][G.called], '', .75); Snd.call(G.called); if (G.called === 2) { const n = G.sector * 2 + G.round, siege = n % 2 === 0; Snd.cue(siege ? 'siege' : 'combat', { fade: .1, bar: siege ? [0, 8, 16][(n >> 1) % 3] || 1e-6 : [0, 16, 8, 24][(n >> 1) % 4] || 1e-6 }); } G.called++; } if (G.t > 2) toCombat(); }
    else if (s === 'select') { if (G.timer <= 0) chooseKeep(G.hover || homeKeep()); } else if (s === 'picked') { if (G.t > .9) toPlace((TH.first || 2) + Math.min(3, G.sector)); } else if (s === 'place') { if (G.timer <= 0) toCount(); } else if (s === 'repair') { if (G.timer <= 0) toTally(); } else if (s === 'tally') { if (G.timer <= 0) { G.round++; keepRound(); toPlace(roundGuns()); } } else if (s === 'victory') updateVictory(dt, rdt); else if (s === 'defeat') updateDefeat(dt, rdt);
    else if (s === 'title') { G.fw = (G.fw || 0) - dt; if (G.fw <= 0 && G.ships.length) { G.fw = rand(.25, .8); const q = pick(G.ships); mouse.x = q.x + rand(-2, 2); mouse.z = q.z + rand(-2, 2); const c = pick(map.cannons); if (c && c.busy <= 0) { G.state = 'combat'; G.fireGap = 0; tryFire(); G.state = 'title'; } } }
    if (wallsDirty) { wallsDirty = false; if (s === 'repair') refreshTerritory(); else updateWalls(); } // sealed ground stays yours until the battle ends
  }
  for (const c of map.cannons) {
    c.busy = Math.max(0, c.busy - dt); c.recoil = Math.max(0, c.recoil - dt * 4); c.hitF = Math.max(0, (c.hitF || 0) - dt * 4); if (s === 'combat' && c.active && c.busy <= 0) aimCannon(c, mouse.x, mouse.z, Math.min(1, dt * 8)); c.b.position.z = -c.recoil * .35; c.b.rotation.x = -.62; const rd = c.active ? (c.busy > 0 ? .45 : 1.15) : .25, a = clamp((now() - c.born) * 3), flick = c.hp < 3 ? .65 + .35 * Math.sin(now() * (c.hp < 2 ? 31 : 14)) : 1;
    c.model.u.uGlow.value = rd * flick; c.t.u.uGlow.value = rd * flick; c.b.u.uGlow.value = (c.busy > 0 ? .5 + .7 * (1 - c.busy / c.T) : 1.3) * (c.active ? flick : .3); c.model.u.uHit.value = c.t.u.uHit.value = c.hitF; c.model.scale.setScalar(a < 1 ? .3 + .7 * a + Math.sin(a * PI) * .25 : 1);
  }
  for (const k of map.keeps) { k.busy = Math.max(0, (k.busy || 0) - dt); const on = k.sealed, hov = s === 'select' && G.hover === k; k.lift += ((on || hov ? 1.35 : s === 'select' || s === 'fly' ? 1 : .5) - k.lift) * Math.min(1, rdt * 4); const bad = s === 'repair' && k === G.leakAt && !G.terr.sealed; k.model.u.uGlow.value = k.lift * (bad ? .7 + .5 * Math.sin(now() * 9) : 1); k.model.gem.u.uGlow.value = k.lift * 1.3; k.model.gem.rotation.y += dt * (on ? 2 : .6); k.model.gem.position.y = k.model.gemY + Math.sin(now() * 1.8 + k.i) * .1; if (s !== 'defeat') k.model.u.uColor.value.lerp(bad ? C.red : C.cool, Math.min(1, rdt * 5)); const w = s === 'victory' && G.blown ? 1.6 : on ? (s === 'title' ? .26 : .12) : hov ? .8 : 0; k.beam.u.uA.value += (w - k.beam.u.uA.value) * Math.min(1, rdt * 3); k.beam.visible = k.beam.u.uA.value > .01; }
  for (const n of map.nodes) { n.model.k.rotation.y += dt * 1.5; n.model.k.position.y = .62 + Math.sin(now() * 2 + n.x) * .08; n.model.k.u.uGlow.value = n.on ? 2.2 : .8; n.model.u.uGlow.value = n.on ? 1.8 : .6; }
  if (G.pointerDirty !== 0 && s !== 'title' && !(mouse.touch && !down.size)) aim(); /* with no finger on the glass the aim stays where it was in the world, also while the camera moves */ updateGhost(); reticle.visible = s === 'combat' && !G.paused; if (reticle.visible) { const L = guns(), r = L.filter(c => !(c.busy > 0)).length; reticle.position.set(mouse.x, .16, mouse.z); reticle.u.uC.value.copy(G.snap ? C.gold : r ? C.ice : C.red); reticle.u.uReady.value = L.length ? r / L.length : 0; reticle.scale.setScalar(G.snap ? 1.15 : 1); }
  if (s === 'select') { let h = null; for (const k of map.keeps) if (Math.hypot(k.wx - mouse.x, k.wz - mouse.z) < 4.6 && mouse.over) h = k; if (h !== G.hover) { G.hover = h; if (h) Snd.hover(); } }
  if (s === 'select' || s === 'place' || s === 'repair') { const n = map.nodes.find(n => Math.hypot(wx(n.x) - mouse.x, wz(n.z) - mouse.z) < .8) || null; if (n !== G.overNode) { G.overNode = n; if (n && !n.on && !G.paused && (G.toldNode = (G.toldNode || 0) + 1) < 4) hint('Gold lantern: wall it in with a keep to charge the Sky Lance.', 2.8); } } // pointed at a lantern: say what it is, the first few times
  canvas.style.cursor = s === 'combat' || s === 'repair' || s === 'place' ? 'none' : G.hover && s === 'select' ? 'pointer' : 'default';
  Flames.update(dt); storm(rdt); updateDataTex(dt || .0001); updateLift(rdt); updateCamera(rdt); ribbons.update(dt); streaks.update(dt); Post.update(rdt); Post.final.heat.value += ((s === 'combat' || s === 'count' ? 1 : 0) - Post.final.heat.value) * Math.min(1, rdt * 2); Sparks.flush(); Smoke.flush(); Cubes.flush(); Quads.flush(); updatePops(rdt); updateHud(rdt);
}
let prev = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - prev) / 1000; prev = t; const rdt = Math.min(.05, Math.max(0, raw)); if (seen !== wide()) dispatchEvent(new Event('resize')); /* Safari can leave this out when a hidden page is shown */ if (G.manual || gone()) return;
  if (raw > 0 && raw < .5 && !document.hidden && !(Quality.apple && Gate.shut)) Quality.frame(raw * 1000, G.paused || ['title', 'select', 'place', 'tally'].includes(G.state), performance.now() - SLICE.end < 60, G.state === 'combat'); // third: sounds are still being made, which slows frames for a while. Before drawing, so a change of level never shows a blank frame. Longer gaps are tab switches, not slow frames. Safari runs a page inside another at half speed until the first tap, which says nothing about the device
  tick(rdt); Quality.begin(); Post.render(); Quality.end();
}
/* ---------- input wiring ---------- */
const hideAll = () => ['title', 'end', 'help', 'home', 'pause'].forEach(i => $(i).classList.remove('on', 'win', 'lose', 'set'));
let btns = 0, who = null; const down = new Map(); // the mouse buttons held on the field, the pointer in charge, and every finger on the field with its last place
function fieldPress(b) {
  if (G.paused) return; if (b === 2) { rotatePiece(); return; } if (b || G.state !== 'combat' && (early() || G.t < .35)) return; // the second half of a double tap on Resume or Skip Flyover, or a hand still going when the next phase begins
  if (G.state === 'combat') { G.held = true; tryFire(); } else if (G.state === 'select') { let k = null, b = 6; for (const q of map.keeps) { const d = Math.hypot(q.wx - mouse.x, q.wz - mouse.z); if (d < b) { b = d; k = q; } } chooseKeep(k); } else if (!mouse.touch) { if (G.state === 'repair') placePiece(); else if (G.state === 'place') placeCannon(); }
}
canvas.addEventListener('pointerdown', e => {
  Snd.init(); if (e.isPrimary) down.clear(); /* a lift that never arrived must not leave a finger down for good */ const helper = down.size && G.state !== 'combat'; down.set(e.pointerId, e); if (helper) return; // while building, the finger that aims stays in charge
  who = e.pointerId; steps.length = 0; steps.push([performance.now(), e]); track(e); try { canvas.setPointerCapture(e.pointerId); } catch { } btns = e.buttons; fieldPress(e.button);
});
// A second button going down while another is still held arrives as a move, not as a press, so quick left-then-right clicks are picked up here.
canvas.addEventListener('pointermove', e => { if (down.has(e.pointerId)) down.set(e.pointerId, e); if (down.size && e.pointerId !== who) return; steps.push([performance.now(), e]); if (steps.length > 40) steps.shift(); if (resting && Math.hypot(e.clientX - resting[0], e.clientY - resting[1]) > 24) resting = null; const was = mouse.touch; track(e); if (was !== mouse.touch) drawDock(); /* a touch laptop: the hand is back on the mouse */ if (!btns) return; const more = e.buttons & ~btns; btns = e.buttons; if (more & 1) fieldPress(0); if (more & 2) fieldPress(2); if (!(btns & 1)) G.held = false; });
// A fingertip rolls a little as it leaves the glass. If it had been resting, and moved by a hair just before it left, only the resting place counts.
const steps = []; function steady() { const n = performance.now(), end = steps[steps.length - 1]; for (let i = steps.length - 2; i >= 0 && n - steps[i + 1][0] < 110; i--) if (steps[i + 1][0] - steps[i][0] > 60) { if (Math.hypot(end[1].clientX - steps[i][1].clientX, end[1].clientY - steps[i][1].clientY) < 14) track(steps[i][1]); return; } }
function letGo(e) { if (e.type === 'pointerup' && e.pointerId === who && mouse.touch && (G.state === 'repair' || G.state === 'place') && steps.length > 1) steady(); steps.length = 0; if (e.type !== 'blur') { if (!down.delete(e.pointerId)) return; /* a finger lifted from a button, not from the field */ if (down.size) { if (e.pointerId === who) { const [id, last] = [...down].pop(); who = id; if (G.state === 'combat') track(last); /* while building, the piece stays until that finger moves */ } return; } } dropAll(); if (resting && e.type === 'pointerup' && (G.state === 'repair' || G.state === 'place')) bringHome(); }
function dropAll() { down.clear(); steps.length = 0; who = null; btns = 0; G.held = false; }
// Now and then a phone forgets to say that a finger has gone. When the last touch ends, none can be left.
for (const t of ['touchend', 'touchcancel']) addEventListener(t, e => { if (e.touches && !e.touches.length && down.size) setTimeout(() => { if (mouse.touch) dropAll(); }, 0); }, { passive: true });
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, letGo); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('blur', () => { if (performance.now() < settling) return; away = true; holdFire(); }); for (const t of ['focus', 'pointerdown', 'keydown']) addEventListener(t, () => { away = false; }, true);
// Finger or mouse is known from the first press on, even one on a button, so hints and controls suit it from the start.
addEventListener('pointerdown', e => { const t = e.pointerType !== 'mouse'; if (t !== mouse.touch) { mouse.touch = t; drawDock(); } }, true);
// On the battlefield a finger only plays: no swipe back to the last page from the edge, no magnifier. The empty listener lets buttons light up under a finger on iPhones.
// Should a page of its own ever end up zoomed in, fingers may zoom it back.
const zoomed = () => (window.visualViewport?.scale || 1) > 1.01; window.visualViewport?.addEventListener('resize', () => document.documentElement.classList.toggle('zoomed', zoomed()));
canvas.addEventListener('touchstart', e => { if (!zoomed()) e.preventDefault(); }, { passive: false }); addEventListener('touchstart', () => { }, { passive: true });
// Wheel: a notch turns the piece once. A trackpad swipe is one long stream of small moves, and also turns it once.
const spin = { last: -1e9, sum: 0, done: false };
canvas.addEventListener('wheel', e => { e.preventDefault(); const n = performance.now(); if (n - spin.last > 60) { spin.sum = 0; spin.done = false; } spin.last = n; spin.sum += e.deltaY * (e.deltaMode ? 30 : 1); if (!spin.done && Math.abs(spin.sum) > 8) { spin.done = true; rotatePiece(); } }, { passive: false });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const k = /^Key[A-Z]$/.test(e.code) && !/^[a-z]$/i.test(e.key) ? e.code[3].toLowerCase() : e.key.toLowerCase(); // letters go by position on keyboards with another alphabet
  const typing = /^(A|BUTTON|INPUT)$/.test(document.activeElement?.tagName || ''), esc = k === 'escape' || k === 'p', sheet = ['help', 'home', 'pause'].find(i => $(i).classList.contains('on'));
  if (e.repeat) { if (k === ' ' && !typing || k === 'enter' && !/INPUT/.test(document.activeElement?.tagName || '')) e.preventDefault(); return; } // one press, one action: a held X must not throw away the whole repair clock, nor a held Enter press a button again and again
  if (k === 'm') { toggleMute(); return; } if (k === 'f') { toggleFull(); return; }
  if (sheet) { if (esc || (k === 'enter' && !typing)) { e.preventDefault(); if (sheet === 'home') shutHome(); else if (sheet === 'help') $('help').classList.remove('on'); else if ($('pause').classList.contains('set')) settings(false); else togglePause(false); } return; } // with a sheet open, no key reaches the battle
  if (esc) togglePause(); else if (k === 'r' || k === 'e') rotatePiece(); else if (k === 'q') { rotatePiece(); rotatePiece(); rotatePiece(); } else if (k === 'x') scrapPiece();
  else if (k === ' ') { if (G.state === 'fly') { e.preventDefault(); endFly(); } else if (G.state === 'combat') { e.preventDefault(); document.activeElement?.blur?.(); lance(); } else if (G.state === 'repair') { e.preventDefault(); rotatePiece(); } else if (!typing) e.preventDefault(); }
  else if (k === 'enter' && !typing) { if (G.state === 'title') $('playBtn').click(); else if (G.state === 'fly') endFly(); else if (G.state === 'place' || G.state === 'repair') skipPhase(); }
});
function skipPhase() { if (G.state === 'repair' && !(G.terr && G.terr.sealed)) { hint('Seal a keep first', 1.4); Snd.bad(); return; }
  const since = performance.now() - (G.askedSkip || -1e9); if (G.state === 'place' && G.left && since < 450) return; // a double tap is not an answer
  if (G.state === 'place' && G.left && since > 4500) { G.askedSkip = performance.now(); Snd.bad(); hint(G.left > 1 ? `${G.left} cannons still to place. Press again to go without them.` : 'One cannon still to place. Press again to go without it.', 4); return; }
  if (G.state === 'place' || G.state === 'repair') { G.askedSkip = 0; G.timer = Math.min(G.timer, .15); }
}
function togglePause(f) { if (['title', 'victory', 'defeat', 'boot', 'fly'].includes(G.state)) return; G.paused = f ?? !G.paused; $('pause').classList.toggle('on', G.paused); $('pauseH').textContent = 'Paused'; $('resumeBtn').textContent = 'Resume'; $('quitBtn').hidden = false; if (G.paused) { drawMenus(); $('leave').textContent = G.round > 1 ? `If You Leave, You Come Back to the Start of Round ${G.round}.` : `If You Leave, Sector ${G.sector} Starts Over.`; if (Quality.apple && self !== top) $('leave').textContent += ' Safari Forgets It Once Closed.'; } Snd.slow(G.paused); G.held = false; }
// The pause sheet doubles as the settings sheet on the title and end screens.
function settings(on) { const e = $('pause'); e.classList.toggle('on', on); e.classList.toggle('set', on); $('pauseH').textContent = on ? 'Settings' : 'Paused'; $('resumeBtn').textContent = on ? 'Done' : 'Resume'; $('quitBtn').hidden = on; if (on) { Snd.click(); drawMenus(); } }
function toggleMute() { Snd.mute(!Snd.muted); store.set('mute', Snd.muted); $('muteBtn').setAttribute('aria-pressed', Snd.muted); $('muteBtn').title = Snd.muted ? 'Sound Off' : 'Sound On'; }
function toggleFull() { settling = performance.now() + 1500; /* going full screen can look like leaving */ try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); p && p.catch && p.catch(() => { }); } catch { } }
/* One tap, one deed. A phone makes its click only once the finger has gone up, and aims it at whatever lies under the finger by then. So the second half of a double tap pressed what the
   first half had uncovered, and a thumb still hammering away could press what was on the results as they came. Now a tap counts only if no page has opened or closed since it began, nor just
   before it: .3 seconds, or .7 for what comes by itself, the results and the card at the gate. A button that did its work as the finger came down makes no click at all. Keys have no detail
   and always pass. What counts is the press, not the button: when it came down, and whether it has done its work. Without a press to go by (some trackpads send none) only the pause counts. */
const tapped = { turn: -1e9, quiet: 0, at: -1e9, end: -1e9, spent: false }, early = () => performance.now() < tapped.quiet, stale = () => early() || tapped.spent || tapped.turn >= tapped.at;
for (const e of ['title', 'end', 'help', 'home', 'pause'].map($)) { let was = false; new MutationObserver(() => { const on = e.classList.contains('on'); if (on === was) return; was = on; tapped.turn = performance.now(); tapped.quiet = Math.max(tapped.quiet, tapped.turn + (on && (e.id === 'end' || e.id === 'home' && Gate.shut) ? 700 : 300)); }).observe(e, { attributes: true, attributeFilter: ['class'] }); }
// The controls slide in while the gate still rises: a thumb hammering on the gate must not press them on their way.
{ let was = Gate.shut; new MutationObserver(() => { if (was && !Gate.shut) tapped.quiet = Math.max(tapped.quiet, performance.now() + 2300); was = Gate.shut; }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
// A swipe in from the edge of the screen beside a page or a menu would leave the game. On the battlefield no touch does (see touchstart above).
addEventListener('touchstart', e => { const x = e.touches[0]?.clientX, b = e.target.closest?.('button,a,input,#gate,#load'); /* those two may be tapped anywhere */ if (e.touches.length === 1 && (x < 24 || x > innerWidth - 24) && !b && !zoomed() && e.cancelable) e.preventDefault(); }, { passive: false });
addEventListener('pointerdown', () => { tapped.at = performance.now(); tapped.spent = early(); }, true); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { tapped.end = performance.now(); }, true);
addEventListener('click', e => { if (e.detail && (early() || performance.now() - tapped.end < 700 && stale())) { e.target.closest?.('button')?.blur(); /* or Enter would press it again */ e.stopImmediatePropagation(); e.preventDefault(); } }, true);
const go = (id, f) => { let did = -1e9; const act = () => { did = performance.now(); Snd.init(); f(); $(id).blur(); }; $(id).addEventListener('click', e => { if (!e.detail || performance.now() - did > 400) act(); }); $(id).addEventListener('pointerup', e => { if (e.pointerType !== 'mouse' && down.size && !stale()) act(); }); }; // a double tap counts once. Second: with another finger on the field there will be no click
// The battle controls answer as a finger lands on them. A browser makes no click of a second finger while the first is still aiming, so with two thumbs Place and Rotate would seem dead.
const quick = (id, f) => { let done = false; $(id).addEventListener('pointerdown', e => { done = e.pointerType !== 'mouse'; if (done && !tapped.spent) { tapped.spent = true; Snd.init(); f(); } }); $(id).addEventListener('click', e => { if (done && e.detail) { done = false; return; } Snd.init(); f(); $(id).blur(); }); };
const goTitle = () => { if (G.state !== 'title') bank(); hideAll(); G.paused = false; Snd.slow(false); $('cine').classList.remove('on'); toTitle(); showTitle(); };
function showTitle() { $('title').classList.add('on'); const b = store.get('best', 0); followRun(); plainStart(); drawDiff(); drawMenus(); $('best').textContent = b ? `Best Score ${b.toLocaleString()}` : ''; offerHome(); }
go('playBtn', () => { if (!mayStart()) return; hideAll(); startGame(1, true); }); go('contBtn', () => { const s = Saves.best(); if (!s) return; hideAll(); setTheatre(s.th, false); G.score = s.score; G.strike = s.strike; startGame(s.sector, false, s); });
go('helpBtn', () => { Snd.click(); $('help').classList.add('on'); }); go('pauseHelp', () => { Snd.click(); $('help').classList.add('on'); }); go('helpClose', () => { Snd.click(); $('help').classList.remove('on'); }); go('homeBtn', () => { Snd.click(); openHome(); }); go('homeClose', () => { shutHome(); if (Gate.shut) Gate.open(); else Snd.click(); }); $('homeGo').addEventListener('click', () => store.set('told', 1)); go('nextBtn', () => { const win = $('end').classList.contains('win'); hideAll(); if (win) { const s = G.next; setTheatre(s.th, false); if (s.resume) { G.score = s.score; G.strike = s.strike; if (s.diff !== null) G.diff = s.diff; startGame(s.sector, false, s); } else startGame(s.sector, false); } else { G.score = G.entry.score; G.strike = Math.max(35, G.entry.strike); startGame(G.entry.sector, false); } }); go('menuBtn', goTitle); go('quitBtn', goTitle); go('resumeBtn', () => $('pause').classList.contains('set') ? settings(false) : togglePause(false)); go('setBtn', () => settings(true)); go('pauseBtn', () => togglePause()); go('muteBtn', toggleMute); go('fullBtn', toggleFull); go('skipBtn', endFly); quick('lance', lance); quick('rotBtn', rotatePiece); quick('scrapBtn', scrapPiece); let laid = -1e9; quick('putBtn', () => { const n = performance.now(); if (n - laid < 350 || G.t < .35) return; laid = n; if (G.state === 'repair') placePiece(); else placeCannon(); }); /* a double tap lays one piece, not the next one too, blindly beside it. Nor does a thumb still going as the phase begins */ quick('skipPhase', skipPhase);
document.querySelectorAll('#diff button').forEach((b, i) => b.addEventListener('click', () => { G.diff = i; store.set('diff', i); Snd.init(); Snd.click(); drawDiff(); }));
for (const k of ['music', 'fx']) { const e = $(k + 'Vol'), v = store.get('vol.' + k, 1); e.value = v; Snd.volume(k, v); e.addEventListener('input', () => { Snd.init(); Snd.volume(k, +e.value); store.set('vol.' + k, +e.value); if (k === 'fx') Snd.place(); }); }
addEventListener('resize', resize); const leave = () => { if (!['title', 'boot'].includes(G.state)) bank(); }; document.addEventListener('visibilitychange', () => { if (document.hidden) { holdFire(); dropAll(); leave(); } }); addEventListener('pagehide', leave); // a phone may close a hidden page without another word
for (const i of ['fullBtn', 'fullKey']) $(i).hidden = !document.fullscreenEnabled || Quality.apple && Quality.phone; /* iPhones have no full screen, and iPads take quick tapping there for typing and put up a warning */ if (store.get('mute', false)) toggleMute(); Snd.boot();
initMenus(); resize(); toTitle(); showTitle(); Gate.ready(); document.body.classList.add('ready'); if (homely() === 'away' && !store.get('told', 0)) openHome(); requestAnimationFrame(t => { prev = t; frame(t); });
