import { useMemo, useState } from 'react';
import { MessageSquarePlus, Plus, Search, ShoppingBag } from 'lucide-react';
import { CATEGORIES, CATEGORY_IMAGES, formatEgp } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { AppPage, CategoryId, MenuItem } from '../types';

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
  const { menuItems, cart, cartCount, cartSubtotal } = useStore();
  const { lang, t } = useLanguage();
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>(initialCategory);
  const [search, setSearch] = useState('');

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
      return CATEGORIES.filter((c) => c.id === activeCategory);
    }
    return CATEGORIES;
  }, [activeCategory]);

  const getProductQtyInCart = (productId: string) =>
    cart.filter((c) => c.productId === productId).reduce((s, c) => s + c.qty, 0);

  return (
    <div className="space-y-6 pb-24">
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
      <div className="sticky top-[62px] z-30 -mx-4 bg-[#FAF6EE]/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6">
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
          {CATEGORIES.map((cat) => {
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

      {/* Items by Category */}
      {filteredItems.length === 0 ? (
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

                    return (
                      <div
                        key={item.id}
                        onClick={() => onSelectProduct(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') onSelectProduct(item);
                        }}
                        className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] transition hover:-translate-y-0.5 hover:border-[#D4A43A]"
                      >
                        <div>
                          <div className="relative h-36 w-full overflow-hidden bg-[#171513]">
                            <img
                              src={CATEGORY_IMAGES[item.category]}
                              alt={displayName}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0D0C0B]/70 via-transparent to-transparent" />
                            <div className="absolute right-3 bottom-2.5 left-3 flex items-center justify-between">
                              <span className="text-[11px] font-bold text-[#FAF6EE]">
                                {item.popular ? t('الأكثر طلباً · ', 'Popular · ') : ''}
                                {displayUnit}
                              </span>
                              <span className="font-mono-num rounded-lg bg-[#D4A43A] px-2.5 py-0.5 text-xs font-black text-[#0D0C0B]">
                                {formatEgp(item.price, lang)}
                              </span>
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
            );
          })}
        </div>
      )}

      {/* Floating Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-30 px-4 md:bottom-5">
          <div className="mx-auto max-w-2xl">
            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className="flex w-full items-center justify-between rounded-2xl border border-[#D4A43A]/40 bg-[#0D0C0B] px-5 py-3.5 text-[#FAF6EE] shadow-2xl transition hover:bg-[#1A1714]"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono-num flex h-8 min-w-[32px] items-center justify-center rounded-lg bg-[#D4A43A] px-2 text-sm font-black text-[#0D0C0B]">
                  {cartCount}
                </span>
                <div className={lang === 'en' ? 'text-left' : 'text-right'}>
                  <p className="text-sm font-extrabold text-[#D4A43A]">
                    {t('مراجعة السلة وإتمام الطلب', 'Review Cart & Checkout')}
                  </p>
                  <p className="text-[11px] text-[#FAF6EE]/65">
                    {t(
                      'إمكانية تعديل الملاحظات ومكافآت كارت الولاء',
                      'Customize notes & automatic Loyalty Card rewards'
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-base font-black text-[#FAF6EE]">
                  {formatEgp(cartSubtotal, lang)}
                </span>
                <ShoppingBag className="h-5 w-5 text-[#D4A43A]" />
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
