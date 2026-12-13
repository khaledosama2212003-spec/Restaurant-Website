import React, { useState } from 'react';
import { ExternalLink, MapPin, Star, X } from 'lucide-react';
import { BRAND } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { Order } from '../types';

interface FoodRatingModalProps {
  order: Order | null;
  onClose: () => void;
  onSubmit: (orderId: string, rating: number, comment: string) => { ok: boolean; error?: string };
}

export default function FoodRatingModal({ order, onClose, onSubmit }: FoodRatingModalProps) {
  const { branches } = useStore();
  const { lang, t } = useLanguage();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');

  if (!order) return null;

  const branchObj = branches.find((b) => b.id === order.branchId);
  const googleMapsLink = branchObj?.branch_maps_link || BRAND.googleMapsListingUrl;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = onSubmit(order.id, rating, comment);
    if (!res.ok) {
      setError(res.error || t('تعذر إرسال التقييم.', 'Failed to submit rating.'));
      return;
    }
    setRating(5);
    setComment('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#D4A43A]/40 bg-[#FFFDF9] text-[#12100E] shadow-2xl">
        <div className="flex items-center justify-between bg-[#0D0C0B] px-5 py-4 text-[#FAF6EE]">
          <div>
            <p className="text-xs font-bold text-[#D4A43A]">
              {t(`تم توصيل الطلب ${order.code}`, `Order ${order.code} Delivered`)}
            </p>
            <h2 className="mt-0.5 text-lg font-black">{t('قيم تجربتك معنا', 'Rate Your Experience')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#FAF6EE]/70 hover:bg-white/10 hover:text-white"
            aria-label={t('إغلاق', 'Close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Primary Google Maps Review CTA linked to the branch (#13) */}
          <a
            href={googleMapsLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D4A43A] px-4 py-3 text-sm font-black text-[#0D0C0B] shadow-sm transition hover:bg-[#E5B84B]"
          >
            <MapPin className="h-4.5 w-4.5" />
            <span>{t('قيمنا على خرائط جوجل', 'Rate Us on Google Maps')}</span>
            <ExternalLink className="h-4 w-4" />
          </a>

          <p className="text-center text-xs font-semibold text-[#12100E]/70">
            {t(
              `أو شاركنا تقييمك للفرع (${lang === 'en' ? order.branchNameEn || order.branchName : order.branchName}) على الموقع:`,
              `Or leave your rating for (${order.branchNameEn || order.branchName}) right here:`
            )}
          </p>

          <div className="rounded-2xl bg-[#FAF6EE] p-3 text-xs">
            <p className="mb-1 font-extrabold text-[#12100E]/75">
              {t('الأصناف في هذا الطلب:', 'Items in this order:')}
            </p>
            <p className="font-bold text-[#12100E]">
              {order.items
                .map((i) => (lang === 'en' ? i.nameEn || i.name : i.name))
                .join(' · ')}
            </p>
          </div>

          <div className="flex items-center justify-center gap-2 py-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className="rounded-xl p-1.5 transition hover:scale-110"
                aria-label={`${star} stars`}
              >
                <Star
                  className={`h-8 w-8 ${
                    star <= rating ? 'fill-[#D4A43A] text-[#D4A43A]' : 'text-[#12100E]/20'
                  }`}
                />
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
              {t('تعليقك على الطعم والتوصيل (اختياري)', 'Your Comment (Optional)')}
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t(
                'مثال: الأكل وصل سخن ومظبوط جداً...',
                'e.g., Food arrived hot and delicious...'
              )}
              className="gb-input resize-none"
            />
          </div>

          {error && <p className="text-xs font-bold text-[#9E1C22]">{error}</p>}

          <div className="flex gap-2.5">
            <button
              type="submit"
              className="flex-1 rounded-xl bg-[#0D0C0B] py-3 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
            >
              {t('إرسال التقييم', 'Submit Rating')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-4 py-3 text-xs font-bold text-[#12100E]"
            >
              {t('لاحقاً', 'Later')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
