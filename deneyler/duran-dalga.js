// Kundt borusu: hoparlör bir uçta, öteki uç kapalı. Yer değiştirme s(x) = A·sin(k(L−x)) / sin(kL)
const L = 1; let toz, ev = 0, cet = 0.2, cek = 0; const V = (S) => ({ hava: 343, helyum: 1007, co2: 267 })[S.v.gaz], lam = (S) => V(S) / S.v.f;
const gen = (S) => { const k = 2 * Math.PI / lam(S); return Math.min(1, 0.07 / Math.hypot(Math.sin(k * L), 0.07)); }, sek = (S, x) => gen(S) * Math.sin(2 * Math.PI / lam(S) * (L - x));
const yuvar = (S) => { const n = Math.max(1, Math.round(2 * L / lam(S))); S.ayarla({ f: Math.round(n * V(S) / 2 / L) }, false); ses(S); }, ses = (S) => S.ses.acik && S.ses.ton("h", S.v.f, 0.03 + 0.09 * gen(S));
Deney({
  id: "duran-dalga", h: 1 / 120,
  ayar: { f: { ad: ["Hoparlörün frekansı", "Speaker frequency"], min: 150, max: 2400, adim: 1, d: 858, birim: "Hz" }, gaz: { ad: ["Borudaki gaz", "Gas in the tube"], d: "hava", sec: { hava: ["Hava", "Air"], helyum: ["Helyum", "Helium"], co2: ["Karbondioksit", "Carbon dioxide"] } } },
  hazir: [[["Beş karın", "Five antinodes"], {}], [["Rezonans dışı", "Off resonance"], { f: 940 }], [["Tiz", "High note"], { f: 1887 }], [["Helyum", "Helium"], { gaz: "helyum", f: 1511 }]],
  dugme: [[["En yakın rezonans", "Nearest resonance"], yuvar], [["Sesi aç / kapat", "Sound on / off"], (S) => S.ses.cevir(() => ses(S))], [["Tozu dağıt", "Scatter the powder"], () => dagit()]],
  ipucu: ["Cetveli sürükle: iki toz yığını arası yarım dalga boyudur", "Drag the ruler: two heaps are half a wavelength apart"],
  olcum: [[["Cetvelde ölçülen", "Ruler reads"], (S) => S.f(20, 1) + " cm"], [["Dalga boyu", "Wavelength"], (S) => S.f(lam(S) * 100, 1) + " cm"], [["Dalga boyu × frekans", "Wavelength × frequency"], (S) => S.f(lam(S) * S.v.f, 0) + " m/s"], [["Titreşim gücü", "Resonance"], (S) => "%" + S.f(gen(S) * 100, 0)]],
  bilgi: [["Hoparlörden giden ses kapalı uçtan yansıyıp geri döner. İki dalga üst üste binince bazı noktalar hiç kıpırdamaz (düğüm), bazıları en çok titreşir (karın). Desen yürümediği için buna duran dalga denir.", "Sound from the speaker reflects off the closed end and comes back. Where the two waves overlap some points never move (nodes) and others swing the most (antinodes). The pattern stays put, so it is called a standing wave."], ["Borudaki ince toz titreşen yerden savrulur, düğümlerde birikir. İki yığın arası dalga boyunun yarısıdır. Bunu frekansla çarpınca sesin o gazdaki hızını bulursun. August Kundt 1866'da ses hızını böyle ölçtü.", "Fine powder is shaken away from moving air and gathers at the nodes. Neighbouring heaps are half a wavelength apart. Multiply the wavelength by the frequency and you get the speed of sound in that gas. August Kundt did this in 1866."], ["Yalnızca belirli frekanslarda titreşim büyür: boruya tam sayıda yarım dalga sığmalıdır. Buna rezonans denir.", "The motion grows large only at certain frequencies, when a whole number of half waves fits in the tube. That is resonance."]],
  kur() { dagit(); }, degisti(S) { ses(S); },
  adim(S, h) { ev += h; const w = lam(S), g = gen(S); for (const p of toz) { const s = Math.sin(2 * Math.PI / w * (L - p.x)), i = g * Math.abs(s); p.x += (-Math.sin(4 * Math.PI / w * (L - p.x)) * -0.09 * g * g * w * 4 + (Math.random() - 0.5) * 0.12 * i * i) * h * 3; p.x = Math.max(0.004, Math.min(0.996, p.x)); p.z += (Math.random() * i * i - p.z) * h * 10; } },
  bas(S, p) { cek = 1; this.surukle(S, p); }, surukle(S, p) { const X = alan(S); cet = Math.max(0, Math.min(0.8, (p.x - X.x) / X.w - 0.1)); },
  ciz(S, c) {
    const b = S.bol(0.36), { x, w } = alan(S), y = b.sahne.h * 0.44, r = Math.min(84, b.sahne.h * 0.18), P = (q) => x + q * w;
    // hoparlör
    const it = 5 * gen(S) * Math.sin(ev * 14); S.kutu(x - 40, y - r - 8, 26, 2 * r + 16, 5, S.gecis(x - 40, 0, x - 14, 0, "#23262b", "#474c54")); c.fillStyle = S.gecis(0, y - r, 0, y + r, "#15171a", "#4b5058", "#15171a"); c.beginPath(); c.moveTo(x - 16, y - r * 0.92); c.quadraticCurveTo(x - 4 + it, y - r * 0.3, x - 6 + it, y); c.quadraticCurveTo(x - 4 + it, y + r * 0.3, x - 16, y + r * 0.92); c.fill(); S.daire(x - 9 + it, y, r * 0.22, "#6c727b");
    // hava tanecikleri
    c.fillStyle = "rgba(190,214,226,.55)"; for (let i = 0; i < 130; i++) for (let j = 0; j < 5; j++) { const q = ((i * 0.618034 + j * 0.23) % 1), X = P(q) + sek(S, q) * Math.sin(ev * 14) * 11, Y = y - r * 0.82 + ((i * 7 + j * 31) % 97) / 97 * r * 1.45; c.fillRect(X, Y, 1.7, 1.7); }
    // toz
    for (const p of toz) { c.fillStyle = `rgba(240,205,140,${0.6 + 0.35 * (1 - p.z)})`; c.fillRect(P(p.x), y + r - 5 - p.k * 7 - p.z * r * 0.7, 2, 2); }
    // yer değiştirme zarfı
    for (const i of [1, -1]) S.egri((X) => y - i * r * 0.72 * sek(S, (X - x) / w), x, x + w, "rgba(233,180,90,.45)", 1.3, { kesik: [4, 4] }); S.egri((X) => y - r * 0.72 * sek(S, (X - x) / w) * Math.sin(ev * 14), x, x + w, "#f3c876", 2.4);
    // cam boru
    c.fillStyle = S.gecis(0, y - r, 0, y + r, "rgba(220,235,245,.28)", "rgba(220,235,245,.03)", "rgba(220,235,245,.02)", "rgba(220,235,245,.17)"); c.fillRect(x, y - r, w, 2 * r); c.fillStyle = "rgba(225,238,246,.55)"; c.fillRect(x, y - r, w, 1.5); c.fillRect(x, y + r, w, 1.5); S.kutu(x + w, y - r - 5, 14, 2 * r + 10, 3, S.gecis(x + w, 0, x + w + 14, 0, "#8b9099", "#41454c"));
    // düğümler
    for (let n = 0; n * lam(S) / 2 <= L; n++) { const q = L - n * lam(S) / 2; if (gen(S) > 0.3) { c.fillStyle = "rgba(159,208,223,.85)"; c.beginPath(); c.moveTo(P(q), y - r - 6); c.lineTo(P(q) - 5, y - r - 15); c.lineTo(P(q) + 5, y - r - 15); c.fill(); } } S.yaz(S.t(["düğüm", "node"]), P(L) - 10, y - r - 25, { hiza: "sag", boy: 11, renk: "#9fd0df" });
    // cetvel (20 cm)
    const cy = y + r + 34; S.kutu(P(cet), cy, w * 0.2, 26, 3, S.gecis(0, cy, 0, cy + 26, "#e7c988", "#b98f4c")); c.fillStyle = "#3a2a12"; for (let i = 0; i <= 20; i++) c.fillRect(P(cet) + (w * 0.2 * i) / 20 - 0.5, cy, 1, i % 5 ? 5 : 11); S.yaz("20 cm", P(cet) + w * 0.1, cy + 18, { hiza: "orta", boy: 10.5, renk: "#3a2a12", kal: 700 });
    const p = []; for (let f = 150; f <= 2400; f += 3) { const k = 2 * Math.PI * f / V(S); p.push([f, Math.min(1, 0.07 / Math.hypot(Math.sin(k * L), 0.07)) * 100]); } S.grafik(b.grafik, { x: [150, 2400], y: [0, 112], ad: S.t(["Titreşim gücü (%)", "Resonance (%)"]), xAd: S.t(["frekans (Hz)", "frequency (Hz)"]), cizgi: [{ p, dolgu: "rgba(233,180,90,.08)" }], nokta: [{ x: S.v.f, y: gen(S) * 100 }] });
  },
  sina(S) { S.ayarla({ f: 858, gaz: "hava" }); const d = []; let o = sek(S, 0.0005); for (let x = 0.001; x < 0.9995; x += 0.0005) { const s = sek(S, x); if (s * o < 0) d.push(x); o = s; } const ara = (d[d.length - 1] - d[0]) / (d.length - 1); S.ilerle(12); const en = toz.reduce((a, p) => a + Math.min(...[...d, 0, 1].map((q) => Math.abs(q - p.x))), 0) / toz.length; return [["iki düğüm arası × 2 × f (ses hızı)", ara * 2 * 858, 343, 2e-3], ["toz düğümde birikir (ortalama uzaklık m)", +(en < 0.03), 1, 0]]; },
});
function dagit() { toz = Array.from({ length: 700 }, () => ({ x: Math.random(), z: 0, k: Math.random() })); }
function alan(S) { const x = S.tel ? 54 : 84; return { x, w: S.W - x - (S.tel ? 28 : 54) }; }
