// Kısa tanıtım turu. Kendiliğinden açılmaz: window.openTour() ("Nasıl çalışır?" ve "?" düğmeleri) açar.
(() => {
  const L = () => ((document.documentElement.lang || "").startsWith("tr") ? "tr" : "en");
  const S = {
    tr: [
      ["flask", "Deneyler", "171 deneyin hepsi elle oynanır: sürükle, değiştir, bozmaktan çekinme. Giriş yapman gerekmez, internet olmadan da çalışır."],
      ["telescope", "Keşifler", "Uzay ajanslarından, gözlemevlerinden ve laboratuvarlardan bilim haberleri ile yeni makaleler. Her saat yenilenir, arama çubuğuyla konu bulursun."],
      ["users", "Topluluk ve videolar", "Bulduğun şeyi paylaş, sor, başkalarını takip et, grup kur, video yükle. 15 yaş ve üzeri içindir; Google ya da e-posta ile girilir."],
      ["shield", "Güvenliğin", "Adres, okul ve telefon gibi bilgilerini paylaşma. Rahatsız eden olursa şikâyet et ya da engelle. Verilerini profilindeki “Hesap ve verilerim” bölümünden indirebilir, hesabını silebilirsin."],
    ],
    en: [
      ["flask", "Experiments", "All 171 experiments are hands-on: drag, change, don't be afraid to break them. No sign-in needed, and they work offline."],
      ["telescope", "Discoveries", "Science news and new papers from space agencies, observatories and laboratories. Updated every hour, with a search bar for any topic."],
      ["users", "Community and videos", "Share what you find, ask, follow others, start a group, upload a video. For ages 15 and over; sign in with Google or email."],
      ["shield", "Your safety", "Don't share details such as your address, school or phone number. Report or block anyone who bothers you. You can download your data or delete your account under “Account and data” on your profile."],
    ],
  };
  const B = { tr: { next: "İleri", back: "Geri", skip: "Kapat", start: "Başla" }, en: { next: "Next", back: "Back", skip: "Close", start: "Start" } };
  const css = document.createElement("style");
  css.textContent = `.tour{position:fixed;inset:0;z-index:10000;background:rgba(5,6,8,.8);display:grid;place-items:center;padding:16px}
  .tour .tc{width:min(420px,100%);background:var(--panel,#111316);border:1px solid var(--line2,rgba(255,255,255,.16));border-radius:10px;padding:24px;color:var(--text,#ececea);font:15px/1.6 var(--sans,system-ui,sans-serif)}
  .tour .ti{color:var(--accent,#e9b45a);height:28px}.tour .ti svg{width:26px;height:26px}
  .tour h2{margin:14px 0 8px;font:560 26px/1.15 var(--serif,Georgia,serif);letter-spacing:-.02em}.tour p{margin:0;color:var(--muted,#8d9096);min-height:120px}
  .tour .tb{display:flex;gap:8px;align-items:center;margin-top:20px}.tour .tb span{flex:1;font:12px var(--mono,monospace);color:var(--muted,#8d9096)}
  .tour button{min-height:40px;border-radius:6px;padding:0 16px;font:600 14.5px var(--sans,system-ui,sans-serif);cursor:pointer;border:1px solid var(--line2,rgba(255,255,255,.16));background:transparent;color:var(--text,#ececea)}
  .tour button.p{background:var(--ink,#f1f0ec);color:#0a0b0d;border-color:var(--ink,#f1f0ec)}`;
  document.head.append(css);
  window.openTour = function () {
    if (document.querySelector(".tour")) return;
    let i = 0; const once = document.activeElement;
    const o = document.createElement("div"); o.className = "tour"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "tourT");
    const c = document.createElement("div"); c.className = "tc"; o.append(c); document.body.append(o);
    const close = () => { o.remove(); removeEventListener("keydown", key); once && once.focus && once.focus(); };
    const go = (d) => { const n = S[L()].length; if (i + d >= n) return close(); i = Math.max(0, i + d); draw(); };
    const key = (e) => {
      if (e.key === "Escape") close(); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1);
      if (e.key === "Tab") { const b = [...c.querySelectorAll("button")]; e.preventDefault(); b[(b.indexOf(document.activeElement) + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus(); }
    };
    function draw() {
      const l = L(), s = S[l][i], b = B[l], n = S[l].length;
      const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
      const ic = mk("div", "ti"); if (window.icon) { const g = window.icon(s[0]); if (g) typeof g === "string" ? (ic.innerHTML = g) : ic.append(g); }
      const h = mk("h2", "", s[1]); h.id = "tourT";
      const tb = mk("div", "tb"), geri = mk("button", "", i ? b.back : b.skip), nx = mk("button", "p", i === n - 1 ? b.start : b.next);
      geri.onclick = () => (i ? go(-1) : close()); nx.onclick = () => go(1);
      tb.append(mk("span", "", i + 1 + " / " + n), geri, nx); c.replaceChildren(ic, h, mk("p", "", s[2]), tb); nx.focus();
    }
    o.onclick = (e) => { if (e.target === o) close(); };
    addEventListener("keydown", key); draw();
  };
})();
