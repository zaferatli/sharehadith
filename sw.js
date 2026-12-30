'use strict';
/** Lets the site open without a connection. The version is filled in when the site is built; a new one drops everything the old one kept. */
const VERSION = '__VERSION__';
const CACHE = `site-${VERSION}`;
const versioned = file => `/${file}?v=${VERSION}`;
const SHELL = ['/', ...['style.css', 'cekirdek.js', 'metinler.js', 'app.js', 'okuma.js', 'data.js'].map(versioned), ...['amiri', 'amiri-quran', 'aleo-latin-400', 'aleo-latin-700', 'aleo-latin-ext-400', 'aleo-latin-ext-700'].map(name => `/fonts/${name}.woff2`), '/sayfa.css', '/favicon.svg', '/manifest.webmanifest'];

const keep = async paths => {
  const cache = await caches.open(CACHE);
  for (const path of paths) {
    if (!(await cache.match(path))) await cache.add(path);
  }
};

self.addEventListener('install', event => event.waitUntil(keep(SHELL).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name !== CACHE) await caches.delete(name);
  }
  await self.clients.claim();
})()));

/** The page names the larger files once it has nothing better to do with the connection. */
self.addEventListener('message', event => {
  const files = event.data?.keep;
  if (Array.isArray(files)) event.waitUntil(keep(files.filter(file => /^[\w/-]+\.js$/.test(file)).map(versioned)).catch(() => undefined));
});

/** Pages come from the network so they are always current; without one, the kept copy, and for a card's address the site itself. */
const page = async request => {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    const isCard = /^\/(\d+\/.*)?$/.test(new URL(request.url).pathname);
    if (fresh.ok && !isCard) await cache.put(request, fresh.clone());
    return fresh;
  } catch {
    return (await cache.match(request, {ignoreSearch: true})) ?? cache.match('/');
  }
};
/** Everything else never changes under the same address. */
const file = async request => {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const fresh = await fetch(request);
  if (fresh.ok && /\?v=/.test(request.url)) await cache.put(request, fresh.clone());
  return fresh;
};

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request));
});
