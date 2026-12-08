import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BRANCHES,
  BRAND,
  INITIAL_REVIEWS,
  LOYALTY_CONFIG,
  MENU_ITEMS,
} from '../data/restaurant';
import {
  CartItem,
  CustomerReview,
  Expense,
  MenuItem,
  Order,
  OrderStatus,
  PaymentAuditEntry,
  PaymentMethod,
  PaymentStatus,
  ShiftClosing,
  UserAccount,
  UserRole,
} from '../types';

const STORAGE_KEY = 'getboatk_app_state_v1';
const CHANNEL_NAME = 'getboatk_realtime_sync_v1';

interface PersistedState {
  currentUid: string | null;
  users: Record<string, UserAccount>;
  cart: CartItem[];
  orders: Order[];
  expenses: Expense[];
  shifts: ShiftClosing[];
  itemCosts: Record<string, number>;
  reviews: CustomerReview[];
}

export interface LiveAlert {
  id: string;
  type: 'new_order' | 'order_cancelled';
  title: string;
  detail: string;
  at: string;
}

interface PlaceOrderInput {
  customerName: string;
  phone: string;
  additionalPhone?: string;
  writtenAddress: string;
  deliveryLat?: number;
  deliveryLng?: number;
  branchId: string;
  paymentMethod: PaymentMethod;
  paymentRefNumber?: string;
  paymentSenderPhone?: string;
  paymentReceiptDataUrl?: string;
  gatewayTransactionRef?: string;
  orderNotes?: string;
  pointsToRedeem: number;
  deliveryFee: number;
}

interface StoreContextValue {
  currentUser: UserAccount | null;
  usersList: UserAccount[];
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  menuItems: MenuItem[];
  orders: Order[];
  myOrders: Order[];
  expenses: Expense[];
  shifts: ShiftClosing[];
  reviews: CustomerReview[];
  liveAlerts: LiveAlert[];
  preselectedBranchId: string;
  setPreselectedBranchId: (branchId: string) => void;
  dismissAlert: (id: string) => void;

  // Auth & Profile
  signInWithEmail: (email: string, name?: string) => UserAccount;
  signOut: () => void;
  updateMyProfile: (updates: {
    name: string;
    phone: string;
    additionalPhone: string;
    savedAddress: string;
    preferredBranchId: string;
  }) => void;

  // Cart
  addToCart: (product: MenuItem, qty: number, note: string) => void;
  updateCartItem: (lineId: string, qty: number, note: string) => void;
  removeCartItem: (lineId: string) => void;
  clearCart: () => void;

  // Orders
  placeOrder: (input: PlaceOrderInput) => { ok: true; order: Order } | { ok: false; error: string };
  advanceOrderStatus: (orderId: string, nextStatus: Exclude<OrderStatus, 'cancelled'>) => { ok: boolean; error?: string };
  cancelOrder: (orderId: string, reason: string) => { ok: boolean; error?: string };

  // Payment Verification (Cashier + Admin)
  verifyOrderPayment: (orderId: string, note?: string) => { ok: boolean; error?: string };
  rejectOrderPayment: (orderId: string, reason: string) => { ok: boolean; error?: string };

  // Reviews
  addCustomerReview: (rating: number, comment: string) => { ok: boolean; error?: string };

  // Admin Operations
  addExpense: (data: Omit<Expense, 'id' | 'createdByUid' | 'createdByName' | 'createdAt' | 'editLogs'>) => { ok: boolean; error?: string };
  editExpense: (id: string, updates: Pick<Expense, 'title' | 'amount' | 'category' | 'date' | 'notes'>) => { ok: boolean; error?: string };
  deleteExpense: (id: string) => { ok: boolean; error?: string };
  closeShift: (data: Omit<ShiftClosing, 'id' | 'closedByUid' | 'closedByName' | 'closedAt'>) => { ok: boolean; error?: string };
  updateItemCost: (productId: string, cost: number | undefined) => { ok: boolean; error?: string };
  setUserRole: (targetUid: string, role: UserRole) => { ok: boolean; error?: string };
}

const StoreContext = createContext<StoreContextValue | null>(null);

function todayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function isoAtOffset(offsetDays = 0, hour = 14): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

