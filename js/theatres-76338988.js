'use strict';
/* Lightkeep theatres. Each is a battlefield with its own coast, sky, fleet and one twist.
   Grid reference: x 0-33 west to east, z 0-39 north to south. Your land is roughly z 24-38, the enemy's z 0-9.
   World units are grid minus (17, 20). The citadel always stands at world (0, -15.6).
   spots: where pylons stand, in world units, two more each sector. Keep them at least 7.7 from the citadel: its shield stops shells 5.7 out, and it only falls once every pylon is gone.
   twist: the trick, in full, for the flyover and while a keep is chosen. tip: the short version, shown in battle from round 2.
   nodes: power shrines, called gold lanterns on screen. A shrine cannot carry a wall, so it needs land on all four sides, or the sea keeps it from ever being sealed in. */

const oval = (x, z, cx, cz, rx, rz, p = 3) => Math.pow(Math.abs(x + .5 - cx) / rx, p) + Math.pow(Math.abs(z + .5 - cz) / rz, p);
const rough = (x, z, s) => .09 * Math.sin(x * 1.7 + s) * Math.cos(z * 1.3 + s * 2) + .05 * Math.sin(x * .8 - z * .9 + s * 3);
const SPOTS = [[-8.6, -12.6], [8.6, -12.6], [-13, -15.4], [13, -15.4], [-8.2, -18], [8.2, -18]];
const NIGHT = { cloud: 1, aurora: 0, planet: 0, stars: 1, skyC: [1, 1, 1], moonR: .105, moonT: [.72, .9, 1], moonD: [.36, .205, -.9], moonC: [.62, .8, 1], snow: 0, bio: 0, sea: [0, 0, 0], ga: [.07, .09, .122], gf: [.07, .05, .046], vor: [0, 0, 1, 0], wx: null, bolt: [9, 24] };

