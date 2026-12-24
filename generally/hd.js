/* Modern picture of a track. The original paints the scenery once, triangle by triangle; the same triangles are lit anew here:
   sun with soft shadows, sky light, real surfaces. Shape, position and camera stay exactly the same, so the cars fit on it. */
(root => {
const HEAD = "#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp usampler2D;precision highp sampler2DShadow;\n";
const NOISE = `
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s/.9375;}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}`;
const VS = `
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec4 c;layout(location=3) in vec4 m;
uniform vec3 cam,fwd,rgt,dwn;uniform vec2 prj;uniform mat4 sun,top;uniform int mode;out vec3 P,N;flat out vec4 C;flat out vec4 K;out vec4 S;
void main(){P=p;N=n;C=c;K=m;S=sun*vec4(p,1);if(mode==1){gl_Position=S;return;}if(mode==2){gl_Position=top*vec4(p,1);return;}
vec3 r=p-cam;float w=dot(r,fwd),x=dot(r,rgt),y=dot(r,dwn);gl_Position=vec4(2.*x,w*(1.-prj.x*prj.y)-2.*y*prj.y,w*1.002-2.*w/(w+(c.a<1.||m.x>0.?.05:0.)),w);}`;
// prj.x = height/width factor of the original's camera, prj.y = width/height of the picture
const FS = `
in vec3 P,N;flat in vec4 C;flat in vec4 K;in vec4 S;layout(location=0) out vec4 o;
uniform sampler2D hgt,top_,lut;uniform usampler2D land;uniform sampler2DShadow shd;uniform vec3 cam,sunD;uniform float world,cell,water,topH;uniform float px;
${NOISE}
float hAt(vec2 q){vec2 g=clamp(q/cell,vec2(0),vec2(62.999));ivec2 i=ivec2(g);vec2 f=g-vec2(i);
 float a=texelFetch(hgt,i,0).r,b=texelFetch(hgt,i+ivec2(1,0),0).r,c=texelFetch(hgt,i+ivec2(0,1),0).r,d=texelFetch(hgt,i+ivec2(1,1),0).r;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y)*255.*.05;}
vec3 hN(vec2 q){float e=cell*.75;return normalize(vec3(hAt(q-vec2(e,0))-hAt(q+vec2(e,0)),2.*e,hAt(q-vec2(0,e))-hAt(q+vec2(0,e))));}
float shadow(vec3 n){vec3 q=S.xyz*.5+.5;q.z-=.0009+.0016*(1.-max(0.,dot(n,sunD)));float s=0.;vec2 t=1./vec2(textureSize(shd,0));float a=h1(gl_FragCoord.xy)*6.283;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
 for(int i=0;i<24;i++){float r=sqrt((float(i)+.5)/24.),b=float(i)*2.39996;s+=texture(shd,vec3(q.xy+R*vec2(cos(b),sin(b))*r*t*3.2,q.z));}return s/24.;}
// how much of the sky is hidden by what stands around, taken from a view from above
float ao(vec3 p,vec3 n){float s=0.;float a=h1(gl_FragCoord.yx+3.)*6.283;for(int i=0;i<20;i++){float r=.25+3.4*sqrt((float(i)+.5)/20.)*sqrt((float(i)+.5)/20.),b=a+float(i)*2.39996;vec2 d=vec2(cos(b),sin(b))*r,u=(p.xz+d)/world;if(any(lessThan(u,vec2(-.02)))||any(greaterThan(u,vec2(1.02))))continue;
 float h=(1.-texture(top_,(u*.92+.04)).r)*topH-10.;float e=h-p.y-.06;s+=clamp(e/(r+e*.6+.2),0.,1.);}return 1.-.85*s/20.;}
int cls(int c){return c<8?0:c<12?1:c<16?2:c<20?3:c<24?4:c<28?5:c<40?6:7;}
vec3 ground(vec2 q,out vec4 mt,out vec3 bump){
 vec2 g=q/world*512.;ivec2 b=ivec2(floor(g));float w[8],v[8];vec3 col[8];for(int i=0;i<8;i++){w[i]=v[i]=0.;col[i]=vec3(0);}
 // edges wander a little, as real grass does
 vec2 j=(vec2(vn(q*3.1),vn(q*3.1+40.))-.5)*.5;vec2 gg=g+j;
 for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){ivec2 t=b+ivec2(x,y);vec2 d=vec2(t)+.5-gg;ivec2 u=clamp(t,ivec2(0),ivec2(511));int c=int(texelFetch(land,u,0).r);int k=cls(c);if(k==6)d=vec2(t)+.5-g;float D=dot(d,d),a=exp(-D/(k==6?2.3:1.5)),a2=exp(-D/(k==6?1.2:.62))+1e-5;vec3 e=lin(texelFetch(lut,ivec2(c,0),0).rgb);if(k==6)a*=1.35;w[k]+=a;v[k]+=a2;col[k]+=a2*e;}
 float s=0.;for(int i=0;i<8;i++){if(v[i]>0.)col[i]/=v[i];w[i]=pow(w[i],i==6?7.:6.);s+=w[i];}
 float f1=fb(q*.22),f2=vn(q*1.3),f3=vn(q*9.),f4=h1(floor(q*26.));float hard=0.,grass=0.;vec3 c=vec3(0);
 for(int i=0;i<8;i++){float a=w[i]/s;if(a<.004)continue;vec3 e=col[i];
  if(i==0){vec3 md=vec3(.165);e=max(vec3(.012),md+(e-vec3(.25))*1.55);float cr=abs(vn(q*.55+vec2(9.))-.5);e*=.72+.40*f1+.14*(f2-.5)+.20*(f4-.5)+.14*(f3-.5);e*=1.-.22*smoothstep(.012,.0,cr)*smoothstep(.45,.7,f1);e*=vec3(.93,.97,1.04);hard+=a;}
  else if(i==1){float bl=vn(vec2(q.x*7.+vn(q*3.)*3.,q.y*17.)),tf=fb(q*1.7+20.);e=mix(vec3(dot(e,vec3(.3,.6,.1))),e,.86)*vec3(1.,.86,.8);e*=.30+.42*f1+.62*tf*bl+.14*(f4-.5);e=mix(e,e*vec3(1.22,1.08,.62),smoothstep(.55,.85,fb(q*.35+60.))*.55);grass+=a;}
  else if(i==2){e*=.70+.40*f1+.30*(f3-.5)+.24*(f4-.5);float st=smoothstep(.80,.9,vn(q*4.3));e=mix(e,e*1.35,st*.4);}
  else if(i==3||i==4){float rp=sin(q.x*2.2+q.y*3.4+6.*vn(q*.45));e*=.82+.24*f1+.05*rp+.12*(f4-.5)+.10*(f3-.5);}
  else if(i==5){e*=.93+.12*f1;e+=.10*step(.985,f4);}
  else if(i==6){float wr=smoothstep(.62,.9,fb(q*2.3+5.));e*=.94-.30*wr-.08*f4;}
  else {float st=vn(q*7.5);e=mix(e,vec3(.30,.285,.26),.55)*(.62+.42*st+.30*f1+.16*(f4-.5));}
  c+=a*e;}
 mt=vec4(hard,grass,(w[5])/s,w[6]/s);float e=.05,am=grass*.55+(1.-hard-grass)*.28;bump=vec3(vn(q*8.)-vn(q*8.+vec2(.5,0)),0,vn(q*8.)-vn(q*8.+vec2(0,.5)))*am;return c;}
vec3 sky(vec3 d){float t=clamp(d.y,0.,1.);return mix(vec3(.62,.78,.95),vec3(.16,.38,.78),pow(t,.6));}
vec3 tone(vec3 c){c*=1.02;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));return clamp(mix(vec3(l),c,1.10),0.,1.);}
void main(){int kind=int(K.x*255.+.5);vec3 V=normalize(cam-P),n=normalize(N),c;float rough=1.,spec=0.,alpha=1.,trans=0.;vec3 sunC=vec3(1.,.92,.78)*2.45,skyC=vec3(.55,.72,1.)*.62,bnc=vec3(.40,.34,.26)*.55;
 if(kind==2){ // water
  float ins=float(all(greaterThan(P.xz,vec2(0)))&&all(lessThan(P.xz,vec2(world))));float dep=ins>.5?water-hAt(P.xz):9.;if(dep<.03)discard;vec2 q=P.xz;
  float shore=0.;if(ins<.5){vec2 e=max(max(-q,q-world),0.);shore=exp(-length(e)*.55);}else shore=smoothstep(.55,.0,dep);
  vec2 w=vec2(fb(q*.33)-fb(q*.33+vec2(.35,0)),fb(q*.33+9.)-fb(q*.33+vec2(9.,9.35)))*1.1+vec2(vn(q*2.1)-vn(q*2.1+vec2(.4,0)),vn(q*2.1+5.)-vn(q*2.1+vec2(5.,5.4)))*.32;
  n=normalize(vec3(w.x,1.,w.y));vec3 R=reflect(-V,n);float F=.03+.97*pow(1.-max(0.,dot(n,V)),5.);vec3 deep=mix(vec3(.006,.105,.20),vec3(.012,.165,.27),fb(q*.035+3.)),shal=vec3(.05,.36,.38);
  c=mix(deep,shal,exp(-max(dep,0.)*1.1)*.8+shore*.45*(1.-ins));float sh=shadow(vec3(0,1,0));c*=.55+.75*sh;c=mix(c,sky(R),F);c+=pow(max(0.,dot(R,sunD)),220.)*2.2*sh;
  float fo=smoothstep(.52,.75,shore*.75+.45*fb(q*1.1)*shore+.12*vn(q*5.)*shore);c=mix(c,vec3(.80,.90,.94)*(.45+.6*sh),fo*.75);
  alpha=ins>.5?clamp(.35+dep*1.4,0.,1.)*smoothstep(-.02,.06,dep):1.;fo*=smoothstep(.03,.14,dep);alpha=max(alpha,fo);o=vec4(tone(c),alpha);return;}
 if(kind==0){vec4 mt;vec3 bp;c=ground(P.xz,mt,bp);n=normalize(hN(P.xz)+bp);spec=mt.x*.10+mt.w*.12+mt.z*.25;if(P.y<water+.35){float wet=smoothstep(.35,.0,P.y-water);c*=1.-.45*wet;}trans=mt.y*.10;}
 else {c=lin(C.rgb);float t=K.y;vec2 uv=abs(n.y)>.6?P.xz:vec2(dot(P.xz,normalize(vec2(-n.z,n.x)+1e-5)),P.y);
  if(kind==1){float st=fb(uv*vec2(.8,.35))*.6+vn(uv*vec2(6.,.7))*.4;c=mix(vec3(dot(c,vec3(.33))),c,.55)*(.80+.34*fb(uv*.9)+.08*(h1(floor(uv*24.))-.5));if(abs(n.y)<.6){c*=.74+.30*st;float se=abs(fract(uv.x/3.)-.5);c*=1.-.35*smoothstep(.492,.498,se);}else c*=1.10;}
  else if(kind==3){ // leaves
   vec3 q=P*3.2;float lf=vn(q.xz+q.y*1.7)*.6+vn(q.xz*2.7-q.y*3.)*.4;c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.80)*(.34+.62*lf)*mix(vec3(.80,.95,.85),vec3(1.20,1.02,.70),K.z);n=normalize(mix(n,vec3(0,1,0),.35)+(vec3(vn(q.zy*2.),vn(q.xz*2.+4.),vn(q.xy*2.+9.))-.5)*1.1);trans=.45;}
  else if(kind==5){vec3 R=reflect(-V,n);vec2 pn=fract(vec2(uv.x/1.6,0.));float fr=step(.06,pn.x);R=normalize(R+vec3(vn(floor(uv/vec2(1.6,3.)))-.5)*.12);c=mix(vec3(.45),mix(vec3(.02,.05,.08),sky(R)*.8,.35+.4*vn(vec2(floor(uv.x/1.6),floor(P.y/3.))*7.)),fr);spec=.5;}
  else {c*=.93+.12*fb(uv*2.);spec=.10;}
 }
 float ndl=max(0.,dot(n,sunD)),sh=shadow(n),a=ao(P,n);vec3 H=normalize(V+sunD);if(trans>0.)ndl=mix(ndl,.65,trans*.6);
 vec3 L=sunC*ndl*sh+(skyC*(.55+.45*n.y)+bnc*(.5-.5*n.y)+vec3(.10))*a*mix(.8,1.,a);c*=L*.62;alpha=sh;c+=sunC*spec*pow(max(0.,dot(n,H)),24.)*sh*.35;
 // the air takes a little colour off what is far away
 o=vec4(tone(c),alpha);}`;
const BVS = "out vec2 t;void main(){t=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4(t*2.-1.,0,1);}";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
/* s: { v, c, k, at } the triangles; cam, fwd, rgt, dwn, asp: camera; hm 64x64 heights, lm 512x512 ground, pal RGBA, lit, dark: colour tables; world, cell, water */
function build(gl, s, W, H, opt = {}) {
  const t00 = performance.now(), sun = norm(opt.sun || (() => { const l = [-.55, 0, -.42], r = s.rgt, d = s.dwn; const f = norm([s.fwd[0] + (-d[0]) * .001, 0, s.fwd[2] + (-d[2]) * .001]); return [r[0] * l[0] - f[0] * .30, .78, r[2] * l[0] - f[2] * .30]; })());
  const prog = (v, f) => { const p = gl.createProgram(); for (const [t, c] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const q = gl.createShader(t); gl.shaderSource(q, HEAD + c); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error("Bild: " + gl.getShaderInfoLog(q)); gl.attachShader(p, q); gl.deleteShader(q); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Bild: " + gl.getProgramInfoLog(p)); return p; };
  const pm = prog(VS, FS), pd = prog(VS, "void main(){}"), trash = [];
  // foliage: many boxes of one green in a row. The people on the stands are boxes too, but each in a colour of its own.
  const green = new Uint8Array(s.c.length); for (let i = 0; i < s.c.length;) { let j = i; while (j < s.c.length && s.c[j] === s.c[i] && s.at[j] >= 0x46A040 && s.at[j] < 0x46C000) j++; if (j - i >= 60 && s.c[i] >= 152 && s.c[i] < 164) green.fill(1, i, j); i = Math.max(j, i + 1); }
  const leaf = i => green[i]; let nL = 0; for (let i = 0; i < s.c.length; i++) if (leaf(i)) nL++; const LF = Math.max(4, Math.min(16, Math.floor(40000 / (nL / 10 || 1)))), room = Math.ceil(nL / 10) * LF;
  const n = s.c.length, col = i => [s.pal[i * 4], s.pal[i * 4 + 1], s.pal[i * 4 + 2]], buf = new ArrayBuffer((n + room + 2) * 3 * 32), F = new Float32Array(buf), B = new Uint8Array(buf);
  let maxY = 0, o = 0, nW = 0; const order = [];
  for (let i = 0; i < n; i++) if (s.k[i] !== 0x44F470) order.push(i); let solid = order.length; 
  for (const i of order) {
    const V = q => [s.v[i * 9 + q * 3], s.v[i * 9 + q * 3 + 1], s.v[i * 9 + q * 3 + 2]], a = V(0), b = V(1), c = V(2); let N = norm(cross(sub(b, a), sub(c, a))); if (dot(N, sub(s.cam, a)) < 0) N = N.map(x => -x);
    const ci = s.c[i], at = s.at[i]; let kind = s.k[i] === 0x44EC90 ? 0 : s.k[i] === 0x44F470 ? 2 : at >= 0x4486C0 && at < 0x44E120 ? 1 : leaf(i) ? 3 : 4, C; if (kind === 4 && ci >= 184 && ci < 188 && at < 0x46A040 && Math.abs(N[1]) < .3 && Math.hypot(...cross(sub(b, a), sub(c, a))) > 9) kind = 5;
    if (ci < 48) { const l = col(s.lit[ci]), d = col(s.dark[ci]); C = l.map((x, q) => x * .7 + d[q] * .3); } else { const u = col(Math.min(255, ci + 2)), v = col(Math.min(255, ci + 1)); C = u.map((x, q) => x * .6 + v[q] * .4); }
    const box = kind === 3 ? ((i - (i % 10)) * 2654435761 >>> 0) / 4294967296 : 0;
    for (const p of [a, b, c]) { if (kind !== 2 && p[1] > maxY) maxY = p[1]; F.set(p, o / 4); F.set(N, o / 4 + 3); B.set([C[0], C[1], C[2], 255, kind, ci, box * 255, 0], o + 24); o += 32; }
  }
  { let q = 7; const rnd = () => (q = Math.imul(q ^ q >>> 15, 0x2C1B3C6D) + 0x9E3779B9 | 0, ((q ^ q >>> 13) >>> 0) / 4294967296), pt = (a, b, t) => a.map((x, i) => x + b[i] * t);
    for (let i = 0; i + 9 < n; i++) if (leaf(i)) { const lo = [1e9, 1e9, 1e9], P = []; for (let j = i * 9; j < (i + 10) * 9; j += 3) P.push([s.v[j], s.v[j + 1], s.v[j + 2]]);
      // first triangle has corners A B C of a box; its two edges and the far corner give the three axes
      const c = [0, 1, 2].map(k => { let a = 1e9, b = -1e9; for (const p of P) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); } return (a + b) / 2; }), ed = []; for (let t = 0; t < 30; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const e = sub(P[t + b], P[t + a]), l = Math.hypot(...e); if (l > .01 && !ed.some(x => Math.abs(dot(x[0], e) / l) > .985)) ed.push([e.map(x => x / l), l]); }
      ed.sort((a, b) => a[1] - b[1]); const ax = ed.slice(0, 3), long = ax[ax.length - 1] || [[0, 1, 0], .4], mid = ax[1] || long, C = s.c[i], u = col(Math.min(255, C + 2)), w = col(Math.min(255, C + 1));
      for (let j = 0; j < LF; j++) { let p = c; for (const a of ax) p = pt(p, a[0], (rnd() - .5) * a[1] * (a === long ? .96 : .8)); const sd = rnd() < .5 ? -1 : 1, L = Math.min(.95, .22 + mid[1] * .55) * (.7 + .6 * rnd()); let d = norm(pt(pt(mid[0].map(x => x * sd), long[0], .25 + rnd() * .8), [rnd() - .5, rnd() * .5 - .45, rnd() - .5], .9)); const wd = norm(cross(d, [rnd() - .5, .6, rnd() - .5])), a = pt(p, wd, L * .2), b = pt(p, wd, -L * .2), e = pt(p, d, L); let N = norm(cross(sub(b, a), sub(e, a))); if (N[1] < 0) N = N.map(x => -x); const v = rnd() * 255;
        for (const x of [a, b, e]) { F.set(x, o / 4); F.set(N, o / 4 + 3); B.set([(u[0] + w[0]) / 2, (u[1] + w[1]) / 2, (u[2] + w[2]) / 2, 255, 3, C, v, 0], o + 24); o += 32; } solid++; }
      i += 9; } }
  { const E = 900, L = -E, Q = s.world + E, y = s.water; for (const [x, z] of [[L, L], [Q, L], [L, Q], [Q, L], [Q, Q], [L, Q]]) { F.set([x, y, z, 0, 1, 0], o / 4); B.set([0, 0, 0, 255, 2, 0, 0, 0], o + 24); o += 32; } nW = 2; }
  const va = gl.createVertexArray(); gl.bindVertexArray(va); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 32, 24); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 32, 28); for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
  const tex = (u, a, f) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, x); a(); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, f || gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return x; };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); const T = gl.TEXTURE_2D, UB = gl.UNSIGNED_BYTE;
  trash.push(tex(4, () => gl.texImage2D(T, 0, gl.R8, 64, 64, 0, gl.RED, UB, s.hm))); trash.push(tex(5, () => gl.texImage2D(T, 0, gl.R8UI, 512, 512, 0, gl.RED_INTEGER, UB, s.lm)));
  const lut = new Uint8Array(1024); for (let i = 0; i < 256; i++) { const l = col(s.lit[i]), d = col(s.dark[i]); for (let q = 0; q < 3; q++) lut[i * 4 + q] = l[q] * .62 + d[q] * .38; lut[i * 4 + 3] = 255; } trash.push(tex(6, () => gl.texImage2D(T, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, UB, lut)));
  const SM = Math.min(opt.sm || 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), dt = (u, z, f) => tex(u, () => gl.texImage2D(T, 0, gl.DEPTH_COMPONENT24, z, z, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null), f), shd = dt(7, SM, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(T, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); const top = dt(3, 1024); trash.push(shd, top);
  // the sun looks at the whole world
  const ctr = [s.world / 2, 4, s.world / 2], sx = norm(cross([0, 1, 0], sun)), sy = cross(sun, sx), R = s.world * .74 + 4, D = s.world + 40, m = [sx, sy, sun.map(x => -x)], sunM = new Float32Array(16); for (let r = 0; r < 3; r++) { const k = r < 2 ? 1 / R : 1 / D; for (let q = 0; q < 3; q++) sunM[q * 4 + r] = m[r][q] * k; sunM[12 + r] = -dot(m[r], ctr) * k; } sunM[15] = 1;
  const topH = maxY + 12, e = 1.84 / s.world, topM = new Float32Array([e, 0, 0, 0, 0, 0, -2 / topH, 0, 0, e, 0, 0, -.92, -.92, 1 - 20 / topH, 1]);
  const set = (p, mode) => { gl.useProgram(p); const u = k => gl.getUniformLocation(p, k); gl.uniform3fv(u("cam"), s.cam); gl.uniform3fv(u("fwd"), s.fwd); gl.uniform3fv(u("rgt"), s.rgt); gl.uniform3fv(u("dwn"), s.dwn); gl.uniform2f(u("prj"), s.asp, W / H); gl.uniformMatrix4fv(u("sun"), false, sunM); gl.uniformMatrix4fv(u("top"), false, topM); gl.uniform1i(u("mode"), mode); gl.uniform3fv(u("sunD"), sun); for (const [k, v] of [["world", s.world], ["cell", s.cell], ["water", s.water], ["topH", topH]]) gl.uniform1f(u(k), v); for (const [k, v] of [["hgt", 4], ["land", 5], ["lut", 6], ["shd", 7], ["top_", 3]]) gl.uniform1i(u(k), v); };
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE);
  for (const [t, z, mode] of [[shd, SM, 1], [top, 1024, 2]]) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, t, 0); gl.drawBuffers([gl.NONE]); gl.viewport(0, 0, z, z); gl.clear(gl.DEPTH_BUFFER_BIT); set(pd, mode); gl.drawArrays(gl.TRIANGLES, 0, solid * 3); }
  // how far away everything is, so that cars can disappear behind trees and houses
  let dep = null; if (opt.depth) { dep = dt(9, 16); const dh = Math.min(H, 1200), dw = Math.round(W / H * dh); gl.texImage2D(T, 0, gl.DEPTH_COMPONENT24, dw, dh, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, dep, 0); gl.viewport(0, 0, dw, dh); gl.clear(gl.DEPTH_BUFFER_BIT); set(pd, 0); gl.drawArrays(gl.TRIANGLES, 0, solid * 3); }
  // the picture itself, with smooth edges
  // a large picture is made in parts, so that the phone never needs the memory for all of it at once
  const cut = H > 1250 ? 2 : 1, tw = Math.ceil(W / cut), th = Math.ceil(H / cut), ms = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), fm = gl.createFramebuffer(), rb = f => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, f, tw, th); return r; }, rc = rb(gl.RGBA8), rd = rb(gl.DEPTH_COMPONENT24);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fm); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
  const out = tex(2, () => gl.texStorage2D(T, 1 + Math.floor(Math.log2(Math.max(W, H))), gl.RGBA8, W, H), gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, null, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, out, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); set(pm, 0);
  const fr = cut > 1 ? gl.createFramebuffer() : null, rr = cut > 1 ? gl.createRenderbuffer() : null; if (fr) { gl.bindRenderbuffer(gl.RENDERBUFFER, rr); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, tw, th); gl.bindFramebuffer(gl.FRAMEBUFFER, fr); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rr); }
  for (let q = 0; q < cut * cut; q++) { const x = q % cut * tw, y = Math.floor(q / cut) * th, w = Math.min(tw, W - x), h = Math.min(th, H - y); gl.bindFramebuffer(gl.FRAMEBUFFER, fm); gl.viewport(-x, -y, W, H); gl.depthFunc(gl.LESS); gl.clearColor(.06, .42, .62, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, solid * 3);
    if (nW) { gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, solid * 3, nW * 3); gl.depthMask(true); gl.disable(gl.BLEND); }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fm); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fr || fb); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (fr) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fr); gl.activeTexture(gl.TEXTURE0 + 2); gl.bindTexture(T, out); gl.copyTexSubImage2D(T, 0, x, y, 0, 0, w, h); gl.bindTexture(T, null); } }
  if (fr) { gl.deleteFramebuffer(fr); gl.deleteRenderbuffer(rr); } gl.activeTexture(gl.TEXTURE0 + 2); gl.bindTexture(T, out);
  gl.generateMipmap(T);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.DEPTH_TEST); for (const u of [3, 4, 5, 6, 7]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(T, null); } for (const t of trash) gl.deleteTexture(t); gl.deleteRenderbuffer(rc); gl.deleteRenderbuffer(rd); gl.deleteFramebuffer(fb); gl.deleteFramebuffer(fm); gl.deleteBuffer(vb); gl.deleteVertexArray(va); gl.deleteProgram(pm); gl.deleteProgram(pd); gl.bindRenderbuffer(gl.RENDERBUFFER, null); gl.activeTexture(gl.TEXTURE0);
  return { tex: out, depth: dep, sun, world: s.world, cell: s.cell, hm: s.hm, cam: s.cam, fwd: s.fwd, rgt: s.rgt, dwn: s.dwn, prj: [s.asp, W / H], clean: null, w: W, h: H, ms: performance.now() - t00, err: gl.getError() };
}
/* Draws the moving things on top: bodies of the cars, wheels and tyres, their shadows. One frame: pic from build(), fig from the
   game, view = where the whole picture lies on the canvas [x, y, w, h] in pixels, y downwards. */
