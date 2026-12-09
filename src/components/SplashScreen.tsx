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
  const siteName =
    lang === 'en'
      ? restaurantSettings.heroTitleEn || BRAND.englishName
      : restaurantSettings.heroTitleAr || BRAND.name;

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
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0D0C0B] text-[#FAF6EE] transition-opacity duration-400 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-label={t(`شاشة تحميل ${siteName}`, `${siteName} loading screen`)}
    >
      <div className="relative flex flex-col items-center justify-center px-6">
        <div className="relative flex h-44 w-44 items-center justify-center sm:h-52 sm:w-52">
          <div className="animate-gold-spin absolute inset-0 rounded-full border-2 border-[#D4A43A]/20 border-t-[#D4A43A] border-r-[#D4A43A]/60" />
          <div className="animate-gold-pulse absolute inset-3 rounded-full border border-[#D4A43A]/35" />
          <div className="relative h-36 w-36 overflow-hidden rounded-full border border-[#D4A43A]/40 bg-[#0D0C0B] shadow-2xl sm:h-44 sm:w-44">
            {!logoError ? (
              <img
                src={siteLogo}
                alt={siteName}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-[#141210] text-center">
                <span className="font-display text-2xl text-[#D4A43A]">
                  {siteName}
                </span>
                <span className="text-xs text-[#FAF6EE]/70">
                  {t(`منذ ${BRAND.since}`, `Since ${BRAND.since}`)}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-7 text-center">
          <h1 className="font-display text-3xl tracking-wide text-[#D4A43A] sm:text-4xl">
            {siteName}
          </h1>
          <p className="mt-1.5 text-xs font-semibold text-[#FAF6EE]/70 sm:text-sm">
            {t(
              `الطعم الدمشقي الفاخر منذ ${BRAND.since}`,
              `Authentic Damascene Taste Since ${BRAND.since}`
            )}
          </p>
        </div>

        <div className="mt-6 h-1 w-44 overflow-hidden rounded-full bg-[#FAF6EE]/10">
          <div className="animate-shimmer h-full w-1/2 rounded-full bg-gradient-to-l from-[#D4A43A] via-[#F2CF78] to-[#D4A43A]" />
        </div>
      </div>
    </div>
  );
}
