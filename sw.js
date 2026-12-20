// Fizik Oyun Alanı · anlık bildirim service worker'ı
// Yalnızca bildirim gösterir; sayfaları önbelleğe almaz.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Fizik Oyun Alanı", {
    body: d.body || "",
    icon: "/ikon-192.png",
    badge: "/ikon-rozet.png",
    tag: d.tag || undefined,
    data: { url: d.url || "/topluluk/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  let url;
  try { url = new URL(e.notification.data && e.notification.data.url || "/topluluk/", self.location.origin); } catch { url = new URL("/topluluk/", self.location.origin); }
  if (url.origin !== self.location.origin) url = new URL("/topluluk/", self.location.origin);
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin && "focus" in w) {
        try { await w.focus(); return await w.navigate(url.href); } catch { /* yeni pencere aç */ }
      }
    }
    return self.clients.openWindow(url.href);
  })());
});
