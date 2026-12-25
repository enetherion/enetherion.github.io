// Ortak küçük menü ve onay penceresi (uygulamadaki menu() ve Alert ile aynı görünüm). Stil: tema.css "menü ve onay"
(() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const TR = () => document.documentElement.lang !== "en";
  const yalin = (s) => String(s).replace(/^\s*(?:\p{Extended_Pictographic}|[⚑←⋯✕])(?:\uFE0F|\u200D\p{Extended_Pictographic})*\s*/u, "");
  const ikon = (ad) => (ad && window.icon && window.icon(ad)) || el("span");
  let acik = null;
  window.menuKapat = () => { if (acik) acik(); };
  // yer: tıklanan düğme ya da {x, y}. ler: [{ad, ic, is, kirmizi}]. tep: {emojiler, emojim, sec, ek, ekAd}
  window.menuAc = (yer, ler, tep) => {
    window.menuKapat();
    const ort = el("div", "mn-ort"), m = el("div", "mn"), dugme = yer instanceof Element ? yer : null; m.setAttribute("role", "menu");
    const kapat = (odak) => { acik = null; ort.remove(); removeEventListener("popstate", kapa); removeEventListener("resize", kapa); document.removeEventListener("keydown", tus, true); if (dugme) { dugme.setAttribute("aria-expanded", "false"); if (odak === true && dugme.isConnected) dugme.focus(); } };
    const kapa = () => kapat();
    const koy = () => {
      const r = dugme ? dugme.getBoundingClientRect() : { left: yer.x, right: yer.x, top: yer.y, bottom: yer.y }, w = m.offsetWidth, h = m.offsetHeight, W = document.documentElement.clientWidth, H = innerHeight;
      let x = dugme && r.right > W / 2 ? r.right - w : r.left, y = r.bottom + 4; if (y + h > H - 10) y = r.top - h - 4;
      m.style.left = Math.max(10, Math.min(x, W - w - 10)) + "px"; m.style.top = Math.max(10, Math.min(y, H - h - 10)) + "px";
    };
    if (tep) {
      const s = el("div", "mn-tep keep");
      const em = (e, is) => { const b = el("button", tep.emojim === e ? "sec" : "", e); b.type = "button"; b.onclick = () => { kapat(); is(e); }; return b; };
      for (const e of tep.emojiler) s.append(em(e, tep.sec));
      if (tep.ek && window.EMOJILER) {
        const b = el("button", "ek"); b.type = "button"; b.title = tep.ekAd; b.setAttribute("aria-label", tep.ekAd); b.append(ikon("plus"));
        b.onclick = () => { const a = el("div", "mn-hep keep"); for (const g of window.EMOJILER) for (const e of g) a.append(em(e, tep.ek)); m.classList.add("genis"); m.replaceChildren(a); koy(); }; s.append(b);
      }
      m.append(s);
    }
    for (const o of ler) {
      const b = el("button", o.kirmizi ? "mn-o kirmizi" : "mn-o"); b.type = "button"; b.setAttribute("role", "menuitem");
      b.append(ikon(o.ic), el("span", null, yalin(o.ad))); b.onclick = (e) => { e.stopPropagation(); kapat(); o.is(); }; m.append(b);
    }
    const tus = (e) => {
      if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); return kapat(true); }
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault();
      const b = [...m.querySelectorAll("button")], i = b.indexOf(document.activeElement); b[i < 0 ? (d > 0 ? 0 : b.length - 1) : (i + d + b.length) % b.length].focus();
    };
    ort.onclick = (e) => { e.preventDefault(); e.stopPropagation(); if (e.target === ort) kapat(); }; ort.oncontextmenu = (e) => { e.preventDefault(); if (e.target === ort) kapat(); };
    m.tabIndex = -1; ort.append(m); document.body.append(ort); koy(); m.focus({ preventScroll: true });
    if (dugme) dugme.setAttribute("aria-expanded", "true");
    document.addEventListener("keydown", tus, true); addEventListener("popstate", kapa); addEventListener("resize", kapa); acik = kapat;
  };
  // "⋯" düğmesi: ler() her açılışta yeniden sorulur
  window.menuDugme = (ler, ad) => {
    const b = el("button", "ghost mn-d"); b.type = "button"; b.title = ad || (TR() ? "Seçenekler" : "Options"); b.setAttribute("aria-label", b.title); b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", "false");
    b.append(ikon("more")); b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); window.menuAc(b, ler()); }; return b;
  };
  // Sağ tık / uzun basma ile aynı menü
  window.menuBasili = (e, ac) => e.addEventListener("contextmenu", (o) => { if (o.target.closest(".bub a, img, video, input, textarea")) return; o.preventDefault(); ac({ x: o.clientX, y: o.clientY }); });
  // Onay: true/false. ic: simge, kisi: kişi satırı (öğe), maddeler: [[simge, yazı]]. deger verilirse yazı ister: metin/null. İlk soru cümlesi başlık, kalanı açıklama olur.
  window.onayla = (msg, { evet, kirmizi, deger = null, enCok, ic, kisi, maddeler } = {}) => new Promise((bitti) => {
    const d = el("dialog", "onay"), f = el("form"), k = /^([^?]*\?)\s+([\s\S]+)$/.exec(msg), tr = TR(); let inp = null, son = deger === null ? false : null;
    const h = el("h2", null, k ? k[1] : msg); h.id = "onayB"; d.setAttribute("aria-labelledby", "onayB"); if (kirmizi || ic) { const b = el("div", "onay-b"), i = el("span", kirmizi ? "onay-i" : "onay-i altin"); i.append(ikon(ic || "alert")); b.append(i, h); f.append(b); } else f.append(h); if (k) f.append(el("p", null, k[2]));
    if (kisi) { const b = el("div", "onay-k keep"); b.append(...kisi); f.append(b); }
    if (maddeler) { const u = el("ul", "onay-m"); for (const [i, x] of maddeler) { const l = el("li"); l.append(ikon(i), el("span", null, x)); u.append(l); } f.append(u); }
    if (deger !== null) { inp = el(enCok ? "textarea" : "input"); if (enCok) { inp.maxLength = enCok; inp.rows = 5; } inp.value = deger; inp.setAttribute("aria-labelledby", "onayB"); f.append(inp); }
    const s = el("div", "onay-d"), no = el("button", null, tr ? "Vazgeç" : "Cancel"), ye = el("button", kirmizi ? "tehlike" : "primary", yalin(evet || (tr ? "Tamam" : "OK"))); no.type = "button"; ye.type = "submit";
    s.append(no, ye); f.append(s); d.append(f); document.body.append(d);
    no.onclick = () => d.close(); d.onclick = (e) => { if (e.target === d) d.close(); };
    f.onsubmit = (e) => { e.preventDefault(); son = inp ? inp.value : true; d.close(); };
    d.onclose = () => { d.remove(); bitti(son); };
    d.showModal(); (inp || (kirmizi ? no : ye)).focus(); if (inp && !enCok) inp.select();
  });
})();
