import { Clock, ExternalLink, MapPin, MessageCircle, Phone, ShoppingBag } from 'lucide-react';
import { BRANCHES, BRAND, getWhatsAppUrl } from '../data/restaurant';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';

interface BranchesPageProps {
  onNavigate: (page: AppPage) => void;
}

export default function BranchesPage({ onNavigate }: BranchesPageProps) {
  const { setPreselectedBranchId } = useStore();

  const handleOrderFromBranch = (branchId: string) => {
    setPreselectedBranchId(branchId);
    onNavigate('menu');
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <p className="text-xs font-bold text-[#9C6F14]">القاهرة والجيزة</p>
        <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">فروع مطعم جيت بوئتك</h1>
        <p className="mt-1 text-sm text-[#12100E]/65">
          اختر الفرع الأقرب إليك لطلب التوصيل السريع أو معرفة الاتجاهات على الخريطة.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {BRANCHES.map((branch) => (
          <div
            key={branch.id}
            className="flex flex-col justify-between rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-[#9C6F14]">{branch.area}</span>
                  <h2 className="mt-0.5 text-lg font-black text-[#12100E]">{branch.name}</h2>
                </div>
                <MapPin className="h-5 w-5 shrink-0 text-[#D4A43A]" />
              </div>

              <div className="mt-3 space-y-1.5 text-xs font-semibold text-[#12100E]/75">
                <p>{branch.address}</p>
                <p className="flex items-center gap-1.5 text-[#12100E]/60">
                  <Clock className="h-3.5 w-3.5 text-[#9C6F14]" />
                  <span>{branch.hours}</span>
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
                <span>اطلب من الفرع</span>
              </button>

              <a
                href={branch.mapsQuery}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3.5 py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
              >
                <span>الاتجاهات</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <a
                href={`tel:${BRAND.hotline}`}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
                title={`اتصال ${BRAND.hotline}`}
              >
                <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
                <span className="font-mono-num">{BRAND.hotline}</span>
              </a>

              <a
                href={getWhatsAppUrl(`مرحباً، استفسار عن ${branch.name}`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] p-2.5 text-[#12100E] hover:border-[#D4A43A]"
                aria-label="واتساب"
              >
                <MessageCircle className="h-4 w-4 text-[#9C6F14]" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
