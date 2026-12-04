/* Rocket service worker.
 * Deliberately minimal and safe: it only serves an offline fallback page when a
 * navigation fails. It never caches API responses, HTML pages, or anything tied
 * to a signed-in user, so private data can never be served from a shared cache. */
const CACHE = "rocket-offline-v5";
const OFFLINE_ASSETS = ["/offline.html", "/offline.css", "/brand/rocket-mark.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(OFFLINE_ASSETS)).then(() => self.skipWaiting()));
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
  if (req.mode !== "navigate") return;
  event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
});

// Push notifications: show them even when no page is open, and open the right page on tap.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  const title = typeof data.title === "string" ? data.title : "Rocket";
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/";
  const tag = typeof data.tag === "string" ? data.tag : undefined;
  event.waitUntil(
    Promise.all([
      // Not silent: the phone plays its notification sound and vibrates. renotify makes an update to the same order sound again.
      self.registration.showNotification(title, {
        body: typeof data.body === "string" ? data.body : "",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag,
        renotify: Boolean(tag),
        silent: false,
        vibrate: [200, 100, 200],
        lang: "ar",
        dir: "rtl",
        data: { url },
      }),
      // Open Rocket tabs play their own chime and show the title right away.
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
        for (const w of wins) w.postMessage({ type: "rocket-push", title });
      }),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (new URL(w.url).origin === self.location.origin && "focus" in w) {
          return w.focus().then((c) => (c && "navigate" in c ? c.navigate(url) : undefined));
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
