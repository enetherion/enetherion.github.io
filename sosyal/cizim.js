// Enetherion · gerçekçi çizim yardımcıları (simülasyonlar için). Dış görsel kullanmaz; her şey kodla üretilir.
// window.Cizim: noise3, sphere, planet, stars, glow, sun, rod, metalBall
(() => {
  // ---------- 3B değer gürültüsü (küre yüzeyinde dikişsiz doku için)
  const P = new Uint8Array(512);
  { const p = [...Array(256).keys()]; let s = 1337; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
  // Perlin "improved noise" (gradyan gürültü): değer gürültüsünün köşeli görüntüsünü vermez
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  function grad(hh, x, y, z) { const h = hh & 15, u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
  function noise3(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
    const n = lerp(lerp(lerp(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), lerp(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
                   lerp(lerp(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), lerp(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
    return n * 0.5 + 0.5;
  }
  // her oktavda eksenleri döndür: ızgara izleri kaybolur
  function fbm(x, y, z, oct = 5) {
    let a = 0.5, s = 0, n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * noise3(x, y, z); n += a; a *= 0.5;
      const nx = 0.0 * x + 1.6 * y + 1.2 * z, ny = -1.6 * x + 0.72 * y - 0.96 * z, nz = -1.2 * x - 0.96 * y + 1.28 * z;
      x = nx + 3.1; y = ny + 1.7; z = nz + 5.3;
    }
    return s / n;
  }

  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const NORM = document.createElement("canvas").getContext("2d");
  const hex = (c) => { if (c[0] !== "#") { NORM.fillStyle = "#000"; NORM.fillStyle = c; c = NORM.fillStyle; if (c[0] !== "#") { const m = c.match(/[\d.]+/g) || [0, 0, 0]; return [+m[0], +m[1], +m[2]]; } } c = c.replace("#", ""); if (c.length === 3) c = [...c].map((x) => x + x).join(""); const n = parseInt(c, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  // ---------- EKRAN KARTI KATMANI (WebGL2): her çözünürlükte keskin alan ve gezegen çizimi
  // golge(kod) -> { ciz(ctx, x, y, w, h, uniformlar, dokular, oran) } ; WebGL yoksa null döner, sayfa kendi yedeğini çizer.
  // Gölgelendirici içinde: P = katmanın sol üstünden CSS pikseli, uBoy = katman boyu, uPx = bir aygıt pikselinin CSS boyu, renk = çıktı (önceden çarpılmış alfa).
  let GLC = null, gl = null, glNesil = 0, glYok = false;
  function glAl() {
    if (gl || glYok) return gl;
    GLC = document.createElement("canvas"); GLC.width = GLC.height = 4;
    gl = GLC.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) { glYok = true; return null; }
    glNesil++;
    GLC.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gl = null; }, { once: true });
    return gl;
  }
  const GLBAS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
in vec2 P; out vec4 renk; uniform vec2 uBoy; uniform float uPx; uniform sampler3D tG;
// B-spline (2. türevi sürekli) örnekleme: x = değer, yz = hücre başına eğim
vec3 bik(sampler2D t, vec2 p){ p-=0.5; vec2 i=floor(p),f=p-i; vec2 f2=f*f,f3=f2*f; ivec2 S=textureSize(t,0)-1;
 vec4 wx=vec4(1.-3.*f.x+3.*f2.x-f3.x,4.-6.*f2.x+3.*f3.x,1.+3.*f.x+3.*f2.x-3.*f3.x,f3.x)/6., wy=vec4(1.-3.*f.y+3.*f2.y-f3.y,4.-6.*f2.y+3.*f3.y,1.+3.*f.y+3.*f2.y-3.*f3.y,f3.y)/6.;
 vec4 dx=vec4(-(1.-f.x)*(1.-f.x),3.*f2.x-4.*f.x,1.+2.*f.x-3.*f2.x,f2.x)/2., dy=vec4(-(1.-f.y)*(1.-f.y),3.*f2.y-4.*f.y,1.+2.*f.y-3.*f2.y,f2.y)/2.;
 vec3 r=vec3(0.); for(int b=0;b<4;b++) for(int a=0;a<4;a++){ float v=texelFetch(t,clamp(ivec2(i)+ivec2(a-1,b-1),ivec2(0),S),0).r; r+=v*vec3(wx[a]*wy[b],dx[a]*wy[b],wx[a]*dy[b]); } return r; }
// aynı 16 örnekten değer, eğim ve Laplace (eğrilik) birlikte
vec4 bik2(sampler2D t, vec2 p){ p-=0.5; vec2 i=floor(p),f=p-i; vec2 f2=f*f,f3=f2*f; ivec2 S=textureSize(t,0)-1;
 vec4 wx=vec4(1.-3.*f.x+3.*f2.x-f3.x,4.-6.*f2.x+3.*f3.x,1.+3.*f.x+3.*f2.x-3.*f3.x,f3.x)/6., wy=vec4(1.-3.*f.y+3.*f2.y-f3.y,4.-6.*f2.y+3.*f3.y,1.+3.*f.y+3.*f2.y-3.*f3.y,f3.y)/6.;
 vec4 dx=vec4(-(1.-f.x)*(1.-f.x),3.*f2.x-4.*f.x,1.+2.*f.x-3.*f2.x,f2.x)/2., dy=vec4(-(1.-f.y)*(1.-f.y),3.*f2.y-4.*f.y,1.+2.*f.y-3.*f2.y,f2.y)/2.;
 vec4 ex=vec4(1.-f.x,3.*f.x-2.,1.-3.*f.x,f.x), ey=vec4(1.-f.y,3.*f.y-2.,1.-3.*f.y,f.y);
 vec4 r=vec4(0.); for(int b=0;b<4;b++) for(int a=0;a<4;a++){ float v=texelFetch(t,clamp(ivec2(i)+ivec2(a-1,b-1),ivec2(0),S),0).r; r+=v*vec4(wx[a]*wy[b],dx[a]*wy[b],wx[a]*dy[b],ex[a]*wy[b]+wx[a]*ey[b]); } return r; }
float bil(sampler2D t, vec2 p){ p-=.5; ivec2 i=ivec2(floor(p)),S=textureSize(t,0)-1; vec2 f=fract(p); return mix(mix(texelFetch(t,clamp(i,ivec2(0),S),0).r,texelFetch(t,clamp(i+ivec2(1,0),ivec2(0),S),0).r,f.x),mix(texelFetch(t,clamp(i+ivec2(0,1),ivec2(0),S),0).r,texelFetch(t,clamp(i+ivec2(1,1),ivec2(0),S),0).r,f.x),f.y); }
float hash1(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 hash3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float gur(vec3 p){ return textureLod(tG,p/16.,0.).r; }
const mat3 DON=mat3(0.,-.8,-.6,.8,.36,-.48,.6,-.48,.64);
float fbm(vec3 p,int o){ float a=.5,s=0.,n=0.; for(int i=0;i<o;i++){ s+=a*gur(p); n+=a; a*=.5; p=DON*p*2.03+vec3(3.1,1.7,5.3); } return s/n; }
`;
  const GLVS = `#version 300 es
uniform vec2 uBoy; out vec2 P; void main(){ vec2 a=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(a*2.-1.,0.,1.); P=vec2(a.x,1.-a.y)*uBoy; }`;
  function derle(kod) {
    const mkS = (tur, s) => { const o = gl.createShader(tur); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram(); gl.attachShader(p, mkS(gl.VERTEX_SHADER, GLVS)); gl.attachShader(p, mkS(gl.FRAGMENT_SHADER, GLBAS + kod)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), ad = a.name.replace("[0]", ""); u[ad] = { yer: gl.getUniformLocation(p, a.name), tur: a.type, dizi: a.size > 1 }; }
    return { p, u };
  }
  function doku(yuva, T) { // {data:Float32Array,w,h} ya da {resim}
    gl.activeTexture(gl.TEXTURE0 + yuva);
    if (T._n !== glNesil) { T._t = gl.createTexture(); T._n = glNesil; T._yeni = true; }
    gl.bindTexture(gl.TEXTURE_2D, T._t);
    if (T._yeni) { const F = T.resim ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, F); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, F); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, T.resim ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    if (T.resim) { if (T._yeni) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, T.resim); }
    else if (T._yeni || T._w !== T.w || T._h !== T.h) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, T.w, T.h, 0, gl.RED, gl.FLOAT, T.data); T._w = T.w; T._h = T.h; }
    else if (!T.sabit || T.taze) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, T.w, T.h, gl.RED, gl.FLOAT, T.data); }
    T._yeni = false; T.taze = false;
  }
  // 16 birimde tekrar eden Perlin gürültüsü, 64³ doku (birim başına 4 örnek; donanım aradeğerler)
  let GUR = null, GURT = null, gurN = -1;
  function gurDoku() {
    if (!GUR) {
      GUR = new Float32Array(64 ** 3); const h = (x, y, z) => P[P[P[x & 15] + (y & 15)] + (z & 15)]; let i = 0;
      for (let c = 0; c < 64; c++) for (let b = 0; b < 64; b++) for (let a = 0; a < 64; a++) {
        const x = (a + 0.5) / 4, y = (b + 0.5) / 4, z = (c + 0.5) / 4, X = x | 0, Y = y | 0, Z = z | 0, fx = x - X, fy = y - Y, fz = z - Z, u = fade(fx), v = fade(fy), w = fade(fz);
        GUR[i++] = 0.5 + 0.62 * lerp(lerp(lerp(grad(h(X, Y, Z), fx, fy, fz), grad(h(X + 1, Y, Z), fx - 1, fy, fz), u), lerp(grad(h(X, Y + 1, Z), fx, fy - 1, fz), grad(h(X + 1, Y + 1, Z), fx - 1, fy - 1, fz), u), v),
          lerp(lerp(grad(h(X, Y, Z + 1), fx, fy, fz - 1), grad(h(X + 1, Y, Z + 1), fx - 1, fy, fz - 1), u), lerp(grad(h(X, Y + 1, Z + 1), fx, fy - 1, fz - 1), grad(h(X + 1, Y + 1, Z + 1), fx - 1, fy - 1, fz - 1), u), v), w);
      }
    }
    gl.activeTexture(gl.TEXTURE7);
    if (gurN !== glNesil) {
      GURT = gl.createTexture(); gurN = glNesil; gl.bindTexture(gl.TEXTURE_3D, GURT); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, 64, 64, 64, 0, gl.RED, gl.FLOAT, GUR);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
    } else gl.bindTexture(gl.TEXTURE_3D, GURT);
  }
  function golge(kod) {
    let prg = null, nesil = 0;
    return {
      ciz(ctx, x, y, w, h, uni = {}, dok = {}, oran) {
        if (!glAl()) return false;
        if (nesil !== glNesil) { try { prg = derle(kod); } catch (e) { console.warn("gölgelendirici:", e.message); glYok = true; gl = null; return false; } nesil = glNesil; }
        oran = Math.max(0.3, (oran || Math.min(devicePixelRatio || 1, 2)) * window.Cizim.kalite);
        const gw = Math.max(1, Math.round(w * oran)), gh = Math.max(1, Math.round(h * oran));
        if (GLC.width < gw || GLC.height < gh) { GLC.width = Math.max(GLC.width, gw); GLC.height = Math.max(GLC.height, gh); }
        gl.viewport(0, GLC.height - gh, gw, gh); gl.useProgram(prg.p); gl.disable(gl.BLEND);
        if (prg.u.tG) { gurDoku(); gl.uniform1i(prg.u.tG.yer, 7); }
        const U = { uBoy: [w, h], uPx: w / gw, ...uni }; let yuva = 0;
        for (const k in dok) if (prg.u[k]) { doku(yuva, dok[k]); gl.uniform1i(prg.u[k].yer, yuva++); }
        for (const k in U) {
          const o = prg.u[k], v = U[k]; if (!o) continue;
          switch (o.tur) {
            case gl.FLOAT: o.dizi ? gl.uniform1fv(o.yer, v) : gl.uniform1f(o.yer, v); break;
            case gl.INT: case gl.BOOL: gl.uniform1i(o.yer, v); break;
            case gl.FLOAT_VEC2: gl.uniform2fv(o.yer, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(o.yer, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(o.yer, v); break;
          }
        }
        gl.enable(gl.SCISSOR_TEST); gl.scissor(0, GLC.height - gh - 2, gw + 2, gh + 2); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
        if (gl.isContextLost()) { gl = null; return false; }
        ctx.drawImage(GLC, 0, 0, gw, gh, x, y, w, h); return true;
      },
    };
  }

  // ---------- gezegen gölgelendiricisi: gerçek kıtalar, kraterler, bulutlar, atmosfer, güneş yüzeyi
  const DUNYA = window.DUNYA ? { resim: null } : null;
  if (DUNYA) { const im = new Image(); im.onload = () => { DUNYA.resim = im; PCACHE.clear(); TEK.clear(); }; im.src = window.DUNYA; }
  const GEZ = [0, 1, 2, 3].map((T) => golge(`#define uTur ${T}
uniform int uHarita; uniform float uR, uDon, uTohum, uAtmA, uTurb, uBuzul; uniform vec3 uIsik, uC1, uC2, uAtm; uniform sampler2D tKara;
#if uTur==1
// xyz = eğim, w = yükseklik
vec4 krater(vec3 p,float o){ vec3 i=floor(p-.5); vec4 s=vec4(0.); for(int k=0;k<8;k++){ vec3 c=i+vec3(k&1,(k>>1)&1,(k>>2)&1),r=hash3(c+uTohum); vec3 v=p-c-.25-.5*r.zxy; float R=.12+.30*r.z*r.z, l=max(length(v),1e-4), d=l/R, var=step(r.x,o);
 float ic=step(d,1.), t=clamp((d-.7)/.3,0.,1.), h=mix(.36*exp(-(d-1.)*5.),-(1.-d*d)*.55+.36*t*t*(3.-2.*t),ic), g=mix(-1.8*exp(-(d-1.)*5.),1.1*d+.36*6.*t*(1.-t)/.3,ic); float k2=smoothstep(1.9,1.4,d); s+=var*k2*vec4(v/l*g,h*R); } return s; }
#endif
void main(){
 vec2 q=(P-uBoy*.5)/uR; float r=length(q), aa=1.5*uPx/uR;
 float hale=uAtmA>0.? uAtmA*.6*exp(-max(0.,r-1.)*38.)*smoothstep(1.08,1.04,r):0.;
 vec3 L=normalize(uIsik);
 float hd=clamp(dot(vec3(q/max(r,1e-4),0.),L)*.7+.55,0.,1.);
 vec4 dis=vec4(uAtm*hale*hd,hale*hd*.6);
 if(r>1.+aa){ renk=dis; return; }
 vec3 n=vec3(q,sqrt(max(0.,1.-r*r))); float cr=cos(uDon),sr=sin(uDon);
 vec3 u=vec3(n.x*cr+n.z*sr,n.y,-n.x*sr+n.z*cr); vec3 col; vec3 N=n; float parla=0., gece=0., bul=0.;
 vec3 sd=vec3(uTohum*7.13);
#if uTur==0 // Dünya
  float lat=-asin(clamp(u.y,-1.,1.)), bo=atan(u.x,u.z); float e; float la=lat*57.2958, lo=bo*57.2958;
  if(uHarita==1){ vec2 uv=vec2(bo/6.2831853+.5,.5-lat/3.14159265); e=(textureLod(tKara,uv,0.).r*255.-128.)/12.+(fbm(u*38.,3)-.5)*.9; }
  else e=(.5+(fbm(u*1.5+sd,7)-.5)*2.2-.53)*30.;
  float yuk=fbm(u*7.+4.,6), nem=fbm(u*2.6+11.,4);
  #define KUR(a,b,c,d) exp(-pow((la-a)/b,2.)-pow((lo-c)/d,2.))
  float kurak=uHarita==1? clamp(KUR(23.,9.,10.,28.)*1.5+KUR(25.,9.,48.,14.)*1.3+KUR(-25.,8.,132.,13.)*1.3+KUR(42.,6.,85.,26.)+KUR(35.,7.,-109.,9.)+KUR(-23.,7.,19.,7.)+KUR(-24.,12.,-69.,3.5)+KUR(33.,6.,60.,12.)*.9+(nem-.5)*.9,0.,1.):clamp(nem*1.6-.5,0.,1.);
  float orman=clamp(1.-abs(abs(la)-0.)/14.,0.,1.);
  vec3 kara=mix(vec3(.21,.29,.11),vec3(.10,.21,.075),orman); kara=mix(kara,vec3(.26,.28,.17),smoothstep(50.,66.,abs(la))); kara=mix(kara,vec3(.70,.55,.34),kurak); kara=mix(kara,vec3(.42,.36,.27),smoothstep(.56,.72,yuk)*.8); kara*=.75+.55*yuk;
  float buz=uHarita==1? smoothstep(64.,70.,la)*smoothstep(-62.,-50.,lo)*smoothstep(-12.,-24.,lo)+smoothstep(-60.,-66.,la)+smoothstep(74.,80.,la)*.8:0.; buz=max(buz,smoothstep(76.,82.,abs(la+(yuk-.5)*16.)));
  kara=mix(kara,vec3(.90,.93,.97),clamp(buz,0.,1.));
  vec3 den=mix(vec3(.035,.17,.30),vec3(.012,.055,.16),smoothstep(0.,-7.,e)); den=mix(den,vec3(.88,.92,.96),smoothstep(77.,83.,la+(yuk-.5)*14.));
  float k=smoothstep(-.25,.25,e); col=mix(den,kara,k); parla=(1.-k)*.8;
  if(k>.02){ float d=.012; vec3 t=normalize(cross(u,vec3(0.,1.,.001))),b=cross(u,t); vec2 g=vec2(fbm((u+t*d)*7.+4.,5)-fbm((u-t*d)*7.+4.,5),fbm((u+b*d)*7.+4.,5)-fbm((u-b*d)*7.+4.,5))/(2.*d); N=normalize(u-(t*g.x+b*g.y)*.055*k); N=vec3(N.x*cr-N.z*sr,N.y,N.x*sr+N.z*cr); }
  vec3 w=vec3(fbm(u*2.2+20.,4),fbm(u*2.2+31.,4),fbm(u*2.2+47.,4))-.5; float c=fbm(u*vec3(2.6,4.2,2.6)+w*2.2+5.,7); c+=.05*cos(la*.105)-.02; bul=smoothstep(.485,.66,c); parla*=1.-bul;
  gece=k*(1.-bul)*smoothstep(.60,.78,fbm(u*46.,3))*(1.-kurak)*(1.-clamp(buz,0.,1.))*smoothstep(62.,45.,abs(la));
#elif uTur==1 // kayalık
  vec3 pp=u+sd; vec4 kk=krater(pp*1.7,.62)*vec4(1.,1.,1.,.6)+krater(pp*3.9+4.,.75)*vec4(1.,1.,1.,.26)+krater(pp*8.3+9.,.85)*vec4(.9,.9,.9,.12)+krater(pp*17.+2.,.75)*vec4(.7,.7,.7,.06)+krater(pp*35.,.8)*vec4(.45,.45,.45,.03);
 float d=max(.006,uPx/uR), f0=fbm(pp*4.,7); vec3 gf=vec3(fbm((pp+vec3(d,0,0))*4.,7),fbm((pp+vec3(0,d,0))*4.,7),fbm((pp+vec3(0,0,d))*4.,7))-f0; vec3 g=kk.xyz*uTurb*1.5+gf/d*.13; g-=u*dot(g,u); float h=kk.w+(f0-.5)*.3; N=normalize(u-g*.36); N=vec3(N.x*cr-N.z*sr,N.y,N.x*sr+N.z*cr);
  float m=smoothstep(.38,.62,fbm(u*1.6+sd+9.,5)); col=mix(uC1,uC2,clamp(.1+.9*m+h*.5,0.,1.))*(.85+.3*fbm(u*24.,3));
  if(uBuzul>0.) col=mix(col,vec3(.93,.92,.90),smoothstep(.87,.93,abs(u.y)+(fbm(u*8.,4)-.5)*.16));
#elif uTur==2 // bantlı gaz devi / bulutlu
  vec3 w=vec3(fbm(u*vec3(2.,6.,2.)+sd,5),fbm(u*vec3(3.,9.,3.)+sd+7.,5),0.)-.5; float y=u.y+w.x*.10*uTurb;
  float t=.5+.28*sin(y*17.+sd.x)+.20*sin(y*37.+2.+sd.x)+(fbm(vec3(u.x*1.4,y*13.,u.z*1.4)+w*1.8*uTurb+sd,6)-.5)*1.1; col=mix(uC1,uC2,clamp(t,0.,1.)); col*=.9+.2*fbm(vec3(u.x*5.,y*60.,u.z*5.)+w*3.,4);
  if(uBuzul>1.){ vec2 k=vec2(atan(u.x,u.z)-.45,u.y-.34); float s=length(k*vec2(1.,2.1))/.27; float sp=fbm(vec3(k*20.,s*3.),4); col=mix(col,vec3(.66,.29,.17)*(.85+.4*sp),smoothstep(1.,.75,s)*.85); col=mix(col,uC2,smoothstep(.2,0.,abs(s-1.08))*.5); }
#else // yıldız yüzeyi: taneciklenme + kenar kararması
  float m=n.z; float g=fbm(u*16.+sd,4), leke=smoothstep(.69,.74,fbm(u*3.2+sd,5))*smoothstep(.75,.3,abs(u.y)); float I=(1.-.62*(1.-m))*(.90+.42*(g-.42))*(1.-.45*leke); I*=1.+.12*smoothstep(.6,.8,fbm(u*6.+3.,4));
  col=mix(uC1,vec3(1.,.985,.94),smoothstep(.55,1.05,I)*.85)*min(1.25,I*1.12); float ka=1.-smoothstep(1.-aa,1.+aa,r); renk=vec4(min(col,1.)*ka,ka);
#endif
#if uTur!=3
 float D=dot(N,L), D0=dot(n,L); float dif=max(0.,D)*smoothstep(-.06,.14,D0); vec3 isi=vec3(.018)+vec3(1.18,1.13,1.06)*pow(dif,.88);
 vec3 o=pow(col,vec3(.62))*isi;
#if uTur==0
 { float cd=pow(max(0.,D0),.85); o=mix(o,vec3(1.,1.,1.02)*(cd*1.02+.012),bul*.93); vec3 hv=normalize(L+vec3(0,0,1)); o+=vec3(1.,.93,.8)*parla*pow(max(0.,dot(n,hv)),90.)*.65*step(0.,D0); o+=vec3(1.,.72,.35)*gece*smoothstep(.04,-.12,D0)*.75; o=mix(o,vec3(1.,.55,.3)*.6,smoothstep(.12,0.,abs(D0-.02))*.10); }
#endif
 if(uAtmA>0.){ float k=pow(1.-n.z,2.6)*uAtmA*1.5*smoothstep(-.22,.45,D0); o=mix(o,uAtm,clamp(k,0.,.9)); }
 float ka=1.-smoothstep(1.-aa,1.+aa,r); renk=vec4(min(o,1.)*ka,ka)+dis*(1.-ka);
#endif
}`));
  const TEK = new Map();
  function gezegenGL(c, S, W, p, type, opt) {
    const x = c.getContext("2d"), v = (a) => [a[0] / 255, a[1] / 255, a[2] / 255], tur = type === "sun" ? 3 : p.kind === "earth" ? 0 : p.kind === "rock" ? 1 : 2;
    x.clearRect(0, 0, W, W);
    return GEZ[tur].ciz(x, 0, 0, W, W, { uR: S / 2, uHarita: DUNYA && DUNYA.resim ? 1 : 0, uDon: opt.rot || 0, uTohum: opt.seed || 0, uAtmA: p.atmA || 0, uTurb: p.turb || 1, uBuzul: p.spot ? 2 : p.cap ? 1 : 0, uIsik: opt.light || [-0.55, -0.45, 0.7], uC1: v(p.c1 || [0, 0, 0]), uC2: v(p.c2 || [0, 0, 0]), uAtm: v(p.atm || [0, 0, 0]) }, DUNYA && DUNYA.resim ? { tKara: DUNYA } : {}, 1);
  }

  // ---------- ışıklı küre sprite'ı (parçacık, sarkaç topu, gezegen-nokta)
  const SPH = new Map();
  function sphereSprite(r, color, opt = {}) {
    const R = Math.max(2, Math.round(r * 2) / 2), key = R + color + (opt.metal ? "m" : "") + (opt.glow || 0);
    let c = SPH.get(key); if (c) return c;
    const pad = Math.ceil(R * (opt.glow ? 1.8 : 0.25)) + 2, S = Math.ceil(R * 2 + pad * 2), k = Math.max(2, Math.min(4, Math.ceil(devicePixelRatio || 1)));
    c = mk(S * k, S * k); const x = c.getContext("2d"); x.scale(k, k);
    const cx = S / 2, cy = S / 2, base = hex(color);
    if (opt.glow) { const g = x.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * (1 + opt.glow)); g.addColorStop(0, rgba(base, 0.35)); g.addColorStop(1, rgba(base, 0)); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * (1 + opt.glow), 0, 7); x.fill(); }
    const lx = cx - R * 0.38, ly = cy - R * 0.42;
    const g = x.createRadialGradient(lx, ly, R * 0.05, cx, cy, R);
    if (opt.metal) {
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.12, rgba(mix(base, [255, 255, 255], 0.75), 1));
      g.addColorStop(0.45, rgba(base, 1)); g.addColorStop(0.82, rgba(mix(base, [0, 0, 0], 0.65), 1)); g.addColorStop(1, rgba(mix(base, [0, 0, 0], 0.4), 1));
    } else {
      g.addColorStop(0, rgba(mix(base, [255, 255, 255], 0.55), 1)); g.addColorStop(0.35, rgba(base, 1));
      g.addColorStop(0.85, rgba(mix(base, [0, 0, 0], 0.55), 1)); g.addColorStop(1, rgba(mix(base, [0, 0, 0], 0.7), 1));
    }
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    // yansıyan ortam ışığı (alt kenarda ince ışık)
    const rim = x.createRadialGradient(cx + R * 0.3, cy + R * 0.45, R * 0.2, cx, cy, R);
    rim.addColorStop(0.7, "rgba(255,255,255,0)"); rim.addColorStop(1, "rgba(160,180,220,.18)");
    x.fillStyle = rim; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    c.half = S / 2; SPH.set(key, c); if (SPH.size > 400) SPH.delete(SPH.keys().next().value);
    return c;
  }
  function sphere(ctx, x, y, r, color, opt) { const s = sphereSprite(r, color, opt); ctx.drawImage(s, x - s.half, y - s.half, s.half * 2, s.half * 2); }

  // ---------- gezegen dokusu (ortografik küre, ışık ve atmosfer)
  const PAL = {
    earth: { kind: "earth", atm: [110, 170, 255], atmA: 0.55 },
    moon: { kind: "rock", c1: [84, 83, 84], c2: [176, 172, 166], turb: 1, crater: true, atmA: 0 },
    mars: { kind: "rock", c1: [120, 50, 28], c2: [214, 128, 82], atm: [255, 170, 130], atmA: 0.18, turb: 0.38, cap: true },
    rock: { kind: "rock", c1: [80, 72, 66], c2: [176, 160, 142], crater: true, atmA: 0 },
    venus: { kind: "band", c1: [196, 160, 100], c2: [240, 218, 170], atm: [255, 225, 170], atmA: 0.3, turb: 0.6 },
    jupiter: { kind: "band", c1: [150, 105, 70], c2: [236, 214, 182], atm: [255, 230, 200], atmA: 0.15, turb: 1.2, spot: true },
    saturn: { kind: "band", c1: [190, 160, 110], c2: [238, 222, 180], atm: [255, 236, 200], atmA: 0.15, turb: 0.5 },
    ice: { kind: "band", c1: [90, 150, 190], c2: [190, 230, 240], atm: [170, 220, 255], atmA: 0.35, turb: 0.25 },
  };
  const PCACHE = new Map(); let pAlan = 0;
  function sakla(key, c) { PCACHE.set(key, c); pAlan = 0; for (const q of PCACHE.values()) pAlan += q.width * q.height; while (PCACHE.size > 1 && (PCACHE.size > 120 || pAlan > 12e6)) { const [k, q] = PCACHE.entries().next().value; pAlan -= q.width * q.height; PCACHE.delete(k); } }
  function planet(size, type = "earth", opt = {}) {
    const S = Math.max(16, Math.min(2048, Math.round(size))), rot = opt.rot || 0, key = type + S + "|" + (opt.light || "") + "|" + Math.round(rot * 100) + "|" + (opt.seed || 0) + (opt.color || "");
    const tek = opt.tek && TEK.get(opt.tek); if (tek && tek.key === key) return tek;
    let c = PCACHE.get(key); if (c) return c;
    let p = type === "sun" ? { kind: "sun", c1: hex(opt.color || "#ffb84a") } : PAL[type];
    if (!p && /^#/.test(type)) { const c0 = hex(type); p = { kind: "band", c1: mix(c0, [0, 0, 0], 0.45), c2: mix(c0, [255, 255, 255], 0.35), atm: mix(c0, [255, 255, 255], 0.5), atmA: 0.25, turb: 0.7 }; }
    p = p || PAL.rock;
    const pad = Math.round(S * 0.08), W = S + pad * 2;
    c = tek && tek.width === W ? tek : mk(W, W); c.R = S / 2; c.half = W / 2; c.key = key;
    if (gezegenGL(c, S, W, p, type, opt)) { if (opt.tek) TEK.set(opt.tek, c); else sakla(key, c); return c; }
    if (p.kind === "sun") p = { kind: "band", c1: p.c1, c2: [255, 250, 235], atmA: 0, turb: 1 };
    if (S > 512) return planet(512, type, { ...opt, tek: null });
    const x = c.getContext("2d"); const img = x.createImageData(W, W), d = img.data;
    const R = S / 2, cx = W / 2, cy = W / 2, L = opt.light || [-0.55, -0.45, 0.7], ln = Math.hypot(...L), lx = L[0] / ln, ly = L[1] / ln, lz = L[2] / ln;
    const sd = (opt.seed || 0) * 7.13, cr = Math.cos(rot), sr = Math.sin(rot);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const nx = (i + 0.5 - cx) / R, ny = (j + 0.5 - cy) / R, r2 = nx * nx + ny * ny; if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2);
      // dönen gezegen: y ekseni etrafında döndür
      const ux = nx * cr + nz * sr, uz = -nx * sr + nz * cr, uy = ny;
      let col;
      if (p.kind === "earth") {
        const lat = Math.abs(uy);
        const wx = fbm(ux * 1.2 + 9, uy * 1.2, uz * 1.2, 3) - 0.5, wy = fbm(ux * 1.2, uy * 1.2 + 9, uz * 1.2, 3) - 0.5;
        const e = 0.5 + (fbm(ux * 1.5 + wx * 1.4 + sd, uy * 1.5 + wy * 1.4, uz * 1.5, 7) - 0.5) * 2.2;
        const land = e > 0.53;
        if (lat + (fbm(ux * 6, uy * 6, uz * 6, 3) - 0.5) * 0.25 > 0.9) col = [232, 238, 244];
        else if (land) {
          const m = 0.5 + (fbm(ux * 5 + 3, uy * 5, uz * 5, 4) - 0.5) * 2, arid = Math.max(0, 1 - Math.abs(uy - 0.0) * 2.2) * (m > 0.5 ? 1 : 0.4);
          col = mix(mix([52, 92, 44], [102, 124, 64], m), [184, 152, 104], Math.min(1, arid * 0.9));
          col = mix(col, [120, 112, 98], Math.max(0, (e - 0.62) * 3));
        } else { const dpt = Math.min(1, (0.52 - e) * 4); col = mix([28, 82, 140], [8, 26, 66], dpt); }
        const cl = 0.5 + (fbm(ux * 2.6 + 11 + wy, uy * 5 + 4, uz * 2.6 + wx, 6) - 0.5) * 2.4;
        const cloud = Math.max(0, Math.min(1, (cl - 0.55) * 3.2));
        col = mix(col, [245, 247, 250], cloud * 0.85);
      } else if (p.kind === "band") {
        const t = 0.5 + (fbm(ux * 0.8 * p.turb + sd, uy * 9, uz * 0.8 * p.turb, 4) - 0.5) * 1.6 + 0.2 * Math.sin(uy * 14 + (fbm(ux * 2, uy * 3, uz * 2, 3) - 0.5) * 10 * p.turb);
        col = mix(p.c1, p.c2, Math.max(0, Math.min(1, t + 0.15)));
        if (p.spot) { const dx = ux - 0.35, dy = uy - 0.32; const sp = Math.exp(-(dx * dx * 18 + dy * dy * 70)); col = mix(col, [176, 82, 52], sp * 0.8); }
      } else {
        let t = 0.5 + (fbm(ux * 2.2 + sd, uy * 2.2, uz * 2.2, 6) - 0.5) * 2.2;
        if (p.crater) { const cn = 0.5 + (fbm(ux * 9 + 5, uy * 9, uz * 9, 3) - 0.5) * 2.2; t -= Math.max(0, cn - 0.66) * 1.4; t += Math.max(0, 0.34 - cn) * 0.6; }
        col = mix(p.c1, p.c2, Math.max(0, Math.min(1, t * 1.25 - 0.1)));
        if (p.cap && Math.abs(uy) > 0.88) col = [236, 230, 224];
      }
      // ışık (Lambert + yumuşak gece tarafı) ve okyanus parlaması
      const dif = nx * lx + ny * ly + nz * lz; let k = Math.max(0, dif); k = 0.04 + 0.96 * Math.pow(k, 0.85);
      let r = col[0] * k, g = col[1] * k, b = col[2] * k;
      if (p.kind === "earth" && lz < 0.99) { const hz = 2 * dif * nz - lz; const spec = Math.pow(Math.max(0, hz), 40) * 0.35; r += 255 * spec; g += 240 * spec; b += 220 * spec; }
      // kenarda atmosfer
      if (p.atmA) { const rim = Math.pow(1 - nz, 2.2) * p.atmA * Math.max(0.15, dif + 0.3); r += (p.atm[0] - r) * rim; g += (p.atm[1] - g) * rim; b += (p.atm[2] - b) * rim; }
      const o = (j * W + i) * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b;
      const edge = Math.min(1, (1 - Math.sqrt(r2)) * R * 1.5); d[o + 3] = 255 * edge;
    }
    x.putImageData(img, 0, 0);
    if (p.atmA) { // dış hale
      const g = x.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.08); const a = p.atm;
      g.addColorStop(0, rgba(a, p.atmA * 0.55)); g.addColorStop(1, rgba(a, 0));
      x.globalCompositeOperation = "destination-over"; x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 1.08, 0, 7); x.fill(); x.globalCompositeOperation = "source-over";
    }
    sakla(key, c); return c;
  }
  function drawPlanet(ctx, x, y, r, type, opt = {}) {
    if (opt.dir != null) { // ışık yönü değişken: önden aydınlatılmış dokuyu çiz, gölgeyi üstüne döndürerek koy
      const o2 = { ...opt, light: [0, 0, 1] }; delete o2.dir;
      drawPlanet(ctx, x, y, r, type, o2);
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r * 1.001, 0, 7); ctx.clip();
      const dx = Math.cos(opt.dir), dy = Math.sin(opt.dir);
      const g = ctx.createLinearGradient(x + dx * r, y + dy * r, x - dx * r, y - dy * r);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.42, "rgba(0,0,0,.05)"); g.addColorStop(0.6, "rgba(2,3,6,.72)"); g.addColorStop(1, "rgba(2,3,6,.93)");
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore(); return;
    }
    const need = r * 2 * Math.min(3, devicePixelRatio || 1);
    const q = need <= 64 ? 64 : need <= 128 ? 128 : need <= 256 ? 256 : need <= 512 ? 512 : need <= 1024 ? 1024 : 2048; // birkaç sabit boyut: yakınlaştırırken yeniden üretme yok
    const c = planet(q, type, opt); const s = r / c.R; ctx.drawImage(c, x - c.half * s, y - c.half * s, c.half * 2 * s, c.half * 2 * s);
  }

  // ---------- yıldız alanı (gerçek renk sıcaklıkları, birkaç parlak yıldız, hafif bulutsu)
  function stars(w, h, opt = {}) {
    const k = Math.min(3, devicePixelRatio || 1), c = mk(Math.round(w * k), Math.round(h * k)), x = c.getContext("2d"); x.scale(k, k); c.w = w; c.h = h; let s = opt.seed || 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    x.fillStyle = opt.bg || "#050608"; x.fillRect(0, 0, w, h);
    if (opt.nebula !== false) for (let i = 0; i < 3; i++) {
      const nx = rnd() * w, ny = rnd() * h, g = x.createRadialGradient(nx, ny, 0, nx, ny, Math.max(w, h) * (0.3 + rnd() * 0.4));
      const col = [[60, 70, 120], [90, 50, 80], [40, 80, 90]][i]; g.addColorStop(0, rgba(col, 0.07)); g.addColorStop(1, rgba(col, 0));
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    const TEMP = [[155, 176, 255], [202, 215, 255], [248, 247, 255], [255, 244, 234], [255, 210, 161], [255, 204, 111]];
    const n = Math.round(w * h * (opt.density || 0.00045));
    for (let i = 0; i < n; i++) {
      const m = Math.pow(rnd(), 3.2), r = 0.35 + m * 1.3, col = TEMP[Math.floor(rnd() * TEMP.length)], a = 0.25 + m * 0.75, px = rnd() * w, py = rnd() * h;
      x.fillStyle = rgba(col, a); x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
      if (m > 0.75) { const g = x.createRadialGradient(px, py, 0, px, py, r * 3.5); g.addColorStop(0, rgba(col, 0.22)); g.addColorStop(1, rgba(col, 0)); x.fillStyle = g; x.beginPath(); x.arc(px, py, r * 3.5, 0, 7); x.fill(); }
    }
    return c;
  }

  function glow(ctx, x, y, r, color, a = 0.5) { const c = hex(color), g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }

  // ---------- yıldız (güneş): sıcak çekirdek, kenar kararması, korona
  function sun(ctx, x, y, r, color = "#ffd27a", rot = 0) {
    ctx.save(); ctx.globalCompositeOperation = "lighter"; glow(ctx, x, y, r * 6, "#ff9c3a", 0.08); glow(ctx, x, y, r * 2.4, "#ffb050", 0.38); glow(ctx, x, y, r * 1.35, "#fff2cf", 0.5); ctx.restore();
    const c = hex(color); drawPlanet(ctx, x, y, r, "sun", { color: `rgb(${mix(c, [255, 120, 20], 0.35).map(Math.round)})`, seed: 1, rot });
  }

  // ---------- metal çubuk (sarkaç kolu vb.)
  function rod(ctx, x1, y1, x2, y2, w = 4, color = "#b8bcc4") {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w / 2, ny = dx / L * w / 2, c = hex(color);
    const g = ctx.createLinearGradient(x1 + nx, y1 + ny, x1 - nx, y1 - ny);
    g.addColorStop(0, rgba(mix(c, [0, 0, 0], 0.55), 1)); g.addColorStop(0.35, rgba(mix(c, [255, 255, 255], 0.55), 1)); g.addColorStop(0.6, rgba(c, 1)); g.addColorStop(1, rgba(mix(c, [0, 0, 0], 0.6), 1));
    ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = w + 2; ctx.beginPath(); ctx.moveTo(x1, y1 + 2); ctx.lineTo(x2, y2 + 2); ctx.stroke();
    ctx.strokeStyle = g; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }

  // Işık çizgileri: ekran kartında kesirli toplanır. Her çizgi parlak çekirdekli yumuşak bir ışındır; renkler kayıpsız
  // toplanıp sonunda göz gibi sıkıştırılır. A: çizgi başına 8 sayı (x1,y1,x2,y2,r,g,b,kalınlık); iki uç aynıysa nokta.
  let IG;
  function isik(ctx, W, H, A, n, s = {}) {
    if (IG === undefined) IG = (() => {
      const c = document.createElement("canvas"), g = c.getContext("webgl2", { antialias: false, depth: false, premultipliedAlpha: true });
      if (!g || !(g.getExtension("EXT_color_buffer_float") || g.getExtension("EXT_color_buffer_half_float"))) return null;
      const prog = (vs, fs) => { const p = g.createProgram(); for (const [t, k] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const o = g.createShader(t); g.shaderSource(o, "#version 300 es\nprecision highp float;\n" + k); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) { console.warn(g.getShaderInfoLog(o)); return null; } g.attachShader(p, o); } g.linkProgram(p); return p; };
      const p1 = prog(`layout(location=0) in vec4 s; layout(location=1) in vec4 k; uniform vec2 uB; out vec2 q; flat out float L,w; flat out vec3 c;
        void main(){ vec2 d=s.zw-s.xy; L=length(d); w=k.w; c=k.rgb; vec2 t=L>1e-3?d/L:vec2(1.,0.), n=vec2(-t.y,t.x); float m=w*3.2+12.; vec2 u=vec2(gl_VertexID&1,(gl_VertexID>>1)&1); bool nokta=L<1e-3;
        q=vec2(nokta?mix(-m,m,u.x):u.x*L, mix(-m,m,u.y)); vec2 p=s.xy+t*q.x+n*q.y; gl_Position=vec4(p/uB*vec2(2.,-2.)+vec2(-1.,1.),0.,1.); }`,
        `in vec2 q; flat in float L,w; flat in vec3 c; uniform float uHale; out vec4 o; void main(){ bool nokta=L<1e-3; float d=nokta?length(q):abs(q.y); float a=exp(-d*d/(w*w))+(nokta?0.:uHale*exp(-d/4.2)); o=vec4(c*a,1.); }`);
      const p2 = prog(`void main(){ gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.); }`,
        `uniform sampler2D t; uniform float uPoz; out vec4 o; void main(){ vec3 c=texelFetch(t,ivec2(gl_FragCoord.xy),0).rgb; float m=max(c.r,max(c.g,c.b)); c=1.-exp(-uPoz*c); c+=.18*vec3(smoothstep(1.2,4.,m)); c=min(c,1.); o=vec4(c,max(c.r,max(c.g,c.b))); }`);
      if (!p1 || !p2) return null;
      const vb = g.createBuffer(), va = g.createVertexArray(); g.bindVertexArray(va); g.bindBuffer(g.ARRAY_BUFFER, vb);
      for (const i of [0, 1]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, 16 * i); g.vertexAttribDivisor(i, 1); }
      return { c, g, p1, p2, vb, va, bos: g.createVertexArray(), fb: g.createFramebuffer(), tex: g.createTexture() };
    })();
    if (!IG || IG.g.isContextLost()) return false;
    const { c, g, p1, p2, vb, va, bos, fb, tex } = IG, k = ctx.canvas;
    if (c.width !== k.width || c.height !== k.height || !IG.hazir) {
      c.width = k.width; c.height = k.height; IG.hazir = true;
      g.bindTexture(g.TEXTURE_2D, tex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, c.width, c.height, 0, g.RGBA, g.HALF_FLOAT, null);
      for (const f of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, f, g.NEAREST);
      g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
    }
    g.viewport(0, 0, c.width, c.height);
    g.bindFramebuffer(g.FRAMEBUFFER, fb); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
    g.useProgram(p1); g.uniform2f(g.getUniformLocation(p1, "uB"), W, H); g.uniform1f(g.getUniformLocation(p1, "uHale"), s.hale ?? 0.055);
    g.bindVertexArray(va); g.bindBuffer(g.ARRAY_BUFFER, vb); g.bufferData(g.ARRAY_BUFFER, A.length > 8 * n ? A.subarray(0, 8 * n) : A, g.DYNAMIC_DRAW);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n); g.disable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.useProgram(p2); g.uniform1f(g.getUniformLocation(p2, "uPoz"), s.pozlama ?? 2.6); g.bindTexture(g.TEXTURE_2D, tex); g.bindVertexArray(bos); g.drawArrays(g.TRIANGLES, 0, 3);
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(c, 0, 0, W, H); ctx.restore();
    return true;
  }

  // ---------- otomatik kalite: kare hızı 28'in altında kalırsa çözünürlüğü basamak basamak düşürür (zayıf telefonlar)
  { let on = 0, n = 0, top = 0, bas = performance.now(); const K = [1, 0.7, 0.5, 0.35]; let i = 0; const say = (an) => { const d = an - on; on = an; if (!document.hidden && an - bas > 1200 && d > 0 && d < 3000) { top += d; n++; if (n >= 24 || top > 2500) { if (n > 1 && top / n > 36 && i < K.length - 1) { window.Cizim.kalite = K[++i]; bas = an - 700; dispatchEvent(new Event("kalite")); } n = top = 0; } } if (i < K.length - 1) requestAnimationFrame(say); }; requestAnimationFrame(say); document.addEventListener("visibilitychange", () => { n = top = 0; bas = performance.now(); }); }
  window.Cizim = { kalite: 1, golge, isik, noise3, fbm, sphere, sphereSprite, planet, drawPlanet, stars, glow, sun, rod, hex, mix, rgba };
})();
