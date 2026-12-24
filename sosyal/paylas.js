// "Toplulukta paylaş" düğmesi: her simülasyon sayfasına eklenir.
// Simülasyonun kendi "Paylaş" düğmesinin ürettiği bağlantıyı ve sahnenin ekran görüntüsünü alır,
// tarayıcının oturum belleğine koyar ve topluluk sayfasını açar (orada gönderiye eklenir).
window.paylasKur = function () {
  const shareBtn = document.getElementById("share");
  if (!shareBtn || document.getElementById("communityShare")) return;
  const sim = location.pathname.split("/").filter((x) => x && x !== "index.html").pop();
  const tr = () => (document.documentElement.lang || "en").startsWith("tr");

  const btn = document.createElement("button");
  btn.id = "communityShare";
  btn.className = shareBtn.className;
  const label = () => (btn.textContent = tr() ? "👥 Toplulukta paylaş" : "👥 Share to community");
  label();
  new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  shareBtn.insertAdjacentElement("afterend", btn);

  // Simülasyonun paylaşım bağlantısını, panoya yazmasını yakalayarak al
  async function captureLink() {
    const clip = navigator.clipboard;
    const orig = clip && clip.writeText ? clip.writeText.bind(clip) : null;
    const origPrompt = window.prompt;
    let got = null;
    try {
      if (clip) clip.writeText = async (s) => { got = s; };
      window.prompt = (_m, s) => { got = s; return null; };
      const toast = document.getElementById("toast");
      const vis = toast && toast.style.visibility;
      if (toast) toast.style.visibility = "hidden";
      await (shareBtn.onclick ? shareBtn.onclick() : shareBtn.click());
      await new Promise((r) => setTimeout(r, 30));
      if (toast) setTimeout(() => (toast.style.visibility = vis || ""), 2000);
    } catch (e) { /* yoksay */ }
    finally {
      if (clip && orig) clip.writeText = orig;
      window.prompt = origPrompt;
    }
    if (!got) got = location.href;
    try {
      const u = new URL(got, location.href);
      u.searchParams.delete("lang");
      const q = u.searchParams.toString();
      return "/" + sim + "/" + (q ? "?" + q : "");
    } catch { return "/" + sim + "/"; }
  }

  // Sahnedeki tuvalleri üst üste çizip küçük bir görüntü üret
  function snapshot() {
    const stage = document.querySelector(".stage") || document.body;
    const cs = [...stage.querySelectorAll("canvas")].filter((c) => c.width > 50 && c.height > 50 && c.offsetParent !== null);
    if (!cs.length) return null;
    const base = cs.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
    const r0 = base.getBoundingClientRect();
    const scale = Math.min(1, 900 / base.width);
    const out = document.createElement("canvas");
    out.width = Math.round(base.width * scale); out.height = Math.round(base.height * scale);
    const g = out.getContext("2d");
    g.fillStyle = "#05070d"; g.fillRect(0, 0, out.width, out.height);
    const k = out.width / r0.width;
    for (const c of cs) {
      const r = c.getBoundingClientRect();
      try { g.drawImage(c, (r.left - r0.left) * k, (r.top - r0.top) * k, r.width * k, r.height * k); } catch (e) { /* yoksay */ }
    }
    let url = out.toDataURL("image/webp", 0.82);
    if (!url.startsWith("data:image/webp")) url = out.toDataURL("image/jpeg", 0.82);
    return url.length < 520000 ? url : out.toDataURL("image/jpeg", 0.6);
  }

  // Uygulama da aynı ekranı ve ayarları buradan alır
  window.paylasAl = async () => { const url = await captureLink(); let img = null; try { img = snapshot(); } catch (e) { /* görselsiz devam */ } return { sim, url, img }; };
  btn.onclick = async () => {
    btn.disabled = true;
    const { url, img } = await window.paylasAl();
    try { sessionStorage.setItem("paylasim", JSON.stringify({ sim, url, img })); }
    catch { sessionStorage.setItem("paylasim", JSON.stringify({ sim, url, img: null })); }
    location.href = "../topluluk/?yeni=1&lang=" + (tr() ? "tr" : "en");
  };
};
window.paylasKur();
