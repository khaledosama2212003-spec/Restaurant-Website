import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  QrCode,
  Star,
  Truck,
} from 'lucide-react';
import {
  BRAND,
  CATEGORY_IMAGES,
  formatEgp,
  getWhatsAppUrl,
  HERO_IMAGE,
} from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { getItemDiscountInfo } from '../services/paymentController';
import { useStore } from '../store/useStore';
import { AppPage, CategoryId, MenuItem } from '../types';

interface HomePageProps {
  onNavigate: (page: AppPage, categoryFilter?: CategoryId | 'all') => void;
  onSelectProduct: (product: MenuItem) => void;
  onOpenAuth: () => void;
}

export default function HomePage({
  onNavigate,
  onSelectProduct,
  onOpenAuth,
}: HomePageProps) {
  const {
    categories,
    menuItems,
    bestSellerItems,
    branches,
    coupons,
    reviews,
    currentUser,
    loyaltySettings,
    restaurantSettings,
    openStatus,
    addCustomerReview,
    getItemAverageRating,
    setPreselectedBranchId,
  } = useStore();
  const { lang, t } = useLanguage();

  const slides =
    restaurantSettings.heroSlides && restaurantSettings.heroSlides.length > 0
      ? restaurantSettings.heroSlides.slice(0, 10)
      : [{ id: 'fallback', imageUrl: HERO_IMAGE }];

  const [slideIndex, setSlideIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  useEffect(() => {
    if (slideIndex >= slides.length) {
      setSlideIndex(0);
    }
  }, [slides.length, slideIndex]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const [revRating, setRevRating] = useState(5);
  const [revBranchId, setRevBranchId] = useState<string>(branches[0]?.id || 'downtown');
  const [filterReviewBranchId, setFilterReviewBranchId] = useState<string>('all');
  const [revComment, setRevComment] = useState('');
  const [revError, setRevError] = useState('');
  const [revSuccess, setRevSuccess] = useState('');

  const ArrowIcon = lang === 'en' ? ArrowRight : ArrowLeft;
  const hotline = restaurantSettings.hotline || BRAND.hotline;
  const visibleBranchesCount = Math.max(
    1,
    Math.min(branches.length, restaurantSettings.homeBranchesCount || branches.length)
  );
  const showFounding = restaurantSettings.showFoundingText !== false;
  const foundingText = restaurantSettings.foundingText || `منذ ${BRAND.since}`;
  const hasLoyaltyTarget =
    Boolean(loyaltySettings.is_active) &&
    typeof loyaltySettings.orders_needed === 'number' &&
    loyaltySettings.orders_needed > 0;
  void openStatus;

  const sortedCategories = [...categories].sort((a, b) => a.sort - b.sort);
  const filteredReviews =
    filterReviewBranchId === 'all'
      ? reviews
      : reviews.filter((r) => r.branchId === filterReviewBranchId);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRevError('');
    setRevSuccess('');
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    const res = addCustomerReview(revRating, revComment, revBranchId);
    if (!res.ok) {
      setRevError(res.error || t('تعذر إرسال التقييم.', 'Failed to submit review.'));
      return;
    }
    setRevComment('');
    setRevRating(5);
    setRevSuccess(
      t('شكراً لك! تم نشر تقييمك على الموقع بنجاح.', 'Thank you! Your review has been published.')
    );
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null || slides.length <= 1) return;
    const diff = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) {
        setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
      } else {
        setSlideIndex((prev) => (prev + 1) % slides.length);
      }
    }
    setTouchStartX(null);
  };

  const social = restaurantSettings.socialLinks;

  return (
    <div className="space-y-12 pb-8">
      {/* 1. Hero Section with Multi-Image Auto-Slider */}
      <section className="relative mx-auto w-[92%] overflow-hidden rounded-3xl bg-[#0D0C0B] text-[#FAF6EE] shadow-xl md:w-full">
        <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
          <div className="relative z-10 flex flex-col justify-between p-5 text-center sm:p-8 md:text-start lg:col-span-6 lg:p-10">
            <div>
              {showFounding && (
                <p className="text-xs font-bold tracking-wide text-[#D4A43A]">
                  {foundingText} ·{' '}
                  {lang === 'en'
                    ? restaurantSettings.splashSubtitleEn || BRAND.taglineEn
                    : restaurantSettings.splashSubtitleAr || 'ملوك الطعم الأصيل'}
                </p>
              )}
              <h1 className="font-display mt-3 text-3xl leading-tight text-[#FAF6EE] sm:text-5xl lg:text-6xl">
                {lang === 'en'
                  ? restaurantSettings.heroTitleEn || BRAND.englishName
                  : restaurantSettings.heroTitleAr || BRAND.name}
              </h1>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#FAF6EE]/80 sm:text-base md:mx-0">
                {lang === 'en'
                  ? restaurantSettings.heroSubtitleEn || BRAND.taglineEn
                  : restaurantSettings.heroSubtitleAr || BRAND.tagline}
              </p>

              <div className="mt-6 flex flex-col items-stretch gap-3 md:flex-row md:flex-wrap md:items-center">
                <button
                  type="button"
                  onClick={() => onNavigate('menu', 'all')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4A43A] px-6 py-3 text-sm font-extrabold text-[#0D0C0B] transition hover:bg-[#E5B84B] md:w-auto"
                >
                  <span>{t('اطلب الآن من المنيو', 'Order Now from Menu')}</span>
                  <ArrowIcon className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('reservations')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4A43A]/45 bg-[#171513] px-5 py-3 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B] md:w-auto"
                >
                  <CalendarClock className="h-4 w-4" />
                  <span>{t('حجز طاولة', 'Book a Table')}</span>
                </button>

                {!currentUser && (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#FAF6EE]/25 bg-white px-4 py-3 text-xs font-extrabold text-[#0D0C0B] transition hover:bg-[#FAF6EE] md:w-auto"
                  >
                    <span>{t('تسجيل الدخول', 'Sign In')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Trust Stats Strip */}
            <div className="mt-7 grid grid-cols-3 gap-2 border-t border-[#FAF6EE]/12 pt-5 text-center md:mt-8 md:gap-3 md:text-start">
              <div>
                <p className="font-mono-num text-sm font-extrabold text-[#D4A43A] sm:text-xl">
                  {t(`${visibleBranchesCount} فروع`, `${visibleBranchesCount} Branches`)}
                </p>
                <p className="text-[11px] text-[#FAF6EE]/65 sm:text-xs">
                  {t('القاهرة والجيزة', 'Cairo & Giza')}
                </p>
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#D4A43A] sm:text-xl">
                  {t('توصيل سريع', 'Fast Delivery')}
                </p>
                <p className="text-[11px] text-[#FAF6EE]/65 sm:text-xs">
                  {t('تتبع لحظي للطلب', 'Live order tracking')}
                </p>
              </div>
              {restaurantSettings.showHotline !== false && (
                <div>
                  <a href={`tel:${hotline}`} className="block hover:underline">
                    <p className="font-mono-num text-sm font-extrabold text-[#D4A43A] sm:text-xl">
                      {hotline}
                    </p>
                    <p className="text-[11px] text-[#FAF6EE]/65 sm:text-xs">
                      {t('خط ساخن مباشر', 'Direct Hotline')}
                    </p>
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Right Carousel Visual (92% centered on mobile, arrows strictly inside image) */}
          <div
            className="relative mx-auto mb-5 min-h-[220px] w-[92%] select-none overflow-hidden rounded-2xl sm:min-h-[260px] md:mx-0 md:mb-0 md:w-full md:rounded-none lg:col-span-6 lg:min-h-[430px]"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {slides.map((s, idx) => (
              <img
                key={s.id}
                src={s.imageUrl || HERO_IMAGE}
                alt={s.caption || t('شاورما دمشقية فاخرة', 'Damascene Shawarma Feast')}
                referrerPolicy="no-referrer"
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                  idx === slideIndex ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              />
            ))}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0C0B] via-transparent to-transparent lg:bg-gradient-to-l lg:from-transparent lg:via-[#0D0C0B]/20 lg:to-[#0D0C0B]" />

            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length)
                  }
                  className="absolute top-1/2 left-2.5 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#0D0C0B]/75 text-[#FAF6EE] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B] sm:left-3"
                  aria-label="Previous slide"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIndex((prev) => (prev + 1) % slides.length)}
                  className="absolute top-1/2 right-2.5 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#0D0C0B]/75 text-[#FAF6EE] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B] sm:right-3"
                  aria-label="Next slide"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>

                <div className="absolute right-0 bottom-3 left-0 z-20 flex items-center justify-center gap-2">
                  {slides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSlideIndex(idx)}
                      className={`h-2 rounded-full transition-all ${
                        idx === slideIndex ? 'w-6 bg-[#D4A43A]' : 'w-2 bg-[#FAF6EE]/45'
                      }`}
                      aria-label={`Slide ${idx + 1}`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* 2. Dynamic Categories */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-[#9C6F14]">
              {t('أقسام المنيو الدمشقي', 'Damascene Menu Categories')}
            </p>
            <h2 className="mt-1 text-2xl font-black text-[#12100E]">
              {t('اختار مزاجك النهاردة', 'Pick Your Craving Today')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('menu', 'all')}
            className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#9C6F14] hover:underline"
          >
            <span>
              {t(`عرض الـ ${menuItems.length} صنفاً بالكامل`, `View All ${menuItems.length} Menu Items`)}
            </span>
            <ArrowIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {sortedCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('menu', cat.id)}
              className={`group overflow-hidden rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] ${
                lang === 'en' ? 'text-left' : 'text-right'
              } transition hover:-translate-y-0.5 hover:border-[#D4A43A]`}
            >
              <div className="h-28 w-full overflow-hidden bg-[#171513]">
                <img
                  src={cat.image || CATEGORY_IMAGES[cat.id] || HERO_IMAGE}
                  alt={lang === 'en' ? cat.nameEn : cat.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
              </div>
              <div className="p-3.5">
                <h3 className="text-sm font-extrabold text-[#12100E]">
                  {lang === 'en' ? cat.nameEn : cat.name}
                </h3>
                <p className="mt-1 line-clamp-1 text-[11px] font-medium text-[#12100E]/60">
                  {lang === 'en' ? cat.subtitleEn : cat.subtitle}
                </p>
              </div>
            </button>
          ))}
        </div>

        {/* Best Sellers (Top 8 Auto + Pinned) */}
        <div className="pt-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-lg font-black text-[#12100E]">
              <Flame className="h-5 w-5 text-[#9C6F14]" />
              <span>{t('الأكثر مبيعاً', 'Best Sellers')}</span>
            </h3>
            <span className="text-xs font-bold text-[#12100E]/60">
              {t(
                'أشهر 8 أصناف حسب الطلبات وتثبيت الإدارة',
                'Top 8 items based on order count & featured picks'
              )}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {bestSellerItems.map((item) => {
              const displayName = lang === 'en' ? item.nameEn || item.name : item.name;
              const displayDesc = lang === 'en' ? item.descEn || item.desc : item.desc;
              const displayUnit = lang === 'en' ? item.unitEn || item.unit : item.unit;
              const isSoldOut = !item.isAvailable;
              const { avg, count } = getItemAverageRating(item.id);
              const discountInfo = getItemDiscountInfo(item, coupons);

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!isSoldOut) onSelectProduct(item);
                  }}
                  role="button"
                  tabIndex={isSoldOut ? -1 : 0}
                  onKeyDown={(e) => {
                    if (!isSoldOut && (e.key === 'Enter' || e.key === ' ')) onSelectProduct(item);
                  }}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    isSoldOut
                      ? 'cursor-not-allowed border-[#12100E]/10 bg-[#12100E]/5 opacity-65 grayscale'
                      : 'cursor-pointer border-[#12100E]/10 bg-[#FFFDF9] hover:-translate-y-0.5 hover:border-[#D4A43A]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[#9C6F14]">
                        {displayUnit}
                        {count > 0 && ` · ★ ${avg}`}
                      </span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {item.bogoOffer && (
                          <span className="rounded bg-[#9E1C22] px-1.5 py-0.5 text-[10px] font-black text-white">
                            1+1
                          </span>
                        )}
                        {discountInfo && !isSoldOut && (
                          <span className="rounded bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-black text-white">
                            {lang === 'en' ? discountInfo.badgeTextEn : discountInfo.badgeTextAr}
                          </span>
                        )}
                        {discountInfo ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-num text-xs font-bold text-[#12100E]/55 line-through">
                              {formatEgp(item.price, lang)}
                            </span>
                            <span className="font-mono-num text-sm font-black text-[#DC2626]">
                              {formatEgp(discountInfo.discountedPrice, lang)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono-num text-sm font-black text-[#12100E]">
                            {formatEgp(item.price, lang)}
                          </span>
                        )}
                      </div>
                    </div>
                    <h4 className="mt-1.5 text-sm font-extrabold text-[#12100E]">{displayName}</h4>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#12100E]/65">
                      {displayDesc}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#12100E]/8 pt-3">
                    {isSoldOut ? (
                      <span className="w-full rounded-lg bg-[#12100E]/15 py-1.5 text-center text-xs font-black text-[#9E1C22]">
                        {t('نفذت الكمية', 'Sold Out')}
                      </span>
                    ) : (
                      <>
                        <span className="text-[11px] font-bold text-[#12100E]/60">
                          {item.pinnedBestSeller
                            ? t('ترشيح الشيف', 'Featured')
                            : t('ملاحظات خاصة', 'Custom notes')}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#0D0C0B] px-3 py-1.5 text-xs font-extrabold text-[#D4A43A]">
                          <Plus className="h-3.5 w-3.5" />
                          <span>{t('اطلب', 'Order')}</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Loyalty Card & Delivery Value Band */}
      <section className="rounded-3xl bg-[#0D0C0B] p-6 text-[#FAF6EE] sm:p-8">
        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D4A43A]/15 text-[#D4A43A]">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#D4A43A]">
                {t('كارت الولاء — Loyalty Card', 'Loyalty Card Rewards')}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#FAF6EE]/75">
                {hasLoyaltyTarget
                  ? t(
                      `اجمع ${loyaltySettings.orders_needed} أختام مع كل طلب مكتمل برقم موبايلك، والطلب التالي هديته تنزل أوتوماتيك بدون كوبون.`,
                      `Collect ${loyaltySettings.orders_needed} stamps on delivered orders with your phone number and get an automatic reward on your next order.`
                    )
                  : t(
                      'تابع طلباتك واستمتع بعروضنا الدائمة.',
                      'Track your orders and enjoy our ongoing offers.'
                    )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D4A43A]/15 text-[#D4A43A]">
              <Truck className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#D4A43A]">
                {t(`تغطية ${visibleBranchesCount} فروع رئيسية`, `${visibleBranchesCount} Major Branches`)}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#FAF6EE]/75">
                {branches
                  .slice(0, visibleBranchesCount)
                  .map((b) => (lang === 'en' ? b.nameEn || b.name : b.name))
                  .join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 md:justify-end">
            <a
              href={getWhatsAppUrl(
                t(
                  'مرحباً مطعم النمر، أرغب في طلب دليفري',
                  'Hello Al-Nimr Restaurant, I would like to place a delivery order'
                ),
                restaurantSettings.whatsappNumber
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#D4A43A] px-4 py-2.5 text-xs font-extrabold text-[#0D0C0B] transition hover:bg-[#E5B84B]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>
                {t('واتساب', 'WhatsApp')}{' '}
                <span dir="ltr">{restaurantSettings.whatsappNumber}</span>
              </span>
            </a>
            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D4A43A]/40 px-4 py-2.5 text-xs font-extrabold text-[#FAF6EE] transition hover:border-[#D4A43A] hover:text-[#D4A43A]"
            >
              <MapPin className="h-4 w-4 text-[#D4A43A]" />
              <span>{t('عناوين الفروع', 'Branch Locations')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4. Our Branches / الفروع */}
      <section className="space-y-6 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-3 border-b border-[#12100E]/10 pb-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#9C6F14]">
              <MapPin className="h-4 w-4 text-[#D4A43A]" />
              <span>{t('فروعنا في خدمتك', 'Our Branches at Your Service')}</span>
            </div>
            <h2 className="mt-1 text-2xl font-black text-[#12100E]">
              {t('فروع مطعم النمر', 'Our Branches')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('branches')}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-4 py-2 text-xs font-extrabold text-[#12100E] transition hover:border-[#D4A43A]"
          >
            <span>{t('عرض جميع الفروع', 'View All Branches')}</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {branches.slice(0, visibleBranchesCount).map((branch) => {
            const bName = lang === 'en' ? branch.nameEn || branch.name : branch.name;
            const bAddress = lang === 'en' ? branch.addressEn || branch.address : branch.address;
            const bHours = lang === 'en' ? branch.hoursEn || branch.hours : branch.hours;

            return (
              <div
                key={branch.id}
                className="flex flex-col justify-between rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-5 transition hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-black text-[#12100E]">{bName}</h3>
                    <MapPin className="h-4 w-4 shrink-0 text-[#D4A43A]" />
                  </div>

                  <p className="text-xs font-semibold leading-relaxed text-[#12100E]/75">
                    {bAddress}
                  </p>

                  <div className="space-y-1.5 text-[11px] font-semibold text-[#12100E]/70">
                    {branch.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="h-3 w-3 text-[#D4A43A]" />
                        <a
                          href={`tel:${branch.phone}`}
                          className="font-mono-num font-bold text-[#12100E] hover:underline"
                        >
                          {branch.phone}
                        </a>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-3 w-3 text-[#9C6F14]" />
                      <span>{bHours}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#12100E]/8 pt-3">
                  {branch.branch_maps_link && (
                    <a
                      href={branch.branch_maps_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D4A43A]/40 bg-white px-3 py-2 text-xs font-extrabold text-[#9C6F14] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
                    >
                      <MapPin className="h-3.5 w-3.5 text-[#D4A43A]" />
                      <span>{t('افتح في جوجل مابس', 'Open in Google Maps')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPreselectedBranchId(branch.id);
                      onNavigate('menu');
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0D0C0B] px-3 py-2 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
                  >
                    <span>{t('اطلب الآن', 'Order')}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Google Maps Ratings & Customer Reviews */}
      <section className="space-y-6 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#12100E]/10 pb-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex items-center text-[#D4A43A]">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star key={s} className="h-4 w-4 fill-[#D4A43A]" />
                ))}
              </div>
              <span className="font-mono-num text-sm font-black text-[#12100E]">5.0</span>
              <span className="text-xs font-bold text-[#12100E]/60">
                {t(
                  `على خرائط جوجل · ${BRAND.googleMapsPlaceName}`,
                  `on Google Maps · ${BRAND.googleMapsPlaceNameEn}`
                )}
              </span>
            </div>
            <h2 className="mt-1.5 text-2xl font-black text-[#12100E]">
              {t('تقييمات عملائنا', 'Customer Reviews')}
            </h2>
          </div>

          <a
            href={BRAND.googleMapsListingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D0C0B] px-5 py-3 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
          >
            <Star className="h-4 w-4 fill-[#D4A43A]" />
            <span>{t('قيّمنا على خرائط جوجل', 'Rate Us on Google Maps')}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterReviewBranchId('all')}
            className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
              filterReviewBranchId === 'all'
                ? 'bg-[#0D0C0B] text-[#D4A43A]'
                : 'border border-[#12100E]/12 bg-[#FAF6EE] text-[#12100E]/75'
            }`}
          >
            {t('كل الفروع', 'All Branches')}
          </button>
          {branches.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setFilterReviewBranchId(b.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                filterReviewBranchId === b.id
                  ? 'bg-[#0D0C0B] text-[#D4A43A]'
                  : 'border border-[#12100E]/12 bg-[#FAF6EE] text-[#12100E]/75'
              }`}
            >
              {lang === 'en' ? b.nameEn || b.name : b.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {filteredReviews.slice(0, 6).map((rev) => (
            <div
              key={rev.id}
              className="flex flex-col justify-between rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-[#D4A43A]">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-[#D4A43A]" />
                    ))}
                  </div>
                  <span className="text-[11px] font-bold text-[#12100E]/55">
                    {rev.branchName ? `${rev.branchName} · ` : ''}
                    {rev.source === 'google_maps'
                      ? t('خرائط جوجل', 'Google Maps')
                      : t('عميل الموقع', 'Website Customer')}
                  </span>
                </div>
                <p className="mt-3 text-xs leading-relaxed font-semibold text-[#12100E]/80">
                  "{rev.comment}"
                </p>
              </div>
              <p className="mt-3 border-t border-[#12100E]/8 pt-2 text-xs font-extrabold text-[#12100E]">
                {rev.authorName}
              </p>
            </div>
          ))}
        </div>

        {/* Add Review on Website */}
        <form
          onSubmit={handleReviewSubmit}
          className="rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-[#12100E]">
                {t('أضف تقييمك على الموقع', 'Leave a Review')}
              </h3>
              <p className="text-xs text-[#12100E]/60">
                {t(
                  'تقييمك يُنشر هنا للزوار، وللتقييم الرسمي على جوجل استخدم زر «قيّمنا على خرائط جوجل».',
                  'Your review appears here, or use "Rate Us on Google Maps" for Google.'
                )}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRevRating(star)}
                  className="p-1"
                  aria-label={`${star} stars`}
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= revRating ? 'fill-[#D4A43A] text-[#D4A43A]' : 'text-[#12100E]/25'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select
              value={revBranchId}
              onChange={(e) => setRevBranchId(e.target.value)}
              className="gb-input sm:w-44 bg-[#FFFDF9]"
              aria-label={t('الفرع', 'Branch')}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {lang === 'en' ? b.nameEn || b.name : b.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder={
                currentUser
                  ? t('اكتب رأيك في الأكل والتوصيل...', 'Share your thoughts on food & delivery...')
                  : t('سجّل دخولك أولاً لإضافة تقييم...', 'Sign in first to post a review...')
              }
              className="gb-input min-w-0 flex-1 bg-[#FFFDF9]"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-[#0D0C0B] px-5 py-2.5 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
            >
              {currentUser ? t('نشر التقييم', 'Post Review') : t('سجّل دخولك للتقييم', 'Sign In to Review')}
            </button>
          </div>
          {revError && <p className="mt-2 text-xs font-bold text-[#9E1C22]">{revError}</p>}
          {revSuccess && <p className="mt-2 text-xs font-bold text-[#1B6B3A]">{revSuccess}</p>}
        </form>
      </section>

      {/* Clean Public Footer: About Us, Contact & Social Icons (hidden when URL is empty) */}
      <footer className="space-y-4 rounded-3xl bg-[#0D0C0B] p-6 text-xs text-[#FAF6EE] sm:p-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="text-sm font-black text-[#D4A43A]">
              {lang === 'en'
                ? restaurantSettings.heroTitleEn || BRAND.englishName
                : restaurantSettings.heroTitleAr || BRAND.name}
              {showFounding && foundingText ? ` · ${foundingText}` : ''}
            </p>
            <p className="max-w-lg leading-relaxed text-[#FAF6EE]/75">
              {t(
                `من نحن: نقدم أشهى المأكولات الطازجة يومياً عبر ${visibleBranchesCount} فروع وبأعلى معايير الجودة.`,
                `About Us: Serving fresh dishes daily across ${visibleBranchesCount} branches with the highest quality standards.`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getWhatsAppUrl(
                t('مرحباً مطعم النمر، أرغب في التواصل', 'Hello Al-Nimr Restaurant'),
                restaurantSettings.whatsappNumber
              )}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-extrabold text-[#FAF6EE] transition hover:border-[#D4A43A]"
            >
              <MessageCircle className="h-4 w-4 text-[#25D366]" />
              <span>{t('واتساب', 'WhatsApp')}</span>
            </a>
            {social?.facebook?.trim() && (
              <a
                href={social.facebook}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-extrabold text-[#FAF6EE] transition hover:border-[#D4A43A]"
              >
                <svg className="h-4 w-4 text-[#1877F2]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                </svg>
                <span>Facebook</span>
              </a>
            )}
            {social?.instagram?.trim() && (
              <a
                href={social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-extrabold text-[#FAF6EE] transition hover:border-[#D4A43A]"
              >
                <svg className="h-4 w-4 text-[#E4405F]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zm5.25-2.05a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z" />
                </svg>
                <span>Instagram</span>
              </a>
            )}
            {social?.tiktok?.trim() && (
              <a
                href={social.tiktok}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TikTok"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-extrabold text-[#FAF6EE] transition hover:border-[#D4A43A]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.23 8.23 0 0 0 4.76 1.5v-3.4a4.85 4.85 0 0 1-1-.22z" />
                </svg>
                <span>TikTok</span>
              </a>
            )}
            {social?.youtubeEnabled && social?.youtube?.trim() && (
              <a
                href={social.youtube}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-extrabold text-[#FAF6EE] transition hover:border-[#D4A43A]"
              >
                <svg className="h-4 w-4 text-[#FF0000]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M23.5 6.2a3.01 3.01 0 0 0-2.12-2.13C19.52 3.56 12 3.56 12 3.56s-7.52 0-9.38.51A3.01 3.01 0 0 0 .5 6.2C0 8.07 0 12 0 12s0 3.93.5 5.8a3.01 3.01 0 0 0 2.12 2.13c1.86.51 9.38.51 9.38.51s7.52 0 9.38-.51a3.01 3.01 0 0 0 2.12-2.13c.5-1.87.5-5.8.5-5.8s0-3.93-.5-5.8zM9.6 15.56V8.44L15.82 12 9.6 15.56z" />
                </svg>
                <span>YouTube</span>
              </a>
            )}
            {social?.telegramEnabled && social?.telegram?.trim() && (
              <a
                href={social.telegram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Telegram"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-extrabold text-[#FAF6EE] transition hover:border-[#D4A43A]"
              >
                <svg className="h-4 w-4 text-[#26A5E4]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                </svg>
                <span>Telegram</span>
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4 font-bold">
          <div className="flex flex-wrap items-center gap-4">
            {restaurantSettings.showHotline !== false && (
              <a href={`tel:${hotline}`} className="inline-flex items-center gap-1.5 hover:text-[#D4A43A]">
                <Phone className="h-3.5 w-3.5 text-[#D4A43A]" />
                <span>
                  {t('تواصل معنا — الخط الساخن:', 'Contact Us — Hotline:')}{' '}
                  <span className="font-mono-num">{hotline}</span>
                  {restaurantSettings.extraHotlines?.length
                    ? ` / ${restaurantSettings.extraHotlines.join(' / ')}`
                    : ''}
                </span>
              </a>
            )}

            <a
              href={getWhatsAppUrl(
                t('مرحباً مطعم النمر، أرغب في التواصل', 'Hello Al-Nimr Restaurant'),
                restaurantSettings.whatsappNumber
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-[#D4A43A]"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[#D4A43A]" />
              <span>
                {t('واتساب:', 'WhatsApp:')}{' '}
                <span dir="ltr" className="font-mono-num">
                  {restaurantSettings.whatsappNumber}
                </span>
              </span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="inline-flex items-center gap-1 hover:text-[#D4A43A]"
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>{t('الفروع', 'Branches')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reservations')}
              className="inline-flex items-center gap-1 hover:text-[#D4A43A]"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>{t('حجز طاولة', 'Book a Table')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('qr')}
              className="inline-flex items-center gap-1 hover:text-[#D4A43A]"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>{t('كود QR المنيو', 'Menu QR')}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
