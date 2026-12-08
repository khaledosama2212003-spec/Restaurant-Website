import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  ExternalLink,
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
  CATEGORIES,
  CATEGORY_IMAGES,
  formatEgp,
  getWhatsAppUrl,
  HERO_IMAGE,
} from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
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
    menuItems,
    branches,
    reviews,
    currentUser,
    loyaltySettings,
    restaurantSettings,
    addCustomerReview,
  } = useStore();
  const { lang, t } = useLanguage();
  const popularItems = menuItems.filter((item) => item.popular).slice(0, 6);

  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revError, setRevError] = useState('');
  const [revSuccess, setRevSuccess] = useState('');

  const ArrowIcon = lang === 'en' ? ArrowRight : ArrowLeft;

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRevError('');
    setRevSuccess('');
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    const res = addCustomerReview(revRating, revComment);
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

  return (
    <div className="space-y-12 pb-8">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-[#0D0C0B] text-[#FAF6EE] shadow-xl">
        <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
          <div className="relative z-10 flex flex-col justify-between p-6 sm:p-10 lg:col-span-6">
            <div>
              <p className="text-xs font-bold tracking-wide text-[#D4A43A]">
                {t(
                  `منذ ${BRAND.since} · ملوك الشاورما السورية`,
                  `Since ${BRAND.since} · Kings of Syrian Shawarma`
                )}
              </p>
              <h1 className="font-display mt-3 text-4xl leading-tight text-[#FAF6EE] sm:text-5xl lg:text-6xl">
                {t(BRAND.name, BRAND.englishName)}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#FAF6EE]/80 sm:text-base">
                {t(
                  `${BRAND.tagline}. شاورما دمشقية على السيخ، خبز صاج محمص، وثومية أصلية تصلك ساخنة أينما كنت.`,
                  `${BRAND.taglineEn}. Charcoal-spit Damascene shawarma, toasted saj bread, and authentic toum delivered piping hot.`
                )}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('menu', 'all')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#D4A43A] px-6 py-3 text-sm font-extrabold text-[#0D0C0B] transition hover:bg-[#E5B84B]"
                >
                  <span>{t('اطلب الآن من المنيو', 'Order Now from Menu')}</span>
                  <ArrowIcon className="h-4 w-4" />
                </button>
                <a
                  href={`tel:${BRAND.hotline}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#D4A43A]/45 bg-[#171513] px-5 py-3 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
                >
                  <Phone className="h-4 w-4" />
                  <span className="font-mono-num">
                    {t(`اتصل ${BRAND.hotline}`, `Call ${BRAND.hotline}`)}
                  </span>
                </a>
              </div>
            </div>

            {/* Trust Stats Strip */}
            <div className="mt-8 grid grid-cols-3 gap-3 border-t border-[#FAF6EE]/12 pt-5">
              <div>
                <p className="font-mono-num text-lg font-extrabold text-[#D4A43A] sm:text-xl">
                  {t(`${branches.length} فروع`, `${branches.length} Branches`)}
                </p>
                <p className="text-xs text-[#FAF6EE]/65">
                  {t('القاهرة والجيزة', 'Cairo & Giza')}
                </p>
              </div>
              <div>
                <p className="text-lg font-extrabold text-[#D4A43A] sm:text-xl">
                  {t('توصيل سريع', 'Fast Delivery')}
                </p>
                <p className="text-xs text-[#FAF6EE]/65">
                  {t('تتبع لحظي للطلب', 'Live order tracking')}
                </p>
              </div>
              <div>
                <p className="font-mono-num text-lg font-extrabold text-[#D4A43A] sm:text-xl">
                  {BRAND.hotline}
                </p>
                <p className="text-xs text-[#FAF6EE]/65">
                  {t('خط ساخن مباشر', 'Direct Hotline')}
                </p>
              </div>
            </div>
          </div>

          <div className="relative min-h-[240px] lg:col-span-6 lg:min-h-[420px]">
            <img
              src={HERO_IMAGE}
              alt={t('شاورما دمشقية فاخرة من مطعم جيت بوئتك', 'Damascene Shawarma Feast from Get Boatk')}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D0C0B] via-transparent to-transparent lg:bg-gradient-to-l lg:from-transparent lg:via-[#0D0C0B]/20 lg:to-[#0D0C0B]" />
          </div>
        </div>
      </section>

      {/* 2. Categories & Popular Items */}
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
          {CATEGORIES.map((cat) => (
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
                  src={CATEGORY_IMAGES[cat.id]}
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

        {/* Popular Picks */}
        <div className="pt-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-black text-[#12100E]">
              {t('الأكثر طلباً', 'Most Popular')}
            </h3>
            <span className="text-xs font-bold text-[#12100E]/60">
              {t(
                'اضغط على الصنف لاختيار الكمية والملاحظات الخاصة',
                'Tap any item to customize quantity & special notes'
              )}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {popularItems.map((item) => {
              const displayName = lang === 'en' ? item.nameEn || item.name : item.name;
              const displayDesc = lang === 'en' ? item.descEn || item.desc : item.desc;
              const displayUnit = lang === 'en' ? item.unitEn || item.unit : item.unit;

              return (
                <div
                  key={item.id}
                  onClick={() => onSelectProduct(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onSelectProduct(item);
                  }}
                  className="flex cursor-pointer flex-col justify-between rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 transition hover:-translate-y-0.5 hover:border-[#D4A43A]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[#9C6F14]">
                        {t('الأكثر طلباً', 'Popular')} · {displayUnit}
                      </span>
                      <span className="font-mono-num text-sm font-black text-[#12100E]">
                        {formatEgp(item.price, lang)}
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-base font-extrabold text-[#12100E]">
                      {displayName}
                    </h4>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#12100E]/65">
                      {displayDesc}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#12100E]/8 pt-3">
                    <span className="text-xs font-bold text-[#12100E]/60">
                      {t('إمكانية إضافة ملاحظات', 'Add special notes')}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#0D0C0B] px-3 py-1.5 text-xs font-extrabold text-[#D4A43A]">
                      <Plus className="h-3.5 w-3.5" />
                      <span>{t('اطلب', 'Order')}</span>
                    </span>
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
                {t(
                  `اجمع ${loyaltySettings.orders_needed} أختام مع كل طلب مكتمل برقم موبايلك، والطلب التالي هديته تنزل أوتوماتيك بدون كوبون.`,
                  `Collect ${loyaltySettings.orders_needed} stamps on delivered orders with your phone number and get an automatic reward on your next order.`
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
                {t(`تغطية ${branches.length} فروع رئيسية`, `${branches.length} Major Branches`)}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#FAF6EE]/75">
                {branches
                  .slice(0, 4)
                  .map((b) => (lang === 'en' ? b.nameEn || b.name : b.name))
                  .join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 md:justify-end">
            <a
              href={getWhatsAppUrl(
                t(
                  'مرحباً جيت بوئتك، أرغب في طلب دليفري',
                  'Hello Get Boatk, I would like to place a delivery order'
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

      {/* 4. Google Maps Ratings & Customer Reviews */}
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

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {reviews.slice(0, 6).map((rev) => (
            <div
              key={rev.id}
              className="flex flex-col justify-between rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 text-[#D4A43A]">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-[#D4A43A]" />
                    ))}
                  </div>
                  <span className="text-[11px] font-bold text-[#12100E]/55">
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
            <input
              type="text"
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder={
                currentUser
                  ? t('اكتب رأيك في الأكل والتوصيل...', 'Share your thoughts on food & delivery...')
                  : t('سجّل دخولك أولاً لإضافة تقييم...', 'Sign in first to post a review...')
              }
              className="gb-input flex-1 bg-[#FFFDF9]"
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

      {/* Footer */}
      <footer className="flex flex-col items-start justify-between gap-4 border-t border-[#12100E]/12 pt-6 text-xs text-[#12100E]/70 sm:flex-row sm:items-center">
        <div>
          <p className="font-extrabold text-[#12100E]">
            {t(
              `${BRAND.name} · منذ ${BRAND.since} · ${branches.length} فروع`,
              `${BRAND.englishName} · Since ${BRAND.since} · ${branches.length} Branches`
            )}
          </p>
          <p className="mt-0.5">
            {t('الخط الساخن:', 'Hotline:')} {BRAND.hotline} · {t('واتساب:', 'WhatsApp:')}{' '}
            <span dir="ltr">{restaurantSettings.whatsappNumber}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-bold">
          <button
            type="button"
            onClick={() => onNavigate('qr')}
            className="inline-flex items-center gap-1 hover:text-[#9C6F14]"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>{t('كود QR المنيو', 'Menu QR Code')}</span>
          </button>
          <button
            type="button"
            onClick={() => (currentUser ? onNavigate('cashier') : onOpenAuth())}
            className="hover:text-[#9C6F14]"
          >
            {t('بوابة الكاشير والإدارة', 'Cashier & Admin Portal')}
          </button>
        </div>
      </footer>
    </div>
  );
}
