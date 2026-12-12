import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { BRAND, BRAND_LOGO } from '../data/restaurant';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';

interface PWAInstallButtonProps {
  variant?: 'mobile' | 'desktop';
}

export default function PWAInstallButton({ variant }: PWAInstallButtonProps) {
  const { canNativeInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const { restaurantSettings } = useStore();
  const { t } = useLanguage();
  const [showGuide, setShowGuide] = useState(false);
  const [showMobileDialog, setShowMobileDialog] = useState(false);
  const [showFallbackSteps, setShowFallbackSteps] = useState(false);

  if (isInstalled) return null;

  const isMobileMode =
    variant === 'mobile' ||
    (variant !== 'desktop' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 768px)').matches);

  const logoSrc = restaurantSettings.logoUrl || BRAND_LOGO;
  const titleAr = restaurantSettings.heroTitleAr || BRAND.name;
  const titleEn = restaurantSettings.heroTitleEn || BRAND.englishName;

  const handleClick = async () => {
    if (isMobileMode) {
      setShowFallbackSteps(false);
      setShowMobileDialog(true);
      return;
    }
    const result = await promptInstall();
    if (result === 'manual') {
      setShowGuide(true);
    }
  };

  const handleMobileConfirmInstall = async () => {
    if (canNativeInstall) {
      const result = await promptInstall();
      if (result === 'accepted' || result === 'dismissed') {
        setShowMobileDialog(false);
        return;
      }
    }
    setShowFallbackSteps(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#0D0C0B]/25 bg-[#0D0C0B] px-2.5 py-1 text-[11px] font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
      >
        <Download className="h-3.5 w-3.5" />
        <span>{t('تثبيت التطبيق', 'Install App')}</span>
      </button>

      {/* Mobile Install Dialog (<= 768px only; no URL, 90px logo, single-line title & subtitle, 50/50 buttons) */}
      {showMobileDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/75 p-4 backdrop-blur-sm"
          onClick={() => setShowMobileDialog(false)}
        >
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="border border-[#D4A43A]/40 bg-[#FFFDF9] text-[#12100E] shadow-2xl"
            style={{
              width: '90%',
              maxWidth: '340px',
              margin: '0 auto',
              padding: '24px',
              borderRadius: '20px',
              textAlign: 'center',
              overflowWrap: 'normal',
              wordBreak: 'keep-all',
            }}
          >
            <img
              src={logoSrc}
              alt={titleAr}
              referrerPolicy="no-referrer"
              style={{ width: '90px', height: '90px' }}
              className="mx-auto rounded-2xl border-2 border-[#D4A43A]/50 bg-white object-cover shadow-md"
            />

            <h3 className="mt-4 truncate whitespace-nowrap text-lg font-black text-[#12100E]">
              {titleAr}
            </h3>
            <p
              dir="ltr"
              style={{ whiteSpace: 'nowrap' }}
              className="mt-1 truncate text-xs font-bold text-[#12100E]/65"
            >
              {titleEn}
            </p>

            {showFallbackSteps && (
              <div className="mt-4 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3 text-xs leading-relaxed text-[#12100E]/85">
                {isIOS ? (
                  <p>
                    {t(
                      'اضغط زر المشاركة (Share) أسفل المتصفح ثم اختر «إضافة إلى الشاشة الرئيسية».',
                      'Tap Share in Safari and select "Add to Home Screen".'
                    )}
                  </p>
                ) : (
                  <p>
                    {t(
                      'افتح قائمة المتصفح (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',
                      'Open browser menu (⋮) and choose "Install App" or "Add to Home Screen".'
                    )}
                  </p>
                )}
              </div>
            )}

            <div dir="ltr" className="mt-5 flex w-full items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowMobileDialog(false)}
                className="w-1/2 rounded-xl border border-[#12100E]/20 bg-[#FAF6EE] py-2.5 text-xs font-extrabold text-[#12100E]"
              >
                {t('إلغاء', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleMobileConfirmInstall}
                className="w-1/2 rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A]"
              >
                {t('تثبيت', 'Install')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Install Guide (untouched desktop experience) */}
      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/75 p-4 backdrop-blur-sm"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-5 text-[#12100E] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#9C6F14]">
                <Smartphone className="h-5 w-5" />
                <h3 className="text-base font-black text-[#12100E]">
                  {t(`تثبيت تطبيق ${titleAr}`, `Install ${titleEn}`)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1 text-[#12100E]/60 hover:bg-[#FAF6EE]"
                aria-label={t('إغلاق', 'Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-3 space-y-2 text-xs leading-relaxed text-[#12100E]/80">
                <p className="font-bold">
                  {t('لتثبيت التطبيق على الآيفون أو الآيباد:', 'To install on iPhone or iPad:')}
                </p>
                <p className="flex items-center gap-1.5">
                  <Share className="h-4 w-4 shrink-0 text-[#9C6F14]" />
                  <span>
                    {t(
                      '١. اضغط على زر المشاركة (Share) أسفل متصفح Safari',
                      '1. Tap the Share button in Safari'
                    )}
                  </span>
                </p>
                <p>
                  {t(
                    '٢. اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen) ثم اضغط إضافة.',
                    '2. Select "Add to Home Screen" and tap Add.'
                  )}
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2 text-xs leading-relaxed text-[#12100E]/80">
                <p>
                  {t(
                    `افتح قائمة المتصفح (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» لتشغيل ${titleAr} كتطبيق كامل بدون نت للمنيو.`,
                    `Open your browser menu (⋮) and choose "Install App" or "Add to Home Screen" to use ${titleEn} like a native app with offline menu access.`
                  )}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A]"
            >
              {t('فهمت', 'Got it')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
