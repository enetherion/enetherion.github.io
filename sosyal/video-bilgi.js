// Video kategorileri, düzeyler, diller ve deneyler: [kimlik, Türkçe, İngilizce] (uygulamadaki src/lib/videobilgi.ts ile aynı)
export const KAT = [["fizik","Fizik","Physics"],["uzay","Uzay ve gökbilim","Space"],["kimya","Kimya","Chemistry"],["biyoloji","Biyoloji","Biology"],["matematik","Matematik","Maths"],["teknoloji","Teknoloji","Technology"],["dunya","Dünya ve iklim","Earth and climate"],["saglik","Sağlık","Health"],["tarih","Bilim tarihi","History of science"],["deney","Deney ve yapım","Experiments and builds"],["egitim","Ders anlatımı","Lessons"],["gunluk","Günlük hayat","Daily life"],["eglence","Eğlence","Entertainment"],["muzik","Müzik","Music"],["oyun","Oyun","Gaming"],["diger","Diğer","Other"]];
export const DUZEY = [["herkes","Herkes için","For everyone"],["orta","Lise düzeyi","High school"],["ileri","Üniversite ve üstü","University and above"]];
export const DIL = [["tr","Türkçe","Turkish"],["en","İngilizce","English"],["de","Almanca","German"],["es","İspanyolca","Spanish"],["fr","Fransızca","French"],["ar","Arapça","Arabic"],["ru","Rusça","Russian"],["yok","Konuşma yok","No speech"],["diger","Diğer","Other"]];
export const GOR = [["public","Herkese açık","Public"],["followers","Yalnızca takipçilerim","Followers only"],["private","Yalnızca ben","Only me"]];
export const LIS = [["standart","Tüm hakları saklı","All rights reserved"],["ccby","Creative Commons (CC BY): adım verilerek kullanılabilir","Creative Commons (CC BY): free to use with credit"]];
export const SIMLER = [["cift-sarkac", "Çift Sarkaç", "Double Pendulum"], ["yorunge", "Kütleçekim Kum Havuzu", "Gravity Sandbox"], ["dalgalar", "Dalga Tankı", "Wave Tank"], ["elektrik", "Elektrik Alanı Laboratuvarı", "Electric Field Lab"], ["gaz", "Gaz Kutusu", "Gas Box"], ["optik", "Işık Masası", "Light Table"], ["kuantum", "Kuantum Tüneli", "Quantum Tunnel"], ["gorelilik", "Görelilik", "Relativity"], ["ruzgar", "Rüzgâr Tüneli", "Wind Tunnel"], ["devre", "Devre Atölyesi", "Circuit Workshop"], ["manyetizma", "Manyetizma Laboratuvarı", "Magnetism Lab"], ["roket", "Roket ve Yörünge", "Rockets & Orbits"], ["karadelik", "Kara Delik", "Black Hole"], ["ses", "Ses ve Müzik", "Sound & Strings"]];
export const ad = (liste, id, lang) => { const x = liste.find((k) => k[0] === id); return x ? x[lang === "tr" ? 1 : 2] : ""; };
// Açıklamadaki "0:00 Giriş" satırlarından bölümler (YouTube kuralı: 0:00 ile başlar, en az 3 bölüm, sıralı)
export function bolumler(metin, sure) {
  const r = [];
  for (const s of String(metin || "").split("\n")) { const m = s.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+[-–—:]?\s*(.{1,100})$/); if (m) r.push({ s: (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3], ad: m[4] }); }
  if (r.length < 3 || r[0].s !== 0) return [];
  for (let i = 1; i < r.length; i++) if (r[i].s <= r[i - 1].s) return [];
  return sure && r[r.length - 1].s >= sure ? [] : r;
}
