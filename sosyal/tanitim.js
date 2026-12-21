// İlk ziyaret tanıtımı: siteyi birkaç adımda anlatır. window.openTour() ile yeniden açılır.
(() => {
  const root = new URL(".", document.currentScript.src).pathname.replace(/sosyal\/$/, "");
  const L = () => ((document.documentElement.lang || "").startsWith("tr") ? "tr" : "en");
  const S = {
    tr: [
      ["👋", "Hoş geldin!", "Burası bilimi oynayarak öğrenebileceğin ücretsiz bir platform. Çocuklar, öğrenciler, yetişkinler… merak eden herkes için."],
      ["🧪", "Simülasyonlar", "Sarkaçlar, gezegenler, ışık, kuantum, kara delikler… 14 simülasyonu sürükle, değiştir, dene. Bozmak serbest! Beğendiğin düzeni “Toplulukta paylaş” ile başkalarına göster."],
      ["🔭", "Keşifler", "NASA, ESA ve dünyanın dört bir yanındaki kaynaklardan bilim haberleri ve yeni makaleler, her saat güncellenir. Arama çubuğuyla istediğin konuyu bul."],
      ["👥", "Topluluk", "Paylaş, beğen, yorum yap, meraklı insanları takip et, mesajlaş ve gruplara katıl ya da kendi grubunu kur. Topluluk 13 yaş ve üzeri içindir; Google ya da e-postanla giriş yaparsın."],
      ["🎬", "Videolar", "“Bilim” bölümünde yalnızca onaylı bilim videoları, “Genel”de topluluğun diğer videoları var. Kendi videonu da yükleyebilirsin; büyük videolar otomatik sıkıştırılır."],
      ["🛡️", "Güvenliğin", "Site şu an test aşamasında. Adres, okul, telefon gibi kişisel bilgilerini paylaşma. Rahatsız olursan şikâyet et ya da engelle. Profilindeki “Verilerim”den verilerini indirip hesabını silebilirsin."],
    ],
    en: [
      ["👋", "Welcome!", "This is a free platform where you learn science by playing. For kids, students, adults… anyone who is curious."],
      ["🧪", "Simulations", "Pendulums, planets, light, quantum, black holes… drag, change and experiment with 14 simulations. Breaking things is allowed! Show a setup you like to others with “Share to community”."],
      ["🔭", "Discoveries", "Science news and new papers from NASA, ESA and sources all over the world, updated every hour. Use the search bar to find any topic."],
      ["👥", "Community", "Post, like, comment, follow curious people, send messages, and join groups or start your own. The community is for ages 13+; sign in with Google or your email."],
      ["🎬", "Videos", "“Science” has approved science videos only, “General” has everything else from the community. You can upload your own; big videos are compressed automatically."],
      ["🛡️", "Your safety", "The site is still in testing. Don't share personal details like your address, school or phone number. Report or block anyone who bothers you. Under “My data” on your profile you can download your data and delete your account."],
    ],
  };
  const B = { tr: { next: "İleri", back: "Geri", skip: "Geç", start: "Başla 🚀" }, en: { next: "Next", back: "Back", skip: "Skip", start: "Let's go 🚀" } };
  const css = document.createElement("style");
  css.textContent = `.tour{position:fixed;inset:0;z-index:10000;background:rgba(3,5,10,.78);display:grid;place-items:center;padding:16px;backdrop-filter:blur(3px)}
  .tour .tc{width:min(440px,100%);background:#121826;border:1px solid #2d3a5c;border-radius:18px;padding:26px 22px 18px;color:#e6e9ef;text-align:center;
    font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.5)}
  .tour .ti{font-size:56px;line-height:1;margin-bottom:10px}.tour h2{margin:0 0 8px;font-size:22px}.tour p{margin:0;color:#c3c9d6;min-height:96px}
  .tour .dots{display:flex;gap:6px;justify-content:center;margin:16px 0}.tour .dots i{width:8px;height:8px;border-radius:50%;background:#2d3a5c}.tour .dots i.on{background:#6ea8ff}
  .tour .tb{display:flex;gap:8px;justify-content:space-between}.tour button{border-radius:9px;padding:9px 16px;font:inherit;cursor:pointer;border:1px solid #2d3a5c;background:#1b2335;color:#e6e9ef}
  .tour button.p{background:#6ea8ff;color:#071020;border-color:#6ea8ff;font-weight:600}.tour button[hidden]{display:none}`;
  document.head.append(css);
  function openTour() {
    if (document.querySelector(".tour")) return;
    let i = 0;
    const o = document.createElement("div"); o.className = "tour"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true");
    const c = document.createElement("div"); c.className = "tc"; o.append(c); document.body.append(o);
    const close = () => { localStorage.setItem("tanitim", "1"); o.remove(); removeEventListener("keydown", key); };
    const key = (e) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    const go = (d) => { const n = S[L()].length; if (i + d >= n) return close(); i = Math.max(0, i + d); draw(); };
    function draw() {
      const l = L(), s = S[l][i], b = B[l], n = S[l].length;
      c.replaceChildren();
      const ic = document.createElement("div"); ic.className = "ti"; ic.textContent = s[0];
      const h = document.createElement("h2"); h.textContent = s[1];
      const p = document.createElement("p"); p.textContent = s[2];
      const dots = document.createElement("div"); dots.className = "dots";
      for (let k = 0; k < n; k++) { const d = document.createElement("i"); if (k === i) d.className = "on"; dots.append(d); }
      const tb = document.createElement("div"); tb.className = "tb";
      const skip = document.createElement("button"); skip.textContent = i ? b.back : b.skip; skip.onclick = () => (i ? go(-1) : close());
      const nx = document.createElement("button"); nx.className = "p"; nx.textContent = i === n - 1 ? b.start : b.next; nx.onclick = () => go(1);
      tb.append(skip, nx); c.append(ic, h, p, dots, tb); nx.focus();
    }
    o.onclick = (e) => { if (e.target === o) close(); };
    addEventListener("keydown", key); draw();
  }
  window.openTour = openTour;
  if (localStorage.getItem("tanitim") !== "1" && document.currentScript.dataset.auto !== "0") setTimeout(openTour, 400);
})();
