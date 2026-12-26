// Enetherion · ortak deney iskeleti. Her deney yalnızca kendi fiziğini ve çizimini tanımlar: Deney({...})
// Düğmeler, ayarlar, ölçümler, hazır sahneler, paylaşım, iki dil, sabit adımlı zaman ve grafik buradan gelir.
(() => {
  const q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s);
  const YAZI = "'JetBrains Mono Variable','JetBrains Mono',monospace";
  const RENK = { altin: "#e9b45a", celik: "#9fd0df", kirmizi: "#e5675a", yesil: "#6fbf8f", ak: "#f1f0ec", soluk: "#8d9096", cizgi: "rgba(255,255,255,.12)" };
  const UI = { tr: { back: "← Tüm deneyler", pause: "Duraklat", play: "Devam et", reset: "Baştan", share: "Paylaş", olcum: "Ölçümler", ayar: "Ayarlar", hazir: "Hazır sahneler", hak: "Nasıl çalışır?", copied: "Bağlantı kopyalandı", copy: "Bağlantıyı kopyala:", sirada: "Sıradaki deneyler" },
    en: { back: "← All experiments", pause: "Pause", play: "Resume", reset: "Restart", share: "Share", olcum: "Measurements", ayar: "Settings", hazir: "Presets", hak: "How does it work?", copied: "Link copied", copy: "Copy the link:", sirada: "Try next" } };
  const DUZEY = { tr: ["", "İlkokul ve üstü", "Ortaokul ve üstü", "Lise ve üstü", "Üniversite"], en: ["", "Ages 7+", "Ages 11+", "Ages 15+", "University"] };
  const el = (ad, oz = {}, ...co) => { const e = document.createElement(ad); for (const k in oz) k === "class" ? (e.className = oz[k]) : k.startsWith("on") ? (e[k] = oz[k]) : e.setAttribute(k, oz[k]); e.append(...co); return e; };

  window.Deney = function (T) {
    const K = (window.DENEYLER || []).find((d) => d.id === T.id) || { ad: [T.id, T.id], oz: ["", ""], du: 2 };
    let L = q.get("lang") === "tr" || q.get("lang") === "en" ? q.get("lang") : (navigator.language || "").startsWith("tr") ? "tr" : "en";
    const D = window.dilCevir || ((x) => x); // es, pt, de, fr, ar: sosyal/dil.js
    const t = (a) => D(Array.isArray(a) ? a[L === "tr" ? 0 : 1] : typeof a === "function" ? a(S) : a);
    const A = T.ayar || {}, S = { T, v: {}, W: 0, H: 0, zaman: 0, durdu: false, hiz: 1, RENK, YAZI };
    for (const k in A) S.v[k] = A[k].d;

    // ---------- sayfa
    document.body.innerHTML = "";
    const cv = el("canvas", { id: "main" }), c = cv.getContext("2d"); S.c = c;
    const stage = el("div", { class: "stage", id: "stage" }, cv, el("div", { class: "hud" }, el("span", { id: "bilgi" }), el("span", { id: "hint" })));
    const panel = el("aside", { class: "panel" }), toast = el("div", { class: "toast", id: "toast" });
    document.body.append(el("div", { class: "app" }, stage, panel), toast);
    let msgT; S.mesaj = (m) => { toast.textContent = t(m); toast.classList.add("show"); clearTimeout(msgT); msgT = setTimeout(() => toast.classList.remove("show"), 2200); };

    // ---------- sayı ve yazı
    S.t = t; S.dil = () => L;
    const BIC = {}; // sayı biçimleyici pahalıdır: dil ve basamak başına bir kez kurulur
    S.f = (x, d = 2) => (Number.isFinite(x) ? (BIC[L + d] = BIC[L + d] || new Intl.NumberFormat(L === "tr" ? "tr-TR" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d })).format(x).replace("-", "−") : "–");
    S.us = (x, d = 2) => { if (!x) return "0"; const e = Math.floor(Math.log10(Math.abs(x))); return S.f(x / 10 ** e, d) + "×10" + String(e).split("").map((h) => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"[h === "-" ? 0 : +h + 1]).join(""); };
    S.yaz = (s, x, y, o = {}) => {
      if (L === "en" && s[0] === "%") s = s.replace(/^%([\d.,]+)$/, "$1%");
      c.save(); c.font = `${o.kal || 500} ${o.boy || 12}px ${o.font || YAZI}`; c.textBaseline = "middle"; const w = c.measureText(s).width, h = (o.boy || 12) + 8;
      const xx = o.hiza === "orta" ? x - w / 2 : o.hiza === "sag" ? x - w : x;
      const x2 = o.serbest ? xx : Math.max(4, Math.min(S.W - w - 4, xx));
      if (o.kutu) { c.fillStyle = "rgba(10,11,13,.84)"; c.beginPath(); c.roundRect(x2 - 6, y - h / 2, w + 12, h, 5); c.fill(); if (o.kutu !== 2) { c.strokeStyle = "rgba(255,255,255,.13)"; c.lineWidth = 1; c.stroke(); } }
      c.fillStyle = o.renk || "#c4c6ca"; c.fillText(s, x2, y + 0.5); c.restore(); return w;
    };
    S.ok = (x1, y1, x2, y2, o = {}) => {
      const d = Math.hypot(x2 - x1, y2 - y1); if (d < 2) return; const a = Math.atan2(y2 - y1, x2 - x1), k = o.kal || 3, b = Math.min(d, k * 3.6);
      c.save(); c.translate(x1, y1); c.rotate(a); c.fillStyle = o.renk || RENK.altin; c.beginPath(); c.moveTo(0, -k / 2); c.lineTo(d - b, -k / 2); c.lineTo(d - b, -k * 1.5); c.lineTo(d, 0); c.lineTo(d - b, k * 1.5); c.lineTo(d - b, k / 2); c.lineTo(0, k / 2); c.closePath(); c.fill(); c.restore();
      if (o.ad) S.yaz(o.ad, x2 + Math.cos(a) * 12, y2 + Math.sin(a) * 14, { renk: o.renk || RENK.altin, hiza: Math.cos(a) < -0.3 ? "sag" : Math.abs(Math.cos(a)) <= 0.3 ? "orta" : "", boy: 12 });
    };
    S.zemin = (y, x0 = 0, x1 = S.W, o = {}) => { const g = c.createLinearGradient(0, y, 0, y + (o.h || S.H - y)); g.addColorStop(0, o.r1 || "#24272c"); g.addColorStop(1, o.r2 || "#0d0f12"); c.fillStyle = g; c.fillRect(x0, y, x1 - x0, o.h || S.H - y); c.fillStyle = "rgba(255,255,255,.28)"; c.fillRect(x0, y, x1 - x0, 1); };
    // Malzeme bloğu: merkezde, döndürülmüş; ahşap, metal, buz, altın, plastik
    const MAL = { ahsap: ["#b98a55", "#7a5330"], metal: ["#c3c8cf", "#5e646d"], demir: ["#9aa0a8", "#43484f"], altin: ["#f3d27e", "#9a6a1e"], buz: ["#d7eef6", "#7fb0c6"], plastik: ["#d9785f", "#8c3c2b"], tas: ["#9c9a95", "#55534f"] };
    S.blok = (x, y, w, h, a = 0, m = "ahsap") => {
      const [r1, r2] = MAL[m] || MAL.ahsap; c.save(); c.translate(x, y); c.rotate(a);
      const g = c.createLinearGradient(-w / 2, -h / 2, w * 0.15, h / 2); g.addColorStop(0, r1); g.addColorStop(1, r2); c.fillStyle = g; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, Math.min(5, w * 0.08)); c.fill(); c.save(); c.clip();
      if (m === "ahsap") { c.strokeStyle = "rgba(60,34,14,.35)"; c.lineWidth = 1; for (let i = 1; i < 7; i++) { const yy = -h / 2 + (h * i) / 7; c.beginPath(); c.moveTo(-w / 2, yy); c.bezierCurveTo(-w / 5, yy + h * 0.05 * Math.sin(i * 2.1), w / 6, yy - h * 0.06 * Math.cos(i * 1.7), w / 2, yy + h * 0.02); c.stroke(); } }
      if (m === "buz") { c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 1; c.beginPath(); c.moveTo(-w * 0.3, -h / 2); c.lineTo(-w * 0.1, 0); c.lineTo(-w * 0.25, h * 0.3); c.moveTo(w * 0.3, h / 2); c.lineTo(w * 0.15, h * 0.1); c.stroke(); }
      c.fillStyle = "rgba(255,255,255,.22)"; c.fillRect(-w / 2, -h / 2, w, 1.5); c.fillRect(-w / 2, -h / 2, 1.5, h); c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(-w / 2, h / 2 - 1.5, w, 1.5); c.restore(); c.restore();
    };

    // Nokta dizisinden ya da y = f(x) işlevinden çizgi
    S.yol = (p, renk = RENK.altin, kal = 2, o = {}) => { if (!p.length) return; c.save(); c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); if (o.kapali) c.closePath(); if (o.dolgu) { c.fillStyle = o.dolgu; c.fill(); } if (kal) { c.strokeStyle = renk; c.lineWidth = kal; c.lineJoin = c.lineCap = "round"; c.setLineDash(o.kesik || []); if (p.length > 140 && !o.dolgu && !o.kesik && !o.kapali) for (let i = 0; i < p.length - 1; i += 60) { c.beginPath(); c.moveTo(p[i][0], p[i][1]); for (let j = i + 1; j <= i + 60 && j < p.length; j++) c.lineTo(p[j][0], p[j][1]); c.stroke(); } else c.stroke(); } c.restore(); };
    S.egri = (fn, x0, x1, renk, kal, o = {}) => { const p = []; for (let x = x0; x <= x1; x += o.adim || 1.5) p.push([x, fn(x)]); S.yol(p, renk, kal, o); };
    S.daire = (x, y, r, dolgu, cizgi, kal = 1.5) => { if (!(r > 0)) return; c.beginPath(); c.arc(x, y, r, 0, 7); if (dolgu) { c.fillStyle = dolgu; c.fill(); } if (cizgi) { c.strokeStyle = cizgi; c.lineWidth = kal; c.stroke(); } };
    // Yıldızlı gök: bir kez çizilir, sonra hazır görüntü basılır
    S.gok = (tohum = 5, bulut = false) => { const k = tohum + "|" + S.W + "|" + S.H; if (S._gk !== k) { S._gk = k; S._gc = Cizim.stars(S.W, S.H, { seed: tohum, nebula: bulut }); } c.drawImage(S._gc, 0, 0, S.W, S.H); };
    S.kutu = (x, y, w, h, r = 6, dolgu, cizgi, kal = 1.5) => { c.beginPath(); c.roundRect(x, y, w, h, r); if (dolgu) { c.fillStyle = dolgu; c.fill(); } if (cizgi) { c.strokeStyle = cizgi; c.lineWidth = kal; c.stroke(); } };
    S.gecis = (x, y, x2, y2, ...r) => { const g = c.createLinearGradient(x, y, x2, y2); r.forEach((q, i) => g.addColorStop(i / (r.length - 1), q)); return g; };
    S.insan = (x, y, h, renk = "#c9ccd2", o = {}) => { c.save(); c.translate(x, y); c.scale(o.ters ? -h / 100 : h / 100, h / 100); c.fillStyle = renk; c.beginPath(); c.arc(0, -90, 9.5, 0, 7); c.fill(); c.beginPath(); c.roundRect(-11, -78, 22, 40, 8); c.fill(); c.strokeStyle = renk; c.lineCap = "round"; c.lineWidth = 8; c.beginPath(); c.moveTo(-5.5, -42); c.lineTo(-6.5, -4); c.moveTo(5.5, -42); c.lineTo(6.5, -4); c.stroke(); c.lineWidth = 6; c.beginPath(); c.moveTo(-11, -72); c.lineTo(-15, -42); c.moveTo(11, -72); if (o.kol) c.lineTo(11 + 26 * Math.cos(o.kol), -72 - 26 * Math.sin(o.kol)); else c.lineTo(15, -42); c.stroke(); c.restore(); };
    // Dalga alanı: noktasal kaynakların toplamı bir kez hesaplanır, sonra her karede yalnızca evresi döner
    S.dalgaAlani = (gw, gh, K, k, o = {}) => {
      const re = new Float32Array(gw * gh), im = new Float32Array(gw * gh); let top = 1e-9;
      for (let j = 0, n = 0; j < gh; j++) for (let i = 0; i < gw; i++, n++) { let a = 0, b = 0; if (o.duz && o.duz(i, j)) { a = Math.cos(k * i); b = Math.sin(k * i); } else if (!o.bos || !o.bos(i, j)) for (const q of K) { const r = Math.hypot(i - q[0], j - q[1]) || 0.5, g = q[2] / Math.sqrt(Math.max(r, 1)), e = k * r + (q[3] || 0); a += g * Math.cos(e); b += g * Math.sin(e); } re[n] = a; im[n] = b; top = Math.max(top, Math.min(a * a + b * b, o.tavan || 1e9)); }
      const cv = document.createElement("canvas"); cv.width = gw; cv.height = gh; const x = cv.getContext("2d"), I = x.createImageData(gw, gh), m = 1 / Math.sqrt(top) * (o.kazanc || 1);
      return { re, im, gw, gh, siddet: (i, j) => { const n = (j | 0) * gw + (i | 0); return re[n] * re[n] + im[n] * im[n]; }, ciz(evre, X, Y, W, H, yalin) { const cs = Math.cos(evre), sn = Math.sin(evre), d = I.data; for (let n = 0, p = 0; n < re.length; n++, p += 4) { let v = yalin ? Math.min(1, Math.sqrt(re[n] * re[n] + im[n] * im[n]) * m) : Math.max(-1, Math.min(1, (re[n] * cs + im[n] * sn) * m)); if (yalin) { d[p] = 10 + 223 * v; d[p + 1] = 12 + 168 * v; d[p + 2] = 18 + 72 * v; } else if (v > 0) { d[p] = 12 + 221 * v; d[p + 1] = 16 + 170 * v; d[p + 2] = 22 + 80 * v; } else { d[p] = 12 + 30 * -v; d[p + 1] = 16 + 104 * -v; d[p + 2] = 22 + 138 * -v; } d[p + 3] = 255; } x.putImageData(I, 0, 0); c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; c.drawImage(cv, X, Y, W, H); c.restore(); } };
    };
    // Ses: yalnızca kullanıcı düğmeye basınca açılır; sayfa gizlenince susar
    { let B, ana; const T0 = {}; S.ses = { acik: false,
      ac() { if (!B) { B = new (window.AudioContext || window.webkitAudioContext)(); ana = B.createDynamicsCompressor(); ana.connect(B.destination); } B.resume(); this.acik = true; return B; },
      ton(ad, f, g = 0.1, tip = "sine") { if (!this.acik) return; let q = T0[ad]; if (!q) { const o = B.createOscillator(), k = B.createGain(); k.gain.value = 0; o.connect(k).connect(ana); o.frequency.value = f; o.start(); q = T0[ad] = { o, k }; } if (Array.isArray(tip)) { const s = tip.join(); if (q.s !== s) { q.s = s; q.o.setPeriodicWave(B.createPeriodicWave(new Float32Array(tip.length + 1), new Float32Array([0, ...tip]))); } } else if (q.s !== tip) { q.s = tip; q.o.type = tip; } q.o.frequency.setTargetAtTime(f, B.currentTime, 0.015); q.k.gain.setTargetAtTime(g, B.currentTime, 0.02); },
      vur(f, sure = 0.25, g = 0.15, tip = "sine", gec = 0) { if (!this.acik) this.ac(); const t0 = B.currentTime + gec, o = B.createOscillator(), k = B.createGain(); o.type = tip; o.frequency.value = f; k.gain.setValueAtTime(0, t0); k.gain.linearRampToValueAtTime(g, t0 + 0.008); k.gain.exponentialRampToValueAtTime(0.0005, t0 + sure); o.connect(k).connect(ana); o.start(t0); o.stop(t0 + sure + 0.05); },
      gurultu(sure = 0.06, g = 0.3, fr = 1500, gec = 0) { if (!this.acik) this.ac(); const n = Math.ceil(B.sampleRate * sure), b = B.createBuffer(1, n, B.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2; const s = B.createBufferSource(), q = B.createBiquadFilter(), k = B.createGain(); s.buffer = b; q.type = "bandpass"; q.frequency.value = fr; q.Q.value = 0.8; k.gain.value = g; s.connect(q).connect(k).connect(ana); s.start(B.currentTime + gec); },
      sus() { this.acik = false; for (const a in T0) { const q = T0[a]; q.k.gain.setTargetAtTime(0, B.currentTime, 0.02); q.o.stop(B.currentTime + 0.15); delete T0[a]; } }, cevir(fn) { if (this.acik) this.sus(); else { this.ac(); fn && fn(); } } };
      document.addEventListener("visibilitychange", () => { if (document.hidden && B && B.state === "running") B.suspend(); else if (B && S.ses.acik) B.resume(); }); }
    // Görünür ışığın yaklaşık rengi (nm → 0-255)
    S.dalga = (n) => { let r = 0, g = 0, b = 0; if (n < 440) { r = (440 - n) / 60; b = 1; } else if (n < 490) { g = (n - 440) / 50; b = 1; } else if (n < 510) { g = 1; b = (510 - n) / 20; } else if (n < 580) { r = (n - 510) / 70; g = 1; } else if (n < 645) { r = 1; g = (645 - n) / 65; } else r = 1; const f = n < 380 || n > 780 ? 0 : n < 420 ? 0.35 + 0.65 * (n - 380) / 40 : n > 700 ? 0.35 + 0.65 * (780 - n) / 80 : 1; return [r, g, b].map((x) => Math.round(255 * Math.pow(Math.max(0, Math.min(1, x)) * f, 0.8))); };
    // ---------- ölçek ve grafik
    S.bol = (oran = 0.32) => { const u = 44, b = 14, g = Math.max(110, Math.round((S.H - u) * oran)); return { sahne: { x: 0, y: 0, w: S.W, h: S.H - g - b }, grafik: { x: S.W < 560 ? 44 : 58, y: S.H - g + 8, w: S.W - (S.W < 560 ? 58 : 82), h: g - 40 } }; };
    S.olcek = (k, x0, x1, y0, y1, o = {}) => { let kx = k.w / (x1 - x0), ky = k.h / (y1 - y0); if (o.esit !== false) kx = ky = Math.min(kx, ky); const ox = k.x + (o.sol ? 0 : (k.w - kx * (x1 - x0)) / 2), oy = k.y + k.h - (o.alt ? 0 : (k.h - ky * (y1 - y0)) / 2); return { k: kx, ky, X: (x) => ox + (x - x0) * kx, Y: (y) => oy - (y - y0) * ky, x: (X) => x0 + (X - ox) / kx, y: (Y) => y0 + (oy - Y) / ky }; };
    const guzel = (a, n) => { const h = a / n, p = 10 ** Math.floor(Math.log10(h)), r = h / p; return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * p; };
    S.adimSec = guzel;
    S.grafik = (k, o) => {
      const [x0, x1] = o.x, [y0, y1] = o.y, X = (x) => k.x + ((x - x0) / (x1 - x0)) * k.w, Y = (y) => k.y + k.h - ((y - y0) / (y1 - y0)) * k.h;
      c.save(); c.fillStyle = "rgba(255,255,255,.018)"; c.fillRect(k.x, k.y, k.w, k.h); c.lineWidth = 1;
      const sx = o.xAdim || guzel(x1 - x0, Math.max(2, k.w / 80)), sy = o.yAdim || guzel(y1 - y0, Math.max(2, k.h / 34));
      const say = (v, s) => S.f(Math.abs(v) < s * 1e-6 ? 0 : v, Math.max(0, Math.min(4, -Math.floor(Math.log10(s) + 1e-9))));
      c.strokeStyle = "rgba(255,255,255,.07)";
      for (let x = Math.ceil(x0 / sx - 1e-9) * sx; x <= x1 + sx * 1e-6; x += sx) { c.beginPath(); c.moveTo(X(x), k.y); c.lineTo(X(x), k.y + k.h); c.stroke(); if (o.xYazi !== false) S.yaz((o.xBicim || say)(x, sx), X(x), k.y + k.h + 11, { hiza: "orta", boy: 10.5, renk: RENK.soluk }); }
      for (let y = Math.ceil(y0 / sy - 1e-9) * sy; y <= y1 + sy * 1e-6; y += sy) { c.beginPath(); c.moveTo(k.x, Y(y)); c.lineTo(k.x + k.w, Y(y)); c.stroke(); if (o.yYazi !== false) S.yaz((o.yBicim || say)(y, sy), k.x - 7, Y(y), { hiza: "sag", boy: 10.5, renk: RENK.soluk }); }
      if (y0 < 0 && y1 > 0) { c.strokeStyle = "rgba(255,255,255,.22)"; c.beginPath(); c.moveTo(k.x, Y(0)); c.lineTo(k.x + k.w, Y(0)); c.stroke(); }
      c.save(); c.beginPath(); c.rect(k.x, k.y - 1, k.w, k.h + 2); c.clip();
      for (const s of o.cizgi || []) {
        const p = s.p; if (!p || !p.length) continue; c.beginPath(); for (let i = 0; i < p.length; i++) i ? c.lineTo(X(p[i][0]), Y(p[i][1])) : c.moveTo(X(p[i][0]), Y(p[i][1]));
        if (s.dolgu) { c.save(); const pp = new Path2D(); for (let i = 0; i < p.length; i++) i ? pp.lineTo(X(p[i][0]), Y(p[i][1])) : pp.moveTo(X(p[i][0]), Y(p[i][1])); pp.lineTo(X(p[p.length - 1][0]), Y(Math.max(y0, 0))); pp.lineTo(X(p[0][0]), Y(Math.max(y0, 0))); c.fillStyle = s.dolgu; c.fill(pp); c.restore(); }
        c.strokeStyle = s.renk || RENK.altin; c.lineWidth = s.kal || 2; c.lineJoin = "round"; c.setLineDash(s.kesik || []); c.stroke(); c.setLineDash([]);
      }
      for (const d of o.dusey || []) { c.strokeStyle = d.renk || "rgba(255,255,255,.4)"; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(X(d.x), k.y); c.lineTo(X(d.x), k.y + k.h); c.stroke(); c.setLineDash([]); }
      c.restore();
      for (const n of o.nokta || []) if (n.x >= x0 && n.x <= x1) { const yy = Math.max(k.y, Math.min(k.y + k.h, Y(n.y))); c.fillStyle = "#0a0b0d"; c.beginPath(); c.arc(X(n.x), yy, 6, 0, 7); c.fill(); c.fillStyle = n.renk || RENK.altin; c.beginPath(); c.arc(X(n.x), yy, 4, 0, 7); c.fill(); if (n.ad) S.yaz(n.ad, X(n.x), yy - 16, { hiza: "orta", boy: 11, renk: n.renk || RENK.altin, kutu: 2 }); }
      let ly = k.y + 10; if (o.ad) { S.yaz(o.ad, k.x + 8, ly, { boy: 11, renk: "#a9acb2", kutu: 2 }); ly += 18; }
      let lx = k.x + 8; for (const s of o.cizgi || []) if (s.ad) { c.fillStyle = s.renk || RENK.altin; c.fillRect(lx, ly - 1, 12, 2.5); lx += 17 + S.yaz(s.ad, lx + 17, ly, { boy: 11, renk: "#a9acb2" }) + 14; }
      if (o.xAd) S.yaz(o.xAd, k.x + k.w - 4, k.y + k.h - 9, { hiza: "sag", boy: 10.5, renk: RENK.soluk });
      c.restore(); return { X, Y, x: (px) => x0 + ((px - k.x) / k.w) * (x1 - x0), y: (py) => y0 + ((k.y + k.h - py) / k.h) * (y1 - y0) };
    };

    // ---------- ayarlar
    const gor = (k) => !A[k].goster || A[k].goster(S.v);
    const bicim = (a, x) => (a.bicim ? a.bicim(x, S) : S.f(x, a.on ?? (a.adim >= 1 ? 0 : a.adim >= 0.1 ? 1 : 2))) + (a.birim ? (t(a.birim)[0] === "°" ? "" : " ") + t(a.birim) : "");
    let guncelle = [];
    const degis = (k, x, el0) => { S.v[k] = x; if (el0 !== 1) hazirAd = null; if (A[k].bastan) S.bastan(); else T.degisti && T.degisti(S, k); guncelle.forEach((f) => f()); };
    S.ayarla = (o, bastan = true) => { for (const k in o) if (k in S.v) S.v[k] = o[k]; if (bastan) S.bastan(); guncelle.forEach((f) => f()); };
    S.bastan = () => { S.zaman = 0; birik = 0; T.kur && T.kur(S); };
    let hazirAd = null, birik = 0, olcEl = [], guncelleTutac = null;
    function kurPanel() {
      const u = UI[L]; panel.textContent = ""; guncelle = []; olcEl = []; document.documentElement.lang = L; document.title = t(K.ad) + " · Enetherion";
      panel.append(el("a", { class: "back", href: "../?lang=" + L }, u.back), el("h1", {}, t(K.ad)), el("p", { class: "tagline" }, t(K.oz)));
      const bt = el("div", { class: "buttons" });
      (T.dugme || []).forEach(([ad, fn], i) => bt.append(el("button", { class: i ? "" : "primary", onclick: () => { fn(S); guncelle.forEach((f) => f()); } }, t(ad))));
      if (T.adim) { const p = el("button", { id: "play", onclick: () => { S.durdu = !S.durdu; p.textContent = S.durdu ? u.play : u.pause; } }, S.durdu ? u.play : u.pause); bt.append(p); }
      bt.append(el("button", { id: "reset", onclick: () => { S.bastan(); guncelle.forEach((f) => f()); } }, u.reset));
      const sh = el("button", { id: "share" }, u.share); sh.onclick = async () => { const s = new URLSearchParams(); for (const k in A) if (S.v[k] !== A[k].d) s.set(k, typeof S.v[k] === "boolean" ? +S.v[k] : S.v[k]); if (T.paylasEk) s.set(...T.paylasEk(S)); s.set("lang", L); const b = location.href.split(/[?#]/)[0] + "?" + s; try { await navigator.clipboard.writeText(b); S.mesaj(u.copied); } catch { prompt(u.copy, b); } };
      bt.append(sh, el("button", { id: "lang", onclick: () => { L = L === "tr" ? "en" : "tr"; kurPanel(); window.paylasKur && window.paylasKur(); T.dilDegisti && T.dilDegisti(S); } }, L === "tr" ? "EN" : "TR")); panel.append(bt);
      if (T.olcum) { const st = el("div", { class: "stats" }); for (const [ad, fn] of T.olcum) { const v = el("div", { class: "v" }); st.append(el("div", { class: "stat" }, el("div", { class: "k" }, t(ad)), v)); olcEl.push([v, fn]); } panel.append(el("div", { class: "section" }, u.olcum), st); }
      if (T.hazir) { const ch = el("div", { class: "chips hazir", id: "presets" }); T.hazir.forEach(([ad, o], i) => { const b = el("button", { "data-p": i, onclick: () => { for (const k in A) S.v[k] = A[k].d; hazirAd = i; S.ayarla(o); } }, t(ad)); guncelle.push(() => b.classList.toggle("on", hazirAd === i)); ch.append(b); }); panel.append(el("div", { class: "section hazir" }, u.hazir), ch); }
      const ay = [];
      for (const k in A) {
        const a = A[k]; let e;
        if (a.sec) { e = el("div", {}, el("div", { class: "duzey", style: "margin:0 0 6px" }, t(a.ad))); const ch = el("div", { class: "chips" }); for (const s in a.sec) { const b = el("button", { onclick: () => degis(k, s) }, t(a.sec[s])); guncelle.push(() => b.classList.toggle("on", S.v[k] === s)); ch.append(b); } e.append(ch); }
        else if (typeof a.d === "boolean") { const b = el("button", { onclick: () => degis(k, !S.v[k]) }, t(a.ad)); guncelle.push(() => b.classList.toggle("on", S.v[k])); const on = ay[ay.length - 1]; if (on && on.anahtar && !a.goster) { on.append(b); continue; } e = el("div", { class: "chips" }, b); e.anahtar = !a.goster; }
        else { const o = el("output"), i = el("input", { type: "range", min: a.min, max: a.max, step: a.adim, "aria-label": t(a.ad) }); i.oninput = () => degis(k, +i.value); guncelle.push(() => { i.value = S.v[k]; o.textContent = yuzde(bicim(a, S.v[k])); }); e = el("label", { class: "row" }, el("span", {}, t(a.ad)), o, i); }
        if (a.goster) guncelle.push(() => (e.style.display = gor(k) ? "" : "none")); ay.push(e);
      }
      if (ay.length) panel.append(el("div", { class: "section" }, u.ayar), ...ay);
      if (T.bilgi) { const ab = el("div", { class: "about" }); for (const p of T.bilgi) ab.append(el("p", {}, t(p))); panel.append(el("div", { class: "section" }, u.hak), el("div", { class: "duzey" }, DUZEY[L][K.du]), ab); }
      const ayni = (window.DENEYLER || []).filter((d) => d.al === K.al && d.id !== K.id), sir = ayni.findIndex((d) => (window.DENEYLER.indexOf(d) > window.DENEYLER.indexOf(K))), one = [...ayni.slice(Math.max(0, sir)), ...ayni.slice(0, Math.max(0, sir))].slice(0, 3);
      if (one.length) { const n = el("nav", { class: "sirada" }); for (const d of one) n.append(el("a", { href: `/${d.id}/?lang=${L}` }, el("img", { src: `/kapak/${d.id}.webp`, alt: "", loading: "lazy", width: 96, height: 60 }), el("span", {}, t(d.ad)))); panel.append(el("div", { class: "section sirada" }, u.sirada), n); }
      $("#hint").textContent = t(T.ipucu || ""); guncelleTutac && guncelleTutac(); guncelle.forEach((f) => f()); olc();
    }
    const yuzde = (s) => (L === "en" ? s.replace(/^%(.+)$/, "$1%") : s);
    const olc = () => { for (const [e, f] of olcEl) { const s = D(yuzde(String(f(S)))); if (e.textContent !== s) e.textContent = s; } $("#bilgi").textContent = T.durum ? D(T.durum(S)) : ""; guncelle.forEach((f) => f()); };

    // ---------- dokunma
    const yer = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }; let bas = false;
    // Kendi dokunuşu olmayan deneyler: tut: ["yatayAyar", "dikeyAyar"]; "-ad" ters yön, "a|b" görünür olan ilki
    const tutac = el("div", { class: "cekim" }), yon = (i) => { const s = T.tut && T.tut[i]; if (!s) return null; const ters = s[0] === "-" ? -1 : 1, k = s.replace("-", "").split("|").find(gor); return k ? { k, ters } : null; }; let cek = null, tutacT;
    const tutacYaz = () => { if (!T.tut || cek) return; const p = [["↔", yon(0)], ["↕", yon(1)]].filter((q) => q[1]).map(([o, q]) => el("span", {}, o + " " + t(A[q.k].ad))); tutac.textContent = ""; tutac.append(...p); tutac.style.cssText = ""; };
    if (T.tut) {
      stage.append(tutac); cv.style.cursor = "grab"; tutacYaz(); guncelleTutac = tutacYaz; tutac.classList.add("gor"); tutacT = setTimeout(() => tutac.classList.remove("gor"), 9000);
      const deger = (k) => (A[k].sec ? t(A[k].sec[S.v[k]]) : yuzde(bicim(A[k], S.v[k])));
      T.bas = (S, p) => { cek = { p, e: 0 }; };
      T.surukle = (S, p) => {
        if (!cek) return; const dx = p.x - cek.p.x, dy = cek.p.y - p.y;
        if (!cek.q) { if (Math.hypot(dx, dy) < 7) return; const x = yon(0), y = yon(1); cek.q = y && (!x || Math.abs(dy) > Math.abs(dx)) ? y : x; if (!cek.q) return; cek.dik = cek.q === y; T.tutBas && T.tutBas(S); cek.b = S.v[cek.q.k]; clearTimeout(tutacT); cv.style.cursor = "grabbing"; }
        const { k, ters } = cek.q, a = A[k], o = (cek.dik ? dy / (S.H * 0.6) : dx / (S.W * 0.75)) * ters * ((T.tutK || [])[cek.dik ? 1 : 0] || 1);
        if (a.sec) { const l = Object.keys(a.sec), i = Math.max(0, Math.min(l.length - 1, Math.round(l.indexOf(cek.b) + o * (l.length - 1)))); if (l[i] !== S.v[k]) degis(k, l[i]); }
        else { const y = Math.max(a.min, Math.min(a.max, a.min + Math.round((cek.b + o * (a.max - a.min) - a.min) / a.adim) * a.adim)), z = +y.toFixed(6); if (z !== S.v[k]) degis(k, z); }
        tutac.textContent = t(a.ad).replace(/\s*[?؟]$/, "") + ": " + deger(k); tutac.classList.add("gor", "deger"); const w = tutac.offsetWidth / 2 + 6; tutac.style.left = Math.max(w, Math.min(S.W - w, p.x)) + "px"; tutac.style.top = Math.max(8, p.y - 64) + "px"; tutac.style.bottom = "auto";
      };
      T.birak = () => { cek = null; cv.style.cursor = "grab"; clearTimeout(tutacT); tutacT = setTimeout(() => { tutac.classList.remove("gor", "deger"); }, 900); };
    }
    cv.style.touchAction = T.tut ? (T.tut[1] ? "none" : "pan-y") : T.surukle || T.bas ? "none" : "pan-y";
    cv.addEventListener("pointerdown", (e) => { bas = true; try { cv.setPointerCapture(e.pointerId); } catch {} T.bas && T.bas(S, yer(e), e); guncelle.forEach((f) => f()); });
    cv.addEventListener("pointermove", (e) => { const p = yer(e); S.fare = p; if (bas && T.surukle) { T.surukle(S, p, e); guncelle.forEach((f) => f()); } else T.uzerinde && T.uzerinde(S, p); });
    const bit = (e) => { if (!bas) return; bas = false; T.birak && T.birak(S, yer(e)); }; cv.addEventListener("pointerup", bit); cv.addEventListener("pointercancel", bit);
    cv.addEventListener("pointerleave", () => (S.fare = null));
    if (T.teker) cv.addEventListener("wheel", (e) => { e.preventDefault(); T.teker(S, yer(e), e.deltaY); }, { passive: false });

    // Telefonda ipucu sahneyi örtmesin: ilk dokunuşta ya da 7 sn sonra çekilir
    const ipucuGit = () => $("#hint").classList.add("git"); setTimeout(ipucuGit, 7000); cv.addEventListener("pointerdown", ipucuGit, { once: true });

    // ---------- döngü (sabit adım: sonuç ekran hızına bağlı değildir)
    function boy() { const d0 = Math.min(3, devicePixelRatio || 1), d = Math.max(Math.min(1, d0), d0 * (window.Cizim ? Cizim.kalite : 1)), r = stage.getBoundingClientRect(); S.W = r.width; S.H = r.height; S.dpr = d; S.tel = S.W < 560; cv.width = Math.round(S.W * d); cv.height = Math.round(S.H * d); c.setTransform(d, 0, 0, d, 0, 0); T.boy && T.boy(S); }
    const adimBoy = () => (typeof T.h === "function" ? T.h(S) : T.h || 1 / 240);
    S.ilerle = (sure) => { const h = adimBoy(), n = Math.round(sure / h); for (let i = 0; i < n; i++) { S.zaman += h; T.adim(S, h); } };
    let son = 0, sonO = 0;
    function kare(an) {
      const dt = Math.min(0.05, Math.max(0, (an - son) / 1000)); son = an;
      if (T.adim && !S.durdu) { birik += dt * S.hiz * (T.carpan ? T.carpan(S) : 1); const h = adimBoy(); let n = 0; const b = performance.now(); while (birik >= h && n++ < 20000) { birik -= h; S.zaman += h; T.adim(S, h); if ((n & 15) === 0 && performance.now() - b > 14) { birik = 0; break; } } }
      c.save(); c.fillStyle = T.zemin || "#07080a"; c.fillRect(0, 0, S.W, S.H); T.ciz(S, c, dt); c.restore();
      if (an - sonO > 110) { sonO = an; olc(); } requestAnimationFrame(kare);
    }
    for (const k in A) if (q.has(k)) { const a = A[k], x = q.get(k); if (a.sec) { if (x in a.sec) S.v[k] = x; } else if (typeof a.d === "boolean") S.v[k] = x === "1"; else if (Number.isFinite(+x)) S.v[k] = Math.max(a.min, Math.min(a.max, +x)); }
    window.D = S; boy(); new ResizeObserver(boy).observe(stage); addEventListener("kalite", boy); S.bastan(); if (T.hazir && !Object.keys(A).some((k) => q.has(k))) hazirAd = T.hazir[0][1] && !Object.keys(T.hazir[0][1]).length ? 0 : null; kurPanel(); requestAnimationFrame(kare);
    return S;
  };
})();
