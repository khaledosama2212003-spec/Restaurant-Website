import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Copy, Download, Printer } from 'lucide-react';
import { BRAND, BRAND_LOGO } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';

export default function QrPage() {
  const { t } = useLanguage();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);

  const menuUrl = `${window.location.origin}/#menu`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(menuUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const canvas = wrapRef.current?.querySelector('canvas');
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'getboatk-menu-qr.png';
    link.click();
  };

  return (
    <div className="mx-auto max-w-lg py-6 text-center">
      <div className="rounded-3xl border border-[#D4A43A]/40 bg-[#0D0C0B] p-8 text-[#FAF6EE] shadow-2xl">
        <img
          src={BRAND_LOGO}
          alt={t(BRAND.name, BRAND.englishName)}
          referrerPolicy="no-referrer"
          className="mx-auto h-16 w-16 rounded-full border border-[#D4A43A]/50 object-cover"
        />
        <h1 className="font-display mt-3 text-3xl text-[#D4A43A]">
          {t(BRAND.name, BRAND.englishName)}
        </h1>
        <p className="mt-1 text-xs font-bold text-[#FAF6EE]/70">
          {t(
            'امسح الكود بالكاميرا لفتح المنيو والطلب أونلاين فوراً',
            'Scan the QR code to open our menu and order online instantly'
          )}
        </p>

        <div
          ref={wrapRef}
          className="mx-auto mt-6 inline-block rounded-2xl border-4 border-[#D4A43A] bg-white p-4"
        >
          <QRCodeCanvas
            value={menuUrl}
            size={210}
            bgColor="#FFFFFF"
            fgColor="#0D0C0B"
            level="H"
          />
        </div>

        <p className="font-mono-num mt-4 truncate rounded-xl bg-[#171513] px-3 py-2 text-[11px] text-[#D4A43A]">
          {menuUrl}
        </p>

        <div className="no-print mt-6 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-4 py-2.5 text-xs font-extrabold text-[#0D0C0B]"
          >
            <Download className="h-4 w-4" />
            <span>{t('حفظ الصورة PNG', 'Download PNG')}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4A43A]/40 bg-[#171513] px-4 py-2.5 text-xs font-extrabold text-[#FAF6EE]"
          >
            {copied ? <Check className="h-4 w-4 text-[#D4A43A]" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? t('تم نسخ الرابط', 'Copied!') : t('نسخ الرابط', 'Copy Link')}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FAF6EE]/20 bg-[#171513] px-4 py-2.5 text-xs font-extrabold text-[#FAF6EE]"
          >
            <Printer className="h-4 w-4" />
            <span>{t('طباعة', 'Print')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
