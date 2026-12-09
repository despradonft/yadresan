// Service worker: Web Push notifications + offline use.
// Pages the user has opened are kept (network-first) so the app still opens without internet;
// the page cache holds personal data and is cleared on logout (see app-nav.tsx).
const CACHE = "birthday-v3"; // bump to refresh the cached offline page (v3: app renamed to یادرسان)
const PAGES = "birthday-pages-v2";
const OFFLINE_URL = "/offline";
const LOCAL = ["localhost", "127.0.0.1"].includes(self.location.hostname);
const NO_CACHE = ["/login", "/auth", "/approve", "/api", "/offline"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE_URL, "/icons/icon-192.png", "/icons/icon.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== PAGES).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Hashed build assets and fonts never change: cache-first. The dev server reuses chunk names
  // with new content, so on localhost go to the network first and keep the cache for offline.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/icons/")) {
    const fetchAndStore = () => fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    });
    event.respondWith(LOCAL
      ? fetchAndStore().catch(() => caches.match(req))
      : caches.match(req).then((hit) => hit || fetchAndStore()));
    return;
  }

  // Pages: network-first, keep the last good copy, fall back to it (or the offline page) when offline.
  if (req.mode === "navigate") {
    const cacheable = !NO_CACHE.some((p) => url.pathname === p || url.pathname.startsWith(p + "/"));
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (cacheable && res.ok && !res.redirected) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(url.pathname + url.search, copy)); }
          return res;
        })
        .catch(async () => {
          const saved = await caches.match(url.pathname + url.search, { cacheName: PAGES });
          return saved ? withOfflineBanner(saved) : caches.match(OFFLINE_URL);
        }),
    );
  }
});

// Marks a saved page as offline without relying on the app's JS (it may not load offline).
async function withOfflineBanner(res) {
  const html = await res.text();
  const fa = /<html[^>]*lang="fa"/.test(html);
  const text = fa ? "آفلاین هستید؛ آخرین اطلاعات ذخیره‌شده نمایش داده می‌شود." : "You are offline; showing the last saved data.";
  const banner = `<div role="status" style="position:sticky;top:0;z-index:60;background:#f59e0b;color:#451a03;font:500 12px Vazirmatn,system-ui,sans-serif;text-align:center;padding:6px 16px">${text}</div>`;
  return new Response(html.replace(/<body([^>]*)>/, `<body$1>${banner}`), { headers: res.headers });
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: event.data ? event.data.text() : "🎂" };
  }
  const options = {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-72.png",
    tag: data.tag,
    dir: "auto",
    data: { url: data.url || "/dashboard", actions: data.actions || [] },
    actions: (data.actions || []).map((a) => ({ action: a.action, title: a.title })),
  };
  event.waitUntil(self.registration.showNotification(data.title || "🎂", options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url, actions } = event.notification.data || {};
  const target = (event.action && (actions || []).find((a) => a.action === event.action)?.url) || url || "/dashboard";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const same = wins.find((w) => new URL(w.url).origin === self.location.origin && "focus" in w);
      if (same && new URL(target, self.location.origin).origin === self.location.origin) {
        same.navigate(target);
        return same.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
