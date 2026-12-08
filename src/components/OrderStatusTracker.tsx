import { CheckCircle2, ChefHat, Clock, PackageCheck, Truck, XCircle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { Order, OrderStatus } from '../types';

interface OrderStatusTrackerProps {
  order: Order;
}

const STAGES: {
  key: Exclude<OrderStatus, 'cancelled'>;
  label: string;
  englishLabel: string;
  icon: typeof Clock;
}[] = [
  { key: 'new', label: 'تم الاستلام', englishLabel: 'Received', icon: Clock },
  { key: 'preparing', label: 'قيد التجهيز', englishLabel: 'Preparing', icon: ChefHat },
  { key: 'delivering', label: 'مع الدليفري', englishLabel: 'With Delivery', icon: Truck },
  { key: 'delivered', label: 'تم التوصيل', englishLabel: 'Delivered', icon: PackageCheck },
];

export default function OrderStatusTracker({ order }: OrderStatusTrackerProps) {
  const { lang, t } = useLanguage();

  if (order.status === 'cancelled') {
    return (
      <div className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/8 p-4">
        <div className="flex items-center gap-2.5 text-[#9E1C22]">
          <XCircle className="h-5 w-5 shrink-0" />
          <div>
            <p className="text-sm font-extrabold">
              {t('تم إلغاء هذا الطلب', 'This order was cancelled')}
            </p>
            {order.cancelReason && (
              <p className="mt-0.5 text-xs font-semibold text-[#9E1C22]/85">
                {t('السبب:', 'Reason:')} {order.cancelReason}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const currentIndex = Math.max(
    0,
    STAGES.findIndex((s) => s.key === order.status)
  );
  const progressPercent = (currentIndex / (STAGES.length - 1)) * 100;

  return (
    <div className="rounded-xl border border-[#D4A43A]/25 bg-[#FAF6EE] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
        <span className="text-[#12100E]">
          {t('تتبع حالة الطلب لحظياً', 'Live Order Status Tracker')}
        </span>
        <span className="text-[#9C6F14]">
          {t('المرحلة الحالية:', 'Current Stage:')}{' '}
          {lang === 'en' ? STAGES[currentIndex]?.englishLabel : STAGES[currentIndex]?.label}
        </span>
      </div>

      {/* Animated Progress Track */}
      <div className="relative mb-5 h-2 w-full overflow-hidden rounded-full bg-[#12100E]/10">
        <div
          className={`relative h-full rounded-full ${
            lang === 'en' ? 'bg-gradient-to-r' : 'bg-gradient-to-l'
          } from-[#D4A43A] to-[#9C6F14] transition-all duration-700 ease-out`}
          style={{ width: `${Math.max(8, progressPercent)}%` }}
        >
          {order.status !== 'delivered' && (
            <span className="animate-shimmer absolute inset-0 bg-gradient-to-l from-transparent via-white/45 to-transparent" />
          )}
        </div>
      </div>

      {/* Stage Steps */}
      <div className="grid grid-cols-4 gap-2">
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const isCompleted =
            idx < currentIndex || (idx === currentIndex && order.status === 'delivered');
          const isCurrent = idx === currentIndex && order.status !== 'delivered';
          const logEntry = order.statusHistory.find((h) => h.status === stage.key);

          return (
            <div key={stage.key} className="flex flex-col items-center text-center">
              <div className="relative flex items-center justify-center">
                {isCurrent && (
                  <span className="animate-gold-pulse absolute -inset-1.5 rounded-full bg-[#D4A43A]/45" />
                )}
                <div
                  className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all duration-300 ${
                    isCompleted
                      ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]'
                      : isCurrent
                      ? 'border-[#D4A43A] bg-[#D4A43A] text-[#0D0C0B] shadow-md'
                      : 'border-[#12100E]/15 bg-[#FFFDF9] text-[#12100E]/35'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    <Icon className="h-4.5 w-4.5" />
                  )}
                </div>
              </div>

              <span
                className={`mt-2 text-[11px] font-extrabold leading-tight sm:text-xs ${
                  isCompleted || isCurrent ? 'text-[#12100E]' : 'text-[#12100E]/45'
                }`}
              >
                {lang === 'en' ? stage.englishLabel : stage.label}
              </span>
              <span className="font-mono-num mt-0.5 text-[10px] font-semibold text-[#12100E]/55">
                {logEntry
                  ? new Date(logEntry.at).toLocaleTimeString(lang === 'en' ? 'en-US' : 'ar-EG', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : lang === 'en'
                  ? stage.label
                  : stage.englishLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
