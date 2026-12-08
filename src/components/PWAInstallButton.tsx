import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../i18n/LanguageContext';

export default function PWAInstallButton() {
  const { isInstalled, isIOS, promptInstall } = usePWAInstall();
  const { t } = useLanguage();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    const result = await promptInstall();
    if (result === 'manual') {
      setShowGuide(true);
    }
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
                  {t('تثبيت تطبيق جيت بوئتك', 'Install Get Boatk App')}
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
                    'افتح قائمة المتصفح (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» لتشغيل جيت بوئتك كتطبيق كامل بدون نت للمنيو.',
                    'Open your browser menu (⋮) and choose "Install App" or "Add to Home Screen" to use Get Boatk like a native app with offline menu access.'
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
