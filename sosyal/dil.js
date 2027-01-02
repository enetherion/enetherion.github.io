// Enetherion · çeviri katmanı. Sayfalar Türkçe ve İngilizce yazılır; öteki dillerde sayfa İngilizce çalışır ve
// görünen her metin (sayfa, düğme, canvas) sözlükten çevrilir. Sözlükler: /sosyal/dil/<dil>/ (araclar/dil-uret.mjs üretir).
(() => {
  const ADLAR = { tr: "Türkçe", en: "English", es: "Español", pt: "Português", de: "Deutsch", fr: "Français", ar: "العربية" };
  const YENI = ["es", "pt", "de", "fr", "ar"], html = document.documentElement;
  const al = URLSearchParams.prototype.get, koy = URLSearchParams.prototype.set;
  const oku = () => { try { return localStorage.getItem("dil"); } catch { return null; } }, yaz = (v) => { try { v ? localStorage.setItem("dil", v) : localStorage.removeItem("dil"); } catch {} };
  const url = new URLSearchParams(location.search).get("lang"), tarayici = (navigator.language || "").slice(0, 2).toLowerCase();
  let kayitli = oku(), D = null;
  if (YENI.includes(url)) { D = url; yaz(url); }
  else if (url === "tr") D = null;
  else if (YENI.includes(kayitli)) D = kayitli;
  else if (!url && !kayitli && YENI.includes(tarayici)) { let k = null; try { k = localStorage.getItem("lang"); } catch {} if (k !== "tr" && k !== "en") D = tarayici; }
  window.DIL = D;
  // Metinleri beş dile tam çevrilmiş deneyler (araclar/dil-uret.mjs yazar). Ötekiler yarım çevrilmesin diye İngilizce açılır.
  const HAZIR = ["cift-sarkac","yorunge","dalgalar","elektrik","gaz","optik","kuantum","gorelilik","ruzgar","devre","manyetizma","roket","karadelik","ses","egik-atis","egik-duzlem","carpisma","newton-besigi","yay","serbest-dusus","ipte-dalga","fourier","maddenin-halleri","kaldirma-kuvveti","induksiyon","fotoelektrik","orbitaller","yari-omur","renk-karistirma","gokkusagi","ay-evreleri","mevsimler","periyodik-tablo","molekul-sekilleri","dogal-secilim","salgin","birim-cember","turev-integral","fraktal","galton","siralama","sinir-agi","kaykay-parki","cam-kirma","isi-iletimi","isitma-egrisi","venturi","elektrik-motoru","statik-balon","alternatif-akim","goz","tek-tek-yarik","zincirleme-tepkime","isik-hizinda","bukulen-uzay","tutulma","gunes-sistemi","yildiz-yasami","atom-kurucu","ph-olcegi","denklestirme","kalitim","kalp","hucre","su-dongusu","sera-etkisi","levhalar","kopru","ruzgar-turbini","ivmeolcer","ses-tayfi","telefonla-g","vuru","duran-dalga","org-borusu","ses-patlamasi","ses-hizi","fisilti-galerisi","gurultu-onleme","desibel","isitme-araligi","muzik-araliklari","tamperaman","grup-hizi","ses-kirinimi","faz-dizisi","maxwell-cini","kaynama","akis-turleri","kan-akisi","transformator","iletim-hatti","lc-devresi","radyo-ayari","kirchhoff","wheatstone","mantik-kapilari","gunes-paneli","faraday-kafesi","katot-isini","kutle-spektrometresi","siklotron","hall-etkisi","girdap-freni","halbach","aynalar","kaleydoskop","teleskop","mikroskop-siniri","igne-deligi","serap","batan-gunes","fiber-optik","kutuplanma","isik-hizini-olcme","golge","renk-korlugu","negatif-kirilma","gunes-firini","bohr-atomu","atom-modelleri","rutherford","compton","franck-hertz","stern-gerlach","belirsizlik","kuantum-halkasi","kuantum-noktalari","schrodinger-kedisi","kabuk-doldurma","molekul-titresimi","alfa-beta-gama","cekirdek-kurucu","kaynasma","kuark-kurucu","es-zamanlilik","hizlari-toplama","kutlecekim-zamani","merkur-yorungesi","genisleyen-evren","kepler-yasalari","yercekimi-sapani","lagrange-noktalari","aya-inis","uydu-cesitleri","yildiz-sallanmasi","roche-siniri","kuyruklu-yildiz","tepkime-hizi","kimyasal-denge","aktiflesme-enerjisi","kimyasal-bag","tuzun-cozunmesi","alev-testi","gaz-yasalari","difuzyon-yarisi","ozmoz","sabun","ozon-tabakasi","enzim","zar-gecisi","sinaps","gorme-yolu","kas-kayan-iplikler","baca-dumani","plastik-okyanus","genetik-roketler","radar","mikrodalga","dokunmatik-ekran","su-aritma"], bu = location.pathname.split("/").filter(Boolean)[0] || "";
  const eksikDeney = D && document.currentScript && document.currentScript.hasAttribute("data-deney") && !HAZIR.includes(bu);

  const yasal = location.pathname.startsWith("/sosyal/");

  // ---- Dil menüsü: her sayfadaki #lang düğmesi bunu açar ----
  const simdi = () => D || ((html.lang || "").startsWith("tr") ? "tr" : "en");
  function sec(k, dugme) {
    kapat();
    if (k === simdi()) return;
    if (!D && !YENI.includes(k)) { yaz(null); dugme.dispatchEvent(new CustomEvent("dil", { bubbles: false })); gec = true; dugme.click(); gec = false; try { const u = new URL(location.href); if (u.searchParams.has("lang")) { u.searchParams.set("lang", k); history.replaceState(history.state, "", u.href); } } catch {} return; }
    yaz(YENI.includes(k) ? k : null);
    try { if (!YENI.includes(k)) localStorage.setItem("lang", k); } catch {}
    const u = new URL(location.href); koy.call(u.searchParams, "lang", k); location.href = u.href;
  }
  let gec = false, menu = null;
  const kapat = () => { if (menu) { menu.remove(); menu = null; } };
  function ac(b) {
    if (menu) return kapat();
    menu = document.createElement("div"); menu.className = "dilmenu keep"; menu.setAttribute("role", "menu");
    for (const [k, ad] of Object.entries(ADLAR)) { const o = document.createElement("button"); o.type = "button"; o.lang = k; o.dir = k === "ar" ? "rtl" : "ltr"; o.textContent = ad; o.setAttribute("role", "menuitemradio"); o.setAttribute("aria-checked", String(k === simdi())); o.onclick = (e) => { e.stopPropagation(); sec(k, b); }; menu.append(o); }
    (b.closest("dialog") || document.body).append(menu);
    const r = b.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + "px";
    menu.style.top = (r.bottom + h + 8 > innerHeight && r.top > h + 8 ? r.top - h - 6 : Math.min(r.bottom + 6, Math.max(8, innerHeight - h - 8))) + "px";
    (menu.querySelector('[aria-checked="true"]') || menu.firstChild).focus({ preventScroll: true });
  }
  addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("#lang, [data-dil]");
    if (b && !gec) { e.preventDefault(); e.stopImmediatePropagation(); ac(b); }
    else if (menu && !menu.contains(e.target)) kapat();
  }, true);
  addEventListener("keydown", (e) => {
    if (!menu) return;
    if (e.key === "Escape") { e.stopPropagation(); kapat(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const l = [...menu.children], i = l.indexOf(document.activeElement); l[(i + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length].focus(); }
  }, true);
  addEventListener("resize", kapat); addEventListener("scroll", kapat, { passive: true });
  // Düğmede her zaman şu anki dil yazsın
  const etiket = () => { for (const b of document.querySelectorAll("#lang")) { const k = simdi().toUpperCase(); if (b.textContent !== k) b.textContent = k; if (b.getAttribute("aria-label") !== "Language: " + ADLAR[simdi()]) { b.setAttribute("aria-label", "Language: " + ADLAR[simdi()]); b.setAttribute("aria-haspopup", "menu"); b.title = ADLAR[simdi()]; } } };
  const stil = document.createElement("style");
  stil.textContent = `.dilmenu{position:fixed;z-index:9999;min-width:168px;padding:6px;background:#171a1f;border:1px solid rgba(255,255,255,.16);border-radius:10px;display:grid;gap:2px}
.dilmenu button{all:unset;box-sizing:border-box;padding:9px 12px;border-radius:6px;font:500 14px/1.3 'Inter Variable',Inter,system-ui,sans-serif;color:#ececea;cursor:pointer}
.dilmenu button:hover,.dilmenu button:focus-visible{background:rgba(255,255,255,.07)}.dilmenu button[aria-checked=true]{color:#e9b45a}
html[dir=rtl] canvas{direction:ltr}html[dir=rtl] .back svg{transform:scaleX(-1)}
html[dir=rtl]{--mono:var(--sans);--serif:var(--sans)}html[dir=rtl] :not(.brandmark,.logo,.brand){letter-spacing:0!important}html[dir=rtl] :is(em,i){font-style:normal}
html[dir=rtl] :where(h1,h2,h3,h4,p,li,.name,.handle,.body,.t,.h){unicode-bidi:plaintext;text-align:right}html[dir=rtl] .handle{direction:ltr;text-align:right}
html[dir=rtl] :is(output,.stat .v,.facts b,label.row b,label.row span:last-child){unicode-bidi:plaintext;text-align:right}`;
  document.head.append(stil);
  new MutationObserver(etiket).observe(html, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["lang"] });
  if (!D) return;

  // ---- Sayfanın kendisi İngilizce çalışır ----
  html.lang = eksikDeney || yasal ? "en" : D; if (D === "ar" && !eksikDeney && !yasal) html.dir = "rtl";
  
  URLSearchParams.prototype.get = function (k) { const v = al.call(this, k); return k === "lang" && v ? "en" : v; };
  URLSearchParams.prototype.set = function (k, v) { return koy.call(this, k, k === "lang" ? D : v); };
  try { localStorage.setItem("lang", "en"); } catch {}
  Object.defineProperty(navigator, "language", { get: () => "en", configurable: true });
  for (const o of ["pointerdown", "click", "focusin", "contextmenu"]) addEventListener(o, (e) => { // bağlantılar seçili dili taşısın
    const a = e.target.closest && e.target.closest("a[href]"); if (a && a.origin === location.origin && /[?&]lang=en\b/.test(a.search)) { const u = new URL(a.href); koy.call(u.searchParams, "lang", D); a.href = u.href; }
  }, true);
  // Yasal metinler çevrilmez; Türkçe ya da İngilizce aslı gösterilir
  if (eksikDeney || yasal) {
    window.DIL = null; if (yasal) return;
    const not = { es: "Este experimento aún no está traducido; se muestra en inglés.", pt: "Este experimento ainda não foi traduzido; é mostrado em inglês.", de: "Dieses Experiment ist noch nicht übersetzt und erscheint auf Englisch.", fr: "Cette expérience n'est pas encore traduite ; elle s'affiche en anglais.", ar: "لم تُترجم هذه التجربة بعد، لذا تظهر بالإنجليزية." }[D];
    addEventListener("DOMContentLoaded", () => { const t = document.querySelector(".tagline"); if (!t) return; const p = document.createElement("p"); p.lang = D; p.dir = D === "ar" ? "rtl" : "ltr"; p.style.cssText = "margin:8px 0 14px;font-size:13px;color:var(--faint,#8d9096)"; p.textContent = not; t.after(p); });
    return;
  }
  const yer = (l) => (l === undefined || /^en\b/.test(String(l)) ? D : l);
  for (const [T, ad] of [[Date, "toLocaleDateString"], [Date, "toLocaleTimeString"], [Date, "toLocaleString"], [Number, "toLocaleString"]]) { const f = T.prototype[ad]; T.prototype[ad] = function (l, o) { l = yer(l); return f.call(this, l === "ar" ? "ar-u-nu-latn" : l, o); }; }

  const sozluk = new Map(), kalip = [], cikti = new Set(), onbellek = new Map();
  const EN_BAS = /^[^\p{L}\p{N}{(“"'#@+−-]+/u, EN_SON = /[\s→↗▾←]+$/u;
  const kac = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  window.DIL_EKLE = (o) => {
    for (const [en, c] of Object.entries(o)) {
      cikti.add(c);
      if (!/\{\w+\}/.test(en)) { sozluk.set(en, c); continue; }
      const ad = []; const re = en.split(/(\{\w+\})/).map((p) => (/^\{\w+\}$/.test(p) ? (ad.push(p), "([\\s\\S]+?)") : kac(p))).join("");
      sozluk.set(en, c);
      kalip.push({ re: new RegExp("^" + re + "$"), ad, c, ipucu: en.split(/\{\w+\}/).sort((a, b) => b.length - a.length)[0], uz: en.replace(/\{\w+\}/g, "").length });
    }
    kalip.sort((a, b) => b.uz - a.uz); onbellek.clear();
  };
  function bul(s, d) { // s: kırpılmış metin; bulunamazsa null
    const t = sozluk.get(s); if (t !== undefined) return t;
    if (d > 3 || !/[A-Za-z]{2}/.test(s)) return null;
    for (const k of kalip) if (s.includes(k.ipucu)) { const m = k.re.exec(s); if (m) { let r = k.c; k.ad.forEach((a, i) => { r = r.replace(a, () => parca(m[i + 1], d + 1)); }); return r; } }
    for (const ay of [" · ", ": ", " = ", ", ", " / "]) if (s.includes(ay)) { let n = 0; const p = s.split(ay).map((x) => { const y = parca(x, d + 1); if (y !== x) n++; return y; }); if (n) return p.join(ay); }
    let m = /^([\d.,+−–×≈~<>%\s-]+)(\D.*)$/su.exec(s); if (m) { const y = parca(m[2], d + 1); if (y !== m[2]) return m[1] + y; }
    m = /^(.*?\D)([\s\d.,+−–×≈~%:-]*\d[\d.,%]*)$/su.exec(s); if (m) { const y = parca(m[1], d + 1); if (y !== m[1]) return y + m[2]; }
    m = /^(.*\S)\s*([:.!?…])$/su.exec(s); if (m) { const y = parca(m[1], d + 1); if (y !== m[1]) return y + m[2]; }
    return null;
  }
  function parca(s, d = 0) {
    const b = EN_BAS.exec(s), bas = b ? b[0] : "", ic = s.slice(bas.length), e = EN_SON.exec(ic), son = e ? e[0] : "", oz = son ? ic.slice(0, -son.length) : ic;
    if (!oz) return s; const r = sozluk.has(s.trim()) ? null : bul(oz, d); if (r !== null) return bas + r + son;
    const t = s.trim(); const v = sozluk.get(t); return v === undefined ? s : s.replace(t, () => v);
  }
  const cevir = window.dilCevir = (s) => {
    if (typeof s !== "string" || s.length < 2 || s.length > 4000 || cikti.has(s) || !/[A-Za-z]{2}/.test(s)) return s;
    let r = onbellek.get(s); if (r !== undefined) return r;
    r = parca(s); if (r === s && window.DIL_KAYIT) window.DIL_KAYIT(s);
    if (D === "ar" && r !== s && /[\u0600-\u06ff]/.test(r)) r = r.replace(/(^|[^\w.,])([−+-]?\d[\d.,]*\s?[A-Za-zµΩ°%][A-Za-zµΩ°²³⁻¹·\/%]*)/g, "$1\u2066$2\u2069"); // sayı ve birim soldan sağa kalsın
    if (onbellek.size > 6000) onbellek.clear(); onbellek.set(s, r); if (r !== s) cikti.add(r); if (cikti.size > 40000) cikti.clear();
    return r;
  };
  // Canvas yazıları
  if (D === "ar") { const y = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "font"); // eş aralıklı yazı Arapça harfleri koparır
    Object.defineProperty(CanvasRenderingContext2D.prototype, "font", { configurable: true, get() { return y.get.call(this); }, set(v) { y.set.call(this, String(v).replace(/(\d(?:px|em|rem)(?:\/[\d.]+)?)\s+.*mono.*$/i, "$1 'Inter Variable', system-ui, sans-serif")); } }); }
  for (const ad of ["fillText", "strokeText", "measureText"]) { const f = CanvasRenderingContext2D.prototype[ad]; CanvasRenderingContext2D.prototype[ad] = function (s, ...a) { return f.call(this, cevir(s), ...a); }; }
  // Sayfa metinleri. Kullanıcı içeriği (.keep, data-keep) çevrilmez.
  const OZ = ["placeholder", "title", "aria-label", "alt", "data-ad", "data-tip"], ATLA = "script,style,textarea,noscript,.keep,[data-keep],[contenteditable=true]";
  const dugum = (n) => { const p = n.parentElement; if (!p || p.closest(ATLA)) return; const y = cevir(n.data); if (y !== n.data) n.data = y; };
  const ogeler = (e) => { for (const a of OZ) if (e.hasAttribute(a)) { const v = e.getAttribute(a), y = cevir(v); if (y !== v) e.setAttribute(a, y); } if (e.tagName === "OPTGROUP" && e.label) { const y = cevir(e.label); if (y !== e.label) e.label = y; } };
  function tara(n) {
    if (n.nodeType === 3) return dugum(n);
    if (n.nodeType !== 1 || n.closest(ATLA)) return;
    ogeler(n);
    const w = document.createTreeWalker(n, 5); let x; const l = [];
    while ((x = w.nextNode())) l.push(x);
    for (const y of l) if (y.nodeType === 3) dugum(y); else if (!y.closest(ATLA)) ogeler(y);
  }
  new MutationObserver((ler) => {
    for (const m of ler) {
      if (m.type === "childList") m.addedNodes.forEach(tara);
      else if (m.type === "characterData") dugum(m.target);
      else if (m.target === html) { if (html.lang !== D) html.lang = D; }
      else if (!m.target.closest(ATLA)) ogeler(m.target);
    }
  }).observe(html, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...OZ, "lang"] });
  for (const ad of ["alert", "confirm", "prompt"]) { const f = window[ad]; window[ad] = (s, ...a) => f.call(window, cevir(s), ...a); }
  // Sözlük: ortak + bulunduğumuz deneyin kendi metinleri (sayfa çizilmeden önce yüklenir)
  const v = "?v=" + (window.DIL_SURUM = "7"), y = location.pathname.split("/").filter(Boolean)[0] || "";
  document.write(`<script src="/sosyal/dil/${D}/ortak.js${v}"><\/script>`);
  if (document.currentScript && document.currentScript.hasAttribute("data-deney")) document.write(`<script src="/sosyal/dil/${D}/${encodeURIComponent(y)}.js${v}"><\/script>`);
})();
