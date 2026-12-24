// Çerez / yerel depolama bilgilendirmesi ve yasal bağlantılar (yalnızca zorunlu depolama kullanıldığı için onay değil, bilgilendirme).
(() => {
  const root = new URL(".", document.currentScript.src).pathname.replace(/sosyal\/$/, "");
  const L = () => (document.documentElement.lang || "").startsWith("tr") ? "tr" : "en";
  const T = {
    tr: { msg: "Bu site yalnızca çalışması için gereken yerel depolamayı kullanır (oturum, dil). Reklam ya da izleme çerezi yok.", more: "Gizlilik", ok: "Tamam",
          privacy: "Gizlilik ve KVKK", terms: "Kullanım Şartları", req: "Veri talebi / iletişim", app: "Android uygulaması" },
    en: { msg: "This site only uses the local storage it needs to work (session, language). No advertising or tracking cookies.", more: "Privacy", ok: "OK",
          privacy: "Privacy", terms: "Terms of Use", req: "Data request / contact", app: "Android app" },
  };
  const css = document.createElement("style");
  css.textContent = `.cz{position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;max-width:620px;margin:0 auto;display:flex;gap:10px;align-items:center;flex-wrap:wrap;
    background:#0d1220;color:#e6e9ef;border:1px solid #1e2636;border-radius:12px;padding:10px 14px;font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.45)}
    .cz p{margin:0;flex:1 1 260px}.cz a{color:#e9b45a}.cz button{background:#f1f0ec;color:#0a0b0d;border:0;border-radius:6px;padding:7px 16px;font-weight:600;cursor:pointer}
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
    }
    let bar = document.querySelector(".cz");
    if (localStorage.getItem("depolama_bilgi") === "1") { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement("div"); bar.className = "cz"; bar.setAttribute("role", "region"); document.body.append(bar); }
    bar.replaceChildren();
    const p = document.createElement("p"); p.textContent = t.msg + " ";
    const a = document.createElement("a"); a.href = root + "sosyal/gizlilik.html?lang=" + l; a.textContent = t.more; p.append(a);
    const b = document.createElement("button"); b.textContent = t.ok; b.onclick = () => { localStorage.setItem("depolama_bilgi", "1"); bar.remove(); };
    bar.append(p, b);
  }
  draw();
  // Dil değişince metni yenile
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
