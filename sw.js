const version = "aaroh-1",
  files = [
    "./",
    "index.html",
    "manifest.webmanifest",
    "icon.svg",
    "192.png",
    "512.png",
    "style.css",
    "app.js",
    "vendor.js",
    "ride.webp",
    "lotus.webp",
  ];
self.oninstall = (e) =>
  e.waitUntil(caches.open(version).then((c) => c.addAll(files)));
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("aaroh-") && k !== version)
            .map((k) => caches.delete(k)),
        ),
      ),
  );
self.onfetch = (e) => {
  if (
    !files.some(
      (f) => new URL(f, self.registration.scope).href === e.request.url,
    )
  )
    return;
  e.respondWith(
    caches
      .open(version)
      .then(async (c) => (await c.match(e.request)) || fetch(e.request)),
  );
};
