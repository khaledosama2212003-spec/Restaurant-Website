export const NIMR_TOKEN_KEY = 'nimr_token';
export const NIMR_GUEST_KEY = 'nimr_guest_entered';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(NIMR_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(NIMR_TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(NIMR_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function getGuestEntered(): boolean {
  try {
    return sessionStorage.getItem(NIMR_GUEST_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGuestEntered(entered: boolean): void {
  try {
    if (entered) {
      sessionStorage.setItem(NIMR_GUEST_KEY, '1');
    } else {
      sessionStorage.removeItem(NIMR_GUEST_KEY);
    }
  } catch {
    // ignore
  }
}

export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(init.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(url, { ...init, headers });
}

function renderToCanvasPng(img: HTMLImageElement, size: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, size, size);

  const srcW = img.naturalWidth || img.width || size;
  const srcH = img.naturalHeight || img.height || size;
  const scale = Math.min(size / srcW, size / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const dx = (size - drawW) / 2;
  const dy = (size - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);
  return canvas.toDataURL('image/png');
}

export async function resizeLogoToPngIcons(
  src: string
): Promise<{ icon192DataUrl: string; icon512DataUrl: string } | null> {
  if (!src || typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const icon192DataUrl = renderToCanvasPng(img, 192);
        const icon512DataUrl = renderToCanvasPng(img, 512);
        if (icon192DataUrl && icon512DataUrl) {
          resolve({ icon192DataUrl, icon512DataUrl });
        } else {
          resolve(null);
        }
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function syncManifestDomVersion(version: number): void {
  if (typeof document === 'undefined') return;
  const safeVer = Math.max(1, Number(version) || 1);
  const manifestLink =
    (document.getElementById('app-manifest-link') as HTMLLinkElement | null) ||
    (document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null);
  if (manifestLink) {
    manifestLink.href = `/manifest.json?v=${safeVer}`;
  }
  const appleIcon = document.getElementById('app-apple-touch-icon') as HTMLLinkElement | null;
  if (appleIcon) {
    appleIcon.href = `/api/branding/icon-192?v=${safeVer}`;
  }
  const favIcon = document.getElementById('app-favicon') as HTMLLinkElement | null;
  if (favIcon) {
    favIcon.href = `/api/branding/icon-192?v=${safeVer}`;
  }
}

export async function resetPwaCachesAndServiceWorkers(version: number): Promise<void> {
  syncManifestDomVersion(version);
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister()));
    }
  } catch {
    // ignore SW unregister errors
  }
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // ignore CacheStorage errors
  }
}
