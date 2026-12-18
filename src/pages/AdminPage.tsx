import React, { useMemo, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Award,
  BarChart3,
  Bell,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  Lock,
  MapPin,
  Menu,
  MessageCircle,
  Package,
  Palette,
  Phone,
  QrCode,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  Star,
  Tag,
  Trash2,
  User,
  Users,
  UtensilsCrossed,
  X,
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
  AdminReviewsAnalyticsPanel,
  AdminSettingsOpsPanel,
  AdminTablesPanel,
  AdminWhatsappSettingsPanel,
} from '../components/admin/AdminOperationsPanels';
import { AdminReportsFinancePanels } from '../components/admin/AdminReportsFinancePanels';
import { AdminThemePanel } from '../components/admin/AdminThemePanel';
import { AdminPosConfigPanel, AdminPosReportsPanel } from '../pos/AdminPosPanels';
import {
  AdminCouponsSuitePanel,
  AdminHrAttendancePanel,
  AdminInventorySuppliersPanel,
  AdminReservationsSuitePanel,
} from '../suite/AdminSuiteOpsPanels';
import {
  AdminBranchesSuitePanel,
  AdminDashboardSuitePanel,
  AdminReviewsLoyaltyPanel,
  AdminWhatsappBackupSettingsPanel,
} from '../suite/AdminSuiteOverviewPanels';
import DeliveryMap from '../components/DeliveryMap';
import {
  BRAND,
  BRAND_LOGO,
  DEFAULT_NOTIFICATION_TEMPLATES,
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
import {
  AppPage,
  Branch,
  LoyaltyRewardType,
  NotificationTemplate,
  Order,
  OrderStatus,
} from '../types';
import { downloadOrdersReportExcel } from '../utils/excelExport';
import {
  buildMenuLinkUrl,
  buildMenuTargetKey,
  downloadQrPdf,
  downloadQrPng,
} from '../utils/qrExport';

interface AdminPageProps {
  onOpenAuth: () => void;
  onNavigate?: (page: AppPage) => void;
}

type AdminTab =
  | 'summary'
  | 'orders'
  | 'shifts'
  | 'reports'
  | 'reviews'
  | 'costs'
  | 'coupons'
  | 'permissions'
  | 'menu_link'
  | 'homepage'
  | 'theme'
  | 'whatsapp'
  | 'menu'
  | 'tables'
  | 'settings'
  | 'loyalty'
  | 'branches'
  | 'notifications'
  | 'pos_config'
  | 'pos_voids'
  | 'pos_reports'
  | 'pos_closings'
  | 'suite_dashboard'
  | 'suite_coupons'
  | 'suite_inventory'
  | 'suite_hr'
  | 'suite_reservations'
  | 'suite_reviews'
  | 'suite_branches'
  | 'suite_whatsapp';

function localDateKey(isoOrDate: string): string {
  return isoOrDate.slice(0, 10);
}

export default function AdminPage({ onOpenAuth, onNavigate }: AdminPageProps) {
  const {
    currentUser,
    usersList,
    deliveryDrivers,
    menuItems,
    branches,
    orders,
    expenses,
    loyaltyCards,
    loyaltySettings,
    restaurantSettings,
    notifications,
    qrTracking,
    advanceOrderStatus,
    confirmClosedOrder,
    assignOrderToDelivery,
    confirmOrderWhatsapp,
    cancelOrder,
    updateLoyaltySettings,
    updateRestaurantSettings,
    saveConfigToServer,
    addBranch,
    updateBranch,
    deleteBranch,
    sendAdminNotification,
    recordMenuLinkOpen,
    signOut,
  } = useStore();
  const { lang, t } = useLanguage();

  const roleStr = String(currentUser?.role || '');
  const isAdmin = roleStr === 'admin' || roleStr === 'owner';
  const isCashier = roleStr === 'cashier';
  const isDelivery = roleStr === 'delivery';
  const isCustomStaff = Boolean(currentUser && !isAdmin && !isCashier && !isDelivery);

  const rolePermsMatrix = restaurantSettings.rolePermissions;
  const matrixForRole = isCashier
    ? rolePermsMatrix?.cashier
    : isDelivery
    ? rolePermsMatrix?.delivery
    : undefined;

  const canOrders =
    isAdmin ||
    (matrixForRole ? Boolean(matrixForRole.orders) : isCashier || isDelivery) ||
    (isCustomStaff && hasPermission(currentUser, 'viewOrders'));
  const canMenu =
    isAdmin ||
    (matrixForRole ? Boolean(matrixForRole.menu) : false) ||
    (isCustomStaff && hasPermission(currentUser, 'editMenu'));
  const canBranches =
    isAdmin ||
    (matrixForRole ? Boolean(matrixForRole.reservations) : false) ||
    (isCustomStaff && hasPermission(currentUser, 'manageBranches'));
  const canLoyalty = isAdmin || (isCustomStaff && hasPermission(currentUser, 'manageLoyalty'));
  const canNotifs = isAdmin || (isCustomStaff && hasPermission(currentUser, 'sendNotifications'));
  const canReports =
    isAdmin ||
    (matrixForRole ? Boolean(matrixForRole.reports) : false) ||
    (isCustomStaff && hasPermission(currentUser, 'viewReports'));
  const canSettings = isAdmin || (matrixForRole ? Boolean(matrixForRole.settings) : false);
  const canReviews = isAdmin || (matrixForRole ? Boolean(matrixForRole.reviews) : isCashier);
  const canShifts = isAdmin || isCashier || canReports;

  const tabs: { id: AdminTab; label: string; icon: typeof BarChart3; allowed: boolean; keywords: string[] }[] = [
    { id: 'summary', label: t('ملخص اليوم', 'Today Summary'), icon: BarChart3, allowed: isAdmin || isCashier, keywords: ['ملخص', 'يوم', 'summary'] },
    { id: 'orders', label: t('الطلبات', 'Orders'), icon: FileSpreadsheet, allowed: canOrders, keywords: ['طلب', 'طلبات', 'orders'] },
    { id: 'shifts', label: t('الورديات', 'Shifts'), icon: Clock, allowed: canShifts, keywords: ['وردية', 'الورديات', 'shifts', 'closing'] },
    { id: 'reports', label: t('التقارير', 'Reports'), icon: BarChart3, allowed: canReports, keywords: ['تقرير', 'التقارير', 'reports', 'finance'] },
    { id: 'reviews', label: t('التقييمات والتحليلات', 'Reviews & Analytics'), icon: Star, allowed: canReviews, keywords: ['تقييم', 'تقييمات', 'reviews', 'analytics'] },
    { id: 'costs', label: t('تكلفة الأصناف', 'Item Costs'), icon: Edit3, allowed: canMenu || canReports, keywords: ['تكلفة', 'أصناف', 'costs'] },
    { id: 'coupons', label: t('الخصومات', 'Discounts'), icon: Tag, allowed: canMenu, keywords: ['خصم', 'خصومات', 'discounts', 'coupons'] },
    { id: 'permissions', label: t('الفريق والصلاحيات', 'Team & Permissions'), icon: Users, allowed: isAdmin, keywords: ['فريق', 'صلاحيات', 'team', 'permissions'] },
    { id: 'menu_link', label: t('كود QR للمنيو', 'Menu QR Link'), icon: QrCode, allowed: isAdmin || canMenu || canBranches, keywords: ['qr', 'منيو', 'كود', 'menu link'] },
    { id: 'homepage', label: t('إعدادات الصفحة الرئيسية', 'Homepage Settings'), icon: Sparkles, allowed: canMenu, keywords: ['رئيسية', 'homepage', 'بانر'] },
    { id: 'theme', label: t('ألوان الموقع', 'Website Colors'), icon: Palette, allowed: isAdmin, keywords: ['ألوان', 'لون', 'colors', 'theme'] },
    { id: 'whatsapp', label: t('إعدادات الواتساب', 'WhatsApp Settings'), icon: MessageCircle, allowed: isAdmin, keywords: ['واتساب', 'whatsapp', 'تواصل'] },
    { id: 'menu', label: t('المنيو والأقسام', 'Menu & Categories'), icon: UtensilsCrossed, allowed: canMenu, keywords: ['منيو', 'أقسام', 'menu'] },
    { id: 'tables', label: t('الطاولات والحجز', 'Tables'), icon: CalendarClock, allowed: canBranches, keywords: ['طاولة', 'طاولات', 'tables'] },
    { id: 'settings', label: t('الإعدادات العامة', 'Settings'), icon: Settings, allowed: canSettings, keywords: ['إعدادات', 'settings'] },
    { id: 'loyalty', label: t('كارت الولاء', 'Loyalty Card'), icon: Award, allowed: canLoyalty, keywords: ['ولاء', 'loyalty'] },
    { id: 'branches', label: t('الفروع', 'Branches'), icon: MapPin, allowed: isAdmin || canBranches, keywords: ['فروع', 'branches'] },
    { id: 'notifications', label: t('الإشعارات', 'Notifications'), icon: Bell, allowed: canNotifs, keywords: ['إشعارات', 'notifications'] },
    { id: 'pos_config', label: t('الطاولات والإضافات', 'POS Tables & Extras'), icon: UtensilsCrossed, allowed: isAdmin, keywords: ['طاولات', 'اكسترا', 'إضافات', 'صالة', 'pos', 'tables', 'extras'] },
    { id: 'pos_voids', label: t('تقرير الفويد', 'Void Report'), icon: ShieldAlert, allowed: isAdmin || canReports, keywords: ['فويد', 'إلغاء', 'void', 'تقرير'] },
    { id: 'pos_reports', label: t('تقارير المبيعات والهولد', 'POS Sales & Hold'), icon: BarChart3, allowed: isAdmin || canReports, keywords: ['مبيعات', 'هولد', 'خصم', 'pos', 'hold', 'discount', 'reports'] },
    { id: 'pos_closings', label: t('تقارير التقفيلة', 'Shift Closings'), icon: Lock, allowed: isAdmin || canReports, keywords: ['تقفيلة', 'شيفت', 'closing', 'shifts'] },
    { id: 'suite_dashboard', label: t('لوحة التحكم الشاملة', 'Executive Dashboard'), icon: BarChart3, allowed: isAdmin || canReports, keywords: ['لوحة', 'تحكم', 'dashboard', 'احصائيات'] },
    { id: 'suite_coupons', label: t('الكوبونات والتوفير', 'Suite Coupons'), icon: Tag, allowed: isAdmin, keywords: ['كوبون', 'خصم', 'coupons', 'elmotam10'] },
    { id: 'suite_inventory', label: t('المخزون والموردين', 'Inventory & Suppliers'), icon: Package, allowed: isAdmin || canReports, keywords: ['مخزون', 'مورد', 'فواتير', 'inventory', 'suppliers'] },
    { id: 'suite_hr', label: t('الموظفين والحضور والمرتبات', 'HR & Payroll'), icon: Users, allowed: isAdmin, keywords: ['موظفين', 'حضور', 'انصراف', 'مرتب', 'payroll', 'hr'] },
    { id: 'suite_reservations', label: t('الحجوزات الأونلاين', 'Online Reservations'), icon: CalendarClock, allowed: isAdmin || canBranches, keywords: ['حجز', 'حجوزات', 'reservations'] },
    { id: 'suite_reviews', label: t('التقييمات والنقاط والآجل', 'Reviews, Loyalty & Credit'), icon: Star, allowed: isAdmin || canReviews, keywords: ['تقييم', 'نقاط', 'ولاء', 'آجل', 'تقسيط', 'loyalty'] },
    { id: 'suite_branches', label: t('الفروع المتعددة', 'Multi-Branch'), icon: MapPin, allowed: isAdmin, keywords: ['فروع', 'مدير', 'branches'] },
    { id: 'suite_whatsapp', label: t('واتساب وQR والنسخ الاحتياطي', 'WhatsApp, QR & Backups'), icon: MessageCircle, allowed: isAdmin, keywords: ['واتساب', 'طباعة', 'qr', 'نسخة', 'backup'] },
  ];

  const allowedTabs = tabs.filter((tb) => tb.allowed);
  const [selectedTab, setSelectedTab] = useState<AdminTab>(() => {
    if (typeof window !== 'undefined') {
      const sub = window.location.pathname.replace(/\/+$/, '');
      if (sub === '/admin/settings') return 'settings';
    }
    return allowedTabs[0]?.id || 'orders';
  });
  const activeTab = allowedTabs.some((tb) => tb.id === selectedTab)
    ? selectedTab
    : allowedTabs[0]?.id || 'orders';

  const [sidebarSearch, setSidebarSearch] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const filteredTabs = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return allowedTabs;
    return allowedTabs.filter(
      (tb) =>
        tb.label.toLowerCase().includes(q) ||
        tb.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [allowedTabs, sidebarSearch]);

  // Orders Tab state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [orderActionMsg, setOrderActionMsg] = useState('');
  const [adminCancelOrder, setAdminCancelOrder] = useState<Order | null>(null);
  const [adminCancelReason, setAdminCancelReason] = useState('');
  const [adminCancelError, setAdminCancelError] = useState('');
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);

  // Loyalty Tab state
  const [loyaltySavedMsg, setLoyaltySavedMsg] = useState('');

  // Branches Tab state
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [brName, setBrName] = useState('');
  const [brNameEn, setBrNameEn] = useState('');
  const [brArea, setBrArea] = useState('');
  const [brAddress, setBrAddress] = useState('');
  const [brPhone, setBrPhone] = useState('');
  const [brLandline, setBrLandline] = useState('');
  const [brHours, setBrHours] = useState('يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً');
  const [brMapsLink, setBrMapsLink] = useState('');
  const [brMapsLinkError, setBrMapsLinkError] = useState('');
  const [brLat, setBrLat] = useState<number | undefined>(undefined);
  const [brLng, setBrLng] = useState<number | undefined>(undefined);
  const [brMsg, setBrMsg] = useState('');
  const [copiedBranchId, setCopiedBranchId] = useState<string | null>(null);

  // Notifications Tab state
  const [notifTitle, setNotifTitle] = useState(restaurantSettings.heroTitleAr || BRAND.name);
  const [notifBody, setNotifBody] = useState('');
  const [notifMsg, setNotifMsg] = useState('');
  const [notifTemplates, setNotifTemplates] = useState<NotificationTemplate[]>(
    restaurantSettings.notificationTemplates || DEFAULT_NOTIFICATION_TEMPLATES
  );
  const [tplSaving, setTplSaving] = useState(false);
  const [tplMsg, setTplMsg] = useState('');
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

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
      if (isDelivery && o.assignedDeliveryUid !== currentUser.uid) return false;
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      const q = orderSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        o.code.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (!isDelivery && o.phone.includes(q))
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
    setBrMapsLinkError('');

    const cleanMapsLink = brMapsLink.trim();
    if (cleanMapsLink) {
      const lower = cleanMapsLink.toLowerCase();
      if (!lower.includes('google.com/maps') && !lower.includes('maps.app.goo.gl')) {
        setBrMapsLinkError(t('من فضلك الصق لينك جوجل مابس صحيح', 'Please paste a valid Google Maps link'));
        return;
      }
    }

    const payload = {
      name: brName.trim(),
      nameEn: brNameEn.trim(),
      area: brArea.trim() || 'القاهرة الكبرى',
      address: brAddress.trim(),
      phone: brPhone.trim(),
      landline: brLandline.trim(),
      hours: brHours.trim() || 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
      branch_maps_link: cleanMapsLink || undefined,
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
    setBrPhone('');
    setBrLandline('');
    setBrHours('يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً');
    setBrMapsLink('');
    setBrMapsLinkError('');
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

  return (
    <>
      <div className="no-print min-h-screen bg-[#FAF6EE] text-[#12100E] flex flex-row-reverse" dir="rtl">
        {/* Mobile Backdrop */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/50 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* Fixed Right Sidebar */}
        <aside
          className={`fixed right-0 top-0 z-50 h-screen bg-[#FFFDF9] border-l border-[#12100E]/10 transition-all duration-300 flex flex-col ${
            isCollapsed ? 'w-20' : 'w-72'
          } ${
            mobileOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
          }`}
        >
          {/* Sidebar Header */}
          <div className="flex items-center justify-between p-4 border-b border-[#12100E]/15">
            {!isCollapsed ? (
              <div className="flex items-center gap-2.5 overflow-hidden">
                <img
                  src={restaurantSettings.logoUrl || BRAND_LOGO}
                  alt={lang === 'en' ? restaurantSettings.heroTitleEn || BRAND.englishName : restaurantSettings.heroTitleAr || BRAND.name}
                  className="h-9 w-9 rounded-xl object-cover border border-[#D4A43A]"
                />
                <div className="truncate">
                  <p className="text-xs font-black text-[#12100E] truncate">
                    {lang === 'en' ? restaurantSettings.heroTitleEn || BRAND.englishName : restaurantSettings.heroTitleAr || BRAND.name}
                  </p>
                  <p className="text-[10px] text-[#9C6F14] font-bold">{t('لوحة الإدارة', 'Admin Panel')}</p>
                </div>
              </div>
            ) : (
              <img
                src={restaurantSettings.logoUrl || BRAND_LOGO}
                alt={lang === 'en' ? restaurantSettings.heroTitleEn || BRAND.englishName : restaurantSettings.heroTitleAr || BRAND.name}
                className="mx-auto h-9 w-9 rounded-xl object-cover border border-[#D4A43A]"
              />
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsCollapsed(!isCollapsed)}
                className="hidden lg:flex items-center justify-center h-8 w-8 rounded-lg bg-[#FAF6EE] hover:bg-[#12100E]/10 text-[#12100E]"
                title={isCollapsed ? t('توسيع القائمة', 'Expand Sidebar') : t('تصغير القائمة', 'Collapse Sidebar')}
              >
                {isCollapsed ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="lg:hidden flex items-center justify-center h-8 w-8 rounded-lg bg-[#FAF6EE] text-[#12100E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search Bar in Sidebar */}
          {!isCollapsed && (
            <div className="p-3 border-b border-[#12100E]/10">
              <div className="relative">
                <Search className="absolute right-3 top-2.5 h-4 w-4 text-[#12100E]/40" />
                <input
                  type="text"
                  value={sidebarSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSidebarSearch(val);
                    const match = allowedTabs.find(
                      (tb) =>
                        tb.label.toLowerCase().includes(val.toLowerCase()) ||
                        tb.keywords.some((k) => k.toLowerCase().includes(val.toLowerCase()))
                    );
                    if (match && val.trim().length >= 2) {
                      setSelectedTab(match.id);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && filteredTabs.length > 0) {
                      setSelectedTab(filteredTabs[0].id);
                      setSidebarSearch('');
                      setMobileOpen(false);
                    }
                  }}
                  placeholder={t('ابحث في الإدارة...', 'Search admin...')}
                  className="w-full rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] pr-9 pl-3 py-2 text-xs font-bold text-[#12100E] placeholder:text-[#12100E]/40 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Navigation Items List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5 no-scrollbar">
            {filteredTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSelectedTab(tab.id);
                    setMobileOpen(false);
                    setSidebarSearch('');
                  }}
                  title={isCollapsed ? tab.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-black transition ${
                    active
                      ? 'bg-[#0D0C0B] text-[#D4A43A] shadow-md'
                      : 'text-[#12100E]/80 hover:bg-[#FAF6EE] hover:text-[#0D0C0B]'
                  } ${isCollapsed ? 'justify-center' : ''}`}
                >
                  <Icon className={`h-4.5 w-4.5 shrink-0 ${active ? 'text-[#D4A43A]' : 'text-[#9C6F14]'}`} />
                  {!isCollapsed && <span className="truncate text-right">{tab.label}</span>}
                </button>
              );
            })}

            {isAdmin && (
              <div className="mt-3 space-y-1.5 border-t border-[#12100E]/10 pt-3">
                {!isCollapsed && (
                  <p className="px-3 text-[10px] font-extrabold text-[#9C6F14]">
                    {t('شاشات الكاشير (POS)', 'POS Screens')}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate?.('hall-cashier');
                  }}
                  title={isCollapsed ? t('كاشير الصالة', 'Hall Cashier') : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-black bg-[#1B6B3A]/10 text-[#1B6B3A] hover:bg-[#1B6B3A] hover:text-white transition ${
                    isCollapsed ? 'justify-center' : ''
                  }`}
                >
                  <UtensilsCrossed className="h-4.5 w-4.5 shrink-0" />
                  {!isCollapsed && <span className="truncate text-right">{t('كاشير الصالة', 'Hall Cashier')}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate?.('delivery-cashier');
                  }}
                  title={isCollapsed ? t('كاشير الدليفري', 'Delivery Cashier') : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-black bg-[#D4A43A]/15 text-[#9C6F14] hover:bg-[#D4A43A] hover:text-[#0D0C0B] transition ${
                    isCollapsed ? 'justify-center' : ''
                  }`}
                >
                  <Send className="h-4.5 w-4.5 shrink-0" />
                  {!isCollapsed && <span className="truncate text-right">{t('كاشير الدليفري', 'Delivery Cashier')}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate?.('kitchen');
                  }}
                  title={isCollapsed ? t('شاشة المطبخ KDS', 'Kitchen KDS') : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-black bg-[#0D0C0B] text-[#D4A43A] hover:bg-[#1a1815] transition ${
                    isCollapsed ? 'justify-center' : ''
                  }`}
                >
                  <UtensilsCrossed className="h-4.5 w-4.5 shrink-0" />
                  {!isCollapsed && <span className="truncate text-right">{t('شاشة المطبخ KDS', 'Kitchen KDS')}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate?.('order-online');
                  }}
                  title={isCollapsed ? t('اطلب أونلاين والتتبع', 'Online Order') : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-black bg-[#FAF6EE] text-[#12100E] hover:bg-[#D4A43A]/20 transition ${
                    isCollapsed ? 'justify-center' : ''
                  }`}
                >
                  <ExternalLink className="h-4.5 w-4.5 shrink-0 text-[#9C6F14]" />
                  {!isCollapsed && <span className="truncate text-right">{t('اطلب أونلاين / التتبع', 'Order Online / Track')}</span>}
                </button>
              </div>
            )}
          </div>

          {/* Sidebar Footer */}
          <div className="p-3 border-t border-[#12100E]/10 space-y-2 bg-[#FFFDF9]">
            {!isCollapsed && (
              <div className="px-2 py-1 text-[11px] text-[#12100E]/60 truncate">
                <span className="font-bold text-[#12100E]">{currentUser.name || currentUser.email}</span>
                <span className="block text-[10px] text-[#9C6F14] uppercase">{currentUser.role}</span>
              </div>
            )}
            <div className={`flex gap-1.5 ${isCollapsed ? 'flex-col items-center' : ''}`}>
              <button
                type="button"
                onClick={() => (onNavigate ? onNavigate('home') : (window.location.hash = ''))}
                title={t('العودة للموقع', 'Storefront')}
                className={`flex items-center justify-center gap-1 rounded-xl bg-[#FAF6EE] p-2 text-xs font-extrabold text-[#12100E] hover:bg-[#12100E]/10 ${
                  isCollapsed ? 'w-full' : 'flex-1'
                }`}
              >
                <span>{t('الموقع', 'Store')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  signOut();
                  if (onNavigate) onNavigate('home');
                }}
                title={t('خروج', 'Sign Out')}
                className={`flex items-center justify-center gap-1 rounded-xl bg-[#9E1C22]/10 p-2 text-xs font-extrabold text-[#9E1C22] hover:bg-[#9E1C22]/20 ${
                  isCollapsed ? 'w-full' : 'flex-1'
                }`}
              >
                <span>{t('خروج', 'Logout')}</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className={`flex-1 min-w-0 transition-all duration-300 ${isCollapsed ? 'lg:mr-20' : 'lg:mr-72'}`}>
          {/* Top Mobile Header */}
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[#12100E]/10 bg-[#FFFDF9]/90 px-3 py-3 backdrop-blur-md sm:px-4 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden flex shrink-0 items-center justify-center h-9 w-9 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] text-[#12100E]"
                aria-label="Open Sidebar"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-black text-[#12100E] sm:text-lg">
                  {allowedTabs.find((tb) => tb.id === activeTab)?.label || t('لوحة الإدارة', 'Admin Dashboard')}
                </h1>
                <p className="truncate text-[11px] font-bold text-[#9C6F14]">
                  {t('إدارة فورية وآمنة للمطعم', 'Instant Secure Management')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {pushPerm === 'default' && (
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3 py-1.5 text-xs font-extrabold text-[#D4A43A]"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('تفعيل إشعارات الطلبات', 'Enable Order Alerts')}</span>
                </button>
              )}
              <span className="hidden sm:inline text-xs font-bold text-[#12100E]/70">
                {currentUser.email}
              </span>
              <button
                type="button"
                onClick={() => (onNavigate ? onNavigate('home') : (window.location.hash = ''))}
                className="rounded-xl border border-[#12100E]/15 bg-white px-3 py-1.5 text-xs font-extrabold text-[#12100E]"
              >
                {t('العودة للموقع', 'Storefront')}
              </button>
            </div>
          </header>

          <main className="p-4 sm:p-6 lg:p-8 space-y-6 pb-20">

            {/* Dedicated Single-Render Tabs */}
            {activeTab === 'shifts' && canShifts && <AdminReportsFinancePanels key="shifts" initialSubTab="shifts" />}
            {activeTab === 'reports' && canReports && <AdminReportsFinancePanels key="reports" initialSubTab="analytics" />}
            {activeTab === 'reviews' && canReviews && <AdminReviewsAnalyticsPanel key="reviews" />}
            {activeTab === 'costs' && (canMenu || canReports) && <AdminReportsFinancePanels key="costs" initialSubTab="costs" />}
            {activeTab === 'coupons' && canMenu && <AdminCouponsOffersPanel key="coupons" />}
            {activeTab === 'permissions' && isAdmin && <AdminPermissionsPanel key="permissions" />}
            {activeTab === 'menu_link' && (isAdmin || canMenu || canBranches) && <AdminMenuLinkQrPanel key="menu_link" />}
            {activeTab === 'homepage' && canMenu && <AdminHomepagePanel key="homepage" />}
            {activeTab === 'theme' && isAdmin && <AdminThemePanel key="theme" />}
            {activeTab === 'whatsapp' && isAdmin && <AdminWhatsappSettingsPanel key="whatsapp" />}
            {activeTab === 'menu' && canMenu && <AdminMenuManagerPanel key="menu" />}
            {activeTab === 'tables' && canBranches && <AdminTablesPanel key="tables" />}
            {activeTab === 'settings' && canSettings && (
              <AdminSettingsOpsPanel
                key="settings"
                onCredentialsUpdated={() => onNavigate?.('admin-login')}
              />
            )}
            {activeTab === 'pos_config' && isAdmin && <AdminPosConfigPanel key="pos_config" />}
            {activeTab === 'pos_voids' && (isAdmin || canReports) && (
              <AdminPosReportsPanel key="pos_voids" initialTab="voids" />
            )}
            {activeTab === 'pos_reports' && (isAdmin || canReports) && (
              <AdminPosReportsPanel key="pos_reports" initialTab="sales" />
            )}
            {activeTab === 'pos_closings' && (isAdmin || canReports) && (
              <AdminPosReportsPanel key="pos_closings" initialTab="closings" />
            )}
            {activeTab === 'suite_dashboard' && (isAdmin || canReports) && <AdminDashboardSuitePanel key="suite_dashboard" />}
            {activeTab === 'suite_coupons' && isAdmin && <AdminCouponsSuitePanel key="suite_coupons" />}
            {activeTab === 'suite_inventory' && (isAdmin || canReports) && <AdminInventorySuppliersPanel key="suite_inventory" />}
            {activeTab === 'suite_hr' && isAdmin && <AdminHrAttendancePanel key="suite_hr" />}
            {activeTab === 'suite_reservations' && (isAdmin || canBranches) && <AdminReservationsSuitePanel key="suite_reservations" />}
            {activeTab === 'suite_reviews' && (isAdmin || canReviews) && <AdminReviewsLoyaltyPanel key="suite_reviews" />}
            {activeTab === 'suite_branches' && isAdmin && <AdminBranchesSuitePanel key="suite_branches" />}
            {activeTab === 'suite_whatsapp' && isAdmin && <AdminWhatsappBackupSettingsPanel key="suite_whatsapp" />}

        {/* 1. DAY SUMMARY */}
        {activeTab === 'summary' && (isAdmin || isCashier) && (
          <div className="space-y-6">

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
              <div className="grid h-52 grid-cols-7 items-end gap-1 border-b border-[#12100E]/10 pt-6 pb-2 sm:gap-2">
                {dayMetrics.chartDays.map((day) => {
                  const salesHeight = Math.round((day.sales / maxChartValue) * 140);
                  const expHeight = Math.round((day.expenses / maxChartValue) * 140);
                  return (
                    <div key={day.date} className="flex flex-col items-center gap-2">
                      <div className="flex h-36 items-end gap-1 sm:gap-1.5">
                        <div
                          title={`${t('مبيعات', 'Sales')}: ${formatEgp(day.sales, lang)}`}
                          style={{ height: `${Math.max(4, salesHeight)}px` }}
                          className="w-2.5 rounded-t bg-[#D4A43A] sm:w-5"
                        />
                        <div
                          title={`${t('مصروفات', 'Expenses')}: ${formatEgp(day.expenses, lang)}`}
                          style={{ height: `${Math.max(4, expHeight)}px` }}
                          className="w-2.5 rounded-t bg-[#0D0C0B] sm:w-5"
                        />
                      </div>
                      <span className="text-[10px] font-bold text-[#12100E]/70 sm:text-[11px]">{day.label}</span>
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
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#1B6B3A]/25 bg-[#1B6B3A]/10 px-3 py-2 text-xs font-extrabold text-[#1B6B3A]">
                <Clock className="h-3.5 w-3.5" />
                <span>{t('مدة تأكيد الطلب: مفتوح دائما', 'Order Confirmation: Always Open')}</span>
              </span>
              {!isDelivery && (
                <button
                  type="button"
                  onClick={() => downloadOrdersReportExcel(filteredAdminOrders, lang, todayKey, usersList)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2.5 text-xs font-extrabold text-[#D4A43A]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('تصدير Excel', 'Export Excel')}</span>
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
                const isClosedPending =
                  Boolean(ord.placedWhileClosed) && !ord.confirmedWhileClosed && ord.status === 'new';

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
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-black ${
                              ord.orderType === 'pickup'
                                ? 'bg-sky-100 text-sky-900'
                                : 'bg-[#FAF6EE] text-[#9C6F14] border border-[#D4A43A]/35'
                            }`}
                          >
                            {ord.orderType === 'pickup'
                              ? t('استلام من المطعم', 'Pickup')
                              : t('دليفري', 'Delivery')}
                          </span>
                          {isClosedPending && (
                            <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                              {t('طلب أثناء الإغلاق - بانتظار التأكيد', 'Placed While Closed')}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#12100E]/65">
                          {lang === 'en' ? ord.branchNameEn || ord.branchName : ord.branchName} ·{' '}
                          {ord.orderType === 'pickup'
                            ? `${t('استلام من الفرع', 'Branch Pickup')}${ord.pickupTime ? ` (${ord.pickupTime})` : ''}`
                            : ord.writtenAddress}
                          {ord.deliveryEta ? ` · ETA: ${ord.deliveryEta}` : ''}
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
                          {!isDelivery && ord.status !== 'delivered' && ord.orderType !== 'pickup' && (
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

                          {!isDelivery && isClosedPending && (
                            <button
                              type="button"
                              onClick={() => {
                                confirmClosedOrder(ord.id);
                                setOrderActionMsg(
                                  t(`تم تأكيد الطلب ${ord.code} وتحويله للمطبخ.`, `Order ${ord.code} confirmed!`)
                                );
                                window.setTimeout(() => setOrderActionMsg(''), 3000);
                              }}
                              className="rounded-xl bg-[#1B6B3A] px-3 py-1.5 text-xs font-extrabold text-white"
                            >
                              {t('تأكيد الطلب', 'Confirm Order')}
                            </button>
                          )}

                          {!isDelivery && !ord.whatsappConfirmed && (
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
                            onClick={() => setViewingOrder(ord)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4A43A]/40 bg-[#FAF6EE] px-3.5 py-2 text-xs font-extrabold text-[#12100E] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
                          >
                            <Eye className="h-4 w-4 text-[#9C6F14]" />
                            <span>{t('فتح الأوردر / عرض التفاصيل', 'Open Order / View Details')}</span>
                          </button>

                          {ord.status !== 'delivered' &&
                            (!isDelivery || ord.status === 'delivering') && (
                            <button
                              type="button"
                              onClick={() =>
                                advanceOrderStatus(
                                  ord.id,
                                  isDelivery
                                    ? 'delivered'
                                    : ord.status === 'new'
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

                    {ord.status === 'cancelled' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#12100E]/8 pt-2.5">
                        <span className="text-xs font-bold text-[#9E1C22]">
                          {t('طلب ملغي', 'Cancelled Order')}
                          {ord.cancelReason ? `: ${ord.cancelReason}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewingOrder(ord)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4A43A]/40 bg-[#FAF6EE] px-3.5 py-2 text-xs font-extrabold text-[#12100E] transition hover:bg-[#D4A43A] hover:text-[#0D0C0B]"
                        >
                          <Eye className="h-4 w-4 text-[#9C6F14]" />
                          <span>{t('فتح الأوردر / عرض التفاصيل', 'Open Order / View Details')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Loyalty, Branches & Notifications below */}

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
                    {t('عدد الطلبات المطلوبة (اتركه فارغاً لغير محدد)', 'Orders Needed (Blank = Unlimited)')}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      placeholder={t('غير محدد', 'Not set')}
                      value={loyaltySettings.orders_needed ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          updateLoyaltySettings({ orders_needed: null });
                          return;
                        }
                        const num = Math.max(1, Math.min(100, Number(raw) || 1));
                        updateLoyaltySettings({ orders_needed: num });
                      }}
                      className="gb-input font-mono-num flex-1"
                    />
                    {loyaltySettings.orders_needed !== null && (
                      <button
                        type="button"
                        onClick={() => updateLoyaltySettings({ orders_needed: null })}
                        className="rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-2.5 text-xs font-bold text-[#9E1C22]"
                      >
                        {t('مسح', 'Clear')}
                      </button>
                    )}
                  </div>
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
                      {card.stamps_count} / {loyaltySettings.orders_needed ?? '∞'}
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
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]">
                    {t('اسم الفرع *', 'Branch Name *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={brName}
                    onChange={(e) => setBrName(e.target.value)}
                    placeholder={t('مثال: فرع وسط البلد', 'Example: Downtown Branch')}
                    className="gb-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]">
                    {t('اسم الفرع بالإنجليزية (اختياري)', 'Branch Name (EN)')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={brNameEn}
                    onChange={(e) => setBrNameEn(e.target.value)}
                    placeholder="Downtown Branch"
                    className="gb-input text-left"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]">
                  {t('عنوان الفرع *', 'Branch Address *')}
                </label>
                <input
                  type="text"
                  required
                  value={brAddress}
                  onChange={(e) => setBrAddress(e.target.value)}
                  placeholder={t('مثال: شارع الجمهورية، طنطا', 'Example: El Gomhoria St, Tanta')}
                  className="gb-input"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]">
                    {t('رقم موبايل الفرع *', 'Branch Mobile *')}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={brPhone}
                    onChange={(e) => setBrPhone(e.target.value)}
                    placeholder="مثال: 01012345678"
                    className="gb-input font-mono-num text-left"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]">
                    {t('رقم أرضي الفرع (اختياري)', 'Branch Landline (Optional)')}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={brLandline}
                    onChange={(e) => setBrLandline(e.target.value)}
                    placeholder="مثال: 0403312345"
                    className="gb-input font-mono-num text-left"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]">
                    {t('مواعيد العمل: من / إلى', 'Working Hours: From / To')}
                  </label>
                  <input
                    type="text"
                    value={brHours}
                    onChange={(e) => setBrHours(e.target.value)}
                    placeholder="مثال: ١١:٠٠ صباحاً — ٣:٠٠ فجراً"
                    className="gb-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]">
                    {t('المنطقة أو الحي', 'Area / Neighborhood')}
                  </label>
                  <input
                    type="text"
                    value={brArea}
                    onChange={(e) => setBrArea(e.target.value)}
                    placeholder="مثال: طنطا أو وسط البلد"
                    className="gb-input"
                  />
                </div>
              </div>

              {/* NEW FIELD - Google Maps Link */}
              <div className="rounded-xl border border-[#D4A43A]/30 bg-[#FAF6EE] p-3.5 space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-black text-[#12100E]">
                  <MapPin className="h-4 w-4 text-[#D4A43A]" />
                  <span>{t('لينك جوجل مابس للفرع', 'Google Maps Link for Branch')}</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-sm">📍</span>
                  <input
                    type="url"
                    dir="ltr"
                    value={brMapsLink}
                    onChange={(e) => {
                      setBrMapsLink(e.target.value);
                      if (brMapsLinkError) setBrMapsLinkError('');
                    }}
                    placeholder="https://maps.app.goo.gl/...."
                    className="gb-input text-left font-mono-num pl-9"
                  />
                </div>
                <p className="text-[11px] text-[#12100E]/70">
                  {t(
                    'افتح جوجل مابس، دوس مشاركة، انسخ اللينك والصقه هنا',
                    'Open Google Maps, tap Share, copy link and paste it here'
                  )}
                </p>
                {brMapsLinkError && (
                  <p className="text-xs font-black text-[#9E1C22]">{brMapsLinkError}</p>
                )}
              </div>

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
                {t('حفظ الفرع', 'Save Branch')}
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
                    : 'https://restaurant.local';
                const branchMenuUrl = buildMenuLinkUrl(origin, 'branch', branch.id, false);
                const branchQrUrl = buildMenuLinkUrl(origin, 'branch', branch.id, true);
                const targetKey = buildMenuTargetKey('branch', branch.id);
                const branchStats = qrTracking[targetKey] || { scans: 0, opens: 0 };
                const branchDisplayName = lang === 'en' ? branch.nameEn || branch.name : branch.name;
                const restaurantDisplayName =
                  lang === 'en'
                    ? restaurantSettings.heroTitleEn || BRAND.englishName
                    : restaurantSettings.heroTitleAr || BRAND.name;
                const hasMapsLink = Boolean(branch.branch_maps_link && branch.branch_maps_link.trim());

                return (
                  <div
                    key={branch.id}
                    className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-[#12100E]">{branchDisplayName}</h3>
                          {/* 📍 Google Maps Indicator: Green if exists, Grey if not */}
                          {hasMapsLink ? (
                            <a
                              href={branch.branch_maps_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={t('رابط جوجل مابس نشط - اضغط للتجربة', 'Google Maps link active - Click to test')}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-green-100 text-green-700 hover:bg-green-200 transition"
                            >
                              <MapPin className="h-3.5 w-3.5 fill-current text-green-700" />
                            </a>
                          ) : (
                            <span
                              title={t('لا يوجد رابط جوجل مابس لهذا الفرع', 'No Google Maps link')}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-gray-400"
                            >
                              <MapPin className="h-3.5 w-3.5 text-gray-400" />
                            </span>
                          )}
                        </div>
                        <p className="text-[#12100E]/70">
                          {lang === 'en' ? branch.addressEn || branch.address : branch.address}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#12100E]/80">
                          {branch.phone && (
                            <span className="font-mono-num font-bold flex items-center gap-1">
                              📞 {branch.phone}
                            </span>
                          )}
                          {branch.landline && (
                            <span className="font-mono-num font-bold text-[#12100E]/60 flex items-center gap-1">
                              ☎️ {branch.landline}
                            </span>
                          )}
                          <span className="text-[#9C6F14] font-semibold">{branch.hours}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBranch(branch);
                            setBrName(branch.name);
                            setBrNameEn(branch.nameEn || '');
                            setBrArea(branch.area || '');
                            setBrAddress(branch.address);
                            setBrPhone(branch.phone || '');
                            setBrLandline(branch.landline || '');
                            setBrHours(branch.hours);
                            setBrMapsLink(branch.branch_maps_link || '');
                            setBrMapsLinkError('');
                            setBrLat(branch.branch_lat);
                            setBrLng(branch.branch_lng);
                          }}
                          className="rounded-lg border border-[#12100E]/12 bg-[#FAF6EE] p-1.5"
                          title={t('تعديل الفرع', 'Edit Branch')}
                        >
                          <Edit3 className="h-4 w-4 text-[#9C6F14]" />
                        </button>
                        {branches.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteBranch(branch.id)}
                            className="rounded-lg border border-[#12100E]/12 bg-[#FAF6EE] p-1.5"
                            title={t('حذف الفرع', 'Delete Branch')}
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
                        className="inline-flex items-center gap-1 font-extrabold text-[#9C6F14] hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#D4A43A]" />
                        <span>{t('افتح في جوجل مابس', 'Open in Google Maps')}</span>
                        <ExternalLink className="h-3 w-3" />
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
                            src: restaurantSettings.logoUrl || BRAND_LOGO,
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
                                logoSrc: restaurantSettings.logoUrl || BRAND_LOGO,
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
                                logoSrc: restaurantSettings.logoUrl || BRAND_LOGO,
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



        {/* 12. NOTIFICATIONS & TEMPLATES (#29, #32) */}
        {activeTab === 'notifications' && canNotifs && (
          <div className="space-y-6">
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

            {/* Notification Templates Editor (#29, #32) */}
            <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-black text-[#12100E]">
                    {t('قوالب إشعارات حالة الطلب والتقييم', 'Automated Order & Rating Notification Templates')}
                  </h3>
                  <p className="text-xs text-[#12100E]/65">
                    {t(
                      'استخدم {code} ليتم استبداله تلقائياً برقم الطلب.',
                      'Use {code} as a placeholder for the order number.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={tplSaving}
                  onClick={async () => {
                    setTplSaving(true);
                    setTplMsg('');
                    updateRestaurantSettings({ notificationTemplates: notifTemplates });
                    const res = await saveConfigToServer({ notificationTemplates: notifTemplates });
                    setTplSaving(false);
                    if (res.ok) {
                      setTplMsg(t('تم حفظ قوالب الإشعارات بنجاح.', 'Notification templates saved!'));
                      window.setTimeout(() => setTplMsg(''), 2500);
                    }
                  }}
                  className="rounded-xl bg-[#D4A43A] px-5 py-2 text-xs font-black text-[#0D0C0B] disabled:opacity-60"
                >
                  {tplSaving ? t('جاري الحفظ...', 'Saving...') : t('حفظ قوالب الإشعارات', 'Save Templates')}
                </button>
              </div>
              {tplMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{tplMsg}</p>}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {notifTemplates.map((tpl, idx) => (
                  <div
                    key={tpl.id}
                    className="space-y-2.5 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num rounded bg-[#0D0C0B] px-2 py-0.5 text-[10px] font-black text-[#D4A43A]">
                        {tpl.triggerType}
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold">
                        <input
                          type="checkbox"
                          checked={tpl.active}
                          onChange={(e) =>
                            setNotifTemplates((prev) =>
                              prev.map((p, i) => (i === idx ? { ...p, active: e.target.checked } : p))
                            )
                          }
                          className="accent-[#0D0C0B]"
                        />
                        <span>{t('مفعّل', 'Active')}</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={tpl.titleAr}
                        onChange={(e) =>
                          setNotifTemplates((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, titleAr: e.target.value } : p))
                          )
                        }
                        placeholder="العنوان (AR)"
                        className="gb-input"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={tpl.titleEn}
                        onChange={(e) =>
                          setNotifTemplates((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, titleEn: e.target.value } : p))
                          )
                        }
                        placeholder="Title (EN)"
                        className="gb-input text-left"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={tpl.messageAr}
                      onChange={(e) =>
                        setNotifTemplates((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, messageAr: e.target.value } : p))
                        )
                      }
                      placeholder="نص الإشعار (AR)"
                      className="gb-input resize-none"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={tpl.messageEn}
                      onChange={(e) =>
                        setNotifTemplates((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, messageEn: e.target.value } : p))
                        )
                      }
                      placeholder="Message (EN)"
                      className="gb-input text-left"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

          </main>
        </div>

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
        {/* Order Details Modal (فتح الأوردر / عرض التفاصيل) */}
        {viewingOrder && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/80 p-4 backdrop-blur-sm overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setViewingOrder(null);
            }}
          >
            <div
              className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[#D4A43A]/30 bg-[#FFFDF9] p-5 sm:p-7 shadow-2xl text-[#12100E] space-y-5"
              dir="rtl"
            >
              {/* Header */}
              <div className="flex items-start justify-between border-b border-[#12100E]/10 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xl font-black text-[#9C6F14]">
                      {viewingOrder.code}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                        viewingOrder.status === 'delivered'
                          ? 'bg-green-100 text-green-800'
                          : viewingOrder.status === 'cancelled'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {lang === 'en'
                        ? ORDER_STATUS_LABELS_EN[viewingOrder.status]
                        : ORDER_STATUS_LABELS[viewingOrder.status]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#12100E]/60 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#9C6F14]" />
                    <span>
                      {new Date(viewingOrder.createdAt).toLocaleString(
                        lang === 'en' ? 'en-US' : 'ar-EG',
                        {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        }
                      )}
                    </span>
                    <span>·</span>
                    <span>{viewingOrder.branchName}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setViewingOrder(null)}
                  className="rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] p-2 text-[#12100E] hover:bg-[#12100E]/10 transition"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Customer & Contact Info: اسم العميل، رقم الموبايل */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 space-y-2">
                  <p className="text-[11px] font-black text-[#9C6F14] flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5" />
                    <span>{t('بيانات العميل', 'Customer Info')}</span>
                  </p>
                  <div>
                    <p className="text-sm font-black text-[#12100E]">{viewingOrder.customerName}</p>
                    {viewingOrder.customerEmail && (
                      <p className="text-xs text-[#12100E]/60">{viewingOrder.customerEmail}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={`tel:${viewingOrder.phone}`}
                      className="font-mono-num inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#12100E]/10 px-2.5 py-1 text-xs font-bold text-[#12100E] hover:text-[#D4A43A]"
                      title={t('اتصال بالعميل', 'Call Customer')}
                    >
                      <Phone className="h-3.5 w-3.5 text-[#D4A43A]" />
                      <span>{viewingOrder.phone}</span>
                    </a>
                    {viewingOrder.additionalPhone && (
                      <a
                        href={`tel:${viewingOrder.additionalPhone}`}
                        className="font-mono-num inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#12100E]/10 px-2.5 py-1 text-xs font-bold text-[#12100E]/70 hover:text-[#D4A43A]"
                      >
                        <Phone className="h-3 w-3 text-[#12100E]/40" />
                        <span>{viewingOrder.additionalPhone}</span>
                      </a>
                    )}
                    <a
                      href={`https://wa.me/${(viewingOrder.whatsappNumber || viewingOrder.phone).replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 border border-green-300 px-2.5 py-1 text-xs font-bold text-green-800 hover:bg-green-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-green-600" />
                      <span>
                        {t('واتساب', 'WhatsApp')}
                        {viewingOrder.whatsappNumber ? ` (${viewingOrder.whatsappNumber})` : ''}
                      </span>
                    </a>
                  </div>
                </div>

                {/* Delivery & Address Card: العنوان */}
                <div className="rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 space-y-2">
                  <p className="text-[11px] font-black text-[#9C6F14] flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>
                      {viewingOrder.orderType === 'pickup'
                        ? t('استلام من المطعم', 'Pickup from Branch')
                        : t('عنوان التوصيل والفرع', 'Delivery & Branch')}
                    </span>
                  </p>
                  <p className="text-xs font-extrabold leading-relaxed text-[#12100E]">
                    {viewingOrder.orderType === 'pickup'
                      ? `${t('استلام من الفرع', 'Branch Pickup')}${viewingOrder.pickupTime ? ` — ${viewingOrder.pickupTime}` : ''}`
                      : viewingOrder.writtenAddress || t('استلام من الفرع', 'Pickup from branch')}
                  </p>
                  <div className="text-[11px] text-[#12100E]/70 font-semibold space-y-0.5">
                    <p>
                      {t('الفرع:', 'Branch:')} {viewingOrder.branchName}
                    </p>
                    {viewingOrder.deliveryZoneName && (
                      <p>
                        {t('المنطقة:', 'Zone:')} {viewingOrder.deliveryZoneName}
                      </p>
                    )}
                    {viewingOrder.deliveryEta && (
                      <p className="text-[#1B6B3A] font-extrabold">
                        {t('وقت الوصول المتوقع:', 'Estimated ETA:')} {viewingOrder.deliveryEta}
                      </p>
                    )}
                    {viewingOrder.placedWhileClosed && (
                      <p className="text-amber-800 font-extrabold">
                        {viewingOrder.confirmedWhileClosed
                          ? t('تم استلامه أثناء الإغلاق وتأكيده', 'Placed while closed (Confirmed)')
                          : t('تم استلامه أثناء الإغلاق وبانتظار التأكيد', 'Placed while closed (Pending)')}
                      </p>
                    )}
                  </div>
                  {viewingOrder.deliveryMapLink && (
                    <a
                      href={viewingOrder.deliveryMapLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#9C6F14] hover:underline"
                    >
                      <span>{t('عرض الموقع على خريطة جوجل', 'View on Google Maps')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* Items Table: الأصناف والكميات */}
              <div className="rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 space-y-3">
                <p className="text-xs font-black text-[#12100E] flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Package className="h-4 w-4 text-[#D4A43A]" />
                    <span>{t('الأصناف والكميات المطلوبة', 'Ordered Items & Quantities')}</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-[#12100E]/60">
                    ({viewingOrder.items.reduce((s, it) => s + it.qty, 0)}{' '}
                    {t('قطعة / وجبة', 'items')})
                  </span>
                </p>

                <div className="divide-y divide-[#12100E]/10 border-t border-[#12100E]/10">
                  {viewingOrder.items.map((item, idx) => (
                    <div
                      key={`${item.productId}-${idx}`}
                      className="flex items-start justify-between py-2.5 text-xs gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="font-black text-[#12100E]">
                          {lang === 'en' ? item.nameEn || item.name : item.name}
                        </p>
                        {item.unit && (
                          <p className="text-[11px] text-[#12100E]/60">
                            {lang === 'en' ? item.unitEn || item.unit : item.unit}
                          </p>
                        )}
                        {item.note && (
                          <p className="text-[11px] font-semibold text-[#9C6F14] bg-[#FFFDF9] px-2 py-0.5 rounded border border-[#D4A43A]/20 inline-block">
                            📝 {t('ملاحظة الصنف:', 'Item note:')} {item.note}
                          </p>
                        )}
                        {item.bogoFreeQty && item.bogoFreeQty > 0 ? (
                          <p className="text-[11px] font-extrabold text-[#1B6B3A]">
                            🎁 {t(`+ ${item.bogoFreeQty} مجاناً مع العرض`, `+ ${item.bogoFreeQty} Free BOGO`)}
                          </p>
                        ) : null}
                      </div>

                      <div className="text-left shrink-0">
                        <p className="font-mono-num font-black text-[#12100E]">
                          <span className="text-[#9C6F14]">{item.qty} ×</span>{' '}
                          {formatEgp(item.price, lang)}
                        </p>
                        <p className="font-mono-num text-[11px] font-bold text-[#12100E]/60">
                          = {formatEgp(item.price * item.qty, lang)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Customer Notes: ملاحظات العميل */}
              {viewingOrder.orderNotes && (
                <div className="rounded-2xl border border-amber-300/60 bg-amber-50/80 p-4 space-y-1">
                  <p className="text-xs font-black text-amber-950 flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-amber-700" />
                    <span>{t('ملاحظات العميل على الطلب:', 'Customer Order Notes:')}</span>
                  </p>
                  <p className="text-xs font-bold leading-relaxed text-amber-900 whitespace-pre-wrap">
                    {viewingOrder.orderNotes}
                  </p>
                </div>
              )}

              {/* Payment Method & Price Summary: طريقة الدفع والسعر */}
              <div className="rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#12100E]/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-[#D4A43A]" />
                    <span className="text-xs font-black text-[#12100E]">
                      {t('طريقة الدفع:', 'Payment Method:')}
                    </span>
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-black text-[#9C6F14]">
                      {lang === 'en'
                        ? PAYMENT_METHOD_LABELS_EN[viewingOrder.paymentMethod]
                        : PAYMENT_METHOD_LABELS[viewingOrder.paymentMethod]}
                    </span>
                    <span className="mx-1 text-xs text-[#12100E]/40">·</span>
                    <span className="text-xs font-bold text-[#12100E]/70">
                      {lang === 'en'
                        ? PAYMENT_STATUS_LABELS_EN[viewingOrder.paymentStatus]
                        : PAYMENT_STATUS_LABELS[viewingOrder.paymentStatus]}
                    </span>
                    {viewingOrder.paymentRefNumber && (
                      <p className="font-mono-num text-[11px] text-[#12100E]/60">
                        {t('رقم مرجعي:', 'Ref:')} {viewingOrder.paymentRefNumber}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1 text-xs font-semibold text-[#12100E]/70">
                  <div className="flex justify-between">
                    <span>{t('المجموع الفرعي للأصناف:', 'Subtotal:')}</span>
                    <span className="font-mono-num font-bold text-[#12100E]">
                      {formatEgp(viewingOrder.subtotal, lang)}
                    </span>
                  </div>
                  {viewingOrder.deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <span>{t('رسوم التوصيل:', 'Delivery Fee:')}</span>
                      <span className="font-mono-num font-bold text-[#12100E]">
                        {formatEgp(viewingOrder.deliveryFee, lang)}
                      </span>
                    </div>
                  )}
                  {viewingOrder.couponDiscount && viewingOrder.couponDiscount > 0 ? (
                    <div className="flex justify-between text-[#1B6B3A]">
                      <span>
                        {t('خصم الكوبون', 'Coupon')} ({viewingOrder.couponCode}):
                      </span>
                      <span className="font-mono-num font-bold">
                        -{formatEgp(viewingOrder.couponDiscount, lang)}
                      </span>
                    </div>
                  ) : null}
                  {viewingOrder.loyaltyDiscount && viewingOrder.loyaltyDiscount > 0 ? (
                    <div className="flex justify-between text-[#1B6B3A]">
                      <span>{t('خصم برنامج الولاء:', 'Loyalty Discount:')}</span>
                      <span className="font-mono-num font-bold">
                        -{formatEgp(viewingOrder.loyaltyDiscount, lang)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-[#12100E]/10 pt-2 text-sm font-black text-[#12100E]">
                    <span>{t('الإجمالي النهائي المطلوب:', 'Grand Total:')}</span>
                    <span className="font-mono-num text-base font-black text-[#9C6F14]">
                      {formatEgp(viewingOrder.total, lang)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions Footer */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#12100E]/10">
                <button
                  type="button"
                  onClick={() => setViewingOrder(null)}
                  className="rounded-xl border border-[#12100E]/15 bg-white px-5 py-2.5 text-xs font-extrabold text-[#12100E] hover:bg-[#FAF6EE] transition"
                >
                  {t('إغلاق النافذة', 'Close')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
