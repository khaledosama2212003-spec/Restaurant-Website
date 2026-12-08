export type UserRole = 'customer' | 'cashier' | 'admin';

export type OrderStatus = 'new' | 'preparing' | 'delivering' | 'delivered' | 'cancelled';

export type PaymentMethod = 'cash' | 'vodafone_cash' | 'instapay' | 'online_card';

export type PaymentStatus =
  | 'awaiting_payment'
  | 'awaiting_verification'
  | 'verified'
  | 'rejected';

export type LoyaltyRewardType =
  | 'free_order'
  | 'free_meal'
  | 'free_extra'
  | 'discount_50_order'
  | 'discount_50_item';

export interface LoyaltyCard {
  phone: string;
  stamps_count: number;
  is_reward_unlocked: boolean;
  updatedAt: string;
}

export interface LoyaltySettings {
  reward_type: LoyaltyRewardType;
  reward_item_id: string;
  is_active: boolean;
  orders_needed: number;
}

export interface RestaurantSettings {
  whatsappNumber: string;
}

export interface PushNotificationRecord {
  id: string;
  title: string;
  body: string;
  kind: 'custom' | 'new_dish' | 'new_offer' | 'delivering';
  createdAt: string;
  byName?: string;
}

export interface UserAccount {
  uid: string;
  email: string;
  name: string;
  phone: string;
  additionalPhone: string;
  savedAddress: string;
  preferredBranchId: string;
  role: UserRole;
  createdAt: string;
  lastLoginAt: string;
}

export type CategoryId = 'shawarma' | 'western' | 'maria' | 'offers' | 'sides';

export interface MenuItem {
  id: string;
  name: string;
  nameEn?: string;
  desc: string;
  descEn?: string;
  price: number;
  cost?: number;
  category: CategoryId;
  unit: string;
  unitEn?: string;
  popular?: boolean;
  sort: number;
}

export interface CartItem {
  lineId: string;
  productId: string;
  name: string;
  nameEn?: string;
  price: number;
  unit: string;
  unitEn?: string;
  qty: number;
  note: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  nameEn?: string;
  price: number;
  unit: string;
  unitEn?: string;
  qty: number;
  note: string;
}

export interface StatusStepLog {
  status: OrderStatus;
  at: string;
  byUid: string;
  byName: string;
  byRole: UserRole;
  note?: string;
}

export interface PaymentAuditEntry {
  id: string;
  action: 'submitted' | 'verified' | 'rejected' | 'gateway_simulated';
  at: string;
  byUid: string;
  byName: string;
  byRole: UserRole;
  note?: string;
}

export interface Order {
  id: string;
  code: string;
  customerUid: string;
  customerEmail: string;
  customerName: string;
  phone: string;
  additionalPhone?: string;
  writtenAddress: string;
  deliveryLat?: number;
  deliveryLng?: number;
  deliveryMapLink?: string;
  branchId: string;
  branchName: string;
  branchNameEn?: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  loyaltyDiscount: number;
  loyaltyRewardApplied?: string;
  loyaltyRewardAppliedEn?: string;
  loyaltyRewardFreeItem?: string;
  loyaltyRewardFreeItemEn?: string;
  loyaltyRewardUsed: boolean;
  loyaltyStampCounted: boolean;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRefNumber?: string;
  paymentSenderPhone?: string;
  paymentReceiptDataUrl?: string;
  gatewayTransactionRef?: string;
  paymentAuditLogs: PaymentAuditEntry[];
  paymentVerifiedByUid?: string;
  paymentVerifiedByName?: string;
  paymentVerifiedAt?: string;
  paymentRejectionReason?: string;
  status: OrderStatus;
  statusHistory: StatusStepLog[];
  cancelReason?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
  cancelledByRole?: UserRole;
  cancelledAt?: string;
  orderNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Branch {
  id: string;
  name: string;
  nameEn?: string;
  area: string;
  areaEn?: string;
  address: string;
  addressEn?: string;
  hours: string;
  hoursEn?: string;
  branch_lat?: number;
  branch_lng?: number;
  branch_maps_link?: string;
}

export interface CustomerReview {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  source: 'google_maps' | 'website';
  createdAt: string;
}

export interface ExpenseEditLog {
  editedAt: string;
  editedByName: string;
  previousAmount: number;
  newAmount: number;
  previousTitle: string;
  newTitle: string;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  category: 'خامات ومكونات' | 'رواتب وأجور' | 'مرافق وكهرباء' | 'تغليف وتوصيل' | 'صيانة ونثريات';
  date: string; // YYYY-MM-DD
  notes: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  editLogs: ExpenseEditLog[];
}

export interface ShiftClosing {
  id: string;
  date: string; // YYYY-MM-DD
  dayName: string;
  branchId: string;
  branchName: string;
  cashierName: string;
  startTime: string;
  endTime: string;
  openingBalance: number;
  cashSales: number;
  electronicSales: number;
  shiftExpenses: number;
  expectedCash: number;
  actualCash: number;
  variance: number;
  notes: string;
  closedByUid: string;
  closedByName: string;
  closedAt: string;
}

export type AppPage =
  | 'home'
  | 'menu'
  | 'branches'
  | 'cart'
  | 'orders'
  | 'account'
  | 'cashier'
  | 'admin'
  | 'qr';
