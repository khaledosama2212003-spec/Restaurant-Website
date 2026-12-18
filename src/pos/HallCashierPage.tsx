import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Clock,
  CreditCard,
  Lock,
  LogOut,
  PauseCircle,
  Percent,
  PlayCircle,
  Plus,
  Printer,
  RefreshCw,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatEgp } from '../data/restaurant';
import { useStore } from '../store/useStore';
import { AppPage, MenuItem } from '../types';
import {
  calcItemTotal,
  computeOrderTotals,
  formatElapsedHms,
  getElapsedMinutes,
  nextDailySequence,
} from './posApi';
import {
  PosExtra,
  PosOrder,
  PosOrderItem,
  PosPaymentMethod,
  PosPaymentRecord,
  PosSelectedExtra,
  PosShiftClosing,
  PosTable,
  resolvePosPermissions,
  VOID_REASONS,
} from './posTypes';
import PosPrintModal from './PosPrintModal';
import ShiftClosingModal from './ShiftClosingModal';
import { usePosData } from './usePosData';
import { PosEnhancementsBar } from '../suite/PosEnhancementsBar';
import { consumeInventoryForItems, earnLoyaltyPoints } from '../suite/suiteApi';

interface HallCashierPageProps {
  onNavigate: (page: AppPage) => void;
}

const AREA_LABELS: Record<string, string> = {
  all: 'الكل',
  indoor: 'داخلي',
  terrace: 'تراس',
  vip: 'VIP',
};

