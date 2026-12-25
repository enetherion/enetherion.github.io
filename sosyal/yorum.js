// Yorumlara yanıt: gönderi, video ve dikey akış aynı listeyi kullanır
(function () {
  const M = {
    tr: { y: "Yanıtla", v: "Yanıttan vazgeç", b: "Yanıtlanan:", d: (n) => `${n} yanıtı daha göster`, s: "Bu yorum yanıtlarıyla birlikte silinsin mi? Bu geri alınamaz." },
    en: { y: "Reply", v: "Cancel reply", b: "Replying to", d: (n) => (n === 1 ? "Show 1 more reply" : `Show ${n} more replies`), s: "Delete this comment and its replies? This cannot be undone." },
  };
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  window.YORUM = {
    // Aynı konunun yanıtları ilk yorumun altında, eskiden yeniye. İlk yorumu görünmeyen yanıt tek başına durur.
    agac(data) {
      const var_ = new Set(data.map((c) => c.id)), alt = new Map(), kok = [];
      for (const c of data) if (c.parent_id && var_.has(c.parent_id)) { if (!alt.has(c.parent_id)) alt.set(c.parent_id, []); alt.get(c.parent_id).push(c); } else kok.push(c);
      return kok.map((c) => ({ c, alt: (alt.get(c.id) || []).sort((a, b) => a.id - b.id) }));
    },
    // ciz(c, silSorusu) -> { kok, yazi, ic }: satır, yazının kutusu, düğmenin ekleneceği yer
    liste(kutu, data, ciz, o) {
      const T = M[o.lang] || M.en, kim = new Map(data.map((c) => [c.id, c]));
      const satir = (c, soru) => {
        const r = ciz(c, soru);
        if (c.reply_to && c.reply_to !== c.parent_id && kim.has(c.reply_to)) r.yazi.prepend(el("span", "yrkim keep", "@" + (kim.get(c.reply_to).profiles?.username || "?") + " "));
        const b = el("button", "yrdug", T.y); b.type = "button"; b.onclick = (e) => { e.stopPropagation(); o.yanitla(c); }; r.ic.append(b); return r.kok;
      };
      for (const { c, alt } of this.agac(data)) {
        kutu.append(satir(c, alt.length ? T.s : null)); if (!alt.length) continue;
        const k = el("div", "yralt"), hepsi = alt.length <= 3 || o.acik.has(c.id);
        for (const x of hepsi ? alt : alt.slice(0, 2)) k.append(satir(x, null));
        if (!hepsi) { const d = el("button", "yrdug yrdaha", T.d(alt.length - 2)); d.type = "button"; d.onclick = (e) => { e.stopPropagation(); o.acik.add(c.id); d.remove(); for (const x of alt.slice(2)) k.append(satir(x, null)); }; k.append(d); }
        kutu.append(k);
      }
    },
    // Yazma kutusunun üstünde "Yanıtlanan: @ad" şeridi
    cevap(form, kutu, lang) {
      const T = M[lang] || M.en, s = el("div", "yrbar"), k = el("span", "yrkim keep"), x = el("button", "yrdug", "✕"); x.type = "button"; x.setAttribute("aria-label", T.v); x.title = T.v;
      let hedef = null; s.hidden = true; s.append(el("span", null, T.b), k, x); form.before(s);
      const sil = () => { hedef = null; s.hidden = true; }; x.onclick = () => { sil(); kutu.focus(); };
      return { sec(c) { hedef = c; k.textContent = "@" + (c.profiles?.username || "?"); s.hidden = false; kutu.focus(); s.scrollIntoView({ block: "center", behavior: "smooth" }); }, sil, get hedef() { return hedef; } };
    },
  };
})();
