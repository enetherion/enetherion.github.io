// Bütün sayfaların arama motoru ve paylaşım bilgilerini, site haritasını ve hata bildiricinin sürümünü yazar.
// Kullanım: node araclar/meta.mjs (deney-uret.mjs sonunda kendiliğinden çalışır)
import fs from 'node:fs';
await import('../sosyal/deneyler.js');
const { DERS_ADRES } = await import('./ders-uret.mjs');
const DILV = /DIL_SURUM = "(\w+)"/.exec(fs.readFileSync('sosyal/dil.js', 'utf8'))[1], DILLER = ['tr', 'en', 'es', 'pt', 'de', 'fr', 'ar'];
const U = 'https://enetherion.com', D = globalThis.DENEYLER, A = globalThis.DENEY_ALAN;
const k = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// Çevirisi tamamlanmamış deneyler arama motoruna yalnız Türkçe ve İngilizce bildirilir
const HAZIR = JSON.parse(fs.readFileSync('araclar/dil/hazir.json', 'utf8'));
const dl = (y) => y.startsWith('sosyal/') || y === 'soru/' || (D.some((d) => d.id + '/' === y) && !HAZIR.includes(y.slice(0, -1))) ? ['tr', 'en'] : DILLER;
const GENEL = { tr: 'Enetherion: tarayıcıda çalışan 171 etkileşimli bilim deneyi, bilim haberleri, videolar ve topluluk. Ücretsiz.'.replace('171', D.length), en: `Enetherion: ${D.length} interactive science experiments that run in your browser, plus science news, videos and a community. Free.` };
const S = [
  ['', ['Enetherion · Açık bilim laboratuvarı', 'Enetherion · Open science laboratory'], [GENEL.tr, GENEL.en]],
  ['yollar/', ['Öğrenme yolları', 'Learning paths'], ['Kolaydan zora sıralı sekiz öğrenme yolu: hareket, ışık, elektrik, gökyüzü, ses, madde, canlılık ve kuantum.', 'Eight learning paths from easy to hard: motion, light, electricity, the sky, sound, matter, life and quantum.']],
  ['soru/', ['Günün sorusu', 'Question of the day'], ['Her gün bir bilim sorusu. Tahmin et, serini sürdür, sonra deneyi yapıp cevabı kendin gör.', 'One science question a day. Predict, keep your streak, then run the experiment and see the answer yourself.']],
  ['kesifler/', ['Keşifler', 'Discoveries'], ['Uzay ve fizik haberleri, yeni arXiv makaleleri ve fiziği değiştiren klasik makaleler tek yerde.', 'Space and physics news, new arXiv papers and the classic papers that changed physics, in one place.']],
  ['topluluk/', ['Topluluk', 'Community'], ['Kurduğun deneyleri paylaş, meraklı insanları takip et, gruplarda bilim konuş.', 'Share the experiments you build, follow curious people and talk science in groups.']],
  ['videolar/', ['Videolar', 'Videos'], ['Deneyler, belgeseller ve anlatımlar: bilim seçkisi ve topluluk videoları.', 'Experiments, documentaries and explainers: science picks and community videos.']],
];
function yaz(yol, ad, oz, gorsel, ld) {
  const f = yol + 'index.html'; let h = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  h = h.replace(/<!--META-->[\s\S]*?<!--\/META-->\n?/g, '').replace(/<!--NOS-->[\s\S]*?<!--\/NOS-->\n?/g, '');
  const son = h.indexOf('</head>'); let bas = h.slice(0, son), kalan = h.slice(son);
  bas = bas.replace(/<meta (?:name="(?:description|twitter:[^"]*)"|property="og:[^"]*")[^>]*>\n?/g, '');
  const u = U + '/' + yol, m = `<!--META-->
<meta name="description" content="${k(oz[1])} ${k(oz[0])}">
${dl(yol).map((x) => `<link rel="alternate" hreflang="${x}" href="${u}?lang=${x}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${u}">
<script>(()=>{const l=/[?&]lang=(${dl(yol).join('|')})/.exec(location.search),c=document.createElement("link");c.rel="canonical";c.href="${u}"+(l?"?lang="+l[1]:"");document.head.append(c)})()</script>
<meta property="og:site_name" content="Enetherion">
<meta property="og:type" content="website">
<meta property="og:url" content="${u}">
<meta property="og:title" content="${k(ad[0] === ad[1] ? ad[0] : ad[1] + ' · ' + ad[0])}">
<meta property="og:description" content="${k(oz[1])}">
<meta property="og:image" content="${U}/${gorsel[0]}">
<meta property="og:image:width" content="${gorsel[1]}">
<meta property="og:image:height" content="${gorsel[2]}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/sosyal/yazi/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/sosyal/yazi/serif.woff2" as="font" type="font/woff2" crossorigin>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...ld }).replace(/</g, '\\u003c')}</script>
<script src="/sosyal/hata.js" defer></script>
<script src="/sosyal/dil.js?v=${DILV}"${gorsel[1] === 640 ? ' data-deney' : ''}></script>
<!--/META-->
`;
  kalan = kalan.replace(/<body[^>]*>\n?/, (b) => b.trimEnd() + `\n<!--NOS--><noscript><h1>${k(ad[0])} · ${k(ad[1])}</h1><p>${k(oz[0])}</p><p>${k(oz[1])}</p><p>Bu sayfa için JavaScript açık olmalı. / This page needs JavaScript.</p></noscript><!--/NOS-->\n`);
  fs.writeFileSync(f, bas + m + kalan);
}
const kurum = { '@type': 'Organization', name: 'Enetherion', url: U + '/', logo: U + '/ikon-512.png' }, kart = ['kapak/paylas.jpg', 1200, 630];
for (const [y, ad, oz] of S) yaz(y, ad, oz, kart, y ? { '@type': 'CollectionPage', name: ad[1], alternateName: ad[0], description: oz[1], url: U + '/' + y, inLanguage: dl(y), isPartOf: { '@type': 'WebSite', name: 'Enetherion', url: U + '/' } } : { '@type': 'WebSite', name: 'Enetherion', url: U + '/', description: oz[1], inLanguage: dl(''), publisher: kurum });
const DU = ['', 'Primary school', 'Middle school', 'High school', 'University'];
for (const d of D) yaz(d.id + '/', d.ad, d.oz, [`kapak/${d.id}.webp`, 640, 400], { '@type': 'LearningResource', name: d.ad[1], alternateName: d.ad[0], description: d.oz[1], url: `${U}/${d.id}/`, image: `${U}/kapak/${d.id}.webp`, inLanguage: dl(d.id + '/'), learningResourceType: 'Interactive simulation', educationalLevel: DU[d.du], about: A[d.al][1], isAccessibleForFree: true, publisher: kurum });
const yollar = [...S.map((x) => x[0]), ...D.map((d) => d.id + '/'), 'sosyal/gizlilik.html', 'sosyal/kosullar.html'];
fs.writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${yollar.flatMap((y) => dl(y).map((l) => `<url><loc>${U}/${y}?lang=${l}</loc>${dl(y).map((x) => `<xhtml:link rel="alternate" hreflang="${x}" href="${U}/${y}?lang=${x}"/>`).join('')}</url>`)).join('\n')}\n${DERS_ADRES.flatMap((y) => y.map((x) => `<url><loc>${U}/${x}</loc><xhtml:link rel="alternate" hreflang="tr" href="${U}/${y[0]}"/><xhtml:link rel="alternate" hreflang="en" href="${U}/${y[1]}"/></url>`)).join('\n')}\n</urlset>\n`);
fs.writeFileSync('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${U}/sitemap.xml\n`);
const v = /SURUM = "(v\d+)/.exec(fs.readFileSync('sw.js', 'utf8'))[1]; fs.writeFileSync('sosyal/hata.js', fs.readFileSync('sosyal/hata.js', 'utf8').replace(/p_surum: "[^"]*"/, `p_surum: "${v}"`));
console.log('sayfa bilgisi:', S.length + D.length, '· site haritası:', yollar.reduce((a, y) => a + dl(y).length, 0) + DERS_ADRES.length * 2, 'adres ·', v);
