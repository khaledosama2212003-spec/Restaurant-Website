import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Clock,
  DollarSign,
  Download,
  Edit3,
  Trash2,
} from 'lucide-react';
import { formatEgp, PAYMENT_METHOD_LABELS, PAYMENT_METHOD_LABELS_EN } from '../../data/restaurant';
import { useLanguage } from '../../i18n/LanguageContext';
import { useStore } from '../../store/useStore';
import { Expense, PaymentMethod } from '../../types';
import { downloadOrdersReportExcel } from '../../utils/excelExport';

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

interface AdminReportsFinancePanelsProps {
  initialSubTab?: 'analytics' | 'shifts' | 'expenses' | 'costs';
}

export function AdminReportsFinancePanels({ initialSubTab }: AdminReportsFinancePanelsProps) {
  const {
    currentUser,
    branches,
    orders,
    expenses,
    shifts,
    menuItems,
    addExpense,
    editExpense,
    deleteExpense,
    closeShift,
    updateItemCost,
  } = useStore();
  const { lang, t } = useLanguage();

  const [subTab, setSubTab] = useState<'analytics' | 'shifts' | 'expenses' | 'costs'>(initialSubTab || 'analytics');

  // Reports Filters
  const [reportStart, setReportStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [reportEnd, setReportEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethod | 'all'>('all');
  const [chartPeriod, setChartPeriod] = useState<'weekly' | 'monthly'>('weekly');

  // Expenses State
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<Expense['category']>('خامات ومكونات');
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Shifts State
  const [shiftDate, setShiftDate] = useState(new Date().toISOString().slice(0, 10));
  const [shiftBranchId, setShiftBranchId] = useState(branches[0]?.id || 'downtown');
  const [shiftCashierName, setShiftCashierName] = useState('محمود الكاشير');
  const [shiftStart, setShiftStart] = useState('11:00');
  const [shiftEnd, setShiftEnd] = useState('23:59');
  const [shiftOpening, setShiftOpening] = useState('500');
  const [shiftActualCash, setShiftActualCash] = useState('');
  const [shiftNotes, setShiftNotes] = useState('');
  const [shiftSavedMsg, setShiftSavedMsg] = useState('');

  const isAdmin = currentUser?.role === 'admin';

  const analytics = useMemo(() => {
    const filteredOrders = orders.filter((o) => {
      const d = localDateKey(o.createdAt);
      if (d < reportStart || d > reportEnd) return false;
      if (branchFilter !== 'all' && o.branchId !== branchFilter) return false;
      if (paymentFilter !== 'all' && o.paymentMethod !== paymentFilter) return false;
      return true;
    });

    const validOrders = filteredOrders.filter((o) => o.status !== 'cancelled');
    const cancelledOrders = filteredOrders.filter((o) => o.status === 'cancelled');

    const grossSales = validOrders.reduce((s, o) => s + o.total, 0);
    const aov = validOrders.length > 0 ? Math.round(grossSales / validOrders.length) : 0;

    const rangeExpenses = expenses.filter((e) => e.date >= reportStart && e.date <= reportEnd);
    const totalExpenses = rangeExpenses.reduce((s, e) => s + e.amount, 0);

    const costMap = new Map(menuItems.map((m) => [m.id, m.cost]));
    let totalCogs = 0;
    for (const ord of validOrders) {
      for (const it of ord.items) {
        const unitCost = costMap.get(it.productId);
        if (typeof unitCost === 'number') totalCogs += unitCost * it.qty;
      }
    }
    const netProfit = grossSales - totalCogs - totalExpenses;

    // Top 5 Best Selling Items
    const itemStats: Record<string, { name: string; qty: number; revenue: number }> = {};
    for (const ord of validOrders) {
      for (const it of ord.items) {
        if (!itemStats[it.productId]) {
          itemStats[it.productId] = {
            name: lang === 'en' ? it.nameEn || it.name : it.name,
            qty: 0,
            revenue: 0,
          };
        }
        itemStats[it.productId].qty += it.qty;
        itemStats[it.productId].revenue += it.price * it.qty;
      }
    }
    const top5Items = Object.values(itemStats)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    // Best Branch
    const branchSales: Record<string, { name: string; orders: number; total: number }> = {};
    for (const ord of validOrders) {
      const bKey = ord.branchId;
      if (!branchSales[bKey]) {
        branchSales[bKey] = {
          name: lang === 'en' ? ord.branchNameEn || ord.branchName : ord.branchName,
          orders: 0,
          total: 0,
        };
      }
      branchSales[bKey].orders += 1;
      branchSales[bKey].total += ord.total;
    }
    const bestBranch =
      Object.values(branchSales).sort((a, b) => b.total - a.total)[0] || null;

    // Weekly (7 days) or Monthly (4 weeks) Chart Bars
    const chartBars: { label: string; sales: number; expenses: number }[] = [];
    if (chartPeriod === 'weekly') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-EG', { weekday: 'short' });
        const daySales = orders
          .filter(
            (o) =>
              localDateKey(o.createdAt) === key &&
              o.status !== 'cancelled' &&
              (branchFilter === 'all' || o.branchId === branchFilter) &&
              (paymentFilter === 'all' || o.paymentMethod === paymentFilter)
          )
          .reduce((s, o) => s + o.total, 0);
        const dayExp = expenses
          .filter((e) => e.date === key)
          .reduce((s, e) => s + e.amount, 0);
        chartBars.push({ label, sales: daySales, expenses: dayExp });
      }
    } else {
      for (let w = 3; w >= 0; w--) {
        const endD = new Date();
        endD.setDate(endD.getDate() - w * 7);
        const startD = new Date(endD);
        startD.setDate(endD.getDate() - 6);
        const startKey = startD.toISOString().slice(0, 10);
        const endKey = endD.toISOString().slice(0, 10);
        const wSales = orders
          .filter(
            (o) =>
              localDateKey(o.createdAt) >= startKey &&
              localDateKey(o.createdAt) <= endKey &&
              o.status !== 'cancelled' &&
              (branchFilter === 'all' || o.branchId === branchFilter) &&
              (paymentFilter === 'all' || o.paymentMethod === paymentFilter)
          )
          .reduce((s, o) => s + o.total, 0);
        const wExp = expenses
          .filter((e) => e.date >= startKey && e.date <= endKey)
          .reduce((s, e) => s + e.amount, 0);
        chartBars.push({
          label: t(`أسبوع ${4 - w}`, `Week ${4 - w}`),
          sales: wSales,
          expenses: wExp,
        });
      }
    }

    return {
      filteredOrders,
      validCount: validOrders.length,
      cancelledCount: cancelledOrders.length,
      grossSales,
      aov,
      totalExpenses,
      totalCogs,
      netProfit,
      top5Items,
      bestBranch,
      chartBars,
    };
  }, [orders, expenses, menuItems, reportStart, reportEnd, branchFilter, paymentFilter, chartPeriod, lang, t]);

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
    setShiftSavedMsg(t('تم حفظ تقفيلة الوردية بنجاح.', 'Shift closing saved.'));
    window.setTimeout(() => setShiftSavedMsg(''), 3000);
  };

  const maxChartVal = Math.max(
    100,
    ...analytics.chartBars.map((b) => Math.max(b.sales, b.expenses))
  );

  return (
    <div className="space-y-6">
      {/* Finance Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'analytics' as const, label: t('التقارير والتحليلات', 'Reports & Analytics'), icon: BarChart3 },
          ...(isAdmin
            ? [
                { id: 'shifts' as const, label: t('الورديات والتقفيلات', 'Shifts'), icon: Clock },
                { id: 'expenses' as const, label: t('المصروفات اليومية', 'Expenses'), icon: DollarSign },
                { id: 'costs' as const, label: t('تكلفة الأصناف', 'Item Costs'), icon: Edit3 },
              ]
            : []),
        ].map((st) => {
          const Icon = st.icon;
          const active = subTab === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setSubTab(st.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#D4A43A] text-[#0D0C0B]'
                  : 'border border-[#12100E]/12 bg-[#FFFDF9] text-[#12100E]/75'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{st.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. ANALYTICS & EXCEL EXPORT */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          {/* Filters + Excel Export */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="mb-1 block text-[11px] font-bold">{t('من تاريخ', 'From')}</label>
              <input
                type="date"
                value={reportStart}
                onChange={(e) => setReportStart(e.target.value)}
                className="gb-input font-mono-num text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{t('إلى تاريخ', 'To')}</label>
              <input
                type="date"
                value={reportEnd}
                onChange={(e) => setReportEnd(e.target.value)}
                className="gb-input font-mono-num text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{t('الفرع', 'Branch')}</label>
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="gb-input text-xs"
              >
                <option value="all">{t('كل الفروع', 'All Branches')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {lang === 'en' ? b.nameEn || b.name : b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{t('طريقة الدفع', 'Payment')}</label>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as PaymentMethod | 'all')}
                className="gb-input text-xs"
              >
                <option value="all">{t('الكل', 'All')}</option>
                {(['cash', 'vodafone_cash', 'instapay', 'online_card'] as PaymentMethod[]).map((pm) => (
                  <option key={pm} value={pm}>
                    {lang === 'en' ? PAYMENT_METHOD_LABELS_EN[pm] : PAYMENT_METHOD_LABELS[pm]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col justify-end">
              <div className="flex rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] p-1 text-xs font-extrabold">
                <button
                  type="button"
                  onClick={() => setChartPeriod('weekly')}
                  className={`flex-1 rounded-lg py-2 ${
                    chartPeriod === 'weekly' ? 'bg-[#0D0C0B] text-[#D4A43A]' : ''
                  }`}
                >
                  {t('أسبوعي', 'Weekly')}
                </button>
                <button
                  type="button"
                  onClick={() => setChartPeriod('monthly')}
                  className={`flex-1 rounded-lg py-2 ${
                    chartPeriod === 'monthly' ? 'bg-[#0D0C0B] text-[#D4A43A]' : ''
                  }`}
                >
                  {t('شهري', 'Monthly')}
                </button>
              </div>
            </div>
            <div className="flex flex-col justify-end">
              <button
                type="button"
                onClick={() =>
                  downloadOrdersReportExcel(
                    analytics.filteredOrders,
                    lang,
                    `${reportStart}-to-${reportEnd}`
                  )
                }
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1B6B3A] px-4 text-xs font-black text-white"
              >
                <Download className="h-4 w-4" />
                <span>{t('تصدير Excel', 'Export Excel')}</span>
              </button>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">{t('إجمالي المبيعات', 'Total Sales')}</p>
              <p className="font-mono-num mt-1.5 text-2xl font-black text-[#9C6F14]">
                {formatEgp(analytics.grossSales, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">{t('عدد الطلبات', 'Orders Count')}</p>
              <p className="font-mono-num mt-1.5 text-2xl font-black text-[#12100E]">
                {analytics.validCount}
              </p>
              <p className="mt-1 text-[11px] font-bold text-[#9E1C22]">
                {t('ملغي:', 'Cancelled:')} {analytics.cancelledCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-xs font-bold text-[#12100E]/60">
                {t('متوسط قيمة الطلب (AOV)', 'Average Order Value')}
              </p>
              <p className="font-mono-num mt-1.5 text-2xl font-black text-[#12100E]">
                {formatEgp(analytics.aov, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#D4A43A]/45 bg-[#0D0C0B] p-4 text-[#FAF6EE]">
              <p className="text-xs font-bold text-[#D4A43A]">{t('صافي الربح التقديري', 'Net Profit')}</p>
              <p className="font-mono-num mt-1.5 text-2xl font-black">
                {formatEgp(analytics.netProfit, lang)}
              </p>
            </div>
          </div>

          {/* Chart + Top 5 + Best Branch */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
              <h3 className="mb-4 text-sm font-black text-[#12100E]">
                {chartPeriod === 'weekly'
                  ? t('مبيعات ومصروفات الأسبوع', 'Weekly Sales vs Expenses')
                  : t('مبيعات ومصروفات الشهر (٤ أسابيع)', 'Monthly Sales vs Expenses (4 Weeks)')}
              </h3>
              <div
                className={`grid h-52 items-end gap-2 border-b border-[#12100E]/10 pt-4 pb-2 ${
                  chartPeriod === 'weekly' ? 'grid-cols-7' : 'grid-cols-4'
                }`}
              >
                {analytics.chartBars.map((bar, idx) => {
                  const sH = Math.round((bar.sales / maxChartVal) * 140);
                  const eH = Math.round((bar.expenses / maxChartVal) * 140);
                  return (
                    <div key={idx} className="flex flex-col items-center gap-2">
                      <div className="flex h-36 items-end gap-1.5">
                        <div
                          title={`${t('مبيعات', 'Sales')}: ${formatEgp(bar.sales, lang)}`}
                          style={{ height: `${Math.max(4, sH)}px` }}
                          className="w-4 rounded-t bg-[#D4A43A]"
                        />
                        <div
                          title={`${t('مصروفات', 'Expenses')}: ${formatEgp(bar.expenses, lang)}`}
                          style={{ height: `${Math.max(4, eH)}px` }}
                          className="w-4 rounded-t bg-[#0D0C0B]"
                        />
                      </div>
                      <span className="text-[11px] font-bold text-[#12100E]/70">{bar.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4 lg:col-span-6">
              {/* Best Branch */}
              <div className="rounded-2xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-4">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#9C6F14]">
                  <Award className="h-4 w-4" />
                  <span>{t('أفضل فرع مبيعاً', 'Best Performing Branch')}</span>
                </p>
                {analytics.bestBranch ? (
                  <div className="mt-2 flex items-center justify-between">
                    <div>
                      <p className="text-base font-black text-[#12100E]">{analytics.bestBranch.name}</p>
                      <p className="text-xs text-[#12100E]/65">
                        {analytics.bestBranch.orders} {t('طلب مكتمل/نشط', 'orders')}
                      </p>
                    </div>
                    <p className="font-mono-num text-lg font-black text-[#9C6F14]">
                      {formatEgp(analytics.bestBranch.total, lang)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#12100E]/55">{t('لا توجد بيانات كافية.', 'No data yet.')}</p>
                )}
              </div>

              {/* Top 5 Items */}
              <div className="space-y-2.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
                <h3 className="text-sm font-black text-[#12100E]">
                  {t('أعلى ٥ أصناف مبيعاً', 'Top 5 Best Selling Items')}
                </h3>
                {analytics.top5Items.length === 0 ? (
                  <p className="text-xs text-[#12100E]/55">{t('لا توجد مبيعات في هذه الفترة.', 'No sales in range.')}</p>
                ) : (
                  analytics.top5Items.map((it, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-xl bg-[#FAF6EE] px-3 py-2 text-xs"
                    >
                      <span className="font-extrabold text-[#12100E]">
                        <span className="font-mono-num text-[#9C6F14]">#{idx + 1}</span> {it.name}
                      </span>
                      <span className="font-mono-num font-black text-[#12100E]">
                        {it.qty}× · {formatEgp(it.revenue, lang)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. SHIFTS */}
      {subTab === 'shifts' && isAdmin && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCloseShiftSubmit}
            className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5"
          >
            <h2 className="text-base font-black text-[#12100E]">
              {t('تقفيل وردية جديدة', 'New Shift Closing')}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={shiftDate}
                onChange={(e) => setShiftDate(e.target.value)}
                className="gb-input font-mono-num"
              />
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
              <input
                type="time"
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
                className="gb-input font-mono-num"
              />
              <input
                type="time"
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
                className="gb-input font-mono-num"
              />
              <input
                type="text"
                value={shiftCashierName}
                onChange={(e) => setShiftCashierName(e.target.value)}
                placeholder={t('اسم الكاشير', 'Cashier')}
                className="gb-input"
              />
              <input
                type="number"
                min={0}
                value={shiftOpening}
                onChange={(e) => setShiftOpening(e.target.value)}
                placeholder={t('رصيد البداية', 'Opening')}
                className="gb-input font-mono-num"
              />
            </div>

            <div className="space-y-1 rounded-xl bg-[#FAF6EE] p-3 text-xs">
              <div className="flex justify-between">
                <span>{t('كاش متوقع بالدرج:', 'Expected Cash:')}</span>
                <strong className="font-mono-num text-[#9C6F14]">
                  {formatEgp(shiftPreview.expectedCash, lang)}
                </strong>
              </div>
            </div>

            <input
              type="number"
              required
              min={0}
              value={shiftActualCash}
              onChange={(e) => setShiftActualCash(e.target.value)}
              placeholder={t('المبلغ الفعلي في الدرج *', 'Actual Counted Cash *')}
              className="gb-input font-mono-num"
            />
            <input
              type="text"
              value={shiftNotes}
              onChange={(e) => setShiftNotes(e.target.value)}
              placeholder={t('ملاحظات التقفيل', 'Notes')}
              className="gb-input"
            />
            {shiftSavedMsg && <p className="text-xs font-bold text-[#1B6B3A]">{shiftSavedMsg}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A]"
            >
              {t('اعتماد وحفظ الوردية', 'Save Shift Closing')}
            </button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            <h3 className="text-base font-black text-[#12100E]">
              {t('سجل الورديات السابقة', 'Shift History')} ({shifts.length})
            </h3>
            {shifts.map((sh) => (
              <div
                key={sh.id}
                className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 text-xs"
              >
                <div className="flex items-center justify-between font-black">
                  <span>
                    {sh.branchName} · {sh.date} ({sh.startTime}-{sh.endTime})
                  </span>
                  <span className={sh.variance < 0 ? 'text-[#9E1C22]' : 'text-[#1B6B3A]'}>
                    {t('الفرق:', 'Diff:')} {formatEgp(sh.variance, lang)}
                  </span>
                </div>
                <p className="mt-1 text-[#12100E]/65">
                  {sh.cashierName} · {t('الفعلي:', 'Actual:')} {formatEgp(sh.actualCash, lang)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. EXPENSES */}
      {subTab === 'expenses' && isAdmin && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveExpense}
            className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-4"
          >
            <h2 className="text-base font-black text-[#12100E]">
              {editingExpense ? t('تعديل مصروف', 'Edit Expense') : t('إضافة مصروف يومي', 'Add Expense')}
            </h2>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder={t('بند المصروف *', 'Expense Title *')}
              className="gb-input"
            />
            <input
              type="number"
              required
              min={1}
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder={t('المبلغ (ج.م) *', 'Amount *')}
              className="gb-input font-mono-num"
            />
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as Expense['category'])}
              className="gb-input"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="gb-input font-mono-num"
            />
            <input
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder={t('ملاحظات', 'Notes')}
              className="gb-input"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A]"
            >
              {editingExpense ? t('حفظ التعديل', 'Update Expense') : t('إضافة المصروف', 'Add Expense')}
            </button>
          </form>

          <div className="space-y-2.5 lg:col-span-8">
            <h3 className="text-base font-black text-[#12100E]">
              {t('سجل المصروفات', 'Expenses Log')} ({expenses.length})
            </h3>
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 text-xs"
              >
                <div>
                  <p className="font-black text-[#12100E]">{exp.title}</p>
                  <p className="text-[#12100E]/60">
                    {exp.category} · {exp.date}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-black text-[#9E1C22]">
                    {formatEgp(exp.amount, lang)}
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
                    className="rounded-lg border border-[#12100E]/12 p-1.5"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-[#9C6F14]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteExpense(exp.id)}
                    className="rounded-lg border border-[#12100E]/12 p-1.5"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#9E1C22]" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. ITEM COSTS */}
      {subTab === 'costs' && isAdmin && (
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
          <div className="mb-4 flex items-center gap-2 text-xs font-bold text-[#9C6F14]">
            <AlertCircle className="h-4 w-4" />
            <span>
              {t(
                'أدخل تكلفة كل صنف لحساب صافي الربح الفعلي بدقة في التقارير.',
                'Enter item cost to compute accurate net profit in reports.'
              )}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {menuItems.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-black text-[#12100E]">
                    {lang === 'en' ? m.nameEn || m.name : m.name}
                  </p>
                  <p className="font-mono-num text-[#9C6F14]">
                    {t('سعر البيع:', 'Sale:')} {formatEgp(m.price, lang)}
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  value={m.cost ?? ''}
                  onChange={(e) =>
                    updateItemCost(m.id, e.target.value === '' ? undefined : Number(e.target.value))
                  }
                  placeholder={t('التكلفة', 'Cost')}
                  className="gb-input font-mono-num !w-28 !min-h-[38px] text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
