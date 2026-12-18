import {
  CalendarClock,
  Clock,
  Globe,
  Home,
  LogIn,
  MessageCircle,
  Moon,
  Phone,
  QrCode,
  ShoppingBag,
  Sun,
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
    savedCustomerProfile,
    cartCount,
    branches,
    restaurantSettings,
    loyaltySettings,
    openStatus,
    colorMode,
    toggleColorMode,
    getLoyaltyCardForPhone,
  } = useStore();
  const { lang, toggleLang, t } = useLanguage();

  const hotline = restaurantSettings.hotline || BRAND.hotline;
  const extraHotlines = restaurantSettings.extraHotlines || [];
  const activePhone = currentUser?.phone || savedCustomerProfile?.phone || '';
  const card = activePhone ? getLoyaltyCardForPhone(activePhone) : null;
  const hasLoyaltyTarget =
    Boolean(loyaltySettings.is_active) &&
    typeof loyaltySettings.orders_needed === 'number' &&
    loyaltySettings.orders_needed > 0;
  const needed = hasLoyaltyTarget ? Math.max(1, loyaltySettings.orders_needed || 5) : 0;
  void openStatus;

  const isStaff = Boolean(
    currentUser &&
      (currentUser.role === 'owner' ||
        currentUser.role === 'admin' ||
        currentUser.role === 'cashier' ||
        currentUser.role === 'hall_cashier' ||
        currentUser.role === 'delivery_cashier' ||
        currentUser.role === 'delivery')
  );
  const isCustomer = !isStaff;

  const getStaffLandingPage = (): AppPage => {
    if (!currentUser) return 'account';
    if (currentUser.role === 'admin' || currentUser.role === 'owner') return 'admin';
    if (currentUser.role === 'hall_cashier') return 'hall-cashier';
    if (currentUser.role === 'delivery_cashier') return 'delivery-cashier';
    if (currentUser.role === 'cashier' || currentUser.role === 'delivery') return 'cashier';
    return 'account';
  };

  const desktopLinks: { id: AppPage; label: string }[] = [
    { id: 'home', label: t('الرئيسية', 'Home') },
    { id: 'menu', label: t('المنيو', 'Menu') },
    { id: 'order-online', label: t('اطلب أونلاين', 'Order Online') },
    { id: 'track', label: t('تتبع طلبك', 'Track') },
    { id: 'reserve', label: t('احجز طاولتك', 'Reserve') },
    { id: 'review', label: t('قيّمنا', 'Review') },
    { id: 'branches', label: t('الفروع', 'Branches') },
    { id: 'orders', label: t('طلباتي', 'My Orders') },
    { id: 'account', label: t('حسابي', 'Account') },
  ];

  return (
    <>
      {/* Mobile Header (<= 768px): 2 compact wrapped rows */}
      <header className="no-print sticky top-0 z-40 w-full border-b border-[#D4A43A]/20 bg-[#0D0C0B]/95 text-[#FAF6EE] backdrop-blur md:hidden">
        {/* Row 1: Logo + Cart button */}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A43A]"
          >
            <img
              src={restaurantSettings.logoUrl || BRAND_LOGO}
              alt={
                lang === 'en'
                  ? restaurantSettings.heroTitleEn || BRAND.englishName
                  : restaurantSettings.heroTitleAr || BRAND.name
              }
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-full border border-[#D4A43A]/50 object-cover"
            />
            <span className="font-display truncate text-lg leading-none text-[#D4A43A]">
              {lang === 'en'
                ? restaurantSettings.heroTitleEn || BRAND.englishName
                : restaurantSettings.heroTitleAr || BRAND.shortName}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {currentUser ? (
              <button
                type="button"
                onClick={() => onNavigate(getStaffLandingPage())}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D4A43A]/35 bg-[#171513] px-2 text-[11px] font-bold text-[#FAF6EE]"
                title={t(`مسجل دخول بـ: ${currentUser.email}`, `Signed in as: ${currentUser.email}`)}
              >
                <User className="h-3.5 w-3.5 shrink-0 text-[#D4A43A]" />
                <span className="max-w-[78px] truncate">{currentUser.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D4A43A]/40 bg-[#171513] px-2 text-[11px] font-bold text-[#D4A43A]"
                aria-label={t('تسجيل الدخول', 'Sign In')}
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{t('دخول', 'Sign In')}</span>
              </button>
            )}

            {isCustomer && (
              <button
                type="button"
                onClick={() => onNavigate('cart')}
                className="relative inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D4A43A] px-3 text-xs font-extrabold text-[#0D0C0B]"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{t('السلة', 'Cart')}</span>
                {cartCount > 0 && (
                  <span className="font-mono-num inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0D0C0B] px-1 text-[10px] font-bold text-[#D4A43A]">
                    {cartCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Hotline + Language button + Install App button */}
        <div className="flex w-full flex-wrap items-center justify-between gap-1.5 bg-[#D4A43A] px-3 py-1.5 text-[11px] font-bold text-[#0D0C0B]">
          <div className="flex flex-wrap items-center gap-1.5">
            {restaurantSettings.showHotline !== false && (
              <a
                href={`tel:${hotline}`}
                className="inline-flex items-center gap-1 rounded-md bg-[#0D0C0B] px-2 py-1 text-[11px] font-extrabold text-[#D4A43A]"
              >
                <Phone className="h-3 w-3 shrink-0" />
                <span className="font-mono-num">{hotline}</span>
              </a>
            )}
            <PWAInstallButton variant="mobile" />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 rounded-md border border-[#0D0C0B]/25 bg-[#0D0C0B] px-2.5 py-1 text-[11px] font-black text-[#D4A43A]"
              aria-label="Switch Language"
            >
              <Globe className="h-3 w-3 text-[#D4A43A]" />
              <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
            </button>

            <button
              type="button"
              onClick={toggleColorMode}
              className="no-theme-override inline-flex items-center justify-center rounded-md border border-[#0D0C0B]/25 bg-[#0D0C0B] p-1.5 text-[#D4A43A]"
              aria-label={
                colorMode === 'dark'
                  ? t('التبديل إلى الوضع النهاري', 'Switch to Light Mode')
                  : t('التبديل إلى الوضع الليلي', 'Switch to Dark Mode')
              }
            >
              {colorMode === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-[#D4A43A]" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#D4A43A]" />
              )}
            </button>
          </div>
        </div>

        {currentUser && (
          <div className="border-t border-[#D4A43A]/15 bg-[#171513] px-3 py-1 text-[10px] font-bold text-[#FAF6EE]/80">
            <span className="truncate block">
              {t(`مسجل دخول بـ: ${currentUser.email}`, `Signed in as: ${currentUser.email}`)}
            </span>
          </div>
        )}
      </header>

      {/* Desktop Top Bar + Header (> 768px untouched) */}
      <div className="hidden md:block">
        {/* Gold Top Bar with Hotline, PWA Install Button, Dark/Light Toggle & Language Toggle */}
        <div className="no-print bg-[#D4A43A] text-[#0D0C0B]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs font-bold sm:px-6">
          <div className="flex flex-wrap items-center gap-2 overflow-hidden sm:gap-2.5">
            {restaurantSettings.showHotline !== false && (
              <a
                href={`tel:${hotline}`}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0D0C0B] px-2.5 py-1 text-[#D4A43A] transition hover:bg-[#1E1A16]"
              >
                <Phone className="h-3.5 w-3.5" />
                <span className="font-mono-num">
                  {t(`الخط الساخن: ${hotline}`, `Hotline: ${hotline}`)}
                </span>
              </a>
            )}

            {extraHotlines.slice(0, 2).map((num) => (
              <a
                key={num}
                href={`tel:${num}`}
                className="font-mono-num hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#0D0C0B]/30 bg-[#FAF6EE]/70 px-2 py-0.5 text-[11px] font-extrabold text-[#0D0C0B] hover:bg-[#FAF6EE] sm:inline-flex"
              >
                <Phone className="h-3 w-3" />
                <span>{num}</span>
              </a>
            ))}

            <PWAInstallButton variant="desktop" />

            <span className="hidden truncate lg:inline">
              {t(`${branches.length} فروع · توصيل سريع`, `${branches.length} Branches · Fast Delivery`)}
              {restaurantSettings.showFoundingText !== false && restaurantSettings.foundingText
                ? ` · ${restaurantSettings.foundingText}`
                : ''}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {/* Dark / Light Mode Toggle — fixed colors in both Light & Dark mode */}
            <button
              type="button"
              onClick={toggleColorMode}
              className="no-theme-override inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#0D0C0B]/25 bg-[#0D0C0B] px-2.5 py-1 text-[11px] font-black text-[#D4A43A] transition hover:bg-[#1E1A16]"
              aria-label={
                colorMode === 'dark'
                  ? t('التبديل إلى الوضع النهاري', 'Switch to Light Mode')
                  : t('التبديل إلى الوضع الليلي', 'Switch to Dark Mode')
              }
              title={
                colorMode === 'dark'
                  ? t('الوضع النهاري', 'Light Mode')
                  : t('الوضع الليلي', 'Dark Mode')
              }
            >
              {colorMode === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-[#D4A43A]" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#D4A43A]" />
              )}
              <span className="hidden sm:inline">
                {colorMode === 'dark' ? t('نهاري', 'Light') : t('ليلي', 'Dark')}
              </span>
            </button>

            {/* Single-Toggle Language Switcher */}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#0D0C0B]/25 bg-[#0D0C0B] px-3 py-1 text-[11px] font-black text-[#D4A43A] transition hover:bg-[#1E1A16]"
              aria-label="Switch Language"
            >
              <Globe className="h-3.5 w-3.5 text-[#D4A43A]" />
              <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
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
                  `مرحباً ${restaurantSettings.heroTitleAr || BRAND.name}، أريد الاستفسار عن الطلب`,
                  `Hello ${restaurantSettings.heroTitleEn || BRAND.englishName}, I would like to inquire about an order`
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

      {/* Main Public Customer Header (ZERO staff/cashier/admin links or bars) */}
      <header className="no-print sticky top-0 z-40 border-b border-[#D4A43A]/20 bg-[#0D0C0B]/95 text-[#FAF6EE] backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:gap-6 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A43A]"
          >
            <img
              src={restaurantSettings.logoUrl || BRAND_LOGO}
              alt={
                lang === 'en'
                  ? restaurantSettings.heroTitleEn || BRAND.englishName
                  : restaurantSettings.heroTitleAr || BRAND.name
              }
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full border border-[#D4A43A]/50 object-cover"
            />
            <span className="font-display text-2xl leading-none text-[#D4A43A]">
              {lang === 'en'
                ? restaurantSettings.heroTitleEn || BRAND.englishName
                : restaurantSettings.heroTitleAr || BRAND.shortName}
            </span>
          </button>

          <nav className="hidden items-center gap-3 lg:flex xl:gap-4">
            {desktopLinks.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`shrink-0 whitespace-nowrap border-b-2 pb-1 text-xs font-bold transition-colors xl:text-sm ${
                    active
                      ? 'border-[#D4A43A] text-[#D4A43A]'
                      : 'border-transparent text-[#FAF6EE]/80 hover:text-[#D4A43A]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            {currentUser ? (
              <button
                type="button"
                onClick={() => onNavigate(getStaffLandingPage())}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D4A43A]/35 bg-[#171513] px-3 text-xs font-bold text-[#FAF6EE] transition hover:border-[#D4A43A]"
                title={t(`مسجل دخول بـ: ${currentUser.email}`, `Signed in as: ${currentUser.email}`)}
              >
                <User className="h-4 w-4 shrink-0 text-[#D4A43A]" />
                <div className="flex flex-col items-start leading-tight">
                  <span className="max-w-[120px] truncate">{currentUser.name}</span>
                  <span className="max-w-[140px] truncate text-[9px] font-medium text-[#FAF6EE]/65" dir="ltr">
                    {currentUser.email}
                  </span>
                </div>
                {isCustomer && hasLoyaltyTarget && card && (
                  <span className="font-mono-num text-[#D4A43A]">
                    · {card.is_reward_unlocked ? '🎁' : `${card.stamps_count}/${needed}`}
                  </span>
                )}
              </button>
            ) : savedCustomerProfile?.name ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D4A43A]/35 bg-[#171513] px-3 text-xs font-bold text-[#FAF6EE] transition hover:border-[#D4A43A]"
                >
                  <User className="h-4 w-4 text-[#D4A43A]" />
                  <span className="max-w-[90px] truncate">{savedCustomerProfile.name}</span>
                  {isCustomer && hasLoyaltyTarget && card && (
                    <span className="font-mono-num text-[#D4A43A]">
                      · {card.is_reward_unlocked ? '🎁' : `${card.stamps_count}/${needed}`}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D4A43A]/40 bg-[#171513] px-3 text-xs font-bold text-[#D4A43A] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B] sm:inline-flex"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{t('تسجيل الدخول', 'Sign In')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D4A43A]/40 bg-[#171513] px-3 text-xs font-bold text-[#D4A43A] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
              >
                <LogIn className="h-4 w-4" />
                <span>{t('تسجيل الدخول', 'Sign In')}</span>
              </button>
            )}

            {isCustomer && (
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
            )}
          </div>
          </div>
        </header>
      </div>

      {/* Mobile Bottom Navigation (Fixed, 100% width, flex justify-around, 4 buttons) */}
      <nav
        aria-label={t('التنقل السريع', 'Quick navigation')}
        className="no-print fixed inset-x-0 bottom-0 z-40 w-full border-t border-[#D4A43A]/25 bg-[#0D0C0B]/95 text-[#FAF6EE] backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex w-full max-w-lg items-center justify-around px-1">
          {[
            { id: 'home' as AppPage, label: t('الرئيسية', 'Home'), icon: Home },
            { id: 'menu' as AppPage, label: t('المنيو', 'Menu'), icon: UtensilsCrossed },
            { id: 'reservations' as AppPage, label: t('حجز طاولة', 'Book Table'), icon: CalendarClock },
            isCustomer
              ? { id: 'cart' as AppPage, label: t('السلة', 'Cart'), icon: ShoppingBag, badge: cartCount }
              : {
                  id: getStaffLandingPage(),
                  label:
                    currentUser?.role === 'admin' || currentUser?.role === 'owner'
                      ? t('الإدارة', 'Admin')
                      : currentUser?.role === 'hall_cashier'
                      ? t('الصالة', 'Hall POS')
                      : currentUser?.role === 'delivery_cashier'
                      ? t('الدليفري', 'Delivery POS')
                      : currentUser?.role === 'cashier'
                      ? t('الكاشير', 'Cashier')
                      : t('حسابي', 'Account'),
                  icon: User,
                },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-bold transition ${
                  active ? 'text-[#D4A43A]' : 'text-[#FAF6EE]/75 hover:text-[#FAF6EE]'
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
                <span className="max-w-full truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
