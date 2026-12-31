'use strict';
/* Lightkeep: the battlefield. Logical grid, terrain, sea, sky, walls, keeps, cannons, ships and the enemy citadel. */

const GW = 34, GH = 40, OX = -GW / 2, OZ = -GH / 2;
const SEA = 0, LAND = 1, FOE = 2;
const idx = (x, z) => z * GW + x, inGrid = (x, z) => x >= 0 && z >= 0 && x < GW && z < GH;
const wx = x => OX + x + .5, wz = z => OZ + z + .5;
const cellX = X => Math.floor(X - OX), cellZ = Z => Math.floor(Z - OZ);

const map = { type: new Uint8Array(GW * GH), wall: new Uint8Array(GW * GH), born: new Float32Array(GW * GH), block: new Uint8Array(GW * GH), burn: new Uint8Array(GW * GH), terr: new Uint8Array(GW * GH), leak: new Uint8Array(GW * GH), keeps: [], nodes: [], cannons: [] };

/* ---------- state texture ---------- */
const dataTex = new THREE.DataTexture(new Uint8Array(GW * GH * 4), GW, GH, THREE.RGBAFormat);
dataTex.magFilter = dataTex.minFilter = THREE.NearestFilter;
const terrLvl = new Float32Array(GW * GH), burnLvl = new Float32Array(GW * GH), leakLvl = new Float32Array(GW * GH);
let fillFrom = { x: 0, z: 0, t: -99 };
function updateDataTex(dt) {
  const d = dataTex.image.data, t = U.uTime.value - fillFrom.t;
  for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
    const i = idx(x, z), far = Math.hypot(x - fillFrom.x, z - fillFrom.z);
    const want = map.terr[i] ? (t * 26 > far ? 1 : terrLvl[i]) : 0;
    terrLvl[i] += (want - terrLvl[i]) * Math.min(1, dt * (want ? 9 : 5));
    burnLvl[i] += ((map.burn[i] ? 1 : 0) - burnLvl[i]) * Math.min(1, dt * 4);
    leakLvl[i] += ((map.leak[i] > 1 ? 1 : map.leak[i] * .66) - leakLvl[i]) * Math.min(1, dt * 8); // the trail, and brighter the gaps themselves
    d[i * 4] = terrLvl[i] * 255; d[i * 4 + 1] = burnLvl[i] * 255; d[i * 4 + 2] = leakLvl[i] * 255; d[i * 4 + 3] = 255;
  }
  dataTex.needsUpdate = true;
}

