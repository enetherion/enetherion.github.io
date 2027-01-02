// Telefon davranışı — her sayfada yüklenir.
// 1) Service worker kaydı  2) Uygulama hissi: sayfa yana kaymaz, sayfa yakınlaştırılmaz, dokunma vurgusu yok
// 3) Telefonda alt menü  4) Parmakla yakınlaştırılabilen fotoğraf/GIF görüntüleyici (window.openZoom)
// 5) Site uygulama olarak kurulmaz; uygulama yalnızca Android paketidir
(() => {
  if ("serviceWorker" in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) addEventListener("load", () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {}));
  const html = document.documentElement;
  const standalone = matchMedia("(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)").matches || navigator.standalone === true;
  const phone = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820;
  if (standalone) html.classList.add("app");
  if (phone) html.classList.add("phone");
  const L = () => ((html.lang || "").startsWith("tr") ? "tr" : "en");
  // Başka sitede çerçeve içinde gösterim (?gom=1, kodu ders sayfalarından alınır): yalnız deney kalır
  if (/[?&]gom=1/.test(location.search)) {
    html.classList.add("gom"); const s = document.createElement("style"); s.textContent = ".gom .cz,.gom .anav,.gom .lgl,.gom nav.sirada,.gom .siradaB,.gom #communityShare{display:none!important}"; document.head.append(s);
    addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a"); if (a) { a.target = "_blank"; a.rel = "noopener"; if (a.classList.contains("back")) a.href = "https://enetherion.com" + location.pathname + "?lang=" + L(); } }, true);
  }

  // Dokunmatikte basılı tutunca tarayıcının "yeni sekmede aç / bağlantıyı kopyala" menüsü çıkmasın (yazı kutuları hariç)
  if (matchMedia("(pointer: coarse)").matches) addEventListener("contextmenu", (e) => { if (!e.target.closest?.("input,textarea,[contenteditable]")) e.preventDefault(); });
  // ---------------------------------------------------------------- 2) genel uygulama davranışı
  const css = document.createElement("style");
  css.textContent = `
  html,body{overflow-x:clip;max-width:100%}
  html{-webkit-text-size-adjust:100%;text-size-adjust:100%;-webkit-tap-highlight-color:transparent;touch-action:pan-x pan-y}
  html.phone,html.app{overscroll-behavior-x:none}
  html.app{overscroll-behavior-y:none}
  img,video,canvas,iframe{max-width:100%}
  html.phone img,html.app img,html.phone button,html.phone a,html.app button,html.app a{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  input,textarea,select{font-size:max(16px,1em)}
  /* alt menü */
  .anav{position:fixed;left:0;right:0;bottom:0;z-index:9990;display:flex;justify-content:space-around;align-items:stretch;
    background:rgba(10,14,22,.96);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid #1e2636;
    padding:4px 4px calc(4px + env(safe-area-inset-bottom));font:11px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  .anav a{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 2px;color:#8b93a7;text-decoration:none;border-radius:10px;position:relative}
  .anav a b{font-size:21px;line-height:1;font-weight:400}
  .anav a.on{color:#6ea8ff}.anav a.on b{transform:scale(1.08)}
  .anav a:active{background:#151c2c}
  .anav .dot{position:absolute;top:3px;left:calc(50% + 8px);min-width:16px;height:16px;border-radius:8px;background:#ff5d6c;color:#fff;font-size:10px;line-height:16px;text-align:center;padding:0 4px}
  body.hasnav{padding-bottom:calc(64px + env(safe-area-inset-bottom))}
  body.hasnav .cz{bottom:calc(72px + env(safe-area-inset-bottom))}
  body.hasnav .toast{bottom:calc(80px + env(safe-area-inset-bottom))}
  body.chatopen .anav,body.zoomopen .anav{display:none}
  body.chatopen.hasnav{padding-bottom:0}
  /* yakınlaştırılabilir görüntüleyici */
  .zv{position:fixed;inset:0;z-index:10050;background:#000;touch-action:none;overflow:hidden;opacity:0;transition:opacity .15s}
  .zv.in{opacity:1}
  .zv img{position:absolute;left:50%;top:50%;max-width:100vw;max-height:100vh;max-height:100dvh;transform-origin:0 0;will-change:transform;user-select:none;-webkit-user-drag:none;pointer-events:none}
  .zv .zx{position:absolute;top:calc(10px + env(safe-area-inset-top));right:12px;width:42px;height:42px;border-radius:50%;border:0;background:rgba(30,36,52,.85);color:#fff;font-size:20px;cursor:pointer;z-index:2}`;
  document.head.append(css);
  // iOS Safari sayfa yakınlaştırmasını user-scalable=no ile kapatmaz; jestleri burada engelliyoruz
  for (const ev of ["gesturestart", "gesturechange"]) document.addEventListener(ev, (e) => { if (!e.target.closest || !e.target.closest(".zv")) e.preventDefault(); }, { passive: false });
  let lastTouch = 0;
  document.addEventListener("touchend", (e) => {
    const now = Date.now();
    if (now - lastTouch < 300 && !(e.target.closest && e.target.closest("input,textarea,select,canvas,.zv"))) e.preventDefault(); // çift dokunma yakınlaştırması yok
    lastTouch = now;
  }, { passive: false });

  // ---------------------------------------------------------------- 4) görüntüleyici
  window.openZoom = function (src) {
    if (!src || document.querySelector(".zv")) return;
    const o = document.createElement("div"); o.className = "zv"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true");
    const im = document.createElement("img"); im.alt = ""; im.decoding = "async"; im.src = src;
    const x = document.createElement("button"); x.className = "zx"; x.textContent = "✕"; x.setAttribute("aria-label", L() === "tr" ? "Kapat" : "Close");
    o.append(im, x); document.body.append(o); document.body.classList.add("zoomopen");
    requestAnimationFrame(() => o.classList.add("in"));
    let s = 1, tx = 0, ty = 0, w = 0, h = 0, dy = 0;
    const pts = new Map(); let start = null, lastTap = 0, moved = false;
    const fit = () => { w = im.offsetWidth; h = im.offsetHeight; };
    const clamp = () => {
      const W = innerWidth, H = innerHeight;
      const mx = Math.max(0, (w * s - W) / 2), my = Math.max(0, (h * s - H) / 2);
      tx = Math.min(mx, Math.max(-mx, tx)); ty = Math.min(my, Math.max(-my, ty));
    };
    const draw = (anim) => {
      im.style.transition = anim ? "transform .2s ease" : "none";
      im.style.transform = `translate(${-w / 2 * s + tx}px, ${-h / 2 * s + ty + dy}px) scale(${s})`;
      o.style.background = dy ? `rgba(0,0,0,${Math.max(0.3, 1 - Math.abs(dy) / 400)})` : "#000";
    };
    const zoomAt = (ns, cx, cy) => {
      ns = Math.min(6, Math.max(1, ns));
      const px = cx - innerWidth / 2, py = cy - innerHeight / 2;
      tx = px - (px - tx) * (ns / s); ty = py - (py - ty) * (ns / s); s = ns;
      if (s === 1) { tx = 0; ty = 0; } clamp();
    };
    const close = () => {
      o.classList.remove("in"); document.body.classList.remove("zoomopen");
      removeEventListener("keydown", key); removeEventListener("resize", onResize);
      setTimeout(() => o.remove(), 150);
    };
    const key = (e) => { if (e.key === "Escape") close(); };
    const onResize = () => { fit(); clamp(); draw(); };
    im.onload = () => { fit(); draw(); };
    if (im.complete) { fit(); draw(); }
    x.onclick = (e) => { e.stopPropagation(); close(); };
    addEventListener("keydown", key); addEventListener("resize", onResize);
    o.addEventListener("pointerdown", (e) => {
      if (e.target === x) return;
      o.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; start = { d: Math.hypot(a.x - b.x, a.y - b.y), s, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, tx, ty }; }
      else start = { x: e.clientX, y: e.clientY, tx, ty };
    });
    o.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && start && start.d) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        s = start.s; tx = start.tx; ty = start.ty;
        zoomAt(start.s * (d / start.d), start.cx, start.cy);
        tx += cx - start.cx; ty += cy - start.cy; clamp(); moved = true; draw();
      } else if (pts.size === 1 && start && start.x != null) {
        const ddx = e.clientX - start.x, ddy = e.clientY - start.y;
        if (Math.abs(ddx) + Math.abs(ddy) > 6) moved = true;
        if (s > 1) { tx = start.tx + ddx; ty = start.ty + ddy; clamp(); } else dy = ddy; // normal boyutta aşağı/yukarı kaydırınca kapanır
        draw();
      }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size === 1) { const [p] = [...pts.values()]; start = { x: p.x, y: p.y, tx, ty }; return; }
      if (pts.size) return;
      if (Math.abs(dy) > 110) return close();
      if (dy) { dy = 0; draw(true); }
      if (!moved) {
        const now = Date.now();
        if (now - lastTap < 300) { zoomAt(s > 1 ? 1 : 2.5, e.clientX, e.clientY); draw(true); lastTap = 0; }
        else { lastTap = now; const tapS = s; setTimeout(() => { if (lastTap === now && tapS === 1 && s === 1) close(); }, 320); }
      }
      start = null;
    };
    o.addEventListener("pointerup", up); o.addEventListener("pointercancel", up);
    o.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); draw(); }, { passive: false });
  };

  // ---------------------------------------------------------------- 3) alt menü (telefonda ya da uygulamada)
  const NAV = [
    ["/", "🧪", "Simülasyonlar", "Simulations", (p, q) => p === "/"],
    ["/kesifler/", "🔭", "Keşifler", "Discover", (p) => p.startsWith("/kesifler/")],
    ["/topluluk/", "👥", "Topluluk", "Community", (p, q) => p.startsWith("/topluluk/") && !q.has("mesajlar") && !q.has("cop") && !q.has("mesaj") && !q.has("bildirim")],
    ["/videolar/", "🎬", "Videolar", "Videos", (p) => p.startsWith("/videolar/")],
    ["/topluluk/?mesajlar=1", "✉️", "Mesajlar", "Messages", (p, q) => p.startsWith("/topluluk/") && (q.has("mesajlar") || q.has("cop") || q.has("mesaj"))],
  ];
  const navPages = /^\/(|kesifler\/|topluluk\/|videolar\/)$/.test(location.pathname);
  let nav = null;
  function paintNav() {
    if (!nav) return;
    const l = L(), q = new URLSearchParams(location.search), p = location.pathname;
    nav.querySelectorAll("a").forEach((a, i) => {
      const [href, , tr, en, on] = NAV[i];
      a.href = href + (href.includes("?") ? "&" : "?") + "lang=" + l;
      a.querySelector("span").textContent = l === "tr" ? tr : en;
      a.classList.toggle("on", on(p, q));
    });
  }
  if (navPages && (standalone || phone)) {
    nav = document.createElement("nav"); nav.className = "anav"; nav.setAttribute("aria-label", "Menü");
    for (const [, ic] of NAV) { const a = document.createElement("a"); const b = document.createElement("b"); b.textContent = ic; a.append(b, document.createElement("span")); nav.append(a); }
    const mount = () => { document.body.append(nav); document.body.classList.add("hasnav"); paintNav(); };
    if (document.body) mount(); else addEventListener("DOMContentLoaded", mount);
    // Topluluk ve Videolar sayfa yenilemeden adres değiştiriyor: menüyü güncel tut
    for (const fn of ["pushState", "replaceState"]) { const orig = history[fn]; history[fn] = function () { const r = orig.apply(this, arguments); setTimeout(paintNav); return r; }; }
    addEventListener("popstate", () => setTimeout(paintNav));
    new MutationObserver(paintNav).observe(html, { attributes: true, attributeFilter: ["lang"] });
    // Aynı sayfadaki menü öğesine dokununca sayfa yeniden yüklenmesin (topluluk içi geçiş)
    nav.addEventListener("click", (e) => {
      const a = e.target.closest("a"); if (!a) return;
      const u = new URL(a.href);
      if (u.pathname === location.pathname && typeof window.spaGo === "function") { e.preventDefault(); window.spaGo(Object.fromEntries(u.searchParams)); }
    });
  }
  window.setNavBadge = (n) => {
    if (!nav) return; const a = nav.querySelectorAll("a")[4]; let d = a.querySelector(".dot");
    if (!n) { if (d) d.remove(); return; }
    if (!d) { d = document.createElement("i"); d.className = "dot"; a.append(d); }
    d.textContent = n > 99 ? "99+" : n;
  };

  // ---------------------------------------------------------------- 5) site uygulama olarak kurulmaz
  // Uygulama yalnızca Android paketidir (ana sayfa #uygulama). Tarayıcının "siteyi yükle" önerisini göstermeyiz.
  addEventListener("beforeinstallprompt", (e) => e.preventDefault());
})();

