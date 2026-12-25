/* The pit crews. The original moves eight men per pit and draws each as two black discs with a yellow head; here they become people:
   overall, helmet, gloves, boots, with jack, wheel gun, spare wheel, fuel can and welding torch. Where they stand, where they run and
   how far they are is read from the original (Klang.pits), only the look is new. Every body is put together from rounded limbs that
   the graphics chip draws from one common shape. */
"use strict";
const CREW = (() => {
const add = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], cl = x => x < 0 ? 0 : x > 1 ? 1 : x, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// overall, second colour, helmet: one team per pit
const TEAMS = [[[196, 24, 30], [245, 245, 245], [250, 250, 250]], [[24, 62, 160], [250, 205, 30], [250, 205, 30]], [[20, 112, 74], [240, 240, 236], [235, 90, 25]], [[232, 108, 18], [28, 30, 36], [30, 32, 38]], [[36, 38, 46], [226, 40, 40], [226, 40, 40]], [[238, 238, 236], [30, 110, 190], [30, 110, 190]]];
const M = { suit: 1, dark: 2, helmet: 3, metal: 4, paint: 5, glow: 6, body: 7 }, SIZE = 60;
const mem = new Map();
/* pits: from the original; car(c): place and axes of a car; ground(x, z): height; t: seconds. Returns limbs, wheels, lights and hidden wheels. */
function build(pits, car, ground, t, keep) {
  const L = [], W = [], G = [], swap = {};
  pits.forEach((pit, pi) => { const T = TEAMS[pi % TEAMS.length], busy = pit.car < 6 ? car(pit.car) : null;
    pit.who.forEach((m0, k) => { let m = m0; if (busy) { // nobody stands inside the bodywork, even if the car rolls a little further
        const v = sub(m0.p, busy.P), x = dot(v, busy.X), z = dot(v, busy.Z), dx = busy.wide + .20 - Math.abs(x), dz = busy.half + .16 - Math.abs(z); if (dx > 0 && dz > 0) { const q = k < 2 || dz < dx ? busy.Z.map(e => e * (k < 2 ? k ? -1 : 1 : Math.sign(z) || 1) * (k < 2 ? busy.half + .16 - z * (k ? -1 : 1) : dz)) : busy.X.map(e => e * (Math.sign(x) || 1) * dx); m = { ...m0, p: [m0.p[0] + q[0], m0.p[1], m0.p[2] + q[2]] }; } }
      const id = pi * 8 + k; let s = mem.get(id); if (!s) mem.set(id, s = { ph: id * 1.7, t, run: 0, work: 0, f: m.d.slice(), p: m.p, sp: 0, fuel: 0 }); const dt = Math.min(.1, Math.max(0, t - s.t)); s.t = t;
      const gy = Math.min(m.p[1] - .35, ground(m.p[0], m.p[2])), far = Math.hypot(m.to[0] - m.p[0], m.to[2] - m.p[2]), move = Math.hypot(m.p[0] - s.p[0], m.p[2] - s.p[2]), sp = dt > 0 ? Math.min(9, move / dt) : s.sp, ez = (a, b, q) => a + (b - a) * (1 - Math.exp(-dt / q)); s.sp = ez(s.sp, sp, .12); s.p = m.p; s.run = ez(s.run, s.sp > .7 ? 1 : 0, .09); s.ph += dt * (1.5 + s.sp * 2.1) * (s.run > .05 ? 1 : 0);
      const at = busy && far < .55 && m.w !== 255; s.work = ez(s.work, at ? 1 : 0, .13);
      // where he looks: along his way while running, otherwise as the original says
      { let d = m.d; if (s.run > .4 && far > .5) { const l = far || 1; d = [(m.to[0] - m.p[0]) / l, (m.to[2] - m.p[2]) / l]; } const x = ez(s.f[0], d[0], .10), z = ez(s.f[1], d[1], .10), l = Math.hypot(x, z) || 1; s.f = l > .05 ? [x / l, z / l] : d.slice(); }
      const F = [s.f[0], 0, s.f[1]], S = [F[2], 0, -F[0]], idle = t * 1.3 + id * 2.1, V = (x, y, z) => [m.p[0] + S[0] * x + F[0] * z, gy + y, m.p[2] + S[2] * x + F[2] * z], c1 = T[0], c2 = T[1], hc = T[2], w = m.w, r = s.run, a = s.work * (1 - r), kind = k < 2 ? 0 : k < 6 ? 1 : k - 4, wob = Math.sin(idle) * .012;
      // how the body stands: pelvis, chest, how far it leans
      const kneel = kind === 1 ? a : kind === 3 ? a * .85 : 0, bend = kind === 0 ? a : 0, py = .90 - .40 * kneel - .10 * bend - .03 * r + Math.abs(Math.sin(s.ph)) * .035 * r, lean = .30 * r + .30 * kneel + .72 * bend + .05, hip = V(wob * 2, py, -.05 * kneel - .16 * bend), up = (h, x = 0, z = 0) => { const C = Math.cos(lean), Q = Math.sin(lean); return [hip[0] + S[0] * x + F[0] * (h * Q + z * C), hip[1] + h * C - z * Q, hip[2] + S[2] * x + F[2] * (h * Q + z * C)]; };
      const limb = (A, ra, B, rb, mat, a1, a2 = a1, f = F, flat = 1) => { L.push(A[0], A[1], A[2], ra, B[0], B[1], B[2], rb, f[0] * flat, f[1] * flat, f[2] * flat, gy, mat, a1, a2); };
      const joint = (A, B, l1, l2, dir) => { const v = sub(B, A), d = Math.min(len(v), l1 + l2 - .002) || .01, u = v.map(x => x / (len(v) || 1)), q = (d * d + l1 * l1 - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - q * q)), e = sub(dir, u.map(x => x * dot(dir, u))), n = len(e) || 1; return add(add(A, u, q), e.map(x => x / n), h); };
      // legs
      for (const q of [-1, 1]) { const H = add(hip, S, q * .105), ph = s.ph * 2 + (q > 0 ? Math.PI : 0), st = Math.sin(ph) * .36 * r, li = Math.max(0, Math.cos(ph)) * .26 * r; let foot = V(q * (.13 + .04 * bend), .075 + li, st - .02 + (bend ? q * .10 * bend : 0)), knee = add(F, S, q * .15); if (kneel > .01) { const kf = q < 0 ? V(-.15, .075, .30) : V(.14, .10, -.42); foot = mix(foot, kf, kneel); if (q > 0) knee = add([0, -1, 0], F, .9 + (1 - kneel)); } const K = joint(H, foot, .43, .42, knee), tip = add(foot, q > 0 && kneel > .5 ? [F[0] * .05, -.05, F[2] * .05] : [F[0] * .15, -.02 - li * .3, F[2] * .15]);
        limb(H, .098, K, .070, M.suit, c1, c2); limb(K, .072, foot, .052, M.suit, c1, c2); limb(add(foot, F, -.03), .058, tip, .048, M.dark, [26, 27, 30]); }
      // trunk, broader than deep
      const chest = up(.40), belly = up(.10); limb(hip, .150, belly, .145, M.body, c1, [24, 25, 29], F, .72); limb(belly, .150, chest, .185, M.body, c1, c2, F, .66); limb(up(.47, -.12), .085, up(.47, .12), .085, M.suit, c2, c1); const neck = up(.53); limb(neck, .058, up(.60, 0, .01), .058, M.dark, [40, 40, 44]);
      // helmet with visor, turned a little now and then
      const hy = (1 - r) * (1 - a) * .55 * Math.sin(idle * .37 + id), hf0 = [F[0] * Math.cos(hy) + S[0] * Math.sin(hy), -.18 * a - .02, F[2] * Math.cos(hy) + S[2] * Math.sin(hy)], hd = add(up(.70, 0, .045), [0, .012 * Math.sin(idle), 0]); limb(add(hd, hf0, -.012), .150, add(hd, hf0, .020), .142, M.helmet, hc, c1, [0, 1, 0]);
      // what the hands do
      const sh = q => up(.46, q * .205), hands = [null, null], hold = (q, P, w = 1) => { const n = q < 0 ? 0 : 1; hands[n] = hands[n] ? mix(hands[n], P, w) : P; }; for (const q of [-1, 1]) { const sw = Math.sin(s.ph * 2 + (q > 0 ? 0 : Math.PI)); hold(q, add(add(up(-.10, q * .30, .06 + .02 * Math.sin(idle + q)), F, sw * .30 * r), [0, .20 * r + Math.max(0, sw) * .10 * r, 0])); }
      if (kind === 0 && busy) { // jack: under the nose or the tail; the handle is pumped until the car is up
        const out = k ? -1 : 1, C = busy, ne = add(add(C.P, C.Z, out * (C.half - .05)), C.Y, -.35), base = [ne[0], gy + .10, ne[2]], back = add(base, C.Z, out * .34), pump = a > .5 && w === 0 ? Math.sin(t * 13) * .16 : 0, grip = mix(V(.0, .62, .34), add([back[0], gy + .66 + pump, back[2]], C.Z, out * .42), a);
        if (a > .15 || s.near) { s.near = a > .15; limb(base, .09, back, .08, M.paint, [205, 28, 26], c2, [0, 1, 0], .6); limb(add(base, [0, .05, 0]), .035, add(ne, [0, -.02, 0]), .05, M.metal, [170, 172, 176]); for (const q of [-1, 1]) { const o = [C.X[0] * q * .13, 0, C.X[2] * q * .13]; limb(add(add(base, o), [0, -.04, 0]), .055, add(add(base, [o[0] * 1.25, 0, o[2] * 1.25]), [0, -.04, 0]), .055, M.dark, [30, 30, 32]); } limb(back, .024, grip, .022, M.metal, [160, 162, 166]); }
        const g2 = [C.X[0] * .13, 0, C.X[2] * .13]; limb(add(grip, g2), .024, add(grip, g2, -1), .024, M.dark, [28, 28, 30]); hold(1, add(grip, S, .11), a); hold(-1, add(grip, S, -.11), a);
      } else if (kind === 0) { // waiting with the jack at the side
        const b = V(.34, .10, .12), g = V(.30, .80, -.02), bk = V(.34, .10, -.22); limb(b, .085, bk, .075, M.paint, [205, 28, 26], c2, [0, 1, 0], .6); limb(bk, .024, g, .022, M.metal, [160, 162, 166]); limb(add(g, F, .10), .024, add(g, F, -.10), .024, M.dark, [28, 28, 30]); hold(1, g, 1 - r); }
      if (kind === 1) { // wheel: gun, old wheel off, new wheel on, gun
        const C = busy, wr = .36, right = k === 2 || k === 4 ? 1 : -1, hub = C ? C.wheel(k - 2) : null, R = hub ? hub.r : wr; let gun = null, off = 0;
        if (hub && a > .4) { const u = [C.X[0] * right, C.X[1] * right, C.X[2] * right], n = w === 255 ? 251 : w; off = n < 165 ? ss(66, 104, n) * (1 - ss(122, 160, n)) : 0; if (off > 0) swap[pit.car * 4 + k - 2] = off * .62; const face = add(hub.p, u, .20 + off * .62), grab = add(hub.p, u, off * .62), work = n < 64 || n > 162; if (work) { const rat = Math.sin(t * 90) * .008, tip = add(face, [0, rat, 0]), end = add(tip, u, .30); gun = [tip, end]; hold(1, add(end, [0, -.05, 0]), a); hold(-1, add(tip, u, .13), a); } else { hold(1, add(add(grab, C.Z, .9 * R * -right), [0, .05, 0]), a); hold(-1, add(add(grab, C.Z, .9 * R * right), [0, .05, 0]), a); }
          const lie = n < 113 ? V(.62, wr * .98, -.05) : V(-.62, wr * .98, -.05); W.push([lie, [S[0] * .97, .22, S[2] * .97], wr]); }
        else if (r > .3) { const c = add(up(.13, 0, .36), [0, 0, 0]); W.push([c, F, wr]); hold(1, add(c, S, .34), 1); hold(-1, add(c, S, -.34), 1); }
        else { const c = V(-.46, wr, .10); W.push([c, S, wr]); hold(-1, add(c, [0, wr + .02, 0]), 1); }
        if (!gun) { const hnd = r > .3 ? null : hands[1]; if (hnd) gun = [add(hnd, [F[0] * .16, -.16, F[2] * .16]), hnd]; } if (gun) { const d = sub(gun[1], gun[0]), n = len(d) || 1, e = d.map(x => x / n), g = add(gun[0], e, .30); limb(gun[0], .030, add(gun[0], e, .10), .034, M.metal, [185, 187, 190]); limb(add(gun[0], e, .10), .058, g, .062, M.paint, [30, 32, 36], [230, 180, 20]); limb(add(gun[0], e, .24), .030, add(add(gun[0], e, .26), [0, -.17, 0]), .028, M.dark, [30, 30, 32]); }
      }
      if (kind === 2) { // fuel: a red can with a long spout, carried on the shoulder
        const C = busy; let c = V(.33, .42, .06), top = V(.33, .78, .06), sp1 = null; if (C && a > .3) { const flap = add(add(add(C.P, C.X, -(C.wide - .06)), C.Z, -.35), C.Y, .16), sh1 = add(up(.62, .10, .34), [0, .01 * Math.sin(t * 21), 0]); c = sh1; top = add(add(sh1, F, -.30), [0, .22, 0]); sp1 = flap; hold(1, add(c, S, .15), a); hold(-1, add(add(c, S, -.13), F, .06), a); } else if (r > .3) { c = up(.15, .02, .36); top = add(c, [0, .34, 0]); hold(1, add(c, S, .17), 1); hold(-1, add(c, S, -.17), 1); } else hold(1, add(top, [0, .10, 0]), 1);
        limb(c, .125, top, .125, M.paint, [206, 26, 24], [250, 205, 40]); const e = sub(top, c), n = len(e) || 1, u = e.map(x => x / n); if (sp1) { limb(add(c, u, -.10), .045, mix(c, sp1, .55), .036, M.metal, [190, 192, 196]); limb(mix(c, sp1, .55), .032, sp1, .028, M.dark, [30, 30, 32]); } else { limb(add(top, u, .10), .035, add(top, u, .20), .026, M.metal, [190, 192, 196]); } }
      if (kind === 3) { // repair: welding torch with hose, sparks and light
        const C = busy; if (C && a > .3) { const spot = add(add(add(C.P, C.X, C.wide - .08), C.Z, .25 + .22 * Math.sin(t * .9)), C.Y, .10), h = add(add(spot, F, -.24), [0, .10, 0]); limb(h, .026, mix(h, spot, .8), .015, M.metal, [186, 160, 90]); hold(1, h, a); hold(-1, add(h, S, -.16), a); if (w !== 255) { const fl = .55 + .45 * Math.abs(Math.sin(t * 71) * Math.sin(t * 43 + 1)); G.push([spot[0], spot[1], spot[2], .55 + .75 * fl, 9]); limb(spot, .030, add(spot, [0, .01, 0]), .030, M.glow, [215, 235, 255]); } const b = V(.42, .16, -.30); limb(b, .10, add(b, F, .26), .10, M.paint, [28, 90, 170], [230, 230, 230], [0, 1, 0], .8); }
        else { const b = r > .3 ? add(hands[1], [0, -.18, 0]) : V(.36, .15, .05); limb(add(b, F, -.14), .095, add(b, F, .14), .095, M.paint, [28, 90, 170], [230, 230, 230], [0, 1, 0], .8); limb(add(add(b, F, -.08), [0, .11, 0]), .014, add(add(b, F, .08), [0, .11, 0]), .014, M.metal, [180, 182, 186]); } }
      for (const q of [-1, 1]) { const A = sh(q), H = hands[q < 0 ? 0 : 1], d = sub(H, A), n = len(d), B = n > .56 ? add(A, d, .56 / n) : H, E = joint(A, B, .29, .275, [S[0] * q * .7 - F[0] * .35, -.75, S[2] * q * .7 - F[2] * .35]); limb(A, .078, E, .058, M.suit, c1, c2); limb(E, .058, B, .044, M.suit, c1, c2); limb(add(B, sub(B, E), .02), .052, add(B, sub(B, E), .22), .046, M.dark, [34, 35, 39]); }
    }); });
  return { L, W, G, swap, n: L.length / 15 }; }
