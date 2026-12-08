import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Clock,
  DollarSign,
  Edit3,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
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
import { Expense, Order, OrderStatus, UserRole } from '../types';

interface AdminPageProps {
  onOpenAuth: () => void;
}

type AdminTab =
  | 'summary'
  | 'orders'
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
    orders,
    expenses,
    shifts,
    advanceOrderStatus,
    cancelOrder,
    addExpense,
    editExpense,
    deleteExpense,
    closeShift,
    updateItemCost,
    setUserRole,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('summary');

  // Orders Tab state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [adminCancelOrder, setAdminCancelOrder] = useState<Order | null>(null);
  const [adminCancelReason, setAdminCancelReason] = useState('');
  const [adminCancelError, setAdminCancelError] = useState('');

  // Expenses Tab state
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<Expense['category']>('خامات ومكونات');
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Shifts Tab state
  const [shiftDate, setShiftDate] = useState(new Date().toISOString().slice(0, 10));
  const [shiftBranchId, setShiftBranchId] = useState('downtown');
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

  // Compute Day Summary & 7-Day Chart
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

    // 7-Day chart series
    const chartDays: { date: string; label: string; sales: number; expenses: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('ar-EG', { weekday: 'short' });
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
  }, [orders, expenses, todayKey]);

  // Shift Calculator based on chosen date & branch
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

  // Range Report Metrics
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
          <h1 className="mt-3 text-xl font-black text-[#12100E]">لوحة الإدارة المالية</h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            سجّل دخولك بحساب الإدارة للوصول للتقارير المالية والورديات وصلاحيات الفريق.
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

  // Strictly block Customers AND Cashiers from accessing Admin Financial Dashboard
  if (currentUser.role !== 'admin') {
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <div className="rounded-3xl border border-[#9E1C22]/25 bg-[#FFFDF9] p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#9E1C22]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">مش مسموح لك بالدخول</h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            هذه اللوحة والبيانات المالية محجوبة ومخصصة للإدارة فقط.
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
    const branch = BRANCHES.find((b) => b.id === shiftBranchId) || BRANCHES[0];
    const dayName = new Date(shiftDate).toLocaleDateString('ar-EG', { weekday: 'long' });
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
    setShiftSavedMsg('تم حفظ تقفيلة الوردية في السجل بنجاح.');
    window.setTimeout(() => setShiftSavedMsg(''), 3000);
  };

  const handleConfirmAdminCancel = () => {
    if (!adminCancelOrder) return;
    setAdminCancelError('');
    const res = cancelOrder(adminCancelOrder.id, adminCancelReason);
    if (!res.ok) {
      setAdminCancelError(res.error || 'تعذر الإلغاء.');
      return;
    }
    setAdminCancelOrder(null);
    setAdminCancelReason('');
  };

  const maxChartValue = Math.max(
    100,
    ...dayMetrics.chartDays.map((d) => Math.max(d.sales, d.expenses))
  );

  return (
    <div className="space-y-6 pb-14">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#9C6F14]">
            <ShieldCheck className="h-4 w-4" />
            <span>الإدارة المالية والعمليات · {currentUser.email}</span>
          </p>
          <h1 className="mt-1 text-2xl font-black text-[#12100E]">لوحة الإدارة</h1>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto border-b border-[#12100E]/10 pb-2">
        {[
          { id: 'summary' as AdminTab, label: 'ملخص اليوم', icon: BarChart3 },
          { id: 'orders' as AdminTab, label: 'الطلبات والتدقيق', icon: FileSpreadsheet },
          { id: 'shifts' as AdminTab, label: 'الورديات والتقفيلات', icon: Clock },
          { id: 'expenses' as AdminTab, label: 'المصروفات اليومية', icon: DollarSign },
          { id: 'reports' as AdminTab, label: 'التقارير والأرباح', icon: BarChart3 },
          { id: 'costs' as AdminTab, label: 'تكلفة الأصناف', icon: Edit3 },
          { id: 'team' as AdminTab, label: 'الفريق والصلاحيات', icon: Users },
        ].map((tab) => {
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
              <p className="text-xs font-bold text-[#12100E]/60">طلبات اليوم (مكتمل / ملغي)</p>
              <p className="font-mono-num mt-1.5 text-2xl font-black text-[#12100E]">
                {dayMetrics.totalCount}
              </p>
              <p className="mt-1 text-[11px] font-bold text-[#12100E]/60">
                مكتمل: {dayMetrics.deliveredCount} · ملغي:{' '}
                <span className="text-[#9E1C22]">{dayMetrics.cancelledCount}</span>
              </p>
            </div>

            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">إجمالي مبيعات اليوم</p>
              <p className="font-mono-num mt-1.5 text-2xl font-black text-[#9C6F14]">
                {formatEgp(dayMetrics.grossSales)}
              </p>
              <p className="mt-1 text-[11px] font-bold text-[#12100E]/60">
                تحصيل نقدي: {formatEgp(dayMetrics.cashSales)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">مدفوعات إلكترونية</p>
              <p className="font-mono-num mt-1.5 text-2xl font-black text-[#12100E]">
                {formatEgp(dayMetrics.electronicSales)}
              </p>
              <p className="mt-1 text-[11px] font-bold text-[#12100E]/60">
                فودافون كاش / إنستا باي / أونلاين
              </p>
            </div>

            <div className="rounded-2xl border border-[#D4A43A]/45 bg-[#0D0C0B] p-4 text-[#FAF6EE]">
              <p className="text-xs font-bold text-[#D4A43A]">صافي مبيعات اليوم</p>
              <p className="font-mono-num mt-1.5 text-2xl font-black text-[#FAF6EE]">
                {formatEgp(dayMetrics.netSales)}
              </p>
              <p className="mt-1 text-[11px] font-bold text-[#FAF6EE]/65">
                بعد خصم مصروفات اليوم ({formatEgp(dayMetrics.todaysExpenses)})
              </p>
            </div>
          </div>

          {/* 7-Day Sales (Gold) vs Expenses (Black) Chart */}
          <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black text-[#12100E]">
                المبيعات والمصروفات — آخر ٧ أيام
              </h2>
              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-[#D4A43A]" />
                  <span>المبيعات</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-[#0D0C0B]" />
                  <span>المصروفات</span>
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
                        title={`مبيعات: ${formatEgp(day.sales)}`}
                        style={{ height: `${Math.max(4, salesHeight)}px` }}
                        className="w-3.5 rounded-t bg-[#D4A43A] transition-all sm:w-5"
                      />
                      <div
                        title={`مصروفات: ${formatEgp(day.expenses)}`}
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
              <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#12100E]/45" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="بحث بكود الطلب، اسم العميل، أو رقم الموبايل..."
                className="gb-input pr-9"
              />
            </div>
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value as OrderStatus | 'all')}
              className="gb-input sm:w-52"
            >
              <option value="all">كل الحالات</option>
              <option value="new">قيد المراجعة</option>
              <option value="preparing">جاري التحضير</option>
              <option value="delivering">مع المندوب</option>
              <option value="delivered">تم التسليم</option>
              <option value="cancelled">ملغي</option>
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
                      <span className="text-xs font-extrabold text-[#12100E]">{ord.customerName}</span>
                      <span className="font-mono-num text-xs text-[#12100E]/65">({ord.phone})</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#12100E]/65">
                      {ord.branchName} · {ord.writtenAddress}
                    </p>
                  </div>
                  <div className="text-left">
                    <p className="font-mono-num text-base font-black text-[#12100E]">
                      {formatEgp(ord.total)}
                    </p>
                    <p className="text-[11px] font-bold text-[#9C6F14]">
                      {ORDER_STATUS_LABELS[ord.status]} · {PAYMENT_METHOD_LABELS[ord.paymentMethod]} (
                      {PAYMENT_STATUS_LABELS[ord.paymentStatus]})
                    </p>
                  </div>
                </div>

                {/* Payment Audit Log */}
                {ord.paymentAuditLogs.length > 0 && (
                  <div className="rounded-xl bg-[#FAF6EE] p-3 text-[11px]">
                    <p className="mb-1 font-extrabold text-[#12100E]/70">سجل تدقيق الدفع:</p>
                    {ord.paymentAuditLogs.map((log) => (
                      <p key={log.id} className="text-[#12100E]/75">
                        • {log.byName} ({log.byRole === 'cashier' ? 'كاشير' : log.byRole === 'admin' ? 'إدارة' : 'عميل'}) —{' '}
                        <strong>
                          {log.action === 'verified'
                            ? 'تأكيد الدفع'
                            : log.action === 'rejected'
                            ? 'رفض الدفع'
                            : 'إرسال بيانات الدفع'}
                        </strong>{' '}
                        {log.note ? `(${log.note})` : ''} ·{' '}
                        {new Date(log.at).toLocaleString('ar-EG', { timeStyle: 'short', dateStyle: 'short' })}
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
                        تقديم المرحلة التالية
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
                        <span>إلغاء الطلب (إدارة)</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. SHIFTS & CLOSINGS */}
      {activeTab === 'shifts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCloseShiftSubmit}
            className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5"
          >
            <h2 className="text-base font-black text-[#12100E]">تقفيل وردية جديدة</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold">التاريخ</label>
                <input
                  type="date"
                  value={shiftDate}
                  onChange={(e) => setShiftDate(e.target.value)}
                  className="gb-input font-mono-num"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">الفرع</label>
                <select
                  value={shiftBranchId}
                  onChange={(e) => setShiftBranchId(e.target.value)}
                  className="gb-input"
                >
                  {BRANCHES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">بداية الوردية</label>
                <input
                  type="time"
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className="gb-input font-mono-num"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">نهاية الوردية</label>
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
                <label className="mb-1 block text-xs font-bold">اسم الكاشير</label>
                <input
                  type="text"
                  value={shiftCashierName}
                  onChange={(e) => setShiftCashierName(e.target.value)}
                  className="gb-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">رصيد البداية (درج)</label>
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
                <span>مبيعات الكاش المحسوبة تلقائياً</span>
                <span className="font-mono-num font-bold">{formatEgp(shiftPreview.cashSales)}</span>
              </div>
              <div className="flex justify-between">
                <span>المبيعات الإلكترونية</span>
                <span className="font-mono-num font-bold">
                  {formatEgp(shiftPreview.electronicSales)}
                </span>
              </div>
              <div className="flex justify-between text-[#9E1C22]">
                <span>مصروفات اليوم المخصومة</span>
                <span className="font-mono-num font-bold">
                  - {formatEgp(shiftPreview.shiftExpenses)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#12100E]/10 pt-2 text-sm font-black">
                <span>المتوقع في الدرج</span>
                <span className="font-mono-num text-[#9C6F14]">
                  {formatEgp(shiftPreview.expectedCash)}
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">المبلغ الفعلي المعدود في الدرج</label>
              <input
                type="number"
                required
                min={0}
                value={shiftActualCash}
                onChange={(e) => setShiftActualCash(e.target.value)}
                placeholder="أدخل المبلغ الفعلي..."
                className="gb-input font-mono-num"
              />
              {shiftActualCash !== '' && (
                <p
                  className={`font-mono-num mt-1 text-xs font-extrabold ${
                    shiftPreview.variance < 0 ? 'text-[#9E1C22]' : 'text-[#1B6B3A]'
                  }`}
                >
                  الفرق: {shiftPreview.variance >= 0 ? '+' : ''}
                  {formatEgp(shiftPreview.variance)}
                </p>
              )}
            </div>

            <input
              type="text"
              value={shiftNotes}
              onChange={(e) => setShiftNotes(e.target.value)}
              placeholder="ملاحظات التقفيل (اختياري)..."
              className="gb-input"
            />

            <button
              type="submit"
              className="w-full rounded-xl bg-[#0D0C0B] py-3 text-xs font-extrabold text-[#D4A43A]"
            >
              حفظ تقفيلة الوردية
            </button>
            {shiftSavedMsg && (
              <p className="text-xs font-bold text-[#1B6B3A]">{shiftSavedMsg}</p>
            )}
          </form>

          <div className="space-y-3 lg:col-span-7">
            <h2 className="text-base font-black text-[#12100E]">سجل التقفيلات السابقة</h2>
            {shifts.length === 0 ? (
              <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-8 text-center text-xs font-bold text-[#12100E]/60">
                لم يتم حفظ تقفيلات ورديات بعد.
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
                    <span className="font-bold text-[#9C6F14]">الكاشير: {sh.cashierName}</span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <span className="text-[#12100E]/55">المتوقع</span>
                      <p className="font-mono-num font-bold">{formatEgp(sh.expectedCash)}</p>
                    </div>
                    <div>
                      <span className="text-[#12100E]/55">الفعلي</span>
                      <p className="font-mono-num font-bold">{formatEgp(sh.actualCash)}</p>
                    </div>
                    <div>
                      <span className="text-[#12100E]/55">الفرق</span>
                      <p
                        className={`font-mono-num font-black ${
                          sh.variance < 0 ? 'text-[#9E1C22]' : 'text-[#1B6B3A]'
                        }`}
                      >
                        {formatEgp(sh.variance)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#12100E]/55">إلكتروني</span>
                      <p className="font-mono-num font-bold">{formatEgp(sh.electronicSales)}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 4. DAILY EXPENSES */}
      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveExpense}
            className="space-y-3.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5"
          >
            <h2 className="text-base font-black text-[#12100E]">
              {editingExpense ? 'تعديل مصروف' : 'إضافة مصروف يومي'}
            </h2>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="اسم المصروف (مثال: توريد دجاج / كهرباء)"
              className="gb-input"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="القيمة بالجنيه"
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
              placeholder="ملاحظات إضافية (اختياري)"
              className="gb-input"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A]"
              >
                <Plus className="h-4 w-4" />
                <span>{editingExpense ? 'حفظ التعديل' : 'إضافة المصروف'}</span>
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
                  إلغاء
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
                      - {formatEgp(exp.amount)}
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
                      aria-label="تعديل"
                    >
                      <Edit3 className="h-4 w-4 text-[#9C6F14]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteExpense(exp.id)}
                      className="rounded-lg p-1.5 hover:bg-[#9E1C22]/10"
                      aria-label="حذف"
                    >
                      <Trash2 className="h-4 w-4 text-[#9E1C22]" />
                    </button>
                  </div>
                </div>
                {exp.editLogs.length > 0 && (
                  <p className="mt-2 border-t border-[#12100E]/8 pt-1.5 text-[11px] text-[#12100E]/55">
                    آخر تعديل بواسطة {exp.editLogs[exp.editLogs.length - 1].editedByName} (من{' '}
                    {formatEgp(exp.editLogs[exp.editLogs.length - 1].previousAmount)} إلى{' '}
                    {formatEgp(exp.editLogs[exp.editLogs.length - 1].newAmount)})
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
            <div>
              <label className="mb-1 block text-xs font-bold">من تاريخ</label>
              <input
                type="date"
                value={reportStart}
                onChange={(e) => setReportStart(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">إلى تاريخ</label>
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
                يوجد {reportData.itemsWithoutCostCount} صنف بدون تكلفة مسجلة — المعروض يوضح صافي المبيعات، ولحساب الربح الحقيقي استكمل تبويب «تكلفة الأصناف».
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">إجمالي الطلبات</p>
              <p className="font-mono-num mt-1 text-2xl font-black">{reportData.totalOrders}</p>
              <p className="text-[11px] text-[#12100E]/60">
                مكتمل: {reportData.deliveredCount} · ملغي: {reportData.cancelledCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">إجمالي المبيعات</p>
              <p className="font-mono-num mt-1 text-2xl font-black text-[#9C6F14]">
                {formatEgp(reportData.grossSales)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">إجمالي المصروفات</p>
              <p className="font-mono-num mt-1 text-2xl font-black text-[#9E1C22]">
                {formatEgp(reportData.totalExpenses)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#0D0C0B] p-4 text-[#FAF6EE]">
              <p className="text-xs font-bold text-[#D4A43A]">
                {reportData.missingCostItems ? 'صافي المبيعات' : 'الربح الحقيقي التقديري'}
              </p>
              <p className="font-mono-num mt-1 text-2xl font-black">
                {formatEgp(
                  reportData.missingCostItems ? reportData.netRevenue : reportData.realProfit
                )}
              </p>
              {!reportData.missingCostItems && (
                <p className="text-[11px] text-[#FAF6EE]/60">
                  تكلفة الخامات: {formatEgp(reportData.totalCogs)}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <h3 className="mb-3 text-sm font-black">تفصيل المصروفات حسب النوع</h3>
              {reportData.expensesByCategory.length === 0 ? (
                <p className="text-xs text-[#12100E]/55">لا توجد مصروفات في هذه الفترة.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {reportData.expensesByCategory.map((c) => (
                    <div key={c.category} className="flex justify-between font-bold">
                      <span>{c.category}</span>
                      <span className="font-mono-num text-[#9E1C22]">{formatEgp(c.total)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <h3 className="mb-3 text-sm font-black">ملخص أسباب الإلغاء</h3>
              {reportData.cancelledOrders.length === 0 ? (
                <p className="text-xs text-[#12100E]/55">لا توجد طلبات ملغاة في هذه الفترة.</p>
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

      {/* 6. ITEM COSTS */}
      {activeTab === 'costs' && (
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
          <h2 className="mb-1 text-base font-black text-[#12100E]">تكلفة الأصناف لحساب الربح الحقيقي</h2>
          <p className="mb-4 text-xs text-[#12100E]/65">
            أدخل تكلفة الخامات لكل صنف ليتم خصمها تلقائياً من المبيعات في تبويب التقارير.
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {menuItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-extrabold text-[#12100E]">{item.name}</p>
                  <p className="font-mono-num text-[11px] font-bold text-[#9C6F14]">
                    سعر البيع: {formatEgp(item.price)}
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
                    placeholder="التكلفة"
                    className="gb-input h-9 min-h-[36px] bg-[#FFFDF9] py-1 text-center font-mono-num text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. TEAM & PERMISSIONS */}
      {activeTab === 'team' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
            <h2 className="text-base font-black text-[#12100E]">الفريق والصلاحيات</h2>
            <p className="mt-1 text-xs text-[#12100E]/65">
              أي مستخدم يسجل دخوله بالبريد يظهر هنا تلقائياً بصلاحية «عميل». يمكنك ترقيته إلى «كاشير» أو «إدارة» أو سحب الصلاحية في أي وقت.
            </p>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#12100E]/45" />
              <input
                type="text"
                value={teamSearch}
                onChange={(e) => setTeamSearch(e.target.value)}
                placeholder="ابحث بالبريد الإلكتروني أو الاسم..."
                className="gb-input pr-9"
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
                            ? `تم تحديث صلاحية ${u.name} إلى ${
                                role === 'admin' ? 'إدارة' : role === 'cashier' ? 'كاشير' : 'عميل'
                              }`
                            : res.error || ''
                        );
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                        u.role === role
                          ? 'bg-[#0D0C0B] text-[#D4A43A]'
                          : 'border border-[#12100E]/15 bg-[#FAF6EE] text-[#12100E]/75 hover:border-[#D4A43A]'
                      }`}
                    >
                      {role === 'admin' ? 'إدارة' : role === 'cashier' ? 'كاشير' : 'عميل'}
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
              إلغاء الطلب {adminCancelOrder.code} (صلاحية الإدارة)
            </h2>
            <textarea
              rows={3}
              value={adminCancelReason}
              onChange={(e) => setAdminCancelReason(e.target.value)}
              placeholder="اكتب سبب الإلغاء (إلزامي)..."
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
                تأكيد الإلغاء
              </button>
              <button
                type="button"
                onClick={() => setAdminCancelOrder(null)}
                className="flex-1 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-2.5 text-xs font-extrabold"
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
