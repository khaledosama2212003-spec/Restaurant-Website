import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';

export type MenuLinkScope = 'all' | 'branch' | 'category';

export function buildMenuTargetKey(scope: MenuLinkScope, targetId?: string): string {
  if (scope === 'branch' && targetId) return `branch:${targetId}`;
  if (scope === 'category' && targetId) return `category:${targetId}`;
  return 'all';
}

export function buildMenuLinkUrl(
  origin: string,
  scope: MenuLinkScope,
  targetId?: string,
  includeQrParam = false
): string {
  const base = origin.replace(/\/+$/, '');
  const params = new URLSearchParams();
  if (scope === 'branch' && targetId) {
    params.set('branch', targetId);
  } else if (scope === 'category' && targetId) {
    params.set('category', targetId);
  }
  if (includeQrParam) {
    params.set('qr', buildMenuTargetKey(scope, targetId));
  }
  const qs = params.toString();
  return `${base}/menu${qs ? `?${qs}` : ''}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderHighResQrCanvas(options: {
  url: string;
  size?: number;
  fgColor?: string;
  logoSrc?: string;
  includeLogo?: boolean;
}): Promise<HTMLCanvasElement> {
  const size = options.size ?? 1000;
  const fgColor = options.fgColor || '#000000';
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  await QRCode.toCanvas(canvas, options.url, {
    width: size,
    margin: 3,
    errorCorrectionLevel: 'H',
    color: {
      dark: fgColor,
      light: '#FFFFFF',
    },
  });

  if (options.includeLogo && options.logoSrc) {
    const img = await loadImageElement(options.logoSrc);
    if (img) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const badgeSize = Math.round(size * 0.21);
        const logoSize = Math.round(badgeSize * 0.78);
        const bx = Math.round((size - badgeSize) / 2);
        const by = Math.round((size - badgeSize) / 2);
        const lx = Math.round((size - logoSize) / 2);
        const ly = Math.round((size - logoSize) / 2);

        ctx.save();
        drawRoundedRectPath(ctx, bx, by, badgeSize, badgeSize, Math.round(badgeSize * 0.18));
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = Math.max(3, Math.round(size * 0.005));
        ctx.strokeStyle = '#E5E7EB';
        ctx.stroke();

        drawRoundedRectPath(ctx, lx, ly, logoSize, logoSize, Math.round(logoSize * 0.14));
        ctx.clip();
        ctx.drawImage(img, lx, ly, logoSize, logoSize);
        ctx.restore();
      }
    }
  }

  return canvas;
}

export async function downloadQrPng(options: {
  url: string;
  filename: string;
  fgColor?: string;
  logoSrc?: string;
  includeLogo?: boolean;
}): Promise<void> {
  const canvas = await renderHighResQrCanvas({
    url: options.url,
    size: 1000,
    fgColor: options.fgColor,
    logoSrc: options.logoSrc,
    includeLogo: options.includeLogo,
  });
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = options.filename.endsWith('.png') ? options.filename : `${options.filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadQrPdf(options: {
  url: string;
  displayLink?: string;
  hideLink?: boolean;
  restaurantName: string;
  subLabel?: string;
  scanPrompt?: string;
  filename: string;
  fgColor?: string;
  logoSrc?: string;
  includeLogo?: boolean;
}): Promise<void> {
  try {
    await document.fonts.ready;
  } catch {
    // ignore font load waits
  }

  // A4 portrait at 150 DPI: 1240 x 1754 px (guaranteed crisp RTL Arabic typography)
  const W = 1240;
  const H = 1754;
  const pageCanvas = document.createElement('canvas');
  pageCanvas.width = W;
  pageCanvas.height = H;
  const ctx = pageCanvas.getContext('2d');
  if (!ctx) return;

  // Clean pure white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative border frame for printable standee
  ctx.save();
  drawRoundedRectPath(ctx, 70, 70, W - 140, H - 140, 36);
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Top Logo
  let cursorY = 170;
  const logoImg = options.logoSrc ? await loadImageElement(options.logoSrc) : null;
  if (logoImg) {
    const logoDim = 156;
    const lx = (W - logoDim) / 2;
    ctx.save();
    drawRoundedRectPath(ctx, lx, cursorY, logoDim, logoDim, logoDim / 2);
    ctx.clip();
    ctx.drawImage(logoImg, lx, cursorY, logoDim, logoDim);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, cursorY + logoDim / 2, logoDim / 2, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#D4A43A';
    ctx.stroke();
    ctx.restore();

    cursorY += logoDim + 54;
  } else {
    cursorY += 40;
  }

  // Restaurant Name
  ctx.fillStyle = '#111111';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 58px Cairo, Tajawal, sans-serif';
  ctx.fillText(options.restaurantName, W / 2, cursorY);
  cursorY += 62;

  // Optional branch/category subtitle
  if (options.subLabel) {
    ctx.fillStyle = '#555555';
    ctx.font = '700 32px Cairo, Tajawal, sans-serif';
    ctx.fillText(options.subLabel, W / 2, cursorY);
    cursorY += 56;
  } else {
    cursorY += 20;
  }

  // High-res QR Code block centered
  const qrCanvas = await renderHighResQrCanvas({
    url: options.url,
    size: 760,
    fgColor: options.fgColor,
    logoSrc: options.logoSrc,
    includeLogo: options.includeLogo,
  });
  const qrSize = 700;
  const qrX = (W - qrSize) / 2;
  const qrY = Math.max(cursorY + 20, 470);

  ctx.save();
  drawRoundedRectPath(ctx, qrX - 30, qrY - 30, qrSize + 60, qrSize + 60, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#D1D5DB';
  ctx.stroke();
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
  ctx.restore();

  // Scan Callout Text: "امسح الكود وشوف المنيو"
  const promptY = qrY + qrSize + 125;
  ctx.fillStyle = '#111111';
  ctx.font = '800 44px Cairo, Tajawal, sans-serif';
  ctx.fillText(options.scanPrompt || 'امسح الكود وشوف المنيو', W / 2, promptY);

  // Optional link line
  if (!options.hideLink && options.displayLink) {
    ctx.fillStyle = '#4B5563';
    ctx.font = '600 24px monospace';
    ctx.fillText(options.displayLink, W / 2, promptY + 72);
  }

  const pageImgData = pageCanvas.toDataURL('image/png', 1.0);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  pdf.addImage(pageImgData, 'PNG', 0, 0, 210, 297);
  pdf.save(options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`);
}