export default function HallCashierPage({ onNavigate }: HallCashierPageProps) {
  const { currentUser, menuItems, categories, restaurantSettings, signOut } = useStore();
  const posPerms = useMemo(() => resolvePosPermissions(currentUser), [currentUser]);
  const isAdmin = currentUser?.role === 'admin' || (currentUser?.role as string) === 'owner';
  const isAuthorized = Boolean(currentUser && (isAdmin || posPerms.canOpenHall));

  const {
    state,
    loading,
    refresh,
    saveTable,
    saveOrder,
    recordVoid,
    recordHold,
    recordDiscount,
    recordTransfer,
    closeShift,
  } = usePosData(isAuthorized);

  // Live 1-second timer tick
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
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const [areaFilter, setAreaFilter] = useState<'all' | 'indoor' | 'terrace' | 'vip'>('all');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategory, setMenuCategory] = useState<string>('all');
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  // Modals
  const [openTableModal, setOpenTableModal] = useState<PosTable | null>(null);
  const [guestsInput, setGuestsInput] = useState('2');
  const [custNameInput, setCustNameInput] = useState('');
  const [custPhoneInput, setCustPhoneInput] = useState('');

  const [extraItemModal, setExtraItemModal] = useState<MenuItem | null>(null);
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  const [itemNoteInput, setItemNoteInput] = useState('');

  const [holdModalLineId, setHoldModalLineId] = useState<string | null>(null);
  const [voidModal, setVoidModal] = useState<{ lineId?: string; wholeOrder?: boolean } | null>(null);
  const [voidReason, setVoidReason] = useState<string>(VOID_REASONS[0]);
  const [voidNote, setVoidNote] = useState('');
  const [managerPassInput, setManagerPassInput] = useState('');

  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [discType, setDiscType] = useState<'percent' | 'fixed'>('percent');
  const [discValue, setDiscValue] = useState('');
  const [discCode, setDiscCode] = useState('');
  const [discReason, setDiscReason] = useState('');
  const [discManagerPass, setDiscManagerPass] = useState('');

  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payBillIndex, setPayBillIndex] = useState<number | null>(null);

  // Payment fields
  const allowedPayMethods = useMemo(() => {
    const pm = posPerms.paymentMethods;
    const list: { id: PosPaymentMethod; label: string }[] = [];
    if (pm.cash) list.push({ id: 'cash', label: 'كاش' });
    if (pm.visa) list.push({ id: 'visa', label: 'فيزا' });
    if (pm.wallet) list.push({ id: 'wallet', label: 'محفظة' });
    if (pm.credit) list.push({ id: 'credit', label: 'آجل' });
    return list;
  }, [posPerms]);

  const [payMethod, setPayMethod] = useState<PosPaymentMethod>(allowedPayMethods[0]?.id || 'cash');
  const [cashReceived, setCashReceived] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  const [cardAuth, setCardAuth] = useState('');
  const [cardType, setCardType] = useState<'visa' | 'master' | 'meeza'>('visa');
  const [walletProvider, setWalletProvider] = useState<'vodafone_cash' | 'instapay' | 'orange_cash'>('vodafone_cash');
  const [walletPhone, setWalletPhone] = useState('');
  const [creditCustomer, setCreditCustomer] = useState('');
  const [creditDueDate, setCreditDueDate] = useState('');
  const [mixedPayments, setMixedPayments] = useState<PosPaymentRecord[]>([]);
  const [mixedAmountInput, setMixedAmountInput] = useState('');

  const [printOrder, setPrintOrder] = useState<PosOrder | null>(null);
  const [printClosing, setPrintClosing] = useState<PosShiftClosing | null>(null);
  const [closingModalOpen, setClosingModalOpen] = useState(false);

  const showToast = (text: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ text, kind });
    window.setTimeout(() => setToast(null), 3500);
  };

  const myLock = currentUser ? state.shiftLocks[currentUser.uid] : undefined;
  const isShiftLocked = Boolean(!isAdmin && myLock?.locked);

  // Hall cashier strictly sees ONLY their own orders; admin sees all
  const hallOrders = useMemo(
    () =>
      state.orders.filter(
        (o) => o.type === 'hall' && (isAdmin || o.cashierUid === currentUser?.uid)
      ),
    [state.orders, isAdmin, currentUser]
  );
  const activeOrder = useMemo(
    () => hallOrders.find((o) => o.id === activeOrderId) || null,
    [hallOrders, activeOrderId]
  );

  const filteredTables = useMemo(() => {
    if (areaFilter === 'all') return state.tables;
    return state.tables.filter((t) => t.area === areaFilter);
  }, [state.tables, areaFilter]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menuItems.filter((it) => {
      if (!it.isAvailable) return false;
      if (menuCategory !== 'all' && it.category !== menuCategory) return false;
      if (!q) return true;
      return it.name.toLowerCase().includes(q) || (it.nameEn || '').toLowerCase().includes(q);
    });
  }, [menuItems, menuCategory, menuSearch]);

  const getOrderForTable = (tbl: PosTable): PosOrder | null => {
    if (tbl.activeOrderId) {
      const found = hallOrders.find((o) => o.id === tbl.activeOrderId && o.status === 'open');
      if (found) return found;
    }
    return hallOrders.find((o) => o.tableId === tbl.id && o.status === 'open') || null;
  };

  const handleTableClick = (tbl: PosTable) => {
    if (tbl.status === 'cleaning') return;
    const existing = getOrderForTable(tbl);
    if (existing) {
      setActiveOrderId(existing.id);
      return;
    }
    if (tbl.status === 'occupied' && !isAdmin) {
      showToast('هذه الطاولة مفتوحة بواسطة كاشير آخر.', 'err');
      return;
    }
    if (isShiftLocked) {
      showToast('تم تقفيل الشيفت الخاص بك. انتظر فتح شيفت جديد من الإدارة.', 'err');
      return;
    }
    setOpenTableModal(tbl);
    setGuestsInput(String(tbl.seats || 2));
    setCustNameInput('');
    setCustPhoneInput('');
  };

  const handleCreateTableOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openTableModal || !currentUser) return;
    const seq = nextDailySequence(state.orders, 'hall');
    const nowIso = new Date().toISOString();
    const orderId = `hord_${Date.now()}`;
    const newOrder: PosOrder = {
      id: orderId,
      invoiceNumber: `#${seq}`,
      dailySeq: seq,
      type: 'hall',
      status: 'open',
      tableId: openTableModal.id,
      tableCode: openTableModal.code,
      tableName: openTableModal.name,
      guestsCount: Math.max(1, Number(guestsInput) || 1),
      customerName: custNameInput.trim(),
      customerPhone: custPhoneInput.trim(),
      cashierUid: currentUser.uid,
      cashierName: currentUser.name,
      cashierRole: currentUser.role,
      openedAt: nowIso,
      items: [],
      discount: null,
      servicePercent: state.settings.servicePercent,
      taxPercent: state.settings.taxPercent,
      subtotal: 0,
      discountAmount: 0,
      serviceAmount: 0,
      taxAmount: 0,
      total: 0,
      commissionAmount: 0,
      netAmount: 0,
      splitMode: 'none',
      splitCount: 1,
      paidBills: {},
      payments: [],
      transferLogs: [],
    };
    const res = await saveOrder(newOrder, true);
    if (!res.ok) {
      showToast(res.error || 'تعذر فتح الطاولة.', 'err');
      return;
    }
    await saveTable({
      ...openTableModal,
      status: 'occupied',
      activeOrderId: orderId,
    });
    setOpenTableModal(null);
    setActiveOrderId(orderId);
    showToast(`تم فتح الطاولة ${openTableModal.code} — فاتورة ${newOrder.invoiceNumber}`);
  };

  const persistUpdatedOrder = async (order: PosOrder, items: PosOrderItem[], discount = order.discount) => {
    const totals = computeOrderTotals(items, discount, 'hall', state.settings);
    const updated: PosOrder = { ...order, items, discount, ...totals };
    await saveOrder(updated);
    return updated;
  };

  const applicableExtras = useMemo(() => {
    if (!extraItemModal) return [] as PosExtra[];
    return state.extras.filter(
      (ex) =>
        ex.active &&
        (ex.appliesTo === 'all' ||
          ex.appliesTo === extraItemModal.id ||
          ex.appliesTo === extraItemModal.category)
    );
  }, [extraItemModal, state.extras]);

  const handleConfirmAddItem = async () => {
    if (!activeOrder || !extraItemModal) return;
    const missingRequired = applicableExtras.find((e) => e.required && !(selectedExtras[e.id] > 0));
    if (missingRequired) {
      showToast(`الإضافة "${missingRequired.name}" إجبارية لهذا الصنف.`, 'err');
      return;
    }
    const extrasList: PosSelectedExtra[] = applicableExtras
      .filter((e) => (selectedExtras[e.id] || 0) > 0)
      .map((e) => ({
        extraId: e.id,
        name: e.name,
        price: e.price,
        qty: selectedExtras[e.id],
      }));

    const newLine: PosOrderItem = {
      lineId: `ln_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      productId: extraItemModal.id,
      name: extraItemModal.name,
      price: extraItemModal.price,
      qty: 1,
      extras: extrasList,
      note: itemNoteInput.trim(),
      hold: null,
      voided: false,
      billIndex: 1,
      sentToKitchen: true,
    };
    await persistUpdatedOrder(activeOrder, [...activeOrder.items, newLine]);
    setExtraItemModal(null);
    setSelectedExtras({});
    setItemNoteInput('');
  };

  const handleQuickAddItem = (item: MenuItem) => {
    const hasExtras = state.extras.some(
      (ex) =>
        ex.active &&
        (ex.appliesTo === 'all' || ex.appliesTo === item.id || ex.appliesTo === item.category)
    );
    if (hasExtras) {
      setExtraItemModal(item);
      setSelectedExtras({});
      setItemNoteInput('');
    } else {
      if (!activeOrder) return;
      const newLine: PosOrderItem = {
        lineId: `ln_${Date.now()}`,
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
      };
      void persistUpdatedOrder(activeOrder, [...activeOrder.items, newLine]);
    }
  };

  const handleApplyHold = async (lineId: string, durationMin: number | null) => {
    if (!activeOrder || !currentUser) return;
    const item = activeOrder.items.find((i) => i.lineId === lineId);
    if (!item) return;
    const res = await recordHold({
      action: 'hold',
      orderId: activeOrder.id,
      invoiceNumber: activeOrder.invoiceNumber,
      tableCode: activeOrder.tableCode || '',
      itemName: item.name,
      durationMin,
    });
    const until = durationMin ? new Date(Date.now() + durationMin * 60000).toISOString() : null;
    const nextItems = activeOrder.items.map((i) =>
      i.lineId === lineId
        ? {
            ...i,
            sentToKitchen: false,
            hold: {
              active: true,
              durationMin,
              until,
              byName: currentUser.name,
              at: new Date().toISOString(),
              logId: res.data?.id,
            },
          }
        : i
    );
    await persistUpdatedOrder(activeOrder, nextItems);
    setHoldModalLineId(null);
    showToast(`تم عمل Hold على ${item.name}`);
  };

  const handleReleaseHold = async (lineId: string) => {
    if (!activeOrder) return;
    const item = activeOrder.items.find((i) => i.lineId === lineId);
    if (!item) return;
    if (item.hold?.logId) {
      await recordHold({ action: 'release', id: item.hold.logId });
    }
    const nextItems = activeOrder.items.map((i) =>
      i.lineId === lineId ? { ...i, hold: null, sentToKitchen: true } : i
    );
    await persistUpdatedOrder(activeOrder, nextItems);
    showToast('تم إرسال الصنف المؤجل للمطبخ ✓');
  };

  const handleConfirmVoid = async () => {
    if (!activeOrder || !voidModal || !currentUser) return;
    const targetItems = voidModal.wholeOrder
      ? activeOrder.items.filter((i) => !i.voided)
      : activeOrder.items.filter((i) => i.lineId === voidModal.lineId && !i.voided);

    if (targetItems.length === 0) {
      setVoidModal(null);
      return;
    }

    const totalVoidAmount = targetItems.reduce((s, i) => s + calcItemTotal(i), 0);
    const limit = state.settings.managerOverrideLimit || 200;
    if (totalVoidAmount >= limit && !isAdmin && !managerPassInput.trim()) {
      showToast(`الفويد بقيمة ${limit}ج أو أكثر يتطلب باسورد المدير.`, 'err');
      return;
    }

    for (const it of targetItems) {
      const res = await recordVoid({
        orderId: activeOrder.id,
        invoiceNumber: activeOrder.invoiceNumber,
        tableCode: activeOrder.tableCode || '',
        itemName: it.name,
        price: it.price,
        qty: it.qty,
        total: calcItemTotal(it),
        reason: voidReason,
        note: voidNote.trim(),
        managerPassword: managerPassInput.trim(),
      });
      if (!res.ok) {
        showToast(res.error || 'تعذر تنفيذ الفويد.', 'err');
        return;
      }
    }

    const nextItems = activeOrder.items.map((it) => {
      if (voidModal.wholeOrder || it.lineId === voidModal.lineId) {
        return {
          ...it,
          voided: true,
          voidReason,
          voidNote: voidNote.trim(),
          voidByName: currentUser.name,
          voidAt: new Date().toISOString(),
          voidApprovedByManager: isAdmin || Boolean(managerPassInput.trim()),
        };
      }
      return it;
    });
    const updated = await persistUpdatedOrder(activeOrder, nextItems);
    if (voidModal.wholeOrder) {
      await saveOrder({ ...updated, status: 'voided', closedAt: new Date().toISOString() });
      const tbl = state.tables.find((t) => t.id === activeOrder.tableId);
      if (tbl) {
        await saveTable({
          ...tbl,
          status: 'cleaning',
          activeOrderId: '',
          cleaningUntil: new Date(Date.now() + 5 * 60000).toISOString(),
        });
      }
      setActiveOrderId(null);
    }
    setVoidModal(null);
    setVoidNote('');
    setManagerPassInput('');
    showToast('تم تسجيل الفويد في قاعدة البيانات للمراجعة');
  };

  const handleApplyDiscount = async () => {
    if (!activeOrder || !currentUser) return;
    let type = discType;
    let val = Number(discValue) || 0;
    let code = discCode.trim().toUpperCase();

    if (code) {
      const promo = (state.settings.promoCodes || []).find((p) => p.code.toUpperCase() === code);
      if (!promo) {
        showToast('كود الخصم غير صالح.', 'err');
        return;
      }
      type = promo.type;
      val = promo.value;
    }

    if (val <= 0) {
      showToast('أدخل قيمة خصم صحيحة.', 'err');
      return;
    }

    const subtotal = activeOrder.items.filter((i) => !i.voided).reduce((s, i) => s + calcItemTotal(i), 0);
    const amount = type === 'percent' ? Math.round((subtotal * val) / 100 * 100) / 100 : Math.min(subtotal, val);
    const pctEq = type === 'percent' ? val : subtotal > 0 ? (amount / subtotal) * 100 : 0;
    const maxAllowed = posPerms.maxDiscountPercent || state.settings.maxCashierDiscountPercent || 10;

    if (pctEq > maxAllowed && !isAdmin && !discManagerPass.trim()) {
      showToast(`الخصم أكثر من ${maxAllowed}% يتطلب باسورد المدير.`, 'err');
      return;
    }

    const res = await recordDiscount({
      orderId: activeOrder.id,
      invoiceNumber: activeOrder.invoiceNumber,
      type,
      value: val,
      percentEquivalent: pctEq,
      amount,
      code,
      reason: discReason.trim(),
      customerName: activeOrder.customerName || '',
      managerPassword: discManagerPass.trim(),
    });
    if (!res.ok) {
      showToast(res.error || 'تعذر تطبيق الخصم.', 'err');
      return;
    }

    await persistUpdatedOrder(activeOrder, activeOrder.items, {
      type,
      value: val,
      scope: 'order',
      code,
      reason: discReason.trim(),
      amount,
      byName: currentUser.name,
      approvedByManager: isAdmin || Boolean(res.data?.approvedByManager),
    });
    setDiscountModalOpen(false);
    setDiscValue('');
    setDiscCode('');
    setDiscReason('');
    setDiscManagerPass('');
    showToast(`تم تطبيق خصم ${formatEgp(amount, 'ar')}`);
  };

  const handleTransferToTable = async (destTable: PosTable) => {
    if (!activeOrder || !currentUser) return;
    const oldTable = state.tables.find((t) => t.id === activeOrder.tableId);
    const timeLabel = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    const logLine = `تم النقل من ${activeOrder.tableCode || ''} إلى ${destTable.code} بواسطة ${currentUser.name} - الساعة ${timeLabel}`;

    await recordTransfer({
      orderId: activeOrder.id,
      invoiceNumber: activeOrder.invoiceNumber,
      fromTable: activeOrder.tableCode || '',
      toTable: destTable.code,
    });

    await saveOrder({
      ...activeOrder,
      tableId: destTable.id,
      tableCode: destTable.code,
      tableName: destTable.name,
      transferLogs: [...(activeOrder.transferLogs || []), logLine],
    });

    await saveTable({
      ...destTable,
      status: 'occupied',
      activeOrderId: activeOrder.id,
    });
    if (oldTable) {
      await saveTable({
        ...oldTable,
        status: 'cleaning',
        activeOrderId: '',
        cleaningUntil: new Date(Date.now() + 5 * 60000).toISOString(),
      });
    }
    setTransferModalOpen(false);
    showToast(logLine);
  };

  const getBillDueAmount = (order: PosOrder, billIdx: number | null): number => {
    if (order.splitMode === 'none' || billIdx === null) return order.total;
    if (order.splitMode === 'equal') {
      return Math.round((order.total / Math.max(1, order.splitCount)) * 100) / 100;
    }
    const items = order.items.filter((i) => !i.voided && (i.billIndex || 1) === billIdx);
    const t = computeOrderTotals(items, null, 'hall', state.settings);
    return t.total;
  };

  const handleOpenPayModal = (billIdx: number | null = null) => {
    if (!activeOrder) return;
    if (allowedPayMethods.length === 0) {
      showToast('لا توجد طرق دفع مفعلة لحسابك.', 'err');
      return;
    }
    setPayBillIndex(billIdx);
    setPayMethod(allowedPayMethods[0].id);
    setCashReceived(String(getBillDueAmount(activeOrder, billIdx)));
    setMixedPayments([]);
    setMixedAmountInput('');
    setPayModalOpen(true);
  };

  const handleConfirmPayment = async () => {
    if (!activeOrder) return;
    const due = getBillDueAmount(activeOrder, payBillIndex);
    let finalPayments: PosPaymentRecord[] = [];

    if (mixedPayments.length > 0) {
      const sumMixed = mixedPayments.reduce((s, p) => s + p.amount, 0);
      if (sumMixed + 0.01 < due) {
        showToast('مجموع الدفع المختلط أقل من الإجمالي المطلوب.', 'err');
        return;
      }
      finalPayments = mixedPayments;
    } else if (payMethod === 'cash') {
      const rec = Number(cashReceived) || 0;
      if (rec + 0.01 < due) {
        showToast('المبلغ ناقص! يجب إدخال مبلغ يساوي أو يزيد عن الإجمالي.', 'err');
        return;
      }
      finalPayments = [
        {
          method: 'cash',
          amount: due,
          receivedAmount: rec,
          changeAmount: Math.max(0, Math.round((rec - due) * 100) / 100),
          paidAt: new Date().toISOString(),
          billIndex: payBillIndex ?? undefined,
        },
      ];
    } else if (payMethod === 'visa') {
      finalPayments = [
        {
          method: 'visa',
          amount: due,
          cardLast4: cardLast4.trim(),
          cardAuthCode: cardAuth.trim(),
          cardType,
          paidAt: new Date().toISOString(),
          billIndex: payBillIndex ?? undefined,
        },
      ];
    } else if (payMethod === 'wallet') {
      finalPayments = [
        {
          method: 'wallet',
          amount: due,
          walletProvider,
          walletPhone: walletPhone.trim(),
          paidAt: new Date().toISOString(),
          billIndex: payBillIndex ?? undefined,
        },
      ];
    } else if (payMethod === 'credit') {
      if (!creditCustomer.trim()) {
        showToast('اختر أو اكتب اسم عميل الآجل.', 'err');
        return;
      }
      finalPayments = [
        {
          method: 'credit',
          amount: due,
          creditCustomerName: creditCustomer.trim(),
          creditDueDate,
          paidAt: new Date().toISOString(),
          billIndex: payBillIndex ?? undefined,
        },
      ];
    }

    const nextPayments = [...(activeOrder.payments || []), ...finalPayments];
    const nextPaidBills = { ...(activeOrder.paidBills || {}) };

    let allPaid = true;
    if (activeOrder.splitMode !== 'none' && payBillIndex !== null) {
      nextPaidBills[payBillIndex] = finalPayments;
      for (let b = 1; b <= activeOrder.splitCount; b += 1) {
        if (!nextPaidBills[b] || nextPaidBills[b].length === 0) {
          allPaid = false;
          break;
        }
      }
    }

    const updatedOrder: PosOrder = {
      ...activeOrder,
      payments: nextPayments,
      paidBills: nextPaidBills,
      status: allPaid ? 'closed' : 'open',
      closedAt: allPaid ? new Date().toISOString() : undefined,
    };

    await saveOrder(updatedOrder);
    setPayModalOpen(false);
    setPrintOrder(updatedOrder);

    if (allPaid) {
      const consumedItems = activeOrder.items
        .filter((i) => !i.voided && i.productId)
        .map((i) => ({ productId: i.productId, qty: i.qty }));
      if (consumedItems.length > 0) {
        void consumeInventoryForItems(consumedItems);
      }
      if (activeOrder.customerPhone) {
        void earnLoyaltyPoints(
          activeOrder.customerPhone,
          activeOrder.customerName || '',
          updatedOrder.total,
          `فاتورة صالة ${updatedOrder.invoiceNumber}`
        );
      }
      const tbl = state.tables.find((t) => t.id === activeOrder.tableId);
      if (tbl) {
        await saveTable({
          ...tbl,
          status: 'available',
          activeOrderId: '',
          cleaningUntil: '',
        });
      }
      setActiveOrderId(null);
      showToast(`تم تحصيل الفاتورة ${updatedOrder.invoiceNumber} وإغلاق الطاولة ✓`);
    } else {
      showToast(`تم تحصيل فاتورة العميل رقم ${payBillIndex} ✓ — الطاولة ما زالت مفتوحة لباقي العملاء.`);
    }
  };

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-6 text-center">
        <Lock className="mx-auto h-10 w-10 text-[#9E1C22]" />
        <h2 className="mt-3 text-lg font-black">كاشير الصالة</h2>
        <p className="mt-1 text-xs text-[#12100E]/65">هذه الصفحة مخصصة لكاشير الصالة والإدارة فقط.</p>
        <button
          type="button"
          onClick={() => onNavigate('cashier-login')}
          className="mt-4 rounded-xl bg-[#0D0C0B] px-5 py-2.5 text-xs font-black text-[#D4A43A]"
        >
          تسجيل الدخول
        </button>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className={`space-y-4 rounded-3xl transition ${
        darkMode ? 'bg-[#0D0C0B] p-3 text-[#FAF6EE]' : ''
      }`}
    >
      {/* Top POS Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0D0C0B] px-4 py-3 text-[#FAF6EE]">
        <div>
          <h1 className="flex items-center gap-2 text-base font-black text-[#D4A43A]">
            <Sparkles className="h-4.5 w-4.5" />
            <span>كاشير الصالة</span>
            {activeOrder && <span className="rounded bg-[#D4A43A] px-2 py-0.5 text-xs text-[#0D0C0B]">{activeOrder.tableCode} — {activeOrder.invoiceNumber}</span>}
          </h1>
          <p className="text-[11px] text-white/70">
            الكاشير: {currentUser?.name} | {new Date(nowMs).toLocaleTimeString('ar-EG')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20"
            >
              لوحة الإدارة
            </button>
          )}
          {posPerms.canOpenDelivery && (
            <button
              type="button"
              onClick={() => onNavigate('delivery-cashier')}
              className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20"
            >
              كاشير الدليفري
            </button>
          )}
          <button
            type="button"
            onClick={() => setClosingModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-3.5 py-2 text-xs font-black text-[#0D0C0B]"
          >
            <Lock className="h-3.5 w-3.5" />
            تقفيلة اليوم
          </button>
          <button
            type="button"
            onClick={refresh}
            className="rounded-xl bg-white/10 p-2 hover:bg-white/20"
            title="تحديث"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => { signOut(); onNavigate('cashier-login'); }}
            className="rounded-xl bg-[#9E1C22]/80 p-2 hover:bg-[#9E1C22]"
            title="خروج"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      <PosEnhancementsBar
        darkMode={darkMode}
        onToggleDark={toggleDarkMode}
        menuItems={menuItems}
        onQuickAddItem={handleQuickAddItem}
        onOpenKds={() => onNavigate('kitchen')}
        scope="hall"
        currentSubtotal={activeOrder?.subtotal || 0}
        currentInvoiceNumber={activeOrder?.invoiceNumber || ''}
        currentOrderId={activeOrder?.id || ''}
        onApplyDiscount={(amount, label) => {
          if (!activeOrder) { showToast('افتح طاولة أولاً لتطبيق الخصم', 'err'); return; }
          const pct = activeOrder.subtotal > 0 ? Math.round((amount / activeOrder.subtotal) * 1000) / 10 : 0;
          void recordDiscount({
            orderId: activeOrder.id,
            invoiceNumber: activeOrder.invoiceNumber,
            type: 'fixed',
            value: amount,
            percentEquivalent: pct,
            amount,
            code: label,
            reason: label,
            customerName: activeOrder.customerName || '',
          }).then(() => {
            void persistUpdatedOrder(activeOrder, activeOrder.items, {
              type: 'fixed',
              value: amount,
              scope: 'order',
              code: label,
              reason: label,
              amount,
              byName: currentUser?.name || 'كاشير',
            });
          });
          showToast(`تم تطبيق خصم ${label}: ${amount}ج`);
        }}
      />

      {isShiftLocked && (
        <div className="rounded-2xl border border-[#9E1C22]/40 bg-red-50 px-4 py-3 text-xs font-black text-[#9E1C22]">
          تم تقفيل الشيفت الخاص بك. لا يمكنك فتح أوردرات جديدة حتى تقوم الإدارة بفتح شيفت جديد.
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl px-5 py-2.5 text-xs font-black text-white shadow-2xl ${toast.kind === 'err' ? 'bg-[#9E1C22]' : 'bg-[#1B6B3A]'}`}>
          {toast.text}
        </div>
      )}

      {/* VIEW 1: Floor Map (when no table order selected) */}
      {!activeOrder ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-3">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'indoor', 'terrace', 'vip'] as const).map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() => setAreaFilter(ar)}
                  className={`rounded-xl px-4 py-2 text-xs font-black ${
                    areaFilter === ar ? 'bg-[#0D0C0B] text-[#D4A43A]' : 'bg-[#FAF6EE] text-[#12100E]'
                  }`}
                >
                  {AREA_LABELS[ar]}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1"><i className="h-3 w-3 rounded bg-green-600" /> متاحة</span>
              <span className="inline-flex items-center gap-1"><i className="h-3 w-3 rounded bg-red-600" /> مشغولة</span>
              <span className="inline-flex items-center gap-1"><i className="h-3 w-3 rounded bg-amber-500" /> محجوزة</span>
              <span className="inline-flex items-center gap-1"><i className="h-3 w-3 rounded bg-neutral-500" /> تحت التنظيف</span>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm font-bold">جاري تحميل الطاولات...</div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {filteredTables.map((tbl) => {
                const ord = getOrderForTable(tbl);
                const isOccupied = Boolean(ord) || tbl.status === 'occupied';
                const elapsedMin = ord ? getElapsedMinutes(ord.openedAt, nowMs) : 0;
                const timerColor =
                  elapsedMin >= 60 ? 'bg-red-700 text-white' : elapsedMin >= 30 ? 'bg-amber-400 text-[#0D0C0B]' : 'bg-black/25 text-white';

                const cardClass = isOccupied
                  ? 'border-red-500 bg-red-600 text-white hover:bg-red-700'
                  : tbl.status === 'reserved'
                  ? 'border-amber-500 bg-amber-400 text-[#0D0C0B]'
                  : tbl.status === 'cleaning'
                  ? 'border-neutral-400 bg-neutral-500 text-white'
                  : 'border-green-600 bg-green-600 text-white hover:bg-green-700';

                return (
                  <div
                    key={tbl.id}
                    onClick={() => handleTableClick(tbl)}
                    className={`flex min-h-[140px] cursor-pointer flex-col justify-between rounded-2xl border-2 p-3.5 shadow-sm transition active:scale-[0.98] ${cardClass}`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-mono-num text-xl font-black leading-none">{tbl.code}</p>
                        <p className="mt-0.5 text-[11px] font-bold opacity-90">{tbl.name}</p>
                      </div>
                      <span className="inline-flex items-center gap-0.5 rounded-lg bg-black/20 px-1.5 py-0.5 text-[10px] font-bold">
                        <Users className="h-3 w-3" /> {ord?.guestsCount || tbl.seats}
                      </span>
                    </div>

                    {isOccupied && ord ? (
                      <div className="space-y-1">
                        <div className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono-num text-[11px] font-black ${timerColor}`}>
                          <Clock className="h-3 w-3" />
                          {formatElapsedHms(ord.openedAt, nowMs)}
                        </div>
                        {(ord as { kitchenAllReady?: boolean }).kitchenAllReady && (
                          <p className="inline-flex items-center gap-1 rounded-md bg-[#1B6B3A] px-2 py-0.5 text-[10px] font-black text-white shadow-sm">
                            ✓ جاهز للتسليم
                          </p>
                        )}
                        {elapsedMin >= 60 && <p className="text-[10px] font-black">⚠️ طاولة متأخرة!</p>}
                        {elapsedMin >= 30 && elapsedMin < 60 && <p className="text-[10px] font-bold">⏰ قربت تكمل ساعة</p>}
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span>{ord.items.filter((i) => !i.voided).length} صنف</span>
                          <span className="font-mono-num font-black">{formatEgp(ord.total, 'ar')}</span>
                        </div>
                        <p className="truncate text-[10px] opacity-85">كاشير: {ord.cashierName}</p>
                      </div>
                    ) : tbl.status === 'cleaning' ? (
                      <div className="space-y-1.5">
                        <p className="text-xs font-black">تحت التنظيف</p>
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await saveTable({ ...tbl, status: 'available', cleaningUntil: '', activeOrderId: '' });
                            showToast(`الطاولة ${tbl.code} جاهزة الآن`);
                          }}
                          className="w-full rounded-lg bg-white py-1.5 text-xs font-black text-[#12100E]"
                        >
                          جاهز ✓
                        </button>
                      </div>
                    ) : isOccupied && !ord ? (
                      <div className="space-y-1 text-[11px] font-black">
                        <p>مشغولة (كاشير آخر)</p>
                        <p className="text-[10px] opacity-80">غير متاحة للعرض</p>
                      </div>
                    ) : tbl.status === 'reserved' ? (
                      <div className="text-[11px] font-bold">
                        <p>محجوزة</p>
                        {tbl.reservedBy && <p className="truncate">{tbl.reservedBy}</p>}
                        {tbl.reservedAt && <p className="font-mono-num">{tbl.reservedAt}</p>}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-xs font-black">
                        <span>متاحة</span>
                        <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">+ فتح</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* VIEW 2: Active Table Order Builder */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Menu Picker */}
          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-3">
              <button
                type="button"
                onClick={() => setActiveOrderId(null)}
                className="rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-black text-[#D4A43A]"
              >
                ← خريطة الطاولات
              </button>
              <div className="relative flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#12100E]/40" />
                <input
                  type="text"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="ابحث عن صنف..."
                  className="gb-input pr-9"
                />
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setMenuCategory('all')}
                className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-black ${
                  menuCategory === 'all' ? 'bg-[#D4A43A] text-[#0D0C0B]' : 'border border-[#12100E]/10 bg-white'
                }`}
              >
                الكل
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setMenuCategory(cat.id)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-black ${
                    menuCategory === cat.id ? 'bg-[#D4A43A] text-[#0D0C0B]' : 'border border-[#12100E]/10 bg-white'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {filteredMenu.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleQuickAddItem(item)}
                  className="flex flex-col justify-between rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-3 text-right shadow-sm transition hover:border-[#D4A43A] active:scale-[0.98]"
                >
                  <p className="text-xs font-black text-[#12100E] line-clamp-2">{item.name}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="font-mono-num text-xs font-black text-[#9C6F14]">{formatEgp(item.price, 'ar')}</span>
                    <span className="rounded-lg bg-[#0D0C0B] p-1 text-[#D4A43A]"><Plus className="h-3.5 w-3.5" /></span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Order Cart Panel */}
          <div className="flex flex-col rounded-2xl border border-[#12100E]/15 bg-[#FFFDF9] shadow-lg lg:col-span-5">
            <div className="border-b border-[#12100E]/10 bg-[#0D0C0B] p-3.5 text-[#FAF6EE] rounded-t-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-black text-[#D4A43A]">
                    {activeOrder.tableCode} — فاتورة {activeOrder.invoiceNumber}
                  </p>
                  <p className="text-[11px] text-white/70">
                    {activeOrder.customerName || 'عميل صالة'} | {activeOrder.guestsCount || 1} أفراد
                  </p>
                </div>
                <div className={`rounded-xl px-2.5 py-1 font-mono-num text-xs font-black ${
                  getElapsedMinutes(activeOrder.openedAt, nowMs) >= 60
                    ? 'bg-red-600 text-white'
                    : getElapsedMinutes(activeOrder.openedAt, nowMs) >= 30
                    ? 'bg-amber-400 text-[#0D0C0B]'
                    : 'bg-green-600 text-white'
                }`}>
                  {formatElapsedHms(activeOrder.openedAt, nowMs)}
                </div>
              </div>
              {activeOrder.transferLogs && activeOrder.transferLogs.length > 0 && (
                <p className="mt-1.5 text-[10px] text-amber-300">{activeOrder.transferLogs[activeOrder.transferLogs.length - 1]}</p>
              )}
            </div>

            {/* Order Items List */}
            <div className="max-h-[380px] flex-1 space-y-2 overflow-y-auto p-3">
              {activeOrder.items.length === 0 ? (
                <p className="py-8 text-center text-xs font-bold text-[#12100E]/45">اضغط على أي صنف من القائمة لإضافته</p>
              ) : (
                activeOrder.items.map((it) => (
                  <div
                    key={it.lineId}
                    className={`rounded-xl border p-2.5 text-xs ${
                      it.voided
                        ? 'border-neutral-200 bg-neutral-100 line-through opacity-60'
                        : it.hold?.active
                        ? 'border-amber-400 bg-amber-50'
                        : 'border-[#12100E]/10 bg-[#FAF6EE]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-black text-[#12100E]">
                          {it.name}
                          {it.hold?.active && (
                            <span className="mr-1.5 inline-block rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-[#0D0C0B]">
                              HOLD - متأخر {it.hold.durationMin ? `(${it.hold.durationMin}د)` : ''}
                            </span>
                          )}
                          {it.voided && (
                            <span className="mr-1.5 inline-block rounded bg-[#9E1C22] px-1.5 py-0.5 text-[10px] font-black text-white no-underline">
                              VOID - {it.voidReason}
                            </span>
                          )}
                        </p>
                        {it.extras && it.extras.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-[#12100E]/65">
                            اكسترا: {it.extras.map((e) => `${e.name}${e.price > 0 ? ` +${e.price}ج` : ''}${e.qty > 1 ? ` ×${e.qty}` : ''}`).join(' - ')}
                          </p>
                        )}
                        {it.note && <p className="text-[11px] text-[#9C6F14]">ملاحظة: {it.note}</p>}
                        {activeOrder.splitMode === 'by_items' && (
                          <div className="mt-1 flex items-center gap-1">
                            <span className="text-[10px] font-bold">فاتورة عميل #{it.billIndex || 1}</span>
                            {Array.from({ length: activeOrder.splitCount }, (_, k) => k + 1).map((b) => (
                              <button
                                key={b}
                                type="button"
                                onClick={() =>
                                  persistUpdatedOrder(
                                    activeOrder,
                                    activeOrder.items.map((x) => (x.lineId === it.lineId ? { ...x, billIndex: b } : x))
                                  )
                                }
                                className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                                  (it.billIndex || 1) === b ? 'bg-[#0D0C0B] text-[#D4A43A]' : 'bg-white border'
                                }`}
                              >
                                {b}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <span className="font-mono-num font-black">{formatEgp(calcItemTotal(it), 'ar')}</span>
                    </div>

                    {!it.voided && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#12100E]/10 pt-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              persistUpdatedOrder(
                                activeOrder,
                                activeOrder.items.map((x) => (x.lineId === it.lineId ? { ...x, qty: Math.max(1, x.qty - 1) } : x))
                              )
                            }
                            className="h-7 w-7 rounded-lg border bg-white font-black"
                          >
                            -
                          </button>
                          <span className="font-mono-num w-6 text-center font-black">{it.qty}</span>
                          <button
                            type="button"
                            onClick={() =>
                              persistUpdatedOrder(
                                activeOrder,
                                activeOrder.items.map((x) => (x.lineId === it.lineId ? { ...x, qty: x.qty + 1 } : x))
                              )
                            }
                            className="h-7 w-7 rounded-lg border bg-white font-black"
                          >
                            +
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          {posPerms.canHold && (
                            it.hold?.active ? (
                              <button
                                type="button"
                                onClick={() => handleReleaseHold(it.lineId)}
                                className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2 py-1 text-[10px] font-black text-white"
                              >
                                <PlayCircle className="h-3 w-3" /> فك الهولد
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setHoldModalLineId(it.lineId)}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2 py-1 text-[10px] font-black text-[#0D0C0B]"
                              >
                                <PauseCircle className="h-3 w-3" /> Hold
                              </button>
                            )
                          )}
                          {posPerms.canVoid && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidModal({ lineId: it.lineId });
                                setVoidReason(VOID_REASONS[0]);
                                setVoidNote('');
                                setManagerPassInput('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#9E1C22] px-2 py-1 text-[10px] font-black text-white"
                            >
                              <Trash2 className="h-3 w-3" /> Void
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Totals & Actions */}
            <div className="space-y-2 border-t border-[#12100E]/10 bg-[#FAF6EE] p-3.5 rounded-b-2xl text-xs">
              <div className="flex justify-between"><span>المجموع الفرعي</span><span className="font-mono-num font-bold">{formatEgp(activeOrder.subtotal, 'ar')}</span></div>
              {activeOrder.discountAmount > 0 && (
                <div className="flex justify-between font-bold text-amber-800">
                  <span>خصم ({activeOrder.discount?.byName})</span>
                  <span className="font-mono-num">-{formatEgp(activeOrder.discountAmount, 'ar')}</span>
                </div>
              )}
              <div className="flex justify-between"><span>الخدمة ({activeOrder.servicePercent}%)</span><span className="font-mono-num">{formatEgp(activeOrder.serviceAmount, 'ar')}</span></div>
              <div className="flex justify-between"><span>الضريبة ({activeOrder.taxPercent}%)</span><span className="font-mono-num">{formatEgp(activeOrder.taxAmount, 'ar')}</span></div>
              <div className="flex justify-between border-t border-[#12100E]/15 pt-1.5 text-base font-black">
                <span>الإجمالي النهائي</span>
                <span className="font-mono-num text-[#1B6B3A]">{formatEgp(activeOrder.total, 'ar')}</span>
              </div>

              {/* Split Bills Quick Pay */}
              {activeOrder.splitMode !== 'none' && (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  {Array.from({ length: activeOrder.splitCount }, (_, k) => k + 1).map((b) => {
                    const paid = Boolean(activeOrder.paidBills?.[b]?.length);
                    return (
                      <button
                        key={b}
                        type="button"
                        disabled={paid}
                        onClick={() => handleOpenPayModal(b)}
                        className={`rounded-xl px-2 py-2 text-[11px] font-black ${
                          paid ? 'bg-green-100 text-green-800' : 'bg-[#0D0C0B] text-[#D4A43A]'
                        }`}
                      >
                        {paid ? `فاتورة ${activeOrder.invoiceNumber}-${b} ✓` : `دفع ${activeOrder.invoiceNumber}-${b} (${formatEgp(getBillDueAmount(activeOrder, b), 'ar')})`}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Action Buttons (hidden if user lacks permission!) */}
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
                {posPerms.canDiscount && (
                  <button type="button" onClick={() => setDiscountModalOpen(true)} className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-400 bg-amber-50 py-2 font-black text-amber-900">
                    <Percent className="h-3.5 w-3.5" /> خصم
                  </button>
                )}
                {posPerms.canSplit && (
                  <button type="button" onClick={() => setSplitModalOpen(true)} className="inline-flex items-center justify-center gap-1 rounded-xl border border-blue-300 bg-blue-50 py-2 font-black text-blue-900">
                    <Scissors className="h-3.5 w-3.5" /> تقسيم
                  </button>
                )}
                {posPerms.canTransfer && (
                  <button type="button" onClick={() => setTransferModalOpen(true)} className="inline-flex items-center justify-center gap-1 rounded-xl border border-purple-300 bg-purple-50 py-2 font-black text-purple-900">
                    <ArrowLeftRight className="h-3.5 w-3.5" /> نقل طاولة
                  </button>
                )}
                {posPerms.canVoid && (
                  <button
                    type="button"
                    onClick={() => {
                      setVoidModal({ wholeOrder: true });
                      setVoidReason(VOID_REASONS[0]);
                      setVoidNote('');
                      setManagerPassInput('');
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-300 bg-red-50 py-2 font-black text-[#9E1C22]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> إلغاء الأوردر
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPrintOrder(activeOrder)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#12100E]/20 bg-white py-2 font-black"
                >
                  <Printer className="h-3.5 w-3.5" /> طباعة
                </button>
              </div>

              {activeOrder.splitMode === 'none' && (
                <button
                  type="button"
                  disabled={activeOrder.items.filter((i) => !i.voided).length === 0}
                  onClick={() => handleOpenPayModal(null)}
                  className="w-full rounded-xl bg-[#1B6B3A] py-3 text-sm font-black text-white shadow disabled:opacity-50"
                >
                  تحصيل ودفع ({formatEgp(activeOrder.total, 'ar')})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Open New Table */}
      {openTableModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onSubmit={handleCreateTableOrder} className="w-full max-w-sm space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <h3 className="text-base font-black">فتح طاولة {openTableModal.code} ({openTableModal.name})</h3>
            <div>
              <label className="mb-1 block text-xs font-bold">عدد الأفراد *</label>
              <input type="number" min="1" value={guestsInput} onChange={(e) => setGuestsInput(e.target.value)} className="gb-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">اسم العميل (اختياري)</label>
              <input type="text" value={custNameInput} onChange={(e) => setCustNameInput(e.target.value)} className="gb-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">رقم الموبايل (اختياري)</label>
              <input type="tel" dir="ltr" value={custPhoneInput} onChange={(e) => setCustPhoneInput(e.target.value)} className="gb-input text-left" />
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setOpenTableModal(null)} className="flex-1 rounded-xl border py-2.5 text-xs font-bold">إلغاء</button>
              <button type="submit" className="flex-1 rounded-xl bg-[#1B6B3A] py-2.5 text-xs font-black text-white">فتح الطاولة</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Extras Picker */}
      {extraItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">إضافات: {extraItemModal.name}</h3>
              <button type="button" onClick={() => setExtraItemModal(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="max-h-60 space-y-2 overflow-y-auto">
              {applicableExtras.map((ex) => {
                const qty = selectedExtras[ex.id] || 0;
                return (
                  <div key={ex.id} className={`flex items-center justify-between rounded-xl border p-2.5 text-xs ${qty > 0 ? 'border-[#D4A43A] bg-amber-50' : 'border-[#12100E]/10'}`}>
                    <div>
                      <p className="font-black">
                        {ex.name} {ex.required && <span className="text-[#9E1C22]">*</span>}
                      </p>
                      <p className="text-[11px] text-[#9C6F14]">{ex.price > 0 ? `+${formatEgp(ex.price, 'ar')}` : 'مجاني'}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => setSelectedExtras((p) => ({ ...p, [ex.id]: Math.max(0, (p[ex.id] || 0) - 1) }))} className="h-7 w-7 rounded-lg border bg-white font-black">-</button>
                      <span className="font-mono-num w-5 text-center font-black">{qty}</span>
                      <button type="button" onClick={() => setSelectedExtras((p) => ({ ...p, [ex.id]: (p[ex.id] || 0) + 1 }))} className="h-7 w-7 rounded-lg bg-[#0D0C0B] font-black text-[#D4A43A]">+</button>
                    </div>
                  </div>
                );
              })}
            </div>
            <input type="text" value={itemNoteInput} onChange={(e) => setItemNoteInput(e.target.value)} placeholder="ملاحظة خاصة (مثلا: من غير سكر)" className="gb-input" />
            <button type="button" onClick={handleConfirmAddItem} className="w-full rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-black text-[#D4A43A]">
              إضافة للأوردر
            </button>
          </div>
        </div>
      )}

      {/* MODAL: Hold Duration */}
      {holdModalLineId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xs space-y-3 rounded-2xl bg-[#FFFDF9] p-5 text-center shadow-2xl">
            <h3 className="text-sm font-black">تحديد مدة الـ HOLD</h3>
            <div className="grid grid-cols-2 gap-2">
              {[10, 15, 30, null].map((dur, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleApplyHold(holdModalLineId, dur)}
                  className="rounded-xl bg-amber-400 py-3 text-xs font-black text-[#0D0C0B]"
                >
                  {dur ? `${dur} دقيقة` : 'حتى أفكه يدوياً'}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setHoldModalLineId(null)} className="w-full rounded-xl border py-2 text-xs font-bold">إلغاء</button>
          </div>
        </div>
      )}

      {/* MODAL: Void */}
      {voidModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <h3 className="text-sm font-black text-[#9E1C22]">
              {voidModal.wholeOrder ? 'فويد / إلغاء الأوردر بالكامل' : 'فويد الصنف'}
            </h3>
            <div>
              <label className="mb-1 block text-xs font-bold">سبب الفويد *</label>
              <select value={voidReason} onChange={(e) => setVoidReason(e.target.value)} className="gb-input">
                {VOID_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">تفاصيل إضافية</label>
              <textarea rows={2} value={voidNote} onChange={(e) => setVoidNote(e.target.value)} className="gb-input" />
            </div>
            {!isAdmin && (
              <div>
                <label className="mb-1 block text-xs font-bold">باسورد المدير (إلزامي لو المبلغ ≥ {state.settings.managerOverrideLimit}ج)</label>
                <input type="password" value={managerPassInput} onChange={(e) => setManagerPassInput(e.target.value)} className="gb-input" />
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setVoidModal(null)} className="flex-1 rounded-xl border py-2 text-xs font-bold">إلغاء</button>
              <button type="button" onClick={handleConfirmVoid} className="flex-1 rounded-xl bg-[#9E1C22] py-2 text-xs font-black text-white">تأكيد الفويد</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Discount */}
      {discountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <h3 className="text-sm font-black">تطبيق خصم</h3>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setDiscType('percent')} className={`rounded-xl py-2 text-xs font-black ${discType === 'percent' ? 'bg-[#0D0C0B] text-[#D4A43A]' : 'border'}`}>نسبة %</button>
              <button type="button" onClick={() => setDiscType('fixed')} className={`rounded-xl py-2 text-xs font-black ${discType === 'fixed' ? 'bg-[#0D0C0B] text-[#D4A43A]' : 'border'}`}>مبلغ ثابت (ج.م)</button>
            </div>
            <input type="number" min="0" value={discValue} onChange={(e) => setDiscValue(e.target.value)} placeholder={discType === 'percent' ? 'مثال: 10' : 'مثال: 50'} className="gb-input" />
            <input type="text" value={discCode} onChange={(e) => setDiscCode(e.target.value)} placeholder="أو أدخل كود الخصم" className="gb-input" />
            <input type="text" value={discReason} onChange={(e) => setDiscReason(e.target.value)} placeholder="سبب الخصم" className="gb-input" />
            {!isAdmin && (
              <input type="password" value={discManagerPass} onChange={(e) => setDiscManagerPass(e.target.value)} placeholder={`باسورد المدير (مطلوب لو > ${posPerms.maxDiscountPercent}%)`} className="gb-input" />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setDiscountModalOpen(false)} className="flex-1 rounded-xl border py-2 text-xs font-bold">إلغاء</button>
              <button type="button" onClick={handleApplyDiscount} className="flex-1 rounded-xl bg-[#0D0C0B] py-2 text-xs font-black text-[#D4A43A]">تطبيق الخصم</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Split Bill */}
      {splitModalOpen && activeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <h3 className="text-sm font-black">تقسيم الطاولة</h3>
            <p className="text-xs text-[#12100E]/65">اختر طريقة التقسيم وعدد الفواتير:</p>
            {[2, 3, 4].map((cnt) => (
              <div key={cnt} className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await saveOrder({ ...activeOrder, splitMode: 'equal', splitCount: cnt });
                    setSplitModalOpen(false);
                    showToast(`تم تقسيم الفاتورة بالتساوي على ${cnt} عملاء`);
                  }}
                  className="rounded-xl bg-blue-600 py-2.5 text-xs font-black text-white"
                >
                  متساوي ({cnt})
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await saveOrder({ ...activeOrder, splitMode: 'by_items', splitCount: cnt });
                    setSplitModalOpen(false);
                    showToast(`تم تفعيل تقسيم الأصناف على ${cnt} عملاء`);
                  }}
                  className="rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-black text-[#D4A43A]"
                >
                  بالأصناف ({cnt})
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={async () => {
                await saveOrder({ ...activeOrder, splitMode: 'none', splitCount: 1 });
                setSplitModalOpen(false);
              }}
              className="w-full rounded-xl border py-2 text-xs font-bold"
            >
              إلغاء التقسيم
            </button>
          </div>
        </div>
      )}

      {/* MODAL: Transfer Table */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md space-y-3 rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <h3 className="text-sm font-black">نقل الطلب إلى طاولة متاحة</h3>
            <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto">
              {state.tables
                .filter((t) => t.status === 'available' && !getOrderForTable(t))
                .map((tbl) => (
                  <button
                    key={tbl.id}
                    type="button"
                    onClick={() => handleTransferToTable(tbl)}
                    className="rounded-xl border border-green-500 bg-green-50 p-3 text-center text-xs font-black text-green-900 hover:bg-green-600 hover:text-white"
                  >
                    <p>{tbl.code}</p>
                    <p className="text-[10px] font-bold">{tbl.name}</p>
                  </button>
                ))}
            </div>
            <button type="button" onClick={() => setTransferModalOpen(false)} className="w-full rounded-xl border py-2 text-xs font-bold">إلغاء</button>
          </div>
        </div>
      )}

      {/* MODAL: Detailed Payment */}
      {payModalOpen && activeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-[#FFFDF9] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">تحصيل الفاتورة {payBillIndex ? `${activeOrder.invoiceNumber}-${payBillIndex}` : activeOrder.invoiceNumber}</h3>
              <button type="button" onClick={() => setPayModalOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="rounded-xl bg-[#0D0C0B] p-3 text-center text-[#D4A43A]">
              <p className="text-xs">المطلوب سداده</p>
              <p className="font-mono-num text-2xl font-black">{formatEgp(getBillDueAmount(activeOrder, payBillIndex), 'ar')}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {allowedPayMethods.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPayMethod(m.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-black ${
                    payMethod === m.id ? 'border-[#D4A43A] bg-[#0D0C0B] text-[#D4A43A]' : 'bg-white'
                  }`}
                >
                  {m.id === 'visa' ? <CreditCard className="h-4 w-4" /> : <Wallet className="h-4 w-4" />}
                  {m.label}
                </button>
              ))}
            </div>

            {payMethod === 'cash' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold">المبلغ المستلم (ج.م)</label>
                <input type="number" step="0.01" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} className="gb-input font-mono-num text-lg font-black" />
                {Number(cashReceived) >= getBillDueAmount(activeOrder, payBillIndex) ? (
                  <p className="rounded-xl bg-green-50 px-3 py-2 text-center text-sm font-black text-green-800">
                    الباقي: {formatEgp(Number(cashReceived) - getBillDueAmount(activeOrder, payBillIndex), 'ar')}
                  </p>
                ) : (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-center text-xs font-black text-[#9E1C22]">
                    المبلغ ناقص!
                  </p>
                )}
              </div>
            )}

            {payMethod === 'visa' && (
              <div className="space-y-2">
                <select value={cardType} onChange={(e) => setCardType(e.target.value as any)} className="gb-input">
                  <option value="visa">فيزا (Visa)</option>
                  <option value="master">ماستركارد (Mastercard)</option>
                  <option value="meeza">ميزة (Meeza)</option>
                </select>
                <input type="text" maxLength={4} value={cardLast4} onChange={(e) => setCardLast4(e.target.value)} placeholder="آخر 4 أرقام من الكارت (اختياري)" className="gb-input" />
                <input type="text" value={cardAuth} onChange={(e) => setCardAuth(e.target.value)} placeholder="رقم الموافقة (اختياري)" className="gb-input" />
              </div>
            )}

            {payMethod === 'wallet' && (
              <div className="space-y-2">
                <select value={walletProvider} onChange={(e) => setWalletProvider(e.target.value as any)} className="gb-input">
                  <option value="vodafone_cash">فودافون كاش</option>
                  <option value="instapay">إنستا باي</option>
                  <option value="orange_cash">أورانج كاش</option>
                </select>
                <input type="tel" dir="ltr" value={walletPhone} onChange={(e) => setWalletPhone(e.target.value)} placeholder="رقم الهاتف المحوّل منه" className="gb-input text-left" />
              </div>
            )}

            {payMethod === 'credit' && (
              <div className="space-y-2">
                <input
                  list="credit-customers-list"
                  value={creditCustomer}
                  onChange={(e) => setCreditCustomer(e.target.value)}
                  placeholder="اختر أو اكتب اسم عميل الآجل"
                  className="gb-input"
                />
                <datalist id="credit-customers-list">
                  {(state.settings.creditCustomers || []).map((c) => <option key={c.id} value={c.name} />)}
                </datalist>
                <input type="date" value={creditDueDate} onChange={(e) => setCreditDueDate(e.target.value)} className="gb-input" />
              </div>
            )}

            {/* Mixed / Partial Payment Helper */}
            <div className="space-y-1.5 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3">
              <p className="text-[11px] font-black">دفع مختلط (اختياري: جزء كاش + جزء فيزا):</p>
              <div className="flex gap-2">
                <input type="number" value={mixedAmountInput} onChange={(e) => setMixedAmountInput(e.target.value)} placeholder="المبلغ" className="gb-input" />
                <button
                  type="button"
                  onClick={() => {
                    const amt = Number(mixedAmountInput) || 0;
                    if (amt <= 0) return;
                    setMixedPayments((prev) => [...prev, { method: payMethod, amount: amt, paidAt: new Date().toISOString() }]);
                    setMixedAmountInput('');
                  }}
                  className="shrink-0 rounded-xl bg-[#0D0C0B] px-3 text-xs font-black text-[#D4A43A]"
                >
                  + إضافة دفعة
                </button>
              </div>
              {mixedPayments.map((mp, idx) => (
                <div key={idx} className="flex justify-between text-[11px] font-bold">
                  <span>{mp.method}: {formatEgp(mp.amount, 'ar')}</span>
                  <button type="button" onClick={() => setMixedPayments((p) => p.filter((_, i) => i !== idx))} className="text-[#9E1C22]">حذف</button>
                </div>
              ))}
            </div>

            <button type="button" onClick={handleConfirmPayment} className="w-full rounded-xl bg-[#1B6B3A] py-3 text-sm font-black text-white">
              تأكيد الدفع والطباعة
            </button>
          </div>
        </div>
      )}

      {/* Shift Closing Modal */}
      {closingModalOpen && currentUser && (
        <ShiftClosingModal
          cashierUid={currentUser.uid}
          cashierName={currentUser.name}
          cashierRole={currentUser.role}
          orders={state.orders}
          voidLogs={state.voidLogs}
          holdsCount={state.holdLogs.filter((h) => h.cashierUid === currentUser.uid && h.heldAt.slice(0, 10) === new Date().toISOString().slice(0, 10)).length}
          shiftOpenedAt={myLock?.shiftOpenedAt}
          onClose={() => setClosingModalOpen(false)}
          onConfirmClose={async (closing) => {
            const res = await closeShift(closing);
            if (res.ok) {
              setClosingModalOpen(false);
              setPrintClosing(closing);
              showToast('تم تقفيل الشيفت وحفظه في قاعدة البيانات');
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