function buildInitialState(): PersistedState {
  const adminUid = 'usr_admin_owner';
  const cashierUid = 'usr_cashier_main';
  const sampleCustomerUid = 'usr_customer_demo';

  const users: Record<string, UserAccount> = {
    [adminUid]: {
      uid: adminUid,
      email: BRAND.adminOwnerEmail.toLowerCase(),
      name: 'خالد النمر (الإدارة)',
      phone: '01001234567',
      additionalPhone: '',
      savedAddress: 'شارع طلعت حرب، وسط البلد، القاهرة',
      preferredBranchId: 'downtown',
      role: 'admin',
      loyaltyPoints: 180,
      pointsHistory: [
        {
          id: 'lp-seed-1',
          orderId: 'ord-seed-1',
          orderCode: '#GB-1041',
          points: 28,
          type: 'earned',
          description: 'مكافأة إتمام طلب #GB-1041',
          createdAt: isoAtOffset(-1, 16),
        },
      ],
      createdAt: isoAtOffset(-10, 10),
      lastLoginAt: isoAtOffset(0, 9),
    },
    [cashierUid]: {
      uid: cashierUid,
      email: 'cashier@getboatk.eg',
      name: 'محمود الكاشير',
      phone: '01112223334',
      additionalPhone: '',
      savedAddress: 'وسط البلد، القاهرة',
      preferredBranchId: 'downtown',
      role: 'cashier',
      loyaltyPoints: 0,
      pointsHistory: [],
      createdAt: isoAtOffset(-8, 10),
      lastLoginAt: isoAtOffset(0, 9),
    },
    [sampleCustomerUid]: {
      uid: sampleCustomerUid,
      email: 'ahmed.guest@example.com',
      name: 'أحمد محمود',
      phone: '01098765432',
      additionalPhone: '01223344556',
      savedAddress: '١٤ شارع قصر النيل، الدور الثالث شقة ٦، بجوار بنك مصر',
      preferredBranchId: 'downtown',
      role: 'customer',
      loyaltyPoints: 65,
      pointsHistory: [
        {
          id: 'lp-seed-2',
          orderId: 'ord-seed-1',
          orderCode: '#GB-1041',
          points: 28,
          type: 'earned',
          description: 'نقاط مكتسبة من طلب #GB-1041',
          createdAt: isoAtOffset(-1, 18),
        },
      ],
      createdAt: isoAtOffset(-5, 12),
      lastLoginAt: isoAtOffset(0, 11),
    },
  };

  const sampleOrders: Order[] = [
    {
      id: 'ord-seed-1',
      code: '#GB-1041',
      customerUid: sampleCustomerUid,
      customerEmail: 'ahmed.guest@example.com',
      customerName: 'أحمد محمود',
      phone: '01098765432',
      additionalPhone: '01223344556',
      writtenAddress: '١٤ شارع قصر النيل، الدور الثالث شقة ٦، بجوار بنك مصر',
      deliveryLat: 30.0478,
      deliveryLng: 31.2385,
      branchId: 'downtown',
      branchName: 'فرع وسط البلد',
      items: [
        {
          productId: 'sh-arabi-chicken-double',
          name: 'وجبة عربي دجاج دبل',
          price: 175,
          unit: 'وجبة',
          qty: 1,
          note: 'تحميص زيادة وبدون مخلل',
        },
        {
          productId: 'sh-beef-sandwich',
          name: 'شاورما لحم دمشقي (ساندوتش)',
          price: 95,
          unit: 'ساندوتش',
          qty: 1,
          note: 'طحينة زيادة',
        },
      ],
      subtotal: 270,
      deliveryFee: 0,
      pointsRedeemed: 0,
      pointsDiscount: 0,
      total: 270,
      pointsEarned: 27,
      pointsAwarded: true,
      paymentMethod: 'cash',
      paymentStatus: 'verified',
      paymentAuditLogs: [
        {
          id: 'pa-seed-1',
          action: 'verified',
          at: isoAtOffset(-1, 18),
          byUid: cashierUid,
          byName: 'محمود الكاشير',
          byRole: 'cashier',
          note: 'تم التحصيل عند التسليم',
        },
      ],
      paymentVerifiedByUid: cashierUid,
      paymentVerifiedByName: 'محمود الكاشير',
      paymentVerifiedAt: isoAtOffset(-1, 18),
      status: 'delivered',
      statusHistory: [
        {
          status: 'new',
          at: isoAtOffset(-1, 17),
          byUid: sampleCustomerUid,
          byName: 'أحمد محمود',
          byRole: 'customer',
        },
        {
          status: 'preparing',
          at: isoAtOffset(-1, 17),
          byUid: cashierUid,
          byName: 'محمود الكاشير',
          byRole: 'cashier',
        },
        {
          status: 'delivering',
          at: isoAtOffset(-1, 17),
          byUid: cashierUid,
          byName: 'محمود الكاشير',
          byRole: 'cashier',
        },
        {
          status: 'delivered',
          at: isoAtOffset(-1, 18),
          byUid: cashierUid,
          byName: 'محمود الكاشير',
          byRole: 'cashier',
        },
      ],
      createdAt: isoAtOffset(-1, 17),
      updatedAt: isoAtOffset(-1, 18),
    },
    {
      id: 'ord-seed-2',
      code: '#GB-1042',
      customerUid: adminUid,
      customerEmail: BRAND.adminOwnerEmail,
      customerName: 'خالد النمر',
      phone: '01001234567',
      additionalPhone: '01551234567',
      writtenAddress: '٢٢ شارع عباس العقاد، الدور الخامس، أمام كوك دور، مدينة نصر',
      deliveryLat: 30.0566,
      deliveryLng: 31.3365,
      branchId: 'nasr-city',
      branchName: 'فرع مدينة نصر — عباس العقاد',
      items: [
        {
          productId: 'of-lamma-tray',
          name: 'صينية اللمة السورية',
          price: 450,
          unit: 'صينية',
          qty: 1,
          note: 'إضافة ثومية حارة جانبية',
        },
      ],
      subtotal: 450,
      deliveryFee: 0,
      pointsRedeemed: 0,
      pointsDiscount: 0,
      total: 450,
      pointsEarned: 45,
      pointsAwarded: false,
      paymentMethod: 'vodafone_cash',
      paymentStatus: 'awaiting_verification',
      paymentRefNumber: 'VF984210',
      paymentSenderPhone: '01001234567',
      paymentAuditLogs: [
        {
          id: 'pa-seed-2',
          action: 'submitted',
          at: isoAtOffset(0, 12),
          byUid: adminUid,
          byName: 'خالد النمر',
          byRole: 'admin',
          note: 'تم إرسال بيانات التحويل',
        },
      ],
      status: 'preparing',
      statusHistory: [
        {
          status: 'new',
          at: isoAtOffset(0, 12),
          byUid: adminUid,
          byName: 'خالد النمر',
          byRole: 'admin',
        },
        {
          status: 'preparing',
          at: isoAtOffset(0, 12),
          byUid: cashierUid,
          byName: 'محمود الكاشير',
          byRole: 'cashier',
        },
      ],
      createdAt: isoAtOffset(0, 12),
      updatedAt: isoAtOffset(0, 12),
    },
    {
      id: 'ord-seed-3',
      code: '#GB-1039',
      customerUid: sampleCustomerUid,
      customerEmail: 'ahmed.guest@example.com',
      customerName: 'أحمد محمود',
      phone: '01098765432',
      writtenAddress: 'شارع الحجاز، روكسي، مصر الجديدة',
      branchId: 'heliopolis',
      branchName: 'فرع مصر الجديدة',
      items: [
        {
          productId: 'mr-chicken',
          name: 'ماريا شاورما دجاج',
          price: 120,
          unit: 'طلب',
          qty: 2,
          note: 'بدون فلفل',
        },
      ],
      subtotal: 240,
      deliveryFee: 0,
      pointsRedeemed: 0,
      pointsDiscount: 0,
      total: 240,
      pointsEarned: 24,
      pointsAwarded: true,
      paymentMethod: 'instapay',
      paymentStatus: 'verified',
      paymentRefNumber: 'IPN-77312',
      paymentSenderPhone: '01098765432',
      paymentAuditLogs: [
        {
          id: 'pa-seed-3',
          action: 'verified',
          at: isoAtOffset(-2, 15),
          byUid: cashierUid,
          byName: 'محمود الكاشير',
          byRole: 'cashier',
          note: 'مطابق على حساب إنستا باي',
        },
      ],
      paymentVerifiedByUid: cashierUid,
      paymentVerifiedByName: 'محمود الكاشير',
      paymentVerifiedAt: isoAtOffset(-2, 15),
      status: 'delivered',
      statusHistory: [
        {
          status: 'new',
          at: isoAtOffset(-2, 14),
          byUid: sampleCustomerUid,
          byName: 'أحمد محمود',
          byRole: 'customer',
        },
        {
          status: 'delivered',
          at: isoAtOffset(-2, 15),
          byUid: cashierUid,
          byName: 'محمود الكاشير',
          byRole: 'cashier',
        },
      ],
      createdAt: isoAtOffset(-2, 14),
      updatedAt: isoAtOffset(-2, 15),
    },
  ];

  const sampleExpenses: Expense[] = [
    {
      id: 'exp-seed-1',
      title: 'خامات دجاج متبل وخبز صاج يومي',
      amount: 320,
      category: 'خامات ومكونات',
      date: todayStr(0),
      notes: 'توريد صباحي لفرع وسط البلد',
      createdByUid: adminUid,
      createdByName: 'خالد النمر (الإدارة)',
      createdAt: isoAtOffset(0, 9),
      editLogs: [],
    },
    {
      id: 'exp-seed-2',
      title: 'عبوات تغليف حرارية وأكياس ورقية',
      amount: 140,
      category: 'تغليف وتوصيل',
      date: todayStr(-1),
      notes: 'تجهيز طلبات الدليفري',
      createdByUid: adminUid,
      createdByName: 'خالد النمر (الإدارة)',
      createdAt: isoAtOffset(-1, 11),
      editLogs: [],
    },
  ];

  const itemCosts: Record<string, number> = {};
  for (const item of MENU_ITEMS) {
    if (typeof item.cost === 'number') {
      itemCosts[item.id] = item.cost;
    }
  }

  return {
    currentUid: null,
    users,
    cart: [],
    orders: sampleOrders,
    expenses: sampleExpenses,
    shifts: [],
    itemCosts,
    reviews: INITIAL_REVIEWS,
  };
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialState();
    const parsed = JSON.parse(raw) as PersistedState;
    if (!parsed || !parsed.users || !Array.isArray(parsed.orders)) {
      return buildInitialState();
    }
    return parsed;
  } catch {
    return buildInitialState();
  }
}

