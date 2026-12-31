'use strict';
/* Lightkeep masonry: a lit stone / iron / slate / glass / cloth material, and the castle-builder that models are made with.
   Every vertex carries a material id and real-world UVs, so one mesh can mix ashlar blocks, roofs, windows and light strips. */

const M = { STONE: 0, IRON: 1, SLATE: 2, LIGHT: 3, GLASS: 4, CLOTH: 5, TOP: 6, PLANK: 7, GEM: 8, TRIM: 10, SLIT: 11 };
const STONE = { cool: rgb(.185, .225, .30), dark: rgb(.135, .098, .090), gold: rgb(.30, .27, .20) };

GLSL.light = `uniform vec3 uMoon,uMoonC;uniform sampler2D tSh;uniform mat4 uShM;uniform float uShOn;uniform vec4 uFl[5];uniform vec3 uFlC[5];uniform vec4 uBolt;uniform float uFlOn,uSnow;uniform vec3 uFogC,uFogH;
  float shadow(vec3 w,vec3 n){if(uShOn<.5)return 1.;vec4 p=uShM*vec4(w+n*.07,1.);vec3 q=p.xyz/p.w;if(q.x<.002||q.x>.998||q.y<.002||q.y>.998)return 1.;float z=q.z-.0012,s=0.;float t=.00055;s+=step(z,texture2D(tSh,q.xy+vec2(-t,-t*.4)).r);s+=step(z,texture2D(tSh,q.xy+vec2(t*.4,-t)).r);s+=step(z,texture2D(tSh,q.xy+vec2(t,t*.4)).r);s+=step(z,texture2D(tSh,q.xy+vec2(-t*.4,t)).r);return s*.25;}
  vec3 flashes(vec3 w,vec3 n){vec3 c=vec3(0.);if(uFlOn<.5)return c;for(int i=0;i<5;i++){float a=uTime-uFl[i].w;if(a>=0.&&a<.9){vec3 d=uFl[i].xyz-w;float l=dot(d,d);c+=uFlC[i]*(max(dot(n,d)/sqrt(l+.01),0.)*.85+.15)*exp(-a*6.5)*6./(1.+l*.38);}}return c;}
  vec3 haze(vec3 c,vec3 w){float D=length(w-cameraPosition);float k=1.-exp(-max(D-34.,0.)*.0085);vec3 f=mix(uFogC,uFogH,smoothstep(12.,-70.,w.z));return mix(c,f,k*.85);}`;
const lightU = () => ({ uMoon: U.uMoon, uMoonC: U.uMoonC, tSh: U.tSh, uShM: U.uShM, uShOn: U.uShOn, uFl: U.uFl, uFlC: U.uFlC, uBolt: U.uBolt, uFlOn: U.uFlOn, uSnow: U.uSnow, uFogC: U.uFogC, uFogH: U.uFogH });

