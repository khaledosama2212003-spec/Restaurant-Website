import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Lock,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { formatEgp } from '../data/restaurant';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';
import {
  calcItemTotal,
  computeOrderTotals,
  formatShortTimer,
  getElapsedMinutes,
  nextDailySequence,
} from './posApi';
import {
  PosOrder,
  PosOrderItem,
  PosOrderStatus,
  PosPaymentMethod,
  PosShiftClosing,
  resolvePosPermissions,
  VOID_REASONS,
} from './posTypes';
import PosPrintModal from './PosPrintModal';
import ShiftClosingModal from './ShiftClosingModal';
import { usePosData } from './usePosData';
import { PosEnhancementsBar } from '../suite/PosEnhancementsBar';
import { consumeInventoryForItems, earnLoyaltyPoints, playOrderChime } from '../suite/suiteApi';

interface DeliveryCashierPageProps {
  onNavigate: (page: AppPage) => void;
}

const COLUMNS: { id: PosOrderStatus; label: string; color: string }[] = [
  { id: 'new', label: 'جديد', color: 'border-blue-500 bg-blue-50 text-blue-900' },
  { id: 'preparing', label: 'قيد التحضير', color: 'border-amber-500 bg-amber-50 text-amber-900' },
  { id: 'delivering', label: 'مع الطيار', color: 'border-purple-500 bg-purple-50 text-purple-900' },
  { id: 'delivered', label: 'تم التوصيل', color: 'border-green-600 bg-green-50 text-green-900' },
];