function playNotificationBeep(kind: 'new' | 'cancel') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'new' ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(kind === 'new' ? 740 : 420, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(kind === 'new' ? 980 : 280, ctx.currentTime + 0.22);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Ignore autoplay constraints
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [liveAlerts, setLiveAlerts] = useState<LiveAlert[]>([]);
  const [preselectedBranchId, setPreselectedBranchId] = useState<string>('downtown');
  const channelRef = useRef<BroadcastChannel | null>(null);

  const persistAndBroadcast = (
    updater: (prev: PersistedState) => PersistedState,
    alertToBroadcast?: LiveAlert
  ) => {
    setState((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      if (channelRef.current) {
        channelRef.current.postMessage({
          state: next,
          alert: alertToBroadcast ?? null,
        });
      }
      return next;
    });
    if (alertToBroadcast) {
      setLiveAlerts((prev) => [alertToBroadcast, ...prev].slice(0, 6));
      playNotificationBeep(alertToBroadcast.type === 'new_order' ? 'new' : 'cancel');
    }
  };

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;
    ch.onmessage = (event) => {
      if (event.data?.state) {
        setState((prev) => ({
          ...event.data.state,
          // Keep each tab's active signed-in session independent if desired, or sync shared data:
          currentUid: prev.currentUid,
          cart: prev.cart,
        }));
      }
      if (event.data?.alert) {
        const incomingAlert: LiveAlert = event.data.alert;
        setLiveAlerts((prev) => [incomingAlert, ...prev].slice(0, 6));
        playNotificationBeep(incomingAlert.type === 'new_order' ? 'new' : 'cancel');
      }
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, []);

  const currentUser = state.currentUid ? state.users[state.currentUid] ?? null : null;

  const menuItems = useMemo(() => {
    return MENU_ITEMS.map((item) => ({
      ...item,
      cost: state.itemCosts[item.id] ?? item.cost,
    }));
  }, [state.itemCosts]);

  const usersList = useMemo(() => Object.values(state.users), [state.users]);

  const cartCount = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.qty, 0),
    [state.cart]
  );

  const cartSubtotal = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.qty * item.price, 0),
    [state.cart]
  );

  const myOrders = useMemo(() => {
    if (!currentUser) return [];
    return state.orders
      .filter((o) => o.customerUid === currentUser.uid)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.orders, currentUser]);

  const dismissAlert = (id: string) => {
    setLiveAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const signInWithEmail = (rawEmail: string, rawName?: string): UserAccount => {
    const email = rawEmail.trim().toLowerCase();
    const now = new Date().toISOString();
    const existing = Object.values(state.users).find((u) => u.email.toLowerCase() === email);

    if (existing) {
      const updatedUser: UserAccount = {
        ...existing,
        name: rawName?.trim() ? rawName.trim() : existing.name,
        lastLoginAt: now,
      };
      persistAndBroadcast((prev) => ({
        ...prev,
        currentUid: updatedUser.uid,
        users: {
          ...prev.users,
          [updatedUser.uid]: updatedUser,
        },
      }));
      return updatedUser;
    }

    // Server-authoritative role assignment: ONLY pre-approved admin owner email gets 'admin';
    // every new email starts strictly as 'customer' and cannot self-assign staff roles.
    const defaultRole: UserRole =
      email === BRAND.adminOwnerEmail.toLowerCase() ? 'admin' : 'customer';

    const newUid = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newUser: UserAccount = {
      uid: newUid,
      email,
      name: rawName?.trim() || email.split('@')[0] || 'عميل جيت بوئتك',
      phone: '',
      additionalPhone: '',
      savedAddress: '',
      preferredBranchId: preselectedBranchId || 'downtown',
      role: defaultRole,
      loyaltyPoints: 0,
      pointsHistory: [],
      createdAt: now,
      lastLoginAt: now,
    };

    persistAndBroadcast((prev) => ({
      ...prev,
      currentUid: newUser.uid,
      users: {
        ...prev.users,
        [newUser.uid]: newUser,
      },
    }));

    return newUser;
  };

  const signOut = () => {
    setState((prev) => {
      const next = { ...prev, currentUid: null };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const updateMyProfile = (updates: {
    name: string;
    phone: string;
    additionalPhone: string;
    savedAddress: string;
    preferredBranchId: string;
  }) => {
    if (!currentUser) return;
    persistAndBroadcast((prev) => {
      const user = prev.users[currentUser.uid];
      if (!user) return prev;
      return {
        ...prev,
        users: {
          ...prev.users,
          [user.uid]: {
            ...user,
            name: updates.name.trim(),
            phone: updates.phone.trim(),
            additionalPhone: updates.additionalPhone.trim(),
            savedAddress: updates.savedAddress.trim(),
            preferredBranchId: updates.preferredBranchId || user.preferredBranchId,
          },
        },
      };
    });
  };

  const addToCart = (product: MenuItem, qty: number, note: string) => {
    const cleanNote = note.trim();
    const safeQty = Math.max(1, Math.floor(qty));
    persistAndBroadcast((prev) => {
      // Keep items separate if notes differ; merge if same product & exact same note.
      const existingIndex = prev.cart.findIndex(
        (c) => c.productId === product.id && c.note.trim() === cleanNote
      );
      if (existingIndex >= 0) {
        const updatedCart = prev.cart.map((c, idx) =>
          idx === existingIndex ? { ...c, qty: c.qty + safeQty } : c
        );
        return { ...prev, cart: updatedCart };
      }
      const lineId = `line_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newLine: CartItem = {
        lineId,
        productId: product.id,
        name: product.name,
        price: product.price,
        unit: product.unit,
        qty: safeQty,
        note: cleanNote,
      };
      return { ...prev, cart: [...prev.cart, newLine] };
    });
  };

  const updateCartItem = (lineId: string, qty: number, note: string) => {
    const cleanNote = note.trim();
    persistAndBroadcast((prev) => {
      if (qty <= 0) {
        return { ...prev, cart: prev.cart.filter((c) => c.lineId !== lineId) };
      }
      return {
        ...prev,
        cart: prev.cart.map((c) =>
          c.lineId === lineId ? { ...c, qty: Math.floor(qty), note: cleanNote } : c
        ),
      };
    });
  };

  const removeCartItem = (lineId: string) => {
    persistAndBroadcast((prev) => ({
      ...prev,
      cart: prev.cart.filter((c) => c.lineId !== lineId),
    }));
  };

  const clearCart = () => {
    persistAndBroadcast((prev) => ({ ...prev, cart: [] }));
  };

  const placeOrder = (
    input: PlaceOrderInput
  ): { ok: true; order: Order } | { ok: false; error: string } => {
    if (!currentUser) {
      return { ok: false, error: 'يرجى تسجيل الدخول أولاً قبل إتمام الطلب.' };
    }
    if (!state.cart.length) {
      return { ok: false, error: 'السلة فارغة.' };
    }
    const branch = BRANCHES.find((b) => b.id === input.branchId);
    if (!branch) {
      return { ok: false, error: 'يرجى اختيار فرع صالح.' };
    }

    const subtotal = state.cart.reduce((s, i) => s + i.qty * i.price, 0);
    const availablePoints = currentUser.loyaltyPoints;
    const maxRedeemable = Math.min(availablePoints, subtotal);
    const pointsRedeemed = Math.max(0, Math.min(Math.floor(input.pointsToRedeem), maxRedeemable));
    const pointsDiscount = pointsRedeemed * LOYALTY_CONFIG.egpPerPointRedeemed;
    const total = Math.max(0, subtotal - pointsDiscount + input.deliveryFee);
    const pointsEarned = Math.floor(total / LOYALTY_CONFIG.egpPerPointEarned);

    const now = new Date().toISOString();
    const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const code = `#GB-${String(Date.now()).slice(-4)}`;

    const hasConfirmationDetails =
      Boolean(input.paymentReceiptDataUrl) ||
      Boolean(input.paymentRefNumber?.trim()) ||
      Boolean(input.paymentSenderPhone?.trim()) ||
      Boolean(input.gatewayTransactionRef?.trim());

    let paymentStatus: PaymentStatus = 'awaiting_payment';
    if (input.paymentMethod === 'cash') {
      paymentStatus = 'awaiting_payment';
    } else if (input.paymentMethod === 'online_card') {
      paymentStatus = input.gatewayTransactionRef ? 'awaiting_verification' : 'awaiting_payment';
    } else {
      // Vodafone Cash / InstaPay — NEVER auto-verified on upload; requires Cashier/Admin manual approval
      paymentStatus = hasConfirmationDetails ? 'awaiting_verification' : 'awaiting_payment';
    }

    const paymentAuditLogs: PaymentAuditEntry[] = [];
    if (hasConfirmationDetails) {
      paymentAuditLogs.push({
        id: `pa_${Date.now()}`,
        action: input.paymentMethod === 'online_card' ? 'gateway_simulated' : 'submitted',
        at: now,
        byUid: currentUser.uid,
        byName: input.customerName.trim(),
        byRole: currentUser.role,
        note: input.gatewayTransactionRef
          ? `مرجع بوابة الدفع: ${input.gatewayTransactionRef}`
          : 'تم إرسال بيانات تأكيد التحويل للمراجعة اليدوية',
      });
    }

    const newOrder: Order = {
      id: orderId,
      code,
      customerUid: currentUser.uid,
      customerEmail: currentUser.email,
      customerName: input.customerName.trim(),
      phone: input.phone.trim(),
      additionalPhone: input.additionalPhone?.trim() || undefined,
      writtenAddress: input.writtenAddress.trim(),
      deliveryLat: input.deliveryLat,
      deliveryLng: input.deliveryLng,
      deliveryMapLink:
        typeof input.deliveryLat === 'number' && typeof input.deliveryLng === 'number'
          ? `https://www.google.com/maps?q=${input.deliveryLat},${input.deliveryLng}`
          : undefined,
      branchId: branch.id,
      branchName: branch.name,
      items: state.cart.map((c) => ({
        productId: c.productId,
        name: c.name,
        price: c.price,
        unit: c.unit,
        qty: c.qty,
        note: c.note,
      })),
      subtotal,
      deliveryFee: input.deliveryFee,
      pointsRedeemed,
      pointsDiscount,
      total,
      pointsEarned,
      pointsAwarded: false,
      paymentMethod: input.paymentMethod,
      paymentStatus,
      paymentRefNumber: input.paymentRefNumber?.trim() || undefined,
      paymentSenderPhone: input.paymentSenderPhone?.trim() || undefined,
      paymentReceiptDataUrl: input.paymentReceiptDataUrl,
      gatewayTransactionRef: input.gatewayTransactionRef,
      paymentAuditLogs,
      status: 'new',
      statusHistory: [
        {
          status: 'new',
          at: now,
          byUid: currentUser.uid,
          byName: input.customerName.trim(),
          byRole: currentUser.role,
        },
      ],
      orderNotes: input.orderNotes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    const newAlert: LiveAlert = {
      id: `alt_${Date.now()}`,
      type: 'new_order',
      title: `طلب جديد ${code}`,
      detail: `${newOrder.customerName} · ${branch.name} · ${total} ج.م`,
      at: now,
    };

    persistAndBroadcast((prev) => {
      const user = prev.users[currentUser.uid];
      const updatedUsers = { ...prev.users };
      if (user) {
        const nextPoints = Math.max(0, user.loyaltyPoints - pointsRedeemed);
        const nextHistory =
          pointsRedeemed > 0
            ? [
                {
                  id: `lp_${Date.now()}`,
                  orderId,
                  orderCode: code,
                  points: -pointsRedeemed,
                  type: 'redeemed' as const,
                  description: `استخدام نقاط خصم على طلب ${code}`,
                  createdAt: now,
                },
                ...user.pointsHistory,
              ]
            : user.pointsHistory;

        updatedUsers[user.uid] = {
          ...user,
          name: input.customerName.trim(),
          phone: input.phone.trim(),
          additionalPhone: input.additionalPhone?.trim() || user.additionalPhone,
          savedAddress: input.writtenAddress.trim(),
          preferredBranchId: branch.id,
          loyaltyPoints: nextPoints,
          pointsHistory: nextHistory,
        };
      }

      return {
        ...prev,
        users: updatedUsers,
        cart: [],
        orders: [newOrder, ...prev.orders],
      };
    }, newAlert);

    return { ok: true, order: newOrder };
  };

  const advanceOrderStatus = (
    orderId: string,
    nextStatus: Exclude<OrderStatus, 'cancelled'>
  ): { ok: boolean; error?: string } => {
    if (!currentUser || (currentUser.role !== 'cashier' && currentUser.role !== 'admin')) {
      return { ok: false, error: 'ليس لديك صلاحية تعديل حالة الطلب.' };
    }
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) return { ok: false, error: 'الطلب غير موجود.' };
    if (target.status === 'cancelled') {
      return { ok: false, error: 'لا يمكن تغيير حالة طلب ملغي.' };
    }

    const now = new Date().toISOString();

    persistAndBroadcast((prev) => {
      const updatedUsers = { ...prev.users };
      const updatedOrders = prev.orders.map((o) => {
        if (o.id !== orderId) return o;
        const shouldAwardPoints = nextStatus === 'delivered' && !o.pointsAwarded && o.pointsEarned > 0;

        if (shouldAwardPoints && updatedUsers[o.customerUid]) {
          const cust = updatedUsers[o.customerUid];
          updatedUsers[o.customerUid] = {
            ...cust,
            loyaltyPoints: cust.loyaltyPoints + o.pointsEarned,
            pointsHistory: [
              {
                id: `lp_earn_${Date.now()}`,
                orderId: o.id,
                orderCode: o.code,
                points: o.pointsEarned,
                type: 'earned',
                description: `مكافأة إتمام طلب ${o.code}`,
                createdAt: now,
              },
              ...cust.pointsHistory,
            ],
          };
        }

        const nextPaymentStatus: PaymentStatus =
          nextStatus === 'delivered' && o.paymentMethod === 'cash'
            ? 'verified'
            : o.paymentStatus;

        return {
          ...o,
          status: nextStatus,
          pointsAwarded: o.pointsAwarded || shouldAwardPoints,
          paymentStatus: nextPaymentStatus,
          updatedAt: now,
          statusHistory: [
            ...o.statusHistory,
            {
              status: nextStatus,
              at: now,
              byUid: currentUser.uid,
              byName: currentUser.name,
              byRole: currentUser.role,
            },
          ],
        };
      });

      return {
        ...prev,
        users: updatedUsers,
        orders: updatedOrders,
      };
    });

    return { ok: true };
  };

  const cancelOrder = (orderId: string, reason: string): { ok: boolean; error?: string } => {
    if (!currentUser) {
      return { ok: false, error: 'يرجى تسجيل الدخول أولاً.' };
    }
    // Enforce strict server-equivalent RBAC: Cashiers CANNOT cancel orders!
    if (currentUser.role === 'cashier') {
      return { ok: false, error: 'إلغاء الطلب صلاحية العميل أو الإدارة فقط.' };
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 4) {
      return { ok: false, error: 'يرجى كتابة سبب الإلغاء (٤ أحرف على الأقل).' };
    }
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) {
      return { ok: false, error: 'الطلب غير موجود.' };
    }
    if (currentUser.role === 'customer' && target.customerUid !== currentUser.uid) {
      return { ok: false, error: 'لا يمكنك إلغاء طلب لا يخص حسابك.' };
    }
    if (target.status === 'delivered' || target.status === 'cancelled') {
      return { ok: false, error: 'لا يمكن إلغاء طلب تم تسليمه أو إلغاؤه مسبقاً.' };
    }

    const now = new Date().toISOString();
    const cancelAlert: LiveAlert = {
      id: `alt_cancel_${Date.now()}`,
      type: 'order_cancelled',
      title: `تم إلغاء الطلب ${target.code}`,
      detail: `السبب: ${cleanReason} (${currentUser.role === 'admin' ? 'بواسطة الإدارة' : 'بواسطة العميل'})`,
      at: now,
    };

    persistAndBroadcast((prev) => {
      const updatedUsers = { ...prev.users };
      // Refund redeemed loyalty points if the order was cancelled before delivery
      if (target.pointsRedeemed > 0 && updatedUsers[target.customerUid]) {
        const cust = updatedUsers[target.customerUid];
        updatedUsers[target.customerUid] = {
          ...cust,
          loyaltyPoints: cust.loyaltyPoints + target.pointsRedeemed,
          pointsHistory: [
            {
              id: `lp_refund_${Date.now()}`,
              orderId: target.id,
              orderCode: target.code,
              points: target.pointsRedeemed,
              type: 'refunded',
              description: `استرداد نقاط بعد إلغاء طلب ${target.code}`,
              createdAt: now,
            },
            ...cust.pointsHistory,
          ],
        };
      }

      return {
        ...prev,
        users: updatedUsers,
        orders: prev.orders.map((o) =>
          o.id !== orderId
            ? o
            : {
                ...o,
                status: 'cancelled',
                cancelReason: cleanReason,
                cancelledByUid: currentUser.uid,
                cancelledByName: currentUser.name,
                cancelledByRole: currentUser.role,
                cancelledAt: now,
                updatedAt: now,
                statusHistory: [
                  ...o.statusHistory,
                  {
                    status: 'cancelled',
                    at: now,
                    byUid: currentUser.uid,
                    byName: currentUser.name,
                    byRole: currentUser.role,
                    note: cleanReason,
                  },
                ],
              }
        ),
      };
    }, cancelAlert);

    return { ok: true };
  };

  const verifyOrderPayment = (orderId: string, note?: string): { ok: boolean; error?: string } => {
    if (!currentUser || (currentUser.role !== 'cashier' && currentUser.role !== 'admin')) {
      return { ok: false, error: 'ليس لديك صلاحية تأكيد الدفع.' };
    }
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) return { ok: false, error: 'الطلب غير موجود.' };
    if (target.paymentStatus === 'verified') {
      return { ok: false, error: 'تم تأكيد هذا الدفع بالفعل من قبل.' };
    }
    if (target.paymentStatus === 'rejected' && currentUser.role !== 'admin') {
      return { ok: false, error: 'تم رفض هذا الدفع مسبقاً؛ المراجعة اللاحقة للإدارة فقط.' };
    }

    const now = new Date().toISOString();
    const audit: PaymentAuditEntry = {
      id: `pa_ver_${Date.now()}`,
      action: 'verified',
      at: now,
      byUid: currentUser.uid,
      byName: currentUser.name,
      byRole: currentUser.role,
      note: note?.trim() || 'تم التحقق والموافقة على الدفع',
    };

    persistAndBroadcast((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id !== orderId
          ? o
          : {
              ...o,
              paymentStatus: 'verified',
              paymentVerifiedByUid: currentUser.uid,
              paymentVerifiedByName: currentUser.name,
              paymentVerifiedAt: now,
              paymentRejectionReason: undefined,
              paymentAuditLogs: [...o.paymentAuditLogs, audit],
              updatedAt: now,
            }
      ),
    }));

    return { ok: true };
  };

  const rejectOrderPayment = (orderId: string, reason: string): { ok: boolean; error?: string } => {
    if (!currentUser || (currentUser.role !== 'cashier' && currentUser.role !== 'admin')) {
      return { ok: false, error: 'ليس لديك صلاحية رفض الدفع.' };
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      return { ok: false, error: 'يرجى كتابة سبب رفض الدفع.' };
    }
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) return { ok: false, error: 'الطلب غير موجود.' };
    if (target.paymentStatus === 'verified' && currentUser.role !== 'admin') {
      return { ok: false, error: 'لا يمكن رفض دفع تم تأكيده مسبقاً إلا من الإدارة.' };
    }

    const now = new Date().toISOString();
    const audit: PaymentAuditEntry = {
      id: `pa_rej_${Date.now()}`,
      action: 'rejected',
      at: now,
      byUid: currentUser.uid,
      byName: currentUser.name,
      byRole: currentUser.role,
      note: cleanReason,
    };

    persistAndBroadcast((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id !== orderId
          ? o
          : {
              ...o,
              paymentStatus: 'rejected',
              paymentVerifiedByUid: currentUser.uid,
              paymentVerifiedByName: currentUser.name,
              paymentVerifiedAt: now,
              paymentRejectionReason: cleanReason,
              paymentAuditLogs: [...o.paymentAuditLogs, audit],
              updatedAt: now,
            }
      ),
    }));

    return { ok: true };
  };

  const addCustomerReview = (rating: number, comment: string): { ok: boolean; error?: string } => {
    if (!currentUser) {
      return { ok: false, error: 'يرجى تسجيل الدخول لإضافة تقييم.' };
    }
    const cleanComment = comment.trim();
    if (cleanComment.length < 5) {
      return { ok: false, error: 'يرجى كتابة تعليق لا يقل عن 5 أحرف.' };
    }
    const clampedRating = Math.min(5, Math.max(1, Math.round(rating)));
    const newRev: CustomerReview = {
      id: `rev_${Date.now()}`,
      authorName: currentUser.name,
      rating: clampedRating,
      comment: cleanComment,
      source: 'website',
      createdAt: new Date().toISOString(),
    };
    persistAndBroadcast((prev) => ({
      ...prev,
      reviews: [newRev, ...prev.reviews],
    }));
    return { ok: true };
  };

  const addExpense: StoreContextValue['addExpense'] = (data) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    if (!data.title.trim() || data.amount <= 0) {
      return { ok: false, error: 'يرجى إدخال اسم المصروف وقيمة موجبة.' };
    }
    const newExp: Expense = {
      id: `exp_${Date.now()}`,
      title: data.title.trim(),
      amount: Number(data.amount),
      category: data.category,
      date: data.date,
      notes: data.notes.trim(),
      createdByUid: currentUser.uid,
      createdByName: currentUser.name,
      createdAt: new Date().toISOString(),
      editLogs: [],
    };
    persistAndBroadcast((prev) => ({
      ...prev,
      expenses: [newExp, ...prev.expenses],
    }));
    return { ok: true };
  };

  const editExpense: StoreContextValue['editExpense'] = (id, updates) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    if (!updates.title.trim() || updates.amount <= 0) {
      return { ok: false, error: 'يرجى إدخال بيانات صحيحة للمصروف.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => {
        if (e.id !== id) return e;
        return {
          ...e,
          ...updates,
          title: updates.title.trim(),
          amount: Number(updates.amount),
          notes: updates.notes.trim(),
          editLogs: [
            ...e.editLogs,
            {
              editedAt: new Date().toISOString(),
              editedByName: currentUser.name,
              previousAmount: e.amount,
              newAmount: Number(updates.amount),
              previousTitle: e.title,
              newTitle: updates.title.trim(),
            },
          ],
        };
      }),
    }));
    return { ok: true };
  };

  const deleteExpense: StoreContextValue['deleteExpense'] = (id) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    return { ok: true };
  };

  const closeShift: StoreContextValue['closeShift'] = (data) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    const newShift: ShiftClosing = {
      ...data,
      id: `shf_${Date.now()}`,
      closedByUid: currentUser.uid,
      closedByName: currentUser.name,
      closedAt: new Date().toISOString(),
    };
    persistAndBroadcast((prev) => ({
      ...prev,
      shifts: [newShift, ...prev.shifts],
    }));
    return { ok: true };
  };

  const updateItemCost: StoreContextValue['updateItemCost'] = (productId, cost) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    persistAndBroadcast((prev) => {
      const nextCosts = { ...prev.itemCosts };
      if (cost === undefined || Number.isNaN(cost) || cost < 0) {
        delete nextCosts[productId];
      } else {
        nextCosts[productId] = Number(cost);
      }
      return { ...prev, itemCosts: nextCosts };
    });
    return { ok: true };
  };

  const setUserRole: StoreContextValue['setUserRole'] = (targetUid, role) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    const target = state.users[targetUid];
    if (!target) return { ok: false, error: 'المستخدم غير موجود.' };
    if (target.email.toLowerCase() === BRAND.adminOwnerEmail.toLowerCase() && role !== 'admin') {
      return { ok: false, error: 'لا يمكن سحب صلاحية الإدارة من المالك الرئيسي.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      users: {
        ...prev.users,
        [targetUid]: {
          ...prev.users[targetUid],
          role,
        },
      },
    }));
    return { ok: true };
  };

  return (
    <StoreContext.Provider
      value={{
        currentUser,
        usersList,
        cart: state.cart,
        cartCount,
        cartSubtotal,
        menuItems,
        orders: state.orders,
        myOrders,
        expenses: state.expenses,
        shifts: state.shifts,
        reviews: state.reviews,
        liveAlerts,
        preselectedBranchId,
        setPreselectedBranchId,
        dismissAlert,
        signInWithEmail,
        signOut,
        updateMyProfile,
        addToCart,
        updateCartItem,
        removeCartItem,
        clearCart,
        placeOrder,
        advanceOrderStatus,
        cancelOrder,
        verifyOrderPayment,
        rejectOrderPayment,
        addCustomerReview,
        addExpense,
        editExpense,
        deleteExpense,
        closeShift,
        updateItemCost,
        setUserRole,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
