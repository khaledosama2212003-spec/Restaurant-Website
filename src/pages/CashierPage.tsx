import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  Search,
  ShieldAlert,
  Store,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import ThermalReceipt80mm from '../components/ThermalReceipt80mm';
import {
  BRAND,
  formatEgp,
  getCustomerWhatsAppUrl,
  maskPhoneForRole,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_LABELS_EN,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_LABELS_EN,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_LABELS_EN,
} from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { hasPermission, useStore } from '../store/useStore';
import { AppPage, Order, OrderStatus } from '../types';
import { resolvePosPermissions } from '../pos/posTypes';
import {
  downloadOrdersReportExcel,
  downloadReservationsReportExcel,
} from '../utils/excelExport';

interface CashierPageProps {
  onOpenAuth: () => void;
  onNavigate?: (page: AppPage) => void;
}

const NEXT_STATUS_MAP: Partial<Record<OrderStatus, Exclude<OrderStatus, 'cancelled'>>> = {
  new: 'preparing',
  preparing: 'delivering',
  delivering: 'delivered',
};

export default function CashierPage({ onOpenAuth, onNavigate }: CashierPageProps) {
  const {
    currentUser,
    usersList,
    branches,
    orders,
    deliveryDrivers,
    tables,
    reservations,
    restaurantSettings,
    liveAlerts,
    dismissAlert,
    advanceOrderStatus,
    confirmClosedOrder,
    assignOrderToDelivery,
    verifyOrderPayment,
    rejectOrderPayment,
    updateTableDetails,
    confirmTableDeposit,
    cancelTableReservation,
    signOut,
  } = useStore();
  const { lang, t } = useLanguage();

  const [panelView, setPanelView] = useState<'orders' | 'tables'>('orders');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [actionMsg, setActionMsg] = useState<string>('');

  const [tableBranchFilter, setTableBranchFilter] = useState<string>(branches[0]?.id || 'downtown');
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [verifyModalOrder, setVerifyModalOrder] = useState<Order | null>(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [rejectModalOrder, setRejectModalOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [modalError, setModalError] = useState('');
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const isAdminUser = currentUser?.role === 'admin' || currentUser?.role === 'owner';
  const isDelivery = currentUser?.role === 'delivery';
  const posPerms = resolvePosPermissions(currentUser);
  const canCashierManage =
    currentUser?.role === 'cashier' || isAdminUser;
  const roleMatrix = restaurantSettings.rolePermissions;
  const canViewOrdersTab =
    isAdminUser
      ? true
      : isDelivery
      ? roleMatrix?.delivery?.orders !== false
      : currentUser?.role === 'cashier'
      ? roleMatrix?.cashier?.orders !== false
      : hasPermission(currentUser, 'viewOrders');
  const canViewTablesTab =
    isAdminUser
      ? true
      : currentUser?.role === 'cashier'
      ? roleMatrix?.cashier?.reservations !== false
      : false;
  const isAuthorized = Boolean(
    currentUser && (canViewOrdersTab || canViewTablesTab)
  );

  // Delivery strictly sees only orders assigned to them
  const scopedOrders = useMemo(() => {
    if (!currentUser) return [];
    if (isDelivery) {
      return orders.filter((o) => o.assignedDeliveryUid === currentUser.uid);
    }
    return orders;
  }, [orders, currentUser, isDelivery]);

  const counts = useMemo(() => {
    return {
      all: scopedOrders.length,
      new: scopedOrders.filter((o) => o.status === 'new').length,
      preparing: scopedOrders.filter((o) => o.status === 'preparing').length,
      delivering: scopedOrders.filter((o) => o.status === 'delivering').length,
      delivered: scopedOrders.filter((o) => o.status === 'delivered').length,
      cancelled: scopedOrders.filter((o) => o.status === 'cancelled').length,
      pendingPayments: scopedOrders.filter(
        (o) =>
          o.paymentMethod !== 'cash' &&
          (o.paymentStatus === 'awaiting_verification' || o.paymentStatus === 'awaiting_payment')
      ).length,
    };
  }, [scopedOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedOrders
      .filter((o) => {
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (branchFilter !== 'all' && o.branchId !== branchFilter) return false;
        if (dateFilter && !o.createdAt.startsWith(dateFilter)) return false;
        if (!q) return true;
        return (
          o.code.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          (!isDelivery && o.phone.includes(q)) ||
          (!isDelivery && o.additionalPhone && o.additionalPhone.includes(q))
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [scopedOrders, statusFilter, branchFilter, dateFilter, search, isDelivery]);

  const branchTables = useMemo(
    () =>
      tables
        .filter((tb) => tb.branchId === tableBranchFilter)
        .sort((a, b) => a.tableNumber - b.tableNumber),
    [tables, tableBranchFilter]
  );

  const sortedReservations = useMemo(
    () =>
      [...reservations].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [reservations]
  );

  if (!currentUser) {
    return (
      <div className="no-print mx-auto max-w-md py-12 text-center">
        <div className="rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-8">
          <Lock className="mx-auto h-10 w-10 text-[#9C6F14]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">
            {t('لوحة العمليات محمية', 'Operations Panel Protected')}
          </h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            {t(
              'سجّل دخولك بحساب الكاشير أو المندوب أو الإدارة لمتابعة الطلبات.',
              'Sign in with a Cashier, Delivery, or Admin account to manage orders.'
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

  if (!isAuthorized) {
    return (
      <div className="no-print mx-auto max-w-md py-12 text-center">
        <div className="rounded-3xl border border-[#9E1C22]/25 bg-[#FFFDF9] p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#9E1C22]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">
            {t('مش مسموح لك بالدخول', 'Access Denied')}
          </h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            {t(
              'هذه اللوحة مخصصة لحسابات الكاشير والتوصيل والإدارة المعتمدة فقط.',
              'This panel is restricted to authorized Cashier, Delivery, and Admin accounts.'
            )}
          </p>
        </div>
      </div>
    );
  }

  const handleAdvance = (order: Order, overrideNext?: Exclude<OrderStatus, 'cancelled'>) => {
    const next = overrideNext || NEXT_STATUS_MAP[order.status];
    if (!next) return;
    const res = advanceOrderStatus(order.id, next);
    if (!res.ok) {
      setActionMsg(res.error || t('تعذر تحديث الحالة.', 'Could not update status.'));
    } else {
      const nextLabel = lang === 'en' ? ORDER_STATUS_LABELS_EN[next] : ORDER_STATUS_LABELS[next];
      setActionMsg(
        t(`تم تحديث الطلب ${order.code} إلى «${nextLabel}»`, `Order ${order.code} moved to "${nextLabel}"`)
      );
      window.setTimeout(() => setActionMsg(''), 3500);
    }
  };

  const handleAssignDelivery = (orderId: string, deliveryUid: string) => {
    if (!deliveryUid) return;
    const res = assignOrderToDelivery(orderId, deliveryUid);
    if (!res.ok) {
      setActionMsg(res.error || t('تعذر إسناد المندوب.', 'Could not assign driver.'));
    } else {
      const drv = deliveryDrivers.find((d) => d.uid === deliveryUid);
      setActionMsg(
        t(
          `تم إسناد الطلب للمندوب ${drv?.name || ''}`,
          `Order assigned to ${drv?.name || 'driver'}`
        )
      );
      window.setTimeout(() => setActionMsg(''), 3000);
    }
  };

  const handlePrintReceipt = (order: Order) => {
    setPrintOrder(order);
    window.setTimeout(() => {
      window.print();
    }, 100);
  };

  const handleApprovePayment = () => {
    if (!verifyModalOrder) return;
    setModalError('');
    const res = verifyOrderPayment(verifyModalOrder.id, verifyNote);
    if (!res.ok) {
      setModalError(res.error || t('تعذر تأكيد الدفع.', 'Could not verify payment.'));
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
      setModalError(res.error || t('تعذر رفض الدفع.', 'Could not reject payment.'));
      return;
    }
    setRejectModalOrder(null);
    setRejectReason('');
  };

  return (
    <>
      <div className="no-print space-y-6 pb-12">
        {/* Live Alerts Banner */}
        {!isDelivery && liveAlerts.length > 0 && (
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
                  aria-label={t('إغلاق التنبيه', 'Dismiss')}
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
              {isDelivery ? <Truck className="h-4 w-4" /> : <Store className="h-4 w-4" />}
              <span>
                {isDelivery
                  ? t('الطلبات المسندة لك فقط', 'Assigned Deliveries Only')
                  : t('متابعة لحظية بدون تحديث', 'Live Real-Time Feed')}{' '}
                · {currentUser.name}
              </span>
            </p>
            <h1 className="mt-1 text-2xl font-black text-[#12100E]">
              {isDelivery
                ? t('لوحة الدليفري', 'Delivery Driver Panel')
                : t('لوحة الكاشير والعمليات', 'Cashier & Tables Panel')}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isDelivery ? (
              <>
                {canViewOrdersTab && (
                  <button
                    type="button"
                    onClick={() => setPanelView('orders')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                      panelView === 'orders'
                        ? 'bg-[#0D0C0B] text-[#D4A43A]'
                        : 'border border-[#12100E]/12 bg-[#FFFDF9] text-[#12100E]'
                    }`}
                  >
                    <Store className="h-3.5 w-3.5" />
                    <span>{t('الطلبات', 'Orders')} ({counts.all})</span>
                  </button>
                )}
                {canViewTablesTab && (
                  <button
                    type="button"
                    onClick={() => setPanelView('tables')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                      panelView === 'tables'
                        ? 'bg-[#0D0C0B] text-[#D4A43A]'
                        : 'border border-[#12100E]/12 bg-[#FFFDF9] text-[#12100E]'
                    }`}
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>
                      {t('الطاولات والحجوزات', 'Tables & Reservations')} ({reservations.filter((r) => r.status !== 'cancelled').length})
                    </span>
                  </button>
                )}
                {posPerms.canOpenHall && (
                  <button
                    type="button"
                    onClick={() => onNavigate?.('hall-cashier')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#1B6B3A]/35 bg-[#1B6B3A]/10 px-3.5 py-2 text-xs font-extrabold text-[#1B6B3A] transition hover:bg-[#1B6B3A] hover:text-white"
                  >
                    <Store className="h-3.5 w-3.5" />
                    <span>{t('كاشير الصالة', 'Hall POS')}</span>
                  </button>
                )}
                {posPerms.canOpenDelivery && (
                  <button
                    type="button"
                    onClick={() => onNavigate?.('delivery-cashier')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4A43A]/50 bg-[#D4A43A]/15 px-3.5 py-2 text-xs font-extrabold text-[#9C6F14] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    <span>{t('كاشير الدليفري', 'Delivery POS')}</span>
                  </button>
                )}
              </>
            ) : (
              <p className="rounded-xl border border-[#D4A43A]/40 bg-[#FFFDF9] px-3.5 py-2 text-xs font-bold text-[#12100E]/75">
                {t(
                  'لخصوصية العملاء: يظهر آخر ٤ أرقام فقط من رقم الهاتف',
                  'Customer privacy: only last 4 digits of phone are shown'
                )}
              </p>
            )}
            {!isDelivery && pushPerm === 'default' && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await Notification.requestPermission();
                    setPushPerm(res);
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A]"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>{t('تفعيل إشعارات الطلبات', 'Enable Order Alerts')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (onNavigate ? onNavigate('home') : (window.location.hash = ''))}
              className="rounded-xl border border-[#12100E]/15 bg-[#FFFDF9] px-3 py-2 text-xs font-extrabold text-[#12100E]"
            >
              {t('العودة للموقع', 'Storefront')}
            </button>
            <button
              type="button"
              onClick={() => {
                signOut();
                if (onNavigate) onNavigate('home');
              }}
              className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/10 px-3 py-2 text-xs font-extrabold text-[#9E1C22]"
            >
              {t('خروج', 'Sign Out')}
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="rounded-xl border border-[#D4A43A]/40 bg-[#0D0C0B] px-4 py-2.5 text-xs font-extrabold text-[#D4A43A]">
            {actionMsg}
          </div>
        )}

        {/* TABLES & RESERVATIONS VIEW (Cashier / Admin only) */}
        {!isDelivery && canViewTablesTab && panelView === 'tables' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Branch Tables Availability */}
            <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-black text-[#12100E]">
                  {t('حالة طاولات الفرع', 'Branch Tables Status')}
                </h2>
                <select
                  value={tableBranchFilter}
                  onChange={(e) => setTableBranchFilter(e.target.value)}
                  className="gb-input !w-auto !py-1.5 text-xs"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {lang === 'en' ? b.nameEn || b.name : b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {branchTables.map((tb) => {
                  const isAvail = tb.status === 'available';
                  return (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() =>
                        updateTableDetails(tb.id, {
                          status: isAvail ? 'reserved' : 'available',
                        })
                      }
                      className={`rounded-xl border p-3 text-center transition ${
                        isAvail
                          ? 'border-[#1B6B3A]/35 bg-[#1B6B3A]/8 text-[#1B6B3A]'
                          : 'border-[#9E1C22]/30 bg-[#9E1C22]/8 text-[#9E1C22]'
                      }`}
                    >
                      <p className="font-mono-num text-sm font-black">
                        {t(`طاولة ${tb.tableNumber}`, `Table #${tb.tableNumber}`)}
                      </p>
                      <p className="mt-1 text-[10px] font-black">
                        {isAvail ? t('متاحة (اضغط للحجز)', 'Available') : t('محجوزة (اضغط لإتاحة)', 'Reserved')}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reservations Queue */}
            <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-black text-[#12100E]">
                  {t('سجل حجوزات الطاولات', 'Table Reservations')} ({sortedReservations.length})
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    downloadReservationsReportExcel(
                      sortedReservations,
                      lang,
                      new Date().toISOString().slice(0, 10)
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B6B3A] px-3.5 py-2 text-xs font-black text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('تصدير Excel', 'Export Excel')}</span>
                </button>
              </div>
              {sortedReservations.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#12100E]/60">
                  {t('لا توجد حجوزات طاولات حالياً.', 'No table reservations yet.')}
                </p>
              ) : (
                <div className="space-y-3">
                  {sortedReservations.map((res) => (
                    <div
                      key={res.id}
                      className="space-y-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-num font-black text-[#9C6F14]">{res.code}</span>
                          <span className="mx-1.5">·</span>
                          <strong className="text-[#12100E]">{res.customerName}</strong>
                          <span className="font-mono-num mx-1.5 text-[#12100E]/65">
                            ({res.customerPhone})
                          </span>
                        </div>
                        <span
                          className={`font-black ${
                            res.status === 'confirmed'
                              ? 'text-[#1B6B3A]'
                              : res.status === 'cancelled'
                              ? 'text-[#9E1C22]'
                              : 'text-[#9C6F14]'
                          }`}
                        >
                          {res.status === 'confirmed'
                            ? t('مؤكد', 'Confirmed')
                            : res.status === 'cancelled'
                            ? t('ملغي', 'Cancelled')
                            : t('بانتظار مراجعة العربون', 'Awaiting Deposit')}
                        </span>
                      </div>

                      <p className="font-semibold text-[#12100E]/80">
                        {res.branchName} · {t(`طاولة #${res.tableNumber}`, `Table #${res.tableNumber}`)} ·{' '}
                        {t(`عدد الأفراد: ${res.partySize}`, `Guests: ${res.partySize}`)} ·{' '}
                        {t(`عدد الطاولات: ${res.tableCount || 1}`, `Tables: ${res.tableCount || 1}`)} ·{' '}
                        {res.date} {res.time}
                      </p>

                      {(res.extraPhone || res.whatsappNumber) && (
                        <div className="flex flex-wrap gap-3 text-[11px] font-bold text-[#12100E]/75">
                          {res.extraPhone && (
                            <span className="font-mono-num">
                              {t('رقم إضافي:', 'Extra Phone:')} {res.extraPhone}
                            </span>
                          )}
                          {res.whatsappNumber && (
                            <span className="font-mono-num text-[#1B6B3A]">
                              {t('واتساب:', 'WhatsApp:')} {res.whatsappNumber}
                            </span>
                          )}
                        </div>
                      )}

                      {res.notes && (
                        <p className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#12100E]/80">
                          {t('ملاحظات:', 'Notes:')} {res.notes}
                        </p>
                      )}

                      {res.requireDeposit && (
                        <div className="space-y-1.5 rounded-lg border border-[#D4A43A]/35 bg-white p-2.5">
                          <p className="font-bold text-[#9C6F14]">
                            {t('عربون الحجز:', 'Deposit:')} {formatEgp(res.depositAmount, lang)}
                            {res.depositPaymentMethod ? ` · ${res.depositPaymentMethod}` : ''}
                            {res.depositRef ? ` · ${t('المرجع:', 'Ref:')} ${res.depositRef}` : ''}
                          </p>
                          {(res.depositSenderPhone || res.depositSenderName) && (
                            <p className="text-[11px] font-bold text-[#12100E]/75">
                              {res.depositSenderName ? `${t('اسم المحوّل:', 'Sender:')} ${res.depositSenderName}` : ''}
                              {res.depositSenderName && res.depositSenderPhone ? ' · ' : ''}
                              {res.depositSenderPhone ? `${t('رقم المحوّل:', 'Phone:')} ${res.depositSenderPhone}` : ''}
                            </p>
                          )}
                          {res.depositProofUrl && (
                            <button
                              type="button"
                              onClick={() => setReceiptPreview(res.depositProofUrl!)}
                              className="inline-flex items-center gap-2 rounded-lg border border-[#12100E]/15 bg-[#FAF6EE] px-2.5 py-1 text-[11px] font-extrabold text-[#12100E] hover:border-[#D4A43A]"
                            >
                              <img
                                src={res.depositProofUrl}
                                alt="Deposit proof"
                                className="h-7 w-7 rounded object-cover"
                              />
                              <span>{t('معاينة إيصال العربون', 'View Deposit Proof')}</span>
                            </button>
                          )}
                        </div>
                      )}

                      {res.status !== 'cancelled' && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {res.status === 'awaiting_deposit' && (
                            <button
                              type="button"
                              onClick={() => confirmTableDeposit(res.id)}
                              className="rounded-lg bg-[#0D0C0B] px-3 py-1.5 text-[11px] font-extrabold text-[#D4A43A]"
                            >
                              {t('تأكيد العربون والحجز', 'Confirm Deposit')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => cancelTableReservation(res.id)}
                            className="rounded-lg border border-[#9E1C22]/30 bg-[#9E1C22]/8 px-3 py-1.5 text-[11px] font-extrabold text-[#9E1C22]"
                          >
                            {t('إلغاء الحجز وإتاحة الطاولة', 'Cancel & Free Table')}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ORDERS VIEW */}
        {(isDelivery || panelView === 'orders') && (
          <>
            {/* KPI Counter Strip */}
            <div
              className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${
                isDelivery ? 'lg:grid-cols-4' : 'lg:grid-cols-7'
              }`}
            >
              {[
                { id: 'all', label: t('كل الطلبات', 'All Orders'), value: counts.all },
                ...(!isDelivery
                  ? [
                      { id: 'new', label: t('تم الاستلام', 'Received'), value: counts.new },
                      { id: 'preparing', label: t('قيد التجهيز', 'Preparing'), value: counts.preparing },
                    ]
                  : []),
                { id: 'delivering', label: t('مع الدليفري', 'With Courier'), value: counts.delivering },
                { id: 'delivered', label: t('تم التوصيل', 'Delivered'), value: counts.delivered },
                ...(!isDelivery
                  ? [{ id: 'cancelled', label: t('ملغي', 'Cancelled'), value: counts.cancelled }]
                  : []),
              ].map((kpi) => {
                const active = statusFilter === kpi.id;
                return (
                  <button
                    key={kpi.id}
                    type="button"
                    onClick={() => setStatusFilter(kpi.id as OrderStatus | 'all')}
                    className={`rounded-2xl border p-3 ${
                      lang === 'en' ? 'text-left' : 'text-right'
                    } transition ${
                      active
                        ? 'border-[#D4A43A] bg-[#0D0C0B] text-[#FAF6EE]'
                        : 'border-[#12100E]/10 bg-[#FFFDF9] text-[#12100E] hover:border-[#D4A43A]'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-bold ${
                        active ? 'text-[#D4A43A]' : 'text-[#12100E]/60'
                      }`}
                    >
                      {kpi.label}
                    </p>
                    <p className="font-mono-num mt-1 text-xl font-black">{kpi.value}</p>
                  </button>
                );
              })}

              {!isDelivery && (
                <div
                  className={`rounded-2xl border border-[#D4A43A]/45 bg-[#D4A43A]/14 p-3 ${
                    lang === 'en' ? 'text-left' : 'text-right'
                  }`}
                >
                  <p className="text-[11px] font-extrabold text-[#9C6F14]">
                    {t('دفعات للمراجعة', 'Pending Payments')}
                  </p>
                  <p className="font-mono-num mt-1 text-xl font-black text-[#12100E]">
                    {counts.pendingPayments}
                  </p>
                </div>
              )}
            </div>

            {/* Filters + Excel Export */}
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 sm:grid-cols-5">
              <div className="relative sm:col-span-2">
                <Search
                  className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#12100E]/45 ${
                    lang === 'en' ? 'left-3' : 'right-3'
                  }`}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    isDelivery
                      ? t('بحث بكود الطلب أو اسم العميل...', 'Search by order code or customer name...')
                      : t(
                          'بحث بكود الطلب، اسم العميل، أو رقم الموبايل...',
                          'Search by order code, customer name, or phone...'
                        )
                  }
                  className={`gb-input ${lang === 'en' ? 'pl-9' : 'pr-9'}`}
                />
              </div>

              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="gb-input"
              >
                <option value="all">{t('كل الفروع', 'All Branches')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {lang === 'en' ? b.nameEn || b.name : b.name}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="gb-input font-mono-num"
              />

              {!isDelivery && (
                <button
                  type="button"
                  onClick={() =>
                    downloadOrdersReportExcel(
                      filteredOrders,
                      lang,
                      dateFilter || new Date().toISOString().slice(0, 10),
                      usersList
                    )
                  }
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1B6B3A] px-3.5 text-xs font-black text-white"
                >
                  <Download className="h-4 w-4" />
                  <span>{t('تصدير Excel', 'Export Excel')}</span>
                </button>
              )}
            </div>

            {/* Orders Feed */}
            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-10 text-center text-sm font-bold text-[#12100E]/60">
                {isDelivery
                  ? t('لا توجد طلبات توصيل مسندة لك حالياً.', 'No assigned delivery orders right now.')
                  : t('لا توجد طلبات مطابقة للفلاتر الحالية.', 'No orders match the current filters.')}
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
                    !isDelivery &&
                    canCashierManage &&
                    isManualPay &&
                    order.paymentStatus !== 'verified' &&
                    (order.paymentStatus !== 'rejected' || currentUser.role === 'admin');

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

                  const displayedPhone = maskPhoneForRole(order.phone, currentUser.role);

                  return (
                    <div
                      key={order.id}
                      className="space-y-4 rounded-2xl border border-[#12100E]/12 bg-[#FFFDF9] p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#12100E]/10 pb-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-lg font-black text-[#9C6F14]">
                              {order.code}
                            </span>
                            <span className="text-xs font-bold text-[#12100E]">
                              · {lang === 'en' ? order.branchNameEn || order.branchName : order.branchName}
                            </span>
                            <span
                              className={`text-xs font-extrabold ${
                                order.status === 'cancelled'
                                  ? 'text-[#9E1C22]'
                                  : order.status === 'delivered'
                                  ? 'text-[#1B6B3A]'
                                  : 'text-[#9C6F14]'
                              }`}
                            >
                              · {statusLabel}
                            </span>
                            <span className="rounded-md bg-[#0D0C0B] px-2 py-0.5 text-[10px] font-black text-[#D4A43A]">
                              {order.orderType === 'pickup'
                                ? t('استلام من المطعم', 'Pickup')
                                : t('دليفري', 'Delivery')}
                            </span>
                            {order.placedWhileClosed && !order.confirmedWhileClosed && order.status === 'new' && (
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                                {t('طلب أثناء الإغلاق', 'Placed While Closed')}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs font-bold text-[#12100E]/65">
                            {t('العميل:', 'Customer:')}{' '}
                            <strong className="text-[#12100E]">{order.customerName}</strong> ·{' '}
                            {new Date(order.createdAt).toLocaleString(lang === 'en' ? 'en-US' : 'ar-EG', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                            {order.orderType === 'pickup' && order.pickupTime
                              ? ` · ${t('موعد الاستلام:', 'Pickup Time:')} ${order.pickupTime}`
                              : order.deliveryEta
                              ? ` · ${t('الوقت المتوقع:', 'ETA:')} ${order.deliveryEta}`
                              : ''}
                          </p>
                          {order.assignedDeliveryName && (
                            <p className="mt-0.5 text-xs font-extrabold text-[#1B6B3A]">
                              <Truck className="ml-1 inline h-3.5 w-3.5" />
                              {t('المندوب:', 'Courier:')} {order.assignedDeliveryName}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isDelivery ? (
                            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3 py-2 text-xs font-extrabold text-[#D4A43A]">
                              <Phone className="h-3.5 w-3.5" />
                              <span dir="ltr" className="font-mono-num">
                                {displayedPhone}
                              </span>
                            </span>
                          ) : (
                            <>
                              <a
                                href={`tel:${order.phone}`}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3 py-2 text-xs font-extrabold text-[#D4A43A]"
                              >
                                <Phone className="h-3.5 w-3.5" />
                                <span className="font-mono-num">{order.phone}</span>
                              </a>
                              {order.whatsappNumber && (
                                <a
                                  href={getCustomerWhatsAppUrl(order.whatsappNumber, `${order.code}`)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366]/15 px-3 py-2 text-xs font-extrabold text-[#1B6B3A]"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  <span className="font-mono-num">{order.whatsappNumber}</span>
                                </a>
                              )}
                              {order.additionalPhone && (
                                <a
                                  href={`tel:${order.additionalPhone}`}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2 text-xs font-extrabold text-[#12100E]"
                                >
                                  <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
                                  <span className="font-mono-num">{order.additionalPhone}</span>
                                </a>
                              )}
                              {order.landline && (
                                <a
                                  href={`tel:${order.landline}`}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2 text-xs font-extrabold text-[#12100E]"
                                >
                                  <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
                                  <span className="font-mono-num">{order.landline}</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handlePrintReceipt(order)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
                              >
                                <Printer className="h-3.5 w-3.5 text-[#9C6F14]" />
                                <span>{t('طباعة فاتورة', 'Print 80mm')}</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {!isDelivery &&
                        order.placedWhileClosed &&
                        !order.confirmedWhileClosed &&
                        order.status === 'new' && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4A43A]/45 bg-[#D4A43A]/14 px-3.5 py-2.5 text-xs">
                            <span className="font-extrabold text-[#9C6F14]">
                              {t(
                                'تم إرسال هذا الطلب أثناء الإغلاق — بانتظار تأكيد المطعم.',
                                'Placed while closed — awaiting confirmation.'
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const res = confirmClosedOrder(order.id);
                                if (res.ok) {
                                  setActionMsg(
                                    t(`تم تأكيد الطلب ${order.code}`, `Confirmed order ${order.code}`)
                                  );
                                  window.setTimeout(() => setActionMsg(''), 3000);
                                }
                              }}
                              className="rounded-lg bg-[#0D0C0B] px-3.5 py-1.5 text-[11px] font-black text-[#D4A43A]"
                            >
                              {t('تأكيد الطلب', 'Confirm Order')}
                            </button>
                          </div>
                        )}

                      {order.status === 'cancelled' && (
                        <div className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/8 p-3 text-xs font-bold text-[#9E1C22]">
                          {t('ملغي', 'Cancelled')} (
                          {order.cancelledByRole === 'admin'
                            ? t('الإدارة', 'Admin')
                            : t('العميل', 'Customer')}{' '}
                          — {order.cancelledByName}): {order.cancelReason}
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                        <div className="space-y-3 lg:col-span-7">
                          <div className="rounded-xl border border-[#12100E]/8 bg-[#FAF6EE] p-3.5">
                            <p className="mb-2 text-xs font-extrabold text-[#12100E]/65">
                              {t('الأصناف والملاحظات', 'Items & Notes')}
                            </p>
                            <div className="space-y-2">
                              {order.items.map((item, idx) => (
                                <div key={idx} className="text-xs">
                                  <div className="flex justify-between font-extrabold text-[#12100E]">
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
                                    <p className="mt-0.5 font-bold text-[#9C6F14]">
                                      {t('ملاحظة:', 'Note:')} {item.note}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                            {order.loyaltyRewardUsed && (
                              <p className="mt-2 border-t border-[#12100E]/10 pt-2 text-xs font-extrabold text-[#1B6B3A]">
                                🎁 {t('هدية كارت الولاء:', 'Loyalty Reward:')}{' '}
                                {lang === 'en'
                                  ? order.loyaltyRewardAppliedEn || order.loyaltyRewardApplied
                                  : order.loyaltyRewardApplied}
                              </p>
                            )}
                            {order.orderNotes && (
                              <p className="mt-2.5 border-t border-[#12100E]/10 pt-2 text-xs font-bold text-[#12100E]/80">
                                {t('ملاحظة عامة:', 'Order Note:')} {order.orderNotes}
                              </p>
                            )}
                          </div>

                          <div className="rounded-xl border border-[#12100E]/8 bg-[#FAF6EE] p-3.5 text-xs">
                            {order.deliveryZoneName && (
                              <p className="mb-1 font-extrabold text-[#9C6F14]">
                                {t('منطقة التوصيل:', 'Zone:')} {order.deliveryZoneName}
                              </p>
                            )}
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
                                    {t('فتح موقع الدبوس على الخريطة', 'Open Pin on Map')} (
                                    {order.deliveryLat.toFixed(5)}, {order.deliveryLng.toFixed(5)})
                                  </span>
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                          </div>
                        </div>

                        {/* Payment & Courier Card */}
                        <div className="space-y-3 rounded-xl border border-[#D4A43A]/35 bg-[#FAF6EE] p-4 lg:col-span-5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-[#12100E]">
                              {payMethodLabel}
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
                              {payStatusLabel}
                            </span>
                          </div>

                          <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between">
                              <span className="text-[#12100E]/65">
                                {t('المبلغ المطلوب', 'Total Due')}
                              </span>
                              <span className="font-mono-num font-black text-[#12100E]">
                                {formatEgp(order.total, lang)}
                              </span>
                            </div>
                            {!isDelivery && isManualPay && (
                              <>
                                <div className="flex justify-between">
                                  <span className="text-[#12100E]/65">
                                    {t('الرقم المحوّل منه', 'Sender Phone')}
                                  </span>
                                  <span className="font-mono-num font-bold text-[#12100E]">
                                    {order.paymentSenderPhone || '—'}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-[#12100E]/65">
                                    {t('رقم العملية / المرجع', 'Reference ID')}
                                  </span>
                                  <span className="font-mono-num font-bold text-[#12100E]">
                                    {order.paymentRefNumber || order.gatewayTransactionRef || '—'}
                                  </span>
                                </div>
                              </>
                            )}
                          </div>

                          {!isDelivery && order.paymentReceiptDataUrl && (
                            <button
                              type="button"
                              onClick={() => setReceiptPreview(order.paymentReceiptDataUrl!)}
                              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#12100E]/15 bg-[#FFFDF9] py-2 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#9C6F14]" />
                              <span>{t('معاينة صورة إيصال الدفع', 'View Payment Receipt')}</span>
                            </button>
                          )}

                          {canCashierManage && order.status !== 'cancelled' && order.status !== 'delivered' && (
                            <div className="border-t border-[#12100E]/10 pt-2">
                              <label className="mb-1 block text-[11px] font-extrabold text-[#12100E]/75">
                                {t('إسناد لمندوب التوصيل', 'Assign Delivery Driver')}
                              </label>
                              <select
                                value={order.assignedDeliveryUid || ''}
                                onChange={(e) => handleAssignDelivery(order.id, e.target.value)}
                                className="gb-input !min-h-[38px] !py-1.5 text-xs"
                              >
                                <option value="">{t('اختر مندوباً...', 'Select driver...')}</option>
                                {deliveryDrivers.map((drv) => (
                                  <option key={drv.uid} value={drv.uid}>
                                    {drv.name} ({drv.email})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {!isDelivery && order.status === 'delivering' && (
                            <a
                              href={getCustomerWhatsAppUrl(
                                order.phone,
                                `مطعم النمر · طلبك ${order.code}: الدليفري طلع بيك، قرب يوصلك`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#25D366] py-2 text-xs font-extrabold text-white"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>
                                {t('إبلاغ العميل على واتساب (طلع مع الدليفري)', 'Notify Customer via WhatsApp')}
                              </span>
                            </a>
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
                                <span>{t('تأكيد الدفع', 'Verify Payment')}</span>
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
                                <span>{t('رفض الدفع', 'Reject Payment')}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Order Action Bar */}
                      {order.status !== 'delivered' && order.status !== 'cancelled' && (
                        <>
                          {isDelivery ? (
                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#12100E]/10 pt-3">
                              <span className="text-xs font-semibold text-[#12100E]/60">
                                {t('عند تسليم الطلب للعميل اضغط:', 'Tap when handed to customer:')}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAdvance(order, 'delivered')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B6B3A] px-5 py-2.5 text-xs font-black text-white transition hover:opacity-90"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                <span>{t('تم التوصيل للعميل', 'Mark as Delivered')}</span>
                              </button>
                            </div>
                          ) : (
                            nextStatus && (
                              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#12100E]/10 pt-3">
                                <span className="text-xs font-semibold text-[#12100E]/60">
                                  {t('الخطوة التالية في المطبخ والتوصيل:', 'Next kitchen/delivery step:')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAdvance(order)}
                                  className="rounded-xl bg-[#D4A43A] px-5 py-2.5 text-xs font-black text-[#0D0C0B] transition hover:bg-[#E5B84B]"
                                >
                                  {t('تحويل إلى:', 'Move to:')}{' '}
                                  {lang === 'en'
                                    ? ORDER_STATUS_LABELS_EN[nextStatus]
                                    : ORDER_STATUS_LABELS[nextStatus]}
                                </button>
                              </div>
                            )
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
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
                <span>{t('إغلاق', 'Close')}</span>
              </button>
              <img
                src={receiptPreview}
                alt="Payment receipt"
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
                {t(
                  `تأكيد استلام الدفع للطلب ${verifyModalOrder.code}`,
                  `Confirm Payment for ${verifyModalOrder.code}`
                )}
              </h2>
              <p className="mt-1 text-xs text-[#12100E]/65">
                {t('المبلغ:', 'Amount:')}{' '}
                <strong className="font-mono-num">{formatEgp(verifyModalOrder.total, lang)}</strong> ·{' '}
                {lang === 'en'
                  ? PAYMENT_METHOD_LABELS_EN[verifyModalOrder.paymentMethod]
                  : PAYMENT_METHOD_LABELS[verifyModalOrder.paymentMethod]}
              </p>
              <div className="mt-4">
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('ملاحظة المراجعة (اختياري)', 'Verification Note (Optional)')}
                </label>
                <input
                  type="text"
                  value={verifyNote}
                  onChange={(e) => setVerifyNote(e.target.value)}
                  placeholder={t(
                    'مثال: تم التحقق من وصول المبلغ على المحفظة',
                    'e.g., Confirmed received on wallet'
                  )}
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
                  {t('اعتماد وتأكيد الدفع', 'Approve Payment')}
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyModalOrder(null)}
                  className="flex-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-2.5 text-xs font-extrabold text-[#12100E]"
                >
                  {t('إلغاء', 'Cancel')}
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
                {t(
                  `رفض تأكيد الدفع للطلب ${rejectModalOrder.code}`,
                  `Reject Payment for ${rejectModalOrder.code}`
                )}
              </h2>
              <div className="mt-4">
                <label className="mb-1 block text-xs font-bold text-[#12100E]">
                  {t('سبب الرفض', 'Rejection Reason')} <span className="text-[#9E1C22]">*</span>
                </label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={t(
                    'مثال: المبلغ المحول ناقص أو صورة الإيصال غير واضحة',
                    'e.g., Incomplete amount or unclear screenshot'
                  )}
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
                  {t('تأكيد الرفض', 'Confirm Rejection')}
                </button>
                <button
                  type="button"
                  onClick={() => setRejectModalOrder(null)}
                  className="flex-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-2.5 text-xs font-extrabold text-[#12100E]"
                >
                  {t('تراجع', 'Cancel')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 80mm Printable Thermal Receipt */}
      <ThermalReceipt80mm
        order={printOrder}
        hotline={restaurantSettings.hotline || BRAND.hotline}
      />
    </>
  );
}
