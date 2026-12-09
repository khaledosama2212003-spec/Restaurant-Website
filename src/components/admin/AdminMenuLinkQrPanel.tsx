import { useMemo, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  BarChart2,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  Link2,
  Printer,
  QrCode,
} from 'lucide-react';
import { BRAND, BRAND_LOGO } from '../../data/restaurant';
import { useLanguage } from '../../i18n/LanguageContext';
import { useStore } from '../../store/useStore';
import {
  buildMenuLinkUrl,
  buildMenuTargetKey,
  downloadQrPdf,
  downloadQrPng,
  MenuLinkScope,
} from '../../utils/qrExport';

export function AdminMenuLinkQrPanel() {
  const {
    branches,
    categories,
    restaurantSettings,
    activeTheme,
    qrTracking,
    recordMenuLinkOpen,
  } = useStore();
  const { lang, t } = useLanguage();

  const [scope, setScope] = useState<MenuLinkScope>('all');
  const [selectedBranchId, setSelectedBranchId] = useState<string>(branches[0]?.id || 'downtown');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    categories[0]?.id || 'shawarma'
  );
  const [colorPreset, setColorPreset] = useState<'black' | 'primary' | 'secondary'>('black');
  const [includeLogo, setIncludeLogo] = useState<boolean>(true);
  const [qrOnlyNoLink, setQrOnlyNoLink] = useState<boolean>(false);
  const [linkOnlyNoQr, setLinkOnlyNoQr] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://elmotam.pages.dev';
  const siteLogo = restaurantSettings.logoUrl || BRAND_LOGO;
  const restaurantName =
    lang === 'en'
      ? restaurantSettings.heroTitleEn || BRAND.englishName
      : restaurantSettings.heroTitleAr || BRAND.name;

  const activeTargetId =
    scope === 'branch' ? selectedBranchId : scope === 'category' ? selectedCategoryId : undefined;
  const targetKey = buildMenuTargetKey(scope, activeTargetId);

  const displayUrl = useMemo(
    () => buildMenuLinkUrl(origin, scope, activeTargetId, false),
    [origin, scope, activeTargetId]
  );

  const qrEncodedUrl = useMemo(
    () => buildMenuLinkUrl(origin, scope, activeTargetId, true),
    [origin, scope, activeTargetId]
  );

  const subLabel = useMemo(() => {
    if (scope === 'branch') {
      const b = branches.find((br) => br.id === selectedBranchId);
      return b ? (lang === 'en' ? b.nameEn || b.name : b.name) : '';
    }
    if (scope === 'category') {
      const c = categories.find((ct) => ct.id === selectedCategoryId);
      return c ? (lang === 'en' ? c.nameEn || c.name : c.name) : '';
    }
    return t('المنيو الكامل', 'Full Menu');
  }, [scope, selectedBranchId, selectedCategoryId, branches, categories, lang, t]);

  const qrFgColor =
    colorPreset === 'primary'
      ? activeTheme.primaryColor || '#9C6F14'
      : colorPreset === 'secondary'
      ? activeTheme.secondaryColor || '#0D0C0B'
      : '#000000';

  const currentStats = qrTracking[targetKey] || { scans: 0, opens: 0 };

  const allTrackedRows = useMemo(() => {
    const rows: { key: string; label: string; scans: number; opens: number }[] = [
      {
        key: 'all',
        label: t('رابط المنيو كامل', 'Full Menu Link'),
        scans: qrTracking.all?.scans || 0,
        opens: qrTracking.all?.opens || 0,
      },
      ...branches.map((b) => {
        const k = buildMenuTargetKey('branch', b.id);
        return {
          key: k,
          label: `${t('فرع:', 'Branch:')} ${lang === 'en' ? b.nameEn || b.name : b.name}`,
          scans: qrTracking[k]?.scans || 0,
          opens: qrTracking[k]?.opens || 0,
        };
      }),
      ...categories.map((c) => {
        const k = buildMenuTargetKey('category', c.id);
        return {
          key: k,
          label: `${t('قسم:', 'Category:')} ${lang === 'en' ? c.nameEn || c.name : c.name}`,
          scans: qrTracking[k]?.scans || 0,
          opens: qrTracking[k]?.opens || 0,
        };
      }),
    ];
    return rows;
  }, [qrTracking, branches, categories, lang, t]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleDownloadPng = async () => {
    setExporting('png');
    try {
      const slug =
        scope === 'branch'
          ? `branch-${selectedBranchId}`
          : scope === 'category'
          ? `category-${selectedCategoryId}`
          : 'full-menu';
      await downloadQrPng({
        url: qrEncodedUrl,
        filename: `alnimr-qr-${slug}.png`,
        fgColor: qrFgColor,
        logoSrc: siteLogo,
        includeLogo,
      });
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadPdf = async () => {
    setExporting('pdf');
    try {
      const slug =
        scope === 'branch'
          ? `branch-${selectedBranchId}`
          : scope === 'category'
          ? `category-${selectedCategoryId}`
          : 'full-menu';
      await downloadQrPdf({
        url: qrEncodedUrl,
        displayLink: displayUrl,
        hideLink: qrOnlyNoLink,
        restaurantName,
        subLabel,
        scanPrompt: t('امسح الكود وشوف المنيو', 'Scan QR Code to View Menu'),
        filename: `alnimr-qr-${slug}.pdf`,
        fgColor: qrFgColor,
        logoSrc: siteLogo,
        includeLogo,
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
      <div className="no-print space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls Column */}
          <div className="space-y-5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
            <div>
              <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
                <Link2 className="h-4.5 w-4.5 text-[#9C6F14]" />
                <span>{t('إعداد رابط المنيو و QR Code', 'Menu Link & QR Generator')}</span>
              </h2>
              <p className="mt-1 text-xs text-[#12100E]/65">
                {t(
                  'اختر الرابط المطلوب لإنشاء QR Code جاهز للطباعة على الطاولات أو مشاركته مباشرة.',
                  'Select a menu link to generate a printable QR Code or share directly.'
                )}
              </p>
            </div>

            {/* Scope Selector */}
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-[#12100E]">
                  {t('نوع الرابط', 'Link Target')}
                </label>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as MenuLinkScope)}
                  className="gb-input"
                >
                  <option value="all">{t('رابط المنيو كامل', 'Full Menu Link (/menu)')}</option>
                  <option value="branch">{t('رابط فرع معين', 'Specific Branch (/menu?branch=...)')}</option>
                  <option value="category">
                    {t('رابط قسم معين', 'Specific Category (/menu?category=...)')}
                  </option>
                </select>
              </div>

              {scope === 'branch' && (
                <div>
                  <label className="mb-1.5 block text-xs font-extrabold text-[#12100E]">
                    {t('اختر الفرع', 'Select Branch')}
                  </label>
                  <select
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="gb-input"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {lang === 'en' ? b.nameEn || b.name : b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {scope === 'category' && (
                <div>
                  <label className="mb-1.5 block text-xs font-extrabold text-[#12100E]">
                    {t('اختر القسم', 'Select Category')}
                  </label>
                  <select
                    value={selectedCategoryId}
                    onChange={(e) => setSelectedCategoryId(e.target.value)}
                    className="gb-input"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'en' ? c.nameEn || c.name : c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Live Link Box (Hidden if QR Only Mode is ON) */}
            {!qrOnlyNoLink && (
              <div className="space-y-2.5 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3.5">
                <p className="text-[11px] font-extrabold text-[#12100E]/65">
                  {t('الرابط المباشر:', 'Live Menu Link:')}
                </p>
                <div className="flex items-center gap-2 rounded-lg border border-[#12100E]/12 bg-white px-3 py-2">
                  <span
                    dir="ltr"
                    className="font-mono-num flex-1 truncate text-left text-xs font-bold text-[#12100E]"
                  >
                    {displayUrl}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D0C0B] px-4 py-2.5 text-xs font-extrabold text-[#D4A43A] whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? t('تم النسخ', 'Copied!') : t('نسخ اللينك', 'Copy Link')}</span>
                  </button>
                  <a
                    href={displayUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => recordMenuLinkOpen(targetKey)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-white px-4 py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A] whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#9C6F14]" />
                    <span>{t('فتح المنيو', 'Open Menu')}</span>
                  </a>
                </div>
              </div>
            )}

            {/* QR Color & Logo Customization */}
            {!linkOnlyNoQr && (
              <div className="space-y-3 border-t border-[#12100E]/10 pt-4">
                <p className="text-xs font-extrabold text-[#12100E]">
                  {t('ألوان وشكل الـ QR Code', 'QR Code Colors & Logo')}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setColorPreset('black')}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                      colorPreset === 'black'
                        ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]'
                        : 'border-[#12100E]/12 bg-[#FAF6EE] text-[#12100E]'
                    }`}
                  >
                    <span className="h-3.5 w-3.5 rounded-full border border-white/40 bg-black" />
                    <span>{t('أسود على أبيض (افتراضي)', 'Black / White')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setColorPreset('primary')}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                      colorPreset === 'primary'
                        ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]'
                        : 'border-[#12100E]/12 bg-[#FAF6EE] text-[#12100E]'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/20"
                      style={{ backgroundColor: activeTheme.primaryColor }}
                    />
                    <span>{t('لون المطعم الأساسي', 'Restaurant Color')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setColorPreset('secondary')}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                      colorPreset === 'secondary'
                        ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]'
                        : 'border-[#12100E]/12 bg-[#FAF6EE] text-[#12100E]'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/40"
                      style={{ backgroundColor: activeTheme.secondaryColor }}
                    />
                    <span>{t('اللون الثانوي للمطعم', 'Secondary Color')}</span>
                  </button>
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] px-3.5 py-2.5 text-xs font-extrabold text-[#12100E]">
                  <input
                    type="checkbox"
                    checked={includeLogo}
                    onChange={(e) => setIncludeLogo(e.target.checked)}
                    className="h-4 w-4 accent-[#0D0C0B]"
                  />
                  <span>
                    {t(
                      'إضافة لوجو المطعم في منتصف الكود (مع الحفاظ على سرعة المسح)',
                      'Embed restaurant logo in QR center (scannable H-level)'
                    )}
                  </span>
                </label>
              </div>
            )}

            {/* Display Mode Toggles */}
            <div className="space-y-2 border-t border-[#12100E]/10 pt-4">
              <p className="text-xs font-extrabold text-[#12100E]">
                {t('خيارات العرض والطباعة', 'Display Options')}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] px-3 py-2.5 text-xs font-extrabold text-[#12100E]">
                  <input
                    type="checkbox"
                    checked={qrOnlyNoLink}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setQrOnlyNoLink(next);
                      if (next) setLinkOnlyNoQr(false);
                    }}
                    className="h-4 w-4 accent-[#0D0C0B]"
                  />
                  <span>{t('QR فقط بدون لينك', 'QR Only (Hide Link)')}</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] px-3 py-2.5 text-xs font-extrabold text-[#12100E]">
                  <input
                    type="checkbox"
                    checked={linkOnlyNoQr}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setLinkOnlyNoQr(next);
                      if (next) setQrOnlyNoLink(false);
                    }}
                    className="h-4 w-4 accent-[#0D0C0B]"
                  />
                  <span>{t('لينك فقط بدون QR', 'Link Only (Hide QR)')}</span>
                </label>
              </div>
            </div>

            {/* Tracking Stats for Selected Link */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#D4A43A]/35 bg-[#FAF6EE] p-3.5">
              <div className="flex items-center gap-2.5">
                <QrCode className="h-5 w-5 shrink-0 text-[#9C6F14]" />
                <div>
                  <p className="text-[11px] font-bold text-[#12100E]/65">
                    {t('مسح QR Code', 'QR Scans')}
                  </p>
                  <p className="font-mono-num text-sm font-black text-[#12100E]">
                    {t(`تم مسح الكود ${currentStats.scans} مرة`, `Scanned ${currentStats.scans} times`)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Eye className="h-5 w-5 shrink-0 text-[#9C6F14]" />
                <div>
                  <p className="text-[11px] font-bold text-[#12100E]/65">
                    {t('زيارات الرابط', 'Link Opens')}
                  </p>
                  <p className="font-mono-num text-sm font-black text-[#12100E]">
                    {t(`تم فتح اللينك ${currentStats.opens} مرة`, `Opened ${currentStats.opens} times`)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* QR Preview & Export Column (Always Clean White for Scannability & Printing) */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
            {linkOnlyNoQr ? (
              <div className="keep-white w-full max-w-md space-y-4 rounded-2xl border border-[#12100E]/15 bg-white p-8 text-center text-[#12100E]">
                <img
                  src={siteLogo}
                  alt={restaurantName}
                  referrerPolicy="no-referrer"
                  className="mx-auto h-16 w-16 rounded-full border border-[#D4A43A]/60 object-cover"
                />
                <h3 className="text-xl font-black text-[#12100E]">{restaurantName}</h3>
                <p className="text-xs font-bold text-[#9C6F14]">{subLabel}</p>
                <div className="rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] p-3">
                  <p dir="ltr" className="font-mono-num break-all text-xs font-extrabold text-[#12100E]">
                    {displayUrl}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-5 py-2.5 text-xs font-extrabold text-[#D4A43A]"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copied ? t('تم النسخ', 'Copied!') : t('نسخ اللينك', 'Copy Link')}</span>
                  </button>
                  <a
                    href={displayUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => recordMenuLinkOpen(targetKey)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/20 bg-white px-5 py-2.5 text-xs font-extrabold text-[#12100E]"
                  >
                    <ExternalLink className="h-4 w-4 text-[#9C6F14]" />
                    <span>{t('فتح المنيو', 'Open Menu')}</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="w-full space-y-4">
                {/* Pure White Printable QR Card Preview (immune to Dark Mode) */}
                <div className="keep-white mx-auto flex max-w-md flex-col items-center rounded-2xl border border-[#12100E]/15 bg-white p-6 text-center text-[#12100E] shadow-sm">
                  <img
                    src={siteLogo}
                    alt={restaurantName}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-full border-2 border-[#D4A43A] object-cover"
                  />
                  <h3 className="mt-2.5 text-xl font-black text-[#12100E]">{restaurantName}</h3>
                  <p className="mt-0.5 text-xs font-bold text-[#9C6F14]">{subLabel}</p>

                  <div className="keep-white mt-4 rounded-2xl border border-[#12100E]/12 bg-white p-3">
                    <QRCodeCanvas
                      value={qrEncodedUrl}
                      size={300}
                      bgColor="#FFFFFF"
                      fgColor={qrFgColor}
                      level="H"
                      imageSettings={
                        includeLogo
                          ? {
                              src: siteLogo,
                              height: 54,
                              width: 54,
                              excavate: true,
                            }
                          : undefined
                      }
                    />
                  </div>

                  <p className="mt-3 text-sm font-black text-[#12100E]">
                    {t('امسح الكود وشوف المنيو', 'Scan the QR Code to View the Menu')}
                  </p>

                  {!qrOnlyNoLink && (
                    <p
                      dir="ltr"
                      className="font-mono-num mt-1.5 max-w-full truncate text-[11px] font-bold text-[#12100E]/65"
                    >
                      {displayUrl}
                    </p>
                  )}
                </div>

                {/* Export & Print Buttons */}
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    disabled={exporting === 'png'}
                    onClick={handleDownloadPng}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-4 py-2.5 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Download className="h-4 w-4" />
                    <span>
                      {exporting === 'png'
                        ? t('جاري التجهيز...', 'Generating...')
                        : t('تحميل QR كصورة PNG', 'Download PNG (1000x1000)')}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={exporting === 'pdf'}
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-4 py-2.5 text-xs font-black text-[#0D0C0B] disabled:opacity-60 whitespace-nowrap"
                  >
                    <FileDown className="h-4 w-4" />
                    <span>
                      {exporting === 'pdf'
                        ? t('جاري التجهيز...', 'Generating...')
                        : t('تحميل QR ك PDF', 'Download PDF (A4)')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrint}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-white px-4 py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A] whitespace-nowrap"
                  >
                    <Printer className="h-4 w-4 text-[#9C6F14]" />
                    <span>{t('طباعة', 'Print')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* All Links & Branches Scan/Open Tracking Table */}
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
          <div className="mb-3 flex items-center gap-2">
            <BarChart2 className="h-4.5 w-4.5 text-[#9C6F14]" />
            <h3 className="text-sm font-black text-[#12100E]">
              {t('إحصائيات مسح QR وفتح روابط المنيو', 'QR Scan & Menu Link Tracking')}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#12100E]/10 text-[#12100E]/65">
                  <th className="py-2 font-extrabold">{t('الرابط / الوجهة', 'Target Link')}</th>
                  <th className="py-2 font-extrabold">{t('مرات مسح الكود', 'QR Scans')}</th>
                  <th className="py-2 font-extrabold">{t('مرات فتح اللينك', 'Link Opens')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#12100E]/8">
                {allTrackedRows.map((row) => (
                  <tr key={row.key} className="hover:bg-[#FAF6EE]/60">
                    <td className="py-2.5 font-extrabold text-[#12100E]">{row.label}</td>
                    <td className="font-mono-num py-2.5 font-black text-[#9C6F14]">
                      {t(`تم مسح الكود ${row.scans} مرة`, `${row.scans} scans`)}
                    </td>
                    <td className="font-mono-num py-2.5 font-bold text-[#12100E]/80">
                      {t(`تم فتح اللينك ${row.opens} مرة`, `${row.opens} opens`)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Dedicated Pure-White A4 Printable QR Sheet (Shown ONLY during printing) */}
      {!linkOnlyNoQr && (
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
            <h1 style={{ fontSize: '30px', fontWeight: 900, margin: '0 0 6px', color: '#000000' }}>
              {restaurantName}
            </h1>
            <p style={{ fontSize: '15px', fontWeight: 700, margin: '0 0 24px', color: '#4B5563' }}>
              {subLabel}
            </p>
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
                value={qrEncodedUrl}
                size={340}
                bgColor="#FFFFFF"
                fgColor={qrFgColor}
                level="H"
                imageSettings={
                  includeLogo
                    ? {
                        src: siteLogo,
                        height: 64,
                        width: 64,
                        excavate: true,
                      }
                    : undefined
                }
              />
            </div>
            <p style={{ fontSize: '22px', fontWeight: 900, margin: '22px 0 0', color: '#000000' }}>
              {t('امسح الكود وشوف المنيو', 'Scan the QR Code to View the Menu')}
            </p>
            {!qrOnlyNoLink && (
              <p
                dir="ltr"
                style={{
                  fontSize: '12px',
                  fontFamily: 'monospace',
                  margin: '10px 0 0',
                  color: '#4B5563',
                }}
              >
                {displayUrl}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
