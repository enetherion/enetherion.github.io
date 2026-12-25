// Sayfada beklenmedik bir hata olursa kimlik bilgisi olmadan bildirir: yalnızca sayfa yolu, site sürümü ve hatanın teknik metni gider.
(() => {
  const URL_ = "https://wjghqvuhbalyocxecqtz.supabase.co", ANAHTAR = "sb_publishable_L9CCIn8GKdSzaRkZtlq-lQ_r50z6rT9";
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || navigator.webdriver) return;
  const giden = new Set();
  const bildir = (m, yer) => {
    m = String(m || "").slice(0, 200); if (!m || giden.size >= 5 || giden.has(m)) return;
    if (/^Script error|ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|NotAllowedError|extension:\/\//i.test(m + yer)) return; // bağlantı kopması ve eklentiler bizim hatamız değil
    giden.add(m);
    fetch(URL_ + "/rest/v1/rpc/hata_bildir", { method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer", headers: { "content-type": "application/json", apikey: ANAHTAR },
      body: JSON.stringify({ p_yer: "site", p_surum: "v44", p_sayfa: location.pathname, p_mesaj: m + (yer ? " · " + yer : "") }) }).catch(() => {});
  };
  addEventListener("error", (e) => { if (e.message) bildir(e.message, e.filename ? e.filename.split("?")[0].replace(location.origin, "") + ":" + e.lineno : ""); });
  addEventListener("unhandledrejection", (e) => { const r = e.reason; bildir(r && r.message ? (r.name || "Error") + ": " + r.message : typeof r === "string" ? r : "", ""); });
})();
