'use strict';
/* Lightkeep: renderer, post-processing, shared shaders, particles, trails, neon model helpers. */

const $ = id => document.getElementById(id);
// Saved data. A copy stays in memory, so a session still works where the browser refuses to save.
const store = { mem: {}, get(k, d) { try { const s = localStorage.getItem('lightkeep.' + k); if (s !== null) return JSON.parse(s) ?? d; } catch { } return this.mem[k] ?? d; }, set(k, v) { this.mem[k] = v; try { localStorage.setItem('lightkeep.' + k, JSON.stringify(v)); } catch { } } };
// Title Case for anything shown on screen: small joining words stay lower case unless they start or end a sentence, or belong to a verb (Wall It In).
const SMALL = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'of', 'in', 'on', 'at', 'to', 'by', 'as', 'per', 'vs']);
const tc = s => { const W = String(s).split(' '); return W.map((w, i) => { const core = w.replace(/[^\p{L}\d-]/gu, '').toLowerCase(), first = i === 0 || /[.!?:]$/.test(W[i - 1]), last = i === W.length - 1 || /[.!?:]$/.test(w), verb = core === 'in' && /^(wall|walled|it)$/i.test(W[i - 1] || ''); return SMALL.has(core) && !first && !last && !verb ? w.toLowerCase() : w.replace(/(^|[^\p{L}\d'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()); }).join(' '); };
const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rgb = (r, g, b) => new THREE.Color(r, g, b);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Linear HDR colours. Values over 1 feed the bloom.
const C = {
  cool: rgb(.05, .62, 1), ice: rgb(.45, .92, 1), white: rgb(1, 1, 1),
  hot: rgb(1, .26, .03), amber: rgb(1, .52, .08), red: rgb(1, .05, .03), rose: rgb(1, .05, .22), gold: rgb(1, .72, .2), dust: rgb(.62, .72, .9), ash: rgb(1, .55, .32)
};

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
if (!renderer.capabilities.isWebGL2) throw Error('WebGL 2 is missing'); // it would start on WebGL 1 without a word, and show nothing
renderer.autoClear = false;
renderer.setClearColor(0x000000, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, .1, 420);
camera.position.set(0, 20, 30);

// Uniforms shared by every material.
const RIPS = 10;
const U = {
  uTime: { value: 0 },
  uRip: { value: Array.from({ length: RIPS }, () => new THREE.Vector4(0, 0, -99, 0)) },
  uRipC: { value: Array.from({ length: RIPS }, () => V3(0, 0, 0)) },
  uCool: { value: C.cool.clone() }, uHot: { value: C.hot.clone() },
  uConv: { value: new THREE.Vector4(0, -15, -1, 0) },     // x, z, radius, front glow
  uConvC: { value: C.cool.clone() },
  uReveal: { value: 200 },
  uSweep: { value: new THREE.Vector3(-99, 0, 0) },        // z, strength, heat
  uMoon: { value: V3(.46, .66, -.6).normalize() }, uMoonC: { value: rgb(.62, .8, 1) }, tSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShOn: { value: 1 }, uCheap: { value: 0 }, uFlat: { value: 0 }, uFlOn: { value: 0 }, uRipOn: { value: 0 },
  uFogC: { value: rgb(.006, .017, .031) }, uFogH: { value: rgb(.040, .015, .007) }, uSnow: { value: 0 }, uTrimH: { value: null },
  uGA: { value: rgb(.070, .090, .122) }, uGF: { value: rgb(.070, .050, .046) }, uBio: { value: 0 }, uSeaM: { value: V3(0, 0, 0) }, uVor: { value: new THREE.Vector4(0, 0, 1, 0) }, uBolt: { value: new THREE.Vector4(0, 0, 0, 0) },
  uFl: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, -99)) }, uFlC: { value: Array.from({ length: 5 }, () => V3()) },
  tMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorOn: { value: 1 }
};
let ripI = 0, flI = 0;
// A burst of light that falls on nearby stone.
function flashLight(x, y, z, col, s = 1) { U.uFl.value[flI].set(x, y, z, U.uTime.value); U.uFlC.value[flI].set(col.r * s, col.g * s, col.b * s); flI = (flI + 1) % 5; }
function ripple(x, z, col, s = 1) {
  U.uRip.value[ripI].set(x, z, U.uTime.value, s);
  U.uRipC.value[ripI].set(col.r, col.g, col.b);
  ripI = (ripI + 1) % RIPS;
}

const GLSL = {
  hash: `float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float sq(float x){return x*x;}float hash3(vec3 p){return hash(p.xy+p.z*17.13);}
    float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}`,
  grid: `float gridL(vec2 p,float w){vec2 d=fwidth(p)+1e-5;vec2 a=abs(fract(p-.5)-.5);vec2 l=1.-smoothstep(vec2(w),vec2(w)+d*1.3,a);l*=clamp(.55/d,0.,1.)*clamp((w*2.+d)/(d*1.6),0.,1.);return max(l.x,l.y);}`,
  rip: `uniform vec4 uRip[${RIPS}];uniform vec3 uRipC[${RIPS}];
    uniform float uRipOn;vec3 ripples(vec2 p){vec3 c=vec3(0.);if(uRipOn<.5)return c;for(int i=0;i<${RIPS};i++){vec4 r=uRip[i];float a=uTime-r.z;if(a>=0.&&a<3.){float d=distance(p,r.xy);float R=a*11.;float q=(d-R)/(1.+a*1.4);float w=exp(-q*q)*exp(-a*1.5)*.9;w+=exp(-d*d/(3.+r.w*7.))*exp(-a*5.5)*.95;c+=uRipC[i]*w*r.w;}}return c;}`,
  mirror: `uniform sampler2D tMirror;uniform mat4 uMirrorM;uniform float uMirrorOn;
    vec3 mirror(vec3 w,vec2 off){if(uMirrorOn<.5)return vec3(0.);vec4 q=uMirrorM*vec4(w,1.);vec2 u=q.xy/q.w+off;
      vec3 c=texture2D(tMirror,u).rgb*.4;c+=texture2D(tMirror,u+vec2(.0022,0.)).rgb*.15;c+=texture2D(tMirror,u-vec2(.0022,0.)).rgb*.15;c+=texture2D(tMirror,u+vec2(0.,.004)).rgb*.15;c+=texture2D(tMirror,u-vec2(0.,.004)).rgb*.15;return min(c,vec3(3.));}`,
  conv: `uniform vec4 uConv;uniform vec3 uConvC,uCool,uHot;
    vec3 teamCol(vec2 p,vec3 base){float k=smoothstep(0.,2.5,uConv.z-distance(p,uConv.xy));return mix(base,uConvC,k);}
    float convFront(vec2 p){float d=distance(p,uConv.xy)-uConv.z;return exp(-d*d*1.1)*uConv.w;}`
};

/* ---------- geometry helpers ---------- */
function mergeGeos(list) {
  const P = [], N = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const p = g.attributes.position.array, n = g.attributes.normal && g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(n ? n[i] : 0); }
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return o;
}
function segTubes(segs, r) { // segs: flat [ax,ay,az,bx,by,bz,...]
  const P = [], I = []; const a = V3(), b = V3(), d = V3(), u = V3(), v = V3(), t = V3(); let n = 0;
  for (let i = 0; i < segs.length; i += 6) {
    a.set(segs[i], segs[i + 1], segs[i + 2]); b.set(segs[i + 3], segs[i + 4], segs[i + 5]);
    d.subVectors(b, a); if (d.lengthSq() < 1e-8) continue; d.normalize();
    a.addScaledVector(d, -r * .8); b.addScaledVector(d, r * .8);
    t.set(0, 1, 0); if (Math.abs(d.y) > .9) t.set(1, 0, 0);
    u.crossVectors(d, t).normalize().multiplyScalar(r); v.crossVectors(d, u).normalize().multiplyScalar(r);
    for (const e of [a, b]) for (const [s, q] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) P.push(e.x + u.x * s + v.x * q, e.y + u.y * s + v.y * q, e.z + u.z * s + v.z * q);
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; I.push(n + k, n + k + 4, n + k2, n + k2, n + k + 4, n + k2 + 4); }
    I.push(n, n + 1, n + 2, n, n + 2, n + 3, n + 4, n + 6, n + 5, n + 4, n + 7, n + 6); n += 8;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setIndex(I); return g;
}
const edgeTubes = (g, r = .03, ang = 25) => segTubes(new THREE.EdgesGeometry(g, ang).attributes.position.array, r);

const dropModel = g => { if (!g) return; Flames.drop(g); g.removeFromParent(); g.traverse(o => { if (o.material) o.material.dispose(); if (o.userData.own) o.geometry.dispose(); }); };
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
function prism(pts, h) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(PI / 2); g.translate(0, h, 0); return g; }

/* ---------- GPU particles ---------- */
// Queue part of a buffer for upload. Ranges add up until the next draw empties the queue, so nothing is lost if several steps pass between draws.
function sendRange(a, lo, hi) { if (a.updateRanges.length > 40) { a.clearUpdateRanges(); a.addUpdateRange(0, a.array.length); } else a.addUpdateRange(lo * a.itemSize, (hi - lo + 1) * a.itemSize); a.needsUpdate = true; }
const PN = 16000;
const Sparks = (() => {
  const g = new THREE.BufferGeometry();
  const mk = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(PN * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const pos = mk('position', 3), vel = mk('aVel', 3), col = mk('aCol', 3), dat = mk('aDat', 4), grv = mk('aG', 1);
  for (let i = 0; i < PN; i++) dat.array[i * 4] = -999;
  const scaleU = { value: 800 };
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uScale: scaleU },
    vertexShader: `attribute vec3 aVel,aCol;attribute vec4 aDat;attribute float aG;uniform float uTime,uScale;varying vec3 vC;
     void main(){float a=uTime-aDat.x,k=a/aDat.y;if(k<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vC=vec3(0.);return;}
      float d=aDat.w;vec3 p=position+aVel*(d>.01?(1.-exp(-d*a))/d:a);p.y-=.5*aG*a*a;if(p.y<.04)p.y=.04+min((.04-p.y)*.22,.5);
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=max(1.5,aDat.z*uScale*(1.-k*.65)/-v.z);vC=aCol*(1.-k)*(1.-k*.5);}`,
    fragmentShader: `varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=max(0.,exp(-d*d*4.5)-.012);gl_FragColor=vec4(vC*a+vec3(dot(vC,vec3(.33)))*pow(a,5.)*.8,1.);}`
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  let i = 0, lo = PN, hi = -1; const all = [pos, vel, col, dat, grv];
  return {
    scaleU,
    add(x, y, z, vx, vy, vz, c, cs, life, size, drag, g) {
      const a = i * 3; pos.array[a] = x; pos.array[a + 1] = y; pos.array[a + 2] = z; vel.array[a] = vx; vel.array[a + 1] = vy; vel.array[a + 2] = vz;
      col.array[a] = c.r * cs; col.array[a + 1] = c.g * cs; col.array[a + 2] = c.b * cs;
      const b = i * 4; dat.array[b] = U.uTime.value; dat.array[b + 1] = life; dat.array[b + 2] = size; dat.array[b + 3] = drag; grv.array[i] = g;
      if (i < lo) lo = i; if (i > hi) hi = i; i = (i + 1) % PN;
    },
    flush() { if (hi < 0) return; for (const a of all) { sendRange(a, lo, hi); } lo = PN; hi = -1; }
  };
})();

/* ---------- smoke, dust and spray: lit by the moon and by nearby blasts, never glowing themselves ---------- */
const SN = 1300, SOOT = [.21, .20, .21], HAZE = [.74, .77, .82], GRIT = [.66, .67, .70], WARM = [.62, .47, .38], FIRE = [1.5, .55, .20], FOAM = [.90, 1.02, 1.10], SNOW = [.95, 1.02, 1.10];
const Smoke = (() => {
  const g = new THREE.BufferGeometry(), mk = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(SN * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const pos = mk('position', 3), vel = mk('aVel', 3), col = mk('aCol', 4), dat = mk('aDat', 4), phy = mk('aPhy', 3); for (let i = 0; i < SN; i++) dat.array[i * 4] = -999;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uScale: Sparks.scaleU, uMoonC: U.uMoonC, uFl: U.uFl, uFlC: U.uFlC, uFlOn: U.uFlOn },
    vertexShader: `attribute vec3 aVel,aPhy;attribute vec4 aCol,aDat;uniform float uTime,uScale,uFlOn;uniform vec3 uMoonC;uniform vec4 uFl[5];uniform vec3 uFlC[5];varying vec4 vC;varying vec3 vS;
     void main(){float a=uTime-aDat.x,k=a/aDat.y;vS=vec3(aPhy.z,k,aDat.w);if(k<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vC=vec4(0.);return;}
      float d=max(aPhy.x,.01);vec3 p=position+aVel*(1.-exp(-d*a))/d;p.y-=.5*aPhy.y*a*a;float sink=1.;if(aPhy.y>0.)sink=smoothstep(-.10,.02,p.y);else p.y=max(p.y,.06);
      float sz=aDat.z*mix(1.,aDat.w,1.-(1.-k)*(1.-k));vec3 L=vec3(.12,.155,.21)+uMoonC*.50;
      if(uFlOn>.5)for(int i=0;i<5;i++){float t=uTime-uFl[i].w;if(t>=0.&&t<.9){vec3 q=uFl[i].xyz-p;L+=uFlC[i]*exp(-t*6.)*4./(1.+dot(q,q)*.45);}}
      vec4 v=modelViewMatrix*vec4(p,1.);vC=vec4(aCol.rgb*L,aCol.a*smoothstep(0.,.10,k)*(1.-smoothstep(.30,1.,k))*sink*smoothstep(1.2,4.5,-v.z));gl_Position=projectionMatrix*v;gl_PointSize=min(sz*uScale/-v.z,640.);}`,
    fragmentShader: `varying vec4 vC;varying vec3 vS;${GLSL.hash}
     void main(){vec2 q=(gl_PointCoord-.5)*2.;float d=length(q);if(d>1.||vC.a<.004)discard;if(vS.z<1.2){gl_FragColor=vec4(vC.rgb,vC.a*smoothstep(1.,.3,d));return;}
      float r=vS.x*6.28+vS.y*1.1,c=cos(r),s=sin(r);vec2 w=mat2(c,-s,s,c)*q;float n=vnoise(w*1.9+vS.x*37.)*.62+vnoise(w*4.3+vS.x*71.+vS.y*1.6)*.38;
      float a=smoothstep(1.,.15,d+(.52-n)*1.15)*(.5+.75*n);gl_FragColor=vec4(vC.rgb*(.72+.42*n-.26*q.y),vC.a*clamp(a,0.,1.));}`
  });
  const mesh = new THREE.Points(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3.7; scene.add(mesh); let i = 0, lo = SN, hi = -1; const all = [pos, vel, col, dat, phy];
  return {
    mesh, // grow: size at the end of its life as a multiple of the start; 1 makes a plain droplet
    add(x, y, z, vx, vy, vz, c, a, life, size, grow, drag, grav) { pos.setXYZ(i, x, y, z); vel.setXYZ(i, vx, vy, vz); col.setXYZW(i, c[0], c[1], c[2], a); dat.setXYZW(i, U.uTime.value, life, size, grow); phy.setXYZ(i, drag, grav, Math.random()); if (i < lo) lo = i; if (i > hi) hi = i; i = (i + 1) % SN; },
    flush() { if (hi < 0) return; for (const a of all) { sendRange(a, lo, hi); } lo = SN; hi = -1; }
  };
})();

