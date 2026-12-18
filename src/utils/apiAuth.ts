export const NIMR_TOKEN_KEY = 'nimr_token';
export const NIMR_GUEST_KEY = 'nimr_guest_entered';
export const NIMR_ADMIN_NOTICE_KEY = 'nimr_admin_login_notice';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export const MAX_LOGO_BYTES = 12 * 1024 * 1024; // 12 MB pre-resize
export const MAX_MENU_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB pre-resize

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

export async function safeReadJson<T = Record<string, any>>(
  res: Response
): Promise<{ parsed: true; data: T } | { parsed: false; error: string }> {
  let text = '';
  try {
    text = await res.text();
  } catch {
    return { parsed: false, error: 'تعذر قراءة استجابة الخادم.' };
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return { parsed: true, data: {} as T };
  }
  if (trimmed.startsWith('<')) {
    return {
      parsed: false,
      error: 'الخادم أعاد صفحة HTML بدلاً من JSON. تأكد من رفع مسارات /api/users على الخادم.',
    };
  }
  try {
    return { parsed: true, data: JSON.parse(trimmed) as T };
  } catch {
    return { parsed: false, error: 'الخادم أعاد استجابة غير صالحة (ليست JSON).' };
  }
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
  maxBytes = MAX_MENU_IMAGE_BYTES
): { ok: true } | { ok: false; error: string } {
  const mime = (file.type || '').toLowerCase();
  if (mime && !ALLOWED_IMAGE_MIME_TYPES.has(mime) && mime !== 'image/gif') {
    return { ok: false, error: 'نوع الملف غير مدعوم. المسموح فقط: PNG, JPG, WEBP.' };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'ملف الصورة فارغ.' };
  }
  if (maxBytes > 0 && file.size > maxBytes * 4) {
    return { ok: false, error: 'حجم الملف كبير للغاية.' };
  }
  return { ok: true };
}

export async function resizeImageFileForUpload(
  file: File,
  targetWidth = 800,
  targetHeight = 600,
  mode: 'cover' | 'contain' = 'contain'
): Promise<File> {
  if (typeof document === 'undefined') return file;
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<File>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(file);
            return;
          }
          ctx.clearRect(0, 0, targetWidth, targetHeight);
          const srcW = img.naturalWidth || img.width || targetWidth;
          const srcH = img.naturalHeight || img.height || targetHeight;
          const scale =
            mode === 'cover'
              ? Math.max(targetWidth / srcW, targetHeight / srcH)
              : Math.min(targetWidth / srcW, targetHeight / srcH);
          const drawW = srcW * scale;
          const drawH = srcH * scale;
          const dx = (targetWidth - drawW) / 2;
          const dy = (targetHeight - drawH) / 2;

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          const outMime = (file.type || '').toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';
          if (outMime === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, targetWidth, targetHeight);
          }
          ctx.drawImage(img, dx, dy, drawW, drawH);

          canvas.toBlob(
            (blob) => {
              if (!blob) {
                resolve(file);
                return;
              }
              const ext = outMime === 'image/png' ? 'png' : 'jpg';
              resolve(new File([blob], `resized-${Date.now()}.${ext}`, { type: outMime }));
            },
            outMime,
            0.88
          );
        } catch {
          resolve(file);
        }
      };
      img.onerror = () => resolve(file);
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function extractR2KeyFromUrl(url?: string | null): string | null {
  if (!url) return null;
  const raw = url.trim();
  if (raw.startsWith('/api/image/')) {
    const key = decodeURIComponent(raw.slice('/api/image/'.length).split('?')[0]);
    return key || null;
  }
  if (raw.startsWith('/api/images/')) {
    const key = decodeURIComponent(raw.slice('/api/images/'.length).split('?')[0]);
    return key || null;
  }
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      const parsed = new URL(raw);
      if (parsed.pathname.startsWith('/api/image/')) {
        return decodeURIComponent(parsed.pathname.slice('/api/image/'.length)) || null;
      }
      if (parsed.pathname.startsWith('/api/images/')) {
        return decodeURIComponent(parsed.pathname.slice('/api/images/'.length)) || null;
      }
      if (parsed.hostname.endsWith('.r2.dev') || parsed.hostname.includes('.r2.cloudflarestorage.com')) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        return parts.length > 0 ? decodeURIComponent(parts[parts.length - 1]) : null;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function isManagedR2Url(url?: string | null): boolean {
  return Boolean(extractR2KeyFromUrl(url));
}

export async function uploadImageToR2(
  file: File,
  maxBytes = MAX_MENU_IMAGE_BYTES
): Promise<{ ok: true; key: string; url: string } | { ok: false; error: string }> {
  const check = validateImageFile(file, maxBytes);
  if (!check.ok) return check;
  try {
    const resized = await resizeImageFileForUpload(file, 800, 600, 'contain');
    const form = new FormData();
    form.append('file', resized);
    const res = await apiFetch('/api/upload', {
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

export async function uploadProofImageToR2(
  file: File
): Promise<{ ok: true; key: string; url: string } | { ok: false; error: string }> {
  const check = validateImageFile(file, MAX_MENU_IMAGE_BYTES);
  if (!check.ok) return check;
  try {
    const resized = await resizeImageFileForUpload(file, 800, 600, 'contain');
    const form = new FormData();
    form.append('file', resized);
    form.append('purpose', 'proof');
    const res = await apiFetch('/api/upload?purpose=proof', {
      method: 'POST',
      body: form,
    });
    const data = (await res.json()) as {
      ok?: boolean;
      key?: string;
      url?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.url || !data.key) {
      return { ok: false, error: data.error || 'تعذر رفع إثبات الدفع.' };
    }
    return { ok: true, key: data.key, url: data.url };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم لرفع إثبات الدفع.' };
  }
}

export async function deleteImageFromR2(
  urlOrKey?: string | null
): Promise<{ ok: boolean; error?: string }> {
  if (!urlOrKey) return { ok: true };
  const extracted = extractR2KeyFromUrl(urlOrKey);
  const key =
    extracted ||
    (!urlOrKey.includes('/') && !urlOrKey.startsWith('data:') ? urlOrKey.trim() : null);
  if (!key) return { ok: true };
  try {
    const res = await apiFetch('/api/delete', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, url: urlOrKey }),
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

function drawRoundedMask(ctx: CanvasRenderingContext2D, size: number, radius: number) {
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
}

function renderToCanvas(img: HTMLImageElement, size: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);

  // Rounded icon with safe-zone padding so Android maskable icons never clip
  const radius = Math.round(size * 0.2);
  ctx.save();
  drawRoundedMask(ctx, size, radius);
  ctx.clip();
  ctx.fillStyle = '#0F0E0D';
  ctx.fillRect(0, 0, size, size);

  const safeBox = size * 0.8;
  const srcW = img.naturalWidth || img.width || safeBox;
  const srcH = img.naturalHeight || img.height || safeBox;
  const scale = Math.min(safeBox / srcW, safeBox / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const dx = (size - drawW) / 2;
  const dy = (size - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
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
): Promise<{ icon192Blob: Blob; icon512Blob: Blob; logo512Blob: Blob } | null> {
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
            resolve({ icon192Blob: b192, icon512Blob: b512, logo512Blob: b512 });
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
