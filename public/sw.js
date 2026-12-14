/* Hydro service worker — notifications, call Accept/Decline actions, reopen the app. */

/* Web Push: arrives even when the app is fully closed (notify-call edge function). */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    try { data = { body: event.data ? event.data.text() : '' }; } catch (e2) { data = {}; }
  }
  const title = data.title || 'Hydro';
  const opts = {
    body: data.body || '',
    icon: '/icon.svg',
    badge: '/icon.svg',
    data: data.data || {},
  };
  if (data.tag) opts.tag = data.tag;
  if (Array.isArray(data.actions) && data.actions.length) opts.actions = data.actions;
  event.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const action = event.action || '';
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

    // call Accept/Decline — hand the decision to the app (it holds the ringing state)
    if (action === 'accept' || action === 'decline') {
      for (const w of windows) {
        try { w.postMessage({ type: 'hydro-call-action', action, callId: data.callId || null }); } catch (e) { /* ignore */ }
        if ('focus' in w) { await w.focus(); return; }
      }
      // fully closed → deep-link so the app can run the action once it rings
      const q = new URLSearchParams();
      q.set('call-action', action);
      if (data.callId) q.set('callId', data.callId);
      if (data.chatId) q.set('chatId', data.chatId);
      await self.clients.openWindow('/chats?' + q.toString());
      return;
    }

    for (const w of windows) {
      try { w.postMessage({ type: 'hydro-open-chat', chatId: data.chatId || null }); } catch (e) { /* ignore */ }
      if ('focus' in w) { await w.focus(); return; }
    }
    await self.clients.openWindow('/chats');
  })());
});
