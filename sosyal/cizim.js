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

  // ---------- ışıklı küre sprite'ı (parçacık, sarkaç topu, gezegen-nokta)
  const SPH = new Map();
  function sphereSprite(r, color, opt = {}) {
    const R = Math.max(2, Math.round(r * 2) / 2), key = R + color + (opt.metal ? "m" : "") + (opt.glow || 0);
    let c = SPH.get(key); if (c) return c;
    const pad = Math.ceil(R * (opt.glow ? 1.8 : 0.25)) + 2, S = Math.ceil(R * 2 + pad * 2), k = devicePixelRatio > 1 ? 2 : 1;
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
    moon: { kind: "rock", c1: [70, 70, 72], c2: [170, 168, 162], crater: true, atmA: 0 },
    mars: { kind: "rock", c1: [120, 50, 28], c2: [214, 128, 82], atm: [255, 170, 130], atmA: 0.18, cap: true },
    rock: { kind: "rock", c1: [80, 72, 66], c2: [176, 160, 142], crater: true, atmA: 0 },
    venus: { kind: "band", c1: [196, 160, 100], c2: [240, 218, 170], atm: [255, 225, 170], atmA: 0.3, turb: 0.6 },
    jupiter: { kind: "band", c1: [150, 105, 70], c2: [236, 214, 182], atm: [255, 230, 200], atmA: 0.15, turb: 1.2, spot: true },
    saturn: { kind: "band", c1: [190, 160, 110], c2: [238, 222, 180], atm: [255, 236, 200], atmA: 0.15, turb: 0.5 },
    ice: { kind: "band", c1: [90, 150, 190], c2: [190, 230, 240], atm: [170, 220, 255], atmA: 0.35, turb: 0.25 },
  };
  const PCACHE = new Map();
  function planet(size, type = "earth", opt = {}) {
    const S = Math.max(16, Math.min(512, Math.round(size))), rot = opt.rot || 0, key = type + S + "|" + (opt.light || "") + "|" + Math.round(rot * 50) + "|" + (opt.seed || 0);
    let c = PCACHE.get(key); if (c) return c;
    let p = PAL[type];
    if (!p && /^#/.test(type)) { const c0 = hex(type); p = { kind: "band", c1: mix(c0, [0, 0, 0], 0.45), c2: mix(c0, [255, 255, 255], 0.35), atm: mix(c0, [255, 255, 255], 0.5), atmA: 0.25, turb: 0.7 }; }
    p = p || PAL.rock;
    const pad = Math.round(S * 0.08), W = S + pad * 2;
    c = mk(W, W); const x = c.getContext("2d"); const img = x.createImageData(W, W), d = img.data;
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
    c.R = R; c.half = W / 2; PCACHE.set(key, c); if (PCACHE.size > 120) PCACHE.delete(PCACHE.keys().next().value);
    return c;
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
    const need = r * 2 * Math.min(2, devicePixelRatio || 1);
    const q = need <= 48 ? 48 : need <= 128 ? 128 : need <= 256 ? 256 : 512; // birkaç sabit boyut: yakınlaştırırken yeniden üretme yok
    const c = planet(q, type, opt); const s = r / c.R; ctx.drawImage(c, x - c.half * s, y - c.half * s, c.half * 2 * s, c.half * 2 * s);
  }

  // ---------- yıldız alanı (gerçek renk sıcaklıkları, birkaç parlak yıldız, hafif bulutsu)
  function stars(w, h, opt = {}) {
    const c = mk(w, h), x = c.getContext("2d"); let s = opt.seed || 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    x.fillStyle = opt.bg || "#050608"; x.fillRect(0, 0, w, h);
    if (opt.nebula !== false) for (let i = 0; i < 3; i++) {
      const g = x.createRadialGradient(rnd() * w, rnd() * h, 0, rnd() * w, rnd() * h, Math.max(w, h) * (0.3 + rnd() * 0.4));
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
  function sun(ctx, x, y, r, color = "#ffd27a") {
    const c = hex(color);
    glow(ctx, x, y, r * 5, color, 0.12); glow(ctx, x, y, r * 2.2, color, 0.35);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "#fffdf4"); g.addColorStop(0.55, rgba(mix(c, [255, 255, 255], 0.45), 1)); g.addColorStop(0.92, rgba(c, 1)); g.addColorStop(1, rgba(mix(c, [180, 60, 0], 0.4), 1));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }

  // ---------- metal çubuk (sarkaç kolu vb.)
  function rod(ctx, x1, y1, x2, y2, w = 4, color = "#b8bcc4") {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w / 2, ny = dx / L * w / 2, c = hex(color);
    const g = ctx.createLinearGradient(x1 + nx, y1 + ny, x1 - nx, y1 - ny);
    g.addColorStop(0, rgba(mix(c, [0, 0, 0], 0.55), 1)); g.addColorStop(0.35, rgba(mix(c, [255, 255, 255], 0.55), 1)); g.addColorStop(0.6, rgba(c, 1)); g.addColorStop(1, rgba(mix(c, [0, 0, 0], 0.6), 1));
    ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = w + 2; ctx.beginPath(); ctx.moveTo(x1, y1 + 2); ctx.lineTo(x2, y2 + 2); ctx.stroke();
    ctx.strokeStyle = g; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }

  window.Cizim = { noise3, fbm, sphere, sphereSprite, planet, drawPlanet, stars, glow, sun, rod, hex, mix, rgba };
})();