/* ---------- ground, sea, sky ---------- */
const groundU = { ...pickU(['uTime', 'uRip', 'uRipC', 'uRipOn', 'uCool', 'uHot', 'uConv', 'uConvC', 'uReveal', 'uSweep', 'tMirror', 'uMirrorM', 'uMirrorOn', 'uTrimH', 'uGA', 'uGF', 'uBio', 'uSeaM', 'uVor']), ...lightU(), tData: { value: dataTex }, uLeakC: { value: V3(1, .05, .03) } };
function pickU(k) { return Object.fromEntries(k.map(n => [n, U[n]])); }
U.uTrimH.value = C.trimFoe;
const landMat = new THREE.ShaderMaterial({
  uniforms: groundU,
  vertexShader: `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float uTime,uReveal,uBio;uniform vec3 uSweep,uGA,uGF,uTrimH,uLeakC;uniform sampler2D tData;varying vec3 vW;${GLSL.hash}${GLSL.grid}${GLSL.rip}${GLSL.mirror}${GLSL.conv}${GLSL.light}
  void main(){vec2 p=vW.xz,g=p-vec2(${OX}.,${OZ}.);vec2 id=floor(g),f=fract(g);vec4 d=texture2D(tData,(id+.5)/vec2(${GW}.,${GH}.));
   float foe=step(p.y,-4.);vec3 team=teamCol(p,mix(uCool,uHot,foe));
   float ln=gridL(g,.012),l4=gridL(g*.25,.006);float m=max(abs(f.x-.5),abs(f.y-.5));float inset=smoothstep(.47,.42,m);
   // flagstones: two courses per cell, worn and wet; the enemy shore is cracked basalt with fire below
   float D=length(cameraPosition-vW);vec2 b=g*vec2(2.,2.);b.x+=mod(floor(b.y),2.)*.5;vec2 bi=floor(b),bf=fract(b),bw=fwidth(g*2.)*1.1;float fd=clamp(1.5-max(bw.x,bw.y)*2.2,0.,1.),bh=hash(bi+11.);
   vec2 e=min(bf,1.-bf);float joint=max(smoothstep(.055+bw.x,.015,e.x),smoothstep(.055+bw.y,.015,e.y))*fd;float gr=vnoise(p*9.),big=vnoise(p*.55+4.);
   vec3 n=normalize(vec3((bf.x<.5?-1.:1.)*smoothstep(.14,.02,e.x)*.5*fd+(gr-.5)*.22,1.,(bf.y<.5?-1.:1.)*smoothstep(.14,.02,e.y)*.5*fd+(bh-.5)*.16));
   vec3 base=mix(uGA,uGF,foe),alb=base*(.62+.62*mix(.5,bh,fd)+.35*(gr-.5))*(.72+.5*big)*(1.-joint*.75);
   float crack=0.;if(foe>.5){float a=vnoise(p*1.3+3.),b2=vnoise(p*2.9+9.);crack=smoothstep(.05,.0,abs(a*.65+b2*.35-.5))*(.5+.5*vnoise(p*.8+uTime*.25));}
   float wet=smoothstep(.38,.72,big+gr*.18-joint*.4);
   if(uBio>2.5){n=normalize(vec3((gr-.5)*.5,1.,(vnoise(p*9.+31.)-.5)*.5));alb=base*(.72+.35*gr+.4*(big-.4));wet=0.;vec2 q=p*.46;for(int i=0;i<2;i++){vec2 ci=floor(q),o=vec2(hash(ci+1.),hash(ci+2.))*.36+.32,dd=fract(q)-o;float rr=.12+.19*hash(ci+5.),L=length(dd)/rr;if(L<1.3){float k=smoothstep(1.3,1.,L);n=normalize(n+vec3(dd.x,0.,dd.y)/rr*(L<1.?-.95:.8)*k);alb*=mix(1.,L<.92?.70:1.22,k);}q=q*2.6+7.;}}
   else if(uBio>1.5&&foe<.5){float a=vnoise(p*1.1+13.),b2=vnoise(p*2.6+5.);crack=smoothstep(.028,.0,abs(a*.65+b2*.35-.5))*smoothstep(.50,.75,vnoise(p*.33+2.))*(.5+.5*vnoise(p*.8+uTime*.25));}
   if(uSnow>.01){float sn=smoothstep(.26,.56,big+(gr-.5)*.45-joint*.12)*uSnow;alb=mix(alb,vec3(.128,.165,.232)*(.86+.28*gr),sn);n=normalize(mix(n,vec3((gr-.5)*.3,1.,(vnoise(p*7.)-.5)*.3),sn));wet*=1.-sn;}
   vec3 vv=normalize(cameraPosition-vW);float sh=shadow(vW,vec3(0.,1.,0.)),nl=max(dot(n,uMoon),0.)*sh;
   vec3 c=alb*(uMoonC*nl*1.05+vec3(.060,.092,.140)+flashes(vW,n)*1.1+vec3(.7,.85,1.)*uBolt.w*.5);c+=uMoonC*pow(max(dot(n,normalize(uMoon+vv)),0.),mix(22.,80.,wet))*mix(.05,.30,wet)*sh;
   vec3 rf=mirror(vW,(n.xz)*.018);c+=rf*mix(.16,.55,wet);c+=(foe>.5?mix(uTrimH,team,smoothstep(0.,2.5,uConv.z-distance(p,uConv.xy))):vec3(1.2,.20,.02))*crack*1.5;
   c+=team*(ln*.12+l4*.26);float h=hash(id+7.);
   float pk=step(.82,hash(vec2(id.y,3.)))*smoothstep(.03,0.,abs(f.y))*exp(-fract(g.x/34.-uTime*(.1+.12*hash(vec2(id.y,9.)))+hash(vec2(id.y,5.)))*16.);c+=team*pk*1.2;
   float ch=mod(id.x+id.y,2.);float pulse=.78+.22*sin(uTime*2.2-(g.x+g.y)*.55);
   c+=uCool*d.r*(inset*mix(.022,.085,ch)*pulse+ln*.16);c+=uCool*d.r*(1.-d.r)*4.*inset*.7;
   // burning ground: charred black with moving hazard stripes, so it reads as "no building here" and never as a harmless lava crack
    if(d.g>.01){float bn=vnoise(p*3.+uTime*.7),st=smoothstep(.50,.62,abs(fract((g.x+g.y)*1.5-uTime*.12)-.5)*2.);c*=1.-.80*d.g;c+=vec3(1.,.24,.03)*d.g*(inset*(st*.62+.05+smoothstep(.55,.85,bn)*.25)+(1.-inset)*.34);}
   c+=uLeakC*inset*(min(1.,d.b*1.52)*(.32+.3*sin(uTime*8.))+smoothstep(.72,.95,d.b)*.6);
   vec3 r=ripples(p);c+=r*(.05+ln*1.+l4*.7);
   float sw=exp(-sq((p.y-uSweep.x)*1.1))*uSweep.y+exp(-max(0.,(uSweep.x-p.y))*.5)*step(p.y,uSweep.x)*.12*uSweep.y;c+=mix(uCool,uHot,uSweep.z)*sw*(.6+ln*3.);
   float cf=convFront(p);c+=(uConvC+.25)*cf*(1.+ln*4.);
   float rv=uReveal-distance(p,vec2(0.,10.));c*=smoothstep(0.,2.,rv);c+=team*exp(-rv*rv*.6)*(.5+ln*3.);
   gl_FragColor=vec4(haze(c,vW),1.);}`
});
const seaMat = new THREE.ShaderMaterial({
  uniforms: groundU,
  vertexShader: `uniform float uTime;uniform vec4 uVor;uniform vec3 uSeaM;varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);float k=(1.-smoothstep(30.,60.,length(w.xz)))*(1.-max(uSeaM.x,uSeaM.z)*.85);w.y+=(sin(w.x*.55+uTime*.9)*.09+sin(w.z*.8-uTime*1.2+w.x*.2)*.08)*k;float vd=length(w.xz-uVor.xy)/uVor.z;w.y-=uVor.w*1.7*exp(-vd*vd*3.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float uTime,uReveal;uniform vec3 uSweep,uSeaM;uniform vec4 uVor;varying vec3 vW;${GLSL.hash}${GLSL.grid}${GLSL.rip}${GLSL.mirror}${GLSL.conv}${GLSL.light}
  void main(){vec2 p=vW.xz;float D=length(cameraPosition-vW);vec3 V=normalize(cameraPosition-vW);
   float a=vnoise(p*.9+vec2(uTime*.5,uTime*.2)),b=vnoise(p*1.7-vec2(uTime*.35,-uTime*.45));vec2 nm=vec2(a-.5,b-.5);
   vec3 team=teamCol(p,mix(uCool,uHot,smoothstep(2.,-13.,p.y)));
   vec3 c=vec3(.001,.004,.008);float fr=pow(1.-max(V.y,0.),3.);
   c+=mirror(vW,nm*.022*clamp(20./D,.15,1.))*(.30+.5*fr);
   vec2 q=p+nm*.35;float ln=gridL(q*.5,.008);c+=team*ln*.10*(1.-smoothstep(60.,130.,D));
   float row=floor(p.y*1.5);float sp=.25+.5*hash(vec2(row,2.));float pk=exp(-fract(p.x*.035*(hash(vec2(row,8.))>.5?1.:-1.)-uTime*sp*.22+hash(vec2(row,4.)))*22.)*smoothstep(.12,0.,abs(fract(p.y*1.5)-.5))*step(.52,hash(vec2(row,1.)));c+=team*pk*.75*(1.-smoothstep(40.,90.,D));
   vec3 n=normalize(vec3(nm.x*.9,1.,nm.y*.9)+vec3(vnoise(p*5.+uTime)-.5,0.,vnoise(p*5.3-uTime*1.1)-.5)*.35*clamp(30./D,0.,1.));vec3 H=normalize(uMoon+V);float gt=pow(max(dot(n,H),0.),260.);c+=uMoonC*gt*smoothstep(.45,.8,vnoise(p*7.-uTime*.6))*.55;c+=vec3(.006,.015,.026)*(.4+a)*(.25+fr);c+=flashes(vW,n)*vec3(.04,.05,.07);c+=vec3(.7,.85,1.)*uBolt.w*fr*.35;float cr=0.;
   if(uSeaM.x+uSeaM.y>.01){float r1=abs(vnoise(p*.55+uSeaM.y*uTime*.04)-.5),r2=abs(vnoise(p*1.45+4.-uSeaM.y*uTime*.07)-.5),ck=smoothstep(.045,.0,r1)+.55*smoothstep(.032,.0,r2),pl=vnoise(p*2.1+9.);
    if(uSeaM.x>.01){float fl=smoothstep(.34,.52,vnoise(p*.21+2.)+.12*pl);vec3 ic=vec3(.038,.064,.100)*(.55+.7*pl)*(.55+uMoonC*.75)+c*.55;c=mix(c,ic,uSeaM.x*fl*.85);c+=mix(team,vec3(.5,.8,1.),.5)*ck*.17*fl*uSeaM.x;}
    if(uSeaM.y>.01){float nr=smoothstep(34.,5.,distance(p,uVor.xy));c=mix(c,vec3(.014,.009,.008)*(.6+pl),.72*uSeaM.y);c+=vec3(1.25,.20,.015)*(ck*(.05+.55*nr*nr)+smoothstep(.66,.92,vnoise(p*.9+uTime*.12))*nr*nr*.22)*uSeaM.y;}}
   if(uSeaM.z>.01){vec2 sq=p*1.15;float sr=hash(floor(sq));c*=1.-uSeaM.z*.45;c+=vec3(.6,.8,1.)*step(.955,sr)*smoothstep(.16,.0,length(fract(sq)-.5))*(.4+.6*sin(uTime*(1.+sr)+sr*300.))*uSeaM.z*.55;}
   if(uVor.w>.01){vec2 v=p-uVor.xy;float vd=length(v)/uVor.z,an=atan(v.y,v.x),lg=log(vd+.06),k=smoothstep(1.4,.2,vd)*uVor.w;float a1=max(sin(an*3.+lg*7.+uTime*3.1),0.),a2=max(sin(an*7.+lg*11.+uTime*4.4+a*2.),0.);c*=1.-k*.55;c+=mix(team,vec3(.55,.80,1.),.55)*(pow(a1,9.)*.42+pow(a2,16.)*.20)*k*smoothstep(.0,.22,vd);c*=1.-.8*uVor.w*smoothstep(.20,.03,vd);}
   vec3 r=ripples(p);c+=r*(.03+ln*1.1);
   float sw=exp(-sq((p.y-uSweep.x)*1.1))*uSweep.y;c+=mix(uCool,uHot,uSweep.z)*sw*(.3+ln*3.);
   c+=(uConvC+.2)*convFront(p)*(.5+ln*4.);
   float rv=uReveal-distance(p,vec2(0.,10.));c*=mix(.25,1.,smoothstep(0.,2.,rv));if(D>27.){float mist=vnoise(p*.05+vec2(uTime*.03,0.))*vnoise(p*.13-vec2(uTime*.05,0.));c+=mix(uFogC*2.7,uFogH*2.4,smoothstep(5.,-40.,p.y))*mist*smoothstep(26.,80.,D)*1.1;}
   gl_FragColor=vec4(haze(c,vW),1.);}`
});
const sea = (() => { const g = new THREE.PlaneGeometry(420, 420, 210, 210); g.rotateX(-PI / 2); const m = new THREE.Mesh(g, seaMat); m.position.y = -.55; m.frustumCulled = false; scene.add(m); Post.hideInMirror.push(m); return m; })();
const skyU = { uCheap: U.uCheap, uFlat: U.uFlat, uTime: U.uTime, uBolt: U.uBolt, uMoonD: { value: V3(.36, .205, -.90).normalize() }, uCool: U.uCool, uHot: U.uHot, uWin: { value: 0 }, uConvC: U.uConvC, uSkyM: { value: new THREE.Vector4(1, 0, 0, 1) }, uSkyC: { value: rgb(1, 1, 1) }, uMoonR: { value: .105 }, uMoonT: { value: rgb(.72, .90, 1) } };
const sky = (() => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: `varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}`,
    fragmentShader: `uniform float uTime,uWin,uCheap,uFlat,uMoonR;uniform vec4 uSkyM;uniform vec3 uCool,uHot,uConvC,uMoonD,uSkyC,uMoonT;uniform vec4 uBolt;varying vec3 vD;${GLSL.hash}
     float fbm(vec2 p){float a=.58,s=0.;for(int i=0;i<3;i++){s+=a*vnoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.;a*=.5;}return s;}
     void main(){vec3 d=normalize(vD);float h=max(d.y,0.);float foe=smoothstep(.35,-.75,d.z);vec3 t=mix(uCool*vec3(.55,.62,.85),mix(uHot,uConvC,uWin),foe);
      vec3 c=mix(vec3(.006,.012,.024),vec3(.002,.005,.013),smoothstep(0.,.6,h));c+=t*(exp(-h*11.)*.20+exp(-h*3.)*.045);float az=atan(d.x,-d.z);
      vec2 s=vec2(az*60.,d.y*70.);vec2 id=floor(s);float r=hash(id);vec2 f=fract(s)-.5;c+=vec3(.6,.85,1.)*step(.968,r)*smoothstep(.16,0.,length(f))*(.45+.55*sin(uTime*(.5+r)+r*400.))*smoothstep(.03,.25,h)*.8*uSkyM.w;
      if(uSkyM.y>.01){float y=h-(.13+.06*sin(az*2.3+uTime*.12)+.035*sin(az*5.1-uTime*.21));float au=smoothstep(-.012,.02,y)*exp(-max(y,0.)*7.5)*(.30+.70*vnoise(vec2(az*24.+uTime*.35,uTime*.2)))*(.25+.75*vnoise(vec2(az*3.-uTime*.06,3.)));c+=mix(vec3(.04,.85,.45),uCool,smoothstep(.0,.24,y))*au*uSkyM.y*.62;}
      float md=max(dot(d,uMoonD),0.),mr=length(cross(d,uMoonD))/uMoonR;if(md>.5&&mr<1.){vec3 X=normalize(cross(vec3(0.,1.,0.),uMoonD)),Y=cross(uMoonD,X);vec2 m=vec2(dot(d,X),dot(d,Y))/uMoonR;float z=sqrt(max(0.,1.-dot(m,m)));vec2 ll=vec2(atan(m.x,z),asin(clamp(m.y,-1.,1.)));float cr=vnoise(ll*3.+3.)*.6+vnoise(ll*8.)*.3+vnoise(ll*19.)*.15;vec2 g=abs(fract(ll*vec2(3.2,3.2))-.5);float gl=smoothstep(.035,.0,min(g.x,g.y));vec3 mc=uMoonT*(.35+.75*z)*(.45+.75*cr)*.85+uCool*gl*.24;if(uSkyM.z>.5){float bd=vnoise(vec2(m.x*.6,(m.y*.94-m.x*.34)*7.+vnoise(m*3.)*.8));mc=mix(uMoonT*.55,mix(uCool,vec3(.8,.9,1.),.5),bd)*(.06+1.0*smoothstep(-.25,.75,dot(vec3(m,z),normalize(vec3(-.55,.45,.5)))));}c=mix(c,mc,smoothstep(1.,.975,mr)*(1.-uCheap*.65));}
      if(uSkyM.z>.5&&md>.5){vec3 X=normalize(cross(vec3(0.,1.,0.),uMoonD)),Y=cross(uMoonD,X);vec2 m=vec2(dot(d,X),dot(d,Y))/uMoonR;vec2 rq=vec2(m.x*.94+m.y*.34,(m.y*.94-m.x*.34)*3.6);float rl=length(rq);float band=smoothstep(1.32,1.40,rl)*smoothstep(2.25,2.12,rl)*(.45+.55*vnoise(vec2(rl*22.,1.)))*step(.06,abs(rl-1.82));if(mr>1.||rq.y<0.)c=mix(c,mix(uMoonT,uCool,.45)*.75,band*.72);}
      c+=vec3(.5,.75,1.)*(pow(md,90.)*.24+pow(md,10.)*.075);
      if(uCheap+uFlat>.5){gl_FragColor=vec4(c+t*.02,1.);return;}
      vec2 q=d.xz/(h+.20)*1.05;float a=fbm(q+vec2(uTime*.010,0.)),b=fbm(q*1.8+a*1.7-vec2(uTime*.016,uTime*.006));float den=a*.5+b*.66,cl=smoothstep(.44,.80,den)*smoothstep(.0,.09,h)*uSkyM.x;
      float b2=fbm(q*1.8+a*1.7-vec2(uTime*.016,uTime*.006)+uMoonD.xz*.22);float lit=clamp((b-b2)*3.2+.30,0.,1.);
      vec3 cc=vec3(.009,.015,.026)+vec3(.13,.19,.27)*lit*(.22+pow(md,5.)*1.5)+t*(.05+.16*lit)*exp(-h*3.4);float bo=pow(max(dot(d,normalize(uBolt.xyz+1e-4)),0.),9.);cc+=vec3(.6,.75,1.)*uBolt.w*(bo*2.6*(.3+den)+.07);c=mix(c,cc*uSkyC,cl*.90);c+=vec3(.6,.8,1.)*uBolt.w*bo*.22;
      gl_FragColor=vec4(c,1.);}`  })); m.frustumCulled = false; m.renderOrder = -10; scene.add(m); return m;
})();
/* ---------- map generation ---------- */
const layouts = [
  { keeps: [[6, 31], [16, 33], [26, 31]], nodes: [[11, 27], [22, 27], [31, 36]], seed: 1.3 },
  { keeps: [[6, 33], [16, 32], [26, 33]], nodes: [[4, 28], [29, 28], [21, 26]], seed: 4.1 },
  { keeps: [[7, 30], [15, 34], [26, 32]], nodes: [[14, 27], [2, 36], [24, 26]], seed: 7.7 }
];
let landMesh, coastMesh, coastU;
// The original coastline, used by any theatre that doesn't bring its own.
function strait(x, z, s) {
  const front = 25 + Math.round(1.1 * Math.sin(x * .55 + s) + .8 * Math.sin(x * .21 + s * 3)), foeEdge = 8 + Math.round(1.2 * Math.sin(x * .4 + s * 2) + .7 * Math.sin(x * .9 + s)), side = Math.min(x, GW - 1 - x), cut = side < 1 ? 99 : side < 3 ? 3 - side : 0;
  if (z >= front + (side < 4 ? 4 - side : 0) && z < GH - cut) return LAND; if (z <= foeEdge - (side < 5 ? (5 - side) * 1.2 : 0) && side > 1 && z >= (side < 6 ? 5 - side : 0)) return FOE; return SEA;
}
// Terrain, keeps and shrines for one sector of a theatre. Even sectors are mirrored, so a map never plays the same twice in a row.
function chart(T, sector) {
  const L = T.layouts[(sector - 1) % T.layouts.length], flip = T.layouts.length < 3 && sector % 2 === 0, type = new Uint8Array(GW * GH), f = T.land || strait; for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) type[idx(x, z)] = f(flip ? GW - 1 - x : x, z, L.seed + (sector > 3 ? sector : 0));
  const keeps = L.keeps.map(([x, z]) => [flip ? GW - 2 - x : x, z]), nodes = L.nodes.map(([x, z]) => [flip ? GW - 1 - x : x, z]); for (const [x, z] of keeps) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) type[idx(x + a, z + b)] = LAND; for (const [x, z] of nodes) type[idx(x, z)] = LAND;
  for (const [X, Z] of [...(T.spots || SPOTS), [0, -15.6]]) for (let z = 0; z < GH / 2; z++) for (let x = 0; x < GW; x++) if (Math.hypot(wx(x) - X, wz(z) - Z) < 1.75) type[idx(x, z)] = FOE; // pylons always stand on rock
  return { type, keeps, nodes, flip };
}
function buildMap(T, sector) {
  const L = chart(T, sector); for (const a of [map.wall, map.block, map.burn, map.terr, map.leak]) a.fill(0); map.type.set(L.type);
  const P = [], N = [], seg = [], sk = [], rk = [[], []];
  const quad = (x, z) => { const a = OX + x, b = OZ + z; P.push(a, 0, b, a, 0, b + 1, a + 1, 0, b + 1, a, 0, b, a + 1, 0, b + 1, a + 1, 0, b); for (let i = 0; i < 6; i++) N.push(0, 1, 0); };
  for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
    if (!map.type[idx(x, z)]) continue; quad(x, z); const a = OX + x, b = OZ + z, off = (i, j) => !inGrid(i, j) || !map.type[idx(i, j)];
    const add = (x1, z1, x2, z2) => { const nx = z1 - z2, nz = x2 - x1, side = z1 < -4 ? 1 : 0; for (let q = 0; q < 2; q++) { const k = .24 + Math.random() * .26 + (Math.random() < .12 ? .3 : 0), u = Math.random(); rk[side].push([lerp(x1, x2, u) + nx * (.12 + k * .4), -.42 + Math.random() * .18, lerp(z1, z2, u) + nz * (.12 + k * .4), k]); } seg.push(x1, 0, z1, x2, 0, z2); seg.push(x1, -.42, z1, x2, -.42, z2); sk.push(x1, 0, z1, x2, 0, z2, x2, -1, z2, x1, 0, z1, x2, -1, z2, x1, -1, z1); };
    if (off(x - 1, z)) add(a, b, a, b + 1); if (off(x + 1, z)) add(a + 1, b + 1, a + 1, b); if (off(x, z - 1)) add(a + 1, b, a, b); if (off(x, z + 1)) add(a, b + 1, a + 1, b + 1);
  }
    if (landMesh) { landMesh.geometry.dispose(); coastMesh.geometry.dispose(); coastMesh.userData.skirt.geometry.dispose(); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  const rocks = rk.map(L => { for (let q = 0; q < 14; q++) { const s = L === rk[0] ? 1 : -1, x = (Math.random() < .5 ? -1 : 1) * rand(20, 26), z = s > 0 ? rand(1, 22) : rand(-24, -11); for (let w = 0; w < 4; w++) L.push([x + rand(-.9, .9), -.5 + (w ? 0 : .3), z + rand(-.9, .9), rand(.35, .8) * (w ? 1 : 1.5)]); } const parts = L.map(([x, y, z, k]) => { const g = new THREE.IcosahedronGeometry(k, k > .66 ? 1 : 0), a = g.attributes.position.array, sd = Math.random() * 99, sx = rand(.8, 1.4), sy = rand(.7, 1.5); for (let i = 0; i < a.length; i += 3) { const f = 1 + .34 * Math.sin(a[i] / k * 3.1 + sd) * Math.cos(a[i + 2] / k * 2.7 + sd * 2) + .16 * Math.sin(a[i + 1] / k * 6 + sd); a[i] *= f * sx; a[i + 1] *= f * sy; a[i + 2] *= f; } g.computeVertexNormals(); g.userData = {}; return [g, 9, [x, y, z], [0, Math.random() * 6, 0], { p: 1 }]; }); return bakeParts(parts); });
  const cg = segTubes(seg, .022), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sk, 3));
  if (!landMesh) {
    landMesh = new THREE.Mesh(lg, landMat); landMesh.frustumCulled = false; scene.add(landMesh);
    const cm = new THREE.ShaderMaterial({
      uniforms: groundU, side: THREE.DoubleSide, vertexShader: `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform float uTime,uReveal;varying vec3 vW;${GLSL.rip}${GLSL.conv}void main(){vec3 t=teamCol(vW.xz,mix(uCool,uHot,step(vW.z,-4.)));float k=vW.y>-.2?1.:.35;float rv=uReveal-distance(vW.xz,vec2(0.,10.));vec3 c=t*k*(1.1+.5*sin(vW.x*.5+vW.z*.5-uTime*2.5))+vec3(.12)*k+ripples(vW.xz)*2.;gl_FragColor=vec4(c*smoothstep(0.,2.,rv)+(uConvC+.4)*convFront(vW.xz)*3.,1.);}`
    });
    coastMesh = new THREE.Mesh(cg, cm); const skirt = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x010509, side: THREE.DoubleSide })); coastMesh.add(skirt); coastMesh.userData.skirt = skirt; scene.add(coastMesh); Post.hideInMirror.push(landMesh, coastMesh);
  } else { landMesh.geometry = lg; coastMesh.geometry = cg; coastMesh.userData.skirt.geometry = sg; }
  if (!buildMap.rocks) { buildMap.rocks = [bodyMat(C.cool, rgb(.11, .135, .18)), bodyMat(C.hot, rgb(.12, .085, .078))].map(m => { const o = new THREE.Mesh(rocks[0], m); o.frustumCulled = false; o.layers.enable(1); scene.add(o); Post.liteHide.push(o); return o; }); } buildMap.rocks.forEach((o, i) => { if (o.geometry !== rocks[i]) { if (o.used) o.geometry.dispose(); o.geometry = rocks[i]; } o.used = true; });
  map.keeps.forEach(k => { dropModel(k.model); dropModel(k.beam); }); map.nodes.forEach(n => dropModel(n.model)); map.cannons.forEach(c => dropModel(c.model));
  map.cannons = [];
  map.keeps = L.keeps.map(([x, z], i) => { const k = makeKeep(x, z, i); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { map.block[idx(x + a, z + b)] = 1; } return k; });
  map.nodes = L.nodes.map(([x, z]) => { map.block[idx(x, z)] = 2; return makeNode(x, z); });
  updateWalls();
}