/* ---------- derez cubes ---------- */
const QN = 3200;
const Cubes = (() => {
  const g = new THREE.InstancedBufferGeometry(); const b = box(1, 1, 1); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('normal', b.attributes.normal); g.instanceCount = QN;
  const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(QN * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const pos = mk('iPos', 3), vel = mk('iVel', 3), col = mk('iCol', 3), dat = mk('iDat', 4), ax = mk('iAx', 4);
  for (let i = 0; i < QN; i++) dat.array[i * 4] = -999;
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime },
    vertexShader: `attribute vec3 iPos,iVel,iCol;attribute vec4 iDat,iAx;uniform float uTime;varying vec3 vC,vP,vN;varying float vK;
     vec3 rot(vec3 v,vec3 k,float a){return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a));}
     void main(){float a=uTime-iDat.x,k=a/iDat.y;if(k<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      float d=iDat.w;vec3 p=iPos+iVel*(1.-exp(-d*a))/d;p.y-=4.5*a*a;float s=iDat.z*(1.-smoothstep(.55,1.,k));if(p.y<s*.5)p.y=s*.5;
      vec3 l=rot(position*s,iAx.xyz,iAx.w*min(a,1.4));vP=position;vN=rot(normal,iAx.xyz,iAx.w*min(a,1.4));vC=iCol;vK=k;gl_Position=projectionMatrix*viewMatrix*vec4(p+l,1.);}`,
    fragmentShader: `varying vec3 vC,vP,vN;varying float vK;void main(){vec3 q=abs(vP)*2.;float m=max(q.x,max(q.y,q.z)),n=min(q.x,min(q.y,q.z)),mid=q.x+q.y+q.z-m-n;float e=smoothstep(.80,.93,mid);
      vec3 s=mix(vec3(.10,.12,.155),vC*.22,.35);float g=fract(sin(dot(floor(vP.xy*4.)+floor(vP.z*4.)*7.,vec2(12.9,78.2)))*43758.5);
      gl_FragColor=vec4(s*(.8+.5*g)*(.30+1.5*max(dot(normalize(vN),vec3(.46,.66,-.6)),0.))+vC*(.05+e*1.9*(1.-vK*.7))+vC*exp(-vK*9.)*.8,1.);}`
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh);
  let i = 0, dirty = false; const all = [pos, vel, col, dat, ax];
  return {
    add(x, y, z, vx, vy, vz, c, cs, life, size, drag) {
      const a = i * 3, b = i * 4; pos.array[a] = x; pos.array[a + 1] = y; pos.array[a + 2] = z; vel.array[a] = vx; vel.array[a + 1] = vy; vel.array[a + 2] = vz;
      col.array[a] = c.r * cs; col.array[a + 1] = c.g * cs; col.array[a + 2] = c.b * cs; dat.array[b] = U.uTime.value; dat.array[b + 1] = life; dat.array[b + 2] = size; dat.array[b + 3] = Math.max(drag, .05);
      const u = rand(-1, 1), t = rand(TAU), r = Math.sqrt(1 - u * u); ax.array[b] = r * Math.cos(t); ax.array[b + 1] = u; ax.array[b + 2] = r * Math.sin(t); ax.array[b + 3] = rand(-9, 9);
      i = (i + 1) % QN; dirty = true;
    },
    flush() { if (dirty) { for (const a of all) a.needsUpdate = true; dirty = false; } }
  };
})();

