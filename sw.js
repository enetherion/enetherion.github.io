// Enetherion · service worker
// 1) Çevrim dışı çalışma: simülasyonlar internetsiz de açılır.
// 2) Anlık bildirimler.
// Hesap, mesaj ve video verileri (Supabase, video deposu) ASLA önbelleğe alınmaz.
const SURUM = "v63-2027-01-02";
const ONBELLEK = "enetherion-" + SURUM;
const SIMS = ["cift-sarkac","yorunge","dalgalar","elektrik","gaz","optik","kuantum","gorelilik","ruzgar","devre","manyetizma","roket","karadelik","ses","egik-atis","egik-duzlem","carpisma","newton-besigi","yay","serbest-dusus","ipte-dalga","fourier","maddenin-halleri","kaldirma-kuvveti","induksiyon","fotoelektrik","orbitaller","yari-omur","renk-karistirma","gokkusagi","ay-evreleri","mevsimler","periyodik-tablo","molekul-sekilleri","dogal-secilim","salgin","birim-cember","turev-integral","fraktal","galton","siralama","sinir-agi","kaykay-parki","cam-kirma","isi-iletimi","isitma-egrisi","venturi","elektrik-motoru","statik-balon","alternatif-akim","goz","tek-tek-yarik","zincirleme-tepkime","isik-hizinda","bukulen-uzay","tutulma","gunes-sistemi","yildiz-yasami","atom-kurucu","ph-olcegi","denklestirme","kalitim","kalp","hucre","su-dongusu","sera-etkisi","levhalar","kopru","ruzgar-turbini","ivmeolcer","ses-tayfi","telefonla-g","vuru","duran-dalga","org-borusu","ses-patlamasi","ses-hizi","fisilti-galerisi","gurultu-onleme","desibel","isitme-araligi","muzik-araliklari","tamperaman","grup-hizi","ses-kirinimi","faz-dizisi","maxwell-cini","kaynama","akis-turleri","kan-akisi","transformator","iletim-hatti","lc-devresi","radyo-ayari","kirchhoff","wheatstone","mantik-kapilari","gunes-paneli","faraday-kafesi","katot-isini","kutle-spektrometresi","siklotron","hall-etkisi","girdap-freni","halbach","aynalar","kaleydoskop","teleskop","mikroskop-siniri","igne-deligi","serap","batan-gunes","fiber-optik","kutuplanma","isik-hizini-olcme","golge","renk-korlugu","negatif-kirilma","gunes-firini","bohr-atomu","atom-modelleri","rutherford","compton","franck-hertz","stern-gerlach","belirsizlik","kuantum-halkasi","kuantum-noktalari","schrodinger-kedisi","kabuk-doldurma","molekul-titresimi","alfa-beta-gama","cekirdek-kurucu","kaynasma","kuark-kurucu","es-zamanlilik","hizlari-toplama","kutlecekim-zamani","merkur-yorungesi","genisleyen-evren","kepler-yasalari","yercekimi-sapani","lagrange-noktalari","aya-inis","uydu-cesitleri","yildiz-sallanmasi","roche-siniri","kuyruklu-yildiz","tepkime-hizi","kimyasal-denge","aktiflesme-enerjisi","kimyasal-bag","tuzun-cozunmesi","alev-testi","gaz-yasalari","difuzyon-yarisi","ozmoz","sabun","ozon-tabakasi","enzim","zar-gecisi","sinaps","gorme-yolu","kas-kayan-iplikler","baca-dumani","plastik-okyanus","genetik-roketler","radar","mikrodalga","dokunmatik-ekran","su-aritma"];
const ONCEDEN = ["/", "/cevrimdisi.html", "/favicon.svg", "/ikon-192.png", "/ikon-512.png",
  "/sosyal/paylas.js", "/sosyal/cerez.js", "/sosyal/tanitim.js", "/sosyal/gunun.js", "/soru/", "/sosyal/sorular.js", "/sosyal/dersler.js", "/sosyal/ders.css", "/sosyal/ders.js", "/sosyal/baglanti.js", "/sosyal/yorum.js", "/sosyal/uygulama.js", "/sosyal/menu.js", "/sosyal/tema.css", "/sosyal/yazi/inter.woff2", "/sosyal/yazi/inter-tr.woff2", "/sosyal/yazi/serif.woff2", "/sosyal/yazi/serif-tr.woff2", "/sosyal/yazi/mono.woff2", "/sosyal/yollar.js", "/sosyal/hata.js", "/yollar/", "/sosyal/tema.js", "/sosyal/dunya.js", "/sosyal/cizim.js", "/sosyal/deney.js", "/sosyal/deney.css", "/sosyal/deneyler.js", ...SIMS.map((s) => `/${s}/`)];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(ONBELLEK);
    // Biri başarısız olsa da diğerleri kaydedilsin
    await Promise.all(ONCEDEN.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("enetherion-") && k !== ONBELLEK) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Yalnızca kendi sitemiz ve jsDelivr kütüphaneleri önbelleğe alınır
const KENDI = (u) => u.origin === self.location.origin;
const CDN = (u) => u.hostname === "cdn.jsdelivr.net";
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (!KENDI(u) && !CDN(u)) return; // Supabase, video deposu, KLIPY vb.: doğrudan ağ
  if (KENDI(u) && u.pathname.startsWith("/veri/")) return; // haber verisi hep taze (sayfa kendisi yönetir)
  if (req.mode === "navigate") {
    // Sayfalar: önce ağ (her zaman güncel), ağ yoksa önbellek, o da yoksa çevrim dışı sayfası
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok) { const c = await caches.open(ONBELLEK); c.put(u.origin + u.pathname, r.clone()); }
        return r;
      } catch {
        const c = await caches.open(ONBELLEK);
        return (await c.match(u.origin + u.pathname)) || (await c.match("/cevrimdisi.html")) || Response.error();
      }
    })());
    return;
  }
  // Diğer dosyalar: önbellekten hızlı ver, arkada güncelle
  e.respondWith((async () => {
    const c = await caches.open(ONBELLEK);
    const hit = await c.match(req);
    const net = fetch(req).then((r) => { if (r.ok && (r.type === "basic" || r.type === "cors")) c.put(req, r.clone()); return r; }).catch(() => null);
    return hit || (await net) || Response.error();
  })());
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Enetherion", {
    body: d.body || "",
    icon: "/ikon-192.png",
    badge: "/ikon-rozet.png",
    tag: d.tag || undefined,
    renotify: !!d.tag && !d.sessiz, // aynı sohbetten yeni mesaj eskisinin yerine geçer; ne zaman öteceğine sunucu karar verir
    silent: !!d.sessiz,
    data: { url: d.url || "/topluluk/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  let url;
  try { url = new URL(e.notification.data && e.notification.data.url || "/topluluk/", self.location.origin); } catch { url = new URL("/topluluk/", self.location.origin); }
  if (url.origin !== self.location.origin) url = new URL("/topluluk/", self.location.origin);
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin && "focus" in w) {
        try { await w.focus(); return await w.navigate(url.href); } catch { /* yeni pencere aç */ }
      }
    }
    return self.clients.openWindow(url.href);
  })());
});
