// TEDUH Service Worker: offline shell (/, /tunggu, /pendapatan, /mula, /privasi) + Web Push + notificationclick.
const CACHE = "teduh-shell-v4";
const SHELL = ["/", "/tunggu", "/pendapatan", "/mula", "/privasi", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL).catch(() => undefined)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/"))),
  );
});

self.addEventListener("push", (event) => {
  let data = { title: "TEDUH", body: "Semak tahap haba dan masa rehat anda.", url: "/tunggu", urgency: "normal" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    // plain text fallback
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "teduh-heat-alert",
      // Same tag replaces the previous alert; renotify makes the replacement still buzz.
      renotify: true,
      requireInteraction: data.urgency === "high",
      // Action buttons show on Chrome/Android (max 2); other browsers ignore them and the body tap still works.
      actions: Array.isArray(data.actions) ? data.actions.slice(0, 2) : [],
      data: { url: data.url || "/tunggu" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const ACTION_URL = { rest: "/?action=rest", shade: "/map", shift: "/?action=shift" };
  const target = ACTION_URL[event.action] || (event.notification.data && event.notification.data.url) || "/tunggu";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const c of clients) {
        if ("focus" in c) {
          c.navigate(target).catch(() => undefined);
          return c.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
      return undefined;
    }),
  );
});