// Shared surface shading. Expects: vN vW vL vU vM and uniforms uTime uColor uStone uGlow.
GLSL.surface = `
  vec3 surface(vec3 n,vec3 v,float glow,float topCore){
   float m=floor(vM.x+.5);vec3 alb=uStone;float sp=.30,gl=22.,em=0.,ln=0.;vec3 emc=uColor;
   vec3 T=normalize(cross(vec3(0.,1.,0.),n)+vec3(1e-4,0.,0.)),B=cross(n,T);
   if(m>10.5){vec2 g=abs(fract(vU*vec2(9.,7.))-.5);em=vM.y*(.72+.28*vnoise(vec2(uTime*2.6,vW.x*3.+vW.z*5.)));emc=mix(uTrim,vec3(1.,.82,.55),.12);}
   else if(m>9.5){em=vM.y;emc=uTrim;}
   else if(m<.5||m>5.5&&m<6.5){vec2 b=vU*vec2(3.1,6.2);float row=floor(b.y);b.x+=mod(row,2.)*.5+hash(vec2(row,vM.y))*.3;vec2 id=vec2(floor(b.x),row),f=fract(b),w=fwidth(vU*vec2(3.1,6.2))*1.1;
     float fd=clamp(1.7-max(w.x,w.y)*2.4,0.,1.),h=hash(id+vM.y*7.+3.);vec2 e=min(f,1.-f);float jx=smoothstep(.05+w.x,.015,e.x),jy=smoothstep(.09+w.y,.03,e.y),j=max(jx,jy)*fd;
     float gr=vnoise(vU*26.+h*40.);alb*=mix(1.,.55+.8*h+.25*(gr-.5),fd);alb*=1.-j*.72;alb*=.86+.28*vnoise(vU*2.3+vM.y);
     n=normalize(n+(T*((f.x<.5?-1.:1.)*smoothstep(.16,.02,e.x))+B*((f.y<.5?-1.:1.)*smoothstep(.22,.03,e.y)))*.55*fd+(T*(gr-.5)+B*(hash(id)-.5))*.16*fd);
     float seam=step(.80,hash(vec2(row,3.+vM.y)))*jy+step(.93,h)*jx;ln=seam*fd*(.25+.75*pow(.5+.5*sin(uTime*1.3+row*1.7-vU.x*2.2),3.))*.8;ln+=step(.975,h)*(1.-j)*.22*fd*(.6+.4*sin(uTime*2.+h*500.));}
   else if(m<1.5){alb=vec3(.050,.060,.074);sp=1.5;gl=46.;n=normalize(n+T*(vnoise(vec2(vU.x*4.,vU.y*60.))-.5)*.10);}
   else if(m<2.5){vec2 b=vU*vec2(6.4,7.5);float row=floor(b.y);b.x+=mod(row,2.)*.5;vec2 f=fract(b),w=fwidth(b);float fd=clamp(1.6-max(w.x,w.y)*1.9,0.,1.);float d=length(vec2(f.x-.5,(1.-f.y)*.8-.12)),h=hash(vec2(floor(b.x),row));float rim=smoothstep(.10+w.y,.0,abs(d-.46));
     alb=(uStone*.35+mix(uColor,uTrim,.5)*.09)*mix(1.,.6+.8*h,fd)*(1.-rim*.45*fd);sp=.85;gl=30.;n=normalize(n+B*(f.y-.5)*.5*fd);ln=rim*fd*step(.62,h)*.16;}
   else if(m<3.5){em=vM.y;}
   else if(m<4.5){vec2 g=abs(fract(vU*vec2(9.,7.))-.5);float mull=smoothstep(.40,.47,max(g.x,g.y));em=vM.y*(.62+.38*vnoise(vec2(uTime*2.6,vW.x*3.+vW.z*5.)))*(1.-mull*.75);emc=mix(uColor,vec3(1.,.82,.55),.25);}
   else if(m<5.5){float bd=smoothstep(.42,.46,abs(fract(vU.y*1.)-.5));alb=uTrim*.26*(.7+.3*sin(vU.x*9.));emc=uTrim;sp=.12;gl=9.;em=0.;float ch=smoothstep(.035,.01,abs(abs(fract(vU.y)-.5)-.40));ln=ch*.9+smoothstep(.05,.02,abs(length(vec2((vU.x-.35)*1.6,fract(vU.y)-.5))-.17))*.8;}
   else if(m<7.5){vec2 b=vec2(vU.x*1.1,vU.y*9.);float row=floor(b.y);vec2 f=fract(b+vec2(hash(vec2(row,2.)),0.));float w=fwidth(b.y);float fd=clamp(1.5-w*2.,0.,1.);float j=smoothstep(.13+w,.04,min(f.y,1.-f.y))*fd;alb=mix(uStone*.55,vec3(.055,.045,.042),.5)*(.65+.7*hash(vec2(floor(b.x+hash(vec2(row,2.))),row)))*(1.-j*.75);sp=.5;gl=26.;n=normalize(n+B*(f.y-.5)*.45*fd);ln=j*step(.86,hash(vec2(row,5.)))*.5;}
   else if(m>8.5){vec2 q=vW.xz*2.1+vW.y*1.3;float r=vnoise(q)*.6+vnoise(q*2.7)*.4;alb=uStone*(.45+.75*r);sp=.35;gl=18.;n=normalize(n+(T*(r-.5)+B*(vnoise(q*1.7+9.)-.5))*.5);if(vM.y<.5){float y=vW.y*.42,w=fwidth(y);ln=smoothstep(.06+w,.02,abs(fract(y+r*.10)-.5))*clamp(1.4-w*2.5,0.,1.)*.34*smoothstep(46.,4.,vW.y);alb*=.6;}else ln=smoothstep(.10,.0,abs(vW.y+.40+.05*sin(uTime*1.6+vW.x*2.)))*.55;}
   else{alb=uColor*.12;sp=2.2;gl=70.;float fr=pow(1.-abs(dot(n,v)),1.6);em=vM.y*(.35+fr*1.3);}
   if(m>4.5&&m<5.5){em+=ln*.9;ln=0.;}
   if(uSnow>.01&&(m<2.5&&m>-.5||m>5.5&&m<7.5||m>8.5&&m<9.5)){float ny=normalize(vN).y,sn=smoothstep(.24,.62,ny+(vnoise(vW.xz*4.+vW.y*2.)-.5)*.34)*uSnow;alb=mix(alb,vec3(.27,.33,.43),sn);n=normalize(mix(n,normalize(vN),sn*.7));ln*=1.-sn*.85;sp=mix(sp,.25,sn);}
   float sh=shadow(vW,normalize(vN)),nl=max(dot(n,uMoon),0.)*sh;vec3 H=normalize(uMoon+v);
   vec3 amb=mix(vec3(.030,.038,.052),vec3(.085,.125,.185),n.y*.5+.5);float ao=.45+.55*smoothstep(-.05,.7,vW.y);
   vec3 c=alb*(uMoonC*nl*1.75+amb*ao*1.75+uColor*exp(-max(vW.y,0.)*1.5)*.26*glow+flashes(vW,n)+vec3(.7,.85,1.)*uBolt.w*max(dot(n,normalize(vec3(uBolt.x,.7,uBolt.z))),0.)*2.2);
   c+=uMoonC*pow(max(dot(n,H),0.),gl)*sp*sh*.55;c+=uColor*pow(1.-max(dot(n,v),0.),3.5)*.16*(.4+sp*.4)*glow;
   c+=uColor*ln*glow*1.25;c+=(emc*em*1.35+vec3(em*.20))*glow;c+=topCore*uColor;return c;}`;