/* ---------- instanced quads: rings, flashes, target marks ---------- */
const RN = 160;
const Quads = (() => {
  const g = new THREE.InstancedBufferGeometry(); const b = new THREE.PlaneGeometry(2, 2); g.index = b.index; g.setAttribute('position', b.attributes.position); g.instanceCount = RN;
  const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(RN * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const pos = mk('iPos', 4), col = mk('iCol', 3), dat = mk('iDat', 3);
  for (let i = 0; i < RN; i++) dat.array[i * 3] = -999;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime },
    vertexShader: `attribute vec4 iPos;attribute vec3 iCol,iDat;uniform float uTime;varying vec2 vP;varying vec3 vC;varying float vK,vT,vR;
     void main(){vR=iDat.z;float k=(uTime-iDat.x)/iDat.y;vT=iPos.w;vK=k;vC=iCol;vP=position.xy;if(k<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      if(vT<.5||(vT>1.5&&vT<3.5)){gl_Position=projectionMatrix*viewMatrix*vec4(iPos.x+position.x*iDat.z,iPos.y,iPos.z+position.y*iDat.z,1.);}
      else{vec4 v=viewMatrix*vec4(iPos.xyz,1.);vC*=mix(.12,1.,smoothstep(4.,30.,-v.z));v.xy+=position.xy*iDat.z;v.z+=.3;gl_Position=projectionMatrix*v;}}`,
    fragmentShader: `varying vec2 vP;varying vec3 vC;varying float vK,vT,vR;void main(){float d=length(vP),a=0.;float th=min(1.,4./vR);if(d>1.)discard;float e=1.-pow(1.-vK,3.);
      if(vT<.5){float r=e*.94;a=smoothstep((.07*(1.-vK*.6)+.01)*th,0.,abs(d-r))*(1.-vK)*2.2+(d<r?pow(d/max(r,.01),6.)*.35*(1.-vK)*th*th:0.);}
      else if(vT<1.5){a=(exp(-d*d*7.)-.001)*pow(1.-vK,2.)*3.+max(0.,1.-abs(vP.y)*26.)*pow(1.-d,2.)*(1.-vK)*1.4;}
      else if(vT<2.5){a=(exp(-d*d*4.)-.018)*(1.-vK);}
      else if(vT<3.5){float r=mix(.95,.34,vK);a=smoothstep(.06,.0,abs(d-r))*1.5+smoothstep(.05,0.,min(abs(vP.x),abs(vP.y)))*step(d,.98)*step(.42,d)*1.1;a*=.35+.65*vK;}
      else{a=smoothstep(.06*th+.004,0.,abs(d-e*.92))*(1.-vK)*1.6;}
      gl_FragColor=vec4(vC*a,1.);}`
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);
  let i = 0, dirty = false;
  return {
    add(type, x, y, z, c, cs, dur, r) {
      const a = i * 3, b = i * 4; pos.array[b] = x; pos.array[b + 1] = y; pos.array[b + 2] = z; pos.array[b + 3] = type;
      col.array[a] = c.r * cs; col.array[a + 1] = c.g * cs; col.array[a + 2] = c.b * cs; dat.array[a] = U.uTime.value; dat.array[a + 1] = dur; dat.array[a + 2] = r; i = (i + 1) % RN; dirty = true;
    },
    flush() { if (dirty) { pos.needsUpdate = col.needsUpdate = dat.needsUpdate = true; dirty = false; } }
  };
})();

