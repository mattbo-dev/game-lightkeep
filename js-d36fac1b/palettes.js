'use strict';
/* Lightkeep colour schemes. Either side can wear any scheme, but never the same one at once.

   To add a scheme, add a line to PALETTES:
     id     a short unique key (it is saved, so don't change it later)
     name   what the selector shows
     ui     [main, highlight] as normal hex colours, used for the menus and swatches
     main   the light in the stone: linear r, g, b (values over 1 glow harder)
     lite   a paler version, for shells, crystals and flashes
     trim   the highlight: roof edges, arrow slits, banners, sails, shield cells. null = same as main
     heavy  galleons and their fire shells when the enemy wears it
     cargo  siege barges and riders when the enemy wears it */
const PALETTES = [
  { id: 'blue', name: 'Straight Blue', ui: ['#27D0FF', '#27D0FF'], main: [.05, .62, 1], lite: [.45, .92, 1], trim: null, heavy: [.22, .16, 1.25], cargo: [.12, 1, .72] },
  { id: 'yellow', name: 'Straight Yellow', ui: ['#FF9A2E', '#FF9A2E'], main: [1, .26, .03], lite: [1, .52, .08], trim: null, heavy: [1, .05, .22], cargo: [1, .72, .2] },
  { id: 'violet', name: 'Violet and Crimson', ui: ['#9D5CFF', '#FF2E4D'], main: [.40, .11, 1.25], lite: [.68, .46, 1.2], trim: [1.35, .03, .09], heavy: [1.25, .03, .08], cargo: [.95, .42, 1.1] },
  { id: 'magenta', name: 'Magenta and Green', ui: ['#FF3DCB', '#B8FF3C'], main: [1.15, .05, .62], lite: [1.1, .42, .88], trim: [.46, 1.1, .03], heavy: [.42, 1.05, .03], cargo: [1.1, .36, .30] },
  { id: 'rose', name: 'Rose and Ultraviolet', ui: ['#FF5C9E', '#7A3CFF'], main: [1.15, .12, .32], lite: [1.1, .52, .66], trim: [.26, .06, 1.5], heavy: [.24, .06, 1.45], cargo: [1.1, .50, .34] }
];

Object.assign(C, { trim: C.cool.clone(), trimFoe: C.hot.clone(), gem: C.ice.clone(), cargo: C.gold.clone() });
const FOE_COLS = new Set([C.hot, C.amber, C.rose, C.cargo]);

const Pal = (() => {
  const by = id => PALETTES.find(p => p.id === id), cur = { you: 'blue', foe: 'yellow' }, subs = [];
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  function apply() {
    const y = by(cur.you), f = by(cur.foe), s = (c, v) => c.setRGB(...v, THREE.LinearSRGBColorSpace);
    s(C.cool, y.main); s(C.ice, y.lite); s(C.trim, y.trim || y.main); s(C.gem, y.trim ? y.trim.map((v, i) => v * .75 + y.lite[i] * .25) : y.lite);
    s(C.hot, f.main); s(C.amber, f.lite); s(C.trimFoe, f.trim || f.main); s(C.rose, f.heavy); s(C.cargo, f.cargo);
    U.uCool.value.copy(C.cool); U.uHot.value.copy(C.hot); U.uConvC.value.copy(C.cool);
    U.uFogC.value.copy(C.cool).multiplyScalar(.012).add(rgb(.005, .009, .018)); U.uFogH.value.copy(C.hot).multiplyScalar(.037).add(rgb(.003, .005, .006));
    // everything already on the field remembers which colour it was made from
    scene.traverse(o => { const m = o.material; if (m && m.userData.src && m.uniforms.uColor) m.uniforms.uColor.value.copy(m.userData.src); });
    for (const g of subs) g();
    const R = document.documentElement.style, a = hex(y.ui[0]), b = hex(f.ui[0]), t = hex(y.ui[1]), W = [255, 255, 255], set = (k, v) => R.setProperty(k, `rgb(${v})`);
    R.setProperty('--cyr', a.join()); R.setProperty('--hotr', b.join()); R.setProperty('--trr', t.join()); set('--cy', a); set('--hot', b); set('--trim', t); set('--ice', mix(a, W, .76)); set('--soft', mix(a, [205, 214, 222], .62)); set('--soft2', mix(b, [230, 222, 216], .6)); R.setProperty('--warn', cur.you === 'yellow' ? '#ff3f33' : '#ff8a24');
  }
  return {
    cur, by, apply, onApply: f => subs.push(f), // choosing the other side's scheme trades places, so both can never match
    choose(side, id) { const o = side === 'you' ? 'foe' : 'you'; if (!by(id) || cur[side] === id) return; if (cur[o] === id) cur[o] = cur[side]; cur[side] = id; apply(); }, load(v) { if (v && by(v.you) && by(v.foe) && v.you !== v.foe) Object.assign(cur, { you: v.you, foe: v.foe }); }
  };
})();