// ---------------------------------------------------------------- 6) Galeri / kamera izni
// Site galeriye kendiliğinden ASLA erişemez; yalnızca kişinin seçtiği dosyaları görür.
// İlk kullanımda bunu açıkça anlatıp onay ister; onay cihazda saklanır, istenince geri alınabilir.
// Kullanım: window.medyaSec({ accept, multiple, camera: true|false, onFiles(files) })
(() => {
  const L = () => ((document.documentElement.lang || "").startsWith("tr") ? "tr" : "en");
  const T = {
    tr: { t: "Fotoğraf ve videolarına erişim", p: "Enetherion galerine kendiliğinden giremez. Yalnızca şimdi seçeceğin dosyaları görür ve yalnızca gönderdiklerini yükler. Kamerayı seçersen telefonun ayrıca kamera izni sorar.",
          ok: "İzin ver ve devam et", no: "Vazgeç", gal: "Galeriden seç", cam: "Kamerayla çek", vcam: "Video çek", title: "Ekle" },
    en: { t: "Access to your photos and videos", p: "Enetherion can't open your gallery on its own. It only sees the files you pick now and uploads only what you send. If you choose the camera, your phone will also ask for camera permission.",
          ok: "Allow and continue", no: "Cancel", gal: "Choose from gallery", cam: "Take a photo", vcam: "Record video", title: "Add" },
  };
  const touch = matchMedia("(pointer: coarse)").matches;
  const css = document.createElement("style");
  css.textContent = `
  .mz-bg{position:fixed;inset:0;z-index:10050;background:rgba(4,5,7,.62);display:flex;align-items:flex-end;justify-content:center;animation:mzf .18s ease}
  @media (min-width:700px){.mz-bg{align-items:center}}
  .mz{width:min(420px,100%);background:#121418;color:#f1f0ec;border:1px solid #2a2d33;border-radius:16px 16px 0 0;padding:18px 18px calc(16px + env(safe-area-inset-bottom));
    font:15px/1.5 Inter,system-ui,sans-serif;animation:mzu .24s cubic-bezier(.2,.8,.2,1)}
  @media (min-width:700px){.mz{border-radius:14px}}
  .mz h3{margin:0 0 6px;font:600 17px/1.3 "Source Serif 4",Georgia,serif}
  .mz p{margin:0 0 14px;color:#a3a6ad;font-size:14px}
  .mz button{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;margin-top:6px;border-radius:10px;border:1px solid #2a2d33;background:transparent;color:inherit;font:inherit;cursor:pointer;transition:background .15s}
  .mz button:hover{background:#1b1e23}
  .mz button.pri{background:#f1f0ec;color:#0a0b0d;border-color:#f1f0ec;justify-content:center;font-weight:600}
  .mz button svg{width:20px;height:20px;flex:none;stroke:currentColor;fill:none;stroke-width:1.6}
  .mz .no{justify-content:center;color:#a3a6ad;border-color:transparent}
  @keyframes mzf{from{opacity:0}}@keyframes mzu{from{transform:translateY(24px);opacity:0}}
  @media (prefers-reduced-motion:reduce){.mz-bg,.mz{animation:none}}`;
  document.head.append(css);
  const ICON = {
    gal: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
    cam: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    vcam: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3"/></svg>',
  };
  function input(o, capture) {
    const i = document.createElement("input"); i.type = "file"; i.hidden = true;
    i.accept = capture === "vcam" ? "video/*" : capture ? "image/*" : o.accept || "image/*,video/*";
    i.multiple = !capture && !!o.multiple;
    if (capture) i.setAttribute("capture", "environment");
    i.onchange = () => { const f = [...(i.files || [])]; i.remove(); if (f.length) o.onFiles(f); };
    document.body.append(i); i.click();
  }
  function sheet(build) {
    const bg = document.createElement("div"); bg.className = "mz-bg";
    const c = document.createElement("div"); c.className = "mz"; bg.append(c);
    const close = () => bg.remove();
    bg.onclick = (e) => { if (e.target === bg) close(); };
    document.addEventListener("keydown", function k(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", k); } });
    build(c, close); document.body.append(bg);
    return close;
  }
  function btn(c, cls, html, text, fn) { const b = document.createElement("button"); b.type = "button"; if (cls) b.className = cls; b.innerHTML = html; b.append(text); b.onclick = fn; c.append(b); return b; }
  function chooser(o) {
    const t = T[L()];
    const vid = /video/.test(o.accept || "image/*,video/*"), img = /image/.test(o.accept || "image/*,video/*");
    // Bilgisayarda kamera seçeneği yok: dosya seçici hemen açılır (dokunuş hâlâ geçerli)
    if (!touch || o.camera === false) return input(o, null);
    sheet((c, close) => {
      const h = document.createElement("h3"); h.textContent = t.title; c.append(h);
      btn(c, "", ICON.gal, t.gal, () => { close(); input(o, null); });
      if (img) btn(c, "", ICON.cam, t.cam, () => { close(); input(o, "cam"); });
      if (vid) btn(c, "", ICON.vcam, t.vcam, () => { close(); input(o, "vcam"); });
      btn(c, "no", "", t.no, close);
    });
  }
  window.medyaIzinVar = () => localStorage.getItem("medya_izin") === "1";
  window.medyaIzinGeriAl = () => localStorage.removeItem("medya_izin");
  window.medyaSec = function (o) {
    if (window.medyaIzinVar()) return chooser(o);
    const t = T[L()];
    sheet((c, close) => {
      const h = document.createElement("h3"); h.textContent = t.t;
      const p = document.createElement("p"); p.textContent = t.p;
      c.append(h, p);
      btn(c, "pri", "", t.ok, () => { localStorage.setItem("medya_izin", "1"); close(); chooser(o); });
      btn(c, "no", "", t.no, close);
    });
  };

  // ---------------------------------------------------------------- 6) öğrenme yolu: açılan deney işaretlenir (yalnızca bu cihazda), ?yol= ile gelindiyse soru ve sıradaki adım görünür
  const dl = () => ((document.documentElement.lang || "").startsWith("tr") ? "tr" : "en");
  const deneyId = location.pathname.split("/")[1], yolId = new URLSearchParams(location.search).get("yol");
  if (document.querySelector(".app > .panel") || document.querySelector('script[src="/sosyal/deney.js"]')) {
    try { const g = JSON.parse(localStorage.getItem("gezilen") || "[]"); if (!g.includes(deneyId)) localStorage.setItem("gezilen", JSON.stringify([...g, deneyId])); } catch {}
    if (yolId) { const s = document.createElement("script"); s.src = "/sosyal/yollar.js"; s.onload = () => {
      const y = window.YOLLAR.find((x) => x.id === yolId), k = y ? y.adim.findIndex((a) => a[0] === deneyId) : -1, h = document.querySelector(".app > .panel h1"); if (k < 0 || !h) return;
      const n = document.createElement("nav"); n.className = "yolb"; (h.parentElement.querySelector(".tagline") || h).after(n);
      const ciz = () => { const tr = dl() === "tr", i = tr ? 0 : 1, b = document.createElement("a"), p = document.createElement("p"), a = document.createElement("a"), s = y.adim[k + 1];
        b.className = "ybas"; b.href = "/yollar/?yol=" + y.id + "&lang=" + dl(); b.textContent = y.ad[i] + " · " + (k + 1) + " / " + y.adim.length; p.textContent = y.adim[k][i + 1];
        a.className = "yson"; a.href = s ? "/" + s[0] + "/?lang=" + dl() + "&yol=" + y.id : b.href; a.textContent = s ? (tr ? "Sonraki deney" : "Next experiment") : (tr ? "Yolu bitirdin, listeye dön" : "Path finished, back to the list"); n.replaceChildren(b, p, a); };
      ciz(); new MutationObserver(ciz).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    }; document.head.append(s); }
  }
})();