const few = n => Math.ceil(n * Post.fx); // fewer particles on lower quality levels
const fx = {
  sparks(x, y, z, n0, { sp = 6, up = .6, col = C.ice, cs = 2, life = .8, size = .28, drag = 1.6, g = 6, spread = .15 } = {}) {
    for (let i = 0, n = few(n0); i < n; i++) {
      const t = rand(TAU), u = rand(-.25, 1), r = Math.sqrt(Math.max(0, 1 - u * u)), s = sp * (.25 + Math.random() * .9);
      Sparks.add(x + rand(-spread, spread), y + rand(0, spread), z + rand(-spread, spread), Math.cos(t) * r * s, (u + up) * s, Math.sin(t) * r * s, col, cs * rand(.6, 1.3), life * rand(.45, 1.2), size * rand(.5, 1.3), drag, g);
    }
  },
  cubes(x, y, z, n0, { sp = 5, up = .7, col = C.cool, cs = 1.2, life = 1.3, size = .2, drag = .9, spread = .4 } = {}) {
    for (let i = 0, n = few(n0); i < n; i++) { const t = rand(TAU), s = sp * (.2 + Math.random()); Cubes.add(x + rand(-spread, spread), y + rand(-spread, spread) * .8, z + rand(-spread, spread), Math.cos(t) * s, up * sp * rand(.2, 1.3), Math.sin(t) * s, col, cs, life * rand(.6, 1.2), size * rand(.45, 1.25), drag); }
  },
  boom(x, y, z, col, s = 1) {
    Quads.add(1, x, y + .3, z, C.white, .7 * Math.min(1.5, s), .2 + s * .06, 1.5 * s); Quads.add(1, x, y + .3, z, col, 1.3, .42 + s * .1, 2.6 * s);
    Quads.add(0, x, .07, z, col, 1.9, .5 + s * .16, 3 * s); Quads.add(2, x, .06, z, col, .34, .8, 3 * s);
    fx.sparks(x, y, z, 26 * s | 0, { col, sp: 6 + s * 2.5, cs: 2.6, life: .7 + s * .2 }); fx.sparks(x, y, z, 10 * s | 0, { col: C.white, sp: 9 + s * 2, cs: 1.6, life: .4, size: .2 });
    fx.dust(x, y, z, 2 + 2 * s, .7 + s * .4, C.ash); if (s >= 1.2) fx.smoke(x, y + .4, z, 2.5 * s, { s: .7 * s, grow: 2.9, life: 2 + s * .4, a: .62, col: SOOT, sp: .7 * s, rise: 1.3, spread: .4 * s }); ripple(x, z, col, Math.min(1.4, .15 + s * .32)); flashLight(x, y + 1.2, z, col, Math.min(3, .7 + s));
  },
  smoke(x, y, z, n0, { s = .5, grow = 2.6, life = 1.7, a = .5, col = HAZE, sp = .5, rise = .6, vx = 0, vz = 0, spread = .2, drag = 1.3, lift = -.14 } = {}) { for (let i = 0, n = few(n0); i < n; i++) { const t = rand(TAU), v = rand(.2, 1) * sp; Smoke.add(x + rand(-spread, spread), y + rand(0, spread), z + rand(-spread, spread), Math.cos(t) * v + vx, rise * rand(.5, 1.3), Math.sin(t) * v + vz, col, a * rand(.7, 1.2), life * rand(.7, 1.25), s * rand(.7, 1.25), grow * rand(.85, 1.2), drag, lift); } },
  dust(x, y, z, n0, s = 1, col) { fx.smoke(x, y, z, n0, { s: .62 * s, grow: 2.9, life: 1.9, a: .48, col: col === C.ash ? WARM : GRIT, sp: 1.9 * s, rise: .55 * s, spread: .35 * s, drag: 1.8, lift: -.06 }); },
  // Water thrown up by a miss: a rising column, a ring of drops and a little mist.
  spray(x, z, s = 1, col = FOAM, grav = 9.5) {
    const u = Math.sqrt(grav / 9.5); for (let i = 0, n = few(7); i < n; i++) Smoke.add(x + rand(-.12, .12), .1, z + rand(-.12, .12), rand(-.25, .25), (1.2 + i * .95) * Math.sqrt(s) * u, rand(-.25, .25), col, rand(.5, .8), rand(.75, 1.05) / u, (.5 - i * .035) * s, 1.9, .5, grav * .55);
    for (let i = 0, n = few(26 * s); i < n; i++) { const t = rand(TAU), v = rand(.5, 1.9) * s; Smoke.add(x + Math.cos(t) * .2, .05, z + Math.sin(t) * .2, Math.cos(t) * v * u, rand(2.4, 6.4) * Math.sqrt(s) * u, Math.sin(t) * v * u, col, rand(.6, 1), rand(.8, 1.4) / u, rand(.06, .14) * s, 1, .35, grav); }
    fx.smoke(x, .1, z, 3 * s, { s: .6 * s, grow: 2.6, life: 1.3, a: .34, col, sp: .9, rise: .5, lift: .1 });
  },  drops(x, y, z, n, vx, vz, col = FOAM) { for (let i = 0; i < n; i++) Smoke.add(x + rand(-.12, .12), y, z + rand(-.12, .12), vx + rand(-.6, .6), rand(.8, 1.9), vz + rand(-.6, .6), col, rand(.35, .7), rand(.4, .7), rand(.045, .09), 1, .4, 7); },
  mark(x, z, col, dur, r = 1) { Quads.add(3, x, .1, z, col, 1.5, dur, r); }
};