const bodyVS = `attribute vec2 aU,aM;uniform float uTime;varying vec3 vN,vW,vL;varying vec2 vU,vM;void main(){vL=position;vU=aU;vM=aM;vec3 p=position;if(aM.x>4.5&&aM.x<5.5&&aM.y>.5){float k=aU.x;p+=vec3(.25,0.,1.)*sin(k*7.-uTime*6.+position.y*2.)*.11*k;p.y+=cos(k*5.-uTime*4.3)*.05*k;}vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
const bodyFS = `uniform float uTime,uHit,uDis,uGlow;uniform vec3 uColor,uStone,uTrim;varying vec3 vN,vW,vL;varying vec2 vU,vM;${GLSL.hash}${GLSL.light}${GLSL.surface}
  void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vW);vec3 c=surface(n,v,uGlow,0.);if(uDis>0.){float h=hash3(floor(vL*7.)+3.);if(h<uDis)discard;c+=uColor*smoothstep(uDis+.2,uDis,h)*4.;}
  c+=uHit*(uColor*.8+vec3(.35))*(.4+max(dot(n,v),0.));gl_FragColor=vec4(haze(c,vW),1.);}`;
function bodyMat(col, stone = STONE.cool) { const m = new THREE.ShaderMaterial({ vertexShader: bodyVS, fragmentShader: bodyFS, uniforms: { ...lightU(), uTime: U.uTime, uColor: { value: col.clone() }, uStone: { value: stone.clone() }, uTrim: { value: FOE_COLS.has(col) ? C.trimFoe : C.trim }, uHit: { value: 0 }, uDis: { value: 0 }, uGlow: { value: 1 } } }); m.userData.src = col; return m; }

/* ---------- baking ---------- */
// part: [geometry, material, [x,y,z], [rx,ry,rz], { p: param, e: edge-light radius, side: tag }]
function partUV(g, P, N, V, i, ty, q) {
  const nx = Math.abs(N[i * 3]), ny = Math.abs(N[i * 3 + 1]), nz = Math.abs(N[i * 3 + 2]), x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (g.userData.wuv) return [V[i * 2], V[i * 2 + 1]];
  if ((ty === 'CylinderGeometry' || ty === 'ConeGeometry') && ny < .98) { const r = Math.max(q.radiusTop || 0, q.radiusBottom || q.radius || 0); return [V[i * 2] * TAU * r, V[i * 2 + 1] * Math.hypot(q.height, r - (q.radiusTop || 0))]; }
  if (ty === 'LatheGeometry') return [V[i * 2] * 1.2, V[i * 2 + 1] * 1.4]; if (ty === 'PlaneGeometry') return [V[i * 2] * q.width, V[i * 2 + 1]]; return ny > nx && ny > nz ? [x, z * .5] : nx > nz ? [z, y] : [x, y];
}
function bakeParts(parts, tag) {
  const P = [], N = [], UU = [], MM = [], SS = [], II = [], m = new THREE.Matrix4(), e = new THREE.Euler();
  const push = (g, mat, prm, side, rimOnly) => { // shared vertices stay shared; rimOnly drops the flat caps of light bands
    const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.aU, base = P.length / 3, cnt = p.length / 3, ix = g.index ? g.index.array : null; for (let i = 0; i < cnt; i++) { P.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); N.push(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]); if (u) UU.push(u.array[i * 2], u.array[i * 2 + 1]); else UU.push(0, 0); MM.push(mat, prm); SS.push(side); }
    for (let i = 0, T = ix ? ix.length : cnt; i < T; i += 3) { const a = ix ? ix[i] : i, b = ix ? ix[i + 1] : i + 1, c = ix ? ix[i + 2] : i + 2; if (rimOnly && Math.abs(n[a * 3 + 1]) > .9 && Math.abs(n[b * 3 + 1]) > .9) continue; II.push(base + a, base + b, base + c); }
  };
  for (const [g0, mat, pos = [0, 0, 0], rot = [0, 0, 0], o = {}] of parts) {
    const g = g0.clone(); g.userData = g0.userData; const p = g.attributes.position.array, n = g.attributes.normal.array, v = g.attributes.uv ? g.attributes.uv.array : new Float32Array(p.length / 3 * 2), a = new Float32Array(p.length / 3 * 2); for (let i = 0; i < p.length / 3; i++) { const q = partUV(g0, p, n, v, i, g0.type, g0.parameters || {}); a[i * 2] = q[0]; a[i * 2 + 1] = q[1]; }
    g.setAttribute('aU', new THREE.BufferAttribute(a, 2)); m.makeRotationFromEuler(e.set(...rot)).setPosition(...pos); g.applyMatrix4(m); push(g, mat, o.p ?? (mat === M.LIGHT || mat === M.TRIM ? 1 : mat === M.GLASS || mat === M.SLIT ? 1.1 : (pos[0] * 3.1 + pos[2] * 7.7) % 5), o.side || 0, (mat === M.LIGHT || mat === M.TRIM) && !rot[0] && !rot[2] && g0.parameters && ((g0.parameters.width > .5 && g0.parameters.depth > .5) || g0.parameters.radiusTop > .09 && g0.parameters.height < .06)); if (o.e) { const t = edgeTubes(g, o.e, o.ang || 40); t.computeVertexNormals(); push(t, o.em ?? M.LIGHT, o.ep ?? .8, o.side || 0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(UU, 2)); g.setAttribute('aM', new THREE.Float32BufferAttribute(MM, 2)); if (tag) g.setAttribute('aS', new THREE.Float32BufferAttribute(SS, 1)); g.setIndex(II); return g;
}
const baked = {}; const getBaked = (key, f) => baked[key] || (baked[key] = bakeParts(f()));
function build(key, col, stone, parts) { const g = new THREE.Group(), m = bodyMat(col, stone), me = new THREE.Mesh(getBaked(key, parts), m); me.layers.enable(1); g.add(me); g.u = m.uniforms; g.mesh = me; return g; }

/* ---------- castle vocabulary ---------- */
const cone = (r, h, n = 16) => new THREE.ConeGeometry(r, h, n), torus = (r, t, a = 6, b = 24, arc = TAU) => new THREE.TorusGeometry(r, t, a, b, arc);
function archGeo(w, h, d) { const s = new THREE.Shape(), k = h - w * .85; s.moveTo(-w / 2, 0); s.lineTo(-w / 2, k); s.quadraticCurveTo(-w / 2, k + w * .55, 0, h); s.quadraticCurveTo(w / 2, k + w * .55, w / 2, k); s.lineTo(w / 2, 0); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 5 }); }
function lancet(p, x, y, z, ry, w, h, k = 1.1) { const c = Math.cos(ry), s = Math.sin(ry), at = d => [x + s * d, y, z + c * d]; p.push([archGeo(w * 1.55, h * 1.2, .035), M.STONE, [...at(0)].map((v, i) => i === 1 ? y - h * .1 : v), [0, ry, 0]], [archGeo(w, h, .03), M.GLASS, at(.018), [0, ry, 0], { p: k }]); }
function battlement(p, x, y, z, w, d, n, { t = .1, h = .17, cap = true } = {}) { for (let i = 0; i < n; i++) { const f = (i + .5) / n - .5, bw = w / n * .56, bd = d / n * .56; for (const s of [-1, 1]) { p.push([box(bw, h, t), M.STONE, [x + f * w, y + h / 2, z + s * (d / 2 - t / 2)]], [box(t, h, bd), M.STONE, [x + s * (w / 2 - t / 2), y + h / 2, z + f * d]]); if (cap) p.push([box(bw * 1.12, .025, t * 1.35), M.LIGHT, [x + f * w, y + h + .008, z + s * (d / 2 - t / 2)], , { p: .42 }], [box(t * 1.35, .025, bd * 1.12), M.LIGHT, [x + s * (w / 2 - t / 2), y + h + .008, z + f * d], , { p: .42 }]); } } }
function tower(p, x, z, r, y0, h, { roof = 0, mer = 8, win = 3, flag = false, seg = 18, spike = true, side = 0, wside = side, rside = side, wy = .62, plinth = true } = {}) {
  const o = { side }, y1 = y0 + h; if (plinth) p.push([cyl(r * 1.13, r * 1.32, h * .16, seg), M.STONE, [x, y0 + h * .08, z], , o]); p.push([cyl(r, r * 1.07, h, seg), M.STONE, [x, y0 + h / 2, z], , o], [cyl(r * 1.09, r * 1.09, .03, seg), M.LIGHT, [x, y0 + h * .2, z], , { p: .7, side }], [cyl(r * 1.05, r * 1.05, .035, seg), M.STONE, [x, y0 + h * .5, z], , o]);
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; p.push([box(r * .24, r * .34, r * .3), M.STONE, [x + Math.sin(a) * r * 1.06, y1 - r * .14, z + Math.cos(a) * r * 1.06], [0, a, 0], o]); } p.push([cyl(r * 1.27, r * 1.2, r * .34, seg), M.STONE, [x, y1 + r * .15, z], , o], [cyl(r * 1.29, r * 1.29, .022, seg), M.LIGHT, [x, y1 + r * .3, z], , { p: .8, side }]);
  for (let i = 0; i < mer; i++) { const a = (i + .5) / mer * TAU; p.push([box(r * 1.27 * TAU / mer * .56, r * .5, r * .2), M.STONE, [x + Math.sin(a) * r * 1.15, y1 + r * .56, z + Math.cos(a) * r * 1.15], [0, a, 0], o]); }
  for (let i = 0; i < win; i++) { const a = i / win * TAU + (win === 4 ? 0 : .5), wh = Math.min(.34, h * .24); lancet(p, x + Math.sin(a) * r * .985, y0 + h * wy, z + Math.cos(a) * r * .985, a, r * .3, wh); }
  if (roof) { const b = { side: rside }; p.push([cyl(r * .98, r * .98, r * .5, seg), M.STONE, [x, y1 + r * .5, z], , b], [cone(r * 1.2, roof, seg), M.SLATE, [x, y1 + r * .7 + roof / 2, z], , b], [torus(r * 1.2, .017, 4, seg), M.TRIM, [x, y1 + r * .71, z], [PI / 2, 0, 0], { p: .9, side: rside }]); if (spike) p.push([cyl(.008, .016, roof * .3, 5), M.IRON, [x, y1 + r * .7 + roof * 1.1, z], , b], [new THREE.OctahedronGeometry(r * .13), M.TRIM, [x, y1 + r * .7 + roof * 1.27, z], , { p: 1.6, side: rside }]); if (flag) pennant(p, x, y1 + r * .7 + roof * 1.02, z, flag === true ? .5 : flag, rside); }
}
function pennant(p, x, y, z, L = .5, side = 0) { p.push([cyl(.009, .012, L * 1.1, 5), M.IRON, [x, y + L * .5, z], , { side }]); const g = new THREE.PlaneGeometry(L, L * .42, 8, 1), a = g.attributes.position.array; for (let i = 0; i < a.length; i += 3) { a[i] += L / 2; const k = a[i] / L; a[i + 1] *= 1 - k * .8; } for (const f of [0, PI]) { const q = g.clone(); q.parameters = g.parameters; if (f) { const pa = q.attributes.position.array, u = q.index.array; for (let i = 0; i < u.length; i += 3) [u[i], u[i + 1]] = [u[i + 1], u[i]]; q.attributes.normal.array.fill(0); for (let i = 2; i < pa.length; i += 3) q.attributes.normal.array[i] = -1; } p.push([q, M.CLOTH, [x, y + L * .8, z], , { p: 1, side }]); } }
function brazier(p, x, y, z, s = 1) { p.push([cyl(.02 * s, .05 * s, .3 * s, 6), M.IRON, [x, y + .15 * s, z]], [cyl(.12 * s, .05 * s, .12 * s, 8), M.IRON, [x, y + .35 * s, z]], [cyl(.1 * s, .1 * s, .02, 8), M.LIGHT, [x, y + .41 * s, z], , { p: 1.6 }]); }

/* ---------- flames: digital fire on braziers and towers ---------- */
const Flames = (() => {
  const N = 90, g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); b.translate(0, .5, 0); g.index = b.index; g.setAttribute('position', b.attributes.position); const P = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), K = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); g.setAttribute('iP', P); g.setAttribute('iC', K); g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime }, vertexShader: `attribute vec4 iP;attribute vec3 iC;varying vec2 vP;varying vec3 vC;varying float vS;void main(){vP=vec2(position.x*2.,position.y);vC=iC;vS=iP.x*3.+iP.z*7.;vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);vec3 w=iP.xyz+r*position.x*iP.w*.8+vec3(0.,1.,0.)*position.y*iP.w*1.5;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform float uTime;varying vec2 vP;varying vec3 vC;varying float vS;${GLSL.hash}void main(){vec2 p=floor(vP*vec2(9.,14.))/vec2(9.,14.);float n=vnoise(vec2(p.x*2.4+vS,p.y*2.6-uTime*2.7))*.65+vnoise(vec2(p.x*5.+vS,p.y*5.-uTime*4.6))*.35;float w=(1.-p.y)*(.35+.65*smoothstep(0.,.25,p.y+.12));float a=smoothstep(0.,.35,w*.95-abs(p.x+(n-.5)*.7*p.y)-(1.-n)*.62*p.y);a*=smoothstep(1.,.55,p.y);gl_FragColor=vec4((vC*a*1.5+vec3(1.,.95,.85)*pow(a,3.)*.7*(1.-p.y)),1.);}`
  })); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh); const src = []; let dirty = false;
  return {
    src, touch() { dirty = true; }, add(owner, x, y, z, s, col) { src.push({ owner, x, y, z, s, col }); dirty = true; }, drop(owner) { for (let i = src.length - 1; i >= 0; i--) if (src[i].owner === owner) src.splice(i, 1); dirty = true; }, clear() { src.length = 0; dirty = true; },
    update(dt) { if (dirty) { const n = Math.min(N, src.length); for (let i = 0; i < n; i++) { const f = src[i]; P.setXYZW(i, f.x, f.y, f.z, f.s); K.setXYZ(i, f.col.r, f.col.g, f.col.b); } g.instanceCount = n; P.needsUpdate = K.needsUpdate = true; dirty = false; } if (src.length && Math.random() < dt * 22) { const f = pick(src); Sparks.add(f.x + rand(-.05, .05), f.y + f.s * .5, f.z + rand(-.05, .05), rand(-.3, .5), rand(.8, 1.9), rand(-.3, .3), f.col, 1.3, rand(.8, 1.9), .07, .4, -.3); } }
  };
})();

/* ---------- ships' hulls and light-sails ---------- */
function hull(L, W, H, { sheer = .5, prow = 1, stern = .35, n = 14, k = 7, y0 = .1 } = {}) {
  const pt = (i, j, s) => { const t = i / n, z = (t - .5) * L, taper = Math.pow(Math.sin(Math.min(1, t * 1.12 + stern * .28) * PI * .5 + (t > .5 ? (t - .5) * PI * .98 : 0)), .75), b = Math.max(.012, W * .5 * (t < .5 ? lerp(stern + .35, 1, smooth(0, .4, t)) : taper * 1)), up = sheer * (Math.pow(Math.max(0, t * 2 - 1), 2.4) * prow + Math.pow(Math.max(0, 1 - t * 2), 2.2) * .7), a = j / k * PI / 2, keel = y0 + up * .55 * (t > .5 ? 1 : .5); return [s * b * Math.pow(Math.sin(a), .72), lerp(keel, y0 + H + up, 1 - Math.cos(a)), z + (t > .5 ? up * .35 * (j / k) : 0)]; };
  const P = [], V = [], rail = []; const q = (a, b, c, d, ua, ub, uc, ud) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); V.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); };
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { for (let j = 0; j < k; j++) { const a = pt(i, j, s), b = pt(i + 1, j, s), c = pt(i + 1, j + 1, s), d = pt(i, j + 1, s), u = (x, y) => [x / n * L, y / k * H * 1.3]; s > 0 ? q(a, d, c, b, u(i, j), u(i, j + 1), u(i + 1, j + 1), u(i + 1, j)) : q(a, b, c, d, u(i, j), u(i + 1, j), u(i + 1, j + 1), u(i, j + 1)); } const a = pt(i, k, s), b = pt(i + 1, k, s); rail.push(...a, ...b); const lo = v => [v[0] * .93, v[1] - H * .22, v[2]]; const A = lo(a), Bb = lo(b), O = [0, A[1], A[2]], O2 = [0, Bb[1], Bb[2]]; s > 0 ? q(O, O2, Bb, A, [0, 0], [1, 0], [1, .5], [0, .5]) : q(O, A, Bb, O2, [0, 0], [0, .5], [1, .5], [1, 0]); s > 0 ? q(A, Bb, b, a, [0, 0], [.3, 0], [.3, .2], [0, .2]) : q(A, a, b, Bb, [0, 0], [0, .2], [.3, .2], [.3, 0]); }
  for (let j = 0; j < k; j++) { const a = pt(0, j, -1), b = pt(0, j, 1), c = pt(0, j + 1, 1), d = pt(0, j + 1, -1); q(a, b, c, d, [0, 0], [.4, 0], [.4, .2], [0, .2]); P.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); g.computeVertexNormals(); g.userData = { wuv: true }; const r = segTubes(rail, .022 * Math.sqrt(W)).toNonIndexed(); r.computeVertexNormals(); return [g, r];
}
const sailGeo = (w, h, bow, tri) => { const g = new THREE.PlaneGeometry(w, h, 8, 6), a = g.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const x = a[i] / w * 2, y = a[i + 1] / h + .5; if (tri) a[i] *= 1 - y * .85; a[i + 2] = bow * (1 - x * x) * Math.sin(Math.min(1, y * .9 + .12) * PI); } return g; };
function sails(key, col, list) {
  const g = baked[key] || (baked[key] = (() => { const P = [], V = [], m = new THREE.Matrix4(); for (const [g0, x, y, z] of list()) { const q = g0.toNonIndexed(); q.applyMatrix4(m.makeTranslation(x, y, z)); P.push(...q.attributes.position.array); V.push(...q.attributes.uv.array); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); return o; })());
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uColor: { value: col }, uTrim: { value: FOE_COLS.has(col) ? C.trimFoe : C.trim }, uGlow: { value: 1 } }, vertexShader: `uniform float uTime;varying vec2 u;varying float vF;void main(){u=uv;vec3 p=position;p.z+=sin(uTime*2.6+uv.y*4.+position.x*2.)*.045;vF=.6+.4*sin(uv.x*3.14159);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float uTime,uGlow;uniform vec3 uColor,uTrim;varying vec2 u;varying float vF;void main(){vec2 e=min(u,1.-u);vec2 w=fwidth(u);float rim=1.-smoothstep(.0,.045,min(e.x,e.y));float seam=smoothstep(.02+w.x,.0,abs(fract(u.x*4.)-.5)*.25)*.25+smoothstep(.03+w.y,.0,abs(fract(u.y*3.)-.5)*.33)*.25;vec2 p=(u-vec2(.5,.52))*vec2(1.,1.15);
      float t=max(step(abs(p.x),.07)*step(abs(p.y),.2),step(abs(p.x),.13)*step(abs(p.y-.2),.035));t=max(t,step(abs(abs(p.x)-.10),.03)*step(abs(p.y-.25),.03));t=max(t,step(abs(p.x),.12)*step(abs(p.y+.2),.03));float ring=smoothstep(.02,.0,abs(length(p)-.34));float sc=smoothstep(.96,1.,sin((u.y*2.-uTime*.35)*6.283));
      vec3 c=(uColor*(.10*vF+rim*.95+seam*.5+sc*.18)+uTrim*(t*.95+ring*.8))*uGlow+vec3(.12)*(rim+t*.6)*uGlow;gl_FragColor=vec4(c,.42+rim*.4+t*.4);}` })); m.renderOrder = 3; return m;
}
