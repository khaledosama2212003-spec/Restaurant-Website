export interface CompressedImageResult {
  dataUrl: string;
  sizeBytes: number;
  originalSizeBytes: number;
  savedPercent: number;
}

/**
 * Resizes and compresses any uploaded image (WebP with JPEG fallback)
 * to keep localStorage & database storage lightweight while preserving crisp quality.
 */
export async function compressUploadedImage(
  file: File,
  maxDimension = 800,
  maxBytes = 140 * 1024
): Promise<CompressedImageResult> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (file.type && !allowed.includes(file.type)) {
    throw new Error('يرجى رفع صورة صالحة (JPG / PNG / WebP).');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ملف الصورة تالف أو غير مدعوم.'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const raw = String(reader.result);
          resolve({
            dataUrl: raw,
            sizeBytes: file.size,
            originalSizeBytes: file.size,
            savedPercent: 0,
          });
          return;
        }

        // Fill white behind potential PNG transparency so JPEG fallback stays clean
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Prefer WebP when supported by canvas for ~30-40% lighter output
        const testWebp = canvas.toDataURL('image/webp', 0.8);
        const mimeType = testWebp.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';

        let quality = 0.82;
        let dataUrl = canvas.toDataURL(mimeType, quality);
        let approxBytes = Math.round((dataUrl.length * 3) / 4);

        while (approxBytes > maxBytes && quality > 0.36) {
          quality -= 0.08;
          dataUrl = canvas.toDataURL(mimeType, quality);
          approxBytes = Math.round((dataUrl.length * 3) / 4);
        }

        // Scale dimensions further if still above maxBytes
        let safetyPass = 0;
        while (approxBytes > maxBytes && safetyPass < 3 && canvas.width > 240 && canvas.height > 240) {
          safetyPass += 1;
          const scale = Math.max(0.55, Math.sqrt(maxBytes / approxBytes) * 0.9);
          canvas.width = Math.max(220, Math.round(canvas.width * scale));
          canvas.height = Math.max(220, Math.round(canvas.height * scale));
          const ctx2 = canvas.getContext('2d');
          if (!ctx2) break;
          ctx2.fillStyle = '#FFFFFF';
          ctx2.fillRect(0, 0, canvas.width, canvas.height);
          ctx2.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL(mimeType, 0.72);
          approxBytes = Math.round((dataUrl.length * 3) / 4);
        }

        const originalSizeBytes = Math.max(1, file.size);
        const savedPercent = Math.max(
          0,
          Math.min(99, Math.round(((originalSizeBytes - approxBytes) / originalSizeBytes) * 100))
        );

        resolve({
          dataUrl,
          sizeBytes: approxBytes,
          originalSizeBytes,
          savedPercent,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function formatCompressedKB(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
