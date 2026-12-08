import { AppLang } from '../i18n/LanguageContext';
import { WorkingHoursConfig } from '../types';

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatTimeArabic(hhmm: string, lang: AppLang = 'ar'): string {
  const [hRaw, mRaw] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return hhmm;
  const period = hRaw >= 12 ? (lang === 'en' ? 'PM' : hRaw >= 17 ? 'مساءً' : 'ظهراً') : lang === 'en' ? 'AM' : 'صباحاً';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  const minPart = mRaw > 0 ? `:${String(mRaw).padStart(2, '0')}` : '';
  return `${h12}${minPart} ${period}`;
}

export function isRestaurantOpenNow(
  config: WorkingHoursConfig,
  now: Date = new Date()
): { isOpen: boolean; isDayOff: boolean; openTimeFormattedAr: string; openTimeFormattedEn: string } {
  const openTimeFormattedAr = formatTimeArabic(config.openTime, 'ar');
  const openTimeFormattedEn = formatTimeArabic(config.openTime, 'en');

  const day = now.getDay(); // 0=Sun..6=Sat
  const curMins = now.getHours() * 60 + now.getMinutes();
  const openMins = toMinutes(config.openTime);
  const closeMins = toMinutes(config.closeTime);

  // If overnight schedule (e.g. 12:00 to 03:00), check previous day's late-night window too
  if (closeMins <= openMins) {
    const prevDay = (day + 6) % 7;
    if (curMins < closeMins) {
      const prevWasOff = config.daysOff.includes(prevDay);
      return {
        isOpen: !prevWasOff,
        isDayOff: prevWasOff,
        openTimeFormattedAr,
        openTimeFormattedEn,
      };
    }
    const todayOff = config.daysOff.includes(day);
    return {
      isOpen: !todayOff && curMins >= openMins,
      isDayOff: todayOff,
      openTimeFormattedAr,
      openTimeFormattedEn,
    };
  }

  const todayOff = config.daysOff.includes(day);
  return {
    isOpen: !todayOff && curMins >= openMins && curMins < closeMins,
    isDayOff: todayOff,
    openTimeFormattedAr,
    openTimeFormattedEn,
  };
}

export function getPreOrderTimeOptions(config: WorkingHoursConfig, lang: AppLang = 'ar'): string[] {
  const openMins = toMinutes(config.openTime);
  const slots: string[] = [];
  for (let offset = 0; offset <= 360; offset += 60) {
    const mins = (openMins + offset) % (24 * 60);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    slots.push(formatTimeArabic(hhmm, lang));
  }
  return slots;
}