const THEATRES = [
  {
    id: 'reach', name: 'Blackwater Reach', tag: 'The Classic Strait', twist: 'The classic strait. No tricks, just good walls and good aim.',
    layouts: [{ keeps: [[6, 31], [16, 33], [26, 31]], nodes: [[11, 27], [22, 27], [31, 36]], seed: 1.3 }, { keeps: [[6, 33], [16, 32], [26, 33]], nodes: [[4, 28], [29, 28], [21, 26]], seed: 4.1 }, { keeps: [[7, 30], [15, 34], [26, 32]], nodes: [[14, 27], [2, 36], [24, 27]], seed: 7.7 }]
  },
  {
    id: 'isles', name: 'Shattered Isles', tag: 'Raiders in the Channels', twist: 'Three small islands. Raiders slip down the channels between them, but sea spray douses fires and every extra island you hold earns two cannons.', tip: 'Every extra island you seal earns two more cannons.',
    layouts: [{ keeps: [[5, 32], [16, 30], [27, 32]], nodes: [[5, 26], [16, 36], [28, 26]], seed: 2.2 }], ring: [3, 4, 3, 3], perKeep: 2, first: 3, fire: .84, damp: true, fleet: { cruiser: .5, carrier: 0 }, raid: .55,
    land(x, z, s) { const r = rough(x, z, s); if (Math.min(oval(x, z, 5.5, 32, 4.75, 7, 4), oval(x, z, 17, 30.6, 4.75, 7.2, 4), oval(x, z, 28.5, 32, 4.75, 7, 4)) < 1 + r * .8) return LAND; return Math.min(oval(x, z, 17, 4, 6.6, 5.2), oval(x, z, 4.6, 5.4, 3.6, 3.4), oval(x, z, 29.4, 5.4, 3.6, 3.4)) < 1 + r * 2 ? FOE : SEA; },
    spots: [[-12.4, -14], [12.4, -14], [-5.2, -11], [5.2, -11], [-8.2, -18], [8.2, -18]],
    env: { cloud: .75, moonC: [.66, .78, 1], moonT: [.85, .88, 1], ga: [.074, .094, .104], sea: [0, 0, 0] }
  },
  {
    id: 'fjord', name: 'Frostfang Fjord', tag: 'Icebergs and Ram-Sleds', twist: 'Icebergs shelter the fleet until you crack them, and ram-sleds race straight over the ice. Pick them off before they reach your walls.', tip: 'Icebergs shelter the ships. Three hits crack one.',
    layouts: [{ keeps: [[6, 32], [16, 33], [26, 32]], nodes: [[11, 28], [22, 28], [22, 37]], seed: 3.6 }], fleet: { cruiser: 1, carrier: 0, less: 1 }, sea: [11.5, -9, .8], sleds: true,
    land(x, z, s) { const front = 26 + Math.round(.8 * Math.sin(x * .7 + s) + 2.2 * Math.pow(Math.abs(x - 16.5) / 16.5, 3) * -1.6), side = Math.min(x, 33 - x); if (z >= front && z < 39 - (side < 2 ? 1 : 0)) return LAND; if ((side < 2.5 - (z - 14) * .06) && z > 5 && z < front) return LAND; return z <= 7 + Math.round(1.3 * Math.sin(x * .5 + s)) && z >= (side < 4 ? 3 - side * .5 : 0) ? FOE : SEA; },
    env: { cloud: .35, aurora: 1.15, stars: 1.6, snow: 1, sea: [1, 0, 0], ga: [.082, .104, .14], gf: [.085, .082, .092], moonC: [.60, .76, .98], moonT: [.80, .93, 1.02], wx: 'snow', bolt: null },
    start(S) { for (let i = 0; i < 5 + Math.min(2, S); i++) addDrifter('berg', rand(-10, 10), rand(-8, .4)); this.next = 4; },
    update(dt, fight) { while (drifters.length < 4 && fight) addDrifter('berg', Math.random() < .5 ? -14 : 14, rand(-8, .4)); if (!fight || G.state === 'title') return; this.next -= dt; if (this.next < 0 && G.timer > 4) { this.next = Math.max(2.6, rand(5.2, 7) - G.sector * .5 - G.round * .25) / DIFF[G.diff].fire; sled(); } }
  },
  {
    id: 'caldera', name: 'Cinder Caldera', tag: 'A Volcano That Takes No Sides', twist: 'The volcano bombards both sides. Drop three shells into its crater and it erupts early, all over the enemy.', tip: 'Three shells into the crater and it erupts over the enemy.',
    layouts: [{ keeps: [[5, 30], [16, 34], [27, 30]], nodes: [[11, 36], [22, 36], [3, 37]], seed: 5.2 }], fire: .78, fleet: { cruiser: .5 }, avoid: [[-1, -4, 4.3]], sea: [14.5, -9.4, 1.2],
    land(x, z, s) { const front = 25 + Math.round(4.4 * Math.exp(-Math.pow((x - 16.5) / 5.6, 2)) + .7 * Math.sin(x * .8 + s)), side = Math.min(x, 33 - x); if (z >= front + (side < 3 ? 3 - side : 0) && z < 39 - (side < 2 ? 2 - side : 0)) return LAND; return z <= 7 + Math.round(2.4 * Math.pow(Math.abs(x - 16.5) / 16.5, 2) + Math.sin(x * .6 + s)) && side > 0 && z >= (side < 5 ? 4 - side : 0) ? FOE : SEA; },
    env: { cloud: 1.1, stars: .3, skyC: [1.5, .82, .66], moonT: [1.1, .55, .32], moonC: [.86, .66, .56], bio: 2, sea: [0, 1, 0], vor: [-1, -4, 6, 0], ga: [.058, .058, .068], gf: [.062, .044, .040], wx: 'ash', bolt: [12, 26] },
    start() { this.hits = 0; this.next = 7; this.cone = makeVolcano(-1, -4); props.push(this.cone); this.glow = 0; },
    update(dt, fight) {
      this.glow = Math.max(0, this.glow - dt * .5); const c = this.cone; if (!c) return; const warm = fight && this.next < 1.6 ? 1 - this.next / 1.6 : 0; c.u.uGlow.value = .75 + this.hits * .5 + this.glow * 2 + warm * 1.6 + .15 * Math.sin(now() * 4); if (rand() < dt * (8 + warm * 60 + this.hits * 14)) Sparks.add(-1 + rand(-.6, .6), 4.6, -4 + rand(-.6, .6), rand(-1.2, 1.2), rand(3, 7 + warm * 5), rand(-1.2, 1.2), LAVA, 1.7, rand(.7, 1.6), .2, .5, 5); if (rand() < dt * (5 + warm * 16 + this.glow * 14) * Post.fx) fx.smoke(-1, 4.7, -4, 1, { s: 1.5, grow: 3.6, life: 5.5, a: .6, col: rand() < .25 + warm * .5 ? WARM : SOOT, sp: .4, rise: 2.4, vx: .8, spread: .4, drag: .55, lift: -.05 }); if (!fight) return;
      this.next -= dt; if (this.next < 0) { this.next = rand(6.5, 9) / (G.state === 'title' ? 1 : Math.sqrt(DIFF[G.diff].fire)); this.erupt(false); }
    },
    erupt(mine) {
      this.hits = 0; this.glow = 1; const n = mine ? 9 : 4 + Math.min(2, G.sector); Snd.boom(2.4, 0); Snd.thunder(0, .45); shake(mine ? .9 : .5); Post.shock(-1, 5, -4, mine ? 1.4 : .8); fx.sparks(-1, 4.8, -4, mine ? 240 : 120, { col: LAVA, sp: 11, up: 1.3, life: 1.8, size: .3, g: 9, cs: 2 }); flashLight(-1, 7, -4, LAVA, 7);
      for (let i = 0; i < n; i++) { let t; const foe = mine || rand() < .5; if (foe) { const L = [...G.ships.map(q => [q.x + q.vx * 1.6, q.z + q.vz * 1.6]), ...G.pylons.filter(p => p.live).map(p => [p.x, p.z])]; t = L.length ? pick(L) : [rand(-12, 12), rand(-12, -7)]; t = [t[0] + rand(-.8, .8), t[1] + rand(-.8, .8)]; } else t = G.state === 'title' ? [rand(-14, 14), rand(0, 4)] : foeTarget(); lob([-1, 4.8, -4], t, LAVA, 1.9 + rand(.7), foe); } if (mine) banner('Eruption', 'It falls on the enemy', 1.3);
    },
    strike(x, z) { if (Math.hypot(x + 1, z + 4) > 2.3) return false; if (++this.hits >= 3) this.erupt(true); else { pop(-1, 6.2, -4, `Crater ${this.hits} of 3`, 'big'); fx.sparks(-1, 4.8, -4, 50, { col: LAVA, sp: 8, up: 1.2, cs: 2 }); } return true; }, aimAt: [[-1, -4, 4.4, 1.6]]
  },
  {
    id: 'maelstrom', name: 'The Maelstrom', tag: 'It Bends Every Shell', twist: 'A whirlpool drags the fleet in circles and bends every shell that flies over it. Watch where your target mark lands, then correct.', tip: 'Shells bend over the whirlpool. Watch where your mark lands.',
    layouts: [{ keeps: [[6, 32], [16, 32], [26, 32]], nodes: [[11, 27], [22, 27], [16, 38]], seed: 6.4 }], fire: 1.4, fleet: { cruiser: .8 }, swirl: [0, -4, 9.5], avoid: [[0, -4, 2.6]],
    env: { cloud: 1.45, stars: .15, skyC: [.72, .86, 1.05], moonT: [.55, .72, .9], moonC: [.46, .60, .80], vor: [0, -4, 9.5, 1], ga: [.056, .076, .10], wx: 'rain', bolt: [2.6, 8] },
    // Sideways push on anything airborne near the eye.
    bend(p, dt, k) { const dx = p.x, dz = p.z + 4, d = Math.hypot(dx, dz) || 1, f = 5.4 * Math.exp(-(d * d) / 42) * k * dt; return [dz / d * f, -dx / d * f]; }
  },
  {
    id: 'rock', name: 'The Last Rock', tag: 'Surrounded on Every Side', twist: 'One island, two keeps, and ships circling on every side. There is no safe wall here.', tip: 'Ships circle the whole island. Check behind you.',
    layouts: [{ keeps: [[10, 30], [21, 30]], nodes: [[16, 26], [17, 34], [6, 30]], seed: 8.1 }], ring: [3, 4, 3, 4], perKeep: 2, orbit: [0, 10.4, 15.8, 11.6], fleet: { cruiser: .6, carrier: 0 }, view: [2.4, 4], first: 3,
    land(x, z, s) { const r = rough(x, z, s); if (oval(x, z, 17, 30.8, 12, 7.7, 2.6) < 1 + r) return LAND; return Math.min(oval(x, z, 17, 4, 7, 5.2), oval(x, z, 3.4, 9, 3, 3.2, 2.2), oval(x, z, 30.6, 9, 3, 3.2, 2.2)) < 1 + r * 1.4 ? FOE : SEA; },
    spots: [[-13.6, -11], [13.6, -11], [-5.4, -11.4], [5.4, -11.4], [-8.2, -18], [8.2, -18]],
    env: { cloud: .9, skyC: [.92, .96, 1.1], ga: [.080, .088, .108], moonD: [.30, .24, -.92] }
  },
  {
    id: 'moon', name: 'The Hollow Moon', tag: 'Low Gravity, Wide Blasts', twist: 'Low gravity: shells fly high and slow but burst twice as wide. Shoot the drifting boulders and their rubble rains on the ships below.', tip: 'Shoot a drifting boulder and its rubble rains on the ships.',
    layouts: [{ keeps: [[5, 32], [16, 30], [27, 32]], nodes: [[11, 34], [22, 34], [16, 37]], seed: 9.3 }], fire: .7, first: 3, fleet: { cruiser: .8 }, grav: { T: 1.55, H: 2.3, R: 1.7 },
    land(x, z, s) { if (oval(x, z, 9.6, 27, 1.7, 1.6, 2) < 1 || oval(x, z, 24.4, 27, 1.7, 1.6, 2) < 1) return SEA; if (oval(x, z, 17, 32.2, 16.4, 7.4, 3.4) < 1 + rough(x, z, s)) return LAND; return oval(x, z, 17, 3.6, 15.4, 5.4, 3) < 1 + rough(x, z, s) * 1.6 ? FOE : SEA; },
    env: { cloud: 0, planet: 1, stars: 2.6, moonR: .19, moonT: [.95, .86, .74], moonD: [.33, .30, -.9], moonC: [.86, .88, .95], bio: 3, sea: [0, 0, 1], ga: [.118, .122, .136], gf: [.108, .096, .092], wx: 'dust', bolt: null },
    start() { for (let i = 0; i < 6; i++) addDrifter('boulder', rand(-13, 13), rand(-9, 1)); }, update(dt, fight) { while (drifters.length < 4 && fight) addDrifter('boulder', Math.random() < .5 ? -16 : 16, rand(-9, 1)); }
  }
];
const theatre = id => THEATRES.find(t => t.id === id) || THEATRES[0];
const LAVA = rgb(1.25, .30, .03), VENT = rgb(.42, .10, .012);
let TH = THEATRES[0];

