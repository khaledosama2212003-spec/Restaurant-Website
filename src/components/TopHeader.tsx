import {
  ClipboardList,
  Home,
  LogIn,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { BRAND, BRAND_LOGO, getWhatsAppUrl } from '../data/restaurant';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';

interface TopHeaderProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onOpenAuth: () => void;
}

export default function TopHeader({ activePage, onNavigate, onOpenAuth }: TopHeaderProps) {
  const { currentUser, cartCount } = useStore();

  const isStaff = currentUser?.role === 'cashier' || currentUser?.role === 'admin';
  const isAdmin = currentUser?.role === 'admin';

  const desktopLinks: { id: AppPage; label: string }[] = [
    { id: 'home', label: 'الرئيسية' },
    { id: 'menu', label: 'المنيو' },
    { id: 'branches', label: 'الفروع' },
    { id: 'orders', label: 'طلباتي' },
    { id: 'account', label: 'حسابي' },
  ];

  return (
    <>
      {/* Gold Hotline Bar */}
      <div className="no-print bg-[#D4A43A] text-[#0D0C0B]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-1.5 text-xs font-bold sm:px-6">
          <div className="flex items-center gap-3 overflow-hidden">
            <a
              href={`tel:${BRAND.hotline}`}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0D0C0B] px-2.5 py-1 text-[#D4A43A] transition hover:bg-[#1E1A16]"
            >
              <Phone className="h-3.5 w-3.5" />
              <span className="font-mono-num">الخط الساخن {BRAND.hotline}</span>
            </a>
            <span className="hidden truncate sm:inline">
              ٤ فروع · توصيل سريع لجميع المناطق · منذ {BRAND.since}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('qr')}
              className="inline-flex items-center gap-1 whitespace-nowrap hover:underline"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>كود المنيو</span>
            </button>
            <a
              href={getWhatsAppUrl('مرحباً مطعم جيت بوئتك، أريد الاستفسار عن الطلب')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 whitespace-nowrap hover:underline"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">واتساب</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Black Header */}
      <header className="no-print sticky top-0 z-40 border-b border-[#D4A43A]/20 bg-[#0D0C0B]/95 text-[#FAF6EE] backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
          {/* Zone 1: Brand Logo + Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A43A] rounded-lg"
          >
            <img
              src={BRAND_LOGO}
              alt={BRAND.name}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full border border-[#D4A43A]/50 object-cover"
            />
            <span className="font-display text-2xl leading-none text-[#D4A43A]">{BRAND.shortName}</span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden items-center gap-5 md:flex">
            {desktopLinks.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`whitespace-nowrap shrink-0 text-sm font-bold transition-colors pb-1 border-b-2 ${
                    active
                      ? 'border-[#D4A43A] text-[#D4A43A]'
                      : 'border-transparent text-[#FAF6EE]/80 hover:text-[#D4A43A]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            {isStaff && (
              <button
                type="button"
                onClick={() => onNavigate('cashier')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-sm font-bold transition-colors pb-1 border-b-2 ${
                  activePage === 'cashier'
                    ? 'border-[#D4A43A] text-[#D4A43A]'
                    : 'border-transparent text-[#FAF6EE]/80 hover:text-[#D4A43A]'
                }`}
              >
                <Store className="h-3.5 w-3.5" />
                <span>الكاشير</span>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-sm font-bold transition-colors pb-1 border-b-2 ${
                  activePage === 'admin'
                    ? 'border-[#D4A43A] text-[#D4A43A]'
                    : 'border-transparent text-[#FAF6EE]/80 hover:text-[#D4A43A]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>الإدارة</span>
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Action (Cart + Sign In/Profile) */}
          <div className="flex shrink-0 items-center gap-2.5">
            {currentUser ? (
              <button
                type="button"
                onClick={() => onNavigate('account')}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D4A43A]/35 bg-[#171513] px-3 text-xs font-bold text-[#FAF6EE] transition hover:border-[#D4A43A]"
                title={currentUser.email}
              >
                <User className="h-4 w-4 text-[#D4A43A]" />
                <span className="max-w-[90px] truncate">{currentUser.name}</span>
                {currentUser.loyaltyPoints > 0 && (
                  <span className="font-mono-num text-[#D4A43A]">
                    · {currentUser.loyaltyPoints} ن
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D4A43A]/40 bg-[#171513] px-3 text-xs font-bold text-[#D4A43A] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
              >
                <LogIn className="h-4 w-4" />
                <span>دخول</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className="relative inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-[#D4A43A] px-3.5 text-xs font-extrabold text-[#0D0C0B] transition hover:bg-[#E5B84B]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>السلة</span>
              {cartCount > 0 && (
                <span className="font-mono-num inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0D0C0B] px-1.5 text-[11px] font-bold text-[#D4A43A]">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Secondary Quick Staff Bar if signed in as staff */}
        {isStaff && (
          <div className="flex items-center justify-center gap-3 border-t border-[#D4A43A]/15 bg-[#141210] px-4 py-1.5 md:hidden">
            <button
              type="button"
              onClick={() => onNavigate('cashier')}
              className={`inline-flex items-center gap-1 text-xs font-bold ${
                activePage === 'cashier' ? 'text-[#D4A43A]' : 'text-[#FAF6EE]/75'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              <span>لوحة الكاشير</span>
            </button>
            {isAdmin && (
              <>
                <span className="text-[#FAF6EE]/25">|</span>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className={`inline-flex items-center gap-1 text-xs font-bold ${
                    activePage === 'admin' ? 'text-[#D4A43A]' : 'text-[#FAF6EE]/75'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>لوحة الإدارة</span>
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="التنقل السريع"
        className="no-print fixed bottom-0 inset-x-0 z-40 border-t border-[#D4A43A]/25 bg-[#0D0C0B]/95 text-[#FAF6EE] backdrop-blur md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {[
            { id: 'home' as AppPage, label: 'الرئيسية', icon: Home },
            { id: 'menu' as AppPage, label: 'المنيو', icon: UtensilsCrossed },
            { id: 'branches' as AppPage, label: 'الفروع', icon: MapPin },
            { id: 'cart' as AppPage, label: 'السلة', icon: ShoppingBag, badge: cartCount },
            { id: 'orders' as AppPage, label: 'طلباتي', icon: ClipboardList },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-bold transition ${
                  active ? 'text-[#D4A43A]' : 'text-[#FAF6EE]/70 hover:text-[#FAF6EE]'
                }`}
              >
                <div className="relative">
                  <Icon className="h-4.5 w-4.5" />
                  {tab.badge && tab.badge > 0 ? (
                    <span className="font-mono-num absolute -top-1.5 -left-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D4A43A] px-1 text-[10px] font-extrabold text-[#0D0C0B]">
                      {tab.badge}
                    </span>
                  ) : null}
                </div>
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
