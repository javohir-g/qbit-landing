/* Until 2027 the editor was at this address and installed an offline worker in the visitor's browser. The browser fetches this file in its
   place: it removes the editor's cached files and then itself. Saved programs (localStorage) are not touched. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.indexOf('qbit-ide-') === 0).map((k) => caches.delete(k)))).then(() => self.registration.unregister()));
});