/* ---------- trails (light ribbons and shell streaks) ---------- */
class Trails {
  constructor(max, seg, vertical) {
    this.max = max; this.seg = seg; this.vert = vertical; this.list = [];
    const n = max * seg * 2, g = this.g = new THREE.BufferGeometry();
    this.p = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.c = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.p); g.setAttribute('aC', this.c); const I = [];
    for (let t = 0; t < max; t++) for (let s = 0; s < seg - 1; s++) { const a = (t * seg + s) * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setIndex(I);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aC;varying vec4 vC;void main(){vC=aC;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: vertical ? `varying vec4 vC;void main(){gl_FragColor=vec4(vC.rgb*(.13+pow(clamp(vC.a,0.,1.),3.5)*1.15),1.);}` : `varying vec4 vC;void main(){float e=clamp(1.-abs(vC.a*2.-1.),0.,1.);gl_FragColor=vec4(vC.rgb*(e*.7+pow(e,4.)*1.8),1.);}`
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }
  add(col, w, str = 1) { if (this.list.length >= this.max) this.list.shift(); const t = { col, w, str, pts: [], live: true, a: 1, gap: this.vert ? .3 : .16 }; this.list.push(t); return t; }
  push(t, x, y, z) { const h = t.pts[0], q = t.pts[1]; if (h) { h[0] = x; h[1] = y; h[2] = z; } else { t.pts.push([x, y, z]); return; }
    if (!q || (x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2 > t.gap * t.gap) { t.pts.unshift([x, y, z]); if (t.pts.length > this.seg) t.pts.pop(); } }
  update(dt) {
    const P = this.p.array, K = this.c.array, seg = this.seg, d = V3(), v = V3(), s = V3(); let i = 0;
    this.list = this.list.filter(t => { if (!t.live) { t.a -= dt * (this.vert ? .8 : 2.6); if (!this.vert && t.pts.length > 2) t.pts.pop(); } return t.a > 0; });
    for (const t of this.list) {
      const n = t.pts.length;
      for (let k = 0; k < seg; k++) {
        const q = t.pts[Math.min(k, n - 1)] || [0, -9, 0], f = n > 1 ? Math.pow(clamp(1 - k / (n - 1)), this.vert ? .7 : 1.2) * t.a * t.str : 0; let ox = 0, oy = 0, oz = 0;
        if (this.vert) oy = t.w; else { const q2 = t.pts[Math.min(k + 1, n - 1)] || q, q1 = t.pts[Math.max(0, Math.min(k - 1, n - 1))] || q; d.set(q1[0] - q2[0], q1[1] - q2[1], q1[2] - q2[2]); v.set(camera.position.x - q[0], camera.position.y - q[1], camera.position.z - q[2]); s.crossVectors(d, v).normalize().multiplyScalar(t.w * (.25 + .75 * (1 - k / seg))); ox = s.x; oy = s.y; oz = s.z; }
        const a = i * 3, b = i * 4; if (this.vert) { P[a] = P[a + 3] = q[0]; P[a + 1] = q[1]; P[a + 4] = q[1] + oy; P[a + 2] = P[a + 5] = q[2]; } else { P[a] = q[0] - ox; P[a + 1] = q[1] - oy; P[a + 2] = q[2] - oz; P[a + 3] = q[0] + ox; P[a + 4] = q[1] + oy; P[a + 5] = q[2] + oz; }
        K[b] = K[b + 4] = t.col.r * f; K[b + 1] = K[b + 5] = t.col.g * f; K[b + 2] = K[b + 6] = t.col.b * f; K[b + 3] = 0; K[b + 7] = 1; i += 2;
      }
    }
    this.g.setDrawRange(0, this.list.length * (seg - 1) * 6);
    this.mesh.visible = this.list.length > 0; if (this.mesh.visible) this.p.needsUpdate = this.c.needsUpdate = true;
  }
  clear() { this.list = []; }
}
const ribbons = new Trails(48, 44, true), streaks = new Trails(110, 16, false);

/* ---------- light beam ---------- */
function makeBeam(col, r, h, str = 1) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uColor: { value: col }, uA: { value: str } },
    vertexShader: `varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float uTime,uA;uniform vec3 uColor;varying vec2 vU;varying vec3 vN,vV;void main(){vec3 n=normalize(vec3(vN.x,0.,vN.z)),v=normalize(vec3(vV.x,0.,vV.z));float f=pow(abs(dot(n,v)),2.);
      float fl=.75+.25*sin(vU.y*90.-uTime*16.);gl_FragColor=vec4((uColor*f+vec3(pow(f,10.))*.6)*uA*fl*pow(1.-vU.y,1.6),1.);}`
  });
  const g = new THREE.CylinderGeometry(r, r, h, 20, 1, true); g.translate(0, h / 2, 0); const o = new THREE.Mesh(g, m); o.u = m.uniforms; o.userData.own = true; o.renderOrder = 4; return o;
}

