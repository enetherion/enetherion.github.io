const YER = { dunya: [9.81, 1.225, "Dünya", "Earth"], ay: [1.62, 0, "Ay", "Moon"], mars: [3.71, 0.02, "Mars", "Mars"], jupiter: [24.79, 0.16, "Jüpiter", "Jupiter"] };
const TOP = { gulle: [5, 0.055, ["Gülle", "Cannonball"], "#8a9098"], futbol: [0.43, 0.11, ["Futbol topu", "Football"], "#e9e9e6"], pinpon: [0.0027, 0.02, ["Pinpon topu", "Ping-pong ball"], "#f0a24a"] };
let top_ = null, izler = [], gen = 40, son = null;
const g = (S) => YER[S.v.yer][0], kat = (S) => { const [m, r] = TOP[S.v.top]; return S.v.hava ? (0.5 * YER[S.v.yer][1] * 0.47 * Math.PI * r * r) / m : 0; };
const bas0 = (S) => ({ x: 0, y: S.v.yuk, vx: S.v.hiz * Math.cos(S.v.aci * Math.PI / 180), vy: S.v.hiz * Math.sin(S.v.aci * Math.PI / 180), t: 0, tepe: S.v.yuk, iz: [[0, S.v.yuk]], ucus: true });
function ivme(k, gg, vx, vy) { const v = Math.hypot(vx, vy); return [-k * v * vx, -gg - k * v * vy]; }
function ad(b, k, gg, h) {
  const [a1, b1] = ivme(k, gg, b.vx, b.vy), [a2, b2] = ivme(k, gg, b.vx + a1 * h / 2, b.vy + b1 * h / 2), [a3, b3] = ivme(k, gg, b.vx + a2 * h / 2, b.vy + b2 * h / 2), [a4, b4] = ivme(k, gg, b.vx + a3 * h, b.vy + b3 * h);
  const x0 = b.x, y0 = b.y;
  b.x += h * b.vx + h * h / 6 * (a1 + a2 + a3); b.y += h * b.vy + h * h / 6 * (b1 + b2 + b3); b.vx += h / 6 * (a1 + 2 * a2 + 2 * a3 + a4); b.vy += h / 6 * (b1 + 2 * b2 + 2 * b3 + b4); b.t += h; b.tepe = Math.max(b.tepe, b.y);
  if (b.y <= 0 && b.vy < 0) { const u = y0 / (y0 - b.y); b.x = x0 + (b.x - x0) * u; b.t -= h * (1 - u); b.y = 0; b.ucus = false; }
}
function tam(S, k) { const b = bas0(S); let n = 0; while (b.ucus && n++ < 60000) { ad(b, k, g(S), 1 / 240); if (n % 6 === 0) b.iz.push([b.x, b.y]); } b.iz.push([b.x, b.y]); return b; }
function ates(S) { if (top_ && top_.iz.length > 3) { izler.push(top_); if (izler.length > 6) izler.shift(); } top_ = bas0(S); top_.renk = TOP[S.v.top][3]; }
Deney({
  id: "egik-atis", h: 1 / 240,
  ayar: {
    hiz: { ad: ["Atış hızı", "Launch speed"], min: 5, max: 60, adim: 1, d: 28, birim: "m/s" }, aci: { ad: ["Atış açısı", "Launch angle"], min: 0, max: 90, adim: 1, d: 45, birim: "°" }, yuk: { ad: ["Atış yüksekliği", "Launch height"], min: 0, max: 30, adim: 1, d: 0, birim: "m" },
    yer: { ad: ["Nerede?", "Where?"], d: "dunya", sec: { dunya: ["Dünya", "Earth"], ay: ["Ay", "Moon"], mars: ["Mars", "Mars"], jupiter: ["Jüpiter", "Jupiter"] } }, top: { ad: ["Ne atıyoruz?", "Projectile"], d: "gulle", sec: { gulle: TOP.gulle[2], futbol: TOP.futbol[2], pinpon: TOP.pinpon[2] } }, hava: { ad: ["Hava direnci", "Air drag"], d: false },
  },
  hazir: [[["45 derece", "45 degrees"], {}], [["Ay'da futbol", "Football on the Moon"], { yer: "ay", top: "futbol", hiz: 25 }], [["Hava direnci farkı", "What drag does"], { hava: true, top: "futbol", hiz: 40 }], [["Pinpon topu", "Ping-pong ball"], { hava: true, top: "pinpon", hiz: 20 }], [["Uçurumdan", "Off a cliff"], { yuk: 25, aci: 20, hiz: 22 }]],
  dugme: [[["Ateşle", "Fire"], ates]],
  ipucu: ["Namluyu sürükle · Ateşle'ye bas", "Drag to aim · press Fire"],
  olcum: [[["Menzil", "Range"], (S) => (top_ ? S.f(top_.x, 1) + " m" : "–")], [["En yüksek nokta", "Peak height"], (S) => (top_ ? S.f(top_.tepe, 1) + " m" : "–")], [["Uçuş süresi", "Flight time"], (S) => (top_ ? S.f(top_.t, 2) + " s" : "–")], [["Hızı", "Speed"], (S) => (top_ ? S.f(Math.hypot(top_.vx, top_.vy), 1) + " m/s" : "–")]],
  bilgi: [["Top havadayken ona etki eden tek kuvvet ağırlığıdır (hava direnci kapalıyken). Yatay hızı hiç değişmez, dikey hızı ise her saniye yerçekimi kadar azalır. İkisi birleşince **parabol** çıkar.".replace(/\*\*/g, ""), "Once airborne, the only force on the ball is its weight (with drag off). Horizontal speed never changes while vertical speed drops steadily. Together they trace a parabola."], ["Düz zeminde en uzağa 45 derece ile gidersin. 30 ile 60 gibi toplamı 90 eden açılar aynı yere düşer; dene. Hava direnci açılınca en iyi açı 45'in altına iner.", "On flat ground 45 degrees goes furthest, and angles that add up to 90, such as 30 and 60, land at the same spot. With drag the best angle drops below 45."], ["Hava direnci hızın karesiyle büyür ve hafif topları çok daha fazla yavaşlatır. Hesap: küre için direnç katsayısı 0,47; topun dönmesi hesaba katılmaz.", "Drag grows with the square of speed and slows light balls far more. We use a drag coefficient of 0.47 for a sphere and ignore spin."]],
  kur(S) { izler = []; top_ = null; gen = 0; ates(S); },
  degisti(S, k) { if (k === "yer") { izler = []; } if (k !== "hiz" && k !== "aci") ates(S); },
  bas(S, p) { this.surukle(S, p); }, surukle(S, p) { const a = Math.atan2(son.Y(S.v.yuk) - p.y, p.x - son.X(0)) * 180 / Math.PI; S.v.aci = Math.round(Math.max(0, Math.min(90, a))); }, birak(S) { ates(S); },
  adim(S, h) { if (top_ && top_.ucus) { ad(top_, kat(S), g(S), h); if (top_.t - (top_.sz || 0) > 0.03) { top_.sz = top_.t; top_.iz.push([top_.x, top_.y]); } if (!top_.ucus) top_.iz.push([top_.x, 0]); } },
  carpan: (S) => { const T = tam(S, 0).t; return Math.max(1, T / 5); },
  ciz(S, c, dt) {
    const bos = tam(S, 0), yol = S.v.hava ? tam(S, kat(S)) : bos, hx = Math.max(bos.x, ...izler.map((i) => i.x), 10) * 1.12, hy = Math.max(bos.tepe, ...izler.map((i) => i.tepe), 4) * 1.15;
    const wS = S.W - 70, hS = S.H - 130, gerek = Math.max(hx, (hy * wS) / hS); gen = gen ? gen + (gerek - gen) * Math.min(1, dt * 5) : gerek; const k = wS / gen, zy = S.H - 62;
    son = { X: (x) => 44 + x * k, Y: (y) => zy - y * k };
    const gk = c.createLinearGradient(0, 0, 0, zy), R = { dunya: ["#0c1220", "#24364c"], ay: ["#050506", "#0c0c0f"], mars: ["#1a100d", "#5a3524"], jupiter: ["#171210", "#4a3a2b"] }[S.v.yer]; gk.addColorStop(0, R[0]); gk.addColorStop(1, R[1]); c.fillStyle = gk; c.fillRect(0, 0, S.W, zy);
    if (S.v.yer !== "dunya") { if (!S.gok || S.gok.w !== S.W || S.gok.h !== S.H) S.gok = Cizim.stars(S.W, S.H, { seed: 5, bg: "#000000", nebula: false }); c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = S.v.yer === "ay" ? 1 : 0.35; c.drawImage(S.gok, 0, 0, S.W, S.H); c.restore(); }
    // uzak tepeler
    for (const [a, r, f] of [[34, "rgba(0,0,0,.22)", 0.006], [18, "rgba(0,0,0,.32)", 0.011]]) { c.fillStyle = r; c.beginPath(); c.moveTo(0, zy); for (let x = 0; x <= S.W; x += 6) c.lineTo(x, zy - a * (1.1 + Math.sin(x * f + a) * 0.6 + Math.sin(x * f * 2.3 + a * 2) * 0.3)); c.lineTo(S.W, zy); c.fill(); }
    const zr = { dunya: ["#2f3a2c", "#101410"], ay: ["#4a4a4c", "#141416"], mars: ["#7a452c", "#25140e"], jupiter: ["#6b5238", "#1d1610"] }[S.v.yer]; S.zemin(zy, 0, S.W, { r1: zr[0], r2: zr[1] });
    const ad_ = S.adimSec(gen, S.W / 90); for (let x = 0; x <= gen; x += ad_) { c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(son.X(x), zy, 1, 7); S.yaz(S.f(x, 0) + (x ? "" : " m"), son.X(x), zy + 18, { hiza: "orta", boy: 11, renk: "#d5d5d2" }); }
    const cizgi = (iz, r, w, kes) => { c.strokeStyle = r; c.lineWidth = w; c.setLineDash(kes || []); c.beginPath(); iz.forEach((p, i) => (i ? c.lineTo(son.X(p[0]), son.Y(p[1])) : c.moveTo(son.X(p[0]), son.Y(p[1])))); c.stroke(); c.setLineDash([]); };
    if (S.v.hava) cizgi(bos.iz, "rgba(159,208,223,.4)", 1.4, [2, 6]); cizgi(yol.iz, "rgba(255,255,255,.28)", 1.4, [7, 6]);
    izler.forEach((i, n) => { cizgi(i.iz, `rgba(233,180,90,${0.12 + 0.3 * n / izler.length})`, 1.6); c.fillStyle = "rgba(233,180,90,.6)"; c.beginPath(); c.arc(son.X(i.x), zy, 2.5, 0, 7); c.fill(); });
    if (S.v.yuk > 0) { const y = son.Y(S.v.yuk); c.fillStyle = "#2b2d31"; c.beginPath(); c.moveTo(0, y + 12); c.lineTo(58, y + 12); c.lineTo(66, y + 26); c.lineTo(61, zy); c.lineTo(0, zy); c.fill(); c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(0, y + 12, 58, 1.5); }
    if (top_) { cizgi(top_.iz.concat([[top_.x, top_.y]]), "#e9b45a", 2.4); const X = son.X(top_.x), Y = son.Y(top_.y), r = S.tel ? 6 : 8; Cizim.sphere(c, X, Y - (top_.ucus ? 0 : r * 0.6), r, top_.renk, { metal: S.v.top === "gulle" }); if (top_.ucus) { const o = 34 / Math.max(10, S.v.hiz); S.ok(X, Y, X + top_.vx * o, Y, { renk: "#9fd0df", kal: 2.4 }); S.ok(X, Y, X, Y - top_.vy * o, { renk: "#e5675a", kal: 2.4 }); } else S.yaz(S.f(top_.x, 1) + " m", X, zy - 24, { hiza: "orta", kutu: 1, renk: "#e9b45a", boy: 13 }); }
    // top: tekerlek, namlu
    c.save(); c.translate(son.X(0), son.Y(S.v.yuk)); if (!S.tel) c.scale(1.5, 1.5); c.save(); c.rotate(-S.v.aci * Math.PI / 180); const ng = c.createLinearGradient(0, -8, 0, 8); ng.addColorStop(0, "#c9a56a"); ng.addColorStop(0.35, "#f1d9a6"); ng.addColorStop(1, "#5c4220"); c.fillStyle = ng; c.beginPath(); c.moveTo(-14, -8); c.lineTo(28, -6); c.lineTo(28, 6); c.lineTo(-14, 8); c.arc(-14, 0, 8, Math.PI / 2, -Math.PI / 2); c.fill(); c.fillStyle = "#8a6a38"; c.fillRect(26, -7.5, 4, 15); c.restore();
    c.fillStyle = "#4b3420"; c.beginPath(); c.moveTo(-24, 10); c.lineTo(4, -2); c.lineTo(8, 6); c.lineTo(-20, 14); c.fill(); c.strokeStyle = "#6e4f31"; c.lineWidth = 3; c.beginPath(); c.arc(0, 4, 9, 0, 7); c.stroke(); c.lineWidth = 1.4; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(0, 4); c.lineTo(9 * Math.cos(i * Math.PI / 4), 4 + 9 * Math.sin(i * Math.PI / 4)); c.stroke(); } c.restore();
    S.yaz(S.f(S.v.aci, 0) + "°", son.X(0) + (S.tel ? 40 : 58) * Math.cos(S.v.aci * Math.PI / 180) + 8, son.Y(S.v.yuk) - (S.tel ? 40 : 58) * Math.sin(S.v.aci * Math.PI / 180) - 8, { renk: "#e9b45a", boy: 13 });
  },
  sina(S) { S.ayarla({ hiz: 30, aci: 40, yuk: 0, hava: false, yer: "dunya" }); const a = tam(S, 0); const o = [["menzil v²sin2θ/g", a.x, 900 * Math.sin(80 * Math.PI / 180) / 9.81, 1e-3], ["tepe v²sin²θ/2g", a.tepe, (30 * Math.sin(40 * Math.PI / 180)) ** 2 / 19.62, 1e-3]]; const b = { x: 0, y: 1e4, vx: 0, vy: 0, t: 0, tepe: 0, ucus: true }; S.ayarla({ hava: true, top: "pinpon" }); for (let i = 0; i < 4800; i++) ad(b, kat(S), 9.81, 1 / 240); o.push(["pinpon limit hızı (m/s)", -b.vy, Math.sqrt(9.81 / kat(S)), 1e-3]); return o; },
});
