import {
  ClipboardList,
  Globe,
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
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';
import PWAInstallButton from './PWAInstallButton';

interface TopHeaderProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onOpenAuth: () => void;
}

export default function TopHeader({ activePage, onNavigate, onOpenAuth }: TopHeaderProps) {
  const {
    currentUser,
    cartCount,
    branches,
    restaurantSettings,
    loyaltySettings,
    getLoyaltyCardForPhone,
  } = useStore();
  const { lang, toggleLang, t } = useLanguage();

  const isStaff = currentUser?.role === 'cashier' || currentUser?.role === 'admin';
  const isAdmin = currentUser?.role === 'admin';

  const card = currentUser?.phone ? getLoyaltyCardForPhone(currentUser.phone) : null;
  const needed = Math.max(1, loyaltySettings.orders_needed || 5);

  const desktopLinks: { id: AppPage; label: string }[] = [
    { id: 'home', label: t('الرئيسية', 'Home') },
    { id: 'menu', label: t('المنيو', 'Menu') },
    { id: 'branches', label: t('الفروع', 'Branches') },
    { id: 'orders', label: t('طلباتي', 'My Orders') },
    { id: 'account', label: t('حسابي', 'Account') },
  ];

  return (
    <>
      {/* Gold Top Bar with Hotline, PWA Install Button & Language Toggle */}
      <div className="no-print bg-[#D4A43A] text-[#0D0C0B]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs font-bold sm:px-6">
          <div className="flex items-center gap-2 overflow-hidden sm:gap-3">
            <a
              href={`tel:${BRAND.hotline}`}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0D0C0B] px-2.5 py-1 text-[#D4A43A] transition hover:bg-[#1E1A16]"
            >
              <Phone className="h-3.5 w-3.5" />
              <span className="font-mono-num">
                {t(`الخط الساخن ${BRAND.hotline}`, `Hotline ${BRAND.hotline}`)}
              </span>
            </a>

            {/* Always-visible Install App Button at top */}
            <PWAInstallButton />

            <span className="hidden truncate lg:inline">
              {t(
                `${branches.length} فروع · توصيل سريع لجميع المناطق · منذ ${BRAND.since}`,
                `${branches.length} Branches · Fast Delivery · Since ${BRAND.since}`
              )}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            {/* Bilingual Language Switcher EN | عربي */}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#0D0C0B]/30 bg-[#FAF6EE]/75 px-2.5 py-1 text-[11px] font-black text-[#0D0C0B] transition hover:bg-[#FAF6EE]"
              aria-label="Switch Language"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'EN | عربي' : 'عربي | EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('qr')}
              className="inline-flex items-center gap-1 whitespace-nowrap hover:underline"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('كود المنيو', 'Menu QR')}</span>
            </button>

            <a
              href={getWhatsAppUrl(
                t(
                  'مرحباً مطعم جيت بوئتك، أريد الاستفسار عن الطلب',
                  'Hello Get Boatk, I would like to inquire about an order'
                ),
                restaurantSettings.whatsappNumber
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 whitespace-nowrap hover:underline"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('واتساب', 'WhatsApp')}</span>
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
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A43A]"
          >
            <img
              src={BRAND_LOGO}
              alt={t(BRAND.name, BRAND.englishName)}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full border border-[#D4A43A]/50 object-cover"
            />
            <span className="font-display text-2xl leading-none text-[#D4A43A]">
              {t(BRAND.shortName, BRAND.englishName)}
            </span>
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
                  className={`shrink-0 whitespace-nowrap border-b-2 pb-1 text-sm font-bold transition-colors ${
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
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 pb-1 text-sm font-bold transition-colors ${
                  activePage === 'cashier'
                    ? 'border-[#D4A43A] text-[#D4A43A]'
                    : 'border-transparent text-[#FAF6EE]/80 hover:text-[#D4A43A]'
                }`}
              >
                <Store className="h-3.5 w-3.5" />
                <span>{t('الكاشير', 'Cashier')}</span>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 pb-1 text-sm font-bold transition-colors ${
                  activePage === 'admin'
                    ? 'border-[#D4A43A] text-[#D4A43A]'
                    : 'border-transparent text-[#FAF6EE]/80 hover:text-[#D4A43A]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{t('الإدارة', 'Admin')}</span>
              </button>
            )}
          </nav>

          {/* Zone 3: Cart + Profile / Sign In */}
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
                {loyaltySettings.is_active && card && (
                  <span className="font-mono-num text-[#D4A43A]">
                    · {card.is_reward_unlocked ? '🎁' : `${card.stamps_count}/${needed}`}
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
                <span>{t('دخول', 'Sign In')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className="relative inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-[#D4A43A] px-3.5 text-xs font-extrabold text-[#0D0C0B] transition hover:bg-[#E5B84B]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>{t('السلة', 'Cart')}</span>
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
              <span>{t('لوحة الكاشير', 'Cashier Panel')}</span>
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
                  <span>{t('لوحة الإدارة', 'Admin Panel')}</span>
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label={t('التنقل السريع', 'Quick navigation')}
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-[#D4A43A]/25 bg-[#0D0C0B]/95 text-[#FAF6EE] backdrop-blur md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {[
            { id: 'home' as AppPage, label: t('الرئيسية', 'Home'), icon: Home },
            { id: 'menu' as AppPage, label: t('المنيو', 'Menu'), icon: UtensilsCrossed },
            { id: 'branches' as AppPage, label: t('الفروع', 'Branches'), icon: MapPin },
            { id: 'cart' as AppPage, label: t('السلة', 'Cart'), icon: ShoppingBag, badge: cartCount },
            { id: 'orders' as AppPage, label: t('طلباتي', 'Orders'), icon: ClipboardList },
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
