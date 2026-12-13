import { useState } from 'react';
import {
  Award,
  ClipboardList,
  Clock,
  ExternalLink,
  MapPin,
  Phone,
  ShoppingBag,
  Star,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import OrderStatusTracker from '../components/OrderStatusTracker';
import {
  BRAND,
  formatEgp,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_LABELS_EN,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_LABELS_EN,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_LABELS_EN,
} from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { AppPage, Order } from '../types';

interface OrdersPageProps {
  onNavigate: (page: AppPage) => void;
  onOpenAuth: () => void;
  onRateOrder: (order: Order) => void;
}

export default function OrdersPage({ onNavigate, onOpenAuth, onRateOrder }: OrdersPageProps) {
  const { currentUser, myOrders, restaurantSettings, cancelOrder } = useStore();
  const { lang, t } = useLanguage();
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');

  const hotline = restaurantSettings.hotline || BRAND.hotline;

  if (!currentUser && myOrders.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-12 text-center">
        <div className="rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-8">
          <ClipboardList className="mx-auto h-10 w-10 text-[#9C6F14]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">
            {t('متابعة طلباتي', 'My Orders')}
          </h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            {t(
              'سجّل دخولك لمتابعة حالة طلباتك لحظياً من لحظة الاستلام وحتى التوصيل.',
              'Sign in to track your orders live from received to delivered.'
            )}
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 rounded-xl bg-[#0D0C0B] px-6 py-3 text-sm font-extrabold text-[#D4A43A]"
          >
            {t('تسجيل الدخول', 'Sign In')}
          </button>
        </div>
      </div>
    );
  }

  const handleConfirmCancel = () => {
    if (!cancellingOrder) return;
    setCancelError('');
    const res = cancelOrder(cancellingOrder.id, cancelReason);
    if (!res.ok) {
      setCancelError(res.error || t('تعذر إلغاء الطلب.', 'Could not cancel order.'));
      return;
    }
    setCancellingOrder(null);
    setCancelReason('');
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-[#9C6F14]">
            {t('تحديث لحظي تلقائي', 'Live Automatic Updates')}
          </p>
          <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">
            {t('طلباتي', 'My Orders')}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('menu')}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-4 py-2.5 text-xs font-extrabold text-[#D4A43A]"
        >
          <ShoppingBag className="h-4 w-4" />
          <span>{t('طلب جديد', 'New Order')}</span>
        </button>
      </div>

      {myOrders.length === 0 ? (
        <div className="rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-10 text-center">
          <p className="text-base font-extrabold text-[#12100E]">
            {t('لا توجد طلبات مسجلة على حسابك بعد', 'No orders on your account yet')}
          </p>
          <p className="mt-1 text-xs text-[#12100E]/60">
            {t(
              'ابدأ بطلبك الأول من المنيو وسيتحدث تتبع الطلب هنا مباشرة.',
              'Place your first order from the menu and track it live here.'
            )}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="mt-4 rounded-xl bg-[#D4A43A] px-5 py-2.5 text-xs font-extrabold text-[#0D0C0B]"
          >
            {t('افتح المنيو', 'Open Menu')}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {myOrders.map((order) => {
            const canCustomerCancel = order.status === 'new' || order.status === 'preparing';

            const statusLabel =
              lang === 'en' ? ORDER_STATUS_LABELS_EN[order.status] : ORDER_STATUS_LABELS[order.status];
            const payMethodLabel =
              lang === 'en'
                ? PAYMENT_METHOD_LABELS_EN[order.paymentMethod]
                : PAYMENT_METHOD_LABELS[order.paymentMethod];
            const payStatusLabel =
              lang === 'en'
                ? PAYMENT_STATUS_LABELS_EN[order.paymentStatus]
                : PAYMENT_STATUS_LABELS[order.paymentStatus];
            const branchLabel =
              lang === 'en' ? order.branchNameEn || order.branchName : order.branchName;
            const isPickup = order.orderType === 'pickup';

            return (
              <article
                key={order.id}
                className="space-y-4 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#12100E]/10 pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-base font-black text-[#9C6F14]">
                        {order.code}
                      </span>
                      <span className="text-xs font-bold text-[#12100E]/55">·</span>
                      <span className="text-xs font-bold text-[#12100E]">{branchLabel}</span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#FAF6EE] px-2 py-0.5 text-[11px] font-extrabold text-[#9C6F14]">
                        {isPickup ? <Store className="h-3 w-3" /> : <Truck className="h-3 w-3" />}
                        <span>
                          {isPickup ? t('استلام من المطعم', 'Pickup') : t('دليفري', 'Delivery')}
                        </span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#12100E]/60">
                      {new Date(order.createdAt).toLocaleString(lang === 'en' ? 'en-US' : 'ar-EG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}{' '}
                      · {t('الحالة:', 'Status:')} <strong>{statusLabel}</strong>
                    </p>
                  </div>

                  <div className={lang === 'en' ? 'text-right' : 'text-left'}>
                    <p className="font-mono-num text-lg font-black text-[#12100E]">
                      {formatEgp(order.total, lang)}
                    </p>
                    <p className="text-[11px] font-bold text-[#9C6F14]">
                      {payMethodLabel} · {payStatusLabel}
                    </p>
                  </div>
                </div>

                {/* Closed-hours order pending confirmation banner (#4) */}
                {order.placedWhileClosed && order.status === 'new' && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-50 px-3.5 py-2.5 text-xs font-extrabold text-amber-900">
                    <Clock className="h-4 w-4 shrink-0" />
                    <span>
                      {t(
                        'بانتظار تأكيد المطعم — سيتم التواصل معك عند الافتتاح لتأكيد طلبك.',
                        'Awaiting restaurant confirmation — we will contact you when we open.'
                      )}
                    </span>
                  </div>
                )}

                {/* Animated Status Tracker */}
                <OrderStatusTracker order={order} />

                {/* Customer & Order Meta Summary (#28) */}
                <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[#12100E]/8 bg-[#FAF6EE] p-3.5 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-[#12100E]/55">{t('العميل:', 'Customer:')}</span>{' '}
                    <strong className="text-[#12100E]">{order.customerName}</strong>
                  </div>
                  <div>
                    <span className="text-[#12100E]/55">{t('الهاتف:', 'Phone:')}</span>{' '}
                    <strong dir="ltr" className="font-mono-num text-[#12100E]">
                      {order.phone}
                    </strong>
                    {order.whatsappNumber && (
                      <span className="text-[#12100E]/65" dir="ltr">
                        {' '}
                        (WA: {order.whatsappNumber})
                      </span>
                    )}
                  </div>
                  {order.deliveryZoneName && !isPickup && (
                    <div>
                      <span className="text-[#12100E]/55">{t('المنطقة:', 'Zone:')}</span>{' '}
                      <strong className="text-[#12100E]">{order.deliveryZoneName}</strong>
                    </div>
                  )}
                  {order.deliveryEta && !isPickup && (
                    <div>
                      <span className="text-[#12100E]/55">{t('وقت التوصيل المتوقع:', 'ETA:')}</span>{' '}
                      <strong className="text-[#1B6B3A]">{order.deliveryEta}</strong>
                    </div>
                  )}
                  {isPickup && order.pickupTime && (
                    <div>
                      <span className="text-[#12100E]/55">{t('موعد الاستلام:', 'Pickup Time:')}</span>{' '}
                      <strong className="font-mono-num text-[#12100E]">{order.pickupTime}</strong>
                    </div>
                  )}
                  {order.orderNotes && (
                    <div className="sm:col-span-2">
                      <span className="text-[#12100E]/55">{t('ملاحظات:', 'Notes:')}</span>{' '}
                      <strong className="text-[#12100E]">{order.orderNotes}</strong>
                    </div>
                  )}
                </div>

                {/* Loyalty Card Reward Banner if applied */}
                {order.loyaltyRewardUsed && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#D4A43A]/45 bg-[#0D0C0B] px-3.5 py-2.5 text-xs font-bold text-[#D4A43A]">
                    <Award className="h-4 w-4 shrink-0" />
                    <span>
                      {t('تم تطبيق هدية كارت الولاء:', 'Loyalty Card Reward Applied:')}{' '}
                      {lang === 'en'
                        ? order.loyaltyRewardAppliedEn || order.loyaltyRewardApplied
                        : order.loyaltyRewardApplied}
                      {order.loyaltyDiscount > 0
                        ? ` (-${formatEgp(order.loyaltyDiscount, lang)})`
                        : ''}
                    </span>
                  </div>
                )}

                {/* Payment Rejection Notice if any */}
                {order.paymentStatus === 'rejected' && order.paymentRejectionReason && (
                  <div className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/8 p-3 text-xs font-bold text-[#9E1C22]">
                    {t('تم رفض تأكيد الدفع:', 'Payment verification rejected:')}{' '}
                    {order.paymentRejectionReason} — {t('يرجى التواصل على', 'Please call')}{' '}
                    {hotline}.
                  </div>
                )}

                {/* Items with their Special Notes + Totals Breakdown */}
                <div className="space-y-2 rounded-2xl border border-[#12100E]/8 bg-[#FAF6EE] p-4">
                  <h3 className="text-xs font-extrabold text-[#12100E]/70">
                    {t('تفاصيل الأصناف والحساب', 'Order Items & Breakdown')}
                  </h3>
                  {order.items.map((item, idx) => (
                    <div
                      key={`${item.productId}-${idx}`}
                      className="border-b border-[#12100E]/8 pb-2 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between text-xs font-extrabold text-[#12100E]">
                        <span>
                          <span className="font-mono-num text-[#9C6F14]">{item.qty}×</span>{' '}
                          {lang === 'en' ? item.nameEn || item.name : item.name}
                          {item.bogoFreeQty ? ` (+${item.bogoFreeQty} 1+1)` : ''}
                        </span>
                        <span className="font-mono-num">
                          {formatEgp(item.price * item.qty, lang)}
                        </span>
                      </div>
                      {item.note && (
                        <p className="mt-1 text-[11px] font-semibold text-[#9C6F14]">
                          {t('ملاحظة الصنف:', 'Note:')} {item.note}
                        </p>
                      )}
                    </div>
                  ))}
                  <div className="space-y-1 border-t border-[#12100E]/10 pt-2 text-[11px] font-bold text-[#12100E]/75">
                    <div className="flex justify-between">
                      <span>{t('المجموع الفرعي:', 'Subtotal:')}</span>
                      <span className="font-mono-num">{formatEgp(order.subtotal, lang)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>{t('رسوم التوصيل:', 'Delivery Fee:')}</span>
                      <span className="font-mono-num">{formatEgp(order.deliveryFee, lang)}</span>
                    </div>
                    {(order.couponDiscount || 0) > 0 && (
                      <div className="flex justify-between text-[#1B6B3A]">
                        <span>
                          {t('خصم الكوبون:', 'Coupon Discount:')} ({order.couponCode})
                        </span>
                        <span className="font-mono-num">-{formatEgp(order.couponDiscount || 0, lang)}</span>
                      </div>
                    )}
                    {order.loyaltyDiscount > 0 && (
                      <div className="flex justify-between text-[#1B6B3A]">
                        <span>{t('خصم كارت الولاء:', 'Loyalty Discount:')}</span>
                        <span className="font-mono-num">-{formatEgp(order.loyaltyDiscount, lang)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Delivery Address & Actions */}
                <div className="flex flex-col justify-between gap-3 pt-1 text-xs sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1 text-[#12100E]/75">
                    <p className="flex items-start gap-1.5 font-semibold">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9C6F14]" />
                      <span className="break-words">{order.writtenAddress}</span>
                    </p>
                    {typeof order.deliveryLat === 'number' &&
                      typeof order.deliveryLng === 'number' && (
                        <a
                          href={
                            order.deliveryMapLink ||
                            `https://www.google.com/maps?q=${order.deliveryLat},${order.deliveryLng}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[#9C6F14] hover:underline"
                        >
                          <span>
                            {t('عرض الدبوس على الخريطة', 'View Pin on Map')} (
                            {order.deliveryLat.toFixed(4)}, {order.deliveryLng.toFixed(4)})
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {order.status === 'delivered' && !order.isRated && (
                      <button
                        type="button"
                        onClick={() => onRateOrder(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-3.5 py-2 text-xs font-extrabold text-[#0D0C0B] transition hover:bg-[#E5B84B]"
                      >
                        <Star className="h-3.5 w-3.5 fill-[#0D0C0B]" />
                        <span>{t('قيم الأكل', 'Rate Food')}</span>
                      </button>
                    )}

                    <a
                      href={`tel:${hotline}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3.5 py-2 text-xs font-extrabold text-[#12100E]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
                      <span>{t(`اتصال ${hotline}`, `Call ${hotline}`)}</span>
                    </a>

                    {canCustomerCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancellingOrder(order);
                          setCancelReason('');
                          setCancelError('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#9E1C22]/30 bg-[#9E1C22]/8 px-3.5 py-2 text-xs font-extrabold text-[#9E1C22] transition hover:bg-[#9E1C22] hover:text-white"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>{t('إلغاء الطلب', 'Cancel Order')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Customer Cancellation Modal */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#D4A43A]/30 bg-[#FFFDF9] p-5 shadow-2xl">
            <h2 className="text-base font-black text-[#12100E]">
              {t(`إلغاء الطلب ${cancellingOrder.code}`, `Cancel Order ${cancellingOrder.code}`)}
            </h2>
            <p className="mt-1 text-xs text-[#12100E]/65">
              {t(
                'لا يتم حذف الطلب من السجل؛ يتحول إلى «ملغي» مع حفظ السبب ولا يُحسب في أختام كارت الولاء.',
                'Cancelled orders remain in history as Cancelled and do not count toward Loyalty Card stamps.'
              )}
            </p>
            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-bold text-[#12100E]">
                {t('سبب الإلغاء', 'Cancellation Reason')} <span className="text-[#9E1C22]">*</span>
              </label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder={t(
                  'اكتب سبب الإلغاء (4 أحرف على الأقل)...',
                  'Enter cancellation reason (at least 4 characters)...'
                )}
                className="gb-input resize-none"
              />
            </div>
            {cancelError && (
              <p className="mt-2 text-xs font-bold text-[#9E1C22]">{cancelError}</p>
            )}
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="flex-1 rounded-xl bg-[#9E1C22] py-2.5 text-xs font-extrabold text-white hover:bg-[#801419]"
              >
                {t('تأكيد إلغاء الطلب', 'Confirm Cancellation')}
              </button>
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="flex-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-2.5 text-xs font-extrabold text-[#12100E]"
              >
                {t('تراجع', 'Back')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
