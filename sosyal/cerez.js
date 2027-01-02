// Yerel depolama bilgilendirmesi, ziyaret sayımı izni ve yasal bağlantılar. Sayaç yalnızca izin verilirse yüklenir (tema.js: sayacAc).
(() => {
  const root = new URL(".", document.currentScript.src).pathname.replace(/sosyal\/$/, "");
  const L = () => (document.documentElement.lang || "").startsWith("tr") ? "tr" : "en";
  const T = {
    tr: { msg: "Reklam ya da izleme çerezi kullanmıyoruz. Siteye kaç kişinin geldiğini görmek için ziyaretini isimsiz olarak sayabilir miyiz?", more: "Ayrıntılar", ok: "İzin ver", no: "Hayır", say: "Ziyaret sayımı",
          privacy: "Gizlilik ve KVKK", terms: "Kullanım Şartları", req: "Veri talebi / iletişim", app: "Android uygulaması" },
    en: { msg: "We use no advertising or tracking cookies. May we count your visit anonymously, so we know how many people come here?", more: "Details", ok: "Allow", no: "No", say: "Visit counting",
          privacy: "Privacy", terms: "Terms of Use", req: "Data request / contact", app: "Android app" },
  };
  const css = document.createElement("style");
  css.textContent = `.cz{position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;max-width:620px;margin:0 auto;display:flex;gap:10px;align-items:center;flex-wrap:wrap;
    background:#0d1220;color:#e6e9ef;border:1px solid #1e2636;border-radius:12px;padding:10px 14px;font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.45)}
    .cz p{margin:0;flex:1 1 260px}.cz a{color:#e9b45a}.cz button{background:#f1f0ec;color:#0a0b0d;border:0;border-radius:6px;padding:7px 16px;font-weight:600;cursor:pointer}
    @media(max-width:560px){.cz p{flex-basis:100%}.cz button{flex:1 1 0}}
    .lgl{text-align:center;font:12.5px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#8b93a7;padding:18px 10px 26px}.lgl a{color:#8b93a7;margin:0 8px}`;
  document.head.append(css);
  function draw() {
    const l = L(), t = T[l];
    // Alt bilgi bağlantıları (sayfa isterse: <div data-legal></div>)
    for (const box of document.querySelectorAll("[data-legal]")) {
      box.className = "lgl"; box.replaceChildren();
      for (const [href, txt] of [["sosyal/gizlilik.html", t.privacy], ["sosyal/kosullar.html", t.terms], ["topluluk/?talep=1", t.req], ["?uygulama=1", t.app]]) {
        const a = document.createElement("a"); a.href = href[0] === "?" ? root + "?lang=" + l + "#uygulama" : root + href + (href.includes("?") ? "&" : "?") + "lang=" + l; a.textContent = txt; box.append(a);
      }
      // İzin sonradan da verilip geri alınabilsin
      const s = document.createElement("a"); s.href = "#"; s.textContent = t.say; s.onclick = (e) => { e.preventDefault(); localStorage.removeItem("istatistik"); localStorage.removeItem("sayma"); draw(); }; box.append(s);
    }
    let bar = document.querySelector(".cz");
    if (localStorage.getItem("istatistik") || localStorage.getItem("sayma")) { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement("div"); bar.className = "cz"; bar.setAttribute("role", "region"); document.body.append(bar); }
    bar.replaceChildren();
    const p = document.createElement("p"); p.textContent = t.msg + " ";
    const a = document.createElement("a"); a.href = root + "sosyal/gizlilik.html?lang=" + l; a.textContent = t.more; p.append(a);
    const sec = (ad, v) => { const b = document.createElement("button"); b.textContent = ad; b.onclick = () => { localStorage.setItem("istatistik", v); localStorage.setItem("depolama_bilgi", "1"); bar.remove(); if (v === "1" && window.sayacAc) window.sayacAc(); }; return b; };
    bar.append(p, sec(t.no, "0"), sec(t.ok, "1"));
  }
  draw();
  // Dil değişince metni yenile
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
