import {
  CalendarClock,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
} from 'lucide-react';
import { SocialIconsRow } from '../components/SocialIconsRow';
import { BRAND, getWhatsAppUrl } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';

interface BranchesPageProps {
  onNavigate: (page: AppPage) => void;
}

export default function BranchesPage({ onNavigate }: BranchesPageProps) {
  const { branches, restaurantSettings, setPreselectedBranchId } = useStore();
  const { lang, t } = useLanguage();

  const hotline = restaurantSettings.hotline || BRAND.hotline;

  const handleOrderFromBranch = (branchId: string) => {
    setPreselectedBranchId(branchId);
    onNavigate('menu');
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <p className="text-xs font-bold text-[#9C6F14]">
          {t('القاهرة والجيزة', 'Cairo & Giza')}
        </p>
        <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">
          {t('فروع مطعم النمر', 'Al-Nimr Restaurant Branches')}
        </h1>
        <p className="mt-1 text-sm text-[#12100E]/65">
          {t(
            'اختر الفرع الأقرب إليك لطلب التوصيل السريع أو حجز طاولة أو معرفة موقعه على الخريطة.',
            'Select the nearest branch for fast delivery, table reservations, or map directions.'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {branches.map((branch) => {
          const bName = lang === 'en' ? branch.nameEn || branch.name : branch.name;
          const bArea = lang === 'en' ? branch.areaEn || branch.area : branch.area;
          const bAddress = lang === 'en' ? branch.addressEn || branch.address : branch.address;
          const bHours = lang === 'en' ? branch.hoursEn || branch.hours : branch.hours;

          return (
            <div
              key={branch.id}
              className="flex flex-col justify-between rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[#9C6F14]">{bArea}</span>
                    <h2 className="mt-0.5 text-lg font-black text-[#12100E]">{bName}</h2>
                  </div>
                  <MapPin className="h-5 w-5 shrink-0 text-[#D4A43A]" />
                </div>

                <div className="mt-3 space-y-2 text-xs font-semibold text-[#12100E]/75">
                  <p>{bAddress}</p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    {branch.phone && (
                      <a
                        href={`tel:${branch.phone}`}
                        className="font-mono-num font-bold text-[#12100E] flex items-center gap-1 hover:text-[#D4A43A]"
                      >
                        <Phone className="h-3 w-3 text-[#D4A43A]" />
                        <span>{branch.phone}</span>
                      </a>
                    )}
                    {branch.landline && (
                      <span className="font-mono-num font-bold text-[#12100E]/65 flex items-center gap-1">
                        <span>☎️ {branch.landline}</span>
                      </span>
                    )}
                    <span className="flex items-center gap-1 text-[#12100E]/60">
                      <Clock className="h-3.5 w-3.5 text-[#9C6F14]" />
                      <span>{bHours}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#12100E]/8 pt-4">
                <button
                  type="button"
                  onClick={() => handleOrderFromBranch(branch.id)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2.5 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>{t('اطلب من الفرع ده', 'Order from Branch')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('reservations')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4A43A]/45 bg-[#D4A43A]/12 px-3.5 py-2.5 text-xs font-extrabold text-[#12100E] hover:bg-[#D4A43A]/25"
                >
                  <CalendarClock className="h-3.5 w-3.5 text-[#9C6F14]" />
                  <span>{t('احجز طاولة', 'Book Table')}</span>
                </button>

                {branch.branch_maps_link && (
                  <a
                    href={branch.branch_maps_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4A43A]/40 bg-[#FAF6EE] px-3.5 py-2.5 text-xs font-extrabold text-[#9C6F14] hover:bg-[#D4A43A] hover:text-[#0D0C0B] transition"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#D4A43A]" />
                    <span>{t('افتح في جوجل مابس', 'Open in Google Maps')}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}

                <a
                  href={`tel:${hotline}`}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
                  title={`${t('اتصال', 'Call')} ${hotline}`}
                >
                  <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
                  <span className="font-mono-num">{hotline}</span>
                </a>

                <a
                  href={getWhatsAppUrl(
                    t(`مرحباً، استفسار عن ${branch.name}`, `Hello, inquiry about ${bName}`),
                    restaurantSettings.whatsappNumber
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] p-2.5 text-[#12100E] hover:border-[#D4A43A]"
                  aria-label={t('واتساب', 'WhatsApp')}
                >
                  <MessageCircle className="h-4 w-4 text-[#9C6F14]" />
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Contact & Toggleable Social Icons */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h2 className="text-base font-black text-[#12100E]">
          {t('تواصل معنا — التواصل الاجتماعي', 'Contact Us & Social Media')}
        </h2>
        <div className="flex flex-wrap items-center gap-2.5">
          {restaurantSettings.showHotline !== false && (
            <a
              href={`tel:${hotline}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A]"
            >
              <Phone className="h-3.5 w-3.5" />
              <span className="font-mono-num">{hotline}</span>
            </a>
          )}
          <a
            href={getWhatsAppUrl(
              t('مرحباً، أرغب في التواصل', 'Hello, I would like to connect'),
              restaurantSettings.whatsappNumber
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3.5 py-2 text-xs font-extrabold text-[#12100E]"
          >
            <MessageCircle className="h-4 w-4 text-[#25D366]" />
            <span>{t('واتساب', 'WhatsApp')}</span>
          </a>
          <SocialIconsRow social={restaurantSettings.socialLinks} />
        </div>
      </div>
    </div>
  );
}
