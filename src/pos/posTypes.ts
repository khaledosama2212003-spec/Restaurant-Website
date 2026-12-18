export type PosTableArea = 'indoor' | 'terrace' | 'vip';
export type PosTableType = 'عادية' | 'تراس' | 'VIP';
export type PosTableStatus = 'available' | 'occupied' | 'reserved' | 'cleaning';

export interface PosPaymentMethodsAllowed {
  cash: boolean;
  visa: boolean;
  wallet: boolean;
  credit: boolean;
}

export interface PosUserPermissions {
  canOpenHall: boolean;
  canOpenDelivery: boolean;
  canVoid: boolean;
  canDiscount: boolean;
  maxDiscountPercent: number;
  canSplit: boolean;
  canTransfer: boolean;
  canHold: boolean;
  canViewVoidReport: boolean;
  canViewSalesReports: boolean;
  paymentMethods: PosPaymentMethodsAllowed;
}

export interface PosTable {
  id: string;
  code: string;
  name: string;
  seats: number;
  area: PosTableArea;
  type?: PosTableType;
  status: PosTableStatus;
  reservedBy?: string;
  reservedAt?: string;
  cleaningUntil?: string;
  activeOrderId?: string;
  sortOrder: number;
}

export interface PosExtra {
  id: string;
  name: string;
  price: number;
  appliesTo: string; // 'all' | category id | product id
  required: boolean;
  active: boolean;
}

export interface PosSelectedExtra {
  extraId: string;
  name: string;
  price: number;
  qty: number;
}

export interface PosItemHold {
  active: boolean;
  durationMin: number | null; // 10, 15, 30, or null = manual
  until: string | null;
  byName: string;
  at: string;
  logId?: string;
}

export interface PosOrderItem {
  lineId: string;
  productId: string;
  name: string;
  price: number;
  qty: number;
  extras: PosSelectedExtra[];
  note: string;
  hold: PosItemHold | null;
  voided: boolean;
  voidReason?: string;
  voidNote?: string;
  voidByName?: string;
  voidAt?: string;
  voidApprovedByManager?: boolean;
  itemDiscount?: number;
  billIndex: number; // 1-based for split by items
  sentToKitchen: boolean;
}

export type PosPaymentMethod = 'cash' | 'visa' | 'wallet' | 'credit';

export interface PosPaymentRecord {
  method: PosPaymentMethod;
  amount: number;
  receivedAmount?: number;
  changeAmount?: number;
  cardLast4?: string;
  cardAuthCode?: string;
  cardType?: 'visa' | 'master' | 'meeza';
  walletProvider?: 'vodafone_cash' | 'instapay' | 'orange_cash';
  walletPhone?: string;
  walletProofUrl?: string;
  creditCustomerName?: string;
  creditDueDate?: string;
  paidAt: string;
  billIndex?: number;
}

export interface PosOrderDiscount {
  type: 'percent' | 'fixed';
  value: number;
  scope: 'order' | 'item';
  code?: string;
  reason?: string;
  amount: number;
  byName: string;
  approvedByManager?: boolean;
}

export type PosOrderType = 'hall' | 'delivery';
export type PosOrderStatus =
  | 'open'
  | 'new'
  | 'preparing'
  | 'delivering'
  | 'delivered'
  | 'closed'
  | 'voided'
  | 'cancelled';

export interface PosOrder {
  id: string;
  invoiceNumber: string;
  dailySeq: number;
  type: PosOrderType;
  status: PosOrderStatus;
  tableId?: string;
  tableCode?: string;
  tableName?: string;
  guestsCount?: number;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  deliveryZone?: string;
  driverName?: string;
  driverOutAt?: string;
  deliveredAt?: string;
  collectedCash?: number;
  cashierUid: string;
  cashierName: string;
  cashierRole: string;
  openedAt: string;
  closedAt?: string;
  updatedAt?: string;
  items: PosOrderItem[];
  discount: PosOrderDiscount | null;
  servicePercent: number;
  taxPercent: number;
  subtotal: number;
  discountAmount: number;
  serviceAmount: number;
  taxAmount: number;
  total: number;
  commissionAmount: number;
  netAmount: number;
  splitMode: 'none' | 'equal' | 'by_items';
  splitCount: number;
  paidBills: Record<number, PosPaymentRecord[]>;
  payments: PosPaymentRecord[];
  transferLogs: string[];
  notes?: string;
}

export interface PosVoidLog {
  id: string;
  orderId: string;
  invoiceNumber: string;
  tableCode: string;
  itemName: string;
  price: number;
  qty: number;
  total: number;
  reason: string;
  note: string;
  cashierUid: string;
  cashierName: string;
  approvedByManager: boolean;
  createdAt: string;
}

export interface PosHoldLog {
  id: string;
  orderId: string;
  invoiceNumber: string;
  tableCode: string;
  itemName: string;
  durationMin: number | null;
  cashierUid: string;
  cashierName: string;
  heldAt: string;
  releasedAt?: string;
}

export interface PosDiscountLog {
  id: string;
  orderId: string;
  invoiceNumber: string;
  type: 'percent' | 'fixed';
  value: number;
  amount: number;
  code: string;
  reason: string;
  customerName: string;
  cashierUid: string;
  cashierName: string;
  approvedByManager: boolean;
  createdAt: string;
}

export interface PosTransferLog {
  id: string;
  orderId: string;
  invoiceNumber: string;
  fromTable: string;
  toTable: string;
  cashierUid: string;
  cashierName: string;
  createdAt: string;
}

