import { useEffect, useState } from 'react';
import { MessageSquarePlus, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { CATEGORY_IMAGES, formatEgp } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { MenuItem } from '../types';

interface ProductModalProps {
  product: MenuItem | null;
  onClose: () => void;
  onAddToCart: (product: MenuItem, qty: number, note: string) => void;
}

export default function ProductModal({ product, onClose, onAddToCart }: ProductModalProps) {
  const { lang, t } = useLanguage();
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (product) {
      setQty(1);
      setNote('');
    }
  }, [product]);

  if (!product) return null;

  const displayName = lang === 'en' ? product.nameEn || product.name : product.name;
  const displayDesc = lang === 'en' ? product.descEn || product.desc : product.desc;
  const displayUnit = lang === 'en' ? product.unitEn || product.unit : product.unit;

  const handleConfirm = () => {
    onAddToCart(product, qty, note);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D0C0B]/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-t-3xl border border-[#D4A43A]/30 bg-[#FFFDF9] text-[#12100E] shadow-2xl sm:rounded-2xl">
        {/* Top Visual */}
        <div className="relative h-48 w-full bg-[#171513] sm:h-56">
          <img
            src={CATEGORY_IMAGES[product.category]}
            alt={displayName}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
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
          <div className="absolute right-4 bottom-3 left-4 flex items-end justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-[#D4A43A]">{displayUnit}</span>
              <h3 className="text-lg font-extrabold text-[#FAF6EE] sm:text-xl">{displayName}</h3>
            </div>
            <span className="font-mono-num shrink-0 rounded-lg bg-[#D4A43A] px-3 py-1 text-sm font-extrabold text-[#0D0C0B]">
              {formatEgp(product.price, lang)}
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-5 p-5">
          <p className="text-sm leading-relaxed text-[#12100E]/75">{displayDesc}</p>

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
            <p className="mt-1 text-[11px] font-medium text-[#12100E]/55">
              {t(
                'لو أضفت نفس الصنف بملاحظة مختلفة سيُحفظ كسطر مستقل في السلة.',
                'Adding the same item with a different note saves it as a separate cart line.'
              )}
            </p>
          </div>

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
                onClick={() => setQty((q) => Math.min(50, q + 1))}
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
              <span className="font-mono-num">· {formatEgp(product.price * qty, lang)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