/* ---------- post-processing ---------- */
const Post = (() => {
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const cam = new THREE.Camera(), sc = new THREE.Scene(), mesh = new THREE.Mesh(tri); mesh.frustumCulled = false; sc.add(mesh);
  const vs = `varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
  const mat = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...o });
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
  const down = mat(`uniform sampler2D t;uniform vec2 px;uniform float first;varying vec2 vUv;vec3 s(float x,float y){vec3 c=texture2D(t,vUv+px*vec2(x,y)).rgb;c=clamp(c,vec3(0.),vec3(30.));return c;}
    void main(){vec3 c=s(0.,0.)*.125+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+(s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125;
    if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.22,1.5,l);c/=1.+l*.06;}gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  const up = mat(`uniform sampler2D t;uniform vec2 px;uniform float k;varying vec2 vUv;vec3 s(float x,float y){return texture2D(t,vUv+px*vec2(x,y)).rgb;}
    void main(){vec3 c=s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.);gl_FragColor=vec4(c/16.*k,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
  const final = mat(`uniform sampler2D t,b,b2;uniform float uTime,asp,ca,flash,fade,heat,bloom,grey;uniform vec3 flashC;uniform vec4 sh[4];varying vec2 vUv;${GLSL.hash}
    vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){vec2 uv=vUv;float extra=0.;for(int i=0;i<4;i++){vec4 s=sh[i];if(s.w>0.){vec2 d=(uv-s.xy)*vec2(asp,1.);float L=length(d)+1e-4;float q=(L-s.z)/.045;float r=exp(-q*q)*s.w;uv-=d/L/vec2(asp,1.)*r*.06;extra+=r;}}
     vec2 c=uv-.5;float a=(ca+extra*.03)*(.25+dot(c,c)*2.);vec3 o=vec3(texture2D(t,uv+c*a).r,texture2D(t,uv).g,texture2D(t,uv-c*a).b);
     vec3 bl=vec3(texture2D(b,uv+c*a*1.5).r,texture2D(b,uv).g,texture2D(b,uv-c*a*1.5).b);
     vec3 st=texture2D(b2,uv).rgb;
     o=clamp(o,0.,40.)+bl*bloom+st*st*vec3(.10,.13,.17)*.16;
     o=max(vec3(0.),o-.0035);o+=flashC*flash;o*=mix(vec3(1.),vec3(1.12,.97,.9),heat);o=aces(o*1.06);o=max(mix(vec3(dot(o,vec3(.3,.59,.11))),o,1.16),0.);o=mix(o,o*o*(3.-2.*o),.30);o=mix(o,vec3(dot(o,vec3(.3,.6,.1)))*vec3(1.1,.75,.7),grey);
     float v=1.-smoothstep(.35,1.05,length(c*vec2(1.05,1.15)))*.62;o*=v;o*=.975+.025*sin(vUv.y*asp*1100.);
     o=pow(o,vec3(1./2.2));o+=(hash(vUv*900.+fract(uTime)*7.)-.5)*.022;gl_FragColor=vec4(o*fade,1.);}`,
    { t: { value: null }, b: { value: null }, b2: { value: null }, uTime: { value: 0 }, asp: { value: 1 }, ca: { value: .0035 }, flash: { value: 0 }, flashC: { value: rgb(1, 1, 1) }, fade: { value: 1 }, heat: { value: 0 }, bloom: { value: .62 }, grey: { value: 0 }, sh: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) } });
  const streakM = mat(`uniform sampler2D t;varying vec2 vUv;void main(){vec3 s=vec3(0.);for(int i=-6;i<=6;i++){float f=float(i);s+=texture2D(t,vUv+vec2(f*.02,0.)).rgb*exp(-f*f*.075);}gl_FragColor=vec4(s,1.);}`, { t: { value: null } });
  const shC = new THREE.OrthographicCamera(-23, 23, 22, -22, 1, 90), dummy = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); dummy.needsUpdate = true; const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true; shC.layers.set(1); let shRT = null, shSize = 0, shN = 0;
  function shadowPass() {
    const want = api.shadow || 0; if (want !== shSize) { if (shRT) { shRT.depthTexture.dispose(); shRT.dispose(); } shRT = null; shSize = want; U.tSh.value = dummy; /* never draw with a shadow map that has been thrown away: that would bring it back for good */ if (want) { shRT = new THREE.WebGLRenderTarget(want, want, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); shRT.depthTexture = new THREE.DepthTexture(want, want, THREE.UnsignedIntType); } } U.uShOn.value = want ? 1 : 0; if (!want) { U.tSh.value = dummy; return; }
    if (api.lite && api.n % 2 && U.tSh.value && U.tSh.value !== dummy) return; const m = U.uMoon.value; shC.position.set(m.x * 45, m.y * 45, m.z * 45); shC.up.set(0, 0, -1); shC.lookAt(0, 0, 0); shC.updateMatrixWorld(); U.tSh.value = dummy; renderer.setRenderTarget(shRT); renderer.clear(); renderer.render(scene, shC); U.tSh.value = shRT.depthTexture; U.uShM.value.copy(bias).multiply(shC.projectionMatrix).multiply(shC.matrixWorldInverse);
  }
  let main, mips = [], mir, strk; const LV = 6, vc = new THREE.PerspectiveCamera(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  const shocks = []; const hideInMirror = [], liteHide = [];
  const draw = (m, target) => { mesh.material = m; renderer.setRenderTarget(target); renderer.render(sc, cam); };
  // Some phones cannot draw into a picture with more than 8 bits, or not with smoothed edges (iOS 15.4 could not), and would show a black screen. Try it once on a tiny one and use the best that works.
  let depth = THREE.HalfFloatType, most = 4;
  function tryOut() {
    const a = mat('void main(){gl_FragColor=vec4(2.,.5,.25,1.);}', {}), b = mat('uniform sampler2D t;varying vec2 vUv;void main(){gl_FragColor=vec4(texture2D(t,vUv).rgb*.5,1.);}', { t: { value: null } }), eye = rt(4, 4, { type: THREE.UnsignedByteType }), px = new Uint8Array(4);
    for (const [type, samples] of [[THREE.HalfFloatType, 4], [THREE.HalfFloatType, 0], [THREE.UnsignedByteType, 4], [THREE.UnsignedByteType, 0]]) { const t = rt(8, 8, { type, samples, depthBuffer: true }); draw(a, t); b.uniforms.t.value = t.texture; draw(b, eye); px.fill(0); renderer.readRenderTargetPixels(eye, 1, 1, 1, 1, px); t.dispose(); depth = type; most = samples; if (Math.abs(px[1] - 64) < 16 && Math.abs(px[2] - 32) < 16) break; }
    a.dispose(); b.dispose(); eye.dispose(); renderer.setRenderTarget(null);
  }
  let W = 0, H = 0, ratio = 1, msaa = 4, tried = false;
  const api = {
    final: final.uniforms, get plan() { return [depth === THREE.HalfFloatType ? 16 : 8, most]; }, hideInMirror, liteHide, flashAmt: 0, lite: false, fx: 1, flat: false,
    resize(w, h, pr, samples = msaa) {
      if (!tried) { tried = true; try { tryOut(); } catch (e) { console.warn('Picture check failed:', e); } } W = w; H = h; ratio = pr; msaa = samples; api.fresh = true; renderer.setPixelRatio(1); renderer.setSize(Math.round(w * pr), Math.round(h * pr), false);
      const pw = w * pr, ph = h * pr;[main, mir, strk, ...mips].forEach(r => r && r.dispose());
      main = rt(pw, ph, { depthBuffer: true, samples: Math.min(samples, most) }); mir = rt(pw * (api.lite ? .4 : .5), ph * (api.lite ? .4 : .5), { depthBuffer: true }); mips = []; let a = pw, b = ph; for (let i = 0; i < LV; i++) { a /= 2; b /= 2; mips.push(rt(a, b)); }
      strk = rt(pw / 16, ph / 16); U.tMirror.value = mir.texture; camera.aspect = w / h; camera.updateProjectionMatrix(); final.uniforms.asp.value = w / h; Sparks.scaleU.value = ph / (2 * Math.tan(camera.fov * PI / 360));
    },
    flash(c, a) { a *= calm ? .3 : 1; if (a > api.flashAmt) { api.flashAmt = a; final.uniforms.flashC.value.copy(c); } },
    shock(x, y, z, s = 1, sp = .9) { if (calm) return; const p = V3(x, y, z).project(camera); if (p.z > 1) return; if (shocks.length > 3) shocks.shift(); shocks.push({ x: p.x * .5 + .5, y: p.y * .5 + .5, t: 0, s, sp }); },
    update(dt) {
      api.flashAmt = Math.max(0, api.flashAmt - dt * (1.2 + api.flashAmt * 3.2)); final.uniforms.flash.value = api.flashAmt;
      for (let i = shocks.length - 1; i >= 0; i--) { shocks[i].t += dt; if (shocks[i].t > 1.4) shocks.splice(i, 1); }
      final.uniforms.sh.value.forEach((v, i) => { const s = shocks[i]; if (s) v.set(s.x, s.y, s.t * s.sp, s.s * Math.pow(1 - s.t / 1.4, 2)); else v.set(0, 0, 0, 0); });
    },
    render() {
      final.uniforms.uTime.value = performance.now() / 1000 % 100; const T = U.uTime.value; U.uFlOn.value = U.uFl.value.some(f => T - f.w < .9) ? 1 : 0; U.uRipOn.value = U.uRip.value.some(f => T - f.z < 3) ? 1 : 0; shadowPass();
      api.n = (api.n || 0) + 1; if (U.uMirrorOn.value > .5 && (api.fresh || !(api.lite && api.n > 3 && api.n % 2 === 0))) { api.fresh = false; // the first frame after a change of size always draws its own reflections
        camera.updateMatrixWorld(); const p = camera.position, d = camera.getWorldDirection(V3()), u = V3(0, 1, 0).applyQuaternion(camera.quaternion);
        vc.position.set(p.x, -p.y, p.z); vc.up.set(u.x, -u.y, u.z); vc.lookAt(p.x + d.x, -(p.y + d.y), p.z + d.z); vc.updateMatrixWorld(); vc.projectionMatrix.copy(camera.projectionMatrix); vc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        U.uMirrorM.value.copy(bias).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
        const extra = api.lite ? [...liteHide, ...map.cannons.map(c => c.model)] : []; extra.forEach(o => o.visible = false); const was = hideInMirror.map(o => o.visible); hideInMirror.forEach(o => o.visible = false); U.uCheap.value = 1; renderer.setRenderTarget(mir); renderer.clear(); renderer.render(scene, vc); hideInMirror.forEach((o, i) => o.visible = was[i]); extra.forEach(o => o.visible = true); U.uCheap.value = 0;
      }
      renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
      let src = main; for (let i = 0; i < LV; i++) { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; draw(down, mips[i]); src = mips[i]; }
      const top = api.lite ? 1 : 0; // lite tiers composite from quarter-resolution bloom
      for (let i = LV - 1; i > top; i--) { up.uniforms.t.value = mips[i].texture; up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); up.uniforms.k.value = .92; draw(up, mips[i - 1]); }
      final.uniforms.t.value = main.texture; final.uniforms.b.value = mips[top].texture; final.uniforms.bloom.value = api.lite ? .50 : .46; if (api.flat) final.uniforms.b2.value = black; else { streakM.uniforms.t.value = mips[2].texture; draw(streakM, strk); final.uniforms.b2.value = strk.texture; } draw(final, null);
    }
  };
  return api;
})();
Post.hideInMirror.push(Smoke.mesh);
