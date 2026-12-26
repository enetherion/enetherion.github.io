let ev = 0; const ACK = [["Sesi aç / kapat", "Sound on / off"], (S) => S.ses.cevir(() => cal(S))];
const cal = (S) => { if (!S.ses.acik) return; S.ses.ton("a", S.v.f1, 0.11); S.ses.ton("b", S.v.f2, S.v.iki ? 0.11 : 0); };
const vurus = (S) => Math.abs(S.v.f1 - S.v.f2);
Deney({
  id: "vuru", tut: ["f2"], tutK: [0.08], h: 1 / 240,
  ayar: { f1: { ad: ["Birinci nota", "First note"], min: 220, max: 660, adim: 0.5, d: 440, birim: "Hz" }, f2: { ad: ["İkinci nota", "Second note"], min: 220, max: 660, adim: 0.5, d: 443, birim: "Hz" }, iki: { ad: ["İkisi birlikte çalsın", "Play both together"], d: true } },
  hazir: [[["3 vuru", "3 beats"], {}], [["Akortlu", "In tune"], { f2: 440 }], [["Hızlı vuru", "Fast beats"], { f2: 452 }], [["İki ayrı nota", "Two notes"], { f2: 550 }]],
  dugme: [ACK, [["Akort et", "Tune it"], (S) => S.ayarla({ f2: S.v.f1 }, false)]],
  ipucu: ["Sesi aç, ikinci notayı yavaşça birinciye yaklaştır", "Turn the sound on and bring the second note closer"],
  olcum: [[["Saniyedeki vuru", "Beats per second"], (S) => S.f(vurus(S), 1)], [["Duyulan nota", "Pitch you hear"], (S) => S.f((S.v.f1 + S.v.f2) / 2, 1) + " Hz"], [["Bir vurunun süresi", "Time of one beat"], (S) => (vurus(S) ? S.f(1 / vurus(S), 2) + " s" : S.t(["vuru yok", "no beats"]))]],
  bilgi: [["İki ses dalgası bir an birlikte yükselir ve birbirini güçlendirir, biraz sonra biri yükselirken öteki alçalır ve birbirini siler. Kulak bunu şişip sönen tek bir ses olarak duyar: vuru.", "For a moment two sound waves rise together and add up; a little later one rises while the other falls and they cancel. The ear hears one sound that swells and fades: beats."], ["Saniyedeki vuru sayısı iki frekansın farkına eşittir. Gitar ve piyano akortçuları vurular yavaşlayıp kaybolana kadar teli gerer.", "The number of beats per second equals the difference of the two frequencies. Guitar and piano tuners tighten the string until the beats slow down and vanish."], ["Fark 20 hertzi geçince vuruları sayamazsın; ses önce pürüzlü, sonra iki ayrı nota gibi duyulur.", "Past about 20 hertz you can no longer count beats: the sound turns rough, then splits into two notes."]],
  degisti(S) { cal(S); }, adim(S, h) { ev += h; },
  ciz(S, c) {
    const b = S.bol(0.36), H = b.sahne.h, W = S.W, cx = [W * 0.27, W * 0.73], u = Math.min(150, H * 0.42), y0 = H * 0.5 + 24;
    // yayılan ses halkaları
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    [S.v.f1, S.v.f2].forEach((f, i) => { if (i && !S.v.iki) return; const la = 15000 / f, fa = (ev * f * 0.12) % 1; for (let r = fa * la; r < W * 0.45; r += la) S.daire(cx[i], y0 - u * 0.55, r, null, `rgba(${i ? "159,208,223" : "233,180,90"},${0.34 * Math.exp(-r / (W * 0.24))})`, 1.4); });
    // diyapazonlar
    [S.v.f1, S.v.f2].forEach((f, i) => { const x = cx[i], t = (i && !S.v.iki ? 0 : 1) * 4 * Math.sin(ev * f * 0.75), r = i ? "#8fb6c4" : "#c9a566", g = S.gecis(x - 26, 0, x + 26, 0, "#50555d", "#d6dae0", r, "#5b6068"); c.strokeStyle = g; c.lineCap = "round"; c.lineWidth = 9; c.beginPath(); c.moveTo(x - 20 - t, y0 - u); c.quadraticCurveTo(x - 20, y0 - u * 0.4, x - 20, y0 - u * 0.2); c.quadraticCurveTo(x - 18, y0, x, y0); c.quadraticCurveTo(x + 18, y0, x + 20, y0 - u * 0.2); c.quadraticCurveTo(x + 20, y0 - u * 0.4, x + 20 + t, y0 - u); c.moveTo(x, y0); c.lineTo(x, y0 + u * 0.42); c.stroke(); S.blok(x, y0 + u * 0.42 + 12, 110, 26, 0, "ahsap"); S.yaz(S.f(f, 1) + " Hz", x, y0 + u * 0.42 + 42, { hiza: "orta", boy: 13, renk: i ? "#9fd0df" : "#e9b45a" }); });
    c.restore();
    // birleşen sesin şişip sönmesi: 2 saniyelik pencere
    const G = b.grafik, d = vurus(S) * (S.v.iki ? 1 : 0), za = (t) => (S.v.iki ? d > 30 ? 2 : 2 * Math.abs(Math.cos(Math.PI * d * t)) : 1), m = G.y + G.h / 2, k = G.h * 0.22, n = Math.min(90, Math.round(G.w / 6)), t0 = ev * 0.5;
    S.kutu(G.x, G.y, G.w, G.h, 4, "rgba(255,255,255,.02)"); const ust = [], alt = [], ic = []; for (let x = 0; x <= G.w; x += 1.5) { const t = t0 + (x / G.w) * 2, a = za(t) * k; ust.push([G.x + x, m - a]); alt.unshift([G.x + x, m + a]); ic.push([G.x + x, m - a * Math.sin((2 * Math.PI * n * (t - t0 * 0)) / 2)]); }
    S.yol([...ust, ...alt], "", 0, { dolgu: "rgba(233,180,90,.13)" }); S.yol(ic, "rgba(233,180,90,.55)", 1); S.yol(ust, "#f3c876", 2); S.yol(alt, "#f3c876", 2);
    S.yaz(S.t(["Kulağına ulaşan ses (2 saniye)", "Sound reaching your ear (2 seconds)"]), G.x + 8, G.y + 10, { boy: 11, renk: "#a9acb2", kutu: 2 }); if (d > 30) S.yaz(S.t(["vurular sayılamayacak kadar hızlı", "beats too fast to count"]), G.x + G.w / 2, m, { hiza: "orta", boy: 12.5, kutu: 1 }); S.yaz("0", G.x, G.y + G.h + 11, { hiza: "orta", boy: 10.5 }); S.yaz("1 s", G.x + G.w / 2, G.y + G.h + 11, { hiza: "orta", boy: 10.5 }); S.yaz("2 s", G.x + G.w, G.y + G.h + 11, { hiza: "orta", boy: 10.5 });
  },
  sina(S) { S.ayarla({ f1: 440, f2: 443 }); const N = 48000 * 4; let y = 0, on = 0, say = 0, a = Math.exp(-2 * Math.PI * 15 / 48000), ort = 0; for (let i = 0; i < N; i++) { const s = Math.sin(2 * Math.PI * 440 * i / 48000) + Math.sin(2 * Math.PI * 443 * i / 48000); y = a * y + (1 - a) * s * s; if (!on && y > 1.4) { say++; on = 1; } else if (on && y < 0.6) on = 0; } return [["4 saniyede sayılan vuru", say, 12, 0.09], ["iki tepe birleşince genlik", 2 * Math.abs(Math.cos(0)), 2, 0]]; },
});
