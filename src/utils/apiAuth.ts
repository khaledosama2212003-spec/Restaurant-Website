export const NIMR_TOKEN_KEY = 'nimr_token';
export const NIMR_GUEST_KEY = 'nimr_guest_entered';
export const NIMR_ADMIN_NOTICE_KEY = 'nimr_admin_login_notice';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_MENU_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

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

export function setAdminLoginNotice(msg: string): void {
  try {
    if (msg) {
      sessionStorage.setItem(NIMR_ADMIN_NOTICE_KEY, msg);
    } else {
      sessionStorage.removeItem(NIMR_ADMIN_NOTICE_KEY);
    }
  } catch {
    // ignore
  }
}

export function consumeAdminLoginNotice(): string {
  try {
    const val = sessionStorage.getItem(NIMR_ADMIN_NOTICE_KEY) || '';
    if (val) sessionStorage.removeItem(NIMR_ADMIN_NOTICE_KEY);
    return val;
  } catch {
    return '';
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

export function withBrandingVersion(url?: string | null, version?: number): string {
  if (!url) return '';
  const clean = String(url).trim();
  if (!clean) return '';
  if (clean.startsWith('data:')) return clean;
  const safeVer = Math.max(1, Number(version) || 1);
  const [base] = clean.split('?');
  return `${base}?v=${safeVer}`;
}

export function validateImageFile(
  file: File,
  maxBytes: number
): { ok: true } | { ok: false; error: string } {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    return { ok: false, error: 'نوع الملف غير مدعوم. المسموح فقط: PNG, JPG, WEBP.' };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'ملف الصورة فارغ.' };
  }
  if (file.size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `حجم الصورة يتجاوز الحد الأقصى (${limitMb}MB).` };
  }
  return { ok: true };
}

export function extractR2KeyFromUrl(url?: string | null): string | null {
  if (!url || !url.startsWith('/api/images/')) return null;
  const key = decodeURIComponent(url.slice('/api/images/'.length).split('?')[0]);
  return key || null;
}

export async function uploadImageToR2(
  file: File,
  maxBytes = MAX_MENU_IMAGE_BYTES
): Promise<{ ok: true; key: string; url: string } | { ok: false; error: string }> {
  const check = validateImageFile(file, maxBytes);
  if (!check.ok) return check;
  try {
    const form = new FormData();
    form.append('file', file);
    const res = await apiFetch('/api/images', {
      method: 'POST',
      body: form,
    });
    const data = (await res.json()) as {
      ok?: boolean;
      success?: boolean;
      key?: string;
      url?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.url || !data.key) {
      return { ok: false, error: data.error || 'تعذر رفع الصورة إلى الخادم.' };
    }
    return { ok: true, key: data.key, url: data.url };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم لرفع الصورة.' };
  }
}

export async function deleteImageFromR2(
  urlOrKey?: string | null
): Promise<{ ok: boolean; error?: string }> {
  if (!urlOrKey) return { ok: true };
  const key = urlOrKey.startsWith('/api/images/') ? extractR2KeyFromUrl(urlOrKey) : urlOrKey;
  if (!key) return { ok: true };
  try {
    const res = await apiFetch(`/api/images/${encodeURIComponent(key)}`, {
      method: 'DELETE',
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'تعذر حذف الصورة من الخادم.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم لحذف الصورة.' };
  }
}

function renderToCanvas(img: HTMLImageElement, size: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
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
  return canvas;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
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
        const c192 = renderToCanvas(img, 192);
        const c512 = renderToCanvas(img, 512);
        if (c192 && c512) {
          resolve({
            icon192DataUrl: c192.toDataURL('image/png'),
            icon512DataUrl: c512.toDataURL('image/png'),
          });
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

export async function resizeLogoFileToPngBlobs(
  file: File
): Promise<{ icon192Blob: Blob; icon512Blob: Blob } | null> {
  if (!file || typeof document === 'undefined') return null;
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = async () => {
        try {
          const c192 = renderToCanvas(img, 192);
          const c512 = renderToCanvas(img, 512);
          if (!c192 || !c512) {
            resolve(null);
            return;
          }
          const [b192, b512] = await Promise.all([canvasToPngBlob(c192), canvasToPngBlob(c512)]);
          if (b192 && b512) {
            resolve({ icon192Blob: b192, icon512Blob: b512 });
          } else {
            resolve(null);
          }
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