/* ---------- territory ---------- */
// A keep is sealed when a 4-way flood from the map edge cannot reach it. Diagonal wall joints hold.
function computeTerritory() {
  const N = GW * GH, out = new Uint8Array(N), q = []; const open = i => map.type[i] !== LAND;
  for (let i = 0; i < N; i++) if (open(i)) { out[i] = 1; q.push(i); }
  const nb = (i, f) => { const x = i % GW, z = (i / GW) | 0; if (x > 0) f(i - 1); if (x < GW - 1) f(i + 1); if (z > 0) f(i - GW); if (z < GH - 1) f(i + GW); };
  for (let z = 0; z < GH; z++) for (const x of [0, GW - 1]) { const i = idx(x, z); if (!out[i] && !map.wall[i]) { out[i] = 1; q.push(i); } } for (let x = 0; x < GW; x++) { const i = idx(x, GH - 1); if (!out[i] && !map.wall[i]) { out[i] = 1; q.push(i); } }
  for (let h = 0; h < q.length; h++) nb(q[h], j => { if (!out[j] && !map.wall[j] && map.type[j] === LAND) { out[j] = 1; q.push(j); } });
  map.terr.fill(0); let cells = 0, sealed = 0;
  for (const k of map.keeps) {
    const s = idx(k.x, k.z), was = k.sealed; k.sealed = !out[s]; if (k.sealed) sealed++; if (k.sealed !== was) k.changed = true;
    if (k.sealed && !map.terr[s]) { const f = [s]; map.terr[s] = 1; for (let h = 0; h < f.length; h++) { cells++; nb(f[h], j => { if (!map.terr[j] && !out[j] && !map.wall[j]) { map.terr[j] = 1; f.push(j); } }); } }
  }
  for (const n of map.nodes) n.on = !!map.terr[idx(n.x, n.z)];
  for (const c of map.cannons) c.active = !!map.terr[idx(c.x, c.z)] && !!map.terr[idx(c.x + 1, c.z + 1)];
  return { cells, sealed };
}
// Shortest escape route from a keep to open sea or off the map: this is what the trail shows.
function computeLeak(keep) {
  map.leak.fill(0); if (!keep || keep.sealed) return 0; const s = idx(keep.x, keep.z), prev = new Int32Array(GW * GH).fill(-1), q = [s]; prev[s] = s;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % GW, z = (i / GW) | 0; const sea = map.type[i] !== LAND; if (sea || x === 0 || x === GW - 1 || z === GH - 1) { let c = sea ? prev[i] : i, n = 0; while (c !== s) { if (map.block[c] !== 1) { map.leak[c] = 1; n++; } c = prev[c]; } return n; }
    for (const [a, b] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) { const j = idx(x + a, z + b); if (inGrid(x + a, z + b) && prev[j] < 0 && !map.wall[j]) { prev[j] = i; q.push(j); } }
  } return 0;
}

const shieldMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uTime: U.uTime, uColor: { value: C.hot }, uTrim: { value: C.trimFoe }, uA: { value: 1 }, uBreak: { value: 0 }, uH: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -99)) } },
  vertexShader: `varying vec3 vL,vN,vV;void main(){vL=position;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float uTime,uA,uBreak;uniform vec3 uColor,uTrim;uniform vec4 uH[4];varying vec3 vL,vN,vV;${GLSL.hash}
   float hex(vec2 p,out vec2 id){vec2 s=vec2(1.,1.732);vec2 a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;id=p-g;g=abs(g);return max(dot(g,normalize(s)),g.x);}
   void main(){vec3 d=normalize(vL);vec2 id;float h=hex(vec2(atan(d.x,d.z)*4.775,asin(clamp(d.y,-1.,1.))*5.5),id);float e=smoothstep(.43,.5,h);float f=pow(1.-abs(dot(vN,vV)),2.);
    float r=hash(id+3.);if(uBreak>0.&&r<uBreak*1.3)discard;float a=e*.16+f*.4+.012;a+=smoothstep(.05,0.,abs(fract(d.y*1.5-uTime*.13)-.5))*.10;
    for(int i=0;i<4;i++){float t=uTime-uH[i].w;if(t>=0.&&t<1.2){float q=distance(d,uH[i].xyz);a+=(exp(-sq((q-t*1.1)*8.))*.9+exp(-q*q*22.)*1.6)*(1.-t/1.2)*(.4+e);}}
    vec3 hc=mix(uColor,uTrim,step(.72,r)*smoothstep(.30,.46,h));a+=step(.72,r)*smoothstep(.36,.46,h)*.10;gl_FragColor=vec4((hc+.03)*a*.72*uA*(1.+uBreak*4.),1.);}`
});
// Power feed from a pylon to the shield.
function makeLink(a, b) {
  const c = new THREE.QuadraticBezierCurve3(V3(a.x, 5.5, a.z), V3((a.x + b.x) / 2, 8.5, (a.z + b.z) / 2), V3(b.x, 5.6, b.z));
  const m = new THREE.Mesh(new THREE.TubeGeometry(c, 40, .07, 5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uColor: { value: C.hot } }, vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `uniform float uTime;uniform vec3 uColor;varying vec2 u;void main(){float d=pow(fract(u.x*5.-uTime*1.6),3.);gl_FragColor=vec4(uColor*(.35+d*2.6)+vec3(d*.3),1.);}` })); m.userData.own = true; scene.add(m); return m;
}
const shellGeo = new THREE.IcosahedronGeometry(.17, 0), shellMats = { me: new THREE.MeshBasicMaterial({ color: rgb(1.6, 4, 5) }), foe: new THREE.MeshBasicMaterial({ color: rgb(6, 1.8, .4) }), fire: new THREE.MeshBasicMaterial({ color: rgb(6, .5, 1.4) }) };

