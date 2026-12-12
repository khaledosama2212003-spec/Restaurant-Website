/* eslint-disable no-restricted-globals */
self.addEventListener('push', (event) => {
  let payload = {
    title: 'مطعم النمر — Al-Nimr Restaurant',
    body: 'لديك إشعار جديد من مطعم النمر',
    url: '/',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/api/branding/icon-192',
      badge: '/api/branding/icon-192',
      tag: payload.tag || 'nimr-notification',
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const { title, body, url, tag } = event.data;
    event.waitUntil(
      self.registration.showNotification(title || 'مطعم النمر', {
        body: body || '',
        icon: '/api/branding/icon-192',
        badge: '/api/branding/icon-192',
        tag: tag || `nimr-${Date.now()}`,
        data: { url: url || '/' },
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
