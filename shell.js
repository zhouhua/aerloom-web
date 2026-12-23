// Only the built page and its fingerprinted assets. API responses stay outside Cache Storage.
const root = new URL(self.registration.scope);
const prefix = "aerloom-shell-" + root.pathname + "|";
const nameForBuild =
  prefix + new URL(self.location.href).searchParams.get("build");
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(nameForBuild);
      const page = await fetch(root.href, { cache: "reload" });
      if (!page.ok) throw Error("Shell unavailable");
      const html = await page.clone().text();
      const files = [
        ...html.matchAll(
          /(?:src|href)="((?:\.\/|\/)assets\/[\w.-]+\.(?:js|css))"/g,
        ),
      ].map((m) => new URL(m[1], root).href);
      if (!files.length) throw Error("Missing assets");
      await cache.addAll(files);
      for (const url of files.filter((x) => x.endsWith(".css"))) {
        const css = await (await cache.match(url)).text();
        const fonts = new Set(
          [...css.matchAll(/(?:\.\/|\/assets\/)[\w.-]+\.woff2/g)].map(
            (m) => new URL(m[0], url).href,
          ),
        );
        await cache.addAll([...fonts]);
      }
      await cache.put(root.href, page);
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== nameForBuild)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const r = event.request,
    url = new URL(r.url);
  if (r.method !== "GET" || url.origin !== self.location.origin) return;
  const home =
    r.mode === "navigate" &&
    [root.pathname, root.pathname + "index.html"].includes(url.pathname);
  if (!home && !url.pathname.startsWith(root.pathname + "assets/")) return;
  event.respondWith(
    fetch(r).catch(async () =>
      (await caches.open(nameForBuild)).match(home ? root.href : r),
    ),
  );
});