const CVS = `layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec4 c;layout(location=3) in vec3 ip;layout(location=4) in vec4 ia;layout(location=5) in vec4 ic;
uniform vec3 cam,fwd,rgt,dwn;uniform vec2 prj;uniform vec4 vw;uniform int inst;out vec3 P,N;out vec4 C;out float K;out vec2 Q;out float Wd;
void main(){vec3 q=p,m=n;K=c.a*255.;C=vec4(c.rgb,0);if(inst==1){vec3 a=normalize(ia.xyz),b=normalize(abs(a.y)<.9?cross(a,vec3(0,1,0)):cross(a,vec3(1,0,0))),d=cross(a,b);float wd=ic.a>.5?.62:.52;q=ip+ia.w*(b*p.x+d*p.y+a*p.z*wd);m=normalize(b*n.x+d*n.y+a*n.z);C=vec4(c.a>.6?vec3(.62,.64,.67):ic.rgb,0);if(c.a>.6&&ic.a<.5)C.rgb=ic.rgb*.35;K=c.a>.6?(ic.a>.5?3.:4.):4.;}
P=q;N=m;vec3 r=q-cam;float w=dot(r,fwd),x=2.*dot(r,rgt),y=w*(1.-prj.x*prj.y)-2.*dot(r,dwn)*prj.y;Wd=w;Q=vec2(x,y)/w*.5+.5;gl_Position=vec4((x/w*vw.z+vw.x),(y/w*vw.w+vw.y),1.-2./(w*.05+1.),1);}`;
const CFS = `in vec3 P,N;in vec4 C;in float K;in vec2 Q;in float Wd;out vec4 o;uniform sampler2D dep,hd;uniform vec3 cam,sunD;uniform int pass_;
${NOISE}
vec3 sky(vec3 d){float t=clamp(d.y,0.,1.);return mix(vec3(.70,.82,.95),vec3(.16,.38,.78),pow(t,.6));}
vec3 tone(vec3 c){c*=1.02;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));return clamp(mix(vec3(l),c,1.10),0.,1.);}
void main(){if(pass_==1){o=vec4(1);return;}
 if(all(greaterThan(Q,vec2(0)))&&all(lessThan(Q,vec2(1)))){float z=texture(dep,Q).r*2.-1.,w=2./(1.002-z);if(Wd>w+.45)discard;}
 vec3 V=normalize(cam-P),n=normalize(N);if(dot(n,V)<0.)n=-n;float sh=mix(.12,1.,textureLod(hd,clamp(Q,0.,1.),1.).a);vec3 c=lin(C.rgb),R=reflect(-V,n);float F=.03+.75*pow(1.-max(0.,dot(n,V)),5.),k=floor(K+.5),gl=1.,am=mix(.55,1.,clamp(n.y*.5+.5,0.,1.));
 if(k==2.){c=vec3(.015,.022,.03);F=max(F,.22);}else if(k==4.){gl=.12;}else if(k==5.){o=vec4(C.rgb,1);return;}else if(k==3.){F=max(F,.35);}
 vec3 L=vec3(1.,.92,.78)*2.45*max(0.,dot(n,sunD))*sh+(vec3(.55,.72,1.)*.62*(.55+.45*n.y)+vec3(.40,.34,.26)*.55*(.5-.5*n.y)+.16)*am;c*=L*(k==1.?.86:.72);
 vec3 env=R.y>0.?sky(R):vec3(.16,.16,.17);c=mix(c,env*(.45+.55*sh),F*gl);c+=vec3(1.,.95,.85)*(pow(max(0.,dot(R,sunD)),90.)*2.6+pow(max(0.,dot(R,sunD)),12.)*.10)*sh*gl;o=vec4(tone(c),1);}`;
