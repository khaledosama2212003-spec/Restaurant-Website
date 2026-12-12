export async function showBrowserNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/api/branding/icon-192',
          badge: '/api/branding/icon-192',
          tag: tag || `gb-${Date.now()}`,
          data: { url: '/' },
        });
        return true;
      }
      if (reg?.active) {
        reg.active.postMessage({
          type: 'SHOW_NOTIFICATION',
          title,
          body,
          tag,
          url: '/',
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: '/api/branding/icon-192',
      tag: tag || `gb-${Date.now()}`,
    });
    return true;
  } catch {
    return false;
  }
}
