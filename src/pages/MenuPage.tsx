import { useEffect, useMemo, useState } from 'react';
import { Flame, MessageSquarePlus, Plus, Search, ShoppingBag, Star } from 'lucide-react';
import { CATEGORY_IMAGES, formatEgp, HERO_IMAGE } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { getItemDiscountInfo } from '../services/paymentController';
import { useStore } from '../store/useStore';
import { AppPage, CategoryId, MenuItem } from '../types';
import QrTableOrderBar from '../suite/QrTableMenuModal';

interface MenuPageProps {
  initialCategory?: CategoryId | 'all';
  onSelectProduct: (product: MenuItem) => void;
  onNavigate: (page: AppPage) => void;
}

export default function MenuPage({
  initialCategory = 'all',
  onSelectProduct,
  onNavigate,
}: MenuPageProps) {
  const {
    categories,
    menuItems,
    bestSellerItems,
    coupons,
    cart,
    cartCount,
    cartSubtotal,
    restaurantSettings,
    getItemAverageRating,
  } = useStore();
  const { lang, t } = useLanguage();
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>(initialCategory);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setActiveCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setIsLoading(true);
    const id = window.setTimeout(() => setIsLoading(false), 180);
    return () => window.clearTimeout(id);
  }, [activeCategory]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sort - b.sort),
    [categories]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems
      .filter((item) => {
        if (activeCategory !== 'all' && item.category !== activeCategory) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          (item.nameEn && item.nameEn.toLowerCase().includes(q)) ||
          item.desc.toLowerCase().includes(q) ||
          (item.descEn && item.descEn.toLowerCase().includes(q)) ||
          item.unit.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.sort - b.sort);
  }, [menuItems, activeCategory, search]);

  const categoriesToRender = useMemo(() => {
    if (activeCategory !== 'all') {
      return sortedCategories.filter((c) => c.id === activeCategory);
    }
    return sortedCategories;
  }, [activeCategory, sortedCategories]);

  const getProductQtyInCart = (productId: string) =>
    cart.filter((c) => c.productId === productId).reduce((s, c) => s + c.qty, 0);

  const showBestSellersTop =
    restaurantSettings.showBestSellersFirst !== false &&
    activeCategory === 'all' &&
    !search.trim() &&
    bestSellerItems.length > 0;

  const qrTableCode = useMemo(() => {
    const sp = new URLSearchParams(window.location.search);
    const hashQ = window.location.hash.includes('?')
      ? new URLSearchParams(window.location.hash.split('?')[1])
      : null;
    return (sp.get('table') || hashQ?.get('table') || '').trim().toUpperCase();
  }, []);

  return (
    <div className="space-y-6 pb-24">
      {qrTableCode && <QrTableOrderBar tableCode={qrTableCode} />}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold text-[#9C6F14]">
            {t(
              `قائمة الطعام الكاملة — ${menuItems.length} صنفاً`,
              `Full Menu — ${menuItems.length} Items`
            )}
          </p>
          <h1 className="mt-1 text-2xl font-black text-[#12100E] sm:text-3xl">
            {t('المنيو الدمشقي', 'Damascene Menu')}
          </h1>
        </div>
        <div className="relative w-full sm:w-80">
          <Search
            className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#12100E]/45 ${
              lang === 'en' ? 'left-3.5' : 'right-3.5'
            }`}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              'ابحث عن شاورما، كريسبي، ماريا...',
              'Search shawarma, crispy, maria...'
            )}
            className={`gb-input ${lang === 'en' ? 'pl-10' : 'pr-10'}`}
          />
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="sticky top-[92px] z-30 -mx-3 bg-[#FAF6EE]/95 px-3 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 md:top-[62px]">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeCategory === 'all'
                ? 'bg-[#0D0C0B] text-[#D4A43A]'
                : 'border border-[#12100E]/12 bg-[#FFFDF9] text-[#12100E]/75 hover:border-[#D4A43A]'
            }`}
          >
            {t('الكل', 'All')} ({menuItems.length})
          </button>
          {sortedCategories.map((cat) => {
            const count = menuItems.filter((i) => i.category === cat.id).length;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                  active
                    ? 'bg-[#0D0C0B] text-[#D4A43A]'
                    : 'border border-[#12100E]/12 bg-[#FFFDF9] text-[#12100E]/75 hover:border-[#D4A43A]'
                }`}
              >
                {lang === 'en' ? cat.nameEn : cat.name} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Skeleton Loading State */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((sk) => (
            <div
              key={sk}
              className="animate-pulse overflow-hidden rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9]"
            >
              <div className="h-36 w-full bg-[#12100E]/10" />
              <div className="space-y-3 p-4">
                <div className="h-4 w-2/3 rounded bg-[#12100E]/10" />
                <div className="h-3 w-full rounded bg-[#12100E]/10" />
                <div className="h-8 w-1/2 rounded-xl bg-[#12100E]/10" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-10 text-center">
          <p className="text-base font-extrabold text-[#12100E]">
            {t('لا توجد أصناف مطابقة لبحثك', 'No matching items found')}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setActiveCategory('all');
            }}
            className="mt-3 rounded-xl bg-[#0D0C0B] px-5 py-2.5 text-xs font-extrabold text-[#D4A43A]"
          >
            {t('إظهار كل المنيو', 'Show Full Menu')}
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {showBestSellersTop && (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#D4A43A]/40 pb-2.5">
                <h2 className="flex items-center gap-2 text-xl font-black text-[#12100E]">
                  <Flame className="h-5 w-5 text-[#9C6F14]" />
                  <span>{t('الأكثر مبيعاً', 'Best Sellers')}</span>
                </h2>
                <span className="font-mono-num text-xs font-bold text-[#9C6F14]">
                  {bestSellerItems.length} {t('أصناف', 'items')}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {bestSellerItems.map((item) => {
                  const qtyInCart = getProductQtyInCart(item.id);
                  const displayName = lang === 'en' ? item.nameEn || item.name : item.name;
                  const displayDesc = lang === 'en' ? item.descEn || item.desc : item.desc;
                  const displayUnit = lang === 'en' ? item.unitEn || item.unit : item.unit;
                  const isSoldOut = !item.isAvailable;
                  const { avg, count } = getItemAverageRating(item.id);
                  const discountInfo = getItemDiscountInfo(item, coupons);
                  const catObj = categories.find((c) => c.id === item.category);
                  const imgSrc =
                    item.image || catObj?.image || CATEGORY_IMAGES[item.category] || HERO_IMAGE;

                  return (
                    <div
                      key={`bs_${item.id}`}
                      onClick={() => {
                        if (!isSoldOut) onSelectProduct(item);
                      }}
                      role="button"
                      tabIndex={isSoldOut ? -1 : 0}
                      onKeyDown={(e) => {
                        if (!isSoldOut && (e.key === 'Enter' || e.key === ' ')) onSelectProduct(item);
                      }}
                      className={`group flex flex-col justify-between overflow-hidden rounded-2xl border transition ${
                        isSoldOut
                          ? 'cursor-not-allowed border-[#12100E]/10 bg-[#12100E]/5 opacity-70 grayscale'
                          : 'cursor-pointer border-[#D4A43A]/40 bg-[#FFFDF9] hover:-translate-y-0.5 hover:border-[#D4A43A]'
                      }`}
                    >
                      <div>
                        <div className="relative h-36 w-full overflow-hidden bg-[#171513]">
                          <img
                            src={imgSrc}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0D0C0B]/75 via-transparent to-transparent" />
                          <span className="absolute top-2.5 right-2.5 rounded-lg bg-[#D4A43A] px-2.5 py-0.5 text-[11px] font-black text-[#0D0C0B] shadow">
                            {t('الأكثر مبيعاً', 'Best Seller')}
                          </span>
                          <div className="absolute right-3 bottom-2.5 left-3 flex items-center justify-between">
                            <span className="flex items-center gap-1 text-[11px] font-bold text-[#FAF6EE]">
                              {count > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-[#D4A43A]">
                                  <Star className="h-3 w-3 fill-[#D4A43A]" />
                                  <span className="font-mono-num">{avg}</span>
                                  <span>·</span>
                                </span>
                              )}
                              <span>{displayUnit}</span>
                            </span>
                            <span className="font-mono-num rounded-lg bg-[#D4A43A] px-2.5 py-0.5 text-xs font-black text-[#0D0C0B]">
                              {formatEgp(discountInfo ? discountInfo.discountedPrice : item.price, lang)}
                            </span>
                          </div>
                        </div>
                        <div className="p-4 pb-2">
                          <h3 className="text-base font-extrabold text-[#12100E]">{displayName}</h3>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#12100E]/65">
                            {displayDesc}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 px-4 pt-2 pb-4">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9C6F14]">
                          <MessageSquarePlus className="h-3.5 w-3.5" />
                          <span>{t('كمية وملاحظات', 'Qty & Notes')}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A] transition group-hover:bg-[#D4A43A] group-hover:text-[#0D0C0B]">
                          <Plus className="h-3.5 w-3.5" />
                          <span>
                            {qtyInCart > 0
                              ? t(`في السلة (${qtyInCart}) +`, `In Cart (${qtyInCart}) +`)
                              : t('أضف للسلة', 'Add to Cart')}
                          </span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {categoriesToRender.map((cat) => {
            const catItems = filteredItems.filter((i) => i.category === cat.id);
            if (!catItems.length) return null;

            return (
              <section key={cat.id} className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#12100E]/10 pb-2.5">
                  <div>
                    <h2 className="text-xl font-black text-[#12100E]">
                      {lang === 'en' ? cat.nameEn : cat.name}
                    </h2>
                    <p className="text-xs font-medium text-[#12100E]/60">
                      {lang === 'en' ? cat.subtitleEn : cat.subtitle}
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[#9C6F14]">
                    {catItems.length} {t('أصناف', 'items')}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {catItems.map((item) => {
                    const qtyInCart = getProductQtyInCart(item.id);
                    const displayName = lang === 'en' ? item.nameEn || item.name : item.name;
                    const displayDesc = lang === 'en' ? item.descEn || item.desc : item.desc;
                    const displayUnit = lang === 'en' ? item.unitEn || item.unit : item.unit;
                    const isSoldOut = !item.isAvailable;
                    const { avg, count } = getItemAverageRating(item.id);
                    const discountInfo = getItemDiscountInfo(item, coupons);
                    const imgSrc =
                      item.image || cat.image || CATEGORY_IMAGES[item.category] || HERO_IMAGE;

                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          if (!isSoldOut) onSelectProduct(item);
                        }}
                        role="button"
                        tabIndex={isSoldOut ? -1 : 0}
                        onKeyDown={(e) => {
                          if (!isSoldOut && (e.key === 'Enter' || e.key === ' '))
                            onSelectProduct(item);
                        }}
                        className={`group flex flex-col justify-between overflow-hidden rounded-2xl border transition ${
                          isSoldOut
                            ? 'cursor-not-allowed border-[#12100E]/10 bg-[#12100E]/5 opacity-70 grayscale'
                            : 'cursor-pointer border-[#12100E]/10 bg-[#FFFDF9] hover:-translate-y-0.5 hover:border-[#D4A43A]'
                        }`}
                      >
                        <div>
                          <div className="relative h-36 w-full overflow-hidden bg-[#171513]">
                            <img
                              src={imgSrc}
                              alt={displayName}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0D0C0B]/75 via-transparent to-transparent" />

                            {item.bogoOffer && !isSoldOut && (
                              <span className="absolute top-2.5 right-2.5 rounded-lg bg-[#9E1C22] px-2.5 py-0.5 text-[11px] font-black text-white shadow">
                                1+1 {t('مجاناً', 'BOGO')}
                              </span>
                            )}

                            {discountInfo && !isSoldOut && (
                              <span className="absolute top-2.5 left-2.5 rounded-lg bg-[#DC2626] px-2.5 py-0.5 text-[11px] font-black text-white shadow">
                                {lang === 'en' ? discountInfo.badgeTextEn : discountInfo.badgeTextAr}
                              </span>
                            )}

                            {isSoldOut && (
                              <div className="absolute inset-0 flex items-center justify-center bg-[#0D0C0B]/60">
                                <span className="rounded-xl bg-[#9E1C22] px-4 py-1.5 text-xs font-black text-white">
                                  {t('نفذت الكمية', 'Sold Out')}
                                </span>
                              </div>
                            )}

                            <div className="absolute right-3 bottom-2.5 left-3 flex items-center justify-between">
                              <span className="flex items-center gap-1 text-[11px] font-bold text-[#FAF6EE]">
                                {count > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-[#D4A43A]">
                                    <Star className="h-3 w-3 fill-[#D4A43A]" />
                                    <span className="font-mono-num">{avg}</span>
                                    <span>·</span>
                                  </span>
                                )}
                                <span>{displayUnit}</span>
                              </span>
                              {discountInfo ? (
                                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF6EE] px-2.5 py-0.5 text-xs font-black">
                                  <span className="font-mono-num text-[11px] text-[#12100E]/55 line-through">
                                    {formatEgp(item.price, lang)}
                                  </span>
                                  <span className="font-mono-num text-[#DC2626]">
                                    {formatEgp(discountInfo.discountedPrice, lang)}
                                  </span>
                                </span>
                              ) : (
                                <span className="font-mono-num rounded-lg bg-[#D4A43A] px-2.5 py-0.5 text-xs font-black text-[#0D0C0B]">
                                  {formatEgp(item.price, lang)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="p-4 pb-2">
                            <h3 className="text-base font-extrabold text-[#12100E]">
                              {displayName}
                            </h3>
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#12100E]/65">
                              {displayDesc}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 px-4 pt-2 pb-4">
                          {isSoldOut ? (
                            <span className="w-full rounded-xl bg-[#12100E]/12 py-2 text-center text-xs font-black text-[#9E1C22]">
                              {t('نفذت الكمية — غير متاح', 'Sold Out — Unavailable')}
                            </span>
                          ) : (
                            <>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9C6F14]">
                                <MessageSquarePlus className="h-3.5 w-3.5" />
                                <span>{t('كمية وملاحظات', 'Qty & Notes')}</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A] transition group-hover:bg-[#D4A43A] group-hover:text-[#0D0C0B]">
                                <Plus className="h-3.5 w-3.5" />
                                <span>
                                  {qtyInCart > 0
                                    ? t(`في السلة (${qtyInCart}) +`, `In Cart (${qtyInCart}) +`)
                                    : t('أضف للسلة', 'Add to Cart')}
                                </span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Floating Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-30 px-3 sm:px-4 lg:bottom-5">
          <div className="mx-auto max-w-2xl">
            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#D4A43A]/40 bg-[#0D0C0B] px-4 py-3 text-[#FAF6EE] shadow-2xl transition hover:bg-[#1A1714] sm:px-5 sm:py-3.5"
            >
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <span className="font-mono-num flex h-8 min-w-[32px] shrink-0 items-center justify-center rounded-lg bg-[#D4A43A] px-2 text-sm font-black text-[#0D0C0B]">
                  {cartCount}
                </span>
                <div className={`min-w-0 ${lang === 'en' ? 'text-left' : 'text-right'}`}>
                  <p className="truncate text-xs font-extrabold text-[#D4A43A] sm:text-sm">
                    {t('مراجعة السلة وإتمام الطلب', 'Review Cart & Checkout')}
                  </p>
                  <p className="truncate text-[10px] text-[#FAF6EE]/65 sm:text-[11px]">
                    {t(
                      'إمكانية إضافة كوبون خصم ومكافآت كارت الولاء',
                      'Apply promo coupons & Loyalty Card rewards'
                    )}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <span className="font-mono-num text-sm font-black text-[#FAF6EE] sm:text-base">
                  {formatEgp(cartSubtotal, lang)}
                </span>
                <ShoppingBag className="h-4.5 w-4.5 text-[#D4A43A] sm:h-5 sm:w-5" />
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
