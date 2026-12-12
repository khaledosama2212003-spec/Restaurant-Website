import { useEffect, useState } from 'react';
import { MessageSquarePlus, Minus, Plus, ShoppingBag, Star, X } from 'lucide-react';
import { CATEGORY_IMAGES, formatEgp, HERO_IMAGE } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { getItemDiscountInfo } from '../services/paymentController';
import { useStore } from '../store/useStore';
import { MenuItem } from '../types';

interface ProductModalProps {
  product: MenuItem | null;
  onClose: () => void;
  onAddToCart: (product: MenuItem, qty: number, note: string) => { ok: boolean; error?: string };
}

export default function ProductModal({ product, onClose, onAddToCart }: ProductModalProps) {
  const { categories, coupons, getItemAverageRating } = useStore();
  const { lang, t } = useLanguage();
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (product) {
      setQty(1);
      setNote('');
      setErrorMsg('');
    }
  }, [product]);

  if (!product) return null;

  const catImage =
    categories.find((c) => c.id === product.category)?.image ||
    CATEGORY_IMAGES[product.category] ||
    HERO_IMAGE;
  const imgSrc = product.image || catImage;

  const isSoldOut = !product.isAvailable || product.stockQuantity === 0;
  const maxQty = product.stockQuantity > 0 ? product.stockQuantity : 50;
  const { avg, count } = getItemAverageRating(product.id);
  const discountInfo = getItemDiscountInfo(product, coupons);
  const unitPrice = discountInfo ? discountInfo.discountedPrice : product.price;

  const displayName = lang === 'en' ? product.nameEn || product.name : product.name;
  const displayDesc = lang === 'en' ? product.descEn || product.desc : product.desc;
  const displayUnit = lang === 'en' ? product.unitEn || product.unit : product.unit;

  const handleConfirm = () => {
    if (isSoldOut) return;
    const res = onAddToCart(product, qty, note);
    if (!res.ok) {
      setErrorMsg(res.error || t('تعذر إضافة الصنف.', 'Could not add item.'));
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D0C0B]/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#D4A43A]/30 bg-[#FFFDF9] text-[#12100E] shadow-2xl sm:rounded-2xl">
        {/* Top Visual */}
        <div className="relative h-48 w-full bg-[#171513] sm:h-56">
          <img
            src={imgSrc}
            alt={displayName}
            referrerPolicy="no-referrer"
            className={`h-full w-full object-cover ${isSoldOut ? 'grayscale' : ''}`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D0C0B]/90 via-[#0D0C0B]/30 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#0D0C0B]/75 text-[#FAF6EE] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
            aria-label={t('إغلاق', 'Close')}
          >
            <X className="h-5 w-5" />
          </button>

          {product.bogoOffer && (
            <span className="absolute top-3 right-3 rounded-lg bg-[#9E1C22] px-2.5 py-1 text-xs font-black text-white shadow">
              1+1 {t('عرض مجاني', 'BOGO')}
            </span>
          )}

          {discountInfo && !isSoldOut && (
            <span
              className={`absolute top-3 ${
                product.bogoOffer ? 'right-28' : 'right-3'
              } rounded-lg bg-[#DC2626] px-2.5 py-1 text-xs font-black text-white shadow`}
            >
              {lang === 'en' ? discountInfo.badgeTextEn : discountInfo.badgeTextAr}
            </span>
          )}

          <div className="absolute right-4 bottom-3 left-4 flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-bold text-[#D4A43A]">
                <span>{displayUnit}</span>
                {count > 0 && (
                  <span className="inline-flex items-center gap-1 text-[#FAF6EE]">
                    · <Star className="h-3.5 w-3.5 fill-[#D4A43A] text-[#D4A43A]" />
                    <span className="font-mono-num">{avg}</span>
                    <span className="opacity-70">({count})</span>
                  </span>
                )}
              </div>
              <h3 className="text-lg font-extrabold text-[#FAF6EE] sm:text-xl">{displayName}</h3>
            </div>
            {discountInfo ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#FAF6EE] px-3 py-1 text-sm font-extrabold">
                <span className="font-mono-num text-xs text-[#12100E]/55 line-through">
                  {formatEgp(product.price, lang)}
                </span>
                <span className="font-mono-num text-[#DC2626]">
                  {formatEgp(discountInfo.discountedPrice, lang)}
                </span>
              </span>
            ) : (
              <span className="font-mono-num shrink-0 rounded-lg bg-[#D4A43A] px-3 py-1 text-sm font-extrabold text-[#0D0C0B]">
                {formatEgp(product.price, lang)}
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          <p className="text-sm leading-relaxed text-[#12100E]/75">{displayDesc}</p>

          {product.bogoOffer && (
            <div className="rounded-xl border border-[#D4A43A]/40 bg-[#D4A43A]/12 px-3 py-2 text-xs font-extrabold text-[#9C6F14]">
              {t(
                'عرض 1+1: اشتري 1 واحصل على 1 مجاناً مع هذا الصنف!',
                '1+1 Offer: Buy 1 Get 1 Free on this item!'
              )}
            </div>
          )}

          {product.stockQuantity > 0 && product.stockQuantity <= 5 && !isSoldOut && (
            <p className="text-xs font-extrabold text-[#9E1C22]">
              {t(
                `الكمية المتبقية في المخزون: ${product.stockQuantity} فقط`,
                `Only ${product.stockQuantity} left in stock`
              )}
            </p>
          )}

          {isSoldOut ? (
            <div className="rounded-xl border border-[#9E1C22]/30 bg-[#9E1C22]/10 p-4 text-center text-sm font-black text-[#9E1C22]">
              {t('نفذت الكمية — غير متاح للطلب حالياً', 'Sold Out — Currently Unavailable')}
            </div>
          ) : (
            <>
              {/* Special Instructions */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-[#12100E]">
                  <MessageSquarePlus className="h-4 w-4 text-[#9C6F14]" />
                  <span>
                    {t('ملاحظات على الصنف (اختياري)', 'Special Instructions (Optional)')}
                  </span>
                </label>
                <textarea
                  rows={2}
                  maxLength={220}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t(
                    'مثال: بدون ثومية، زيادة مخلل، عيش صاج محمص زيادة...',
                    'e.g., No garlic sauce, extra pickles, extra toasted saj...'
                  )}
                  className="gb-input resize-none"
                />
              </div>

              {errorMsg && (
                <p className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/10 px-3 py-2 text-xs font-bold text-[#9E1C22]">
                  {errorMsg}
                </p>
              )}

              {/* Quantity & Add CTA */}
              <div className="flex items-center justify-between gap-4 border-t border-[#12100E]/10 pt-4">
                <div className="flex items-center gap-2 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] p-1">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FFFDF9] text-[#12100E] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
                    aria-label={t('إنقاص الكمية', 'Decrease quantity')}
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="font-mono-num w-8 text-center text-base font-extrabold">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FFFDF9] text-[#12100E] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
                    aria-label={t('زيادة الكمية', 'Increase quantity')}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0D0C0B] px-5 py-3 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>{t('أضف للسلة', 'Add to Cart')}</span>
                  <span className="font-mono-num">· {formatEgp(unitPrice * qty, lang)}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
