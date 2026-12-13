import { useEffect, useState } from 'react';
import { BRAND, BRAND_LOGO } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';

interface SplashScreenProps {
  onComplete: () => void;
}

export default function SplashScreen({ onComplete }: SplashScreenProps) {
  const { restaurantSettings } = useStore();
  const { lang, t } = useLanguage();
  const [fading, setFading] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const siteLogo = restaurantSettings.logoUrl || BRAND_LOGO;
  const titleAr = restaurantSettings.heroTitleAr || BRAND.name;
  const titleEn = restaurantSettings.heroTitleEn || BRAND.englishName;
  const splashSub =
    lang === 'en'
      ? restaurantSettings.splashSubtitleEn || `Authentic Taste`
      : restaurantSettings.splashSubtitleAr || 'الطعم الدمشقي الفاخر';
  const showFounding = restaurantSettings.showFoundingText !== false;
  const foundingText = restaurantSettings.foundingText || `منذ ${BRAND.since}`;

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 1250);
    const doneTimer = window.setTimeout(() => onComplete(), 1650);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#0D0C0B] px-6 text-[#FAF6EE] transition-opacity duration-400 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-label={t(`شاشة تحميل ${titleAr}`, `${titleEn} loading screen`)}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,164,58,0.16)_0%,rgba(13,12,11,0)_65%)]"
      />
      <div className="relative flex w-full max-w-sm flex-col items-center justify-center text-center">
        <div className="relative flex h-[212px] w-[212px] items-center justify-center">
          <div className="animate-gold-spin absolute inset-0 rounded-full border-2 border-[#D4A43A]/20 border-t-[#D4A43A] border-r-[#D4A43A]/60" />
          <div className="animate-gold-pulse absolute inset-2.5 rounded-full border border-[#D4A43A]/35" />
          <div className="relative h-[180px] w-[180px] overflow-hidden rounded-full border-2 border-[#D4A43A]/55 bg-[#0D0C0B] shadow-2xl">
            {!logoError ? (
              <img
                src={siteLogo}
                alt={titleAr}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-[#141210] px-3 text-center">
                <span className="font-display text-2xl text-[#D4A43A]">{titleAr}</span>
                {showFounding && (
                  <span className="mt-1 text-xs text-[#FAF6EE]/70">{foundingText}</span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 text-center">
          <h1 className="font-display text-3xl tracking-wide text-[#D4A43A] sm:text-4xl">
            {titleAr}
          </h1>
          <p dir="ltr" className="mt-1 text-sm font-black tracking-wide text-[#FAF6EE]/90 sm:text-base">
            {titleEn}
          </p>
          <p className="mt-1.5 text-xs font-semibold text-[#FAF6EE]/75 sm:text-sm">
            {splashSub}
            {showFounding && foundingText ? ` · ${foundingText}` : ''}
          </p>
        </div>

        <div className="mt-4 h-1 w-44 overflow-hidden rounded-full bg-[#FAF6EE]/15">
          <div className="animate-shimmer h-full w-1/2 rounded-full bg-gradient-to-l from-[#D4A43A] via-[#F2CF78] to-[#D4A43A]" />
        </div>
      </div>
    </div>
  );
}
