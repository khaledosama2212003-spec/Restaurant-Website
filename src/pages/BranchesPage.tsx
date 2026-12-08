import { Clock, ExternalLink, MapPin, MessageCircle, Phone, ShoppingBag } from 'lucide-react';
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
          {t('فروع مطعم جيت بوئتك', 'Get Boatk Branches')}
        </h1>
        <p className="mt-1 text-sm text-[#12100E]/65">
          {t(
            'اختر الفرع الأقرب إليك لطلب التوصيل السريع أو معرفة موقعه على الخريطة.',
            'Select the nearest branch for fast delivery or view its location on the map.'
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

                <div className="mt-3 space-y-1.5 text-xs font-semibold text-[#12100E]/75">
                  <p>{bAddress}</p>
                  <p className="flex items-center gap-1.5 text-[#12100E]/60">
                    <Clock className="h-3.5 w-3.5 text-[#9C6F14]" />
                    <span>{bHours}</span>
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#12100E]/8 pt-4">
                <button
                  type="button"
                  onClick={() => handleOrderFromBranch(branch.id)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2.5 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>{t('اطلب من الفرع ده', 'Order from This Branch')}</span>
                </button>

                {/* Only show map button if branch_maps_link exists; otherwise written address only */}
                {branch.branch_maps_link && (
                  <a
                    href={branch.branch_maps_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3.5 py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
                  >
                    <span>{t('موقع الفرع على الخريطة', 'Branch on Map')}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}

                <a
                  href={`tel:${BRAND.hotline}`}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
                  title={`${t('اتصال', 'Call')} ${BRAND.hotline}`}
                >
                  <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
                  <span className="font-mono-num">{BRAND.hotline}</span>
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
    </div>
  );
}