export default function DeliveryCashierPage({ onNavigate }: DeliveryCashierPageProps) {
  const { currentUser, menuItems, restaurantSettings, signOut } = useStore();
  const posPerms = useMemo(() => resolvePosPermissions(currentUser), [currentUser]);
  const isAdmin = currentUser?.role === 'admin' || (currentUser?.role as string) === 'owner';
  const isAuthorized = Boolean(currentUser && (isAdmin || posPerms.canOpenDelivery));

  const {
    state,
    refresh,
    saveOrder,
    recordVoid,
    recordHold,
    recordDiscount,
    closeShift,
  } = usePosData(isAuthorized);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [darkMode, setDarkMode] = useState(() => {
    try { return localStorage.getItem('pos_dark_mode') === '1'; } catch { return false; }
  });
  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      try { localStorage.setItem('pos_dark_mode', next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 10000);
    return () => window.clearInterval(t);
  }, []);
  const [prevCount, setPrevCount] = useState(0);
  useEffect(() => {
    const c = (state.orders || []).filter((o) => o.type === 'delivery' && o.status === 'new').length;
    if (prevCount > 0 && c > prevCount) playOrderChime('new');
    setPrevCount(c);
  }, [state.orders, prevCount]);

  const [search, setSearch] = useState('');
  const [driverFilter, setDriverFilter] = useState('all');
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddr, setCustAddr] = useState('');
  const [zone, setZone] = useState('');
  const [notes, setNotes] = useState('');
  const [payMethod, setPayMethod] = useState<PosPaymentMethod>('cash');
  const [draftItems, setDraftItems] = useState<PosOrderItem[]>([]);
  const [discPercent, setDiscPercent] = useState('');

  const [dispatchOrder, setDispatchOrder] = useState<PosOrder | null>(null);
  const [driverNameInput, setDriverNameInput] = useState('');

  const [deliverOrder, setDeliverOrder] = useState<PosOrder | null>(null);
  const [collectedInput, setCollectedInput] = useState('');

  const [voidOrder, setVoidOrder] = useState<PosOrder | null>(null);
  const [voidReason, setVoidReason] = useState<string>(VOID_REASONS[0]);
  const [voidNote, setVoidNote] = useState('');
  const [managerPass, setManagerPass] = useState('');

  const [discountOrder, setDiscountOrder] = useState<PosOrder | null>(null);
  const [discTypeInput, setDiscTypeInput] = useState<'percent' | 'fixed'>('percent');
  const [discValInput, setDiscValInput] = useState('');
  const [discReasonInput, setDiscReasonInput] = useState('');
  const [discMgrPass, setDiscMgrPass] = useState('');

  const [extraOrder, setExtraOrder] = useState<PosOrder | null>(null);

  const [printOrder, setPrintOrder] = useState<PosOrder | null>(null);
  const [printClosing, setPrintClosing] = useState<PosShiftClosing | null>(null);
  const [closingOpen, setClosingOpen] = useState(false);

  const showToast = (text: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ text, kind });
    window.setTimeout(() => setToast(null), 3500);
  };

  const myLock = currentUser ? state.shiftLocks[currentUser.uid] : undefined;
  const isShiftLocked = Boolean(!isAdmin && myLock?.locked);

  const allowedPayMethods = useMemo(() => {
    const list: { id: PosPaymentMethod; label: string }[] = [];
    if (posPerms.paymentMethods.cash) list.push({ id: 'cash', label: 'كاش' });
    if (posPerms.paymentMethods.visa) list.push({ id: 'visa', label: 'فيزا' });
    if (posPerms.paymentMethods.wallet) list.push({ id: 'wallet', label: 'محفظة' });
    return list;
  }, [posPerms]);

  // Delivery cashier strictly sees ONLY their own orders
  const scopedOrders = useMemo(() => {
    const allDel = state.orders.filter((o) => o.type === 'delivery');
    if (isAdmin) return allDel;
    return allDel.filter((o) => o.cashierUid === currentUser?.uid);
  }, [state.orders, isAdmin, currentUser]);

  const driversList = useMemo(() => {
    const set = new Set<string>();
    scopedOrders.forEach((o) => {
      if (o.driverName) set.add(o.driverName);
    });
    return Array.from(set);
  }, [scopedOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedOrders.filter((o) => {
      if (driverFilter !== 'all' && o.driverName !== driverFilter) return false;
      if (!q) return true;
      return (
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.customerPhone || '').toLowerCase().includes(q) ||
        (o.invoiceNumber || '').toLowerCase().includes(q)
      );
    });
  }, [scopedOrders, search, driverFilter]);

  const todayStats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const todays = scopedOrders.filter((o) => (o.openedAt || '').slice(0, 10) === today && o.status !== 'voided');
    const totalSales = todays.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const totalComm =
      state.settings.deliveryCommissionBase === 'count' && state.settings.deliveryCommissionType === 'fixed'
        ? todays.length * (Number(state.settings.deliveryCommissionValue) || 0)
        : todays.reduce((s, o) => s + (Number(o.commissionAmount) || 0), 0);
    return {
      count: todays.length,
      totalSales,
      totalComm,
      net: Math.max(0, totalSales - totalComm),
    };
  }, [scopedOrders, state.settings]);

  const handleCreateDeliveryOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (draftItems.length === 0) {
      showToast('أضف صنفاً واحداً على الأقل.', 'err');
      return;
    }
    const seq = nextDailySequence(state.orders, 'delivery');
    const discount =
      Number(discPercent) > 0
        ? {
            type: 'percent' as const,
            value: Number(discPercent),
            scope: 'order' as const,
            amount: 0,
            byName: currentUser.name,
          }
        : null;
    const totals = computeOrderTotals(draftItems, discount, 'delivery', state.settings);
    if (discount) discount.amount = totals.discountAmount;

    const newOrder: PosOrder = {
      id: `dord_${Date.now()}`,
      invoiceNumber: `D#${seq}`,
      dailySeq: seq,
      type: 'delivery',
      status: 'new',
      customerName: custName.trim(),
      customerPhone: custPhone.trim(),
      customerAddress: custAddr.trim(),
      deliveryZone: zone.trim(),
      notes: notes.trim(),
      cashierUid: currentUser.uid,
      cashierName: currentUser.name,
      cashierRole: currentUser.role,
      openedAt: new Date().toISOString(),
      items: draftItems,
      discount,
      ...totals,
      splitMode: 'none',
      splitCount: 1,
      paidBills: {},
      payments: [{ method: payMethod, amount: totals.total, paidAt: new Date().toISOString() }],
      transferLogs: [],
    };
    const res = await saveOrder(newOrder, true);
    if (!res.ok) {
      showToast(res.error || 'تعذر حفظ الأوردر.', 'err');
      return;
    }
    setCreateOpen(false);
    setCustName('');
    setCustPhone('');
    setCustAddr('');
    setZone('');
    setNotes('');
    setDraftItems([]);
    setDiscPercent('');
    showToast(`تم إنشاء أوردر دليفري ${newOrder.invoiceNumber}`);
  };

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-6 text-center">
        <Lock className="mx-auto h-10 w-10 text-[#9E1C22]" />
        <h2 className="mt-3 text-lg font-black">كاشير الدليفري</h2>
        <p className="mt-1 text-xs text-[#12100E]/65">هذه الصفحة مخصصة لكاشير الدليفري والإدارة فقط.</p>
        <button type="button" onClick={() => onNavigate('cashier-login')} className="mt-4 rounded-xl bg-[#0D0C0B] px-5 py-2.5 text-xs font-black text-[#D4A43A]">
          تسجيل الدخول
        </button>
      </div>
    );
  }

  return (
    <div dir="rtl" className={`space-y-4 rounded-3xl transition ${darkMode ? 'bg-[#0D0C0B] p-3 text-[#FAF6EE]' : ''}`}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0D0C0B] px-4 py-3 text-[#FAF6EE]">
        <div>
          <h1 className="flex items-center gap-2 text-base font-black text-[#D4A43A]">
            <Truck className="h-4.5 w-4.5" />
            كاشير الدليفري
          </h1>
          <p className="text-[11px] text-white/70">الكاشير: {currentUser?.name}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button type="button" onClick={() => onNavigate('admin')} className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold">لوحة الإدارة</button>
          )}
          {posPerms.canOpenHall && (
            <button type="button" onClick={() => onNavigate('hall-cashier')} className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold">كاشير الصالة</button>
          )}
          <button
            type="button"
            disabled={isShiftLocked}
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#1B6B3A] px-3.5 py-2 text-xs font-black text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> أوردر دليفري جديد
          </button>
          <button type="button" onClick={() => setClosingOpen(true)} className="inline-flex items-center gap-1 rounded-xl bg-[#D4A43A] px-3.5 py-2 text-xs font-black text-[#0D0C0B]">
            <Lock className="h-3.5 w-3.5" /> تقفيلة اليوم
          </button>
          <button type="button" onClick={refresh} className="rounded-xl bg-white/10 p-2"><RefreshCw className="h-4 w-4" /></button>
          <button type="button" onClick={() => { signOut(); onNavigate('cashier-login'); }} className="rounded-xl bg-[#9E1C22]/80 p-2"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>

      <PosEnhancementsBar
        darkMode={darkMode}
        onToggleDark={toggleDarkMode}
        menuItems={menuItems}
        onQuickAddItem={(item) => {
          setCreateOpen(true);
          setDraftItems((prev) => [
            ...prev,
            {
              lineId: `ln_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              productId: item.id,
              name: item.name,
              price: item.price,
              qty: 1,
              extras: [],
              note: '',
              hold: null,
              voided: false,
              billIndex: 1,
              sentToKitchen: true,
            },
          ]);
        }}
        onOpenKds={() => onNavigate('kitchen')}
        scope="delivery"
      />

      {isShiftLocked && (
        <div className="rounded-2xl border border-[#9E1C22]/40 bg-red-50 px-4 py-3 text-xs font-black text-[#9E1C22]">
          تم تقفيل الشيفت الخاص بك. لا يمكنك إنشاء أوردرات جديدة حتى تقوم الإدارة بفتح شيفت جديد.
        </div>
      )}

      {/* Commission Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-3.5 text-[#12100E]">
          <p className="text-[11px] font-bold text-[#12100E]/60">إجمالي أوردراتي اليوم</p>
          <p className="font-mono-num text-xl font-black">{todayStats.count} <span className="text-xs font-bold">أوردر</span></p>
        </div>
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-3.5 text-[#12100E]">
          <p className="text-[11px] font-bold text-[#12100E]/60">إجمالي المبلغ</p>
          <p className="font-mono-num text-xl font-black">{formatEgp(todayStats.totalSales, 'ar')}</p>
        </div>
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
          <p className="text-[11px] font-bold text-amber-900">
            نسبة المطعم ({state.settings.deliveryCommissionType === 'percent' ? `${state.settings.deliveryCommissionValue}%` : `${state.settings.deliveryCommissionValue}ج / أوردر`})
          </p>
          <p className="font-mono-num text-xl font-black text-amber-900">{formatEgp(todayStats.totalComm, 'ar')}</p>
        </div>
        <div className="rounded-2xl border border-green-300 bg-green-50 p-3.5">
          <p className="text-[11px] font-bold text-green-900">الصافي بعد النسبة</p>
          <p className="font-mono-num text-xl font-black text-green-900">{formatEgp(todayStats.net, 'ar')}</p>
        </div>
      </div>

      {/* Search & Driver Filter */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#12100E]/40" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث بالاسم أو الموبايل أو رقم الأوردر..." className="gb-input pr-9" />
        </div>
        <select value={driverFilter} onChange={(e) => setDriverFilter(e.target.value)} className="gb-input !w-auto">
          <option value="all">كل الطيارين</option>
          {driversList.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>

      {toast && (
        <div className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl px-5 py-2.5 text-xs font-black text-white shadow-2xl ${toast.kind === 'err' ? 'bg-[#9E1C22]' : 'bg-[#1B6B3A]'}`}>
          {toast.text}
        </div>
      )}

      {/* 4-Column Kanban Board */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        {COLUMNS.map((col) => {
          const colOrders = filteredOrders.filter((o) => o.status === col.id);
          return (
            <div key={col.id} className="space-y-2.5 rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-3">
              <div className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-black ${col.color}`}>
                <span>{col.label}</span>
                <span className="font-mono-num">{colOrders.length}</span>
              </div>

              <div className="space-y-2.5">
                {colOrders.length === 0 ? (
                  <p className="py-6 text-center text-[11px] text-[#12100E]/45">لا توجد أوردرات</p>
                ) : (
                  colOrders.map((ord) => {
                    const mins = getElapsedMinutes(ord.openedAt, nowMs);
                    const isLate = ord.status !== 'delivered' && mins >= 45;
                    return (
                      <div
                        key={ord.id}
                        className={`space-y-2 rounded-xl border-2 bg-white p-3 text-xs shadow-sm ${
                          isLate ? 'border-red-600 bg-red-50/60' : 'border-[#12100E]/10'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono-num font-black text-[#12100E]">{ord.invoiceNumber}</span>
                          <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-num text-[10px] font-black ${isLate ? 'bg-red-600 text-white' : 'bg-[#FAF6EE]'}`}>
                            <Clock className="h-3 w-3" /> {formatShortTimer(ord.openedAt, nowMs)}
                          </span>
                        </div>
                        {(ord as { kitchenAllReady?: boolean }).kitchenAllReady && ord.status !== 'delivered' && (
                          <p className="inline-flex items-center gap-1 rounded-md bg-[#1B6B3A] px-2 py-0.5 text-[10px] font-black text-white">
                            ✓ جاهز للتسليم
                          </p>
                        )}
                        {isLate && <p className="text-[10px] font-black text-red-700">⚠️ أوردر متأخر ({mins} دقيقة)</p>}
                        <div>
                          <p className="font-black">{ord.customerName}</p>
                          <p dir="ltr" className="font-mono-num text-right text-[11px] text-[#12100E]/70">{ord.customerPhone}</p>
                          <p className="text-[11px] text-[#12100E]/70">{ord.deliveryZone ? `${ord.deliveryZone} — ` : ''}{ord.customerAddress}</p>
                        </div>
                        {ord.driverName && (
                          <p className="rounded bg-purple-50 px-2 py-1 text-[10px] font-bold text-purple-900">
                            الطيار: {ord.driverName} {ord.driverOutAt ? `— خرج ${new Date(ord.driverOutAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}` : ''}
                          </p>
                        )}
                        <div className="rounded-lg bg-[#FAF6EE] p-2 text-[11px]">
                          <div className="space-y-0.5 pb-1 text-[10px] text-[#12100E]/80">
                            {(ord.items || []).filter((i) => !i.voided).map((it) => (
                              <div key={it.lineId} className="flex flex-wrap items-center justify-between gap-1">
                                <span>
                                  {it.qty}× {it.name}
                                  {it.hold?.active && <span className="mr-1 rounded bg-amber-300 px-1 text-[9px] font-black text-[#0D0C0B]">HOLD</span>}
                                </span>
                                {it.extras?.length > 0 && (
                                  <span className="font-bold text-[#9E1C22]">
                                    ({it.extras.map((e) => e.name).join('، ')})
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                          <div className="flex justify-between border-t border-[#12100E]/10 pt-1 font-black">
                            <span>الإجمالي:</span>
                            <span className="font-mono-num">{formatEgp(ord.total, 'ar')}</span>
                          </div>
                          <p className="mt-0.5 font-bold text-amber-900">
                            نسبة المطعم: {formatEgp(ord.commissionAmount, 'ar')} - الصافي: <span className="text-green-800">{formatEgp(ord.netAmount, 'ar')}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {ord.status === 'new' && (
                            <button type="button" onClick={() => saveOrder({ ...ord, status: 'preparing' })} className="flex-1 rounded-lg bg-amber-500 py-1.5 text-[11px] font-black text-[#0D0C0B]">تحضير</button>
                          )}
                          {ord.status === 'preparing' && (
                            <button type="button" onClick={() => { setDispatchOrder(ord); setDriverNameInput(''); }} className="flex-1 rounded-lg bg-purple-600 py-1.5 text-[11px] font-black text-white">خروج مع طيار</button>
                          )}
                          {ord.status === 'delivering' && (
                            <button type="button" onClick={() => { setDeliverOrder(ord); setCollectedInput(String(ord.total)); }} className="flex-1 rounded-lg bg-[#1B6B3A] py-1.5 text-[11px] font-black text-white">تم التوصيل</button>
                          )}
                          <button type="button" onClick={() => setPrintOrder(ord)} className="rounded-lg border px-2 py-1.5" title="طباعة"><Printer className="h-3.5 w-3.5" /></button>
                          {ord.status !== 'delivered' && posPerms.canHold && (
                            <button
                              type="button"
                              onClick={async () => {
                                const firstActive = ord.items.find((i) => !i.voided);
                                const isHeld = Boolean(firstActive?.hold?.active);
                                const nextItems = ord.items.map((it) =>
                                  it.voided
                                    ? it
                                    : {
                                        ...it,
                                        hold: isHeld
                                          ? null
                                          : { active: true, durationMin: 15, until: new Date(Date.now() + 15 * 60000).toISOString(), byName: currentUser?.name || 'كاشير', at: new Date().toISOString() },
                                      }
                                );
                                await recordHold({
                                  orderId: ord.id,
                                  invoiceNumber: ord.invoiceNumber,
                                  tableCode: 'DELIVERY',
                                  itemName: isHeld ? 'فك هولد أوردر دليفري' : 'هولد أوردر دليفري',
                                  durationMin: isHeld ? null : 15,
                                });
                                await saveOrder({ ...ord, items: nextItems });
                                showToast(isHeld ? 'تم فك الهولد وإرسال الأوردر للمطبخ' : 'تم وضع الأوردر هولد (15 دقيقة)');
                              }}
                              className={`rounded-lg px-2 py-1.5 text-[10px] font-black ${
                                ord.items.some((i) => !i.voided && i.hold?.active)
                                  ? 'bg-green-700 text-white'
                                  : 'bg-amber-400 text-[#0D0C0B]'
                              }`}
                            >
                              {ord.items.some((i) => !i.voided && i.hold?.active) ? 'تشغيل' : 'هولد'}
                            </button>
                          )}
                          {ord.status !== 'delivered' && (
                            <button
                              type="button"
                              onClick={() => setExtraOrder(ord)}
                              className="rounded-lg border border-[#D4A43A] bg-[#FAF6EE] px-2 py-1.5 text-[10px] font-black text-[#9C6F14]"
                            >
                              + إكسترا
                            </button>
                          )}
                          {ord.status !== 'delivered' && posPerms.canDiscount && (
                            <button
                              type="button"
                              onClick={() => { setDiscountOrder(ord); setDiscTypeInput('percent'); setDiscValInput(''); setDiscReasonInput(''); setDiscMgrPass(''); }}
                              className="rounded-lg border border-amber-400 bg-amber-50 px-2 py-1.5 text-[10px] font-black text-amber-900"
                            >
                              خصم
                            </button>
                          )}
                          {posPerms.canVoid && ord.status !== 'delivered' && (
                            <button type="button" onClick={() => { setVoidOrder(ord); setVoidReason(VOID_REASONS[0]); setVoidNote(''); setManagerPass(''); }} className="rounded-lg bg-[#9E1C22] px-2 py-1.5 text-[10px] font-black text-white">Void</button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Delivery Order Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm">
          <form onSubmit={handleCreateDeliveryOrder} className="max-h-[92vh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">إنشاء أوردر دليفري جديد</h3>
              <button type="button" onClick={() => setCreateOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input required value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="اسم العميل *" className="gb-input" />
              <input required dir="ltr" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="رقم الموبايل *" className="gb-input text-left" />
              <input required value={custAddr} onChange={(e) => setCustAddr(e.target.value)} placeholder="العنوان التفصيلي *" className="gb-input sm:col-span-2" />
              <input value={zone} onChange={(e) => setZone(e.target.value)} placeholder="المنطقة" className="gb-input" />
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PosPaymentMethod)} className="gb-input">
                {allowedPayMethods.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
              {posPerms.canDiscount && (
                <input type="number" min="0" max={posPerms.maxDiscountPercent} value={discPercent} onChange={(e) => setDiscPercent(e.target.value)} placeholder={`خصم % (أقصى ${posPerms.maxDiscountPercent}%)`} className="gb-input" />
              )}
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات" className="gb-input" />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-black">اختر الأصناف:</p>
              <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                {menuItems.filter((m) => m.isAvailable).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setDraftItems((prev) => {
                        const existing = prev.find((p) => p.productId === m.id);
                        if (existing) return prev.map((p) => (p.productId === m.id ? { ...p, qty: p.qty + 1 } : p));
                        return [...prev, { lineId: `dl_${Date.now()}_${m.id}`, productId: m.id, name: m.name, price: m.price, qty: 1, extras: [], note: '', hold: null, voided: false, billIndex: 1, sentToKitchen: true }];
                      })
                    }
                    className="rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-2 text-right text-[11px] font-bold hover:border-[#D4A43A]"
                  >
                    <p className="truncate">{m.name}</p>
                    <p className="font-mono-num text-[#9C6F14]">{formatEgp(m.price, 'ar')}</p>
                  </button>
                ))}
              </div>
            </div>

            {draftItems.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#12100E]/10 bg-white p-3 text-xs">
                {draftItems.map((di) => (
                  <div key={di.lineId} className="space-y-1 border-b border-dashed border-[#12100E]/10 pb-1.5 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{di.qty}× {di.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-bold">{formatEgp(calcItemTotal(di), 'ar')}</span>
                        <button type="button" onClick={() => setDraftItems((p) => p.filter((x) => x.lineId !== di.lineId))} className="text-[#9E1C22]">×</button>
                      </div>
                    </div>
                    {state.extras.filter((e) => e.active !== false).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {state.extras.filter((e) => e.active !== false).map((ex) => {
                          const has = di.extras.some((x) => x.extraId === ex.id);
                          return (
                            <button
                              key={ex.id}
                              type="button"
                              onClick={() =>
                                setDraftItems((prev) =>
                                  prev.map((row) => {
                                    if (row.lineId !== di.lineId) return row;
                                    return {
                                      ...row,
                                      extras: has
                                        ? row.extras.filter((x) => x.extraId !== ex.id)
                                        : [...row.extras, { extraId: ex.id, name: ex.name, price: ex.price, qty: 1 }],
                                    };
                                  })
                                )
                              }
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                                has ? 'border-[#9E1C22] bg-[#9E1C22] text-white' : 'border-[#12100E]/15 bg-[#FAF6EE] text-[#12100E]'
                              }`}
                            >
                              {ex.name}{ex.price > 0 ? ` +${ex.price}ج` : ''}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button type="submit" className="w-full rounded-xl bg-[#1B6B3A] py-3 text-sm font-black text-white">حفظ أوردر الدليفري</button>
          </form>
        </div>
      )}

      {/* Dispatch Driver Modal */}
      {dispatchOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <h3 className="text-sm font-black">تسليم الأوردر {dispatchOrder.invoiceNumber} للطيار</h3>
            <input value={driverNameInput} onChange={(e) => setDriverNameInput(e.target.value)} placeholder="اسم الطيار *" className="gb-input" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setDispatchOrder(null)} className="flex-1 rounded-xl border py-2 text-xs font-bold">إلغاء</button>
              <button
                type="button"
                onClick={async () => {
                  if (!driverNameInput.trim()) return;
                  await saveOrder({ ...dispatchOrder, status: 'delivering', driverName: driverNameInput.trim(), driverOutAt: new Date().toISOString() });
                  setDispatchOrder(null);
                  showToast('تم تسجيل خروج الأوردر مع الطيار');
                }}
                className="flex-1 rounded-xl bg-purple-600 py-2 text-xs font-black text-white"
              >
                تأكيد الخروج
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deliver / Collect Cash Modal */}
      {deliverOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <h3 className="text-sm font-black">إغلاق الأوردر {deliverOrder.invoiceNumber} — تم التوصيل</h3>
            <label className="block text-xs font-bold">المبلغ النقدي المستلم من الطيار (ج.م)</label>
            <input type="number" step="0.01" value={collectedInput} onChange={(e) => setCollectedInput(e.target.value)} className="gb-input font-mono-num text-lg font-black" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setDeliverOrder(null)} className="flex-1 rounded-xl border py-2 text-xs font-bold">إلغاء</button>
              <button
                type="button"
                onClick={async () => {
                  await saveOrder({ ...deliverOrder, status: 'delivered', deliveredAt: new Date().toISOString(), closedAt: new Date().toISOString(), collectedCash: Number(collectedInput) || 0 });
                  const consumedItems = (deliverOrder.items || [])
                    .filter((i) => !i.voided && i.productId)
                    .map((i) => ({ productId: i.productId, qty: i.qty }));
                  if (consumedItems.length > 0) {
                    void consumeInventoryForItems(consumedItems);
                  }
                  if (deliverOrder.customerPhone) {
                    void earnLoyaltyPoints(
                      deliverOrder.customerPhone,
                      deliverOrder.customerName || '',
                      deliverOrder.total,
                      `فاتورة دليفري ${deliverOrder.invoiceNumber}`
                    );
                  }
                  setDeliverOrder(null);
                  showToast('تم تقفيل الأوردر بنجاح ✓');
                }}
                className="flex-1 rounded-xl bg-[#1B6B3A] py-2 text-xs font-black text-white"
              >
                تأكيد التوصيل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Void Delivery Order Modal */}
      {voidOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <h3 className="text-sm font-black text-[#9E1C22]">إلغاء (فويد) الأوردر {voidOrder.invoiceNumber}</h3>
            <select value={voidReason} onChange={(e) => setVoidReason(e.target.value)} className="gb-input">
              {VOID_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <textarea rows={2} value={voidNote} onChange={(e) => setVoidNote(e.target.value)} placeholder="ملاحظة" className="gb-input" />
            {!isAdmin && <input type="password" value={managerPass} onChange={(e) => setManagerPass(e.target.value)} placeholder="باسورد المدير (إن لزم)" className="gb-input" />}
            <div className="flex gap-2">
              <button type="button" onClick={() => setVoidOrder(null)} className="flex-1 rounded-xl border py-2 text-xs font-bold">إلغاء</button>
              <button
                type="button"
                onClick={async () => {
                  const res = await recordVoid({
                    orderId: voidOrder.id,
                    invoiceNumber: voidOrder.invoiceNumber,
                    tableCode: 'DELIVERY',
                    itemName: 'أوردر دليفري بالكامل',
                    price: voidOrder.total,
                    qty: 1,
                    total: voidOrder.total,
                    reason: voidReason,
                    note: voidNote,
                    managerPassword: managerPass,
                  });
                  if (!res.ok) {
                    showToast(res.error || 'تعذر تنفيذ الفويد.', 'err');
                    return;
                  }
                  await saveOrder({ ...voidOrder, status: 'voided', closedAt: new Date().toISOString() });
                  setVoidOrder(null);
                  showToast('تم إلغاء الأوردر وتسجيله في تقرير الفويد');
                }}
                className="flex-1 rounded-xl bg-[#9E1C22] py-2 text-xs font-black text-white"
              >
                تأكيد
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Extra to Existing Delivery Order Modal */}
      {extraOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">إضافة إكسترا للأوردر {extraOrder.invoiceNumber}</h3>
              <button type="button" onClick={() => setExtraOrder(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {state.extras.filter((e) => e.active !== false).map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={async () => {
                    const nextItems = extraOrder.items.map((it, idx) =>
                      idx === 0
                        ? { ...it, extras: [...(it.extras || []), { extraId: ex.id, name: ex.name, price: ex.price, qty: 1 }] }
                        : it
                    );
                    const totals = computeOrderTotals(nextItems, extraOrder.discount, 'delivery', state.settings);
                    await saveOrder({ ...extraOrder, items: nextItems, ...totals });
                    setExtraOrder(null);
                    showToast(`تمت إضافة "${ex.name}" للأوردر`);
                  }}
                  className="rounded-xl border border-[#D4A43A]/50 bg-[#FAF6EE] p-2.5 text-xs font-black hover:bg-[#D4A43A]"
                >
                  <p>{ex.name}</p>
                  <p className="font-mono-num text-[10px] text-[#9C6F14]">{ex.price > 0 ? `+${formatEgp(ex.price, 'ar')}` : 'مجاني'}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Discount Delivery Order Modal */}
      {discountOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <h3 className="text-sm font-black">خصم على الأوردر {discountOrder.invoiceNumber}</h3>
            <select value={discTypeInput} onChange={(e) => setDiscTypeInput(e.target.value as 'percent' | 'fixed')} className="gb-input">
              <option value="percent">نسبة مئوية %</option>
              <option value="fixed">مبلغ ثابت (ج.م)</option>
            </select>
            <input type="number" min="0" value={discValInput} onChange={(e) => setDiscValInput(e.target.value)} placeholder="القيمة" className="gb-input font-mono-num" />
            <input value={discReasonInput} onChange={(e) => setDiscReasonInput(e.target.value)} placeholder="سبب الخصم" className="gb-input" />
            {!isAdmin && <input type="password" value={discMgrPass} onChange={(e) => setDiscMgrPass(e.target.value)} placeholder="باسورد المدير (إذا زاد عن الحد)" className="gb-input" />}
            <div className="flex gap-2">
              <button type="button" onClick={() => setDiscountOrder(null)} className="flex-1 rounded-xl border py-2 text-xs font-bold">إلغاء</button>
              <button
                type="button"
                onClick={async () => {
                  const val = Number(discValInput) || 0;
                  if (val <= 0 || !currentUser) return;
                  const amount = discTypeInput === 'percent' ? Math.round((discountOrder.subtotal * val) / 100 * 100) / 100 : Math.min(discountOrder.subtotal, val);
                  const pctEq = discountOrder.subtotal > 0 ? Math.round((amount / discountOrder.subtotal) * 1000) / 10 : 0;
                  const res = await recordDiscount({
                    orderId: discountOrder.id,
                    invoiceNumber: discountOrder.invoiceNumber,
                    type: discTypeInput,
                    value: val,
                    percentEquivalent: pctEq,
                    amount,
                    code: '',
                    reason: discReasonInput.trim(),
                    customerName: discountOrder.customerName || '',
                    managerPassword: discMgrPass.trim(),
                  });
                  if (!res.ok) {
                    showToast(res.error || 'تعذر تطبيق الخصم.', 'err');
                    return;
                  }
                  const discount = {
                    type: discTypeInput,
                    value: val,
                    scope: 'order' as const,
                    reason: discReasonInput.trim(),
                    amount,
                    byName: currentUser.name,
                    approvedByManager: isAdmin || Boolean(res.data?.approvedByManager),
                  };
                  const totals = computeOrderTotals(discountOrder.items, discount, 'delivery', state.settings);
                  await saveOrder({ ...discountOrder, discount, ...totals });
                  setDiscountOrder(null);
                  showToast(`تم تطبيق خصم ${formatEgp(amount, 'ar')}`);
                }}
                className="flex-1 rounded-xl bg-[#1B6B3A] py-2 text-xs font-black text-white"
              >
                تطبيق الخصم
              </button>
            </div>
          </div>
        </div>
      )}

      {closingOpen && currentUser && (
        <ShiftClosingModal
          cashierUid={currentUser.uid}
          cashierName={currentUser.name}
          cashierRole={currentUser.role}
          orders={state.orders}
          voidLogs={state.voidLogs}
          holdsCount={state.holdLogs.filter((h) => h.cashierUid === currentUser.uid && (h.heldAt || '').slice(0, 10) === new Date().toISOString().slice(0, 10)).length}
          shiftOpenedAt={myLock?.shiftOpenedAt}
          onClose={() => setClosingOpen(false)}
          onConfirmClose={async (closing) => {
            const res = await closeShift(closing);
            if (res.ok) {
              setClosingOpen(false);
              setPrintClosing(closing);
              showToast('تم تقفيل الشيفت وحفظه');
            }
            return res;
          }}
        />
      )}

      {(printOrder || printClosing) && (
        <PosPrintModal
          order={printOrder}
          closing={printClosing}
          restaurantName={restaurantSettings.heroTitleAr || 'مطعم النمر'}
          logoUrl={restaurantSettings.logoUrl}
          onClose={() => {
            setPrintOrder(null);
            setPrintClosing(null);
          }}
        />
      )}
    </div>
  );
}