/* ---------- atmosphere ---------- */
const Weather = (() => { // one cloud of points: snow, rain, ash or moon dust
  const n = 1500, a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const u = { uTime: U.uTime, uK: { value: 0 }, uScale: Sparks.scaleU, uC: { value: C.white } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `uniform float uTime,uK,uScale;varying float vA,vH;void main(){float sp=uK<1.5?.085:uK<2.5?1.15:uK<3.5?-.05:.012;vec3 r=position;r.y=fract(r.y-uTime*sp*(.6+.8*r.x));float sw=uK<1.5?1.4:uK<2.5?0.:.9;r.x=fract(r.x+uTime*(uK<2.5&&uK>1.5?.10:.014));vec3 p=r*vec3(64.,24.,60.)-vec3(32.,.4,28.);p.x+=sin(uTime*(.5+position.z)+position.y*40.)*sw*.5;vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
      float s=uK<1.5?.10:uK<2.5?.85:uK<3.5?.085:.06;gl_PointSize=clamp(uScale*s*(.6+.8*position.z)/-v.z,1.,uK<2.5&&uK>1.5?46.:9.);vH=fract(position.x*91.);vA=smoothstep(0.,.08,r.y)*smoothstep(1.,.85,r.y)*smoothstep(1.5,7.,-v.z);}`,
    fragmentShader: `uniform float uK,uTime;varying float vA,vH;void main(){vec2 q=gl_PointCoord-.5;float a;vec3 c;if(uK<1.5){a=max(0.,1.-length(q)*2.);c=vec3(.55,.68,.85)*.75;}else if(uK<2.5){float w=abs(q.x+q.y*.10);a=smoothstep(.035,.0,w)*(.5-abs(q.y))*1.6;c=vec3(.35,.5,.7)*.42;}else if(uK<3.5){a=max(0.,1.-length(q)*2.);c=mix(vec3(1.2,.30,.04),vec3(.22,.20,.20),step(.45,vH))*(.5+.5*sin(uTime*3.+vH*40.));}else{a=max(0.,1.-length(q)*2.);c=vec3(.5,.52,.6)*.35;}gl_FragColor=vec4(c*a*vA,1.);}`
  })); m.frustumCulled = false; m.renderOrder = 6; m.visible = false; scene.add(m); Post.hideInMirror.push(m);
  return { set(k) { u.uK.value = { snow: 1, rain: 2, ash: 3, dust: 4 }[k] || 0; m.visible = !!k; }, density(k) { g.setDrawRange(0, Math.round(n * k)); } };
})();
function applyEnv(T) {
  const e = { ...NIGHT, ...(T.env || {}) }, c = (u, v) => u.value.setRGB(...v, THREE.LinearSRGBColorSpace); skyU.uSkyM.value.set(e.cloud, e.aurora, e.planet, e.stars); c(skyU.uSkyC, e.skyC); skyU.uMoonR.value = e.moonR; c(skyU.uMoonT, e.moonT); skyU.uMoonD.value.set(...e.moonD).normalize(); c(U.uMoonC, e.moonC);
  U.uSnow.value = e.snow; U.uBio.value = e.bio; U.uSeaM.value.set(...e.sea); U.uVor.value.set(...e.vor); c(U.uGA, e.ga); c(U.uGF, e.gf); Weather.set(e.wx); bolt.range = e.bolt; bolt.next = e.bolt ? rand(3, 8) : 1e9; U.uBolt.value.w = 0; bolt.seq = [];
}
const seaY = (x, z) => { const v = U.uVor.value; if (v.w < .01) return 0; const d = Math.hypot(x - v.x, z - v.y) / v.z; return -1.7 * Math.exp(-d * d * 3); };

