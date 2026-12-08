import { formatEgp, PAYMENT_METHOD_LABELS, PAYMENT_METHOD_LABELS_EN } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { Order } from '../types';

interface ThermalReceipt80mmProps {
  order: Order | null;
  hotline: string;
}

export default function ThermalReceipt80mm({ order, hotline }: ThermalReceipt80mmProps) {
  const { lang, t } = useLanguage();

  if (!order) return null;

  const mapLink =
    order.deliveryMapLink ||
    (typeof order.deliveryLat === 'number' && typeof order.deliveryLng === 'number'
      ? `https://www.google.com/maps?q=${order.deliveryLat},${order.deliveryLng}`
      : '');

  return (
    <div className="print-only-receipt text-black">
      <div className="border-b border-dashed border-black pb-2 text-center">
        <p className="text-base font-black">{t('مطعم النمر', 'Al-Nimr Restaurant')}</p>
        <p className="text-[11px] font-bold">
          {t('الخط الساخن:', 'Hotline:')} {hotline}
        </p>
        <p className="text-[11px]">
          {lang === 'en' ? order.branchNameEn || order.branchName : order.branchName}
        </p>
      </div>

      <div className="space-y-0.5 border-b border-dashed border-black py-2 text-[11px]">
        <div className="flex justify-between">
          <span>{t('رقم الطلب:', 'Order #:')}</span>
          <strong className="font-mono-num">{order.code}</strong>
        </div>
        <div className="flex justify-between">
          <span>{t('التاريخ:', 'Date:')}</span>
          <span className="font-mono-num">
            {new Date(order.createdAt).toLocaleString(lang === 'en' ? 'en-US' : 'ar-EG', {
              dateStyle: 'short',
              timeStyle: 'short',
            })}
          </span>
        </div>
        <div className="flex justify-between">
          <span>{t('العميل:', 'Customer:')}</span>
          <strong>{order.customerName}</strong>
        </div>
        <div className="flex justify-between">
          <span>{t('الموبايل:', 'Phone:')}</span>
          <span className="font-mono-num">{order.phone}</span>
        </div>
        {order.landline && (
          <div className="flex justify-between">
            <span>{t('أرضي:', 'Landline:')}</span>
            <span className="font-mono-num">{order.landline}</span>
          </div>
        )}
      </div>

      <div className="border-b border-dashed border-black py-2 text-[11px]">
        <p className="mb-1 font-bold">{t('الأصناف:', 'Items:')}</p>
        <div className="space-y-1">
          {order.items.map((item, i) => (
            <div key={i}>
              <div className="flex justify-between font-bold">
                <span>
                  {item.qty}× {lang === 'en' ? item.nameEn || item.name : item.name}
                  {item.bogoFreeQty ? ` (+${item.bogoFreeQty} 1+1)` : ''}
                </span>
                <span className="font-mono-num">{formatEgp(item.price * item.qty, lang)}</span>
              </div>
              {item.note && <p className="text-[10px]">* {item.note}</p>}
            </div>
          ))}
        </div>
        {order.loyaltyRewardFreeItem && (
          <p className="mt-1 font-bold">
            + {t('هدية كارت الولاء:', 'Loyalty Gift:')}{' '}
            {lang === 'en' ? order.loyaltyRewardFreeItemEn : order.loyaltyRewardFreeItem} (0)
          </p>
        )}
      </div>

      <div className="space-y-0.5 border-b border-dashed border-black py-2 text-[11px]">
        <div className="flex justify-between">
          <span>{t('المجموع الفرعي:', 'Subtotal:')}</span>
          <span className="font-mono-num">{formatEgp(order.subtotal, lang)}</span>
        </div>
        <div className="flex justify-between">
          <span>{t('التوصيل:', 'Delivery:')}</span>
          <span className="font-mono-num">{formatEgp(order.deliveryFee, lang)}</span>
        </div>
        {(order.couponDiscount || 0) > 0 && (
          <div className="flex justify-between">
            <span>
              {t('خصم كوبون', 'Coupon')} ({order.couponCode}):
            </span>
            <span className="font-mono-num">-{formatEgp(order.couponDiscount || 0, lang)}</span>
          </div>
        )}
        {order.loyaltyDiscount > 0 && (
          <div className="flex justify-between">
            <span>{t('خصم كارت الولاء:', 'Loyalty Discount:')}</span>
            <span className="font-mono-num">-{formatEgp(order.loyaltyDiscount, lang)}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-black pt-1 text-sm font-black">
          <span>{t('الإجمالي:', 'TOTAL:')}</span>
          <span className="font-mono-num">{formatEgp(order.total, lang)}</span>
        </div>
        <div className="flex justify-between pt-0.5 text-[10px]">
          <span>{t('الدفع:', 'Payment:')}</span>
          <span>
            {lang === 'en'
              ? PAYMENT_METHOD_LABELS_EN[order.paymentMethod]
              : PAYMENT_METHOD_LABELS[order.paymentMethod]}
          </span>
        </div>
      </div>

      <div className="space-y-1 pt-2 text-[10px]">
        <p>
          <strong>{t('العنوان:', 'Address:')}</strong> {order.writtenAddress}
        </p>
        {order.deliveryZoneName && (
          <p>
            <strong>{t('المنطقة:', 'Zone:')}</strong> {order.deliveryZoneName}
          </p>
        )}
        {mapLink && (
          <p className="break-all">
            <strong>{t('رابط الخريطة:', 'Map Link:')}</strong> {mapLink}
          </p>
        )}
        {order.orderNotes && (
          <p>
            <strong>{t('ملاحظات:', 'Notes:')}</strong> {order.orderNotes}
          </p>
        )}
        <p className="pt-2 text-center font-bold">
          {t('شكراً لطلبك من مطعم النمر', 'Thank you for ordering from Al-Nimr Restaurant')}
        </p>
      </div>
    </div>
  );
}
