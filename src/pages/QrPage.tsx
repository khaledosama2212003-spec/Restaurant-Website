import { useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Copy, Download, ExternalLink, FileDown, Printer } from 'lucide-react';
import { BRAND, BRAND_LOGO } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { buildMenuLinkUrl, downloadQrPdf, downloadQrPng } from '../utils/qrExport';

export default function QrPage() {
  const { restaurantSettings, recordMenuLinkOpen } = useStore();
  const { lang, t } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://elmotam.pages.dev';
  const menuUrl = buildMenuLinkUrl(origin, 'all', undefined, false);
  const qrUrl = buildMenuLinkUrl(origin, 'all', undefined, true);
  const siteLogo = restaurantSettings.logoUrl || BRAND_LOGO;
  const restaurantName =
    lang === 'en'
      ? restaurantSettings.heroTitleEn || BRAND.englishName
      : restaurantSettings.heroTitleAr || BRAND.name;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(menuUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadPng = async () => {
    setExporting('png');
    try {
      await downloadQrPng({
        url: qrUrl,
        filename: 'alnimr-menu-qr.png',
        fgColor: '#000000',
        logoSrc: siteLogo,
        includeLogo: true,
      });
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadPdf = async () => {
    setExporting('pdf');
    try {
      await downloadQrPdf({
        url: qrUrl,
        displayLink: menuUrl,
        restaurantName,
        scanPrompt: t('امسح الكود وشوف المنيو', 'Scan the QR Code to View the Menu'),
        filename: 'alnimr-menu-qr.pdf',
        fgColor: '#000000',
        logoSrc: siteLogo,
        includeLogo: true,
      });
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    document.body.classList.add('printing-qr-sheet');
    const cleanup = () => {
      document.body.classList.remove('printing-qr-sheet');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1200);
  };

  return (
    <>
      <div className="no-print mx-auto max-w-lg py-6 text-center">
        <div className="keep-white rounded-3xl border border-[#12100E]/15 bg-white p-4 text-[#12100E] shadow-lg sm:p-8">
          <img
            src={siteLogo}
            alt={restaurantName}
            referrerPolicy="no-referrer"
            className="mx-auto h-16 w-16 rounded-full border-2 border-[#D4A43A] object-cover"
          />
          <h1 className="font-display mt-3 text-3xl text-[#12100E]">{restaurantName}</h1>
          <p className="mt-1 text-xs font-bold text-[#12100E]/70">
            {t('امسح الكود وشوف المنيو', 'Scan the QR Code to View the Menu')}
          </p>

          <div className="keep-white mx-auto mt-6 inline-block max-w-full rounded-2xl border border-[#12100E]/15 bg-white p-2.5 sm:p-4">
            <QRCodeCanvas
              value={qrUrl}
              size={300}
              bgColor="#FFFFFF"
              fgColor="#000000"
              level="H"
              imageSettings={{
                src: siteLogo,
                height: 54,
                width: 54,
                excavate: true,
              }}
            />
          </div>

          <p
            dir="ltr"
            className="font-mono-num mt-4 truncate rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] px-3 py-2 text-[11px] font-bold text-[#12100E]"
          >
            {menuUrl}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={exporting === 'png'}
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-4 py-2.5 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span>{t('تحميل QR كصورة PNG', 'Download PNG')}</span>
            </button>

            <button
              type="button"
              disabled={exporting === 'pdf'}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-4 py-2.5 text-xs font-black text-[#0D0C0B] disabled:opacity-60"
            >
              <FileDown className="h-4 w-4" />
              <span>{t('تحميل QR ك PDF', 'Download PDF')}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-white px-4 py-2.5 text-xs font-extrabold text-[#12100E]"
            >
              <Printer className="h-4 w-4 text-[#9C6F14]" />
              <span>{t('طباعة', 'Print')}</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-4 py-2.5 text-xs font-extrabold text-[#12100E]"
            >
              {copied ? <Check className="h-4 w-4 text-[#1B6B3A]" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? t('تم النسخ', 'Copied!') : t('نسخ اللينك', 'Copy Link')}</span>
            </button>

            <a
              href={menuUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => recordMenuLinkOpen('all')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-4 py-2.5 text-xs font-extrabold text-[#12100E]"
            >
              <ExternalLink className="h-4 w-4 text-[#9C6F14]" />
              <span>{t('فتح المنيو', 'Open Menu')}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Pure white printable A4 sheet */}
      <div className="print-only-qr-sheet" dir="rtl">
        <div
          style={{
            border: '2px solid #E5E7EB',
            borderRadius: '24px',
            padding: '36px 40px',
            maxWidth: '520px',
            width: '100%',
            background: '#FFFFFF',
            color: '#000000',
            textAlign: 'center',
          }}
        >
          <img
            src={siteLogo}
            alt={restaurantName}
            referrerPolicy="no-referrer"
            style={{
              width: '92px',
              height: '92px',
              borderRadius: '9999px',
              objectFit: 'cover',
              margin: '0 auto 14px',
              border: '2px solid #D4A43A',
            }}
          />
          <h1 style={{ fontSize: '30px', fontWeight: 900, margin: '0 0 18px', color: '#000000' }}>
            {restaurantName}
          </h1>
          <div
            style={{
              display: 'inline-block',
              padding: '18px',
              border: '1px solid #D1D5DB',
              borderRadius: '18px',
              background: '#FFFFFF',
            }}
          >
            <QRCodeCanvas
              value={qrUrl}
              size={340}
              bgColor="#FFFFFF"
              fgColor="#000000"
              level="H"
              imageSettings={{
                src: siteLogo,
                height: 64,
                width: 64,
                excavate: true,
              }}
            />
          </div>
          <p style={{ fontSize: '22px', fontWeight: 900, margin: '22px 0 0', color: '#000000' }}>
            {t('امسح الكود وشوف المنيو', 'Scan the QR Code to View the Menu')}
          </p>
          <p
            dir="ltr"
            style={{
              fontSize: '12px',
              fontFamily: 'monospace',
              margin: '10px 0 0',
              color: '#4B5563',
            }}
          >
            {menuUrl}
          </p>
        </div>
      </div>
    </>
  );
}