// one rounded limb: two half balls with a tube between them. x, y, z: direction, w: which end
function mesh(S = 12, H = 3) { const v = [], R = []; for (let i = 0; i <= H; i++) { const a = -Math.PI / 2 + i / H * Math.PI / 2; R.push([Math.cos(a), Math.sin(a), 0]); } for (let i = 0; i <= H; i++) { const a = i / H * Math.PI / 2; R.push([Math.cos(a), Math.sin(a), 1]); } for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < S; j++) { const P = (r, k) => { const b = k / S * Math.PI * 2; return [r[0] * Math.cos(b), r[1], r[0] * Math.sin(b), r[2]]; }, a = P(R[i], j), b = P(R[i], j + 1), c = P(R[i + 1], j + 1), d = P(R[i + 1], j); if (i) v.push(...a, ...b, ...c); if (i < R.length - 2) v.push(...a, ...c, ...d); } return new Float32Array(v); }
// see(x, y, z): is this place in the picture
const pack = (q, buf, see) => { const f = new Float32Array(buf), b = new Uint8Array(buf), L = q.L; let n = 0; for (let j = 0; j < q.n; j++) { const s = j * 15; if (see && !see(L[s], L[s + 1], L[s + 2])) continue; const i = n++, d = i * SIZE / 4; for (let k = 0; k < 12; k++) f[d + k] = L[s + k]; const m = L[s + 12], a = L[s + 13], c = L[s + 14], e = i * SIZE + 48; b[e] = a[0]; b[e + 1] = a[1]; b[e + 2] = a[2]; b[e + 3] = m; b[e + 4] = c[0]; b[e + 5] = c[1]; b[e + 6] = c[2]; b[e + 7] = i % 251; } q.n = n; return n * SIZE; };
const HEAD = `layout(location=0) in vec4 v;layout(location=1) in vec4 iA;layout(location=2) in vec4 iB;layout(location=3) in vec4 iF;layout(location=4) in vec4 i1;layout(location=5) in vec4 i2;
uniform vec3 cam,fwd,rgt,dwn;uniform vec2 prj;uniform vec4 vw;
void frame(out vec3 x,out vec3 y,out vec3 z,out float k){vec3 d=iB.xyz-iA.xyz;float l=length(d);y=l>1e-4?d/l:vec3(0,1,0);k=length(iF.xyz);z=iF.xyz/max(k,1e-4);z=z-y*dot(z,y);z=length(z)<.05?(abs(y.y)<.9?normalize(cross(y,vec3(0,1,0))):normalize(cross(y,vec3(1,0,0)))):normalize(z);x=cross(y,z);}
vec4 view(vec3 q,out vec2 Q,out float w){vec3 r=q-cam;w=dot(r,fwd);float x=2.*dot(r,rgt),y=w*(1.-prj.x*prj.y)-2.*dot(r,dwn)*prj.y;Q=vec2(x,y)/w*.5+.5;return vec4(x/w*vw.z+vw.x,y/w*vw.w+vw.y,1.-2./(w*.05+1.),1);}
`;
const VS = HEAD + `out vec3 P,N,L;out vec4 C1,C2;out vec2 Q;out float Wd,T;flat out int K;
void main(){vec3 x,y,z;float k;frame(x,y,z,k);float r=mix(iA.w,iB.w,v.w);vec3 c=mix(iA.xyz,iB.xyz,v.w);P=c+r*(x*v.x+y*v.y+z*v.z*k);N=normalize(x*v.x+y*v.y+z*v.z/max(k,.2));L=v.xyz;T=v.w;C1=vec4(i1.rgb,0);C2=i2;K=int(i1.a*255.+.5);gl_Position=view(P,Q,Wd);}`;
// the shadow: every limb laid flat along the light
const SV = HEAD + `uniform vec3 sunD;void main(){vec3 x,y,z;float k;frame(x,y,z,k);float r=mix(iA.w,iB.w,v.w);vec3 p=mix(iA.xyz,iB.xyz,v.w)+r*(x*v.x+y*v.y+z*v.z*k);p-=sunD*max(0.,(p.y-iF.w)/sunD.y);p.y=iF.w+.02;vec2 Q;float w;gl_Position=view(p,Q,w);}`;
const SF = `out vec4 o;void main(){o=vec4(1);}`;
const FS = (NOISE, DARK) => `in vec3 P,N,L;in vec4 C1,C2;in vec2 Q;in float Wd,T;flat in int K;out vec4 o;uniform sampler2D dep,hd,inf;uniform vec3 cam,sunD,sunC,skyC,bnc,hor,zen;uniform float night;
${NOISE}
${DARK}
vec3 env(vec3 d){vec3 s=mix(hor*1.12,zen*.82,pow(clamp(d.y,0.,1.),.50));return mix(vec3(.13,.125,.12),s,smoothstep(-.06,.05,d.y));}
void main(){if(all(greaterThan(Q,vec2(0)))&&all(lessThan(Q,vec2(1)))){float z=texture(dep,Q).r*2.-1.,w=2./(1.002-z);if(Wd>w+.45)discard;}
 vec3 V=normalize(cam-P),n=normalize(N),c=lin(C1.rgb),c2=lin(C2.rgb);if(dot(n,V)<0.)n=-n;float sh=mix(.10,1.,textureLod(hd,clamp(Q,0.,1.),1.).a),F=.03,gl=.12,sp=.25,fr;
 if(K==6){o=vec4(C1.rgb*1.2,1);return;}
 float y=L.y+T*2.;// along the limb
 if(K==1||K==7){float w=vn(vec2(P.x+P.z,P.y*2.2)*13.+C2.a*70.)-.5,u=vn(vec2(P.z-P.x*1.3,P.y*1.2)*27.+C2.a*31.)-.5;n=normalize(n+vec3(w,u*.7,w-u)*.55);c*=.90+.22*u;if(K==1){c=mix(c,c2,smoothstep(.80,.86,L.x)*.9);float b=smoothstep(.05,.0,abs(T-.86)-.035);c=mix(c,vec3(.66,.68,.66),b*.8);}else{float y=T+max(0.,L.y)*.4;c=mix(c,c2,smoothstep(.62,.68,y)*step(.5,1.-step(C2.r,.2)));c=mix(c,vec3(.02),smoothstep(.10,.05,abs(T-.02)));if(C2.r>.2&&L.z<-.2){float k=smoothstep(.05,.03,abs(T-.42)-.10)*smoothstep(.05,.03,abs(L.x)-.42);c=mix(c,vec3(.80),k*.9);}}}
 else if(K==2){c*=.85+.3*vn(P.xz*31.);gl=.25;}
 else if(K==3){vec3 q=normalize(L);float vz=smoothstep(.30,.36,q.y)*smoothstep(.40,.34,abs(q.z-.04)),st=smoothstep(.20,.15,abs(q.x))*step(q.y,.34);c=mix(c,c2,st);if(vz>.5){c=vec3(.006,.009,.014);sp=1.6;}F=mix(.06,.16,vz);gl=1.;}
 else if(K==4){F=.38;gl=.6;sp=.8;c*=.55;}
 else if(K==5){float b=smoothstep(.06,.0,abs(T-.5)-.16);c=mix(c,c2,b);F=.07;gl=.8;sp=.8;c*=.88+.2*vn(P.xy*19.);}
 float am=mix(.40,1.,clamp(n.y*.5+.5,0.,1.));vec3 R=reflect(-V,n);fr=pow(1.-max(0.,dot(n,V)),5.);F=F+(1.-F)*(K==1||K==2||K==7?.10:.6)*fr;
 vec3 L0=sunC*max(0.,dot(n,sunD))*sh+(skyC*(.55+.45*n.y)+bnc*(.5-.5*n.y)+.12)*am;c*=L0*.78;c=mix(c,env(R)*(.42+.58*sh),F*gl);float rs=max(0.,dot(R,sunD));c+=vec3(1.,.94,.82)*(pow(rs,150.)*4.*sp+pow(rs,16.)*.10*gl)*sh*max(gl,.15);
 c=tone(c);if(night>.5)c*=dark(textureLod(inf,clamp(Q,0.,1.),0.).a);o=vec4(c,1);}`;
return { build, mesh, pack, SIZE, VS, FS, SV, SF, TEAMS, reset: () => mem.clear() };
})();
if (typeof module !== "undefined") module.exports = CREW;
