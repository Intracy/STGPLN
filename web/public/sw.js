/* Zuletzt geöffnete Pläne bleiben ohne Netz lesbar. Änderungen macht nur die App selbst, sie warten dort bis das Netz zurück ist. */
const C = "stgpln-1", DATA = /^\/api\/(ich|kinds|plaene(\/[\w-]+)?|s\/[\w-]+(\/lageplan)?)$/, KEEP = /^\/(api\/datei\/|assets\/|bausatz\/|icon)/;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => { if (e.data === "abmelden") e.waitUntil(caches.delete(C)); });
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== "GET" || u.origin !== location.origin) return;
  const put = async (key, res) => { if (res.ok) (await caches.open(C)).put(key, res.clone()); return res; };
  if (KEEP.test(u.pathname)) e.respondWith(caches.match(r).then((h) => h || fetch(r).then((x) => put(r, x))));
  else if (r.mode === "navigate") e.respondWith(fetch(r).then((x) => put("/", x)).catch(() => caches.match("/")));
  else if (DATA.test(u.pathname)) e.respondWith(fetch(r).then((x) => put(r, x)).catch(async () => { const h = await caches.match(r); if (!h) return Response.error(); const n = new Headers(h.headers); n.set("x-ohne-netz", "1"); return new Response(await h.blob(), { status: 200, headers: n }); }));
});