// What a missed shot throws up depends on what it lands in.
function splash(x, z, s = 1) {
  const cell = inGrid(cellX(x), cellZ(z)) ? map.type[idx(cellX(x), cellZ(z))] : SEA; if (cell !== SEA) { fx.dust(x, .1, z, 6 * s, .9 * s, TH.id === 'caldera' ? C.ash : undefined); return; }
  if (TH.id === 'fjord') { fx.spray(x, z, .8 * s, SNOW); fx.cubes(x, .2, z, 6, { col: C.ice, cs: .35, sp: 3.2, size: .16, life: 1.3 }); } else if (TH.id === 'caldera') { fx.sparks(x, .1, z, 9, { col: LAVA, sp: 5, up: 1.1, life: .9, size: .16, g: 10, cs: 1.4 }); fx.smoke(x, .2, z, 4, { s: .7, life: 2.6, a: .5, col: WARM, rise: 1.3 }); } else if (TH.id === 'moon') fx.spray(x, z, s, GRIT, 2.2); else fx.spray(x, z, s);
}

/* ---------- things that float, burn and fall ---------- */
const props = [], drifters = [], bombs = [];
function rockGeo(r, sy, seed, det = 1) { const g = new THREE.IcosahedronGeometry(r, det), a = g.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const f = 1 + .30 * Math.sin(a[i] / r * 2.7 + seed) * Math.cos(a[i + 2] / r * 2.9 + seed * 2) + .12 * Math.sin(a[i + 1] / r * 7 + seed * 3); a[i] *= f; a[i + 1] *= f * sy; a[i + 2] *= f; } g.computeVertexNormals(); g.userData = {}; return g; }
function makeBerg() { const v = Math.floor(rand(3)), m = build('berg' + v, C.gem, rgb(.20, .30, .42), () => [[rockGeo(1.25, 1.35, v * 3 + 1, 2), 9, [0, .35, 0], , { p: 1 }], [rockGeo(.75, 1.7, v * 5 + 2), 9, [.75, .5, .35], [0, 1, .2], { p: 1 }], [rockGeo(.6, 1.2, v * 7 + 3), 9, [-.8, .15, -.3], [0, 2, -.15], { p: 1 }]]); scene.add(m); return m; }
function makeBoulder() { const v = Math.floor(rand(3)), m = build('boulder' + v, C.trim, rgb(.30, .29, .31), () => [[rockGeo(.95, .85, v * 4 + 2, 2), 9, , , { p: 1 }], [torus(1.35, .018, 4, 34), M.TRIM, , [PI / 2 - .3, 0, 0], { p: .8 }]]); scene.add(m); return m; }
function makeVolcano(x, z) {
  const m = build('volcano', VENT, rgb(.070, .058, .060), () => { const g = new THREE.CylinderGeometry(1.0, 4, 4.9, 48, 14, true), a = g.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const h = a[i + 1] / 4.9 + .5, t = Math.atan2(a[i + 2], a[i]), f = 1 + (.10 * Math.sin(t * 7 + h * 3) + .07 * Math.sin(t * 13 - h * 5) + .05 * Math.sin(t * 23 + h * 17) + .035 * Math.sin(t * 5 - h * 31)) * (1.05 - h * .6) - .20 * Math.sin(h * PI); a[i] *= f; a[i + 2] *= f; a[i + 1] += Math.sin(t * 5) * .16 * h; } g.computeVertexNormals(); g.userData = {}; g.parameters = undefined; const p = [[g, 9, [0, 1.9, 0], , { p: 1 }], [cyl(.98, .5, .5, 20), M.IRON, [0, 4.05, 0]], [cyl(.92, .92, .03, 20), M.LIGHT, [0, 4.12, 0], , { p: 4.2 }], [torus(.98, .035, 5, 30), M.LIGHT, [0, 4.36, 0], [PI / 2, 0, 0], { p: 2.6 }]]; for (let i = 0; i < 6; i++) { const t = i / 6 * TAU + .4, seg = []; let r = 1.02, y = 4.34, w = t; for (let k = 0; k < 7; k++) { const r2 = r + .20 + k * .075, y2 = Math.max(.02, y - .64), w2 = w + (Math.sin(i * 3.3 + k * 1.9)) * .15; seg.push(Math.sin(w) * r, y, Math.cos(w) * r, Math.sin(w2) * r2, y2, Math.cos(w2) * r2); r = r2; y = y2; w = w2; } const q = segTubes(seg, .034); q.computeVertexNormals(); p.push([q, M.LIGHT, , , { p: 2.8 }]); } return p; });
  m.position.set(x, 0, z); scene.add(m); Flames.add(m, x, 4.2, z, 1.5, LAVA); return m;
}
function addDrifter(kind, x, z) { for (const [ax, az, r] of TH.avoid || []) if (Math.hypot(x - ax, z - az) < r + 1) x += r + 2; const berg = kind === 'berg', m = berg ? makeBerg() : makeBoulder(), s = berg ? rand(.75, 1.15) : rand(.8, 1.15); m.scale.setScalar(s); m.rotation.y = rand(TAU); const d = { kind, x, z, y: berg ? 0 : rand(2.6, 4), m, s, r: berg ? 1.75 * s : 1.5 * s, hp: berg ? 3 : 1, vx: rand(.18, .5) * (x > 0 ? -1 : 1), vz: rand(-.12, .12), ph: rand(TAU), hit: 0, spin: rand(-.4, .4) }; m.position.set(x, d.y, z); drifters.push(d); return d; }
function breakDrifter(d) {
  const i = drifters.indexOf(d); if (i < 0) return; drifters.splice(i, 1); const berg = d.kind === 'berg', ice = rgb(.55, .80, 1.05); fx.boom(d.x, d.y + .5, d.z, berg ? ice : C.gem, berg ? 1.5 : 1.8); fx.cubes(d.x, d.y + .6, d.z, 70, { col: berg ? ice : C.trim, sp: 6, size: .32, life: 2.6, spread: 1.1 }); Snd.boom(1.5, panOf(d.x)); Snd.crash(panOf(d.x)); dropModel(d.m); if (G.state === 'title') return; points(berg ? 100 : 150, d.x, d.y + 2, d.z);
  if (!berg) for (const q of [...G.ships]) if (Math.hypot(q.x - d.x, q.z - d.z) < 4.6) { lob([d.x, d.y, d.z], [q.x + q.vx * .5, q.z + q.vz * .5], C.gem, .62, true); }
}
function updateDrifters(dt, fight) {
  for (const d of [...drifters]) {
    d.x += d.vx * dt; d.z += d.vz * dt; for (const [ax, az, r] of TH.avoid || []) { const a = d.x - ax, b = d.z - az, e = Math.hypot(a, b); if (e < r) { d.x += a / e * dt; d.z += b / e * dt; } } if (d.z < -9.4 || d.z > 1.2) d.vz *= -1; if (Math.abs(d.x) > 17.5) { d.vx = -Math.sign(d.x) * Math.abs(d.vx); }
    d.hit = Math.max(0, d.hit - dt * 5); d.m.u.uHit.value = d.hit; d.m.u.uGlow.value = .8; d.m.rotation.y += d.spin * dt * (d.kind === 'berg' ? .2 : 1); d.m.position.set(d.x, d.y + Math.sin(now() * .9 + d.ph) * (d.kind === 'berg' ? .06 : .3), d.z);
  }
}
// A shell in flight meets a drifter: returns true when it should burst there.
function hitDrifter(p, mine) { for (const d of drifters) { const top = d.kind === 'berg' ? 2.1 * d.s : 99; if (p.y < top && (p.x - d.x) ** 2 + (p.z - d.z) ** 2 + (d.kind === 'berg' ? 0 : (p.y - d.y) ** 2) < d.r * d.r) { if (mine && G.state !== 'title') { d.hp--; d.hit = 1; if (d.hp <= 0) breakDrifter(d); else fx.cubes(p.x, p.y, p.z, 12, { col: rgb(.55, .8, 1.05), size: .2 }); } return true; } } return false; }
// Loose rocks: lava bombs and moon rubble. `foe` ones hurt only the enemy.
function lob(a, b, col, T, foe) { const m = new THREE.Mesh(shellGeo, new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(3) })); m.scale.setScalar(2.1); m.position.set(...a); scene.add(m); bombs.push({ m, a, b, T, t: 0, H: 3.4 * T, col, foe, trail: streaks.add(col, .3, 1.3) }); if (G.state !== 'title') fx.mark(b[0], b[1], foe ? C.cool : C.red, T, 1.15); }
function updateBombs(dt) {
  for (let i = bombs.length - 1; i >= 0; i--) {
    const s = bombs[i]; s.t += dt / s.T; const t = Math.min(1, s.t), p = s.m.position; p.set(lerp(s.a[0], s.b[0], t), s.a[1] * (1 - t) + .15 * t + 4 * s.H * t * (1 - t) * .55, lerp(s.a[2], s.b[1], t)); streaks.push(s.trail, p.x, p.y, p.z); if (rand() < dt * 30) Sparks.add(p.x, p.y, p.z, rand(-.6, .6), rand(-.3, .8), rand(-.6, .6), s.col, 1.3, .7, .2, 1, 1); if (t < 1) continue; bombs.splice(i, 1); s.trail.live = false; s.m.removeFromParent(); s.m.material.dispose();
    fx.boom(p.x, .2, p.z, s.col, 1.5); shake(.22); Snd.boom(.7, panOf(p.x)); if (G.state === 'title' || G.state === 'victory') continue; if (s.foe) { for (const q of [...G.ships]) if (Math.hypot(q.x - p.x, q.z - p.z) < 1.5 + q.r * .6) hurtShip(q, 2); for (const y of G.pylons) if (y.live && Math.hypot(y.x - p.x, y.z - p.z) < 2.4) hurtPylon(y, 2); const c = G.core; if (c && c.live && !c.shielded && Math.hypot(c.x - p.x, c.z - p.z) < 4.6) hurtCore(2); continue; }
    foeHit({ m: s.m, kind: rand() < .5 ? 'fire' : '' });
  }
}
function sled() { let x = rand(-9, 9); const r = makeRunner(x, -10.6), cx = clamp(cellX(x), 3, GW - 4); let z = 12; while (z < GH - 1 && map.type[idx(cx, z)] !== LAND) z++; Object.assign(r, { cx, cz: z, px: x, pz: -10.6, k: 0, cross: 3.3 + G.sector * .35 }); G.runners.push(r); Snd.runner(panOf(x)); if (!G.toldSled) { G.toldSled = 1; hint('Ram-sled on the ice. Hit it before it lands.', 2.4); } }
function clearTheatre() { props.forEach(dropModel); drifters.forEach(d => dropModel(d.m)); bombs.forEach(b => { b.m.removeFromParent(); b.trail.live = false; }); props.length = drifters.length = bombs.length = 0; }