function stage(gl) {
  const prog = (v, f) => { const p = gl.createProgram(); for (const [t, c] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const q = gl.createShader(t); gl.shaderSource(q, HEAD + c); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error("Wagen: " + gl.getShaderInfoLog(q)); gl.attachShader(p, q); } gl.linkProgram(p); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return { p, u }; };
  const P = prog(CVS, CFS), F32 = gl.FLOAT, UB = gl.UNSIGNED_BYTE, D = gl.DYNAMIC_DRAW;
  // a tyre: tread with rounded shoulders, side walls, rim
  const S = 18, w = [], ring = [[.62, .80, .5, 1], [.62, 1, .5, 0], [.93, 1, .25, 0]]; const put = (r, z, nr, nz, a, k) => { const c = Math.cos(a), s = Math.sin(a); w.push(c * r, s * r, z, c * nr, s * nr, nz, k); };
  for (let i = 0; i < S; i++) { const a = i / S * Math.PI * 2, b = (i + 1) / S * Math.PI * 2, q = (r1, z1, n1, m1, r2, z2, n2, m2, k) => { put(r1, z1, n1, m1, a, k); put(r2, z2, n2, m2, a, k); put(r2, z2, n2, m2, b, k); put(r1, z1, n1, m1, a, k); put(r2, z2, n2, m2, b, k); put(r1, z1, n1, m1, b, k); };
    q(1, -.32, 1, -.25, 1, .32, 1, .25, 0); for (const e of [-1, 1]) { q(1, .32 * e, 1, .25 * e, .86, .5 * e, .35, .95 * e, 0); q(.86, .5 * e, .2, .98 * e, .60, .46 * e, -.1, .99 * e, 0); q(.60, .46 * e, -.6, .8 * e, .54, .30 * e, -.6, .8 * e, 1); q(.54, .30 * e, .15, .98 * e, 0, .36 * e, 0, e, 1); } }
  const wn = w.length / 7, wb = new ArrayBuffer(wn * 28); { const f = new Float32Array(wb), b = new Uint8Array(wb); for (let i = 0; i < wn; i++) { f.set(w.slice(i * 7, i * 7 + 6), i * 7); b.set([0, 0, 0, w[i * 7 + 6] * 255], i * 28 + 24); } }
  const attr = (vb, st, o0) => { gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(0, 3, F32, false, st, 0); gl.vertexAttribPointer(1, 3, F32, false, st, 12); gl.vertexAttribPointer(2, 4, UB, true, st, 24); };
  const body = gl.createBuffer(), va1 = gl.createVertexArray(); gl.bindVertexArray(va1); attr(body, 28); const shb = gl.createBuffer(), va3 = gl.createVertexArray(); gl.bindVertexArray(va3); attr(shb, 28);
  const tv = gl.createBuffer(), ib = gl.createBuffer(), va2 = gl.createVertexArray(); gl.bindVertexArray(va2); gl.bindBuffer(gl.ARRAY_BUFFER, tv); gl.bufferData(gl.ARRAY_BUFFER, wb, gl.STATIC_DRAW); attr(tv, 28); gl.bindBuffer(gl.ARRAY_BUFFER, ib); for (const [l, n, t, o] of [[3, 3, F32, 0], [4, 4, F32, 12], [5, 4, UB, 28]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, t === UB, 32, o); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null);
  let mask = null, mw = 0, mh = 0, mf = null, V = new ArrayBuffer(28 * 3000), I = new ArrayBuffer(32 * 600), Z = new ArrayBuffer(28 * 6000);
  const st = { mask: null }; let still = [], cp = null; // tyres that lie still keep their place and shadow from the frame before
  // reads the parts of one frame and prepares them; M: the game
  st.prepare = (pic, fig, M, pal) => {
    const K = M.f32[0x4A4768 >> 2], A = M.f32[0x4A4750 >> 2] * .5, C = pic.cam, F = pic.fwd, R = pic.rgt, W = pic.dwn, un = (x, y, w) => { const a = (x / K - .5) * w, b = (y / K - A) * w; return [C[0] + a * R[0] + b * W[0] + w * F[0], C[1] + a * R[1] + b * W[1] + w * F[1], C[2] + a * R[2] + b * W[2] + w * F[2]]; };
    const ground = (x, z) => { const g = Math.max(0, Math.min(62.999, x / pic.cell)), h = Math.max(0, Math.min(62.999, z / pic.cell)), i = g | 0, j = h | 0, a = g - i, b = h - j, m = pic.hm, o = j * 64 + i; return .05 * ((m[o] * (1 - a) + m[o + 1] * a) * (1 - b) + (m[o + 64] * (1 - a) + m[o + 65] * a) * b); };
    const n = fig.t.length / 13; if (V.byteLength < n * 84 + 288 * 28) V = new ArrayBuffer(n * 168 + 288 * 28); const f = new Float32Array(V), b = new Uint8Array(V), pts = [], nor = [], near = new Map(), key = p => Math.round(p[0] * 25) * 7919 + Math.round(p[1] * 25) * 104729 + Math.round(p[2] * 25);
    for (let i = 0; i < n; i++) { const o = i * 13, q = [0, 3, 6].map(j => un(fig.t[o + j], fig.t[o + j + 1], fig.t[o + j + 2])), e = cross(sub(q[1], q[0]), sub(q[2], q[0])), N = norm(e), v = sub(C, q[0]); if (dot(N, v) < 0) N.forEach((x, k) => N[k] = -x); pts.push(q); nor.push(N); for (const p of q) { const k = key(p), l = near.get(k); if (l) l.push(N); else near.set(k, [N]); } }
    let o = 0; for (let i = 0; i < n; i++) { const c = fig.t[i * 13 + 12], a = c + 2, kind = c >= 184 && c < 188 ? 2 : c === 168 ? 4 : 1; for (const p of pts[i]) { let s = [0, 0, 0]; for (const m of near.get(key(p))) if (dot(m, nor[i]) > .72) s = [s[0] + m[0], s[1] + m[1], s[2] + m[2]]; f.set(p, o * 7); f.set(norm(s), o * 7 + 3); b.set([pal[a * 4], pal[a * 4 + 1], pal[a * 4 + 2], kind], o * 28 + 24); o++; } }
    // lamps, white in front and red at the back, where the body of each car ends
    const dn = fig.d.length / 7, row = (c, k) => { const q = (0x4A5210 + c * 0x194 >> 2) + k; return [M.f32[q], M.f32[q + 1], M.f32[q + 2]]; };
    for (let i = 0; i < dn; i++) if (fig.d[i * 7 + 6] === 2) { const p = un(fig.d[i * 7], fig.d[i * 7 + 1], fig.d[i * 7 + 2]); let bd = 1e9; for (let c = 0, cn = Math.min(6, M.i32[0x4A4DC0 >> 2]); c < cn; c++) { const q = row(c, 22), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < bd) { bd = d; fig.d[i * 7 + 5] = c; } } }
    for (let c = 0; c < 6; c++) { const w4 = []; for (let i = 0; i < dn; i++) if (fig.d[i * 7 + 6] === 2 && fig.d[i * 7 + 5] === c) w4.push(un(fig.d[i * 7], fig.d[i * 7 + 1], fig.d[i * 7 + 2])); if (w4.length < 4) continue; const mid = [0, 1, 2].map(k => (w4[0][k] + w4[1][k] + w4[2][k] + w4[3][k]) / 4), sd = row(c, 31), fw = row(c, 37), up = row(c, 34), U = up, g = pts.filter((_, i) => { const e = fig.t[i * 13 + 12]; return e >= 192 && (e - 192 >> 3) === c; }).flat(), at = (p, a) => dot(sub(p, mid), a); if (!g.length) continue;
      for (const e of [1, -1]) { let far = -9, half = 0, hi = -9, lo = 9; for (const p of g) far = Math.max(far, at(p, fw) * e); for (const p of g) if (at(p, fw) * e > far - .12) { half = Math.max(half, Math.abs(at(p, sd))); hi = Math.max(hi, at(p, U)); lo = Math.min(lo, at(p, U)); }
        if (half < .2) continue; const y = Math.max(lo, hi - .16), rgbq = e > 0 ? [255, 246, 214] : [255, 38, 30]; for (const s0 of [-1, 1]) { const P = (a, h, d) => mid.map((x, k) => x + fw[k] * e * (far + d) + sd[k] * s0 * a + U[k] * h), A = half * .94, B = half * .52, a = P(A, y - .08, .03), b1 = P(B, y - .08, .03), c1 = P(B, hi + .03, .03), d1 = P(A, hi + .03, .03), e1 = P(B, hi + .03, -.16), f1 = P(A, hi + .03, -.16); for (const p of [a, b1, c1, a, c1, d1, d1, c1, e1, d1, e1, f1]) { f.set(p, o * 7); f.set(U, o * 7 + 3); b.set([...rgbq, 5], o * 28 + 24); o++; } } } }
    st.n = o; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, body); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(V, 0, o * 28), D);
    // wheels stand across the car, all other tyres lie flat
    if (I.byteLength < dn * 32) I = new ArrayBuffer(dn * 64); const g = new Float32Array(I), h = new Uint8Array(I); let m = 0; const sd = [];
    for (let i = 0; i < dn; i++) { const q = i * 7, w = fig.d[q + 6]; if (!w) continue; let o = still[i]; if (cp !== pic || !o || o.x !== fig.d[q] || o.y !== fig.d[q + 1] || o.w !== fig.d[q + 2]) o = still[i] = { x: fig.d[q], y: fig.d[q + 1], w: fig.d[q + 2], p: un(fig.d[q], fig.d[q + 1], fig.d[q + 2]), c: null }; const p = o.p, r = fig.d[q + 3], c = fig.d[q + 4], car = w === 2 ? 255 : 0; g.set(p, m * 8); g.set(car ? row(fig.d[q + 5], 31) : [0, 1, 0], m * 8 + 3); g[m * 8 + 6] = r; h.set(c >= 168 && c < 172 || car ? [26, 26, 28, car] : [pal[c * 4], pal[c * 4 + 1], pal[c * 4 + 2], 0], m * 32 + 28); m++; sd.push(o, r); } cp = pic;
    st.m = m; gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(I, 0, m * 32), D);
    // shadows: every part once along the sun and once straight down
    const need = (n * 3 + m * 18) * 28; if (Z.byteLength < need) Z = new ArrayBuffer(need * 2); const z = new Float32Array(Z); let s = 0; const U = pic.sun, cast = p => { let t = 0; for (let k = 0; k < 3; k++) t = Math.max(0, (p[1] - ground(p[0] - U[0] * t, p[2] - U[2] * t)) / U[1]); return [p[0] - U[0] * t, p[1] - U[1] * t + .02, p[2] - U[2] * t]; };
    for (const q of pts) for (const p of q) z.set(cast(p), s++ * 7); for (let i = 0; i < sd.length; i += 2) { const o = sd[i], r = sd[i + 1], c = o.c || (o.c = cast(o.p)); for (let k = 0; k < 6; k++) for (let j = 0; j < 3; j++) { const t = s++ * 7, a = (k + j - 1) * Math.PI / 3; z[t] = j ? c[0] + Math.cos(a) * r : c[0]; z[t + 1] = c[1]; z[t + 2] = j ? c[2] + Math.sin(a) * r : c[2]; } }
    st.s = s; gl.bindBuffer(gl.ARRAY_BUFFER, shb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(Z, 0, s * 28), D);
  };
  const uni = (pic, vw, cw, ch, ps) => { gl.useProgram(P.p); const u = P.u; for (const k of ["cam", "fwd", "rgt", "dwn"]) gl.uniform3fv(u[k], pic[k]); gl.uniform3fv(u.sunD, pic.sun); gl.uniform2fv(u.prj, pic.prj); const sx = vw[2] / cw, sy = vw[3] / ch; gl.uniform4f(u.vw, sx - 1 + 2 * vw[0] / cw, 1 - sy - 2 * vw[1] / ch, sx, sy); gl.uniform1i(u.pass_, ps); gl.uniform1i(u.inst, 0); gl.uniform1i(u.dep, 5); gl.uniform1i(u.hd, 2); };
  st.shadows = (pic, vw, cw, ch) => { const a = Math.ceil(cw / 2), b = Math.ceil(ch / 2); if (mw !== a || mh !== b) { if (mask) gl.deleteTexture(mask); if (!mf) mf = gl.createFramebuffer(); mask = st.mask = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, mask); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, a, b); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, mf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mask, 0); mw = a; mh = b; }
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, mf); gl.viewport(0, 0, a, b); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); uni(pic, vw, cw, ch, 1); gl.bindVertexArray(va3); if (st.s) gl.drawArrays(gl.TRIANGLES, 0, st.s); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, mask); gl.viewport(0, 0, cw, ch); };
  st.draw = (pic, vw, cw, ch) => { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, pic.depth); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); uni(pic, vw, cw, ch, 0); gl.bindVertexArray(va1); if (st.n) gl.drawArrays(gl.TRIANGLES, 0, st.n); gl.uniform1i(P.u.inst, 1); gl.bindVertexArray(va2); if (st.m) gl.drawArraysInstanced(gl.TRIANGLES, 0, wn, st.m); gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST); };
  return st;
}
/* reads out of the running game what the picture needs */
function read(M, s) { const f = a => M.f32[a >> 2], p = a => M.i32[a >> 2] >>> 0, v = a => [f(a), f(a + 4), f(a + 8)], cp = (a, n) => M.u8.slice(a, a + n), P = M.palOf(M.screen); return { v: s.v, c: s.c, k: s.k, at: s.at, cam: v(0x4AB010), fwd: v(0x4AB004), rgt: v(0x4AB01C), dwn: v(0x4AAFF8), asp: f(0x4A4750), hm: cp(p(0x4A47A0), 4096), lm: cp(p(0x4A4764), 262144), pal: cp(P, 1024), lit: cp(p(0x4A4748), 48).reduce((a, x, i) => (a[i] = x, a), new Uint8Array(256)), dark: cp(p(0x4A478C), 48).reduce((a, x, i) => (a[i] = x, a), new Uint8Array(256)), world: f(0x4A4DFC), cell: f(0x4A47BC), water: f(0x4A4ECC) }; }
const HD = { build, read, stage }; if (typeof module !== "undefined") module.exports = HD; else root.HD = HD;
})(typeof self !== "undefined" ? self : this);