/* ---------- placement ghost ---------- */
const ghost = (() => {
  const g = new THREE.Group(), cells = []; const col = C.ice.clone();
  for (let i = 0; i < 6; i++) { const b = box(.94, .82, .94); b.translate(0, .41, 0); const m = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending })), e = new THREE.Mesh(edgeTubes(b, .035), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthTest: false })); e.renderOrder = 7; const c = new THREE.Group(); c.add(m, e); c.m = m.material; c.e = e.material; cells.push(c); g.add(c); }
  g.visible = false; scene.add(g); Post.hideInMirror.push(g); return { g, cells };
})();
const reticle = (() => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uC: { value: C.ice.clone() }, uL: { value: 1 }, uReady: { value: 1 } },
    vertexShader: `varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uTime,uL,uReady;uniform vec3 uC;varying vec2 p;void main(){float d=length(p),a=atan(p.y,p.x);float w=fwidth(d)*1.3;float r=smoothstep(.022+w,.022,abs(d-.62))*step(.3,abs(sin(a*2.+uTime*.8)));float o=smoothstep(.012+w,.012,abs(d-.84))*step(.55,abs(sin(a*2.-uTime*1.4)));float t=smoothstep(.016+w,.016,min(abs(p.x),abs(p.y)))*step(.36,d)*step(d,.98);float c=smoothstep(.05+w,.05,d);float pr=step((a+3.14159)/6.28318,uReady)*smoothstep(.02+w,.02,abs(d-.48));gl_FragColor=vec4(uC*(r*1.5+o+t*1.3+c*2.+pr*.9)*uL,1.);}`
  })); m.rotation.x = -PI / 2; m.position.y = .15; m.renderOrder = 8; m.visible = false; scene.add(m); Post.hideInMirror.push(m); m.u = m.material.uniforms; return m;
})();
