// Service worker : réseau d'abord, copie locale en secours (page déjà ouverte une fois) ; notifications de l'application.
// Seuls les fichiers de la page (même origine, GET) sont gardés ; jamais les appels au serveur ni à Google.
const CACHE = 'poolmgmt-page';
const PUSH = 'poolmgmt-push';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || Promise.reject(new Error('hors ligne')))),
  );
});

const readCache = async (c, key) => { const r = await c.match(key); return r ? r.text() : ''; };

/** Un signal arrive : on récupère le texte des alertes auprès du serveur avec le jeton de l'appareil, puis on les affiche. */
async function onPush() {
  let msgs = [];
  const c = await caches.open(PUSH);
  try {
    const token = await readCache(c, 'push-token');
    const api = await readCache(c, 'push-api');
    if (token && api) {
      const ask = async () => (await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'pushInbox', payload: { token } }) })).json();
      let j = await ask().catch(() => null);
      // Serveur occupé un instant : un second essai deux secondes plus tard.
      if (!j || !j.ok) { await new Promise((ok) => setTimeout(ok, 2000)); j = await ask().catch(() => null); }
      if (j && j.ok && Array.isArray(j.data?.messages)) msgs = j.data.messages;
    }
  } catch { /* hors réseau : message générique */ }
  // Chaque signal doit afficher une notification (exigence d'iOS), même sans détail.
  if (!msgs.length) msgs = [{ title: 'PoolMgmt', body: 'Nouvelle alerte : ouvrez l\'application.' }];
  const show = msgs.length > 3 ? msgs.slice(0, 2).concat([{ title: `PoolMgmt – ${msgs.length - 2} autres alertes`, body: msgs.slice(2).map((m) => m.title).join('\n') }]) : msgs;
  const opts = (m, i) => ({ body: m.body || '', icon: 'icons/icon-192.png', tag: `pm-${Date.now()}-${i}`, data: { url: self.registration.scope } });
  await Promise.all(show.map((m, i) => self.registration.showNotification(m.title || 'PoolMgmt', opts(m, i))));
  try {
    const unread = Number(await readCache(c, 'push-unread')) + msgs.length;
    await c.put('push-unread', new Response(String(unread)));
    if (self.navigator.setAppBadge) await self.navigator.setAppBadge(unread);
  } catch { /* pastille non prise en charge */ }
}
self.addEventListener('push', (e) => e.waitUntil(onPush()));

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const w of list) if ('focus' in w) return w.focus();
    return self.clients.openWindow(url);
  }));
});
