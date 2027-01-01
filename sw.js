/* Until January 2027 the editor lived at this address and kept its files in the browser for work without a network. It has moved to
   https://ide.qbits.uz: this takes the old copies away, so that qbits.uz always shows the landing. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.indexOf('qbit-ide-') === 0).map((k) => caches.delete(k))))
  .then(() => self.registration.unregister())));
