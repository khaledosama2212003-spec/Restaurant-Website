import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ExternalLink,
  Eye,
  Lock,
  MapPin,
  Phone,
  Search,
  ShieldAlert,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import {
  BRANCHES,
  formatEgp,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../data/restaurant';
import { useStore } from '../store/useStore';
import { Order, OrderStatus } from '../types';

interface CashierPageProps {
  onOpenAuth: () => void;
}

const NEXT_STATUS_MAP: Partial<Record<OrderStatus, Exclude<OrderStatus, 'cancelled'>>> = {
  new: 'preparing',
  preparing: 'delivering',
  delivering: 'delivered',
};

export default function CashierPage({ onOpenAuth }: CashierPageProps) {
  const {
    currentUser,
    orders,
    liveAlerts,
    dismissAlert,
    advanceOrderStatus,
    verifyOrderPayment,
    rejectOrderPayment,
  } = useStore();

  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [actionMsg, setActionMsg] = useState<string>('');

  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [verifyModalOrder, setVerifyModalOrder] = useState<Order | null>(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [rejectModalOrder, setRejectModalOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [modalError, setModalError] = useState('');

  const isAuthorized =
    currentUser && (currentUser.role === 'cashier' || currentUser.role === 'admin');

  const counts = useMemo(() => {
    return {
      all: orders.length,
      new: orders.filter((o) => o.status === 'new').length,
      preparing: orders.filter((o) => o.status === 'preparing').length,
      delivering: orders.filter((o) => o.status === 'delivering').length,
      delivered: orders.filter((o) => o.status === 'delivered').length,
      cancelled: orders.filter((o) => o.status === 'cancelled').length,
      pendingPayments: orders.filter(
        (o) =>
          o.paymentMethod !== 'cash' &&
          (o.paymentStatus === 'awaiting_verification' || o.paymentStatus === 'awaiting_payment')
      ).length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders
      .filter((o) => {
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (branchFilter !== 'all' && o.branchId !== branchFilter) return false;
        if (dateFilter && !o.createdAt.startsWith(dateFilter)) return false;
        if (!q) return true;
        return (
          o.code.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.phone.includes(q) ||
          (o.additionalPhone && o.additionalPhone.includes(q))
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, statusFilter, branchFilter, dateFilter, search]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <div className="rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-8">
          <Lock className="mx-auto h-10 w-10 text-[#9C6F14]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">لوحة الكاشير محمية</h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            سجّل دخولك بحساب الكاشير أو الإدارة لمتابعة الطلبات ومراجعة الدفعات اليدوية.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 rounded-xl bg-[#0D0C0B] px-6 py-3 text-sm font-extrabold text-[#D4A43A]"
          >
            تسجيل الدخول
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <div className="rounded-3xl border border-[#9E1C22]/25 bg-[#FFFDF9] p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#9E1C22]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">مش مسموح لك بالدخول</h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            هذه اللوحة مخصصة لحسابات الكاشير والإدارة المعتمدة فقط.
          </p>
        </div>
      </div>
    );
  }

  const handleAdvance = (order: Order) => {
    const next = NEXT_STATUS_MAP[order.status];
    if (!next) return;
    const res = advanceOrderStatus(order.id, next);
    if (!res.ok) {
      setActionMsg(res.error || 'تعذر تحديث الحالة.');
    } else {
      setActionMsg(`تم تحديث الطلب ${order.code} إلى «${ORDER_STATUS_LABELS[next]}»`);
      window.setTimeout(() => setActionMsg(''), 3000);
    }
  };

  const handleApprovePayment = () => {
    if (!verifyModalOrder) return;
    setModalError('');
    const res = verifyOrderPayment(verifyModalOrder.id, verifyNote);
    if (!res.ok) {
      setModalError(res.error || 'تعذر تأكيد الدفع.');
      return;
    }
    setVerifyModalOrder(null);
    setVerifyNote('');
  };

  const handleRejectPayment = () => {
    if (!rejectModalOrder) return;
    setModalError('');
    const res = rejectOrderPayment(rejectModalOrder.id, rejectReason);
    if (!res.ok) {
      setModalError(res.error || 'تعذر رفض الدفع.');
      return;
    }
    setRejectModalOrder(null);
    setRejectReason('');
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Live Alerts Banner */}
      {liveAlerts.length > 0 && (
        <div className="space-y-2">
          {liveAlerts.map((alert) => (
            <div
              key={alert.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold shadow-sm ${
                alert.type === 'order_cancelled'
                  ? 'border-[#9E1C22]/30 bg-[#9E1C22]/10 text-[#9E1C22]'
                  : 'border-[#D4A43A]/50 bg-[#0D0C0B] text-[#FAF6EE]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {alert.type === 'order_cancelled' ? (
                  <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
                ) : (
                  <Bell className="h-4.5 w-4.5 shrink-0 text-[#D4A43A]" />
                )}
                <div>
                  <span className="font-extrabold">{alert.title}</span>
                  <span className="mx-2 opacity-50">·</span>
                  <span>{alert.detail}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissAlert(alert.id)}
                className="rounded-lg p-1 hover:bg-black/10"
                aria-label="إغلاق التنبيه"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#9C6F14]">
            <Store className="h-4 w-4" />
            <span>متابعة لحظية بدون تحديث · {currentUser.name}</span>
          </p>
          <h1 className="mt-1 text-2xl font-black text-[#12100E]">لوحة الكاشير</h1>
        </div>
        <p className="rounded-xl border border-[#12100E]/12 bg-[#FFFDF9] px-3.5 py-2 text-xs font-bold text-[#12100E]/75">
          إلغاء الطلب صلاحية العميل أو الإدارة فقط
        </p>
      </div>

      {/* KPI Counter Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {[
          { id: 'all', label: 'كل الطلبات', value: counts.all },
          { id: 'new', label: 'جديد', value: counts.new },
          { id: 'preparing', label: 'قيد التحضير', value: counts.preparing },
          { id: 'delivering', label: 'مع المندوب', value: counts.delivering },
          { id: 'delivered', label: 'مكتمل', value: counts.delivered },
          { id: 'cancelled', label: 'ملغي', value: counts.cancelled },
        ].map((kpi) => {
          const active = statusFilter === kpi.id;
          return (
            <button
              key={kpi.id}
              type="button"
              onClick={() => setStatusFilter(kpi.id as OrderStatus | 'all')}
              className={`rounded-2xl border p-3 text-right transition ${
                active
                  ? 'border-[#D4A43A] bg-[#0D0C0B] text-[#FAF6EE]'
                  : 'border-[#12100E]/10 bg-[#FFFDF9] text-[#12100E] hover:border-[#D4A43A]'
              }`}
            >
              <p className={`text-[11px] font-bold ${active ? 'text-[#D4A43A]' : 'text-[#12100E]/60'}`}>
                {kpi.label}
              </p>
              <p className="font-mono-num mt-1 text-xl font-black">{kpi.value}</p>
            </button>
          );
        })}

        <div className="rounded-2xl border border-[#D4A43A]/45 bg-[#D4A43A]/14 p-3 text-right">
          <p className="text-[11px] font-extrabold text-[#9C6F14]">دفعات للمراجعة</p>
          <p className="font-mono-num mt-1 text-xl font-black text-[#12100E]">
            {counts.pendingPayments}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#12100E]/45" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بكود الطلب، اسم العميل، أو رقم الموبايل..."
            className="gb-input pr-9"
          />
        </div>

        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="gb-input"
        >
          <option value="all">كل الفروع</option>
          {BRANCHES.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="gb-input font-mono-num"
        />
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-[#D4A43A]/40 bg-[#0D0C0B] px-4 py-2.5 text-xs font-extrabold text-[#D4A43A]">
          {actionMsg}
        </div>
      )}

      {/* Orders Feed */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-10 text-center text-sm font-bold text-[#12100E]/60">
          لا توجد طلبات مطابقة للفلاتر الحالية.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const nextStatus = NEXT_STATUS_MAP[order.status];
            const isManualPay =
              order.paymentMethod === 'vodafone_cash' ||
              order.paymentMethod === 'instapay' ||
              order.paymentMethod === 'online_card';
            const canVerifyPay =
              isManualPay &&
              order.paymentStatus !== 'verified' &&
              (order.paymentStatus !== 'rejected' || currentUser.role === 'admin');

            return (
              <div
                key={order.id}
                className="space-y-4 rounded-2xl border border-[#12100E]/12 bg-[#FFFDF9] p-5"
              >
                {/* Top Summary Row */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#12100E]/10 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-lg font-black text-[#9C6F14]">
                        {order.code}
                      </span>
                      <span className="text-xs font-bold text-[#12100E]">· {order.branchName}</span>
                      <span
                        className={`text-xs font-extrabold ${
                          order.status === 'cancelled'
                            ? 'text-[#9E1C22]'
                            : order.status === 'delivered'
                            ? 'text-[#1B6B3A]'
                            : 'text-[#9C6F14]'
                        }`}
                      >
                        · {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#12100E]/65">
                      العميل: <strong className="text-[#12100E]">{order.customerName}</strong> ·{' '}
                      {new Date(order.createdAt).toLocaleString('ar-EG', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`tel:${order.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3 py-2 text-xs font-extrabold text-[#D4A43A]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span className="font-mono-num">{order.phone}</span>
                    </a>
                    {order.additionalPhone && (
                      <a
                        href={`tel:${order.additionalPhone}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2 text-xs font-extrabold text-[#12100E]"
                        title="رقم تواصل إضافي"
                      >
                        <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
                        <span className="font-mono-num">{order.additionalPhone}</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Cancelled Banner */}
                {order.status === 'cancelled' && (
                  <div className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/8 p-3 text-xs font-bold text-[#9E1C22]">
                    ملغي ({order.cancelledByRole === 'admin' ? 'الإدارة' : 'العميل'} —{' '}
                    {order.cancelledByName}): {order.cancelReason}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Items & Address */}
                  <div className="space-y-3 lg:col-span-7">
                    <div className="rounded-xl border border-[#12100E]/8 bg-[#FAF6EE] p-3.5">
                      <p className="mb-2 text-xs font-extrabold text-[#12100E]/65">الأصناف والملاحظات</p>
                      <div className="space-y-2">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="text-xs">
                            <div className="flex justify-between font-extrabold text-[#12100E]">
                              <span>
                                <span className="font-mono-num text-[#9C6F14]">{item.qty}×</span>{' '}
                                {item.name}
                              </span>
                              <span className="font-mono-num">{formatEgp(item.price * item.qty)}</span>
                            </div>
                            {item.note && (
                              <p className="mt-0.5 font-bold text-[#9C6F14]">
                                ملاحظة: {item.note}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                      {order.orderNotes && (
                        <p className="mt-2.5 border-t border-[#12100E]/10 pt-2 text-xs font-bold text-[#12100E]/80">
                          ملاحظة عامة: {order.orderNotes}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#12100E]/8 bg-[#FAF6EE] p-3.5 text-xs">
                      <p className="flex items-start gap-1.5 font-bold text-[#12100E]">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#9C6F14]" />
                        <span>{order.writtenAddress}</span>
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
                            className="mt-2 inline-flex items-center gap-1 font-extrabold text-[#9C6F14] hover:underline"
                          >
                            <span>
                              فتح موقع الدبوس على الخريطة ({order.deliveryLat.toFixed(5)},{' '}
                              {order.deliveryLng.toFixed(5)})
                            </span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                    </div>
                  </div>

                  {/* Payment Verification Card */}
                  <div className="space-y-3 rounded-xl border border-[#D4A43A]/35 bg-[#FAF6EE] p-4 lg:col-span-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#12100E]">
                        {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                      </span>
                      <span
                        className={`text-xs font-black ${
                          order.paymentStatus === 'verified'
                            ? 'text-[#1B6B3A]'
                            : order.paymentStatus === 'rejected'
                            ? 'text-[#9E1C22]'
                            : 'text-[#9C6F14]'
                        }`}
                      >
                        {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#12100E]/65">المبلغ المطلوب</span>
                        <span className="font-mono-num font-black text-[#12100E]">
                          {formatEgp(order.total)}
                        </span>
                      </div>
                      {isManualPay && (
                        <>
                          <div className="flex justify-between">
                            <span className="text-[#12100E]/65">الرقم المحوّل منه</span>
                            <span className="font-mono-num font-bold text-[#12100E]">
                              {order.paymentSenderPhone || '—'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#12100E]/65">رقم العملية / المرجع</span>
                            <span className="font-mono-num font-bold text-[#12100E]">
                              {order.paymentRefNumber || order.gatewayTransactionRef || '—'}
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {order.paymentReceiptDataUrl && (
                      <button
                        type="button"
                        onClick={() => setReceiptPreview(order.paymentReceiptDataUrl!)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#12100E]/15 bg-[#FFFDF9] py-2 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#9C6F14]" />
                        <span>معاينة صورة إيصال الدفع</span>
                      </button>
                    )}

                    {order.paymentVerifiedByName && (
                      <p className="text-[11px] font-semibold text-[#12100E]/65">
                        راجعه: <strong>{order.paymentVerifiedByName}</strong>
                        {order.paymentRejectionReason ? ` — سبب الرفض: ${order.paymentRejectionReason}` : ''}
                      </p>
                    )}

                    {canVerifyPay && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setVerifyModalOrder(order);
                            setVerifyNote('');
                            setModalError('');
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#0D0C0B] py-2 text-xs font-extrabold text-[#D4A43A]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>تأكيد الدفع</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectModalOrder(order);
                            setRejectReason('');
                            setModalError('');
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#9E1C22]/30 bg-[#9E1C22]/8 py-2 text-xs font-extrabold text-[#9E1C22] hover:bg-[#9E1C22] hover:text-white"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>رفض الدفع</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Order Action Bar */}
                {nextStatus && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#12100E]/10 pt-3">
                    <span className="text-xs font-semibold text-[#12100E]/60">
                      الخطوة التالية في المطبخ والتوصيل:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdvance(order)}
                      className="rounded-xl bg-[#D4A43A] px-5 py-2.5 text-xs font-black text-[#0D0C0B] transition hover:bg-[#E5B84B]"
                    >
                      تحويل إلى: {ORDER_STATUS_LABELS[nextStatus]}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Receipt Image Lightbox */}
      {receiptPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/85 p-4"
          onClick={() => setReceiptPreview(null)}
        >
          <div
            className="relative max-w-lg overflow-hidden rounded-2xl border border-[#D4A43A]/40 bg-[#0D0C0B] p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setReceiptPreview(null)}
              className="mb-2 inline-flex items-center gap-1 rounded-lg bg-[#D4A43A] px-3 py-1 text-xs font-extrabold text-[#0D0C0B]"
            >
              <X className="h-3.5 w-3.5" />
              <span>إغلاق</span>
            </button>
            <img
              src={receiptPreview}
              alt="إيصال الدفع المرفوع"
              className="max-h-[75vh] w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Verify Payment Modal */}
      {verifyModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#D4A43A]/35 bg-[#FFFDF9] p-5 shadow-2xl">
            <h2 className="text-base font-black text-[#12100E]">
              تأكيد استلام الدفع للطلب {verifyModalOrder.code}
            </h2>
            <p className="mt-1 text-xs text-[#12100E]/65">
              المبلغ: <strong className="font-mono-num">{formatEgp(verifyModalOrder.total)}</strong> ·{' '}
              {PAYMENT_METHOD_LABELS[verifyModalOrder.paymentMethod]}
            </p>
            <div className="mt-4">
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                ملاحظة المراجعة (اختياري)
              </label>
              <input
                type="text"
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="مثال: تم التحقق من وصول المبلغ على المحفظة"
                className="gb-input"
              />
            </div>
            {modalError && <p className="mt-2 text-xs font-bold text-[#9E1C22]">{modalError}</p>}
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={handleApprovePayment}
                className="flex-1 rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A]"
              >
                اعتماد وتأكيد الدفع
              </button>
              <button
                type="button"
                onClick={() => setVerifyModalOrder(null)}
                className="flex-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-2.5 text-xs font-extrabold text-[#12100E]"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Payment Modal */}
      {rejectModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#9E1C22]/30 bg-[#FFFDF9] p-5 shadow-2xl">
            <h2 className="text-base font-black text-[#12100E]">
              رفض تأكيد الدفع للطلب {rejectModalOrder.code}
            </h2>
            <div className="mt-4">
              <label className="mb-1 block text-xs font-bold text-[#12100E]">
                سبب الرفض <span className="text-[#9E1C22]">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="مثال: المبلغ المحول ناقص أو صورة الإيصال غير واضحة"
                className="gb-input resize-none"
              />
            </div>
            {modalError && <p className="mt-2 text-xs font-bold text-[#9E1C22]">{modalError}</p>}
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={handleRejectPayment}
                className="flex-1 rounded-xl bg-[#9E1C22] py-2.5 text-xs font-extrabold text-white"
              >
                تأكيد الرفض
              </button>
              <button
                type="button"
                onClick={() => setRejectModalOrder(null)}
                className="flex-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-2.5 text-xs font-extrabold text-[#12100E]"
              >
                تراجع
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
