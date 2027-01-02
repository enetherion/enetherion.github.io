// Her deney için arama motorunun da okuyabildiği sabit ders sayfası: /ders/<id>/ (tr) ve /learn/<slug>/ (en); ayrıca listeler ve öğretmen sayfaları.
// Metin deneyin kendi anlatımından (icerik.mjs), soru araclar/soru/*.txt dosyalarından gelir. meta.mjs çağırır ve adresleri site haritasına ekler.
import fs from 'node:fs';
import { ICERIK, DENEYLER, ALAN } from './icerik.mjs';
import { SORU } from './soru-uret.mjs';
const U = 'https://enetherion.com', k = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slug = (d) => d.ad[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const yol = (d, i) => (i ? `learn/${slug(d)}/` : `ders/${d.id}/`);
if (new Set(DENEYLER.map(slug)).size !== DENEYLER.length) throw new Error('aynı İngilizce adres iki kez');
const DU = [['', 'İlkokul ve üstü', 'Ortaokul ve üstü', 'Lise ve üstü', 'Üniversite'], ['', 'Ages 7+', 'Ages 11+', 'Ages 15+', 'University']];
const YAS = ['', '7-', '11-', '15-', '18-'];
const T = [
  { dil: 'English', ana: 'Ana sayfa', liste: 'Dersler', ogr: 'Öğretmenler için', soru: 'Günün sorusu', tah: 'Önce tahmin et', gor: 'Cevabı göster', dogru: 'Doğru cevap', nasil: 'Nasıl çalışır?', ac: 'Deneyi aç', yaz: 'Çalışma kâğıdını yazdır', dene: 'Kendin dene', ekle: 'Kendi sitene ekle', eklea: 'Bu deneyi blogunda, okul sitende ya da ders notunda ücretsiz gösterebilirsin. Kodu kopyalayıp sayfana yapıştır.', kop: 'Kodu kopyala', ben: 'Bunlara da bak', alt: 'deneyinden bir görüntü', giz: 'Gizlilik', kos: 'Koşullar',
    kag: ['Ad soyad', 'Sınıf', 'Tarih', '1. Tahminin', 'Neden böyle düşünüyorsun?', '2. Deneyi yap ve gördüğünü yaz', '3. Tahminin tuttu mu? Kendi cümlelerinle açıkla', 'Deneyin adresi'],
    adm: (d) => [`<b>Deneyi aç.</b> Hesap ya da kurulum gerekmez, telefonda ve bilgisayarda çalışır.`, `<b>Tek bir ayarı değiştir.</b> Ne olacağını önce tahmin et, sonra bak. Her seferinde yalnızca bir şeyi değiştir ki nedenini görebilesin.`, `<b>Ölçümleri izle.</b> Sayılar tahminini destekliyor mu? Desteklemiyorsa yukarıdaki açıklamayı yeniden oku.`] },
  { dil: 'Türkçe', ana: 'Home', liste: 'Lessons', ogr: 'For teachers', soru: 'Question of the day', tah: 'Make a prediction first', gor: 'Show the answer', dogru: 'The answer', nasil: 'How does it work?', ac: 'Open the experiment', yaz: 'Print the worksheet', dene: 'Try it yourself', ekle: 'Add it to your site', eklea: 'You can show this experiment for free on your blog, school site or lesson notes. Copy the code and paste it into your page.', kop: 'Copy the code', ben: 'See these too', alt: 'a view from the experiment', giz: 'Privacy', kos: 'Terms',
    kag: ['Name', 'Class', 'Date', '1. Your prediction', 'Why do you think so?', '2. Run the experiment and write down what you see', '3. Was your prediction right? Explain in your own words', 'Address of the experiment'],
    adm: (d) => [`<b>Open the experiment.</b> No account or installation needed; it runs on phones and computers.`, `<b>Change one setting.</b> Predict what will happen, then look. Change only one thing at a time so you can see the cause.`, `<b>Watch the measurements.</b> Do the numbers support your prediction? If not, read the explanation above again.`] },
];
const adresler = []; // [tr yolu, en yolu]
function sayfa(i, yollar, { baslik, ozet, govde, ld, gorsel = ['kapak/paylas.jpg', 1200, 630], sinif = '', js = '<script src="/sosyal/ders.js"></script>', ek = '', tur = 'article' }) {
  const t = T[i], u = `${U}/${yollar[i]}`, o = '/' + yollar[1 - i];
  fs.mkdirSync(yollar[i], { recursive: true });
  fs.writeFileSync(yollar[i] + 'index.html', `<!doctype html>
<html lang="${i ? 'en' : 'tr'}">
<head>
<!-- araclar/ders-uret.mjs üretir, elle değiştirme. -->
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${k(baslik)}</title>
<meta name="description" content="${k(ozet)}">
<link rel="canonical" href="${u}">
<link rel="alternate" hreflang="tr" href="${U}/${yollar[0]}">
<link rel="alternate" hreflang="en" href="${U}/${yollar[1]}">
<link rel="alternate" hreflang="x-default" href="${U}/${yollar[1]}">
<meta property="og:site_name" content="Enetherion">
<meta property="og:type" content="${tur}">
<meta property="og:url" content="${u}">
<meta property="og:title" content="${k(baslik.replace(/ · Enetherion$/, ''))}">
<meta property="og:description" content="${k(ozet)}">
<meta property="og:image" content="${U}/${gorsel[0]}">
<meta property="og:image:width" content="${gorsel[1]}">
<meta property="og:image:height" content="${gorsel[2]}">
<meta property="og:locale" content="${i ? 'en_US' : 'tr_TR'}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#05070d">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/ikon-192.png">
<link rel="preload" href="/sosyal/yazi/serif.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/sosyal/ders.css">
<link rel="stylesheet" href="/sosyal/tema.css">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...ld }).replace(/</g, '\\u003c')}</script>
<script src="/sosyal/hata.js" defer></script>
</head>
<body>
<main class="ders${sinif}">
<div class="ust"><a class="marka" href="/?lang=${i ? 'en' : 'tr'}"><img src="/favicon.svg" alt="" width="26" height="26">ENETHERION</a><a href="${o}" hreflang="${i ? 'tr' : 'en'}" lang="${i ? 'tr' : 'en'}">${t.dil}</a></div>
${govde}
<nav class="alt"><a href="/?lang=${i ? 'en' : 'tr'}">${t.ana}</a><a href="/${i ? 'learn/' : 'ders/'}">${t.liste}</a><a href="/soru/?lang=${i ? 'en' : 'tr'}">${t.soru}</a><a href="/${i ? 'teachers/' : 'ogretmen/'}">${t.ogr}</a><a href="/sosyal/gizlilik.html?lang=${i ? 'en' : 'tr'}">${t.giz}</a><a href="/sosyal/kosullar.html?lang=${i ? 'en' : 'tr'}">${t.kos}</a></nav>
</main>
${ek}<script src="/sosyal/tema.js"></script>
${js}
<script src="/sosyal/cerez.js"></script>
<script src="/sosyal/uygulama.js"></script>
</body>
</html>
`);
  if (!i) adresler.push(yollar);
}
const kurum = { '@type': 'Organization', name: 'Enetherion', url: U + '/', logo: U + '/ikon-512.png' };
const kirinti = (i, ad, u) => ({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: T[i].liste, item: `${U}/${i ? 'learn/' : 'ders/'}` }, { '@type': 'ListItem', position: 2, name: ad, item: u }] });
export const gomKodu = (d, i) => `<iframe src="${U}/${d.id}/?lang=${i ? 'en' : 'tr'}&amp;gom=1" title="${d.ad[i].replace(/"/g, '&quot;')}" width="100%" height="600" style="border:0;border-radius:10px" loading="lazy" allowfullscreen></iframe>\n<p><a href="${U}/${yol(d, i)}">${d.ad[i]} · Enetherion</a></p>`;
for (const d of DENEYLER) {
  const s = SORU[d.id], c = ICERIK[d.id], yy = [yol(d, 0), yol(d, 1)];
  // Aynı alandan, düzeyi en yakın üç deney
  const ben = DENEYLER.filter((x) => x.al === d.al && x.id !== d.id).map((x) => [Math.abs(x.du - d.du) + ((DENEYLER.indexOf(x) - DENEYLER.indexOf(d) + 171) % 171) / 200, x]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((x) => x[1]);
  for (const i of [0, 1]) {
    const t = T[i], u = `${U}/${yy[i]}`, h = ['A', 'B', 'C'], dc = s.c[s.d][i], dil = i ? 'en' : 'tr', deney = `/${d.id}/?lang=${dil}`;
    const govde = `<p class="etk">${k(ALAN[d.al][i])} · ${DU[i][d.du]}</p>
<h1>${k(s.s[i])}</h1>
<section class="sor" data-soru="${s.d}"><fieldset><legend>${t.tah}</legend>
${s.c.map((x, j) => `<button type="button" class="sik" disabled><b>${h[j]}</b><span>${k(x[i])}</span></button>`).join('\n')}
</fieldset><p class="cev" data-a="${k(s.a[i])}" aria-live="polite" hidden></p><details class="cvp"><summary>${t.gor}</summary><b>${t.dogru}: ${k(dc)}.</b> ${k(s.a[i])}</details></section>
<a class="sah" href="${deney}"><img src="/kapak/${d.id}.webp" alt="${k(d.ad[i])}: ${t.alt}" width="640" height="400"></a>
<p class="gir"><b>${k(d.ad[i])}.</b> ${k(d.oz[i])}</p>
<div class="dgm"><a class="bir" href="${deney}">${t.ac}</a><button type="button" id="yazdir" hidden>${t.yaz}</button></div>
<section class="met"><h2>${t.nasil}</h2>
${c.bilgi.map((p) => `<p>${k(p[i])}</p>`).join('\n')}
</section>
<section><h2>${t.dene}</h2><ol class="adm">${t.adm(d).map((x) => `<li>${x}</li>`).join('')}</ol></section>
<section><h2>${t.ben}</h2><div class="ben">${ben.map((x) => `<a href="/${yol(x, i)}"><img src="/kapak/${x.id}.webp" alt="" width="640" height="400" loading="lazy">${k(SORU[x.id].s[i])}</a>`).join('')}</div></section>
<section><h2>${t.ekle}</h2><p class="gir">${t.eklea}</p><textarea class="kod" readonly spellcheck="false" aria-label="${t.ekle}">${k(gomKodu(d, i))}</textarea><div class="dgm"><button type="button" id="kopya" hidden>${t.kop}</button></div></section>`;
    const g = t.kag, satir = (n) => '<i></i>'.repeat(n);
    const kagit = `<div class="kagit"><div class="kim"><span>${g[0]}:</span><span>${g[1]}:</span><span>${g[2]}:</span></div><h1>${k(s.s[i])}</h1><h2>${g[3]}</h2><ol>${s.c.map((x) => `<li>${k(x[i])}</li>`).join('')}</ol><p>${g[4]}</p>${satir(3)}<h2>${g[5]}</h2>${satir(5)}<h2>${g[6]}</h2>${satir(5)}<p class="adr">${g[7]}: ${U.replace('https://', '')}/${yy[i]}</p></div>\n`;
    sayfa(i, yy, { baslik: `${s.s[i]} · Enetherion`, ozet: `${dc}. ${s.a[i]}`.slice(0, 300), govde, ek: kagit, gorsel: [`kapak/${d.id}.webp`, 640, 400],
      ld: { '@graph': [{ '@type': 'LearningResource', name: s.s[i], alternateName: d.ad[i], description: d.oz[i], url: u, image: `${U}/kapak/${d.id}.webp`, inLanguage: dil, learningResourceType: 'Lesson', typicalAgeRange: YAS[d.du], about: ALAN[d.al][i], isAccessibleForFree: true, publisher: kurum, hasPart: { '@type': 'LearningResource', name: d.ad[i], url: `${U}/${d.id}/?lang=${dil}`, learningResourceType: 'Interactive simulation' } }, kirinti(i, s.s[i], u)] } });
  }
}
// ---- Ders listesi
const L = [
  { b: 'Dersler: 171 soruda bilim · Enetherion'.replace('171', DENEYLER.length), o: `Fizik, kimya, biyoloji, gök bilimi ve matematikten ${DENEYLER.length} soru. Önce tahmin et, sonra deneyi kendin yap. Ücretsiz, hesap gerekmez.`, h: 'Merak ettiğin soruyu seç', g: 'Her ders bir soruyla başlar. Önce tahmin et, sonra deneyi açıp cevabı kendin gör.', ara: 'Ara: gökkuşağı, basınç, kalp…', hd: 'Bütün düzeyler', ha: 'Bütün konular' },
  { b: `Lessons: science in ${DENEYLER.length} questions · Enetherion`, o: `${DENEYLER.length} questions from physics, chemistry, biology, astronomy and mathematics. Predict first, then run the experiment yourself. Free, no account needed.`, h: 'Pick a question you wonder about', g: 'Every lesson starts with a question. Predict first, then open the experiment and see the answer yourself.', ara: 'Search: rainbow, pressure, heart…', hd: 'All levels', ha: 'All topics' },
];
for (const i of [0, 1]) { const x = L[i], yy = ['ders/', 'learn/'];
  sayfa(i, yy, { baslik: x.b, ozet: x.o, tur: 'website', sinif: '', govde: `<h1>${x.h}</h1><p class="gir">${x.g}</p>
<div class="suz" hidden><input type="search" placeholder="${x.ara}" aria-label="${x.ara}"><select aria-label="${x.hd}"><option value="">${x.hd}</option>${[1, 2, 3, 4].map((n) => `<option value="${n}">${DU[i][n]}</option>`).join('')}</select><select aria-label="${x.ha}"><option value="">${x.ha}</option>${Object.entries(ALAN).map(([a, ad]) => `<option value="${a}">${k(ad[i])}</option>`).join('')}</select></div><p class="etk" id="sayi" aria-live="polite"></p>
${Object.entries(ALAN).map(([a, ad]) => `<section data-bolum><h2>${k(ad[i])}</h2><ul class="lst">${DENEYLER.filter((d) => d.al === a).sort((p, q) => p.du - q.du).map((d) => `<li data-du="${d.du}" data-al="${a}"><a href="/${yol(d, i)}"><b>${k(SORU[d.id].s[i])}</b><span>${k(d.ad[i])} · ${DU[i][d.du]}</span></a></li>`).join('')}</ul></section>`).join('\n')}`,
    ld: { '@type': 'CollectionPage', name: x.b, description: x.o, url: `${U}/${yy[i]}`, inLanguage: i ? 'en' : 'tr', publisher: kurum } }); }
// ---- Öğretmen sayfası
const ORN = ['serbest-dusus', 'ay-evreleri', 'devre', 'hucre', 'ph-olcegi', 'egik-atis'];
const O = [
  { b: 'Öğretmenler için ücretsiz fen deneyleri ve çalışma kâğıtları · Enetherion', o: `Derste tahtaya yansıtabileceğin ${DENEYLER.length} etkileşimli deney. Her biri için bir tahmin sorusu ve yazdırılabilir çalışma kâğıdı var. Ücretsiz, öğrenci hesabı gerekmez.`, h: 'Derste on dakikada bir deney', g: `Tahtaya yansıtabileceğin ${DENEYLER.length} deney, her biri için bir tahmin sorusu ve yazdırılabilir çalışma kâğıdı. Ücretsizdir, öğrencilerin hesap açması gerekmez.`, git: 'Ders seç', h1: 'Bir dersin akışı', a: [['Soruyu sor, 2 dakika.', 'Ders sayfasındaki soruyu tahtaya yansıt. Herkes bir şık seçsin ve nedenini yazsın. Cevabı henüz söyleme.'], ['Deneyi birlikte yap, 5 dakika.', 'Deneyi aç, ayarları sınıfın önerisiyle değiştir. Her değişiklikten önce ne olacağını sor.'], ['Açıklat, 3 dakika.', 'Tahmini tutmayanlara ne gördüklerini anlattır. Sayfadaki açıklamayla karşılaştırın.']], h2: 'Düzeye göre seç', dz: ['', 'İlkokul', 'Ortaokul', 'Lise', 'Üniversite'], n: 'ders', h3: 'Başlamak için altı ders', h4: 'Sık sorulanlar', q: [['Öğrencilerden veri toplanıyor mu?', 'Deneyleri ve ders sayfalarını kullanmak için hesap açmak gerekmez, ad ya da e-posta istenmez. Topluluk ve mesajlaşma bölümleri ise 15 yaş ve üzeri içindir, derste gerekmez.'], ['Ne gerekiyor?', 'Güncel bir tarayıcı ve internet yeterli. Akıllı tahta, bilgisayar, tablet ya da telefon olabilir.'], ['Okul sitesine ekleyebilir miyim?', 'Evet. Her ders sayfasının sonunda kopyalayabileceğin bir kod var.'], ['Hangi kazanıma uyuyor?', 'Dersleri konuya ve düzeye göre ayırdık, resmî kazanım numarası vermiyoruz. Kendi planına uyanı konu adından bulabilirsin.'], ['Bir hata gördüm, nereye yazayım?', 'Topluluk sayfasındaki iletişim bölümünden yazabilirsin. Bilimsel hataları öncelikle düzeltiyoruz.']], i: 'topluluk/?talep=1&lang=tr', ib: 'Bize yaz' },
  { b: 'Free science experiments and worksheets for teachers · Enetherion', o: `${DENEYLER.length} interactive experiments to show on the classroom screen, each with a prediction question and a printable worksheet. Free, no student accounts.`, h: 'One experiment, ten minutes of class', g: `${DENEYLER.length} experiments to show on the classroom screen, each with a prediction question and a printable worksheet. Free, and students need no accounts.`, git: 'Choose a lesson', h1: 'How a lesson runs', a: [['Ask the question, 2 minutes.', 'Show the question from the lesson page. Everyone picks an option and writes down why. Do not give the answer yet.'], ['Run the experiment together, 5 minutes.', 'Open the experiment and change the settings as the class suggests. Ask what will happen before every change.'], ['Let them explain, 3 minutes.', 'Ask those whose prediction failed to describe what they saw. Compare it with the explanation on the page.']], h2: 'Choose by level', dz: ['', 'Ages 7+', 'Ages 11+', 'Ages 15+', 'University'], n: 'lessons', h3: 'Six lessons to start with', h4: 'Common questions', q: [['Do you collect data from students?', 'The experiments and lesson pages need no account and ask for no name or email. The community and messaging sections are for ages 15 and over and are not needed in class.'], ['What do I need?', 'An up-to-date browser and an internet connection, on a smart board, computer, tablet or phone.'], ['Can I add it to our school site?', 'Yes. Every lesson page ends with a code you can copy.'], ['Which curriculum does it follow?', 'Lessons are sorted by topic and level, not by official curriculum codes, so you can match them to your own plan.'], ['I found a mistake. Where do I report it?', 'Write to us through the contact form on the community page. Scientific mistakes are fixed first.']], i: 'topluluk/?talep=1&lang=en', ib: 'Write to us' },
];
for (const i of [0, 1]) { const x = O[i], yy = ['ogretmen/', 'teachers/'], li = i ? '/learn/' : '/ders/';
  sayfa(i, yy, { baslik: x.b, ozet: x.o, tur: 'website', govde: `<h1>${x.h}</h1><p class="gir">${x.g}</p><div class="dgm"><a class="bir" href="${li}">${x.git}</a></div>
<section><h2>${x.h1}</h2><ol class="adm">${x.a.map((a) => `<li><b>${a[0]}</b> ${a[1]}</li>`).join('')}</ol></section>
<section><h2>${x.h2}</h2><ul class="lst">${[1, 2, 3, 4].map((n) => `<li><a href="${li}?du=${n}"><b>${x.dz[n]}</b><span>${DENEYLER.filter((d) => d.du === n).length} ${x.n}</span></a></li>`).join('')}</ul></section>
<section><h2>${x.h3}</h2><div class="ben alti">${ORN.map((id) => DENEYLER.find((d) => d.id === id)).map((d) => `<a href="/${yol(d, i)}"><img src="/kapak/${d.id}.webp" alt="" width="640" height="400" loading="lazy">${k(SORU[d.id].s[i])}</a>`).join('')}</div></section>
<section class="met"><h2>${x.h4}</h2>${x.q.map((q) => `<p><b>${q[0]}</b><br>${q[1]}</p>`).join('\n')}<div class="dgm"><a href="/${x.i.replace('&', '&amp;')}">${x.ib}</a></div></section>`,
    ld: { '@type': 'WebPage', name: x.b, description: x.o, url: `${U}/${yy[i]}`, inLanguage: i ? 'en' : 'tr', audience: { '@type': 'EducationalAudience', educationalRole: 'teacher' }, publisher: kurum } }); }
fs.writeFileSync('sosyal/dersler.js', `// araclar/ders-uret.mjs üretir: deney kimliği -> İngilizce ders adresi (/learn/<adres>/). Türkçesi /ders/<kimlik>/\nglobalThis.DERS_EN = ${JSON.stringify(Object.fromEntries(DENEYLER.map((d) => [d.id, slug(d)])))};\n`);
export const DERS_ADRES = adresler;
console.log('ders sayfası:', adresler.length * 2);
