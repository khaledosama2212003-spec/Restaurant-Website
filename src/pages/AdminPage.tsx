import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  Clock,
  DollarSign,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  MapPin,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import DeliveryMap from '../components/DeliveryMap';
import {
  CATEGORIES,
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
import { useStore } from '../store/useStore';
import {
  Branch,
  CategoryId,
  Expense,
  LoyaltyRewardType,
  Order,
  OrderStatus,
  UserRole,
} from '../types';

interface AdminPageProps {
  onOpenAuth: () => void;
}

type AdminTab =
  | 'summary'
  | 'orders'
  | 'loyalty'
  | 'branches'
  | 'notifications'
  | 'shifts'
  | 'expenses'
  | 'reports'
  | 'costs'
  | 'team';

const EXPENSE_CATEGORIES: Expense['category'][] = [
  'خامات ومكونات',
  'رواتب وأجور',
  'مرافق وكهرباء',
  'تغليف وتوصيل',
  'صيانة ونثريات',
];

function localDateKey(isoOrDate: string): string {
  return isoOrDate.slice(0, 10);
}

export default function AdminPage({ onOpenAuth }: AdminPageProps) {
  const {
    currentUser,
    usersList,
    menuItems,
    branches,
    orders,
    expenses,
    shifts,
    loyaltyCards,
    loyaltySettings,
    restaurantSettings,
    notifications,
    advanceOrderStatus,
    cancelOrder,
    addExpense,
    editExpense,
    deleteExpense,
    closeShift,
    updateItemCost,
    setUserRole,
    updateLoyaltySettings,
    addBranch,
    updateBranch,
    deleteBranch,
    addMenuItem,
    updateRestaurantSettings,
    sendAdminNotification,
  } = useStore();
  const { lang, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<AdminTab>('summary');

  // Orders Tab state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [adminCancelOrder, setAdminCancelOrder] = useState<Order | null>(null);
  const [adminCancelReason, setAdminCancelReason] = useState('');
  const [adminCancelError, setAdminCancelError] = useState('');

  // Loyalty Card Tab state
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

  // Notifications, Menu & WhatsApp Tab state
  const [notifTitle, setNotifTitle] = useState('مطعم جيت بوئتك');
  const [notifBody, setNotifBody] = useState('');
  const [notifMsg, setNotifMsg] = useState('');

  const [dishName, setDishName] = useState('');
  const [dishNameEn, setDishNameEn] = useState('');
  const [dishDesc, setDishDesc] = useState('');
  const [dishPrice, setDishPrice] = useState('');
  const [dishUnit, setDishUnit] = useState('وجبة');
  const [dishCategory, setDishCategory] = useState<CategoryId>('shawarma');
  const [dishPopular, setDishPopular] = useState(false);
  const [dishMsg, setDishMsg] = useState('');

  const [waNumberInput, setWaNumberInput] = useState(restaurantSettings.whatsappNumber);
  const [waSavedMsg, setWaSavedMsg] = useState('');

  // Expenses Tab state
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<Expense['category']>('خامات ومكونات');
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Shifts Tab state
  const [shiftDate, setShiftDate] = useState(new Date().toISOString().slice(0, 10));
  const [shiftBranchId, setShiftBranchId] = useState(branches[0]?.id || 'downtown');
  const [shiftCashierName, setShiftCashierName] = useState('محمود الكاشير');
  const [shiftStart, setShiftStart] = useState('11:00');
  const [shiftEnd, setShiftEnd] = useState('23:59');
  const [shiftOpening, setShiftOpening] = useState('500');
  const [shiftActualCash, setShiftActualCash] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');
  const [shiftSavedMsg, setShiftSavedMsg] = useState('');

  // Reports Tab state
  const [reportStart, setReportStart] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [reportEnd, setReportEnd] = useState(() => new Date().toISOString().slice(0, 10));

  // Team Tab state
  const [teamSearch, setTeamSearch] = useState('');
  const [teamMessage, setTeamMessage] = useState('');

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

  const shiftPreview = useMemo(() => {
    const branchOrders = orders.filter(
      (o) =>
        localDateKey(o.createdAt) === shiftDate &&
        o.branchId === shiftBranchId &&
        o.status !== 'cancelled'
    );
    const cashSales = branchOrders
      .filter((o) => o.paymentMethod === 'cash')
      .reduce((s, o) => s + o.total, 0);
    const electronicSales = branchOrders
      .filter((o) => o.paymentMethod !== 'cash')
      .reduce((s, o) => s + o.total, 0);
    const shiftExpenses = expenses
      .filter((e) => e.date === shiftDate)
      .reduce((s, e) => s + e.amount, 0);
    const opening = Number(shiftOpening) || 0;
    const expectedCash = opening + cashSales - shiftExpenses;
    const actual = Number(shiftActualCash) || 0;
    const variance = shiftActualCash === '' ? 0 : actual - expectedCash;

    return { cashSales, electronicSales, shiftExpenses, opening, expectedCash, variance };
  }, [orders, expenses, shiftDate, shiftBranchId, shiftOpening, shiftActualCash]);

  const reportData = useMemo(() => {
    const rangeOrders = orders.filter((o) => {
      const d = localDateKey(o.createdAt);
      return d >= reportStart && d <= reportEnd;
    });
    const validOrders = rangeOrders.filter((o) => o.status !== 'cancelled');
    const deliveredOrders = rangeOrders.filter((o) => o.status === 'delivered');
    const cancelledOrders = rangeOrders.filter((o) => o.status === 'cancelled');

    const grossSales = validOrders.reduce((s, o) => s + o.total, 0);
    const rangeExpenses = expenses.filter((e) => e.date >= reportStart && e.date <= reportEnd);
    const totalExpenses = rangeExpenses.reduce((s, e) => s + e.amount, 0);

    const costMap = new Map(menuItems.map((m) => [m.id, m.cost]));
    let totalCogs = 0;
    let missingCostItems = false;

    for (const ord of validOrders) {
      for (const item of ord.items) {
        const unitCost = costMap.get(item.productId);
        if (typeof unitCost === 'number') {
          totalCogs += unitCost * item.qty;
        } else {
          missingCostItems = true;
        }
      }
    }
    const itemsWithoutCostCount = menuItems.filter((m) => typeof m.cost !== 'number').length;
    if (itemsWithoutCostCount > 0) missingCostItems = true;

    const netRevenue = grossSales - totalExpenses;
    const realProfit = grossSales - totalCogs - totalExpenses;

    const expensesByCategory = EXPENSE_CATEGORIES.map((cat) => ({
      category: cat,
      total: rangeExpenses.filter((e) => e.category === cat).reduce((s, e) => s + e.amount, 0),
    })).filter((c) => c.total > 0);

    return {
      totalOrders: rangeOrders.length,
      deliveredCount: deliveredOrders.length,
      cancelledCount: cancelledOrders.length,
      cancelledOrders,
      grossSales,
      totalExpenses,
      totalCogs,
      netRevenue,
      realProfit,
      missingCostItems,
      itemsWithoutCostCount,
      expensesByCategory,
    };
  }, [orders, expenses, menuItems, reportStart, reportEnd]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <div className="rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-8">
          <Lock className="mx-auto h-10 w-10 text-[#9C6F14]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">
            {t('لوحة الإدارة المالية', 'Admin Dashboard')}
          </h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            {t(
              'سجّل دخولك بحساب الإدارة للوصول للتقارير وكارت الولاء والفروع والإشعارات.',
              'Sign in with an Admin account to access reports, Loyalty Card, branches, and notifications.'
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

  if (currentUser.role !== 'admin') {
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <div className="rounded-3xl border border-[#9E1C22]/25 bg-[#FFFDF9] p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#9E1C22]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">
            {t('مش مسموح لك بالدخول', 'Access Denied')}
          </h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            {t(
              'هذه اللوحة والبيانات المالية محجوبة ومخصصة للإدارة فقط.',
              'This panel and financial data are restricted to Admin only.'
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

  const filteredTeamUsers = usersList.filter((u) => {
    const q = teamSearch.trim().toLowerCase();
    if (!q) return true;
    return u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q);
  });

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingExpense) {
      editExpense(editingExpense.id, {
        title: expTitle,
        amount: Number(expAmount),
        category: expCategory,
        date: expDate,
        notes: expNotes,
      });
      setEditingExpense(null);
    } else {
      addExpense({
        title: expTitle,
        amount: Number(expAmount),
        category: expCategory,
        date: expDate,
        notes: expNotes,
      });
    }
    setExpTitle('');
    setExpAmount('');
    setExpNotes('');
  };

  const handleCloseShiftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const branch = branches.find((b) => b.id === shiftBranchId) || branches[0];
    const dayName = new Date(shiftDate).toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-EG', {
      weekday: 'long',
    });
    closeShift({
      date: shiftDate,
      dayName,
      branchId: branch.id,
      branchName: branch.name,
      cashierName: shiftCashierName.trim() || 'كاشير الفرع',
      startTime: shiftStart,
      endTime: shiftEnd,
      openingBalance: shiftPreview.opening,
      cashSales: shiftPreview.cashSales,
      electronicSales: shiftPreview.electronicSales,
      shiftExpenses: shiftPreview.shiftExpenses,
      expectedCash: shiftPreview.expectedCash,
      actualCash: Number(shiftActualCash) || 0,
      variance: shiftPreview.variance,
      notes: shiftNotes.trim(),
    });
    setShiftActualCash('');
    setShiftNotes('');
    setShiftSavedMsg(t('تم حفظ تقفيلة الوردية في السجل بنجاح.', 'Shift closing saved.'));
    window.setTimeout(() => setShiftSavedMsg(''), 3000);
  };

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
    const res = editingBranch
      ? updateBranch(editingBranch.id, payload)
      : addBranch(payload);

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

  const handleAddMenuItemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDishMsg('');
    const res = addMenuItem({
      name: dishName,
      nameEn: dishNameEn,
      desc: dishDesc,
      price: Number(dishPrice),
      category: dishCategory,
      unit: dishUnit,
      popular: dishPopular,
    });
    if (!res.ok) {
      setDishMsg(res.error || t('تعذر إضافة الصنف.', 'Could not add item.'));
      return;
    }
    setDishName('');
    setDishNameEn('');
    setDishDesc('');
    setDishPrice('');
    setDishPopular(false);
    setDishMsg(
      t(
        'تمت إضافة الصنف وإرسال إشعار تلقائي للعملاء بنجاح!',
        'Item added & automatic push notification dispatched!'
      )
    );
    window.setTimeout(() => setDishMsg(''), 3500);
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
    setNotifMsg(
      t('تم إرسال الإشعار للمشتركين بنجاح.', 'Push notification sent to subscribers!')
    );
    window.setTimeout(() => setNotifMsg(''), 3000);
  };

  const maxChartValue = Math.max(
    100,
    ...dayMetrics.chartDays.map((d) => Math.max(d.sales, d.expenses))
  );

  const rewardDesc = describeLoyaltyReward(loyaltySettings, menuItems);
  const mealItems = menuItems.filter(
    (m) => m.category === 'shawarma' || m.category === 'western' || m.category === 'maria' || m.category === 'offers'
  );
  const extraItems = menuItems.filter((m) => m.category === 'sides');
  const cardsList = Object.values(loyaltyCards);

  const tabs: { id: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'summary', label: t('ملخص اليوم', 'Today Summary'), icon: BarChart3 },
    { id: 'orders', label: t('الطلبات والتدقيق', 'Orders & Audit'), icon: FileSpreadsheet },
    { id: 'loyalty', label: t('كارت الولاء', 'Loyalty Card'), icon: Award },
    { id: 'branches', label: t('الفروع والخريطة', 'Branches & Map'), icon: MapPin },
    { id: 'notifications', label: t('الإشعارات والمنيو', 'Notifications & Menu'), icon: Bell },
    { id: 'shifts', label: t('الورديات والتقفيلات', 'Shifts'), icon: Clock },
    { id: 'expenses', label: t('المصروفات اليومية', 'Expenses'), icon: DollarSign },
    { id: 'reports', label: t('التقارير والأرباح', 'Reports & Profit'), icon: BarChart3 },
    { id: 'costs', label: t('تكلفة الأصناف', 'Item Costs'), icon: Edit3 },
    { id: 'team', label: t('الفريق والصلاحيات', 'Team & Roles'), icon: Users },
  ];

  return (
    <div className="space-y-6 pb-14">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#9C6F14]">
            <ShieldCheck className="h-4 w-4" />
            <span>
              {t('الإدارة المالية والعمليات', 'Admin Operations & Finance')} · {currentUser.email}
            </span>
          </p>
          <h1 className="mt-1 text-2xl font-black text-[#12100E]">
            {t('لوحة الإدارة', 'Admin Dashboard')}
          </h1>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto border-b border-[#12100E]/10 pb-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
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

      {/* 1. DAY SUMMARY */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">
                {t('طلبات اليوم (مكتمل / ملغي)', "Today's Orders")}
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
                {t('تحصيل نقدي:', 'Cash:')} {formatEgp(dayMetrics.cashSales, lang)}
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
                {t('فودافون كاش / إنستا باي / أونلاين', 'Vodafone Cash / InstaPay / Card')}
              </p>
            </div>

            <div className="rounded-2xl border border-[#D4A43A]/45 bg-[#0D0C0B] p-4 text-[#FAF6EE]">
              <p className="text-xs font-bold text-[#D4A43A]">
                {t('صافي مبيعات اليوم', "Today's Net Sales")}
              </p>
              <p className="font-mono-num mt-1.5 text-2xl font-black text-[#FAF6EE]">
                {formatEgp(dayMetrics.netSales, lang)}
              </p>
              <p className="mt-1 text-[11px] font-bold text-[#FAF6EE]/65">
                {t('بعد خصم المصروفات:', 'After expenses:')}{' '}
                {formatEgp(dayMetrics.todaysExpenses, lang)}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black text-[#12100E]">
                {t('المبيعات والمصروفات — آخر ٧ أيام', 'Sales vs Expenses — Last 7 Days')}
              </h2>
              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-[#D4A43A]" />
                  <span>{t('المبيعات', 'Sales')}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-[#0D0C0B]" />
                  <span>{t('المصروفات', 'Expenses')}</span>
                </span>
              </div>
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
                        className="w-3.5 rounded-t bg-[#D4A43A] transition-all sm:w-5"
                      />
                      <div
                        title={`${t('مصروفات', 'Expenses')}: ${formatEgp(day.expenses, lang)}`}
                        style={{ height: `${Math.max(4, expHeight)}px` }}
                        className="w-3.5 rounded-t bg-[#0D0C0B] transition-all sm:w-5"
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

      {/* 2. ORDERS MANAGEMENT & PAYMENT AUDIT */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 sm:flex-row">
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
              className="gb-input sm:w-52"
            >
              <option value="all">{t('كل الحالات', 'All Statuses')}</option>
              <option value="new">{t('قيد المراجعة', 'Received')}</option>
              <option value="preparing">{t('جاري التحضير', 'Preparing')}</option>
              <option value="delivering">{t('مع المندوب', 'With Courier')}</option>
              <option value="delivered">{t('تم التسليم', 'Delivered')}</option>
              <option value="cancelled">{t('ملغي', 'Cancelled')}</option>
            </select>
          </div>

          <div className="space-y-3">
            {filteredAdminOrders.map((ord) => (
              <div
                key={ord.id}
                className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-base font-black text-[#9C6F14]">
                        {ord.code}
                      </span>
                      <span className="text-xs font-extrabold text-[#12100E]">
                        {ord.customerName}
                      </span>
                      <span className="font-mono-num text-xs text-[#12100E]/65">
                        ({ord.phone})
                      </span>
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

                {ord.paymentAuditLogs.length > 0 && (
                  <div className="rounded-xl bg-[#FAF6EE] p-3 text-[11px]">
                    <p className="mb-1 font-extrabold text-[#12100E]/70">
                      {t('سجل تدقيق الدفع:', 'Payment Audit Log:')}
                    </p>
                    {ord.paymentAuditLogs.map((log) => (
                      <p key={log.id} className="text-[#12100E]/75">
                        • {log.byName} ({log.byRole}) —{' '}
                        <strong>{log.action}</strong>{' '}
                        {log.note ? `(${log.note})` : ''} ·{' '}
                        {new Date(log.at).toLocaleString(lang === 'en' ? 'en-US' : 'ar-EG', {
                          timeStyle: 'short',
                          dateStyle: 'short',
                        })}
                      </p>
                    ))}
                  </div>
                )}

                {ord.status !== 'cancelled' && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#12100E]/8 pt-2.5">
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

                    {ord.status !== 'delivered' && (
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
                        <span>{t('إلغاء الطلب (إدارة)', 'Cancel Order (Admin)')}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. LOYALTY CARD ADMIN SETTINGS & CARDS TABLE */}
      {activeTab === 'loyalty' && (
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
                    'Changes apply automatically to the next unlocked reward order (no coupon codes).'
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
                  {t('عدد الطلبات المكتملة المطلوبة (الافتراضي 5)', 'Completed Orders Needed (Default 5)')}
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
                <p className="font-bold text-[#12100E]/65">
                  {t('المكافأة النشطة حالياً:', 'Active Reward:')}
                </p>
                <p className="mt-1 font-extrabold text-[#9C6F14]">
                  {lang === 'en' ? rewardDesc.labelEn : rewardDesc.labelAr}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-extrabold text-[#12100E]">
                {t(
                  `اختر هدية واحدة للطلب رقم ${loyaltySettings.orders_needed + 1}:`,
                  `Select ONE reward for Order #${loyaltySettings.orders_needed + 1}:`
                )}
              </p>

              {[
                {
                  type: 'free_order' as LoyaltyRewardType,
                  title: t('الاوردر مجاني بالكامل', 'Entire Order Free (100% Off)'),
                },
                {
                  type: 'free_meal' as LoyaltyRewardType,
                  title: t('وجبة مجانية مع الاوردر', 'Free Meal with Order'),
                },
                {
                  type: 'free_extra' as LoyaltyRewardType,
                  title: t('إضافة مجانية مع الاوردر', 'Free Extra with Order'),
                },
                {
                  type: 'discount_50_order' as LoyaltyRewardType,
                  title: t('خصم 50% على الاوردر بالكامل', '50% Off Entire Order'),
                },
                {
                  type: 'discount_50_item' as LoyaltyRewardType,
                  title: t('خصم 50% على صنف معين', '50% Off Specific Menu Item'),
                },
              ].map((opt) => {
                const selected = loyaltySettings.reward_type === opt.type;
                return (
                  <label
                    key={opt.type}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                      selected
                        ? 'border-[#D4A43A] bg-[#D4A43A]/14'
                        : 'border-[#12100E]/12 bg-[#FAF6EE] hover:border-[#D4A43A]/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="loyaltyRewardType"
                      checked={selected}
                      onChange={() => {
                        let nextItemId = loyaltySettings.reward_item_id;
                        if (opt.type === 'free_extra' && extraItems[0]) {
                          nextItemId = extraItems[0].id;
                        } else if (opt.type === 'free_meal' && mealItems[0]) {
                          nextItemId = mealItems[0].id;
                        }
                        updateLoyaltySettings({
                          reward_type: opt.type,
                          reward_item_id: nextItemId,
                        });
                        setLoyaltySavedMsg(t('تم حفظ نوع الهدية', 'Reward type saved'));
                        window.setTimeout(() => setLoyaltySavedMsg(''), 2000);
                      }}
                      className="accent-[#0D0C0B]"
                    />
                    <span className="text-xs font-extrabold text-[#12100E]">{opt.title}</span>
                  </label>
                );
              })}

              {(loyaltySettings.reward_type === 'free_meal' ||
                loyaltySettings.reward_type === 'free_extra' ||
                loyaltySettings.reward_type === 'discount_50_item') && (
                <div className="pt-2">
                  <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                    {loyaltySettings.reward_type === 'free_extra'
                      ? t('اختر الإضافة المجانية:', 'Select Free Extra:')
                      : loyaltySettings.reward_type === 'free_meal'
                      ? t('اختر الوجبة المجانية:', 'Select Free Meal:')
                      : t('اختر الصنف للخصم 50%:', 'Select Item for 50% Off:')}
                  </label>
                  <select
                    value={loyaltySettings.reward_item_id}
                    onChange={(e) => {
                      updateLoyaltySettings({ reward_item_id: e.target.value });
                      setLoyaltySavedMsg(t('تم تحديث الصنف المختار', 'Reward item updated'));
                      window.setTimeout(() => setLoyaltySavedMsg(''), 2000);
                    }}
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
                </div>
              )}

              {loyaltySavedMsg && (
                <p className="text-xs font-extrabold text-[#1B6B3A]">{loyaltySavedMsg}</p>
              )}
            </div>
          </div>

          {/* Loyalty Cards Live Table */}
          <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5">
            <h2 className="text-base font-black text-[#12100E]">
              {t('سجل كروت الولاء (حسب الموبايل)', 'Customer Loyalty Cards')}
            </h2>
            <p className="text-xs text-[#12100E]/60">
              {t(
                'تُحسب الطلبات بحالة «تم التسليم» فقط وتُستبعد الطلبات الملغاة تلقائياً.',
                'Only Delivered orders count toward stamps; cancelled orders never count.'
              )}
            </p>
            {cardsList.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#12100E]/55">
                {t('لا توجد كروت مسجلة بعد.', 'No cards recorded yet.')}
              </p>
            ) : (
              <div className="space-y-2">
                {cardsList.map((card) => (
                  <div
                    key={card.phone}
                    className="flex items-center justify-between rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-mono-num font-black text-[#12100E]">{card.phone}</p>
                      <p className="text-[11px] text-[#12100E]/60">
                        {card.is_reward_unlocked
                          ? t('الهدية مفتوحة للطلب القادم', 'Reward unlocked for next order')
                          : t('قيد جمع الأختام', 'Collecting stamps')}
                      </p>
                    </div>
                    <span
                      className={`font-mono-num rounded-lg px-2.5 py-1 text-xs font-black ${
                        card.is_reward_unlocked
                          ? 'bg-[#0D0C0B] text-[#D4A43A]'
                          : 'bg-[#FFFDF9] text-[#12100E]'
                      }`}
                    >
                      {card.stamps_count} / {loyaltySettings.orders_needed}
                      {card.is_reward_unlocked ? ' 🎁' : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. BRANCHES & BRANCH MAP PICKER */}
      {activeTab === 'branches' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveBranch}
            className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[#12100E]">
                {editingBranch
                  ? t(`تعديل فرع: ${editingBranch.name}`, `Edit Branch: ${editingBranch.nameEn || editingBranch.name}`)
                  : t('إضافة فرع جديد', 'Add New Branch')}
              </h2>
              {editingBranch && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBranch(null);
                    setBrName('');
                    setBrNameEn('');
                    setBrArea('');
                    setBrAddress('');
                    setBrLat(undefined);
                    setBrLng(undefined);
                  }}
                  className="text-xs font-bold text-[#9E1C22] hover:underline"
                >
                  {t('إلغاء التعديل', 'Cancel Edit')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold">
                  {t('اسم الفرع (عربي)', 'Branch Name (Arabic)')} *
                </label>
                <input
                  type="text"
                  required
                  value={brName}
                  onChange={(e) => setBrName(e.target.value)}
                  placeholder="مثال: فرع طنطا — الاستاد"
                  className="gb-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">
                  {t('اسم الفرع (إنجليزي - اختياري)', 'Branch Name (English)')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={brNameEn}
                  onChange={(e) => setBrNameEn(e.target.value)}
                  placeholder="e.g., Tanta Branch"
                  className="gb-input text-left"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold">{t('المنطقة', 'Area')}</label>
                <input
                  type="text"
                  value={brArea}
                  onChange={(e) => setBrArea(e.target.value)}
                  placeholder="مثال: طنطا — الغربية"
                  className="gb-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">{t('ساعات العمل', 'Hours')}</label>
                <input
                  type="text"
                  value={brHours}
                  onChange={(e) => setBrHours(e.target.value)}
                  className="gb-input"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">
                {t('العنوان المكتوب للفرع (إلزامي)', 'Written Branch Address (Required)')} *
              </label>
              <input
                type="text"
                required
                value={brAddress}
                onChange={(e) => setBrAddress(e.target.value)}
                placeholder={t(
                  'العنوان التفصيلي بالشارع والمدينة...',
                  'Street, district, city...'
                )}
                className="gb-input"
              />
            </div>

            {/* Section: موقع الفرع على الخريطة (Always Open, 300px, Tanta zoom 12) */}
            <div className="space-y-2 rounded-2xl border border-[#D4A43A]/35 bg-[#FAF6EE] p-4">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-[#12100E]">
                <MapPin className="h-4 w-4 text-[#9C6F14]" />
                <span>{t('موقع الفرع على الخريطة', 'Branch Location on Map')}</span>
              </h3>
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
            </div>

            {brMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{brMsg}</p>}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#0D0C0B] py-3 text-xs font-extrabold text-[#D4A43A]"
            >
              {editingBranch
                ? t('حفظ تعديلات الفرع', 'Save Branch Changes')
                : t('إضافة الفرع وحفظ الموقع', 'Add Branch & Save')}
            </button>
          </form>

          {/* Existing Branches List */}
          <div className="space-y-3 lg:col-span-6">
            <h2 className="text-base font-black text-[#12100E]">
              {t('قائمة الفروع الحالية', 'Saved Branches')} ({branches.length})
            </h2>
            {branches.map((branch) => (
              <div
                key={branch.id}
                className="space-y-2.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-[#12100E]">
                      {lang === 'en' ? branch.nameEn || branch.name : branch.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#12100E]/70">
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
                        setBrMsg('');
                      }}
                      className="rounded-lg border border-[#12100E]/12 bg-[#FAF6EE] p-1.5 hover:border-[#D4A43A]"
                      aria-label={t('تعديل', 'Edit')}
                    >
                      <Edit3 className="h-4 w-4 text-[#9C6F14]" />
                    </button>
                    {branches.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteBranch(branch.id)}
                        className="rounded-lg border border-[#12100E]/12 bg-[#FAF6EE] p-1.5 hover:bg-[#9E1C22]/10"
                        aria-label={t('حذف', 'Delete')}
                      >
                        <Trash2 className="h-4 w-4 text-[#9E1C22]" />
                      </button>
                    )}
                  </div>
                </div>

                {branch.branch_maps_link ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#12100E]/8 pt-2.5">
                    <span className="font-mono-num text-[11px] font-bold text-[#12100E]/60">
                      {branch.branch_lat?.toFixed(5)}, {branch.branch_lng?.toFixed(5)}
                    </span>
                    <a
                      href={branch.branch_maps_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3 py-1.5 text-xs font-extrabold text-[#D4A43A]"
                    >
                      <span>{t('عرض على الخريطة', 'View on Map')}</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {t(
                        'الفرع ده لسه ملوش موقع على الخريطة',
                        'This branch does not have a map location saved yet'
                      )}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. NOTIFICATIONS, NEW MENU/OFFER ITEMS & WHATSAPP SETTINGS */}
      {activeTab === 'notifications' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Custom Push Notification + WhatsApp Setting */}
          <div className="space-y-5 lg:col-span-6">
            <form
              onSubmit={handleSendCustomNotification}
              className="space-y-3.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
            >
              <div className="flex items-center gap-2 text-[#9C6F14]">
                <Bell className="h-5 w-5" />
                <h2 className="text-base font-black text-[#12100E]">
                  {t('إرسال إشعار للعملاء', 'Send Push Notification to Users')}
                </h2>
              </div>
              <input
                type="text"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder={t('عنوان الإشعار', 'Notification Title')}
                className="gb-input"
              />
              <textarea
                rows={3}
                required
                value={notifBody}
                onChange={(e) => setNotifBody(e.target.value)}
                placeholder={t(
                  'مثال: عرض الويك إند — خصم خاص على صينية اللمة السورية!',
                  'e.g., Weekend Deal — Special offer on Family Trays!'
                )}
                className="gb-input resize-none"
              />
              {notifMsg && <p className="text-xs font-bold text-[#1B6B3A]">{notifMsg}</p>}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D0C0B] py-3 text-xs font-extrabold text-[#D4A43A]"
              >
                <Send className="h-4 w-4" />
                <span>{t('إرسال الإشعار الآن', 'Send Notification Now')}</span>
              </button>
            </form>

            {/* Restaurant WhatsApp Number Config */}
            <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
              <h2 className="text-base font-black text-[#12100E]">
                {t('إعداد رقم واتساب استقبال الطلبات', 'Restaurant WhatsApp Order Number')}
              </h2>
              <p className="text-xs text-[#12100E]/65">
                {t(
                  'يُستخدم هذا الرقم في زر «اطلب على واتساب» بصفحة السلة والفروع.',
                  'Used for all "Order on WhatsApp" links in Cart Checkout and Branches.'
                )}
              </p>
              <div className="flex gap-2">
                <input
                  type="tel"
                  dir="ltr"
                  value={waNumberInput}
                  onChange={(e) => setWaNumberInput(e.target.value)}
                  placeholder="201229222208"
                  className="gb-input text-left font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => {
                    const res = updateRestaurantSettings({ whatsappNumber: waNumberInput });
                    setWaSavedMsg(
                      res.ok
                        ? t('تم حفظ رقم الواتساب', 'WhatsApp number saved')
                        : res.error || ''
                    );
                    window.setTimeout(() => setWaSavedMsg(''), 2500);
                  }}
                  className="shrink-0 rounded-xl bg-[#0D0C0B] px-5 text-xs font-extrabold text-[#D4A43A]"
                >
                  {t('حفظ', 'Save')}
                </button>
              </div>
              {waSavedMsg && <p className="text-xs font-bold text-[#1B6B3A]">{waSavedMsg}</p>}
            </div>
          </div>

          {/* Add Dish / Offer (Auto-triggers Push Notification) */}
          <div className="space-y-5 lg:col-span-6">
            <form
              onSubmit={handleAddMenuItemSubmit}
              className="space-y-3.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
            >
              <div className="flex items-center gap-2 text-[#9C6F14]">
                <UtensilsCrossed className="h-5 w-5" />
                <h2 className="text-base font-black text-[#12100E]">
                  {t('إضافة صنف أو عرض جديد للمنيو', 'Add New Dish or Offer to Menu')}
                </h2>
              </div>
              <p className="text-xs text-[#12100E]/65">
                {t(
                  'عند إضافة صنف أو عرض جديد يُرسل إشعار تلقائي للعملاء: «صنف جديد! جرب ... دلوقتي» أو «عرض جديد! ...».',
                  'Adding a new dish or offer automatically triggers a push notification to customers.'
                )}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  placeholder={t('اسم الصنف / العرض بالعربي *', 'Item / Offer Name (AR) *')}
                  className="gb-input"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={dishNameEn}
                  onChange={(e) => setDishNameEn(e.target.value)}
                  placeholder={t('الاسم بالإنجليزي (اختياري)', 'English Name (Optional)')}
                  className="gb-input text-left"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <select
                  value={dishCategory}
                  onChange={(e) => setDishCategory(e.target.value as CategoryId)}
                  className="gb-input"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'en' ? c.nameEn : c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  value={dishPrice}
                  onChange={(e) => setDishPrice(e.target.value)}
                  placeholder={t('السعر (ج.م)', 'Price (EGP)')}
                  className="gb-input font-mono-num"
                />
                <input
                  type="text"
                  value={dishUnit}
                  onChange={(e) => setDishUnit(e.target.value)}
                  placeholder={t('الوحدة (وجبة/عرض)', 'Unit')}
                  className="gb-input"
                />
              </div>

              <textarea
                rows={2}
                value={dishDesc}
                onChange={(e) => setDishDesc(e.target.value)}
                placeholder={t('وصف الصنف أو تفاصيل العرض...', 'Item description or offer details...')}
                className="gb-input resize-none"
              />

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={dishPopular}
                  onChange={(e) => setDishPopular(e.target.checked)}
                  className="h-4 w-4 accent-[#0D0C0B]"
                />
                <span>{t('تمييز كـ الأكثر طلباً', 'Mark as Popular')}</span>
              </label>

              {dishMsg && <p className="text-xs font-bold text-[#1B6B3A]">{dishMsg}</p>}

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4A43A] py-3 text-xs font-black text-[#0D0C0B]"
              >
                <Plus className="h-4 w-4" />
                <span>{t('إضافة للمنيو وإرسال إشعار', 'Add to Menu & Notify')}</span>
              </button>
            </form>

            {/* Notifications Log */}
            <div className="space-y-2.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
              <h3 className="text-sm font-black text-[#12100E]">
                {t('سجل الإشعارات المرسلة', 'Sent Notifications Log')} ({notifications.length})
              </h3>
              {notifications.length === 0 ? (
                <p className="text-xs text-[#12100E]/55">
                  {t('لم يتم إرسال إشعارات بعد.', 'No notifications sent yet.')}
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-[#12100E]/8 bg-[#FAF6EE] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-[#12100E]">{n.title}</span>
                        <span className="text-[10px] font-bold text-[#9C6F14]">{n.kind}</span>
                      </div>
                      <p className="mt-1 font-semibold text-[#12100E]/80">{n.body}</p>
                      <p className="mt-1 text-[10px] text-[#12100E]/50">
                        {new Date(n.createdAt).toLocaleString(lang === 'en' ? 'en-US' : 'ar-EG', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. SHIFTS & CLOSINGS */}
      {activeTab === 'shifts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCloseShiftSubmit}
            className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5"
          >
            <h2 className="text-base font-black text-[#12100E]">
              {t('تقفيل وردية جديدة', 'New Shift Closing')}
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold">{t('التاريخ', 'Date')}</label>
                <input
                  type="date"
                  value={shiftDate}
                  onChange={(e) => setShiftDate(e.target.value)}
                  className="gb-input font-mono-num"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">{t('الفرع', 'Branch')}</label>
                <select
                  value={shiftBranchId}
                  onChange={(e) => setShiftBranchId(e.target.value)}
                  className="gb-input"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {lang === 'en' ? b.nameEn || b.name : b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">{t('بداية الوردية', 'Start')}</label>
                <input
                  type="time"
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className="gb-input font-mono-num"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">{t('نهاية الوردية', 'End')}</label>
                <input
                  type="time"
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  className="gb-input font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold">{t('اسم الكاشير', 'Cashier')}</label>
                <input
                  type="text"
                  value={shiftCashierName}
                  onChange={(e) => setShiftCashierName(e.target.value)}
                  className="gb-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">
                  {t('رصيد البداية (درج)', 'Opening Cash')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={shiftOpening}
                  onChange={(e) => setShiftOpening(e.target.value)}
                  className="gb-input font-mono-num"
                />
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl bg-[#FAF6EE] p-3.5 text-xs">
              <div className="flex justify-between">
                <span>{t('مبيعات الكاش المحسوبة تلقائياً', 'Auto Cash Sales')}</span>
                <span className="font-mono-num font-bold">
                  {formatEgp(shiftPreview.cashSales, lang)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>{t('المبيعات الإلكترونية', 'Electronic Sales')}</span>
                <span className="font-mono-num font-bold">
                  {formatEgp(shiftPreview.electronicSales, lang)}
                </span>
              </div>
              <div className="flex justify-between text-[#9E1C22]">
                <span>{t('مصروفات اليوم المخصومة', 'Shift Expenses')}</span>
                <span className="font-mono-num font-bold">
                  - {formatEgp(shiftPreview.shiftExpenses, lang)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#12100E]/10 pt-2 text-sm font-black">
                <span>{t('المتوقع في الدرج', 'Expected Cash')}</span>
                <span className="font-mono-num text-[#9C6F14]">
                  {formatEgp(shiftPreview.expectedCash, lang)}
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">
                {t('المبلغ الفعلي المعدود في الدرج', 'Actual Counted Cash')}
              </label>
              <input
                type="number"
                required
                min={0}
                value={shiftActualCash}
                onChange={(e) => setShiftActualCash(e.target.value)}
                placeholder={t('أدخل المبلغ الفعلي...', 'Enter actual amount...')}
                className="gb-input font-mono-num"
              />
              {shiftActualCash !== '' && (
                <p
                  className={`font-mono-num mt-1 text-xs font-extrabold ${
                    shiftPreview.variance < 0 ? 'text-[#9E1C22]' : 'text-[#1B6B3A]'
                  }`}
                >
                  {t('الفرق:', 'Variance:')} {shiftPreview.variance >= 0 ? '+' : ''}
                  {formatEgp(shiftPreview.variance, lang)}
                </p>
              )}
            </div>

            <input
              type="text"
              value={shiftNotes}
              onChange={(e) => setShiftNotes(e.target.value)}
              placeholder={t('ملاحظات التقفيل (اختياري)...', 'Closing notes (optional)...')}
              className="gb-input"
            />

            <button
              type="submit"
              className="w-full rounded-xl bg-[#0D0C0B] py-3 text-xs font-extrabold text-[#D4A43A]"
            >
              {t('حفظ تقفيلة الوردية', 'Save Shift Closing')}
            </button>
            {shiftSavedMsg && (
              <p className="text-xs font-bold text-[#1B6B3A]">{shiftSavedMsg}</p>
            )}
          </form>

          <div className="space-y-3 lg:col-span-7">
            <h2 className="text-base font-black text-[#12100E]">
              {t('سجل التقفيلات السابقة', 'Shift Closing History')}
            </h2>
            {shifts.length === 0 ? (
              <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-8 text-center text-xs font-bold text-[#12100E]/60">
                {t('لم يتم حفظ تقفيلات ورديات بعد.', 'No shift closings recorded yet.')}
              </div>
            ) : (
              shifts.map((sh) => (
                <div
                  key={sh.id}
                  className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 text-xs"
                >
                  <div className="flex flex-wrap justify-between gap-2 border-b border-[#12100E]/8 pb-2">
                    <span className="font-extrabold text-[#12100E]">
                      {sh.dayName} {sh.date} · {sh.branchName}
                    </span>
                    <span className="font-bold text-[#9C6F14]">
                      {t('الكاشير:', 'Cashier:')} {sh.cashierName}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <span className="text-[#12100E]/55">{t('المتوقع', 'Expected')}</span>
                      <p className="font-mono-num font-bold">
                        {formatEgp(sh.expectedCash, lang)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#12100E]/55">{t('الفعلي', 'Actual')}</span>
                      <p className="font-mono-num font-bold">{formatEgp(sh.actualCash, lang)}</p>
                    </div>
                    <div>
                      <span className="text-[#12100E]/55">{t('الفرق', 'Variance')}</span>
                      <p
                        className={`font-mono-num font-black ${
                          sh.variance < 0 ? 'text-[#9E1C22]' : 'text-[#1B6B3A]'
                        }`}
                      >
                        {formatEgp(sh.variance, lang)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#12100E]/55">{t('إلكتروني', 'Electronic')}</span>
                      <p className="font-mono-num font-bold">
                        {formatEgp(sh.electronicSales, lang)}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 7. DAILY EXPENSES */}
      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveExpense}
            className="space-y-3.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5"
          >
            <h2 className="text-base font-black text-[#12100E]">
              {editingExpense
                ? t('تعديل مصروف', 'Edit Expense')
                : t('إضافة مصروف يومي', 'Add Daily Expense')}
            </h2>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder={t('اسم المصروف', 'Expense title')}
              className="gb-input"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder={t('القيمة بالجنيه', 'Amount (EGP)')}
                className="gb-input font-mono-num"
              />
              <input
                type="date"
                required
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as Expense['category'])}
              className="gb-input"
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder={t('ملاحظات إضافية (اختياري)', 'Extra notes (optional)')}
              className="gb-input"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A]"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {editingExpense
                    ? t('حفظ التعديل', 'Save Changes')
                    : t('إضافة المصروف', 'Add Expense')}
                </span>
              </button>
              {editingExpense && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setExpTitle('');
                    setExpAmount('');
                    setExpNotes('');
                  }}
                  className="rounded-xl border border-[#12100E]/15 px-4 py-2.5 text-xs font-bold"
                >
                  {t('إلغاء', 'Cancel')}
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#12100E]">{exp.title}</h3>
                    <p className="mt-0.5 text-[#12100E]/60">
                      {exp.category} · <span className="font-mono-num">{exp.date}</span>
                    </p>
                    {exp.notes && <p className="mt-1 text-[#12100E]/75">{exp.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-base font-black text-[#9E1C22]">
                      - {formatEgp(exp.amount, lang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingExpense(exp);
                        setExpTitle(exp.title);
                        setExpAmount(String(exp.amount));
                        setExpCategory(exp.category);
                        setExpDate(exp.date);
                        setExpNotes(exp.notes);
                      }}
                      className="rounded-lg p-1.5 hover:bg-[#FAF6EE]"
                      aria-label={t('تعديل', 'Edit')}
                    >
                      <Edit3 className="h-4 w-4 text-[#9C6F14]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteExpense(exp.id)}
                      className="rounded-lg p-1.5 hover:bg-[#9E1C22]/10"
                      aria-label={t('حذف', 'Delete')}
                    >
                      <Trash2 className="h-4 w-4 text-[#9E1C22]" />
                    </button>
                  </div>
                </div>
                {exp.editLogs.length > 0 && (
                  <p className="mt-2 border-t border-[#12100E]/8 pt-1.5 text-[11px] text-[#12100E]/55">
                    {t('آخر تعديل:', 'Last edited by')}{' '}
                    {exp.editLogs[exp.editLogs.length - 1].editedByName} (
                    {formatEgp(exp.editLogs[exp.editLogs.length - 1].previousAmount, lang)} →{' '}
                    {formatEgp(exp.editLogs[exp.editLogs.length - 1].newAmount, lang)})
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
            <div>
              <label className="mb-1 block text-xs font-bold">{t('من تاريخ', 'From Date')}</label>
              <input
                type="date"
                value={reportStart}
                onChange={(e) => setReportStart(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{t('إلى تاريخ', 'To Date')}</label>
              <input
                type="date"
                value={reportEnd}
                onChange={(e) => setReportEnd(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
          </div>

          {reportData.missingCostItems && (
            <div className="flex items-center gap-2 rounded-xl border border-[#D4A43A]/45 bg-[#D4A43A]/15 p-3.5 text-xs font-bold text-[#12100E]">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#9C6F14]" />
              <span>
                {t(
                  `يوجد ${reportData.itemsWithoutCostCount} صنف بدون تكلفة مسجلة — استكمل تبويب «تكلفة الأصناف» لحساب الربح الحقيقي.`,
                  `${reportData.itemsWithoutCostCount} item(s) missing cost — fill in Item Costs tab for exact profit.`
                )}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">
                {t('إجمالي الطلبات', 'Total Orders')}
              </p>
              <p className="font-mono-num mt-1 text-2xl font-black">{reportData.totalOrders}</p>
              <p className="text-[11px] text-[#12100E]/60">
                {t('مكتمل:', 'Delivered:')} {reportData.deliveredCount} ·{' '}
                {t('ملغي:', 'Cancelled:')} {reportData.cancelledCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">
                {t('إجمالي المبيعات', 'Gross Sales')}
              </p>
              <p className="font-mono-num mt-1 text-2xl font-black text-[#9C6F14]">
                {formatEgp(reportData.grossSales, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">
                {t('إجمالي المصروفات', 'Total Expenses')}
              </p>
              <p className="font-mono-num mt-1 text-2xl font-black text-[#9E1C22]">
                {formatEgp(reportData.totalExpenses, lang)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#0D0C0B] p-4 text-[#FAF6EE]">
              <p className="text-xs font-bold text-[#D4A43A]">
                {reportData.missingCostItems
                  ? t('صافي المبيعات', 'Net Sales')
                  : t('الربح الحقيقي التقديري', 'Estimated Real Profit')}
              </p>
              <p className="font-mono-num mt-1 text-2xl font-black">
                {formatEgp(
                  reportData.missingCostItems ? reportData.netRevenue : reportData.realProfit,
                  lang
                )}
              </p>
              {!reportData.missingCostItems && (
                <p className="text-[11px] text-[#FAF6EE]/60">
                  {t('تكلفة الخامات:', 'COGS:')} {formatEgp(reportData.totalCogs, lang)}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <h3 className="mb-3 text-sm font-black">
                {t('تفصيل المصروفات حسب النوع', 'Expenses Breakdown')}
              </h3>
              {reportData.expensesByCategory.length === 0 ? (
                <p className="text-xs text-[#12100E]/55">
                  {t('لا توجد مصروفات في هذه الفترة.', 'No expenses in this period.')}
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {reportData.expensesByCategory.map((c) => (
                    <div key={c.category} className="flex justify-between font-bold">
                      <span>{c.category}</span>
                      <span className="font-mono-num text-[#9E1C22]">
                        {formatEgp(c.total, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <h3 className="mb-3 text-sm font-black">
                {t('ملخص أسباب الإلغاء', 'Cancellation Reasons')}
              </h3>
              {reportData.cancelledOrders.length === 0 ? (
                <p className="text-xs text-[#12100E]/55">
                  {t('لا توجد طلبات ملغاة في هذه الفترة.', 'No cancelled orders in this period.')}
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {reportData.cancelledOrders.map((co) => (
                    <div key={co.id} className="rounded-lg bg-[#FAF6EE] p-2.5">
                      <span className="font-mono-num font-black text-[#9E1C22]">{co.code}</span> ·{' '}
                      <span className="font-bold">{co.cancelReason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 9. ITEM COSTS */}
      {activeTab === 'costs' && (
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
          <h2 className="mb-1 text-base font-black text-[#12100E]">
            {t('تكلفة الأصناف لحساب الربح الحقيقي', 'Menu Item Costs')}
          </h2>
          <p className="mb-4 text-xs text-[#12100E]/65">
            {t(
              'أدخل تكلفة الخامات لكل صنف ليتم خصمها تلقائياً من المبيعات في تبويب التقارير.',
              'Enter ingredient cost per item to calculate real profit in Reports.'
            )}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {menuItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-extrabold text-[#12100E]">
                    {lang === 'en' ? item.nameEn || item.name : item.name}
                  </p>
                  <p className="font-mono-num text-[11px] font-bold text-[#9C6F14]">
                    {t('سعر البيع:', 'Price:')} {formatEgp(item.price, lang)}
                  </p>
                </div>
                <div className="flex w-28 items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={item.cost ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateItemCost(item.id, val === '' ? undefined : Number(val));
                    }}
                    placeholder={t('التكلفة', 'Cost')}
                    className="gb-input h-9 min-h-[36px] bg-[#FFFDF9] py-1 text-center font-mono-num text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 10. TEAM & PERMISSIONS */}
      {activeTab === 'team' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
            <h2 className="text-base font-black text-[#12100E]">
              {t('الفريق والصلاحيات', 'Team & Role Permissions')}
            </h2>
            <p className="mt-1 text-xs text-[#12100E]/65">
              {t(
                'أي مستخدم يسجل دخوله بالبريد يظهر هنا تلقائياً بصلاحية «عميل». يمكنك ترقيته إلى «كاشير» أو «إدارة».',
                'Signed-in users appear automatically as Customer. Promote or demote staff roles anytime.'
              )}
            </p>
            <div className="relative mt-3">
              <Search
                className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#12100E]/45 ${
                  lang === 'en' ? 'left-3' : 'right-3'
                }`}
              />
              <input
                type="text"
                value={teamSearch}
                onChange={(e) => setTeamSearch(e.target.value)}
                placeholder={t('ابحث بالبريد الإلكتروني أو الاسم...', 'Search by email or name...')}
                className={`gb-input ${lang === 'en' ? 'pl-9' : 'pr-9'}`}
              />
            </div>
            {teamMessage && (
              <p className="mt-2 text-xs font-bold text-[#9C6F14]">{teamMessage}</p>
            )}
          </div>

          <div className="space-y-2.5">
            {filteredTeamUsers.map((u) => (
              <div
                key={u.uid}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4"
              >
                <div>
                  <p className="text-sm font-extrabold text-[#12100E]">{u.name}</p>
                  <p className="font-mono-num text-xs text-[#12100E]/65">{u.email}</p>
                </div>

                <div className="flex items-center gap-2">
                  {(['customer', 'cashier', 'admin'] as UserRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        const res = setUserRole(u.uid, role);
                        setTeamMessage(
                          res.ok
                            ? t(`تم تحديث صلاحية ${u.name}`, `Updated role for ${u.name}`)
                            : res.error || ''
                        );
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                        u.role === role
                          ? 'bg-[#0D0C0B] text-[#D4A43A]'
                          : 'border border-[#12100E]/15 bg-[#FAF6EE] text-[#12100E]/75 hover:border-[#D4A43A]'
                      }`}
                    >
                      {role === 'admin'
                        ? t('إدارة', 'Admin')
                        : role === 'cashier'
                        ? t('كاشير', 'Cashier')
                        : t('عميل', 'Customer')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Admin Order Cancellation Modal */}
      {adminCancelOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#9E1C22]/30 bg-[#FFFDF9] p-5 shadow-2xl">
            <h2 className="text-base font-black text-[#12100E]">
              {t(
                `إلغاء الطلب ${adminCancelOrder.code} (صلاحية الإدارة)`,
                `Cancel Order ${adminCancelOrder.code} (Admin)`
              )}
            </h2>
            <textarea
              rows={3}
              value={adminCancelReason}
              onChange={(e) => setAdminCancelReason(e.target.value)}
              placeholder={t('اكتب سبب الإلغاء (إلزامي)...', 'Enter cancellation reason (required)...')}
              className="gb-input mt-3 resize-none"
            />
            {adminCancelError && (
              <p className="mt-2 text-xs font-bold text-[#9E1C22]">{adminCancelError}</p>
            )}
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={handleConfirmAdminCancel}
                className="flex-1 rounded-xl bg-[#9E1C22] py-2.5 text-xs font-extrabold text-white"
              >
                {t('تأكيد الإلغاء', 'Confirm Cancellation')}
              </button>
              <button
                type="button"
                onClick={() => setAdminCancelOrder(null)}
                className="flex-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-2.5 text-xs font-extrabold"
              >
                {t('تراجع', 'Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
