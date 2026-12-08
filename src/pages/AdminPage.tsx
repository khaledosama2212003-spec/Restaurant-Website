import React, { useMemo, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  CalendarClock,
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  KeyRound,
  Lock,
  MapPin,
  MessageCircle,
  Palette,
  Printer,
  QrCode,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Users,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import {
  AdminCouponsOffersPanel,
  AdminHomepagePanel,
  AdminMenuManagerPanel,
} from '../components/admin/AdminMenuHomePanels';
import { AdminMenuLinkQrPanel } from '../components/admin/AdminMenuLinkQrPanel';
import {
  AdminPermissionsPanel,
  AdminSettingsOpsPanel,
  AdminTablesPanel,
  AdminWhatsappSettingsPanel,
} from '../components/admin/AdminOperationsPanels';
import { AdminReportsFinancePanels } from '../components/admin/AdminReportsFinancePanels';
import { AdminThemePanel } from '../components/admin/AdminThemePanel';
import DeliveryMap from '../components/DeliveryMap';
import ThermalReceipt80mm from '../components/ThermalReceipt80mm';
import {
  BRAND,
  BRAND_LOGO,
  formatEgp,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_LABELS_EN,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_LABELS_EN,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_LABELS_EN,
} from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { describeLoyaltyReward } from '../services/paymentController';
import { hasPermission, useStore } from '../store/useStore';
import { Branch, LoyaltyRewardType, Order, OrderStatus } from '../types';
import {
  buildMenuLinkUrl,
  buildMenuTargetKey,
  downloadQrPdf,
  downloadQrPng,
} from '../utils/qrExport';

interface AdminPageProps {
  onOpenAuth: () => void;
  onNavigate?: (page: 'home') => void;
}

type AdminTab =
  | 'summary'
  | 'orders'
  | 'menu'
  | 'homepage'
  | 'tables'
  | 'settings'
  | 'whatsapp'
  | 'menu_link'
  | 'theme'
  | 'coupons'
  | 'loyalty'
  | 'branches'
  | 'reports'
  | 'notifications'
  | 'permissions';

function localDateKey(isoOrDate: string): string {
  return isoOrDate.slice(0, 10);
}

export default function AdminPage({ onOpenAuth, onNavigate }: AdminPageProps) {
  const {
    currentUser,
    deliveryDrivers,
    menuItems,
    lowStockItems,
    branches,
    orders,
    expenses,
    loyaltyCards,
    loyaltySettings,
    restaurantSettings,
    notifications,
    qrTracking,
    isUsingDefaultAdminPassword,
    advanceOrderStatus,
    assignOrderToDelivery,
    confirmOrderWhatsapp,
    autoCancelExpiredWhatsappOrders,
    cancelOrder,
    updateLoyaltySettings,
    addBranch,
    updateBranch,
    deleteBranch,
    sendAdminNotification,
    recordMenuLinkOpen,
    signOut,
  } = useStore();
  const { lang, t } = useLanguage();

  const isAdmin = currentUser?.role === 'admin';
  const canOrders = isAdmin || hasPermission(currentUser, 'viewOrders');
  const canMenu = isAdmin || hasPermission(currentUser, 'editMenu');
  const canBranches = isAdmin || hasPermission(currentUser, 'manageBranches');
  const canLoyalty = isAdmin || hasPermission(currentUser, 'manageLoyalty');
  const canNotifs = isAdmin || hasPermission(currentUser, 'sendNotifications');
  const canReports = isAdmin || hasPermission(currentUser, 'viewReports');

  const tabs: { id: AdminTab; label: string; icon: typeof BarChart3; allowed: boolean }[] = [
    { id: 'summary', label: t('ملخص اليوم', 'Today Summary'), icon: BarChart3, allowed: isAdmin },
    { id: 'orders', label: t('الطلبات والتوصيل', 'Orders & Audit'), icon: FileSpreadsheet, allowed: canOrders },
    { id: 'menu', label: t('المنيو والأقسام', 'Menu & Categories'), icon: UtensilsCrossed, allowed: canMenu },
    { id: 'homepage', label: t('الصفحة الرئيسية', 'Homepage'), icon: Sparkles, allowed: canMenu },
    { id: 'tables', label: t('الطاولات والحجز', 'Tables'), icon: CalendarClock, allowed: canBranches },
    { id: 'settings', label: t('الإعدادات والخط الساخن والمناطق', 'Settings & Zones'), icon: Settings, allowed: isAdmin },
    { id: 'whatsapp', label: t('إعدادات الواتساب', 'WhatsApp Settings'), icon: MessageCircle, allowed: isAdmin },
    { id: 'menu_link', label: t('رابط المنيو', 'Menu Link'), icon: QrCode, allowed: isAdmin || canMenu || canBranches },
    { id: 'theme', label: t('ألوان الموقع', 'Website Colors'), icon: Palette, allowed: isAdmin },
    { id: 'coupons', label: t('أكواد الخصم', 'Discount Codes'), icon: Tag, allowed: canMenu },
    { id: 'loyalty', label: t('كارت الولاء', 'Loyalty Card'), icon: Award, allowed: canLoyalty },
    { id: 'branches', label: t('الفروع والخريطة', 'Branches'), icon: MapPin, allowed: canBranches },
    { id: 'reports', label: t('التقارير والمالية', 'Reports & Finance'), icon: BarChart3, allowed: canReports },
    { id: 'notifications', label: t('الإشعارات', 'Notifications'), icon: Bell, allowed: canNotifs },
    { id: 'permissions', label: t('الصلاحيات', 'Permissions'), icon: Users, allowed: isAdmin },
  ];

  const allowedTabs = tabs.filter((tb) => tb.allowed);
  const [selectedTab, setSelectedTab] = useState<AdminTab>(allowedTabs[0]?.id || 'summary');
  const activeTab = allowedTabs.some((tb) => tb.id === selectedTab)
    ? selectedTab
    : allowedTabs[0]?.id || 'summary';

  // Orders Tab state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [orderActionMsg, setOrderActionMsg] = useState('');
  const [adminCancelOrder, setAdminCancelOrder] = useState<Order | null>(null);
  const [adminCancelReason, setAdminCancelReason] = useState('');
  const [adminCancelError, setAdminCancelError] = useState('');
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  // Loyalty Tab state
  const [loyaltySavedMsg, setLoyaltySavedMsg] = useState('');

  // Branches Tab state
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [brName, setBrName] = useState('');
  const [brNameEn, setBrNameEn] = useState('');
  const [brArea, setBrArea] = useState('');
  const [brAddress, setBrAddress] = useState('');
  const [brHours, setBrHours] = useState('يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً');
  const [brLat, setBrLat] = useState<number | undefined>(undefined);
  const [brLng, setBrLng] = useState<number | undefined>(undefined);
  const [brMsg, setBrMsg] = useState('');
  const [copiedBranchId, setCopiedBranchId] = useState<string | null>(null);

  // Notifications Tab state
  const [notifTitle, setNotifTitle] = useState('مطعم النمر');
  const [notifBody, setNotifBody] = useState('');
  const [notifMsg, setNotifMsg] = useState('');

  const todayKey = new Date().toISOString().slice(0, 10);

  const dayMetrics = useMemo(() => {
    const todaysOrders = orders.filter((o) => localDateKey(o.createdAt) === todayKey);
    const activeSalesOrders = todaysOrders.filter((o) => o.status !== 'cancelled');
    const deliveredOrders = todaysOrders.filter((o) => o.status === 'delivered');
    const cancelledOrders = todaysOrders.filter((o) => o.status === 'cancelled');

    const grossSales = activeSalesOrders.reduce((s, o) => s + o.total, 0);
    const cashSales = activeSalesOrders
      .filter((o) => o.paymentMethod === 'cash')
      .reduce((s, o) => s + o.total, 0);
    const electronicSales = activeSalesOrders
      .filter((o) => o.paymentMethod !== 'cash')
      .reduce((s, o) => s + o.total, 0);

    const todaysExpenses = expenses
      .filter((e) => e.date === todayKey)
      .reduce((s, e) => s + e.amount, 0);

    const netSales = grossSales - todaysExpenses;

    const chartDays: { date: string; label: string; sales: number; expenses: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-EG', { weekday: 'short' });
      const daySales = orders
        .filter((o) => localDateKey(o.createdAt) === key && o.status !== 'cancelled')
        .reduce((s, o) => s + o.total, 0);
      const dayExp = expenses
        .filter((e) => e.date === key)
        .reduce((s, e) => s + e.amount, 0);
      chartDays.push({ date: key, label, sales: daySales, expenses: dayExp });
    }

    return {
      totalCount: todaysOrders.length,
      deliveredCount: deliveredOrders.length,
      cancelledCount: cancelledOrders.length,
      grossSales,
      cashSales,
      electronicSales,
      todaysExpenses,
      netSales,
      chartDays,
    };
  }, [orders, expenses, todayKey, lang]);

  if (!currentUser) {
    return (
      <div className="no-print mx-auto max-w-md py-12 text-center">
        <div className="rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-8">
          <Lock className="mx-auto h-10 w-10 text-[#9C6F14]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">
            {t('لوحة الإدارة محمية', 'Admin Dashboard Protected')}
          </h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            {t('سجّل دخولك عبر رابط الإدارة المخصص للوصول.', 'Sign in via authorized Admin portal.')}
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

  if (allowedTabs.length === 0) {
    return (
      <div className="no-print mx-auto max-w-md py-12 text-center">
        <div className="rounded-3xl border border-[#9E1C22]/25 bg-[#FFFDF9] p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#9E1C22]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">
            {t('ليس لديك صلاحية', 'Access Denied')}
          </h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            {t(
              'هذه اللوحة مخصصة لحسابات الإدارة والمشرفين المصرح لهم فقط.',
              'Restricted to authorized Admin and Staff accounts.'
            )}
          </p>
        </div>
      </div>
    );
  }

  const filteredAdminOrders = orders
    .filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      const q = orderSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        o.code.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.includes(q)
      );
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const handleConfirmAdminCancel = () => {
    if (!adminCancelOrder) return;
    setAdminCancelError('');
    const res = cancelOrder(adminCancelOrder.id, adminCancelReason);
    if (!res.ok) {
      setAdminCancelError(res.error || t('تعذر الإلغاء.', 'Could not cancel.'));
      return;
    }
    setAdminCancelOrder(null);
    setAdminCancelReason('');
  };

  const handleSaveBranch = (e: React.FormEvent) => {
    e.preventDefault();
    setBrMsg('');
    const payload = {
      name: brName,
      nameEn: brNameEn,
      area: brArea,
      address: brAddress,
      hours: brHours,
      branch_lat: brLat,
      branch_lng: brLng,
    };
    const res = editingBranch ? updateBranch(editingBranch.id, payload) : addBranch(payload);
    if (!res.ok) {
      setBrMsg(res.error || t('تعذر حفظ الفرع.', 'Failed to save branch.'));
      return;
    }
    setEditingBranch(null);
    setBrName('');
    setBrNameEn('');
    setBrArea('');
    setBrAddress('');
    setBrHours('يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً');
    setBrLat(undefined);
    setBrLng(undefined);
    setBrMsg(t('تم حفظ بيانات الفرع وموقعه بنجاح.', 'Branch saved successfully.'));
    window.setTimeout(() => setBrMsg(''), 3000);
  };

  const handleSendCustomNotification = (e: React.FormEvent) => {
    e.preventDefault();
    setNotifMsg('');
    const res = sendAdminNotification(notifTitle, notifBody);
    if (!res.ok) {
      setNotifMsg(res.error || t('تعذر إرسال الإشعار.', 'Failed to send notification.'));
      return;
    }
    setNotifBody('');
    setNotifMsg(t('تم إرسال الإشعار للمشتركين بنجاح.', 'Push notification sent!'));
    window.setTimeout(() => setNotifMsg(''), 3000);
  };

  const maxChartValue = Math.max(
    100,
    ...dayMetrics.chartDays.map((d) => Math.max(d.sales, d.expenses))
  );

  const rewardDesc = describeLoyaltyReward(loyaltySettings, menuItems);
  const mealItems = menuItems.filter(
    (m) =>
      m.category === 'shawarma' ||
      m.category === 'western' ||
      m.category === 'maria' ||
      m.category === 'offers'
  );
  const extraItems = menuItems.filter((m) => m.category === 'sides');
  const cardsList = Object.values(loyaltyCards);

  const handleAutoCancelExpired = () => {
    const res = autoCancelExpiredWhatsappOrders();
    setOrderActionMsg(
      res.count > 0
        ? t(
            `تم إلغاء ${res.count} طلب غير مؤكد تجاوز ١٥ دقيقة وإرجاع المخزون.`,
            `Auto-cancelled ${res.count} unconfirmed orders (>15m) & restored stock.`
          )
        : t('لا توجد طلبات غير مؤكدة تجاوزت ١٥ دقيقة.', 'No unconfirmed orders older than 15 minutes.')
    );
    window.setTimeout(() => setOrderActionMsg(''), 3500);
  };

  return (
    <>
      <div className="no-print space-y-6 pb-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#9C6F14]">
              <ShieldCheck className="h-4 w-4" />
              <span>
                {t('إدارة نظام المطعم', 'Restaurant Management System')} · {currentUser.email}
              </span>
            </p>
            <h1 className="mt-1 text-2xl font-black text-[#12100E]">
              {t('لوحة الإدارة', 'Admin Dashboard')}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (onNavigate ? onNavigate('home') : (window.location.hash = ''))}
              className="rounded-xl border border-[#12100E]/15 bg-[#FFFDF9] px-3.5 py-2 text-xs font-extrabold text-[#12100E]"
            >
              {t('العودة للموقع', 'Storefront')}
            </button>
            <button
              type="button"
              onClick={() => {
                signOut();
                if (onNavigate) onNavigate('home');
              }}
              className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/10 px-3.5 py-2 text-xs font-extrabold text-[#9E1C22]"
            >
              {t('خروج', 'Sign Out')}
            </button>
          </div>
        </div>

        {/* Default Admin Password Security Warning */}
        {isUsingDefaultAdminPassword && isAdmin && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#9E1C22]/35 bg-[#9E1C22]/10 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 font-black text-[#9E1C22]">
              <KeyRound className="h-4 w-4 shrink-0" />
              <span>{t('غير الباسورد الافتراضي', 'Change the default password')}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTab('settings')}
              className="rounded-lg bg-[#9E1C22] px-3.5 py-1.5 text-[11px] font-extrabold text-white"
            >
              {t('تغيير كلمة المرور الآن', 'Change Password Now')}
            </button>
          </div>
        )}

        {/* Sub-navigation Tabs */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto border-b border-[#12100E]/10 pb-2">
          {allowedTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                  active
                    ? 'bg-[#0D0C0B] text-[#D4A43A]'
                    : 'border border-[#12100E]/10 bg-[#FFFDF9] text-[#12100E]/75 hover:border-[#D4A43A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* 1. DAY SUMMARY + LOW STOCK ALERTS */}
        {activeTab === 'summary' && isAdmin && (
          <div className="space-y-6">
            {lowStockItems.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-amber-400/60 bg-amber-50 p-4 text-xs text-amber-950">
                <p className="flex items-center gap-1.5 font-black">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>{t('تنبيه انخفاض المخزون:', 'Low Stock Alerts:')}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {lowStockItems.map((item) => (
                    <span
                      key={item.id}
                      className="rounded-lg bg-white/85 px-2.5 py-1 font-extrabold text-amber-950"
                    >
                      {lang === 'en' ? item.nameEn || item.name : item.name}{' '}
                      {t(`قرب يخلص، باقي ${item.stockQuantity}`, `low stock (${item.stockQuantity} left)`)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
                <p className="text-xs font-bold text-[#12100E]/60">
                  {t('طلبات اليوم', "Today's Orders")}
                </p>
                <p className="font-mono-num mt-1.5 text-2xl font-black text-[#12100E]">
                  {dayMetrics.totalCount}
                </p>
                <p className="mt-1 text-[11px] font-bold text-[#12100E]/60">
                  {t('مكتمل:', 'Delivered:')} {dayMetrics.deliveredCount} ·{' '}
                  {t('ملغي:', 'Cancelled:')}{' '}
                  <span className="text-[#9E1C22]">{dayMetrics.cancelledCount}</span>
                </p>
              </div>

              <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
                <p className="text-xs font-bold text-[#12100E]/60">
                  {t('إجمالي مبيعات اليوم', "Today's Gross Sales")}
                </p>
                <p className="font-mono-num mt-1.5 text-2xl font-black text-[#9C6F14]">
                  {formatEgp(dayMetrics.grossSales, lang)}
                </p>
                <p className="mt-1 text-[11px] font-bold text-[#12100E]/60">
                  {t('كاش:', 'Cash:')} {formatEgp(dayMetrics.cashSales, lang)}
                </p>
              </div>

              <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
                <p className="text-xs font-bold text-[#12100E]/60">
                  {t('مدفوعات إلكترونية', 'Electronic Payments')}
                </p>
                <p className="font-mono-num mt-1.5 text-2xl font-black text-[#12100E]">
                  {formatEgp(dayMetrics.electronicSales, lang)}
                </p>
                <p className="mt-1 text-[11px] font-bold text-[#12100E]/60">
                  Vodafone Cash / InstaPay / Card
                </p>
              </div>

              <div className="rounded-2xl border border-[#D4A43A]/45 bg-[#0D0C0B] p-4 text-[#FAF6EE]">
                <p className="text-xs font-bold text-[#D4A43A]">
                  {t('صافي مبيعات اليوم', "Today's Net Sales")}
                </p>
                <p className="font-mono-num mt-1.5 text-2xl font-black">
                  {formatEgp(dayMetrics.netSales, lang)}
                </p>
                <p className="mt-1 text-[11px] font-bold opacity-75">
                  {t('المصروفات:', 'Expenses:')} {formatEgp(dayMetrics.todaysExpenses, lang)}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-black text-[#12100E]">
                  {t('المبيعات والمصروفات — آخر ٧ أيام', 'Sales vs Expenses — Last 7 Days')}
                </h2>
              </div>
              <div className="grid h-52 grid-cols-7 items-end gap-2 border-b border-[#12100E]/10 pt-6 pb-2">
                {dayMetrics.chartDays.map((day) => {
                  const salesHeight = Math.round((day.sales / maxChartValue) * 140);
                  const expHeight = Math.round((day.expenses / maxChartValue) * 140);
                  return (
                    <div key={day.date} className="flex flex-col items-center gap-2">
                      <div className="flex h-36 items-end gap-1.5">
                        <div
                          title={`${t('مبيعات', 'Sales')}: ${formatEgp(day.sales, lang)}`}
                          style={{ height: `${Math.max(4, salesHeight)}px` }}
                          className="w-3.5 rounded-t bg-[#D4A43A] sm:w-5"
                        />
                        <div
                          title={`${t('مصروفات', 'Expenses')}: ${formatEgp(day.expenses, lang)}`}
                          style={{ height: `${Math.max(4, expHeight)}px` }}
                          className="w-3.5 rounded-t bg-[#0D0C0B] sm:w-5"
                        />
                      </div>
                      <span className="text-[11px] font-bold text-[#12100E]/70">{day.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 2. ORDERS MANAGEMENT & AUTO-CANCEL */}
        {activeTab === 'orders' && canOrders && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#12100E]/45 ${
                    lang === 'en' ? 'left-3' : 'right-3'
                  }`}
                />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder={t(
                    'بحث بكود الطلب، اسم العميل، أو رقم الموبايل...',
                    'Search by order code, customer name, or phone...'
                  )}
                  className={`gb-input ${lang === 'en' ? 'pl-9' : 'pr-9'}`}
                />
              </div>
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value as OrderStatus | 'all')}
                className="gb-input sm:w-44"
              >
                <option value="all">{t('كل الحالات', 'All Statuses')}</option>
                <option value="new">{t('تم الاستلام', 'Received')}</option>
                <option value="preparing">{t('قيد التجهيز', 'Preparing')}</option>
                <option value="delivering">{t('مع الدليفري', 'With Courier')}</option>
                <option value="delivered">{t('تم التوصيل', 'Delivered')}</option>
                <option value="cancelled">{t('ملغي', 'Cancelled')}</option>
              </select>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleAutoCancelExpired}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#9E1C22]/30 bg-[#9E1C22]/8 px-3.5 py-2.5 text-xs font-extrabold text-[#9E1C22] hover:bg-[#9E1C22] hover:text-white"
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>{t('إلغاء تلقائي (>١٥ د بدون واتساب)', 'Auto-Cancel >15m')}</span>
                </button>
              )}
            </div>

            {orderActionMsg && (
              <p className="rounded-xl bg-[#0D0C0B] px-4 py-2.5 text-xs font-extrabold text-[#D4A43A]">
                {orderActionMsg}
              </p>
            )}

            <div className="space-y-3">
              {filteredAdminOrders.map((ord) => {
                const ageMin = Math.floor(
                  (Date.now() - new Date(ord.createdAt).getTime()) / 60_000
                );
                const needsWhatsappConfirm = ord.status === 'new' && !ord.whatsappConfirmed;

                return (
                  <div
                    key={ord.id}
                    className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num text-base font-black text-[#9C6F14]">
                            {ord.code}
                          </span>
                          <span className="text-xs font-extrabold text-[#12100E]">
                            {ord.customerName}
                          </span>
                          <span className="font-mono-num text-xs text-[#12100E]/65">
                            ({ord.phone})
                          </span>
                          {needsWhatsappConfirm && (
                            <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                              {t(
                                `بانتظار تأكيد واتساب (${ageMin} د)`,
                                `Awaiting WhatsApp (${ageMin}m)`
                              )}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#12100E]/65">
                          {lang === 'en' ? ord.branchNameEn || ord.branchName : ord.branchName} ·{' '}
                          {ord.writtenAddress}
                        </p>
                      </div>
                      <div className={lang === 'en' ? 'text-right' : 'text-left'}>
                        <p className="font-mono-num text-base font-black text-[#12100E]">
                          {formatEgp(ord.total, lang)}
                        </p>
                        <p className="text-[11px] font-bold text-[#9C6F14]">
                          {lang === 'en'
                            ? ORDER_STATUS_LABELS_EN[ord.status]
                            : ORDER_STATUS_LABELS[ord.status]}{' '}
                          ·{' '}
                          {lang === 'en'
                            ? PAYMENT_METHOD_LABELS_EN[ord.paymentMethod]
                            : PAYMENT_METHOD_LABELS[ord.paymentMethod]}{' '}
                          (
                          {lang === 'en'
                            ? PAYMENT_STATUS_LABELS_EN[ord.paymentStatus]
                            : PAYMENT_STATUS_LABELS[ord.paymentStatus]}
                          )
                        </p>
                      </div>
                    </div>

                    {ord.status !== 'cancelled' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#12100E]/8 pt-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {ord.status !== 'delivered' && (
                            <select
                              value={ord.assignedDeliveryUid || ''}
                              onChange={(e) => {
                                if (e.target.value) assignOrderToDelivery(ord.id, e.target.value);
                              }}
                              className="gb-input !w-auto !min-h-[36px] !py-1 text-xs"
                            >
                              <option value="">
                                {t('إسناد لدليفري...', 'Assign Delivery...')}
                              </option>
                              {deliveryDrivers.map((drv) => (
                                <option key={drv.uid} value={drv.uid}>
                                  {drv.name}
                                </option>
                              ))}
                            </select>
                          )}

                          {needsWhatsappConfirm && (
                            <button
                              type="button"
                              onClick={() => confirmOrderWhatsapp(ord.id)}
                              className="rounded-xl border border-[#1B6B3A]/35 bg-[#1B6B3A]/10 px-3 py-1.5 text-xs font-extrabold text-[#1B6B3A]"
                            >
                              {t('تأكيد واتساب', 'Confirm WhatsApp')}
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPrintOrder(ord);
                              window.setTimeout(() => window.print(), 100);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2 text-xs font-extrabold"
                          >
                            <Printer className="h-3.5 w-3.5 text-[#9C6F14]" />
                            <span>{t('طباعة 80mm', 'Print')}</span>
                          </button>

                          {ord.status !== 'delivered' && (
                            <button
                              type="button"
                              onClick={() =>
                                advanceOrderStatus(
                                  ord.id,
                                  ord.status === 'new'
                                    ? 'preparing'
                                    : ord.status === 'preparing'
                                    ? 'delivering'
                                    : 'delivered'
                                )
                              }
                              className="rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A]"
                            >
                              {t('تقديم المرحلة التالية', 'Advance Stage')}
                            </button>
                          )}

                          {isAdmin && ord.status !== 'delivered' && (
                            <button
                              type="button"
                              onClick={() => {
                                setAdminCancelOrder(ord);
                                setAdminCancelReason('');
                                setAdminCancelError('');
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#9E1C22]/30 bg-[#9E1C22]/8 px-3.5 py-2 text-xs font-extrabold text-[#9E1C22]"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>{t('إلغاء الطلب', 'Cancel')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. MENU & CATEGORIES */}
        {activeTab === 'menu' && canMenu && <AdminMenuManagerPanel />}

        {/* 4. HOMEPAGE CAROUSEL & BRANCH COUNT */}
        {activeTab === 'homepage' && canMenu && <AdminHomepagePanel />}

        {/* 5. TABLES & RESERVATIONS */}
        {activeTab === 'tables' && canBranches && <AdminTablesPanel />}

        {/* 6. SETTINGS: HOTLINES, PAYMENTS, DELIVERY ZONES, WORKING HOURS, SOCIAL */}
        {activeTab === 'settings' && isAdmin && <AdminSettingsOpsPanel />}

        {/* 6B. DEDICATED WHATSAPP SETTINGS */}
        {activeTab === 'whatsapp' && isAdmin && <AdminWhatsappSettingsPanel />}

        {/* 6C. MENU LINK & QR CODE GENERATOR */}
        {activeTab === 'menu_link' && (isAdmin || canMenu || canBranches) && (
          <AdminMenuLinkQrPanel />
        )}

        {/* 7. THEME: COLORS, FONTS & LIVE PREVIEW */}
        {activeTab === 'theme' && isAdmin && <AdminThemePanel />}

        {/* 8. COUPONS & 1+1 OFFERS */}
        {activeTab === 'coupons' && canMenu && <AdminCouponsOffersPanel />}

        {/* 9. LOYALTY CARD SETTINGS */}
        {activeTab === 'loyalty' && canLoyalty && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#12100E]/10 pb-4">
                <div>
                  <h2 className="text-base font-black text-[#12100E]">
                    {t('إعدادات كارت الولاء — Loyalty Card', 'Loyalty Card Settings')}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#12100E]/65">
                    {t(
                      'التعديلات تُطبّق تلقائياً على الطلب المكافأة القادم بدون أي أكواد خصم.',
                      'Changes apply automatically to the next unlocked reward order.'
                    )}
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#D4A43A]/45 bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A]">
                  <input
                    type="checkbox"
                    checked={loyaltySettings.is_active}
                    onChange={(e) => {
                      updateLoyaltySettings({ is_active: e.target.checked });
                      setLoyaltySavedMsg(t('تم تحديث حالة كارت الولاء', 'Loyalty status updated'));
                      window.setTimeout(() => setLoyaltySavedMsg(''), 2000);
                    }}
                    className="h-4 w-4 accent-[#D4A43A]"
                  />
                  <span>
                    {loyaltySettings.is_active
                      ? t('كارت الولاء: مُفعّل (ON)', 'Loyalty Card: ON')
                      : t('كارت الولاء: متوقف (OFF)', 'Loyalty Card: OFF')}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-extrabold text-[#12100E]">
                    {t('عدد الطلبات المطلوبة (الافتراضي 5)', 'Orders Needed (Default 5)')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={loyaltySettings.orders_needed}
                    onChange={(e) => {
                      const num = Math.max(1, Math.min(20, Number(e.target.value) || 5));
                      updateLoyaltySettings({ orders_needed: num });
                    }}
                    className="gb-input font-mono-num"
                  />
                </div>
                <div className="rounded-xl bg-[#FAF6EE] p-3 text-xs">
                  <p className="font-bold text-[#12100E]/65">{t('المكافأة النشطة:', 'Active Reward:')}</p>
                  <p className="mt-1 font-extrabold text-[#9C6F14]">
                    {lang === 'en' ? rewardDesc.labelEn : rewardDesc.labelAr}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {[
                  { type: 'free_order' as LoyaltyRewardType, title: t('الاوردر مجاني بالكامل', 'Entire Order Free') },
                  { type: 'free_meal' as LoyaltyRewardType, title: t('وجبة مجانية مع الاوردر', 'Free Meal') },
                  { type: 'free_extra' as LoyaltyRewardType, title: t('إضافة مجانية مع الاوردر', 'Free Extra') },
                  { type: 'discount_50_order' as LoyaltyRewardType, title: t('خصم 50% على الاوردر بالكامل', '50% Off Order') },
                  { type: 'discount_50_item' as LoyaltyRewardType, title: t('خصم 50% على صنف معين', '50% Off Item') },
                ].map((opt) => {
                  const selected = loyaltySettings.reward_type === opt.type;
                  return (
                    <label
                      key={opt.type}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                        selected
                          ? 'border-[#D4A43A] bg-[#D4A43A]/14'
                          : 'border-[#12100E]/12 bg-[#FAF6EE]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="loyaltyRewardType"
                        checked={selected}
                        onChange={() => {
                          let nextItemId = loyaltySettings.reward_item_id;
                          if (opt.type === 'free_extra' && extraItems[0]) nextItemId = extraItems[0].id;
                          else if (opt.type === 'free_meal' && mealItems[0]) nextItemId = mealItems[0].id;
                          updateLoyaltySettings({ reward_type: opt.type, reward_item_id: nextItemId });
                          setLoyaltySavedMsg(t('تم حفظ نوع الهدية', 'Reward saved'));
                          window.setTimeout(() => setLoyaltySavedMsg(''), 2000);
                        }}
                      />
                      <span className="text-xs font-extrabold text-[#12100E]">{opt.title}</span>
                    </label>
                  );
                })}

                {(loyaltySettings.reward_type === 'free_meal' ||
                  loyaltySettings.reward_type === 'free_extra' ||
                  loyaltySettings.reward_type === 'discount_50_item') && (
                  <select
                    value={loyaltySettings.reward_item_id}
                    onChange={(e) => updateLoyaltySettings({ reward_item_id: e.target.value })}
                    className="gb-input"
                  >
                    {(loyaltySettings.reward_type === 'free_extra'
                      ? extraItems
                      : loyaltySettings.reward_type === 'free_meal'
                      ? mealItems
                      : menuItems
                    ).map((m) => (
                      <option key={m.id} value={m.id}>
                        {lang === 'en' ? m.nameEn || m.name : m.name} ({formatEgp(m.price, lang)})
                      </option>
                    ))}
                  </select>
                )}

                {loyaltySavedMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{loyaltySavedMsg}</p>}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5">
              <h2 className="text-base font-black text-[#12100E]">
                {t('سجل كروت الولاء', 'Loyalty Cards')} ({cardsList.length})
              </h2>
              <div className="space-y-2">
                {cardsList.map((card) => (
                  <div
                    key={card.phone}
                    className="flex items-center justify-between rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] px-3.5 py-2.5 text-xs"
                  >
                    <p className="font-mono-num font-black">{card.phone}</p>
                    <span className="font-mono-num font-black text-[#9C6F14]">
                      {card.stamps_count} / {loyaltySettings.orders_needed}
                      {card.is_reward_unlocked ? ' 🎁' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 10. BRANCHES & MAP */}
        {activeTab === 'branches' && canBranches && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSaveBranch}
              className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6"
            >
              <h2 className="text-base font-black text-[#12100E]">
                {editingBranch
                  ? t(`تعديل فرع: ${editingBranch.name}`, 'Edit Branch')
                  : t('إضافة فرع جديد', 'Add New Branch')}
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={brName}
                  onChange={(e) => setBrName(e.target.value)}
                  placeholder={t('اسم الفرع (عربي) *', 'Branch Name (AR) *')}
                  className="gb-input"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={brNameEn}
                  onChange={(e) => setBrNameEn(e.target.value)}
                  placeholder="Branch Name (EN)"
                  className="gb-input text-left"
                />
                <input
                  type="text"
                  value={brArea}
                  onChange={(e) => setBrArea(e.target.value)}
                  placeholder={t('المنطقة', 'Area')}
                  className="gb-input"
                />
                <input
                  type="text"
                  value={brHours}
                  onChange={(e) => setBrHours(e.target.value)}
                  placeholder={t('ساعات العمل', 'Hours')}
                  className="gb-input"
                />
              </div>
              <input
                type="text"
                required
                value={brAddress}
                onChange={(e) => setBrAddress(e.target.value)}
                placeholder={t('العنوان التفصيلي *', 'Written Address *')}
                className="gb-input"
              />
              <DeliveryMap
                key={editingBranch ? editingBranch.id : 'new-branch-map'}
                lat={brLat}
                lng={brLng}
                defaultZoom={12}
                onChangeLocation={(lat, lng) => {
                  setBrLat(lat);
                  setBrLng(lng);
                }}
                onClearLocation={() => {
                  setBrLat(undefined);
                  setBrLng(undefined);
                }}
              />
              {brMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{brMsg}</p>}
              <button
                type="submit"
                className="w-full rounded-xl bg-[#0D0C0B] py-3 text-xs font-extrabold text-[#D4A43A]"
              >
                {editingBranch ? t('حفظ تعديلات الفرع', 'Save Branch') : t('إضافة الفرع', 'Add Branch')}
              </button>
            </form>

            <div className="space-y-3 lg:col-span-6">
              <h2 className="text-base font-black text-[#12100E]">
                {t('الفروع الحالية', 'Branches')} ({branches.length})
              </h2>
              {branches.map((branch) => {
                const origin =
                  typeof window !== 'undefined'
                    ? window.location.origin
                    : 'https://elmotam.pages.dev';
                const branchMenuUrl = buildMenuLinkUrl(origin, 'branch', branch.id, false);
                const branchQrUrl = buildMenuLinkUrl(origin, 'branch', branch.id, true);
                const targetKey = buildMenuTargetKey('branch', branch.id);
                const branchStats = qrTracking[targetKey] || { scans: 0, opens: 0 };
                const branchDisplayName = lang === 'en' ? branch.nameEn || branch.name : branch.name;
                const restaurantDisplayName =
                  lang === 'en'
                    ? restaurantSettings.heroTitleEn || BRAND.englishName
                    : restaurantSettings.heroTitleAr || BRAND.name;

                return (
                  <div
                    key={branch.id}
                    className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-[#12100E]">{branchDisplayName}</h3>
                        <p className="text-[#12100E]/70">
                          {lang === 'en' ? branch.addressEn || branch.address : branch.address}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBranch(branch);
                            setBrName(branch.name);
                            setBrNameEn(branch.nameEn || '');
                            setBrArea(branch.area);
                            setBrAddress(branch.address);
                            setBrHours(branch.hours);
                            setBrLat(branch.branch_lat);
                            setBrLng(branch.branch_lng);
                          }}
                          className="rounded-lg border border-[#12100E]/12 bg-[#FAF6EE] p-1.5"
                        >
                          <Edit3 className="h-4 w-4 text-[#9C6F14]" />
                        </button>
                        {branches.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteBranch(branch.id)}
                            className="rounded-lg border border-[#12100E]/12 bg-[#FAF6EE] p-1.5"
                          >
                            <Trash2 className="h-4 w-4 text-[#9E1C22]" />
                          </button>
                        )}
                      </div>
                    </div>

                    {branch.branch_maps_link && (
                      <a
                        href={branch.branch_maps_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-extrabold text-[#9C6F14]"
                      >
                        <span>{t('عرض على الخريطة', 'View on Map')}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}

                    {/* Branch Menu Link & QR Code */}
                    <div className="flex flex-wrap items-center gap-4 border-t border-[#12100E]/10 pt-3">
                      <div className="keep-white shrink-0 rounded-xl border border-[#12100E]/15 bg-white p-2">
                        <QRCodeCanvas
                          value={branchQrUrl}
                          size={84}
                          bgColor="#FFFFFF"
                          fgColor="#000000"
                          level="H"
                          imageSettings={{
                            src: BRAND_LOGO,
                            height: 18,
                            width: 18,
                            excavate: true,
                          }}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <p
                          dir="ltr"
                          className="font-mono-num truncate rounded-lg border border-[#12100E]/10 bg-[#FAF6EE] px-2.5 py-1.5 text-[11px] font-bold text-[#12100E]"
                        >
                          {branchMenuUrl}
                        </p>
                        <p className="font-mono-num text-[11px] font-bold text-[#9C6F14]">
                          {t(
                            `تم مسح الكود ${branchStats.scans} مرة · فتح اللينك ${branchStats.opens} مرة`,
                            `Scanned ${branchStats.scans}x · Opened ${branchStats.opens}x`
                          )}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(branchMenuUrl);
                                setCopiedBranchId(branch.id);
                                window.setTimeout(() => setCopiedBranchId(null), 1600);
                              } catch {
                                // ignore
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0D0C0B] px-2.5 py-1.5 text-[11px] font-extrabold text-[#D4A43A]"
                          >
                            {copiedBranchId === branch.id ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>
                              {copiedBranchId === branch.id
                                ? t('تم النسخ', 'Copied')
                                : t('نسخ اللينك', 'Copy')}
                            </span>
                          </button>

                          <a
                            href={branchMenuUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => recordMenuLinkOpen(targetKey)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#12100E]/15 bg-[#FAF6EE] px-2.5 py-1.5 text-[11px] font-extrabold text-[#12100E]"
                          >
                            <ExternalLink className="h-3 w-3 text-[#9C6F14]" />
                            <span>{t('فتح', 'Open')}</span>
                          </a>

                          <button
                            type="button"
                            onClick={() =>
                              void downloadQrPng({
                                url: branchQrUrl,
                                filename: `qr-branch-${branch.id}.png`,
                                fgColor: '#000000',
                                logoSrc: BRAND_LOGO,
                                includeLogo: true,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#D4A43A] px-2.5 py-1.5 text-[11px] font-black text-[#0D0C0B]"
                          >
                            <Download className="h-3 w-3" />
                            <span>PNG</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void downloadQrPdf({
                                url: branchQrUrl,
                                displayLink: branchMenuUrl,
                                restaurantName: restaurantDisplayName,
                                subLabel: branchDisplayName,
                                scanPrompt: t(
                                  'امسح الكود وشوف المنيو',
                                  'Scan the QR Code to View the Menu'
                                ),
                                filename: `qr-branch-${branch.id}.pdf`,
                                fgColor: '#000000',
                                logoSrc: BRAND_LOGO,
                                includeLogo: true,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#12100E]/15 bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-[#12100E]"
                          >
                            <FileDown className="h-3 w-3 text-[#9C6F14]" />
                            <span>PDF</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 11. REPORTS, SHIFTS, EXPENSES, ITEM COSTS */}
        {activeTab === 'reports' && canReports && <AdminReportsFinancePanels />}

        {/* 12. NOTIFICATIONS */}
        {activeTab === 'notifications' && canNotifs && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSendCustomNotification}
              className="space-y-3.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6"
            >
              <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
                <Bell className="h-5 w-5 text-[#9C6F14]" />
                <span>{t('إرسال إشعار فوري للعملاء', 'Send Push Notification')}</span>
              </h2>
              <input
                type="text"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder={t('عنوان الإشعار', 'Title')}
                className="gb-input"
              />
              <textarea
                rows={3}
                required
                value={notifBody}
                onChange={(e) => setNotifBody(e.target.value)}
                placeholder={t('نص الإشعار أو العرض...', 'Notification text...')}
                className="gb-input resize-none"
              />
              {notifMsg && <p className="text-xs font-bold text-[#1B6B3A]">{notifMsg}</p>}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D0C0B] py-3 text-xs font-extrabold text-[#D4A43A]"
              >
                <Send className="h-4 w-4" />
                <span>{t('إرسال الإشعار الآن', 'Send Now')}</span>
              </button>
            </form>

            <div className="space-y-2.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
              <h3 className="text-sm font-black text-[#12100E]">
                {t('سجل الإشعارات المرسلة', 'Sent Notifications')} ({notifications.length})
              </h3>
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-[#12100E]/8 bg-[#FAF6EE] p-3 text-xs"
                  >
                    <p className="font-extrabold text-[#12100E]">{n.title}</p>
                    <p className="mt-0.5 text-[#12100E]/80">{n.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 13. PERMISSIONS (EMAIL + CHECKBOX RBAC) */}
        {activeTab === 'permissions' && isAdmin && <AdminPermissionsPanel />}

        {/* Admin Cancel Order Modal */}
        {adminCancelOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-[#9E1C22]/30 bg-[#FFFDF9] p-5 shadow-2xl">
              <h2 className="text-base font-black text-[#12100E]">
                {t(`إلغاء الطلب ${adminCancelOrder.code}`, `Cancel Order ${adminCancelOrder.code}`)}
              </h2>
              <textarea
                rows={3}
                value={adminCancelReason}
                onChange={(e) => setAdminCancelReason(e.target.value)}
                placeholder={t('سبب الإلغاء (إجباري)...', 'Reason (required)...')}
                className="gb-input mt-3 resize-none"
              />
              {adminCancelError && (
                <p className="mt-2 text-xs font-bold text-[#9E1C22]">{adminCancelError}</p>
              )}
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmAdminCancel}
                  className="flex-1 rounded-xl bg-[#9E1C22] py-2.5 text-xs font-extrabold text-white"
                >
                  {t('تأكيد الإلغاء', 'Confirm Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => setAdminCancelOrder(null)}
                  className="flex-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-2.5 text-xs font-extrabold"
                >
                  {t('تراجع', 'Back')}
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