export interface PosShiftClosing {
  id: string;
  shiftNumber: string;
  cashierUid: string;
  cashierName: string;
  cashierRole: string;
  date: string;
  openedAt: string;
  closedAt: string;
  hallOrdersCount: number;
  deliveryOrdersCount: number;
  cashSales: number;
  visaSales: number;
  walletSales: number;
  creditSales: number;
  totalSales: number;
  discountsTotal: number;
  voidsTotal: number;
  holdsCount: number;
  extrasBreakdown: { name: string; count: number; total: number }[];
  itemsBreakdown: { name: string; qty: number; total: number }[];
  commissionTotal: number;
  netTotal: number;
  expectedCash: number;
  actualCash: number;
  variance: number;
  notes: string;
  locked: boolean;
}

export interface PosCreditCustomer {
  id: string;
  name: string;
  phone: string;
}

export interface PosPromoCode {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
}

export interface PosSettings {
  servicePercent: number;
  serviceEnabled?: boolean;
  taxPercent: number;
  taxEnabled?: boolean;
  deliveryCommissionType: 'percent' | 'fixed';
  deliveryCommissionValue: number;
  deliveryCommissionBase: 'total' | 'count';
  managerOverrideLimit: number;
  maxCashierDiscountPercent: number;
  creditCustomers: PosCreditCustomer[];
  promoCodes: PosPromoCode[];
}

export interface PosShiftLock {
  locked: boolean;
  lastClosingId?: string;
  shiftOpenedAt?: string;
}

export interface PosState {
  tables: PosTable[];
  extras: PosExtra[];
  orders: PosOrder[];
  voidLogs: PosVoidLog[];
  holdLogs: PosHoldLog[];
  discountLogs: PosDiscountLog[];
  transferLogs: PosTransferLog[];
  closings: PosShiftClosing[];
  settings: PosSettings;
  shiftLocks: Record<string, PosShiftLock>;
}

export const VOID_REASONS = [
  'خطأ في الطلب',
  'العميل غير رأيه',
  'الصنف خلص',
  'خطأ كاشير',
  'الصنف تأخر',
  'سوء جودة',
  'غيره',
] as const;

export const DEFAULT_POS_PERMISSIONS_BY_ROLE: Record<string, PosUserPermissions> = {
  admin: {
    canOpenHall: true,
    canOpenDelivery: true,
    canVoid: true,
    canDiscount: true,
    maxDiscountPercent: 100,
    canSplit: true,
    canTransfer: true,
    canHold: true,
    canViewVoidReport: true,
    canViewSalesReports: true,
    paymentMethods: { cash: true, visa: true, wallet: true, credit: true },
  },
  owner: {
    canOpenHall: true,
    canOpenDelivery: true,
    canVoid: true,
    canDiscount: true,
    maxDiscountPercent: 100,
    canSplit: true,
    canTransfer: true,
    canHold: true,
    canViewVoidReport: true,
    canViewSalesReports: true,
    paymentMethods: { cash: true, visa: true, wallet: true, credit: true },
  },
  hall_cashier: {
    canOpenHall: true,
    canOpenDelivery: false,
    canVoid: true,
    canDiscount: true,
    maxDiscountPercent: 10,
    canSplit: true,
    canTransfer: true,
    canHold: true,
    canViewVoidReport: false,
    canViewSalesReports: false,
    paymentMethods: { cash: true, visa: true, wallet: true, credit: false },
  },
  delivery_cashier: {
    canOpenHall: false,
    canOpenDelivery: true,
    canVoid: true,
    canDiscount: true,
    maxDiscountPercent: 10,
    canSplit: false,
    canTransfer: false,
    canHold: true,
    canViewVoidReport: false,
    canViewSalesReports: false,
    paymentMethods: { cash: true, visa: true, wallet: true, credit: false },
  },
  cashier: {
    canOpenHall: true,
    canOpenDelivery: true,
    canVoid: true,
    canDiscount: true,
    maxDiscountPercent: 10,
    canSplit: true,
    canTransfer: true,
    canHold: true,
    canViewVoidReport: false,
    canViewSalesReports: false,
    paymentMethods: { cash: true, visa: true, wallet: true, credit: false },
  },
};

export function resolvePosPermissions(user: { role?: string; permissions?: any } | null | undefined): PosUserPermissions {
  const role = String(user?.role || 'customer').toLowerCase();
  if (role === 'admin' || role === 'owner') {
    return DEFAULT_POS_PERMISSIONS_BY_ROLE.admin;
  }
  const base = DEFAULT_POS_PERMISSIONS_BY_ROLE[role] || {
    canOpenHall: false,
    canOpenDelivery: false,
    canVoid: false,
    canDiscount: false,
    maxDiscountPercent: 0,
    canSplit: false,
    canTransfer: false,
    canHold: false,
    canViewVoidReport: false,
    canViewSalesReports: false,
    paymentMethods: { cash: true, visa: false, wallet: false, credit: false },
  };
  const custom = user?.permissions?.pos;
  if (!custom || typeof custom !== 'object') return base;
  return {
    ...base,
    ...custom,
    maxDiscountPercent:
      typeof custom.maxDiscountPercent === 'number'
        ? custom.maxDiscountPercent
        : base.maxDiscountPercent,
    paymentMethods: {
      ...base.paymentMethods,
      ...(custom.paymentMethods || {}),
    },
  };
}
