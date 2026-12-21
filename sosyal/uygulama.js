// Uygulama (PWA): service worker kaydı, "Uygulamayı yükle" düğmesi, iPhone/iPad için ana ekrana ekleme talimatı.
(() => {
  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {}));
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (standalone) { document.documentElement.classList.add("app"); return; }
  const L = () => ((document.documentElement.lang || "").startsWith("tr") ? "tr" : "en");
  const T = {
    tr: { install: "📲 Uygulamayı yükle", ios_t: "Ana ekrana ekle", ok: "Anladım", later: "Şimdi değil",
          ios: ["Safari'de alttaki Paylaş düğmesine dokun (□↑).", "Listeden “Ana Ekrana Ekle”yi seç.", "Sağ üstteki “Ekle”ye dokun. Hepsi bu!"],
          ios_other: "iPhone ve iPad'de uygulama yalnızca Safari'den eklenebilir. Bu sayfayı Safari'de aç.",
          perks: "Uygulama gibi tam ekran açılır, simülasyonlar internetsiz de çalışır, bildirim alabilirsin." },
    en: { install: "📲 Install the app", ios_t: "Add to Home Screen", ok: "Got it", later: "Not now",
          ios: ["In Safari, tap the Share button (□↑) at the bottom.", "Choose “Add to Home Screen”.", "Tap “Add” in the top right. That's it!"],
          ios_other: "On iPhone and iPad the app can only be added from Safari. Open this page in Safari.",
          perks: "Opens full screen like an app, simulations work offline, and you can get notifications." },
  };
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  let deferred = null;
  const css = document.createElement("style");
  css.textContent = `.inst{position:fixed;right:14px;bottom:14px;z-index:9998;display:flex;gap:6px;align-items:center;background:#6ea8ff;color:#071020;border:0;border-radius:999px;
    padding:10px 16px;font:600 14px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.45);cursor:pointer}
    .inst .x{margin-left:4px;opacity:.6;font-weight:400}
    .iosd{position:fixed;inset:0;z-index:10001;background:rgba(3,5,10,.78);display:grid;place-items:end center;padding:16px}
    .iosd .c{width:min(440px,100%);background:#121826;border:1px solid #2d3a5c;border-radius:18px;padding:20px;color:#e6e9ef;font:15px/1.55 system-ui,-apple-system,sans-serif}
    .iosd h3{margin:0 0 6px}.iosd ol{padding-left:22px;margin:10px 0}.iosd p{color:#8b93a7;margin:6px 0}
    .iosd button{background:#6ea8ff;color:#071020;border:0;border-radius:10px;padding:9px 16px;font-weight:600;font-size:15px;cursor:pointer;width:100%;margin-top:8px}
    html.app .inst{display:none}body.chatopen .inst{display:none}`;
  document.head.append(css);
  const dismissedAt = +localStorage.getItem("yukle_gizle") || 0;
  const recentlyDismissed = Date.now() - dismissedAt < 14 * 864e5;
  // Düğme yalnızca ana sayfada, topluluk ve videolarda kendiliğinden görünür
  const autoShow = /^\/(|topluluk\/|videolar\/|kesifler\/)$/.test(location.pathname);
  function iosHelp() {
    const t = T[L()];
    const o = document.createElement("div"); o.className = "iosd";
    const c = document.createElement("div"); c.className = "c";
    const h = document.createElement("h3"); h.textContent = "📲 " + t.ios_t;
    const p = document.createElement("p"); p.textContent = t.perks;
    c.append(h, p);
    if (isSafari) { const ol = document.createElement("ol"); for (const s of t.ios) { const li = document.createElement("li"); li.textContent = s; ol.append(li); } c.append(ol); }
    else { const q = document.createElement("p"); q.textContent = t.ios_other; q.style.color = "#ffd36b"; c.append(q); }
    const b = document.createElement("button"); b.textContent = t.ok; b.onclick = () => o.remove(); c.append(b);
    o.onclick = (e) => { if (e.target === o) o.remove(); };
    o.append(c); document.body.append(o);
  }
  async function install() {
    if (deferred) { deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; if (r && r.outcome === "accepted") btn && btn.remove(); }
    else if (isIOS) iosHelp();
  }
  window.installApp = install;
  window.canInstallApp = () => !!deferred || isIOS;
  let btn = null;
  function showButton() {
    if (btn || !autoShow || recentlyDismissed) return;
    btn = document.createElement("button"); btn.className = "inst";
    const lab = document.createElement("span"); lab.textContent = T[L()].install;
    const x = document.createElement("span"); x.className = "x"; x.textContent = "✕"; x.title = T[L()].later;
    x.onclick = (e) => { e.stopPropagation(); localStorage.setItem("yukle_gizle", String(Date.now())); btn.remove(); };
    btn.append(lab, x); btn.onclick = install;
    document.body.append(btn);
    new MutationObserver(() => { lab.textContent = T[L()].install; x.title = T[L()].later; }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  }
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; showButton(); window.dispatchEvent(new Event("uygulama-yuklenebilir")); });
  addEventListener("appinstalled", () => { deferred = null; if (btn) btn.remove(); });
  if (isIOS) addEventListener("load", () => setTimeout(showButton, 1500));
})();