/* ---------- little maps for the selector ---------- */
function drawChart(cv, T) {
  const L = chart(T, 1), k = 3, g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), col = v => css.getPropertyValue(v).trim(); cv.width = GW * k; cv.height = GH * k; g.fillStyle = T.id === 'fjord' ? '#0f2233' : T.id === 'caldera' ? '#1d0d08' : T.id === 'moon' ? '#04050b' : '#06121d'; g.fillRect(0, 0, cv.width, cv.height);
  for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) { const t = L.type[idx(x, z)]; if (!t) continue; const at = (a, b) => inGrid(a, b) ? L.type[idx(a, b)] : 0, e = !at(x - 1, z) || !at(x + 1, z) || !at(x, z - 1) || !at(x, z + 1); g.globalAlpha = e ? .95 : .34; g.fillStyle = col(t === LAND ? '--cy' : '--hot'); g.fillRect(x * k, z * k, k, k); }
  g.globalAlpha = 1; const dot = (x, z, r, c, ring) => { g.beginPath(); g.arc((x + 17) * k, (z + 20) * k, r * k, 0, TAU); if (ring) { g.strokeStyle = c; g.lineWidth = 1.6; g.stroke(); } else { g.fillStyle = c; g.fill(); } }; dot(0, -15.6, 2.6, col('--hot')); for (const [x, z] of L.keeps) { g.fillStyle = '#fff'; g.fillRect(x * k, z * k, 2 * k, 2 * k); }
  if (T.id === 'caldera') { dot(-1, -4, 3.4, '#5a2413'); dot(-1, -4, 1.3, '#ff7a2a'); } if (T.id === 'maelstrom') for (const r of [2, 4.2, 6.6]) dot(0, -4, r, 'rgba(150,205,240,.75)', 1); if (T.id === 'fjord') for (const [x, z] of [[-6, -6], [5, -3], [-1, -1], [8, -8]]) dot(x, z, 1.5, '#cfeaff'); if (T.id === 'moon') for (const [x, z] of [[-7, -5], [6, -7], [1, -2]]) dot(x, z, 1.3, '#a9a6b0'); if (T.orbit) { g.setLineDash([4, 4]); g.beginPath(); g.ellipse(17 * k, (10.4 + 20) * k, 15 * k, 9.2 * k, 0, 0, TAU); g.strokeStyle = col('--hot'); g.lineWidth = 1.4; g.stroke(); g.setLineDash([]); } if (T.raid) { g.setLineDash([3, 3]); g.strokeStyle = col('--hot'); g.lineWidth = 1.4; for (const x of [11.5, 22.5]) { g.beginPath(); g.moveTo(x * k, 16 * k); g.lineTo(x * k, 39 * k); g.stroke(); } g.setLineDash([]); }
}
