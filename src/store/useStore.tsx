import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  BRAND,
  DEFAULT_LOYALTY_SETTINGS,
  DEFAULT_PERMISSIONS_BY_ROLE,
  DEFAULT_RESTAURANT_SETTINGS,
  generateTablesForBranch,
  INITIAL_BRANCHES,
  INITIAL_CATEGORIES,
  INITIAL_COUPONS,
  INITIAL_DELIVERY_ZONES,
  INITIAL_REVIEWS,
  INITIAL_TABLES,
  MENU_ITEMS,
  normalizePhoneKey,
} from '../data/restaurant';
import { calculateOrderTotals, evaluateCoupon } from '../services/paymentController';
import {
  AppPage,
  Branch,
  CartItem,
  CategoryId,
  ColorMode,
  Coupon,
  CustomerReview,
  DeliveryZone,
  Expense,
  ItemRatingRecord,
  LoyaltyCard,
  LoyaltySettings,
  MenuCategory,
  MenuItem,
  Order,
  OrderStatus,
  PaymentAuditEntry,
  PaymentMethod,
  PaymentStatus,
  PermissionKey,
  PushNotificationRecord,
  QrTrackingEntry,
  RestaurantSettings,
  RestaurantTable,
  SavedCustomerProfile,
  ShiftClosing,
  TableReservation,
  ThemeConfig,
  UserAccount,
  UserPermissions,
  UserRole,
} from '../types';
import {
  apiFetch,
  clearAuthToken,
  getAuthToken,
  getGuestEntered,
  resetPwaCachesAndServiceWorkers,
  resizeLogoFileToPngBlobs,
  resizeLogoToPngIcons,
  safeReadJson,
  setAdminLoginNotice,
  setAuthToken,
  setGuestEntered,
  syncManifestDomVersion,
  withBrandingVersion,
} from '../utils/apiAuth';
import { showBrowserNotification } from '../utils/notifications';
import { applyDocumentTheme, DEFAULT_THEME } from '../utils/theme';
import { isRestaurantOpenNow } from '../utils/workingHours';
import { fetchDbSettings } from '../utils/settingsApi';
import { fetchProductsFromDb } from '../utils/d1Api';

const STORAGE_KEY = 'alnimr_app_state_v3';
const LEGACY_STORAGE_KEY = 'getboatk_app_state_v3';
const LEGACY_STORAGE_KEY_V2 = 'getboatk_app_state_v2';
const CHANNEL_NAME = 'alnimr_realtime_sync_v3';
const SAVED_PROFILE_KEY = 'alnimr_saved_customer_profile_v1';
const SAVED_PROFILES_BY_PHONE_KEY = 'alnimr_saved_customers_by_phone_v1';
const SAVE_PREF_KEY = 'alnimr_save_customer_pref_v1';
const PROMPTED_RATING_IDS_KEY = 'alnimr_prompted_rating_ids_v1';

function saveStateToLocalStorage(next: PersistedState) {
  try {
    const { restaurantSettings: _ignored, ...withoutSettings } = next;
    void _ignored;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(withoutSettings));
  } catch {
    // Ignore quota errors
  }
}

interface PersistedState {
  currentUid: string | null;
  adminPassword: string;
  isDefaultAdminPassword: boolean;
  users: Record<string, UserAccount>;
  cart: CartItem[];
  orders: Order[];
  expenses: Expense[];
  shifts: ShiftClosing[];
  categories: MenuCategory[];
  menuItems: MenuItem[];
  branches: Branch[];
  deliveryZones: DeliveryZone[];
  coupons: Coupon[];
  tables: RestaurantTable[];
  reservations: TableReservation[];
  reviews: CustomerReview[];
  itemRatings: Record<string, ItemRatingRecord>;
  loyaltyCards: Record<string, LoyaltyCard>;
  loyaltySettings: LoyaltySettings;
  restaurantSettings: RestaurantSettings;
  notifications: PushNotificationRecord[];
  qrTracking: Record<string, QrTrackingEntry>;
}

export interface LiveAlert {
  id: string;
  type: 'new_order' | 'order_cancelled' | 'new_reservation' | 'order_status';
  title: string;
  detail: string;
  at: string;
  orderId?: string;
  targetPage?: AppPage;
}

export interface PlaceOrderInput {
  customerName: string;
  phone: string;
  additionalPhone?: string;
  whatsappNumber?: string;
  landline?: string;
  orderType?: 'delivery' | 'pickup';
  pickupTime?: string;
  writtenAddress: string;
  deliveryLat?: number;
  deliveryLng?: number;
  deliveryZoneId?: string;
  deliveryEta?: string;
  branchId: string;
  paymentMethod: PaymentMethod;
  paymentRefNumber?: string;
  paymentSenderPhone?: string;
  paymentReceiptDataUrl?: string;
  gatewayTransactionRef?: string;
  couponCode?: string;
  orderNotes?: string;
  deliveryFee: number;
}

interface BranchInput {
  name: string;
  nameEn?: string;
  area: string;
  areaEn?: string;
  address: string;
  addressEn?: string;
  phone?: string;
  landline?: string;
  hours: string;
  hoursEn?: string;
  branch_lat?: number;
  branch_lng?: number;
  branch_maps_link?: string;
}

export interface MenuItemInput {
  name: string;
  nameEn?: string;
  desc: string;
  descEn?: string;
  price: number;
  cost?: number;
  category: CategoryId;
  unit: string;
  unitEn?: string;
  image?: string;
  isAvailable?: boolean;
  stockQuantity?: number;
  popular?: boolean;
  pinnedBestSeller?: boolean;
  bogoOffer?: boolean;
}

export interface CategoryInput {
  name: string;
  nameEn: string;
  subtitle?: string;
  subtitleEn?: string;
  image?: string;
  sort: number;
}

export interface CreateReservationInput {
  customerName: string;
  customerPhone: string;
  extraPhone?: string;
  whatsappNumber?: string;
  branchId: string;
  tableId: string;
  tableCount?: number;
  date: string;
  time: string;
  partySize: number;
  lat?: number;
  lng?: number;
  depositPaymentMethod?: 'vodafone_cash' | 'instapay' | 'visa';
  depositSenderPhone?: string;
  depositSenderName?: string;
  depositProofUrl?: string;
  depositRef?: string;
  notes?: string;
}

const VALID_USER_ROLES: UserRole[] = [
  'owner',
  'admin',
  'cashier',
  'hall_cashier',
  'delivery_cashier',
  'delivery',
  'accountant',
  'sales',
  'warehouse',
  'customer',
];

function isAdminOrOwnerUser(user: { role?: string } | null | undefined): boolean {
  const r = String(user?.role || '').toLowerCase();
  return r === 'admin' || r === 'owner';
}

export function hasPermission(user: UserAccount | null, perm: PermissionKey): boolean {
  if (!user) return false;
  if (isAdminOrOwnerUser(user)) return true;
  return Boolean(user.permissions?.[perm]);
}

interface StoreContextValue {
  currentUser: UserAccount | null;
  usersList: UserAccount[];
  deliveryDrivers: UserAccount[];
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  categories: MenuCategory[];
  menuItems: MenuItem[];
  bestSellerItems: MenuItem[];
  lowStockItems: MenuItem[];
  branches: Branch[];
  deliveryZones: DeliveryZone[];
  coupons: Coupon[];
  tables: RestaurantTable[];
  reservations: TableReservation[];
  myReservations: TableReservation[];
  orders: Order[];
  myOrders: Order[];
  expenses: Expense[];
  shifts: ShiftClosing[];
  reviews: CustomerReview[];
  itemRatings: Record<string, ItemRatingRecord>;
  loyaltyCards: Record<string, LoyaltyCard>;
  loyaltySettings: LoyaltySettings;
  restaurantSettings: RestaurantSettings;
  openStatus: ReturnType<typeof isRestaurantOpenNow>;
  notifications: PushNotificationRecord[];
  liveAlerts: LiveAlert[];
  preselectedBranchId: string;
  setPreselectedBranchId: (branchId: string) => void;
  dismissAlert: (id: string) => void;
  getLoyaltyCardForPhone: (phone: string) => LoyaltyCard;
  canApplyLoyaltyRewardForPhone: (phone: string) => boolean;
  getItemAverageRating: (itemId: string) => { avg: number; count: number };

  // Global Admin Theme, Dark/Light Color Mode & Saved Customer Data
  activeTheme: ThemeConfig;
  colorMode: ColorMode;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
  isUsingDefaultAdminPassword: boolean;
  savedCustomerProfile: SavedCustomerProfile | null;
  saveCustomerPref: boolean;
  setSaveCustomerPref: (enabled: boolean) => void;
  saveCustomerProfileData: (profile: Omit<SavedCustomerProfile, 'updatedAt'>) => void;
  clearSavedCustomerProfile: () => void;
  findSavedProfileByPhone: (phone: string) => SavedCustomerProfile | null;

  // Auth & Profile
  authToken: string | null;
  isGuestSession: boolean;
  authReady: boolean;
  needsNameCompletion: boolean;
  completeProfileName: (
    displayName: string,
    whatsappNumber?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  signInWithCredentials: (
    email: string,
    password: string
  ) => { ok: true; user: UserAccount } | { ok: false; error: string };
  loginWithServer: (
    email: string,
    password: string
  ) => Promise<{ ok: true; user: UserAccount; redirectTo?: string } | { ok: false; error: string }>;
  bootstrapAdminAccount: (payload: {
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ ok: true; user: UserAccount } | { ok: false; error: string }>;
  registerWithServer: (
    email: string,
    password: string,
    name?: string,
    whatsappNumber?: string
  ) => Promise<{ ok: true; user: UserAccount } | { ok: false; error: string }>;
  enterAsGuest: () => Promise<void>;
  signInWithEmail: (
    email: string,
    name?: string,
    provider?: 'email' | 'google'
  ) => UserAccount;
  changeAdminPassword: (
    currentPassword: string,
    newPassword: string
  ) => { ok: boolean; error?: string };
  changeAdminCredentials: (payload: {
    currentPassword: string;
    newEmail: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; email?: string; message?: string; error?: string }>;
  signOut: () => void;
  updateMyProfile: (updates: {
    name: string;
    phone: string;
    additionalPhone: string;
    whatsappNumber?: string;
    landline?: string;
    savedAddress: string;
    preferredBranchId: string;
    lat?: number;
    lng?: number;
  }) => void;

  // Cart
  addToCart: (product: MenuItem, qty: number, note: string) => { ok: boolean; error?: string };
  updateCartItem: (lineId: string, qty: number, note: string) => void;
  removeCartItem: (lineId: string) => void;
  clearCart: () => void;

  // Orders & Ratings
  placeOrder: (input: PlaceOrderInput) => { ok: true; order: Order } | { ok: false; error: string };
  advanceOrderStatus: (
    orderId: string,
    nextStatus: Exclude<OrderStatus, 'cancelled'>
  ) => { ok: boolean; error?: string };
  confirmClosedOrder: (orderId: string) => { ok: boolean; error?: string };
  assignOrderToDelivery: (orderId: string, deliveryUid: string) => { ok: boolean; error?: string };
  confirmOrderWhatsapp: (orderId: string) => void;
  autoCancelExpiredWhatsappOrders: () => { count: number };
  cancelOrder: (orderId: string, reason: string) => { ok: boolean; error?: string };
  verifyOrderPayment: (orderId: string, note?: string) => { ok: boolean; error?: string };
  rejectOrderPayment: (orderId: string, reason: string) => { ok: boolean; error?: string };
  addCustomerReview: (
    rating: number,
    comment: string,
    branchId?: string
  ) => { ok: boolean; error?: string };
  deleteCustomerReview: (reviewId: string) => Promise<{ ok: boolean; error?: string }>;
  submitOrderFoodRating: (
    orderId: string,
    rating: number,
    comment: string
  ) => { ok: boolean; error?: string };
  promptedRatingIds: string[];
  markOrderRatingPrompted: (orderId: string) => void;

  // Categories & Menu CRUD
  addCategory: (input: CategoryInput) => { ok: boolean; error?: string };
  updateCategory: (id: string, input: Partial<CategoryInput>) => { ok: boolean; error?: string };
  deleteCategory: (id: string) => { ok: boolean; error?: string };
  addMenuItem: (input: MenuItemInput) => { ok: boolean; error?: string; item?: MenuItem };
  updateMenuItem: (id: string, updates: Partial<MenuItemInput>) => { ok: boolean; error?: string };
  deleteMenuItem: (id: string) => { ok: boolean; error?: string };
  toggleItemAvailability: (id: string) => { ok: boolean; error?: string };
  toggleItemPinnedBestSeller: (id: string) => { ok: boolean; error?: string };
  toggleItemBogoOffer: (id: string) => { ok: boolean; error?: string };
  updateItemCost: (productId: string, cost: number | undefined) => { ok: boolean; error?: string };

  // Branches & Delivery Zones
  addBranch: (input: BranchInput) => { ok: boolean; error?: string };
  updateBranch: (id: string, input: BranchInput) => { ok: boolean; error?: string };
  deleteBranch: (id: string) => { ok: boolean; error?: string };
  addDeliveryZone: (zone: Omit<DeliveryZone, 'id'>) => { ok: boolean; error?: string };
  updateDeliveryZone: (id: string, updates: Partial<DeliveryZone>) => { ok: boolean; error?: string };
  deleteDeliveryZone: (id: string) => { ok: boolean; error?: string };

  // Coupons
  addCoupon: (coupon: Omit<Coupon, 'id' | 'usedCount'>) => { ok: boolean; error?: string };
  updateCoupon: (id: string, updates: Partial<Coupon>) => { ok: boolean; error?: string };
  deleteCoupon: (id: string) => { ok: boolean; error?: string };

  // Tables & Reservations
  setBranchTablesCount: (branchId: string, count: number) => { ok: boolean; error?: string };
  updateTableDetails: (
    tableId: string,
    updates: Partial<Pick<RestaurantTable, 'status'>>
  ) => { ok: boolean; error?: string };
  createTableReservation: (
    input: CreateReservationInput
  ) => { ok: true; reservation: TableReservation } | { ok: false; error: string };
  confirmTableDeposit: (reservationId: string) => { ok: boolean; error?: string };
  cancelTableReservation: (reservationId: string) => { ok: boolean; error?: string };

  // Finance & Team Permissions
  addExpense: (
    data: Omit<Expense, 'id' | 'createdByUid' | 'createdByName' | 'createdAt' | 'editLogs'>
  ) => { ok: boolean; error?: string };
  editExpense: (
    id: string,
    updates: Pick<Expense, 'title' | 'amount' | 'category' | 'date' | 'notes'>
  ) => { ok: boolean; error?: string };
  deleteExpense: (id: string) => { ok: boolean; error?: string };
  closeShift: (
    data: Omit<ShiftClosing, 'id' | 'closedByUid' | 'closedByName' | 'closedAt'>
  ) => { ok: boolean; error?: string };
  upsertStaffUserByEmail: (
    email: string,
    name: string,
    role: UserRole,
    permissions: UserPermissions,
    password?: string,
    branchId?: string
  ) => Promise<{ ok: boolean; error?: string; message?: string }>;
  deleteStaffUser: (targetUid: string) => Promise<{ ok: boolean; error?: string }>;
  setUserRole: (targetUid: string, role: UserRole) => Promise<{ ok: boolean; error?: string }>;
  updateUserActive: (targetUid: string, active: boolean) => Promise<{ ok: boolean; error?: string }>;
  resetStaffUserPassword: (targetUid: string, newPassword: string) => Promise<{ ok: boolean; error?: string; message?: string }>;
  fetchStaffUsers: () => Promise<void>;
  updateUserPermissions: (
    targetUid: string,
    permissions: UserPermissions
  ) => { ok: boolean; error?: string };

  // Settings, Push & QR Tracking
  qrTracking: Record<string, QrTrackingEntry>;
  recordQrScan: (targetKey: string) => void;
  recordMenuLinkOpen: (targetKey: string) => void;
  updateLoyaltySettings: (updates: Partial<LoyaltySettings>) => { ok: boolean; error?: string };
  updateRestaurantSettings: (
    updates: Partial<RestaurantSettings>
  ) => { ok: boolean; error?: string };
  saveConfigToServer: (
    partialConfig: Partial<RestaurantSettings> & { loyaltySettings?: LoyaltySettings }
  ) => Promise<{ ok: boolean; error?: string }>;
  saveBrandingToServer: (payload: {
    restaurantName: string;
    restaurantNameEn: string;
    logoFile?: File;
    logoUrl?: string;
    restoreDefault?: boolean;
  }) => Promise<{ ok: boolean; brandingVersion?: number; logoUrl?: string | null; error?: string }>;
  deleteBrandingLogo: () => Promise<{ ok: boolean; brandingVersion?: number; error?: string }>;
  saveWelcomeMessageToServer: (
    welcomeMessage: string
  ) => Promise<{ ok: boolean; error?: string }>;
  saveGoogleOAuthSettings: (payload: {
    clientId: string;
    clientSecret?: string;
    clearSecret?: boolean;
  }) => Promise<{
    ok: boolean;
    error?: string;
    googleClientId?: string;
    dbGoogleClientId?: string;
    googleSecretConfigured?: boolean;
    googleOauthConfigured?: boolean;
  }>;
  sendAdminNotification: (title: string, body: string) => { ok: boolean; error?: string };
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
  const cashierUid = 'usr_cashier_main';
  const deliveryUid = 'usr_delivery_main';
  const sampleCustomerUid = 'usr_customer_demo';

  const users: Record<string, UserAccount> = {
    [cashierUid]: {
      uid: cashierUid,
      email: 'cashier@alnimr.eg',
      name: 'محمود الكاشير',
      phone: '01112223334',
      additionalPhone: '',
      savedAddress: 'وسط البلد، القاهرة',
      preferredBranchId: 'downtown',
      role: 'cashier',
      permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.cashier },
      createdAt: isoAtOffset(-8, 10),
      lastLoginAt: isoAtOffset(0, 9),
    },
    [deliveryUid]: {
      uid: deliveryUid,
      email: 'delivery@alnimr.eg',
      name: 'كابتن كريم (دليفري)',
      phone: '01234567890',
      additionalPhone: '',
      savedAddress: 'وسط البلد، القاهرة',
      preferredBranchId: 'downtown',
      role: 'delivery',
      permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.delivery },
      createdAt: isoAtOffset(-6, 10),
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
      permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.customer },
      createdAt: isoAtOffset(-5, 12),
      lastLoginAt: isoAtOffset(0, 11),
    },
  };

  const sampleOrders: Order[] = [
    {
      id: 'ord-seed-1',
      code: 'NIMR_1001',
      customerUid: sampleCustomerUid,
      customerEmail: 'ahmed.guest@example.com',
      customerName: 'أحمد محمود',
      orderType: 'delivery',
      phone: '01098765432',
      additionalPhone: '01223344556',
      writtenAddress: '١٤ شارع قصر النيل، الدور الثالث شقة ٦، بجوار بنك مصر',
      deliveryLat: 30.0478,
      deliveryLng: 31.2385,
      deliveryMapLink: 'https://www.google.com/maps?q=30.0478,31.2385',
      deliveryZoneId: 'zone-downtown',
      deliveryZoneName: 'وسط البلد والزمالك وجاردن سيتي',
      branchId: 'downtown',
      branchName: 'فرع وسط البلد',
      branchNameEn: 'Downtown Branch',
      assignedDeliveryUid: deliveryUid,
      assignedDeliveryName: 'كابتن كريم (دليفري)',
      items: [
        {
          productId: 'sh-arabi-chicken-double',
          name: 'وجبة عربي دجاج دبل',
          nameEn: 'Arabi Chicken Shawarma Meal (Double)',
          price: 175,
          unit: 'وجبة',
          unitEn: 'Meal',
          qty: 1,
          note: 'تحميص زيادة وبدون مخلل',
        },
        {
          productId: 'sh-beef-sandwich',
          name: 'شاورما لحم دمشقي (ساندوتش)',
          nameEn: 'Damascene Beef Shawarma Wrap',
          price: 95,
          unit: 'ساندوتش',
          unitEn: 'Sandwich',
          qty: 1,
          note: 'طحينة زيادة',
        },
      ],
      subtotal: 270,
      deliveryFee: 25,
      loyaltyDiscount: 0,
      loyaltyRewardUsed: false,
      loyaltyStampCounted: true,
      total: 295,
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
      whatsappConfirmed: true,
      isRated: true,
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
      code: 'NIMR_1002',
      customerUid: sampleCustomerUid,
      customerEmail: 'ahmed.guest@example.com',
      customerName: 'خالد النمر',
      orderType: 'delivery',
      phone: '01001234567',
      additionalPhone: '01551234567',
      writtenAddress: '٢٢ شارع عباس العقاد، الدور الخامس، أمام كوك دور، مدينة نصر',
      deliveryLat: 30.0566,
      deliveryLng: 31.3365,
      deliveryMapLink: 'https://www.google.com/maps?q=30.0566,31.3365',
      deliveryZoneId: 'zone-nasr-heliopolis',
      deliveryZoneName: 'مدينة نصر ومصر الجديدة',
      branchId: 'nasr-city',
      branchName: 'فرع مدينة نصر — عباس العقاد',
      branchNameEn: 'Nasr City — Abbas El Akkad',
      assignedDeliveryUid: deliveryUid,
      assignedDeliveryName: 'كابتن كريم (دليفري)',
      items: [
        {
          productId: 'of-lamma-tray',
          name: 'صينية اللمة السورية',
          nameEn: 'Syrian Gathering Tray',
          price: 450,
          unit: 'صينية',
          unitEn: 'Tray',
          qty: 1,
          note: 'إضافة ثومية حارة جانبية',
        },
      ],
      subtotal: 450,
      deliveryFee: 30,
      loyaltyDiscount: 0,
      loyaltyRewardUsed: false,
      loyaltyStampCounted: false,
      total: 480,
      paymentMethod: 'vodafone_cash',
      paymentStatus: 'awaiting_verification',
      paymentRefNumber: 'VF984210',
      paymentSenderPhone: '01001234567',
      paymentAuditLogs: [
        {
          id: 'pa-seed-2',
          action: 'submitted',
          at: isoAtOffset(0, 12),
          byUid: sampleCustomerUid,
          byName: 'خالد النمر',
          byRole: 'customer',
          note: 'تم إرسال بيانات التحويل',
        },
      ],
      status: 'delivering',
      whatsappConfirmed: true,
      statusHistory: [
        {
          status: 'new',
          at: isoAtOffset(0, 12),
          byUid: sampleCustomerUid,
          byName: 'خالد النمر',
          byRole: 'customer',
        },
        {
          status: 'preparing',
          at: isoAtOffset(0, 12),
          byUid: cashierUid,
          byName: 'محمود الكاشير',
          byRole: 'cashier',
        },
        {
          status: 'delivering',
          at: isoAtOffset(0, 13),
          byUid: cashierUid,
          byName: 'محمود الكاشير',
          byRole: 'cashier',
        },
      ],
      createdAt: isoAtOffset(0, 12),
      updatedAt: isoAtOffset(0, 13),
    },
    {
      id: 'ord-seed-3',
      code: 'NIMR_1003',
      customerUid: sampleCustomerUid,
      customerEmail: 'ahmed.guest@example.com',
      customerName: 'أحمد محمود',
      orderType: 'delivery',
      phone: '01098765432',
      writtenAddress: 'شارع الحجاز، روكسي، مصر الجديدة',
      deliveryLat: 30.0915,
      deliveryLng: 31.3168,
      deliveryMapLink: 'https://www.google.com/maps?q=30.0915,31.3168',
      deliveryZoneId: 'zone-nasr-heliopolis',
      deliveryZoneName: 'مدينة نصر ومصر الجديدة',
      branchId: 'heliopolis',
      branchName: 'فرع مصر الجديدة',
      branchNameEn: 'Heliopolis Branch',
      items: [
        {
          productId: 'mr-chicken',
          name: 'ماريا شاورما دجاج',
          nameEn: 'Chicken Shawarma Maria',
          price: 120,
          unit: 'طلب',
          unitEn: 'Order',
          qty: 2,
          note: 'بدون فلفل',
          bogoFreeQty: 2,
        },
      ],
      subtotal: 240,
      deliveryFee: 30,
      loyaltyDiscount: 0,
      loyaltyRewardUsed: false,
      loyaltyStampCounted: true,
      total: 270,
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
      whatsappConfirmed: true,
      isRated: true,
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
      createdByUid: cashierUid,
      createdByName: 'محمود الكاشير',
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
      createdByUid: cashierUid,
      createdByName: 'محمود الكاشير',
      createdAt: isoAtOffset(-1, 11),
      editLogs: [],
    },
  ];

  const initialRatings: Record<string, ItemRatingRecord> = {
    'sh-chicken-sandwich': { itemId: 'sh-chicken-sandwich', totalScore: 98, count: 20 },
    'sh-arabi-chicken-single': { itemId: 'sh-arabi-chicken-single', totalScore: 74, count: 15 },
    'mr-chicken': { itemId: 'mr-chicken', totalScore: 60, count: 12 },
    'of-lamma-tray': { itemId: 'of-lamma-tray', totalScore: 45, count: 9 },
  };

  return {
    currentUid: null,
    adminPassword: '',
    isDefaultAdminPassword: false,
    users,
    cart: [],
    orders: sampleOrders,
    expenses: sampleExpenses,
    shifts: [],
    categories: INITIAL_CATEGORIES,
    menuItems: MENU_ITEMS,
    branches: INITIAL_BRANCHES,
    deliveryZones: INITIAL_DELIVERY_ZONES,
    coupons: INITIAL_COUPONS,
    tables: INITIAL_TABLES,
    reservations: [],
    reviews: INITIAL_REVIEWS,
    itemRatings: initialRatings,
    loyaltyCards: {
      '01098765432': {
        phone: '01098765432',
        stamps_count: 2,
        is_reward_unlocked: false,
        updatedAt: isoAtOffset(-1, 18),
      },
    },
    loyaltySettings: DEFAULT_LOYALTY_SETTINGS,
    restaurantSettings: DEFAULT_RESTAURANT_SETTINGS,
    notifications: [],
    qrTracking: {},
  };
}

function loadState(): PersistedState {
  const initial = buildInitialState();
  try {
    const rawV3 = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<PersistedState>;
      if (parsed && parsed.users && Array.isArray(parsed.orders)) {
        const usersMerged: Record<string, UserAccount> = {};
        for (const [uid, u] of Object.entries(parsed.users)) {
          usersMerged[uid] = {
            ...u,
            permissions: u.permissions ?? { ...DEFAULT_PERMISSIONS_BY_ROLE[u.role || 'customer'] },
          };
        }
        const mergedUsersAll = { ...initial.users, ...usersMerged };
        const rawRest = parsed.restaurantSettings ?? ({} as Partial<RestaurantSettings>);
        const migratedHotline =
          !rawRest.hotline || rawRest.hotline.trim() === '17514'
            ? BRAND.hotline
            : rawRest.hotline;
        return {
          ...initial,
          ...parsed,
          adminPassword: parsed.adminPassword || '',
          isDefaultAdminPassword: Boolean(parsed.isDefaultAdminPassword),
          users: mergedUsersAll,
          categories:
            Array.isArray(parsed.categories) && parsed.categories.length > 0
              ? parsed.categories
              : initial.categories,
          menuItems:
            Array.isArray(parsed.menuItems) && parsed.menuItems.length > 0
              ? parsed.menuItems
              : initial.menuItems,
          branches:
            Array.isArray(parsed.branches) && parsed.branches.length > 0
              ? parsed.branches
              : initial.branches,
          deliveryZones: Array.isArray(parsed.deliveryZones)
            ? parsed.deliveryZones
            : initial.deliveryZones,
          coupons: Array.isArray(parsed.coupons) ? parsed.coupons : initial.coupons,
          tables:
            Array.isArray(parsed.tables) && parsed.tables.length > 0
              ? parsed.tables
              : initial.tables,
          reservations: Array.isArray(parsed.reservations) ? parsed.reservations : [],
          itemRatings: parsed.itemRatings ?? initial.itemRatings,
          loyaltyCards: parsed.loyaltyCards ?? initial.loyaltyCards,
          loyaltySettings: { ...initial.loyaltySettings, ...(parsed.loyaltySettings ?? {}) },
          restaurantSettings: {
            ...initial.restaurantSettings,
            ...rawRest,
            // Core settings always come from GET /api/settings (D1), never stale localStorage
            whatsappNumber: initial.restaurantSettings.whatsappNumber,
            heroTitleAr: initial.restaurantSettings.heroTitleAr,
            hotline: initial.restaurantSettings.hotline,
            logoUrl: undefined,
            paymentMethods: {
              ...initial.restaurantSettings.paymentMethods,
              ...(rawRest.paymentMethods ?? {}),
            },
            socialLinks: {
              ...initial.restaurantSettings.socialLinks,
              ...(rawRest.socialLinks ?? {}),
            },
            workingHours: {
              ...initial.restaurantSettings.workingHours,
              ...(rawRest.workingHours ?? {}),
            },
            rolePermissions: rawRest.rolePermissions || initial.restaurantSettings.rolePermissions,
            paymentGateways: rawRest.paymentGateways || initial.restaurantSettings.paymentGateways,
            notificationTemplates:
              rawRest.notificationTemplates || initial.restaurantSettings.notificationTemplates,
            themeCustomizedV2: Boolean(rawRest.themeCustomizedV2),
            globalTheme:
              rawRest.themeCustomizedV2 && rawRest.globalTheme
                ? rawRest.globalTheme
                : DEFAULT_THEME,
          },
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          qrTracking: parsed.qrTracking && typeof parsed.qrTracking === 'object' ? parsed.qrTracking : {},
        };
      }
    }

    const rawV2 = localStorage.getItem(LEGACY_STORAGE_KEY_V2);
    if (rawV2) {
      const p2 = JSON.parse(rawV2) as Record<string, unknown>;
      const legacyCustom = Array.isArray(p2.customMenuItems) ? (p2.customMenuItems as MenuItem[]) : [];
      const legacyCosts = (p2.itemCosts as Record<string, number>) ?? {};
      const mergedItems = [...MENU_ITEMS, ...legacyCustom].map((it) => ({
        ...it,
        isAvailable: it.isAvailable ?? true,
        stockQuantity: typeof it.stockQuantity === 'number' ? it.stockQuantity : -1,
        cost: legacyCosts[it.id] ?? it.cost,
      }));
      return {
        ...initial,
        menuItems: mergedItems,
        branches:
          Array.isArray(p2.branches) && (p2.branches as Branch[]).length > 0
            ? (p2.branches as Branch[])
            : initial.branches,
        orders: Array.isArray(p2.orders) ? (p2.orders as Order[]) : initial.orders,
        loyaltyCards:
          (p2.loyaltyCards as Record<string, LoyaltyCard>) ?? initial.loyaltyCards,
        loyaltySettings: {
          ...initial.loyaltySettings,
          ...((p2.loyaltySettings as Partial<LoyaltySettings>) ?? {}),
        },
        restaurantSettings: {
          ...initial.restaurantSettings,
          ...((p2.restaurantSettings as Partial<RestaurantSettings>) ?? {}),
          whatsappNumber: initial.restaurantSettings.whatsappNumber,
          heroTitleAr: initial.restaurantSettings.heroTitleAr,
          hotline: initial.restaurantSettings.hotline,
          logoUrl: undefined,
        },
      };
    }
  } catch {
    // ignore corrupted storage
  }
  return initial;
}

function playNotificationBeep(kind: 'new' | 'cancel') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

function loadSavedProfile(): SavedCustomerProfile | null {
  try {
    const raw = localStorage.getItem(SAVED_PROFILE_KEY);
    return raw ? (JSON.parse(raw) as SavedCustomerProfile) : null;
  } catch {
    return null;
  }
}

function loadSavePref(): boolean {
  try {
    const raw = localStorage.getItem(SAVE_PREF_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

const COLOR_MODE_KEY = 'gb_color_mode_v1';

function loadColorMode(): ColorMode {
  try {
    return localStorage.getItem(COLOR_MODE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

const PLACED_ORDER_IDS_KEY = 'gb_placed_order_ids_v1';

function loadPlacedOrderIds(): Set<string> {
  try {
    const raw = sessionStorage.getItem(PLACED_ORDER_IDS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

type RealtimeOrderEvent =
  | {
      type: 'order:created';
      eventId: string;
      senderClientId: string;
      order: Order;
    }
  | {
      type: 'order:status_changed';
      eventId: string;
      senderClientId: string;
      order: Order;
      previousStatus: OrderStatus;
      nextStatus: OrderStatus;
    }
  | {
      type: 'order:updated';
      eventId: string;
      senderClientId: string;
      order: Order;
    }
  | {
      type: 'reservation:created';
      eventId: string;
      senderClientId: string;
      reservation: TableReservation;
    };

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [liveAlerts, setLiveAlerts] = useState<LiveAlert[]>([]);
  const [preselectedBranchId, setPreselectedBranchId] = useState<string>('downtown');
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [savedCustomerProfile, setSavedCustomerProfile] = useState<SavedCustomerProfile | null>(() =>
    loadSavedProfile()
  );
  const [saveCustomerPref, setSaveCustomerPrefState] = useState<boolean>(() => loadSavePref());
  const [colorMode, setColorModeState] = useState<ColorMode>(() => loadColorMode());
  const [authToken, setAuthTokenState] = useState<string | null>(() => getAuthToken());
  const [isGuestSession, setIsGuestSession] = useState<boolean>(() => getGuestEntered());
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [needsNameCompletion, setNeedsNameCompletion] = useState<boolean>(false);
  const [promptedRatingIds, setPromptedRatingIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(PROMPTED_RATING_IDS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const channelRef = useRef<BroadcastChannel | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const clientIdRef = useRef<string>(
    `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const handledEventIdsRef = useRef<Set<string>>(new Set());
  const placedOrderIdsRef = useRef<Set<string>>(loadPlacedOrderIds());
  const currentUserRef = useRef<UserAccount | null>(null);
  const savedProfileRef = useRef<SavedCustomerProfile | null>(savedCustomerProfile);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const dispatchPush = (title: string, body: string, tag?: string) => {
    void showBrowserNotification(title, body, tag);
  };

  const pushLiveAlert = (alert: LiveAlert, beepKind: 'new' | 'cancel' = 'new') => {
    setLiveAlerts((prev) => {
      if (prev.some((a) => a.id === alert.id)) return prev;
      return [alert, ...prev].slice(0, 6);
    });
    playNotificationBeep(beepKind);
  };

  const handleIncomingRealtimeEvent = (evt: RealtimeOrderEvent) => {
    if (!evt || !evt.eventId) return;
    if (handledEventIdsRef.current.has(evt.eventId)) return;
    handledEventIdsRef.current.add(evt.eventId);
    if (handledEventIdsRef.current.size > 250) {
      const oldest = handledEventIdsRef.current.values().next().value;
      if (oldest) handledEventIdsRef.current.delete(oldest);
    }

    const isOwnSender = evt.senderClientId === clientIdRef.current;
    const user = currentUserRef.current;
    const savedProf = savedProfileRef.current;
    const isCashierOrAdmin = Boolean(
      user &&
        (isAdminOrOwnerUser(user) ||
          user.role === 'cashier' ||
          user.role === 'hall_cashier' ||
          user.role === 'delivery_cashier' ||
          user.permissions?.viewOrders)
    );

    if (evt.type === 'order:created') {
      setState((prev) => {
        if (prev.orders.some((o) => o.id === evt.order.id)) return prev;
        const next: PersistedState = {
          ...prev,
          orders: [evt.order, ...prev.orders],
        };
        saveStateToLocalStorage(next);
        return next;
      });

      if (!isOwnSender && isCashierOrAdmin) {
        const title = `طلب جديد وصل! ${evt.order.code}`;
        const detail = `${evt.order.customerName} · ${evt.order.branchName} · ${evt.order.total} ج.م`;
        pushLiveAlert(
          {
            id: `alt_${evt.eventId}`,
            type: 'new_order',
            title,
            detail,
            at: evt.order.createdAt,
            orderId: evt.order.id,
            targetPage: user?.role === 'cashier' ? 'cashier' : 'admin',
          },
          'new'
        );
        dispatchPush(title, detail, `new-order-${evt.order.id}`);
      }
      return;
    }

    if (evt.type === 'order:status_changed') {
      setState((prev) => {
        const exists = prev.orders.some((o) => o.id === evt.order.id);
        const nextOrders = exists
          ? prev.orders.map((o) => (o.id === evt.order.id ? evt.order : o))
          : [evt.order, ...prev.orders];
        const next: PersistedState = { ...prev, orders: nextOrders };
        saveStateToLocalStorage(next);
        return next;
      });

      const myUserPhone = user?.phone ? normalizePhoneKey(user.phone) : '';
      const mySavedPhone = savedProf?.phone ? normalizePhoneKey(savedProf.phone) : '';
      const ordPhone = normalizePhoneKey(evt.order.phone);
      const isMatchingCustomer = Boolean(
        (user && evt.order.customerUid === user.uid) ||
          (myUserPhone && ordPhone && myUserPhone === ordPhone) ||
          (mySavedPhone && ordPhone && mySavedPhone === ordPhone) ||
          placedOrderIdsRef.current.has(evt.order.id)
      );

      if (!isOwnSender && isMatchingCustomer) {
        const statusCopy: Partial<
          Record<OrderStatus, { title: string; detail: string; kind: 'new' | 'cancel' }>
        > = {
          preparing: {
            title: `جاري تجهيز طلبك ${evt.order.code}`,
            detail: `بدأ المطبخ في تحضير طلبك في ${evt.order.branchName}`,
            kind: 'new',
          },
          delivering: {
            title: `طلبك ${evt.order.code} في الطريق إليك`,
            detail: `${
              evt.order.assignedDeliveryName ? `مع ${evt.order.assignedDeliveryName} · ` : ''
            }المندوب خرج بالطلب وسيصل قريباً`,
            kind: 'new',
          },
          delivered: {
            title: `تم توصيل طلبك ${evt.order.code} بنجاح`,
            detail: `بالهنا والشفا من ${BRAND.name}!`,
            kind: 'new',
          },
          cancelled: {
            title: `تم إلغاء الطلب ${evt.order.code}`,
            detail: evt.order.cancelReason
              ? `السبب: ${evt.order.cancelReason}`
              : 'تم إلغاء الطلب.',
            kind: 'cancel',
          },
        };

        const copy = statusCopy[evt.nextStatus];
        if (copy) {
          pushLiveAlert(
            {
              id: `alt_${evt.eventId}`,
              type: evt.nextStatus === 'cancelled' ? 'order_cancelled' : 'order_status',
              title: copy.title,
              detail: copy.detail,
              at: evt.order.updatedAt,
              orderId: evt.order.id,
              targetPage: 'orders',
            },
            copy.kind
          );
          dispatchPush(
            `${BRAND.name} · ${copy.title}`,
            copy.detail,
            `order-${evt.order.id}-${evt.nextStatus}`
          );
        }
      } else if (!isOwnSender && evt.nextStatus === 'cancelled' && isCashierOrAdmin) {
        const title = `تم إلغاء الطلب ${evt.order.code}`;
        const detail = evt.order.cancelReason
          ? `السبب: ${evt.order.cancelReason}`
          : 'تم إلغاء الطلب بواسطة العميل';
        pushLiveAlert(
          {
            id: `alt_${evt.eventId}`,
            type: 'order_cancelled',
            title,
            detail,
            at: evt.order.updatedAt,
            orderId: evt.order.id,
            targetPage: user?.role === 'cashier' ? 'cashier' : 'admin',
          },
          'cancel'
        );
        dispatchPush(title, detail, `order-cancel-${evt.order.id}`);
      }
      return;
    }

    if (evt.type === 'order:updated') {
      let wasNewlyAssigned = false;
      setState((prev) => {
        const existing = prev.orders.find((o) => o.id === evt.order.id);
        if (
          user?.role === 'delivery' &&
          evt.order.assignedDeliveryUid === user.uid &&
          existing?.assignedDeliveryUid !== user.uid
        ) {
          wasNewlyAssigned = true;
        }
        const exists = Boolean(existing);
        const nextOrders = exists
          ? prev.orders.map((o) => (o.id === evt.order.id ? evt.order : o))
          : [evt.order, ...prev.orders];
        const next: PersistedState = { ...prev, orders: nextOrders };
        saveStateToLocalStorage(next);
        return next;
      });
      if (!isOwnSender && wasNewlyAssigned) {
        const title = `طلب توصيل جديد ${evt.order.code}`;
        const detail = `${evt.order.customerName} · ${evt.order.writtenAddress}`;
        pushLiveAlert(
          {
            id: `alt_${evt.eventId}`,
            type: 'new_order',
            title,
            detail,
            at: evt.order.updatedAt,
            orderId: evt.order.id,
            targetPage: 'cashier',
          },
          'new'
        );
        dispatchPush(title, detail, `assign-${evt.order.id}`);
      }
      return;
    }

    if (evt.type === 'reservation:created') {
      setState((prev) => {
        if (prev.reservations.some((r) => r.id === evt.reservation.id)) return prev;
        const next: PersistedState = {
          ...prev,
          reservations: [evt.reservation, ...prev.reservations],
        };
        saveStateToLocalStorage(next);
        return next;
      });
      if (!isOwnSender && isCashierOrAdmin) {
        const title = `حجز طاولة ${evt.reservation.code}`;
        const detail = `${evt.reservation.customerName} · ${evt.reservation.branchName} · طاولة #${evt.reservation.tableNumber}`;
        pushLiveAlert(
          {
            id: `alt_${evt.eventId}`,
            type: 'new_reservation',
            title,
            detail,
            at: evt.reservation.createdAt,
            targetPage: user?.role === 'cashier' ? 'cashier' : 'admin',
          },
          'new'
        );
        dispatchPush(title, detail, `res-${evt.reservation.id}`);
      }
    }
  };

  const emitRealtimeEvent = (evt: RealtimeOrderEvent) => {
    handledEventIdsRef.current.add(evt.eventId);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify(evt));
      } catch {
        // ignore send errors
      }
    }
  };

  const persistAndBroadcast = (
    updater: (prev: PersistedState) => PersistedState,
    alertToBroadcast?: LiveAlert,
    pushPayload?: { title: string; body: string; tag?: string },
    realtimeEvent?: RealtimeOrderEvent
  ) => {
    setState((prev) => {
      const next = updater(prev);
      saveStateToLocalStorage(next);
      if (channelRef.current) {
        channelRef.current.postMessage({
          state: next,
          alert: alertToBroadcast ?? null,
          push: pushPayload ?? null,
          realtimeEvent: realtimeEvent ?? null,
        });
      }
      return next;
    });
    if (realtimeEvent) {
      emitRealtimeEvent(realtimeEvent);
    }
    if (alertToBroadcast) {
      pushLiveAlert(
        alertToBroadcast,
        alertToBroadcast.type === 'order_cancelled' ? 'cancel' : 'new'
      );
    }
    if (pushPayload) {
      dispatchPush(pushPayload.title, pushPayload.body, pushPayload.tag);
    }
  };

  const sendWsRegister = (
    ws: WebSocket | null,
    user: UserAccount | null,
    savedProf: SavedCustomerProfile | null,
    ordersList: Order[]
  ) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const myUserPhone = user?.phone ? normalizePhoneKey(user.phone) : '';
    const mySavedPhone = savedProf?.phone ? normalizePhoneKey(savedProf.phone) : '';
    const phones = new Set<string>();
    const orderIds = new Set<string>(placedOrderIdsRef.current);
    if (myUserPhone) phones.add(myUserPhone);
    if (mySavedPhone) phones.add(mySavedPhone);
    for (const o of ordersList) {
      const ordPhone = normalizePhoneKey(o.phone);
      const matches =
        (user && o.customerUid === user.uid) ||
        (myUserPhone && ordPhone === myUserPhone) ||
        (mySavedPhone && ordPhone === mySavedPhone);
      if (matches) {
        orderIds.add(o.id);
        if (ordPhone) phones.add(ordPhone);
      }
    }
    try {
      ws.send(
        JSON.stringify({
          type: 'register',
          clientId: clientIdRef.current,
          role: user?.role || 'guest',
          uid: user?.uid || '',
          phones: Array.from(phones),
          orderIds: Array.from(orderIds),
        })
      );
    } catch {
      // ignore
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
          currentUid: prev.currentUid,
          cart: prev.cart,
        }));
      }
      if (event.data?.realtimeEvent) {
        handleIncomingRealtimeEvent(event.data.realtimeEvent as RealtimeOrderEvent);
      }
      if (event.data?.alert) {
        const incomingAlert: LiveAlert = event.data.alert;
        pushLiveAlert(
          incomingAlert,
          incomingAlert.type === 'order_cancelled' ? 'cancel' : 'new'
        );
      }
      if (event.data?.push) {
        const p = event.data.push as { title: string; body: string; tag?: string };
        dispatchPush(p.title, p.body, p.tag);
      }
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    let disposed = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws`;
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        attempt = 0;
        sendWsRegister(socket, currentUserRef.current, savedProfileRef.current, state.orders);
      };

      socket.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as RealtimeOrderEvent | { type: string };
          if (
            msg &&
            (msg.type === 'order:created' ||
              msg.type === 'order:status_changed' ||
              msg.type === 'order:updated' ||
              msg.type === 'reservation:created')
          ) {
            handleIncomingRealtimeEvent(msg as RealtimeOrderEvent);
          }
        } catch {
          // ignore invalid frame
        }
      };

      socket.onclose = () => {
        if (wsRef.current === socket) {
          wsRef.current = null;
        }
        if (!disposed) {
          attempt += 1;
          const delay = Math.min(10_000, 1000 * attempt);
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };

      socket.onerror = () => {
        try {
          socket.close();
        } catch {
          // ignore
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeTheme: ThemeConfig = useMemo(
    () => state.restaurantSettings.globalTheme || DEFAULT_THEME,
    [state.restaurantSettings.globalTheme]
  );

  const setColorMode = (mode: ColorMode) => {
    setColorModeState(mode);
    try {
      localStorage.setItem(COLOR_MODE_KEY, mode);
    } catch {
      // ignore
    }
  };

  const toggleColorMode = () => {
    setColorMode(colorMode === 'dark' ? 'light' : 'dark');
  };

  useEffect(() => {
    applyDocumentTheme(activeTheme, colorMode);
  }, [activeTheme, colorMode]);

  useEffect(() => {
    const arName = state.restaurantSettings.heroTitleAr?.trim() || BRAND.name;
    const enName = state.restaurantSettings.heroTitleEn?.trim() || BRAND.englishName;
    document.title = `${arName} — ${enName}`;
  }, [state.restaurantSettings.heroTitleAr, state.restaurantSettings.heroTitleEn]);

  // Hydrate public settings + extended config + reviews + ?token= & silent /api/auth/refresh
  useEffect(() => {
    let active = true;

    const bootstrapSessionAndSettings = async () => {
      try {
        const [settingsRes, configRes, reviewsRes, tablesRes, dbSettingsRes, dbProductsRes] = await Promise.all([
          fetch('/api/settings/public', { cache: 'no-store' }),
          fetch('/api/config/public', { cache: 'no-store' }),
          fetch('/api/reviews', { cache: 'no-store' }),
          fetch('/api/tables', { cache: 'no-store' }),
          fetchDbSettings(),
          fetchProductsFromDb(),
        ]);

        if (configRes.ok && active) {
          const cfgData = (await configRes.json()) as { ok?: boolean; config?: Record<string, unknown> };
          if (cfgData.ok && cfgData.config) {
            const c = cfgData.config;
            setState((prev) => ({
              ...prev,
              loyaltySettings: c.loyaltySettings
                ? { ...prev.loyaltySettings, ...(c.loyaltySettings as Partial<LoyaltySettings>) }
                : prev.loyaltySettings,
              restaurantSettings: {
                ...prev.restaurantSettings,
                ...(c as Partial<RestaurantSettings>),
                socialLinks: {
                  ...prev.restaurantSettings.socialLinks,
                  ...((c.socialLinks as Partial<RestaurantSettings['socialLinks']>) || {}),
                },
              },
            }));
          }
        }

        if (settingsRes.ok && active) {
          const data = (await settingsRes.json()) as {
            ok?: boolean;
            welcome_message?: string;
            restaurant_name?: string;
            restaurant_name_en?: string;
            logo_url?: string | null;
            branding_version?: number;
            hotline?: string;
            whatsapp_number?: string;
            facebook_enabled?: number | boolean;
            facebook_url?: string;
            instagram_enabled?: number | boolean;
            instagram_url?: string;
            tiktok_enabled?: number | boolean;
            tiktok_url?: string;
            youtube_enabled?: number | boolean;
            youtube_url?: string;
            telegram_enabled?: number | boolean;
            telegram_url?: string;
            google_client_id?: string;
            db_google_client_id?: string;
            google_secret_configured?: boolean;
            google_env_configured?: boolean;
            google_oauth_configured?: boolean;
          };
          if (data.ok) {
            const ver = Number(data.branding_version || 1);
            syncManifestDomVersion(ver);
            const serverLogoUrl =
              data.logo_url && String(data.logo_url).trim()
                ? withBrandingVersion(String(data.logo_url).trim(), ver)
                : undefined;
            setState((prev) => ({
              ...prev,
              restaurantSettings: {
                ...prev.restaurantSettings,
                welcomeMessageAr:
                  data.welcome_message || prev.restaurantSettings.welcomeMessageAr || 'أهلا بيك في مطعم النمر',
                heroTitleAr: data.restaurant_name || prev.restaurantSettings.heroTitleAr,
                heroTitleEn: data.restaurant_name_en || prev.restaurantSettings.heroTitleEn,
                logoUrl: serverLogoUrl,
                brandingVersion: ver,
                googleClientId:
                  data.google_client_id !== undefined
                    ? String(data.google_client_id)
                    : prev.restaurantSettings.googleClientId,
                dbGoogleClientId:
                  data.db_google_client_id !== undefined
                    ? String(data.db_google_client_id)
                    : prev.restaurantSettings.dbGoogleClientId,
                googleSecretConfigured:
                  data.google_secret_configured !== undefined
                    ? Boolean(data.google_secret_configured)
                    : prev.restaurantSettings.googleSecretConfigured,
                googleEnvConfigured:
                  data.google_env_configured !== undefined
                    ? Boolean(data.google_env_configured)
                    : prev.restaurantSettings.googleEnvConfigured,
                googleOauthConfigured:
                  data.google_oauth_configured !== undefined
                    ? Boolean(data.google_oauth_configured)
                    : prev.restaurantSettings.googleOauthConfigured,
                hotline: data.hotline || prev.restaurantSettings.hotline,
                whatsappNumber: data.whatsapp_number || prev.restaurantSettings.whatsappNumber,
                socialLinks: {
                  ...prev.restaurantSettings.socialLinks,
                  facebookEnabled:
                    data.facebook_enabled !== undefined
                      ? Boolean(Number(data.facebook_enabled))
                      : prev.restaurantSettings.socialLinks.facebookEnabled,
                  facebook:
                    data.facebook_url !== undefined
                      ? String(data.facebook_url)
                      : prev.restaurantSettings.socialLinks.facebook,
                  instagramEnabled:
                    data.instagram_enabled !== undefined
                      ? Boolean(Number(data.instagram_enabled))
                      : prev.restaurantSettings.socialLinks.instagramEnabled,
                  instagram:
                    data.instagram_url !== undefined
                      ? String(data.instagram_url)
                      : prev.restaurantSettings.socialLinks.instagram,
                  tiktokEnabled:
                    data.tiktok_enabled !== undefined
                      ? Boolean(Number(data.tiktok_enabled))
                      : prev.restaurantSettings.socialLinks.tiktokEnabled,
                  tiktok:
                    data.tiktok_url !== undefined
                      ? String(data.tiktok_url)
                      : prev.restaurantSettings.socialLinks.tiktok,
                  youtubeEnabled:
                    data.youtube_enabled !== undefined
                      ? Boolean(Number(data.youtube_enabled))
                      : prev.restaurantSettings.socialLinks.youtubeEnabled,
                  youtube:
                    data.youtube_url !== undefined
                      ? String(data.youtube_url)
                      : prev.restaurantSettings.socialLinks.youtube,
                  telegramEnabled:
                    data.telegram_enabled !== undefined
                      ? Boolean(Number(data.telegram_enabled))
                      : prev.restaurantSettings.socialLinks.telegramEnabled,
                  telegram:
                    data.telegram_url !== undefined
                      ? String(data.telegram_url)
                      : prev.restaurantSettings.socialLinks.telegram,
                },
              },
            }));
          }
        }

        if (dbSettingsRes.ok && dbSettingsRes.settings && active) {
          const s = dbSettingsRes.settings;
          setState((prev) => ({
            ...prev,
            restaurantSettings: {
              ...prev.restaurantSettings,
              whatsappNumber: s.whatsapp_number || prev.restaurantSettings.whatsappNumber,
              heroTitleAr: s.restaurant_name || prev.restaurantSettings.heroTitleAr,
              hotline: s.restaurant_phone || prev.restaurantSettings.hotline,
              logoUrl: s.logo_url ? s.logo_url : prev.restaurantSettings.logoUrl,
              vodafoneCashNumber: s.vodafone_cash_number || prev.restaurantSettings.vodafoneCashNumber,
              instaPayNumber: s.instapay_handle || prev.restaurantSettings.instaPayNumber,
            },
          }));
        }

        if (tablesRes.ok && active) {
          const tblData = (await tablesRes.json()) as {
            ok?: boolean;
            tables?: Array<{ id: string; branch_id: string; table_number: number; status: string }>;
          };
          if (tblData.ok && Array.isArray(tblData.tables) && tblData.tables.length > 0) {
            const byBranch = new Map<string, RestaurantTable[]>();
            for (const row of tblData.tables) {
              const list = byBranch.get(row.branch_id) || [];
              list.push({
                id: row.id,
                branchId: row.branch_id,
                tableNumber: Number(row.table_number),
                status: row.status === 'reserved' ? 'reserved' : 'available',
              });
              byBranch.set(row.branch_id, list);
            }
            setState((prev) => ({
              ...prev,
              tables: [
                ...prev.tables.filter((t) => !byBranch.has(t.branchId)),
                ...Array.from(byBranch.values()).flat(),
              ],
            }));
          }
        }

        if (dbProductsRes.ok && Array.isArray(dbProductsRes.products) && dbProductsRes.products.length > 0 && active) {
          const fromDb = dbProductsRes.products.map((p): MenuItem => ({
            id: p.id,
            name: p.name_ar || p.name,
            nameEn: p.name_en || p.nameEn || p.name_ar || p.name,
            desc: p.desc || '',
            descEn: p.descEn || '',
            price: Number(p.price) || 0,
            cost: p.cost,
            unit: p.unit || '',
            category: (p.category as CategoryId) || 'mains',
            image: p.image || '',
            stockQuantity: typeof p.stockQuantity === 'number' ? p.stockQuantity : -1,
            isAvailable: p.isAvailable !== false,
            pinnedBestSeller: Boolean(p.pinnedBestSeller),
            bogoOffer: Boolean(p.bogoOffer),
            sort: 0,
          }));
          setState((prev) => {
            const byId = new Map(prev.menuItems.map((m) => [m.id, m]));
            for (const item of fromDb) {
              byId.set(item.id, { ...(byId.get(item.id) || item), ...item });
            }
            return { ...prev, menuItems: Array.from(byId.values()) };
          });
        }

        if (reviewsRes.ok && active) {
          const revData = (await reviewsRes.json()) as {
            ok?: boolean;
            reviews?: Array<{
              id: string;
              author_name: string;
              branch_id?: string;
              branch_name?: string;
              rating: number;
              comment: string;
              google_link?: string;
              order_id?: string;
              source: string;
              created_at: string;
            }>;
          };
          if (revData.ok && Array.isArray(revData.reviews) && revData.reviews.length > 0) {
            const serverReviews: CustomerReview[] = revData.reviews.map((r) => ({
              id: r.id,
              authorName: r.author_name,
              branchId: r.branch_id || undefined,
              branchName: r.branch_name || undefined,
              rating: r.rating,
              comment: r.comment,
              orderId: r.order_id || undefined,
              googleLink: r.google_link || undefined,
              source: (r.source as CustomerReview['source']) || 'website',
              createdAt: r.created_at,
            }));
            setState((prev) => {
              const existingIds = new Set(serverReviews.map((r) => r.id));
              const merged = [
                ...serverReviews,
                ...prev.reviews.filter((r) => !existingIds.has(r.id)),
              ];
              return { ...prev, reviews: merged };
            });
          }
        }
      } catch {
        // Keep local defaults if offline
      }

      // Check URL ?token= & ?needs_name=1 from Google OAuth redirect
      let tokenToVerify = getAuthToken();
      let urlNeedsName = false;
      try {
        const urlObj = new URL(window.location.href);
        const tokenParam = urlObj.searchParams.get('token');
        urlNeedsName = urlObj.searchParams.get('needs_name') === '1';
        if (tokenParam) {
          setAuthToken(tokenParam);
          setAuthTokenState(tokenParam);
          tokenToVerify = tokenParam;
          urlObj.searchParams.delete('token');
          urlObj.searchParams.delete('needs_name');
          window.history.replaceState({}, '', `${urlObj.pathname}${urlObj.search}${urlObj.hash}`);
        }
      } catch {
        // ignore URL parse issues
      }

      if (tokenToVerify) {
        try {
          let meRes = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${tokenToVerify}` },
          });
          type MeResponsePayload = {
            ok?: boolean;
            token?: string;
            user?: {
              uid: string;
              email: string;
              name: string;
              role: string;
              provider?: string;
              whatsappNumber?: string;
              displayNameSet?: boolean;
            };
          };
          let meData: MeResponsePayload | null = null;

          if (meRes.ok) {
            meData = (await meRes.json()) as MeResponsePayload;
          } else if (meRes.status === 401) {
            // Silent refresh with grace period so session persists
            const refRes = await fetch('/api/auth/refresh', {
              method: 'POST',
              headers: { Authorization: `Bearer ${tokenToVerify}` },
            });
            if (refRes.ok) {
              meData = (await refRes.json()) as MeResponsePayload;
              if (meData?.token) {
                setAuthToken(meData.token);
                setAuthTokenState(meData.token);
              }
            }
          }

          if (meData?.ok && meData.user && active) {
            const serverUser = meData.user;
            if (serverUser.role === 'guest') {
              setGuestEntered(true);
              setIsGuestSession(true);
            } else {
              const rawRole = String(serverUser.role || 'customer').toLowerCase() as UserRole;
              const role = (VALID_USER_ROLES.includes(rawRole) ? rawRole : 'customer') as UserRole;
              const isElevated = role === 'admin' || role === 'owner';
              if (role === 'customer' && (urlNeedsName || serverUser.displayNameSet === false)) {
                setNeedsNameCompletion(true);
              }
              if (isElevated) {
                setNeedsNameCompletion(false);
                setGuestEntered(false);
                setIsGuestSession(false);
              }
              const now = new Date().toISOString();
              const isNameReady = isElevated || serverUser.displayNameSet !== false;
              const resolvedName = isNameReady
                ? (serverUser.name || (isElevated ? 'الإدارة' : ''))
                : '';
              const basePerms = DEFAULT_PERMISSIONS_BY_ROLE[role] || DEFAULT_PERMISSIONS_BY_ROLE.customer;
              const serverPerms = (serverUser as any).permissions;
              const mergedPerms =
                serverPerms && typeof serverPerms === 'object'
                  ? { ...basePerms, ...serverPerms }
                  : { ...basePerms };
              setState((prev) => {
                const existing = prev.users[serverUser.uid];
                const mergedUser: UserAccount = existing
                  ? {
                      ...existing,
                      name: isNameReady ? (resolvedName || existing.name) : '',
                      email: serverUser.email || existing.email,
                      whatsappNumber: serverUser.whatsappNumber || existing.whatsappNumber || '',
                      preferredBranchId: (serverUser as any).preferredBranchId || (serverUser as any).branchId || existing.preferredBranchId || 'downtown',
                      displayNameSet: isNameReady,
                      role,
                      permissions: mergedPerms,
                      authProvider: serverUser.provider === 'google' ? 'google' : 'email',
                      lastLoginAt: now,
                    }
                  : {
                      uid: serverUser.uid,
                      email: serverUser.email,
                      name: resolvedName,
                      displayNameSet: isNameReady,
                      phone: savedProfileRef.current?.phone || '',
                      additionalPhone: '',
                      whatsappNumber: serverUser.whatsappNumber || savedProfileRef.current?.whatsappNumber || '',
                      savedAddress: savedProfileRef.current?.writtenAddress || '',
                      preferredBranchId:
                        (serverUser as any).preferredBranchId ||
                        (serverUser as any).branchId ||
                        savedProfileRef.current?.preferredBranchId ||
                        'downtown',
                      role,
                      permissions: mergedPerms,
                      authProvider: serverUser.provider === 'google' ? 'google' : 'email',
                      createdAt: now,
                      lastLoginAt: now,
                    };
                const next = {
                  ...prev,
                  currentUid: mergedUser.uid,
                  users: { ...prev.users, [mergedUser.uid]: mergedUser },
                };
                saveStateToLocalStorage(next);
                return next;
              });
            }
          } else if (active && meRes.status === 401) {
            clearAuthToken();
            setAuthTokenState(null);
          }
        } catch {
          // keep local session if offline
        }
      }

      if (active) setAuthReady(true);
    };

    void bootstrapSessionAndSettings();
    return () => {
      active = false;
    };
  }, []);

  const setSaveCustomerPref = (enabled: boolean) => {
    setSaveCustomerPrefState(enabled);
    try {
      localStorage.setItem(SAVE_PREF_KEY, enabled ? '1' : '0');
    } catch {
      // ignore
    }
  };

  const findSavedProfileByPhone = (phone: string): SavedCustomerProfile | null => {
    const key = normalizePhoneKey(phone);
    if (!key) return null;
    try {
      const raw = localStorage.getItem(SAVED_PROFILES_BY_PHONE_KEY);
      if (!raw) return null;
      const map = JSON.parse(raw) as Record<string, SavedCustomerProfile>;
      return map[key] || null;
    } catch {
      return null;
    }
  };

  const persistProfileLocally = (profile: SavedCustomerProfile) => {
    setSavedCustomerProfile(profile);
    try {
      localStorage.setItem(SAVED_PROFILE_KEY, JSON.stringify(profile));
      const phoneKey = normalizePhoneKey(profile.phone);
      if (phoneKey) {
        const rawMap = localStorage.getItem(SAVED_PROFILES_BY_PHONE_KEY);
        const map = rawMap ? (JSON.parse(rawMap) as Record<string, SavedCustomerProfile>) : {};
        map[phoneKey] = profile;
        localStorage.setItem(SAVED_PROFILES_BY_PHONE_KEY, JSON.stringify(map));
      }
    } catch {
      // ignore
    }
  };

  const currentUser = state.currentUid ? state.users[state.currentUid] ?? null : null;
  currentUserRef.current = currentUser;
  savedProfileRef.current = savedCustomerProfile;

  useEffect(() => {
    sendWsRegister(wsRef.current, currentUser, savedCustomerProfile, state.orders);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentUser?.uid,
    currentUser?.role,
    currentUser?.phone,
    savedCustomerProfile?.phone,
    state.orders.length,
  ]);

  const usersList = useMemo(() => Object.values(state.users), [state.users]);
  const deliveryDrivers = useMemo(
    () => usersList.filter((u) => u.role === 'delivery'),
    [usersList]
  );

  const openStatus = useMemo(
    () => isRestaurantOpenNow(state.restaurantSettings.workingHours, new Date(nowTick)),
    [state.restaurantSettings.workingHours, nowTick]
  );

  // Automatic top 8 Best Sellers based on non-cancelled orders + Admin manual pins
  const bestSellerItems = useMemo(() => {
    const orderCounts: Record<string, number> = {};
    for (const ord of state.orders) {
      if (ord.status === 'cancelled') continue;
      for (const item of ord.items) {
        orderCounts[item.productId] = (orderCounts[item.productId] || 0) + item.qty;
      }
    }
    const sorted = [...state.menuItems].sort((a, b) => {
      const aPinned = a.pinnedBestSeller ? 1 : 0;
      const bPinned = b.pinnedBestSeller ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      const aCount = orderCounts[a.id] || 0;
      const bCount = orderCounts[b.id] || 0;
      if (aCount !== bCount) return bCount - aCount;
      const aPop = a.popular ? 1 : 0;
      const bPop = b.popular ? 1 : 0;
      if (aPop !== bPop) return bPop - aPop;
      return a.sort - b.sort;
    });
    return sorted.slice(0, 8);
  }, [state.menuItems, state.orders]);

  const lowStockItems = useMemo(
    () => state.menuItems.filter((item) => item.stockQuantity > 0 && item.stockQuantity <= 3),
    [state.menuItems]
  );

  const cartCount = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.qty, 0),
    [state.cart]
  );

  const cartSubtotal = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.qty * item.price, 0),
    [state.cart]
  );

  const myOrders = useMemo(() => {
    const userPhoneKey = currentUser?.phone ? normalizePhoneKey(currentUser.phone) : '';
    const savedPhoneKey = savedCustomerProfile?.phone
      ? normalizePhoneKey(savedCustomerProfile.phone)
      : '';
    return state.orders
      .filter((o) => {
        if (currentUser && o.customerUid === currentUser.uid) return true;
        const ordPhoneKey = normalizePhoneKey(o.phone);
        if (userPhoneKey && ordPhoneKey === userPhoneKey) return true;
        if (savedPhoneKey && ordPhoneKey === savedPhoneKey) return true;
        return false;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.orders, currentUser, savedCustomerProfile]);

  const myReservations = useMemo(() => {
    const userPhoneKey = currentUser?.phone ? normalizePhoneKey(currentUser.phone) : '';
    const savedPhoneKey = savedCustomerProfile?.phone
      ? normalizePhoneKey(savedCustomerProfile.phone)
      : '';
    return state.reservations
      .filter((r) => {
        if (currentUser && r.customerUid === currentUser.uid) return true;
        const resPhoneKey = normalizePhoneKey(r.customerPhone);
        if (userPhoneKey && resPhoneKey === userPhoneKey) return true;
        if (savedPhoneKey && resPhoneKey === savedPhoneKey) return true;
        return false;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.reservations, currentUser, savedCustomerProfile]);

  const getLoyaltyCardForPhone = (rawPhone: string): LoyaltyCard => {
    const key = normalizePhoneKey(rawPhone);
    if (key && state.loyaltyCards[key]) {
      return state.loyaltyCards[key];
    }
    return {
      phone: key,
      stamps_count: 0,
      is_reward_unlocked: false,
      updatedAt: '',
    };
  };

  const canApplyLoyaltyRewardForPhone = (rawPhone: string): boolean => {
    if (
      !state.loyaltySettings.is_active ||
      !state.loyaltySettings.orders_needed ||
      state.loyaltySettings.orders_needed <= 0
    ) {
      return false;
    }
    const key = normalizePhoneKey(rawPhone);
    if (!key) return false;
    const card = state.loyaltyCards[key];
    if (!card?.is_reward_unlocked) return false;
    const hasPendingRewardOrder = state.orders.some(
      (o) =>
        normalizePhoneKey(o.phone) === key &&
        o.loyaltyRewardUsed &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled'
    );
    return !hasPendingRewardOrder;
  };

  const getItemAverageRating = (itemId: string): { avg: number; count: number } => {
    const rec = state.itemRatings[itemId];
    if (!rec || rec.count <= 0) return { avg: 0, count: 0 };
    return {
      avg: Number((rec.totalScore / rec.count).toFixed(1)),
      count: rec.count,
    };
  };

  const dismissAlert = (id: string) => {
    setLiveAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const signInWithCredentials: StoreContextValue['signInWithCredentials'] = (
    rawEmail,
    rawPassword
  ) => {
    const email = rawEmail.trim().toLowerCase();
    const pass = rawPassword;
    const now = new Date().toISOString();
    const existing = Object.values(state.users).find((u) => u.email.toLowerCase() === email);
    const localSaved = savedCustomerProfile;

    if (existing) {
      if (existing.password && existing.password !== pass) {
        return { ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' };
      }
      const mergedUser: UserAccount = {
        ...existing,
        password: existing.password || pass || undefined,
        name: existing.name || localSaved?.name || email.split('@')[0],
        phone: existing.phone || localSaved?.phone || '',
        additionalPhone: existing.additionalPhone || localSaved?.additionalPhone || '',
        landline: existing.landline || localSaved?.landline || undefined,
        savedAddress: existing.savedAddress || localSaved?.writtenAddress || '',
        preferredBranchId:
          existing.preferredBranchId || localSaved?.preferredBranchId || preselectedBranchId || 'downtown',
        authProvider: 'email',
        lastLoginAt: now,
      };
      if (mergedUser.role === 'customer' && (mergedUser.phone || mergedUser.savedAddress)) {
        persistProfileLocally({
          name: mergedUser.name,
          phone: mergedUser.phone,
          additionalPhone: mergedUser.additionalPhone || undefined,
          landline: mergedUser.landline,
          writtenAddress: mergedUser.savedAddress,
          lat: localSaved?.lat,
          lng: localSaved?.lng,
          preferredBranchId: mergedUser.preferredBranchId,
          updatedAt: now,
        });
      }
      persistAndBroadcast((prev) => ({
        ...prev,
        currentUid: mergedUser.uid,
        users: {
          ...prev.users,
          [mergedUser.uid]: mergedUser,
        },
      }));
      return { ok: true, user: mergedUser };
    }

    if (pass.trim().length < 4) {
      return { ok: false, error: 'كلمة المرور يجب ألا تقل عن 4 أحرف.' };
    }

    const newUid = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newUser: UserAccount = {
      uid: newUid,
      email,
      password: pass,
      name: localSaved?.name || email.split('@')[0] || 'عميل مطعم النمر',
      phone: localSaved?.phone || '',
      additionalPhone: localSaved?.additionalPhone || '',
      landline: localSaved?.landline,
      savedAddress: localSaved?.writtenAddress || '',
      preferredBranchId:
        localSaved?.preferredBranchId || preselectedBranchId || state.branches[0]?.id || 'downtown',
      role: 'customer',
      permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.customer },
      authProvider: 'email',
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

    return { ok: true, user: newUser };
  };

  const changeAdminPassword: StoreContextValue['changeAdminPassword'] = (
    _currentPassword,
    _newPassword
  ) => {
    return { ok: false, error: 'استخدم نموذج تحديث بيانات الإدارة لإرسال التعديل للخادم.' };
  };

  const changeAdminCredentials: StoreContextValue['changeAdminCredentials'] = async ({
    currentPassword,
    newEmail,
    newPassword,
    confirmPassword,
  }) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    try {
      const res = await apiFetch('/api/admin/change-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newEmail: newEmail.trim().toLowerCase(),
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        success?: boolean;
        email?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'تعذر تحديث بيانات الإدارة.' };
      }

      const cleanEmail = (data.email || newEmail).trim().toLowerCase();
      persistAndBroadcast((prev) => {
        const nextUsers = { ...prev.users };
        if (currentUser && nextUsers[currentUser.uid]) {
          nextUsers[currentUser.uid] = {
            ...nextUsers[currentUser.uid],
            email: cleanEmail,
          };
        }
        return {
          ...prev,
          users: nextUsers,
          isDefaultAdminPassword: false,
        };
      });

      const noticeMsg = data.message || 'تم تغيير بيانات الإدارة، سجل دخولك من جديد';
      setAdminLoginNotice(noticeMsg);
      signOut();
      return { ok: true, email: cleanEmail, message: noticeMsg };
    } catch {
      return { ok: false, error: 'تعذر الاتصال بالخادم لتحديث بيانات الإدارة.' };
    }
  };

  const signInWithEmail = (
    rawEmail: string,
    rawName?: string,
    provider: 'email' | 'google' = 'email'
  ): UserAccount => {
    const email = rawEmail.trim().toLowerCase();
    const now = new Date().toISOString();
    const existing = Object.values(state.users).find((u) => u.email.toLowerCase() === email);
    const localSaved = savedCustomerProfile;

    if (existing) {
      const mergedUser: UserAccount = {
        ...existing,
        name: rawName?.trim()
          ? rawName.trim()
          : existing.name || localSaved?.name || email.split('@')[0],
        phone: existing.phone || localSaved?.phone || '',
        savedAddress: existing.savedAddress || localSaved?.writtenAddress || '',
        preferredBranchId:
          existing.preferredBranchId || localSaved?.preferredBranchId || preselectedBranchId || 'downtown',
        authProvider: provider,
        lastLoginAt: now,
      };
      if (mergedUser.phone || mergedUser.savedAddress) {
        persistProfileLocally({
          name: mergedUser.name,
          phone: mergedUser.phone,
          landline: mergedUser.landline || localSaved?.landline,
          writtenAddress: mergedUser.savedAddress,
          lat: localSaved?.lat,
          lng: localSaved?.lng,
          preferredBranchId: mergedUser.preferredBranchId,
          updatedAt: now,
        });
      }
      persistAndBroadcast((prev) => ({
        ...prev,
        currentUid: mergedUser.uid,
        users: {
          ...prev.users,
          [mergedUser.uid]: mergedUser,
        },
      }));
      return mergedUser;
    }

    const defaultRole: UserRole = 'customer';

    const newUid = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newUser: UserAccount = {
      uid: newUid,
      email,
      name: rawName?.trim() || localSaved?.name || email.split('@')[0] || 'عميل مطعم النمر',
      phone: localSaved?.phone || '',
      additionalPhone: '',
      landline: localSaved?.landline,
      savedAddress: localSaved?.writtenAddress || '',
      preferredBranchId:
        localSaved?.preferredBranchId || preselectedBranchId || state.branches[0]?.id || 'downtown',
      role: defaultRole,
      permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE[defaultRole] },
      authProvider: provider,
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

  const loginWithServer: StoreContextValue['loginWithServer'] = async (rawEmail, rawPassword) => {
    const email = rawEmail.trim().toLowerCase();
    const password = rawPassword;
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      type LoginServerPayload = {
        ok?: boolean;
        token?: string;
        redirectTo?: string;
        user?: {
          uid: string;
          email: string;
          name: string;
          role: string;
          provider?: string;
          whatsappNumber?: string;
          displayNameSet?: boolean;
        };
        error?: string;
      };
      let data: LoginServerPayload | null = null;
      try {
        data = (await res.json()) as LoginServerPayload;
      } catch {
        return {
          ok: false,
          error: 'تعذر قراءة استجابة الخادم لتسجيل الدخول. تأكد من تشغيل واجهة API.',
        };
      }
      if (res.ok && data?.ok && data.token && data.user) {
        setAuthToken(data.token);
        setAuthTokenState(data.token);
        setGuestEntered(false);
        setIsGuestSession(false);
        const rawRole = String(data.user.role || 'customer').toLowerCase() as UserRole;
        const role = (VALID_USER_ROLES.includes(rawRole) ? rawRole : 'customer') as UserRole;
        const isElevated = role === 'admin' || role === 'owner';
        if (role === 'customer' && data.user.displayNameSet === false) {
          setNeedsNameCompletion(true);
        } else {
          setNeedsNameCompletion(false);
        }
        const now = new Date().toISOString();
        const isNameReady = isElevated || data.user.displayNameSet !== false;
        const basePerms = DEFAULT_PERMISSIONS_BY_ROLE[role] || DEFAULT_PERMISSIONS_BY_ROLE.customer;
        const serverPerms = (data.user as any).permissions;
        const mergedPerms =
          serverPerms && typeof serverPerms === 'object'
            ? { ...basePerms, ...serverPerms }
            : { ...basePerms };
        const syncedUser: UserAccount = {
          ...(state.users[data.user.uid] || {}),
          uid: data.user.uid,
          email: data.user.email,
          name: isNameReady ? (data.user.name || (isElevated ? 'الإدارة' : '')) : '',
          displayNameSet: isNameReady,
          phone: state.users[data.user.uid]?.phone || savedCustomerProfile?.phone || '',
          additionalPhone: state.users[data.user.uid]?.additionalPhone || '',
          whatsappNumber:
            data.user.whatsappNumber ||
            state.users[data.user.uid]?.whatsappNumber ||
            savedCustomerProfile?.whatsappNumber ||
            '',
          savedAddress:
            state.users[data.user.uid]?.savedAddress || savedCustomerProfile?.writtenAddress || '',
          preferredBranchId:
            (data.user as any).preferredBranchId ||
            (data.user as any).branchId ||
            state.users[data.user.uid]?.preferredBranchId ||
            savedCustomerProfile?.preferredBranchId ||
            preselectedBranchId ||
            'downtown',
          role,
          permissions: mergedPerms,
          authProvider: data.user.provider === 'google' ? 'google' : 'email',
          createdAt: state.users[data.user.uid]?.createdAt || now,
          lastLoginAt: now,
        };
        persistAndBroadcast((prev) => ({
          ...prev,
          currentUid: syncedUser.uid,
          users: { ...prev.users, [syncedUser.uid]: syncedUser },
        }));
        return { ok: true, user: syncedUser, redirectTo: data.redirectTo };
      }
      return {
        ok: false,
        error: data?.error || 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
      };
    } catch {
      return {
        ok: false,
        error: 'تعذر الاتصال بالخادم للتحقق من بيانات الدخول.',
      };
    }
  };

  const bootstrapAdminAccount: StoreContextValue['bootstrapAdminAccount'] = async ({
    email: rawEmail,
    password,
    confirmPassword,
  }) => {
    const email = rawEmail.trim().toLowerCase();
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, confirmPassword }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        user?: { uid: string; email: string; name: string; role: string };
        error?: string;
      };
      if (!res.ok || !data.ok || !data.user) {
        return { ok: false, error: data.error || 'تعذر إنشاء حساب الإدارة.' };
      }
      if (data.token) {
        setAuthToken(data.token);
        setAuthTokenState(data.token);
      }
      setGuestEntered(false);
      setIsGuestSession(false);
      setNeedsNameCompletion(false);
      const now = new Date().toISOString();
      const adminUser: UserAccount = {
        uid: data.user.uid,
        email: data.user.email,
        name: data.user.name || 'الإدارة',
        displayNameSet: true,
        phone: '',
        additionalPhone: '',
        savedAddress: '',
        preferredBranchId: state.branches[0]?.id || 'downtown',
        role: 'admin',
        permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.admin },
        authProvider: 'email',
        createdAt: now,
        lastLoginAt: now,
      };
      persistAndBroadcast((prev) => ({
        ...prev,
        currentUid: adminUser.uid,
        isDefaultAdminPassword: false,
        users: { ...prev.users, [adminUser.uid]: adminUser },
      }));
      return { ok: true, user: adminUser };
    } catch {
      return { ok: false, error: 'تعذر الاتصال بالخادم لإعداد حساب الإدارة.' };
    }
  };

  const registerWithServer: StoreContextValue['registerWithServer'] = async (
    rawEmail,
    rawPassword,
    rawName,
    rawWhatsapp
  ) => {
    const email = rawEmail.trim().toLowerCase();
    const password = rawPassword;
    const name = rawName?.trim() || '';
    const whatsappNumber = rawWhatsapp?.trim() || '';
    if (!name || name.length < 2) {
      return { ok: false, error: 'يرجى كتابة اسمك بالكامل (حرفين على الأقل).' };
    }
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name, whatsappNumber }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        user?: {
          uid: string;
          email: string;
          name: string;
          role: string;
          provider?: string;
          whatsappNumber?: string;
        };
        error?: string;
      };
      if (res.ok && data.ok && data.token && data.user) {
        setAuthToken(data.token);
        setAuthTokenState(data.token);
        setGuestEntered(false);
        setIsGuestSession(false);
        setNeedsNameCompletion(false);
        const now = new Date().toISOString();
        const newUser: UserAccount = {
          uid: data.user.uid,
          email: data.user.email,
          name: data.user.name,
          displayNameSet: true,
          phone: savedCustomerProfile?.phone || '',
          additionalPhone: savedCustomerProfile?.additionalPhone || '',
          whatsappNumber: whatsappNumber || data.user.whatsappNumber || '',
          landline: savedCustomerProfile?.landline,
          savedAddress: savedCustomerProfile?.writtenAddress || '',
          preferredBranchId:
            savedCustomerProfile?.preferredBranchId ||
            preselectedBranchId ||
            state.branches[0]?.id ||
            'downtown',
          role: 'customer',
          permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.customer },
          authProvider: 'email',
          createdAt: now,
          lastLoginAt: now,
        };
        persistAndBroadcast((prev) => ({
          ...prev,
          currentUid: newUser.uid,
          users: { ...prev.users, [newUser.uid]: newUser },
        }));
        return { ok: true, user: newUser };
      }
      return { ok: false, error: data.error || 'تعذر إنشاء الحساب.' };
    } catch {
      const localRes = signInWithCredentials(email, password);
      return localRes;
    }
  };

  const completeProfileName: StoreContextValue['completeProfileName'] = async (
    displayName,
    whatsappNumber
  ) => {
    const clean = displayName.trim();
    if (clean.length < 2) {
      return { ok: false, error: 'يرجى كتابة اسمك بالكامل (حرفين على الأقل).' };
    }
    try {
      const res = await apiFetch('/api/auth/complete-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: clean,
          whatsappNumber: whatsappNumber?.trim() || '',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        user?: { name?: string; whatsappNumber?: string };
        error?: string;
      };
      if (res.ok && data.ok) {
        if (data.token) {
          setAuthToken(data.token);
          setAuthTokenState(data.token);
        }
      }
    } catch {
      // continue locally
    }

    setNeedsNameCompletion(false);
    if (currentUser) {
      persistAndBroadcast((prev) => {
        const u = prev.users[currentUser.uid];
        if (!u) return prev;
        return {
          ...prev,
          users: {
            ...prev.users,
            [u.uid]: {
              ...u,
              name: clean,
              displayNameSet: true,
              whatsappNumber: whatsappNumber?.trim() || u.whatsappNumber || '',
            },
          },
        };
      });
    }
    return { ok: true };
  };

  const enterAsGuest: StoreContextValue['enterAsGuest'] = async () => {
    setGuestEntered(true);
    setIsGuestSession(true);
    try {
      const res = await fetch('/api/auth/guest', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; token?: string };
        if (data.ok && data.token) {
          setAuthToken(data.token);
          setAuthTokenState(data.token);
        }
      }
    } catch {
      // ignore offline guest token
    }
  };

  const signOut = () => {
    clearAuthToken();
    setAuthTokenState(null);
    setGuestEntered(false);
    setIsGuestSession(false);
    setNeedsNameCompletion(false);
    void fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setState((prev) => {
      const next = { ...prev, currentUid: null };
      saveStateToLocalStorage(next);
      return next;
    });
  };

  const saveCustomerProfileData = (profileInput: Omit<SavedCustomerProfile, 'updatedAt'>) => {
    const now = new Date().toISOString();
    const record: SavedCustomerProfile = {
      ...profileInput,
      name: profileInput.name.trim(),
      phone: profileInput.phone.trim(),
      landline: profileInput.landline?.trim() || undefined,
      writtenAddress: profileInput.writtenAddress.trim(),
      updatedAt: now,
    };
    persistProfileLocally(record);
    if (currentUser) {
      persistAndBroadcast((prev) => {
        const user = prev.users[currentUser.uid];
        if (!user) return prev;
        return {
          ...prev,
          users: {
            ...prev.users,
            [user.uid]: {
              ...user,
              name: record.name || user.name,
              phone: record.phone || user.phone,
              landline: record.landline || user.landline,
              savedAddress: record.writtenAddress || user.savedAddress,
              preferredBranchId: record.preferredBranchId || user.preferredBranchId,
            },
          },
        };
      });
    }
  };

  const clearSavedCustomerProfile = () => {
    setSavedCustomerProfile(null);
    try {
      localStorage.removeItem(SAVED_PROFILE_KEY);
    } catch {
      // ignore
    }
    if (currentUser) {
      persistAndBroadcast((prev) => {
        const user = prev.users[currentUser.uid];
        if (!user) return prev;
        return {
          ...prev,
          users: {
            ...prev.users,
            [user.uid]: {
              ...user,
              phone: '',
              additionalPhone: '',
              landline: '',
              savedAddress: '',
            },
          },
        };
      });
    }
  };

  const updateMyProfile = (updates: {
    name: string;
    phone: string;
    additionalPhone: string;
    whatsappNumber?: string;
    landline?: string;
    savedAddress: string;
    preferredBranchId: string;
    lat?: number;
    lng?: number;
  }) => {
    const now = new Date().toISOString();
    persistProfileLocally({
      name: updates.name.trim(),
      phone: updates.phone.trim(),
      additionalPhone: updates.additionalPhone.trim() || undefined,
      whatsappNumber: updates.whatsappNumber?.trim() || undefined,
      landline: updates.landline?.trim() || undefined,
      writtenAddress: updates.savedAddress.trim(),
      lat: updates.lat ?? savedCustomerProfile?.lat,
      lng: updates.lng ?? savedCustomerProfile?.lng,
      preferredBranchId: updates.preferredBranchId || savedCustomerProfile?.preferredBranchId || 'downtown',
      updatedAt: now,
    });
    if (!currentUser) return;
    if (updates.name.trim().length >= 2) {
      void apiFetch('/api/auth/complete-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: updates.name.trim(),
          whatsappNumber: updates.whatsappNumber?.trim() || '',
        }),
      }).catch(() => {});
    }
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
            displayNameSet: true,
            phone: updates.phone.trim(),
            additionalPhone: updates.additionalPhone.trim(),
            whatsappNumber: updates.whatsappNumber?.trim() ?? user.whatsappNumber,
            landline: updates.landline?.trim() || '',
            savedAddress: updates.savedAddress.trim(),
            preferredBranchId: updates.preferredBranchId || user.preferredBranchId,
          },
        },
      };
    });
  };

  const addToCart = (
    product: MenuItem,
    qty: number,
    note: string
  ): { ok: boolean; error?: string } => {
    const liveItem = state.menuItems.find((m) => m.id === product.id) || product;
    if (!liveItem.isAvailable) {
      return { ok: false, error: 'عذراً، هذا الصنف غير متاح حالياً.' };
    }
    const cleanNote = note.trim();
    const safeQty = Math.max(1, Math.floor(qty));

    persistAndBroadcast((prev) => {
      const existingIndex = prev.cart.findIndex(
        (c) => c.productId === liveItem.id && c.note.trim() === cleanNote
      );
      if (existingIndex >= 0) {
        const updatedCart = prev.cart.map((c, idx) =>
          idx === existingIndex
            ? { ...c, qty: c.qty + safeQty, bogoOffer: Boolean(liveItem.bogoOffer) }
            : c
        );
        return { ...prev, cart: updatedCart };
      }
      const lineId = `line_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newLine: CartItem = {
        lineId,
        productId: liveItem.id,
        name: liveItem.name,
        nameEn: liveItem.nameEn,
        price: liveItem.price,
        unit: liveItem.unit,
        unitEn: liveItem.unitEn,
        qty: safeQty,
        note: cleanNote,
        bogoOffer: Boolean(liveItem.bogoOffer),
      };
      return { ...prev, cart: [...prev.cart, newLine] };
    });

    return { ok: true };
  };

  const updateCartItem = (lineId: string, qty: number, note: string) => {
    const cleanNote = note.trim();
    persistAndBroadcast((prev) => {
      if (qty <= 0) {
        return { ...prev, cart: prev.cart.filter((c) => c.lineId !== lineId) };
      }
      const line = prev.cart.find((c) => c.lineId === lineId);
      const liveItem = line ? prev.menuItems.find((m) => m.id === line.productId) : undefined;
      let nextQty = Math.floor(qty);
      if (liveItem && liveItem.stockQuantity > 0) {
        const otherQty = prev.cart
          .filter((c) => c.productId === liveItem.id && c.lineId !== lineId)
          .reduce((s, c) => s + c.qty, 0);
        nextQty = Math.min(nextQty, Math.max(1, liveItem.stockQuantity - otherQty));
      }
      return {
        ...prev,
        cart: prev.cart.map((c) =>
          c.lineId === lineId ? { ...c, qty: nextQty, note: cleanNote } : c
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
    if (!state.cart.length) {
      return { ok: false, error: 'السلة فارغة.' };
    }
    const actorUid =
      currentUser?.uid || `guest_${normalizePhoneKey(input.phone) || Date.now()}`;
    const actorEmail = currentUser?.email || 'guest@alnimr.local';
    const actorRole: UserRole = currentUser?.role || 'customer';

    const branch = state.branches.find((b) => b.id === input.branchId);
    if (!branch) {
      return { ok: false, error: 'يرجى اختيار فرع صالح.' };
    }

    const latestState = loadState();
    const liveMenuMap = new Map(latestState.menuItems.map((m) => [m.id, m]));
    for (const line of state.cart) {
      const m = liveMenuMap.get(line.productId);
      if (m && !m.isAvailable) {
        return { ok: false, error: `عذراً، الصنف غير متاح حالياً (${m.name})` };
      }
    }

    const orderType: 'delivery' | 'pickup' = input.orderType === 'pickup' ? 'pickup' : 'delivery';
    const subtotalRaw = Math.round(state.cart.reduce((s, c) => s + c.qty * c.price, 0));
    const couponEval = input.couponCode
      ? evaluateCoupon(input.couponCode, subtotalRaw, state.coupons, 'ar', state.cart)
      : undefined;

    const selectedZone =
      orderType === 'delivery' && input.deliveryZoneId
        ? state.deliveryZones.find((z) => z.id === input.deliveryZoneId && z.isActive)
        : undefined;

    const effectiveDeliveryFee =
      orderType === 'pickup' ? 0 : selectedZone ? selectedZone.deliveryFee : input.deliveryFee;

    const phoneKey = normalizePhoneKey(input.phone);
    const rewardEligible = canApplyLoyaltyRewardForPhone(phoneKey);
    const totals = calculateOrderTotals(
      state.cart,
      state.loyaltySettings,
      rewardEligible,
      state.menuItems,
      effectiveDeliveryFee,
      couponEval
    );

    const now = new Date().toISOString();
    const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const prefix = String(state.restaurantSettings.orderNumberPrefix || 'NIMR').trim() || 'NIMR';
    const nextSeq = Number(state.restaurantSettings.orderSequence || 1000) + 1;
    const code = `${prefix}_${nextSeq}`;
    const placedWhileClosed = !openStatus.isOpen;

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
      paymentStatus = hasConfirmationDetails ? 'awaiting_verification' : 'awaiting_payment';
    }

    const paymentAuditLogs: PaymentAuditEntry[] = [];
    if (hasConfirmationDetails) {
      paymentAuditLogs.push({
        id: `pa_${Date.now()}`,
        action: input.paymentMethod === 'online_card' ? 'gateway_simulated' : 'submitted',
        at: now,
        byUid: actorUid,
        byName: input.customerName.trim(),
        byRole: actorRole,
        note: input.gatewayTransactionRef
          ? `مرجع بوابة الدفع: ${input.gatewayTransactionRef}`
          : 'تم إرسال بيانات تأكيد التحويل للمراجعة اليدوية',
      });
    }

    const resolvedAddress =
      orderType === 'pickup'
        ? input.writtenAddress?.trim() || `استلام من المطعم — ${branch.name}`
        : input.writtenAddress.trim();

    const newOrder: Order = {
      id: orderId,
      code,
      customerUid: actorUid,
      customerEmail: actorEmail,
      customerName: input.customerName.trim(),
      phone: input.phone.trim(),
      additionalPhone: input.additionalPhone?.trim() || undefined,
      whatsappNumber: input.whatsappNumber?.trim() || input.phone.trim(),
      landline: input.landline?.trim() || undefined,
      orderType,
      pickupTime: orderType === 'pickup' ? input.pickupTime?.trim() || undefined : undefined,
      writtenAddress: resolvedAddress,
      deliveryLat: orderType === 'delivery' ? input.deliveryLat : undefined,
      deliveryLng: orderType === 'delivery' ? input.deliveryLng : undefined,
      deliveryMapLink:
        orderType === 'delivery' &&
        typeof input.deliveryLat === 'number' &&
        typeof input.deliveryLng === 'number'
          ? `https://www.google.com/maps?q=${input.deliveryLat},${input.deliveryLng}`
          : undefined,
      deliveryZoneId: selectedZone?.id,
      deliveryZoneName: selectedZone?.name,
      deliveryEta: input.deliveryEta || selectedZone?.deliveryTime,
      branchId: branch.id,
      branchName: branch.name,
      branchNameEn: branch.nameEn,
      items: state.cart.map((c) => {
        const live = liveMenuMap.get(c.productId);
        return {
          productId: c.productId,
          name: c.name,
          nameEn: c.nameEn,
          price: c.price,
          unit: c.unit,
          unitEn: c.unitEn,
          qty: c.qty,
          note: c.note,
          bogoFreeQty: live?.bogoOffer || c.bogoOffer ? c.qty : undefined,
        };
      }),
      subtotal: totals.subtotal,
      deliveryFee: totals.deliveryFee,
      couponCode: totals.couponCode,
      couponDiscount: totals.couponDiscount,
      loyaltyDiscount: totals.loyaltyDiscount,
      loyaltyRewardApplied: totals.reward.applied ? totals.reward.labelAr : undefined,
      loyaltyRewardAppliedEn: totals.reward.applied ? totals.reward.labelEn : undefined,
      loyaltyRewardFreeItem: totals.reward.freeItemAr,
      loyaltyRewardFreeItemEn: totals.reward.freeItemEn,
      loyaltyRewardUsed: totals.reward.applied,
      loyaltyStampCounted: false,
      total: totals.total,
      paymentMethod: input.paymentMethod,
      paymentStatus,
      paymentRefNumber: input.paymentRefNumber?.trim() || undefined,
      paymentSenderPhone: input.paymentSenderPhone?.trim() || undefined,
      paymentReceiptDataUrl: input.paymentReceiptDataUrl,
      gatewayTransactionRef: input.gatewayTransactionRef,
      paymentAuditLogs,
      status: 'new',
      placedWhileClosed,
      confirmedWhileClosed: false,
      whatsappConfirmed: false,
      statusHistory: [
        {
          status: 'new',
          at: now,
          byUid: actorUid,
          byName: input.customerName.trim(),
          byRole: actorRole,
        },
      ],
      orderNotes: input.orderNotes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    if (saveCustomerPref) {
      persistProfileLocally({
        name: input.customerName.trim(),
        phone: input.phone.trim(),
        additionalPhone: input.additionalPhone?.trim() || undefined,
        whatsappNumber: input.whatsappNumber?.trim() || undefined,
        landline: input.landline?.trim() || undefined,
        writtenAddress: resolvedAddress,
        lat: input.deliveryLat,
        lng: input.deliveryLng,
        preferredBranchId: branch.id,
        updatedAt: now,
      });
    }

    placedOrderIdsRef.current.add(newOrder.id);
    try {
      sessionStorage.setItem(
        PLACED_ORDER_IDS_KEY,
        JSON.stringify(Array.from(placedOrderIdsRef.current).slice(-30))
      );
    } catch {
      // ignore
    }

    const orderCreatedEvent: RealtimeOrderEvent = {
      type: 'order:created',
      eventId: `evt_create_${newOrder.id}`,
      senderClientId: clientIdRef.current,
      order: newOrder,
    };

    persistAndBroadcast(
      (prev) => {
        const user = currentUser ? prev.users[currentUser.uid] : undefined;
        const updatedUsers = { ...prev.users };
        if (user && saveCustomerPref) {
          updatedUsers[user.uid] = {
            ...user,
            name: input.customerName.trim(),
            phone: input.phone.trim(),
            additionalPhone: input.additionalPhone?.trim() || user.additionalPhone,
            whatsappNumber: input.whatsappNumber?.trim() || user.whatsappNumber,
            landline: input.landline?.trim() || user.landline,
            savedAddress: resolvedAddress,
            preferredBranchId: branch.id,
          };
        }

        const updatedCards = { ...prev.loyaltyCards };
        if (phoneKey && !updatedCards[phoneKey]) {
          updatedCards[phoneKey] = {
            phone: phoneKey,
            stamps_count: 0,
            is_reward_unlocked: false,
            updatedAt: now,
          };
        }

        const updatedCoupons = totals.couponCode
          ? prev.coupons.map((cp) =>
              cp.code.toUpperCase() === totals.couponCode?.toUpperCase()
                ? { ...cp, usedCount: cp.usedCount + 1 }
                : cp
            )
          : prev.coupons;

        return {
          ...prev,
          users: updatedUsers,
          coupons: updatedCoupons,
          loyaltyCards: updatedCards,
          restaurantSettings: {
            ...prev.restaurantSettings,
            orderSequence: nextSeq,
          },
          cart: [],
          orders: [newOrder, ...prev.orders],
        };
      },
      undefined,
      undefined,
      orderCreatedEvent
    );

    sendWsRegister(wsRef.current, currentUser, savedCustomerProfile, [newOrder, ...state.orders]);

    void apiFetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: newOrder.id,
        code: newOrder.code,
        customerName: newOrder.customerName,
        phone: newOrder.phone,
        whatsappNumber: newOrder.whatsappNumber,
        orderType: newOrder.orderType,
        pickupTime: newOrder.pickupTime,
        placedWhileClosed: newOrder.placedWhileClosed,
        deliveryZoneId: newOrder.deliveryZoneId,
        deliveryZoneName: newOrder.deliveryZoneName,
        deliveryEta: newOrder.deliveryEta,
        deliveryLat: newOrder.deliveryLat,
        deliveryLng: newOrder.deliveryLng,
        writtenAddress: newOrder.writtenAddress,
        branchId: newOrder.branchId,
        items: newOrder.items,
        subtotal: newOrder.subtotal,
        deliveryFee: newOrder.deliveryFee,
        total: newOrder.total,
        paymentMethod: newOrder.paymentMethod,
      }),
    }).catch(() => {});

    return { ok: true, order: newOrder };
  };

  const advanceOrderStatus = (
    orderId: string,
    nextStatus: Exclude<OrderStatus, 'cancelled'>
  ): { ok: boolean; error?: string } => {
    const canViewOrders = hasPermission(currentUser, 'viewOrders');
    const isDelivery = currentUser?.role === 'delivery';
    const isStaff =
      currentUser &&
      (currentUser.role === 'cashier' ||
        isAdminOrOwnerUser(currentUser) ||
        isDelivery ||
        canViewOrders);

    if (!currentUser || !isStaff) {
      return { ok: false, error: 'ليس لديك صلاحية تعديل حالة الطلب.' };
    }
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) return { ok: false, error: 'الطلب غير موجود.' };
    if (target.status === 'cancelled') {
      return { ok: false, error: 'لا يمكن تغيير حالة طلب ملغي.' };
    }
    if (isDelivery) {
      if (target.assignedDeliveryUid !== currentUser.uid || nextStatus !== 'delivered') {
        return {
          ok: false,
          error: 'مندوب التوصيل يمكنه فقط تسليم الطلبات المسندة إليه.',
        };
      }
    }

    const now = new Date().toISOString();

    const deliveringPush =
      nextStatus === 'delivering'
        ? {
            title: `${BRAND.name} · ${target.code}`,
            body: 'الدليفري طلع بيك، قرب يوصلك',
            tag: `delivering-${target.id}`,
          }
        : undefined;

    const updatedOrderForRealtime: Order = {
      ...target,
      status: nextStatus,
      whatsappConfirmed: true,
      paymentStatus:
        nextStatus === 'delivered' && target.paymentMethod === 'cash'
          ? 'verified'
          : target.paymentStatus,
      updatedAt: now,
      statusHistory: [
        ...target.statusHistory,
        {
          status: nextStatus,
          at: now,
          byUid: currentUser.uid,
          byName: currentUser.name,
          byRole: currentUser.role,
        },
      ],
    };

    const statusChangedEvent: RealtimeOrderEvent = {
      type: 'order:status_changed',
      eventId: `evt_status_${orderId}_${nextStatus}_${Date.now()}`,
      senderClientId: clientIdRef.current,
      order: updatedOrderForRealtime,
      previousStatus: target.status,
      nextStatus,
    };

    persistAndBroadcast(
      (prev) => {
        const updatedCards = { ...prev.loyaltyCards };
        const rawNeeded = prev.loyaltySettings.orders_needed;
        const loyaltyEnabled =
          Boolean(prev.loyaltySettings.is_active) &&
          typeof rawNeeded === 'number' &&
          rawNeeded > 0;
        const needed = loyaltyEnabled ? Math.max(1, rawNeeded) : 0;

        const updatedOrders = prev.orders.map((o) => {
          if (o.id !== orderId) return o;

          let stampCountedNow = o.loyaltyStampCounted;

          if (nextStatus === 'delivered' && o.status !== 'cancelled') {
            const phoneKey = normalizePhoneKey(o.phone);
            if (phoneKey) {
              const existingCard: LoyaltyCard = updatedCards[phoneKey] ?? {
                phone: phoneKey,
                stamps_count: 0,
                is_reward_unlocked: false,
                updatedAt: now,
              };

              if (o.loyaltyRewardUsed) {
                updatedCards[phoneKey] = {
                  phone: phoneKey,
                  stamps_count: 0,
                  is_reward_unlocked: false,
                  updatedAt: now,
                };
                stampCountedNow = true;
              } else if (loyaltyEnabled && !o.loyaltyStampCounted) {
                const nextStamps = Math.min(needed, existingCard.stamps_count + 1);
                const unlocked = nextStamps >= needed;
                updatedCards[phoneKey] = {
                  phone: phoneKey,
                  stamps_count: nextStamps,
                  is_reward_unlocked: unlocked,
                  updatedAt: now,
                };
                stampCountedNow = true;
              }
            }
          }

          const nextPaymentStatus: PaymentStatus =
            nextStatus === 'delivered' && o.paymentMethod === 'cash'
              ? 'verified'
              : o.paymentStatus;

          return {
            ...o,
            status: nextStatus,
            whatsappConfirmed: true,
            loyaltyStampCounted: stampCountedNow,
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

        const nextNotifications = deliveringPush
          ? [
              {
                id: `notif_${Date.now()}`,
                title: deliveringPush.title,
                body: deliveringPush.body,
                kind: 'delivering' as const,
                createdAt: now,
                byName: currentUser.name,
              },
              ...prev.notifications,
            ].slice(0, 40)
          : prev.notifications;

        return {
          ...prev,
          loyaltyCards: updatedCards,
          orders: updatedOrders,
          notifications: nextNotifications,
        };
      },
      undefined,
      undefined,
      statusChangedEvent
    );

    return { ok: true };
  };

  const assignOrderToDelivery = (
    orderId: string,
    deliveryUid: string
  ): { ok: boolean; error?: string } => {
    if (!currentUser || (!isAdminOrOwnerUser(currentUser) && currentUser.role !== 'cashier')) {
      return { ok: false, error: 'صلاحية الكاشير أو الإدارة فقط.' };
    }
    const driver = state.users[deliveryUid];
    if (!driver || driver.role !== 'delivery') {
      return { ok: false, error: 'مندوب التوصيل غير موجود.' };
    }
    const target = state.orders.find((o) => o.id === orderId);
    const now = new Date().toISOString();
    const updatedOrder: Order | undefined = target
      ? {
          ...target,
          assignedDeliveryUid: driver.uid,
          assignedDeliveryName: driver.name,
          updatedAt: now,
        }
      : undefined;
    persistAndBroadcast(
      (prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                assignedDeliveryUid: driver.uid,
                assignedDeliveryName: driver.name,
                updatedAt: now,
              }
            : o
        ),
      }),
      undefined,
      undefined,
      updatedOrder
        ? {
            type: 'order:updated',
            eventId: `evt_assign_${orderId}_${Date.now()}`,
            senderClientId: clientIdRef.current,
            order: updatedOrder,
          }
        : undefined
    );
    return { ok: true };
  };

  const confirmOrderWhatsapp = (orderId: string) => {
    const target = state.orders.find((o) => o.id === orderId);
    const now = new Date().toISOString();
    const updatedOrder: Order | undefined = target
      ? { ...target, whatsappConfirmed: true, updatedAt: now }
      : undefined;
    persistAndBroadcast(
      (prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? { ...o, whatsappConfirmed: true, updatedAt: now } : o
        ),
      }),
      undefined,
      undefined,
      updatedOrder
        ? {
            type: 'order:updated',
            eventId: `evt_wa_${orderId}_${Date.now()}`,
            senderClientId: clientIdRef.current,
            order: updatedOrder,
          }
        : undefined
    );
  };

  const confirmClosedOrder = (orderId: string): { ok: boolean; error?: string } => {
    if (!currentUser || (!isAdminOrOwnerUser(currentUser) && currentUser.role !== 'cashier')) {
      return { ok: false, error: 'صلاحية الكاشير أو الإدارة فقط.' };
    }
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) return { ok: false, error: 'الطلب غير موجود.' };
    const now = new Date().toISOString();
    const updated: Order = {
      ...target,
      placedWhileClosed: false,
      confirmedWhileClosed: true,
      status: target.status === 'new' ? 'preparing' : target.status,
      updatedAt: now,
    };
    persistAndBroadcast((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? updated : o)),
    }));
    void apiFetch(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmClosedOrder: true, status: updated.status }),
    }).catch(() => {});
    return { ok: true };
  };

  // Auto-cancel removed per request (#8, #16): orders stay open until confirmed/cancelled manually
  const autoCancelExpiredWhatsappOrders = (): { count: number } => {
    return { count: 0 };
  };

  const cancelOrder = (orderId: string, reason: string): { ok: boolean; error?: string } => {
    const savedPhoneKey = savedCustomerProfile?.phone
      ? normalizePhoneKey(savedCustomerProfile.phone)
      : '';
    if (!currentUser && !savedPhoneKey) {
      return { ok: false, error: 'يرجى تسجيل الدخول أولاً.' };
    }
    if (currentUser?.role === 'cashier' || currentUser?.role === 'delivery') {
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
    const isAdmin = isAdminOrOwnerUser(currentUser);
    if (!isAdmin) {
      const ownsByUid = Boolean(currentUser && target.customerUid === currentUser.uid);
      const ownsByPhone = Boolean(savedPhoneKey && normalizePhoneKey(target.phone) === savedPhoneKey);
      if (!ownsByUid && !ownsByPhone) {
        return { ok: false, error: 'لا يمكنك إلغاء طلب لا يخص حسابك.' };
      }
      if (target.status !== 'new' && target.status !== 'preparing') {
        return {
          ok: false,
          error: 'لا يمكن إلغاء الطلب بعد خروجه مع الدليفري.',
        };
      }
    }
    if (target.status === 'delivered' || target.status === 'cancelled') {
      return { ok: false, error: 'لا يمكن إلغاء طلب تم تسليمه أو إلغاؤه مسبقاً.' };
    }

    const actorUid = currentUser?.uid || target.customerUid;
    const actorName = currentUser?.name || target.customerName;
    const actorRole: UserRole = currentUser?.role || 'customer';

    const now = new Date().toISOString();
    const cancelledOrder: Order = {
      ...target,
      status: 'cancelled',
      cancelReason: cleanReason,
      cancelledByUid: actorUid,
      cancelledByName: actorName,
      cancelledByRole: actorRole,
      cancelledAt: now,
      updatedAt: now,
      statusHistory: [
        ...target.statusHistory,
        {
          status: 'cancelled',
          at: now,
          byUid: actorUid,
          byName: actorName,
          byRole: actorRole,
          note: cleanReason,
        },
      ],
    };

    const restoreMap: Record<string, number> = {};
    for (const it of target.items) {
      restoreMap[it.productId] = (restoreMap[it.productId] || 0) + it.qty;
    }

    persistAndBroadcast(
      (prev) => ({
        ...prev,
        menuItems: prev.menuItems.map((m) => {
          const restore = restoreMap[m.id];
          if (!restore || m.stockQuantity < 0) return m;
          const nextStock = m.stockQuantity + restore;
          return { ...m, stockQuantity: nextStock, isAvailable: nextStock > 0 };
        }),
        orders: prev.orders.map((o) => (o.id !== orderId ? o : cancelledOrder)),
      }),
      undefined,
      undefined,
      {
        type: 'order:status_changed',
        eventId: `evt_cancel_${orderId}_${Date.now()}`,
        senderClientId: clientIdRef.current,
        order: cancelledOrder,
        previousStatus: target.status,
        nextStatus: 'cancelled',
      }
    );

    return { ok: true };
  };

  const verifyOrderPayment = (orderId: string, note?: string): { ok: boolean; error?: string } => {
    if (!currentUser || (currentUser.role !== 'cashier' && !isAdminOrOwnerUser(currentUser))) {
      return { ok: false, error: 'ليس لديك صلاحية تأكيد الدفع.' };
    }
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) return { ok: false, error: 'الطلب غير موجود.' };
    if (target.paymentStatus === 'verified') {
      return { ok: false, error: 'تم تأكيد هذا الدفع بالفعل من قبل.' };
    }
    if (target.paymentStatus === 'rejected' && !isAdminOrOwnerUser(currentUser)) {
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
    if (!currentUser || (currentUser.role !== 'cashier' && !isAdminOrOwnerUser(currentUser))) {
      return { ok: false, error: 'ليس لديك صلاحية رفض الدفع.' };
    }
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      return { ok: false, error: 'يرجى كتابة سبب رفض الدفع.' };
    }
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) return { ok: false, error: 'الطلب غير موجود.' };
    if (target.paymentStatus === 'verified' && !isAdminOrOwnerUser(currentUser)) {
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

  const markOrderRatingPrompted = (orderId: string) => {
    setPromptedRatingIds((prev) => {
      if (prev.includes(orderId)) return prev;
      const next = [...prev, orderId].slice(-100);
      try {
        localStorage.setItem(PROMPTED_RATING_IDS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const addCustomerReview = (
    rating: number,
    comment: string,
    branchId?: string
  ): { ok: boolean; error?: string } => {
    if (!currentUser) {
      return { ok: false, error: 'يرجى تسجيل الدخول لإضافة تقييم.' };
    }
    const cleanComment = comment.trim();
    if (cleanComment.length < 4) {
      return { ok: false, error: 'يرجى كتابة تعليق لا يقل عن 4 أحرف.' };
    }
    const clampedRating = Math.min(5, Math.max(1, Math.round(rating)));
    const branchObj = branchId ? state.branches.find((b) => b.id === branchId) : undefined;
    const newRev: CustomerReview = {
      id: `rev_${Date.now()}`,
      authorName: currentUser.name,
      branchId: branchObj?.id,
      branchName: branchObj?.name,
      googleLink: branchObj?.branch_maps_link,
      rating: clampedRating,
      comment: cleanComment,
      source: 'website',
      createdAt: new Date().toISOString(),
    };
    persistAndBroadcast((prev) => ({
      ...prev,
      reviews: [newRev, ...prev.reviews],
    }));
    void apiFetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newRev),
    }).catch(() => {});
    return { ok: true };
  };

  const deleteCustomerReview: StoreContextValue['deleteCustomerReview'] = async (reviewId) => {
    if (!currentUser || (!isAdminOrOwnerUser(currentUser) && currentUser.role !== 'cashier')) {
      return { ok: false, error: 'صلاحية الإدارة أو الكاشير فقط.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      reviews: prev.reviews.filter((r) => r.id !== reviewId),
    }));
    try {
      await apiFetch(`/api/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' });
    } catch {
      // ignore offline
    }
    return { ok: true };
  };

  const submitOrderFoodRating = (
    orderId: string,
    rating: number,
    comment: string
  ): { ok: boolean; error?: string } => {
    const savedPhoneKey = savedCustomerProfile?.phone
      ? normalizePhoneKey(savedCustomerProfile.phone)
      : '';
    const target = state.orders.find((o) => o.id === orderId);
    if (!target) {
      return { ok: false, error: 'الطلب غير موجود.' };
    }
    const ownsByUid = Boolean(currentUser && target.customerUid === currentUser.uid);
    const ownsByPhone = Boolean(savedPhoneKey && normalizePhoneKey(target.phone) === savedPhoneKey);
    if (!ownsByUid && !ownsByPhone) {
      return { ok: false, error: 'الطلب غير موجود.' };
    }
    const clamped = Math.min(5, Math.max(1, Math.round(rating)));
    const cleanComment = comment.trim() || 'أكل ممتاز وتوصيل سريع';
    const itemIds = Array.from(new Set(target.items.map((i) => i.productId)));
    const branchObj = state.branches.find((b) => b.id === target.branchId);

    const newRev: CustomerReview = {
      id: `rev_${Date.now()}`,
      authorName: currentUser?.name || target.customerName,
      branchId: target.branchId,
      branchName: target.branchName,
      googleLink: branchObj?.branch_maps_link,
      rating: clamped,
      comment: cleanComment,
      orderId,
      itemIds,
      source: 'order_popup',
      createdAt: new Date().toISOString(),
    };

    markOrderRatingPrompted(orderId);

    persistAndBroadcast((prev) => {
      const nextRatings = { ...prev.itemRatings };
      for (const itemId of itemIds) {
        const cur = nextRatings[itemId] ?? { itemId, totalScore: 0, count: 0 };
        nextRatings[itemId] = {
          itemId,
          totalScore: cur.totalScore + clamped,
          count: cur.count + 1,
        };
      }
      return {
        ...prev,
        itemRatings: nextRatings,
        reviews: [newRev, ...prev.reviews],
        orders: prev.orders.map((o) => (o.id === orderId ? { ...o, isRated: true } : o)),
      };
    });

    void apiFetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newRev),
    }).catch(() => {});

    void apiFetch(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isRated: true }),
    }).catch(() => {});

    return { ok: true };
  };

  // CATEGORIES CRUD
  const addCategory = (input: CategoryInput) => {
    if (!hasPermission(currentUser, 'editMenu')) {
      return { ok: false, error: 'صلاحية تعديل المنيو مطلوبة.' };
    }
    if (!input.name.trim()) return { ok: false, error: 'يرجى إدخال اسم القسم.' };
    const cleanName = input.name.trim();
    const newCat: MenuCategory = {
      id: `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      nameEn: input.nameEn.trim() || cleanName,
      subtitle: input.subtitle?.trim() || '',
      subtitleEn: input.subtitleEn?.trim() || '',
      image: input.image || '/src/assets/images/hero_shawarma_feast_1796747216581.jpg',
      sort: Number(input.sort) || state.categories.length + 1,
    };
    persistAndBroadcast((prev) => {
      if (prev.categories.some((c) => c.id === newCat.id || c.name.trim() === cleanName)) {
        return prev;
      }
      return {
        ...prev,
        categories: [...prev.categories, newCat].sort((a, b) => a.sort - b.sort),
      };
    });
    return { ok: true };
  };

  const updateCategory = (id: string, updates: Partial<CategoryInput>) => {
    if (!hasPermission(currentUser, 'editMenu')) {
      return { ok: false, error: 'صلاحية تعديل المنيو مطلوبة.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      categories: prev.categories
        .map((c) => (c.id === id ? { ...c, ...updates } : c))
        .sort((a, b) => a.sort - b.sort),
    }));
    return { ok: true };
  };

  const deleteCategory = (id: string) => {
    if (!hasPermission(currentUser, 'editMenu')) {
      return { ok: false, error: 'صلاحية تعديل المنيو مطلوبة.' };
    }
    if (state.categories.length <= 1) {
      return { ok: false, error: 'يجب الإبقاء على قسم واحد على الأقل.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== id),
    }));
    return { ok: true };
  };

  // MENU ITEMS CRUD
  const addMenuItem: StoreContextValue['addMenuItem'] = (input) => {
    if (!hasPermission(currentUser, 'editMenu')) {
      return { ok: false, error: 'صلاحية تعديل المنيو مطلوبة.' };
    }
    if (!input.name.trim() || input.price <= 0) {
      return { ok: false, error: 'يرجى إدخال اسم الصنف وسعر صحيح.' };
    }
    const now = new Date().toISOString();
    const stockQty = typeof input.stockQuantity === 'number' ? Math.round(input.stockQuantity) : -1;
    const isAvailable = stockQty === 0 ? false : input.isAvailable ?? true;

    const newItem: MenuItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim(),
      nameEn: input.nameEn?.trim() || input.name.trim(),
      desc: input.desc.trim() || 'محضر طازج على الطريقة الدمشقية الأصلية.',
      descEn: input.descEn?.trim() || 'Freshly prepared with authentic Damascene seasoning.',
      price: Number(input.price),
      cost: typeof input.cost === 'number' && input.cost >= 0 ? Number(input.cost) : undefined,
      category: input.category,
      unit: input.unit.trim() || 'طلب',
      unitEn: input.unitEn?.trim() || 'Order',
      image: input.image,
      isAvailable,
      stockQuantity: stockQty,
      popular: Boolean(input.popular),
      pinnedBestSeller: Boolean(input.pinnedBestSeller),
      bogoOffer: Boolean(input.bogoOffer),
      sort: state.menuItems.length + 1,
    };

    const isOffer = newItem.category === 'offers';
    const pushBody = isOffer
      ? `عرض جديد! ${newItem.name}`
      : `صنف جديد! جرب ${newItem.name} دلوقتي`;

    const pushPayload = {
      title: BRAND.name,
      body: pushBody,
      tag: `menu-${newItem.id}`,
    };

    persistAndBroadcast(
      (prev) => {
        if (prev.menuItems.some((m) => m.id === newItem.id)) {
          return prev;
        }
        return {
          ...prev,
          menuItems: [...prev.menuItems, newItem],
          notifications: [
            {
              id: `notif_${Date.now()}`,
              title: pushPayload.title,
              body: pushPayload.body,
              kind: isOffer ? ('new_offer' as const) : ('new_dish' as const),
              createdAt: now,
              byName: currentUser?.name,
            },
            ...prev.notifications,
          ].slice(0, 40),
        };
      },
      undefined,
      pushPayload
    );

    return { ok: true, item: newItem };
  };

  const updateMenuItem: StoreContextValue['updateMenuItem'] = (id, updates) => {
    if (!hasPermission(currentUser, 'editMenu')) {
      return { ok: false, error: 'صلاحية تعديل المنيو مطلوبة.' };
    }
    if (currentUser?.role === 'cashier') {
      return { ok: false, error: 'الكاشير لا يملك صلاحية تعديل الأسعار أو الأصناف.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) => {
        if (m.id !== id) return m;
        const nextStock =
          typeof updates.stockQuantity === 'number'
            ? Math.round(updates.stockQuantity)
            : m.stockQuantity;
        const nextAvailable =
          nextStock === 0
            ? false
            : typeof updates.isAvailable === 'boolean'
            ? updates.isAvailable
            : m.isAvailable;
        return {
          ...m,
          ...updates,
          stockQuantity: nextStock,
          isAvailable: nextAvailable,
        };
      }),
    }));
    return { ok: true };
  };

  const deleteMenuItem: StoreContextValue['deleteMenuItem'] = (id) => {
    if (!hasPermission(currentUser, 'editMenu')) {
      return { ok: false, error: 'صلاحية تعديل المنيو مطلوبة.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      menuItems: prev.menuItems.filter((m) => m.id !== id),
    }));
    return { ok: true };
  };

  const toggleItemAvailability = (id: string) => {
    if (!hasPermission(currentUser, 'editMenu')) {
      return { ok: false, error: 'صلاحية تعديل المنيو مطلوبة.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) => {
        if (m.id !== id) return m;
        const nextAvailable = !m.isAvailable;
        const nextStock = nextAvailable && m.stockQuantity === 0 ? -1 : m.stockQuantity;
        return { ...m, isAvailable: nextAvailable, stockQuantity: nextStock };
      }),
    }));
    return { ok: true };
  };

  const toggleItemPinnedBestSeller = (id: string) => {
    if (!hasPermission(currentUser, 'editMenu')) {
      return { ok: false, error: 'صلاحية تعديل المنيو مطلوبة.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) =>
        m.id === id ? { ...m, pinnedBestSeller: !m.pinnedBestSeller } : m
      ),
    }));
    return { ok: true };
  };

  const toggleItemBogoOffer = (id: string) => {
    if (!hasPermission(currentUser, 'editMenu')) {
      return { ok: false, error: 'صلاحية تعديل المنيو مطلوبة.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) => (m.id === id ? { ...m, bogoOffer: !m.bogoOffer } : m)),
    }));
    return { ok: true };
  };

  const updateItemCost: StoreContextValue['updateItemCost'] = (productId, cost) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) =>
        m.id === productId
          ? {
              ...m,
              cost:
                cost === undefined || Number.isNaN(cost) || cost < 0 ? undefined : Number(cost),
            }
          : m
      ),
    }));
    return { ok: true };
  };

  // BRANCHES CRUD
  const addBranch: StoreContextValue['addBranch'] = (input) => {
    if (!hasPermission(currentUser, 'manageBranches')) {
      return { ok: false, error: 'صلاحية إدارة الفروع مطلوبة.' };
    }
    if (!input.name.trim() || !input.address.trim()) {
      return { ok: false, error: 'يرجى إدخال اسم الفرع والعنوان المكتوب.' };
    }
    const hasCoords = typeof input.branch_lat === 'number' && typeof input.branch_lng === 'number';
    const branchId = `br_${Date.now()}`;
    const newBranch: Branch = {
      id: branchId,
      name: input.name.trim(),
      nameEn: input.nameEn?.trim() || input.name.trim(),
      area: input.area.trim() || 'القاهرة الكبرى',
      areaEn: input.areaEn?.trim() || input.area.trim() || 'Greater Cairo',
      address: input.address.trim(),
      addressEn: input.addressEn?.trim() || input.address.trim(),
      phone: input.phone?.trim() || undefined,
      landline: input.landline?.trim() || undefined,
      hours: input.hours.trim() || 'يومياً ١١:٠٠ صباحاً — ٣:٠٠ فجراً',
      hoursEn: input.hoursEn?.trim() || 'Daily 11:00 AM — 3:00 AM',
      branch_lat: hasCoords ? input.branch_lat : undefined,
      branch_lng: hasCoords ? input.branch_lng : undefined,
      branch_maps_link: input.branch_maps_link?.trim()
        ? input.branch_maps_link.trim()
        : hasCoords
        ? `https://www.google.com/maps?q=${input.branch_lat},${input.branch_lng}`
        : undefined,
    };
    persistAndBroadcast((prev) => ({
      ...prev,
      branches: [...prev.branches, newBranch],
      tables: [...prev.tables, ...generateTablesForBranch(branchId, 10)],
    }));
    return { ok: true };
  };

  const updateBranch: StoreContextValue['updateBranch'] = (id, input) => {
    if (!hasPermission(currentUser, 'manageBranches')) {
      return { ok: false, error: 'صلاحية إدارة الفروع مطلوبة.' };
    }
    if (!input.name.trim() || !input.address.trim()) {
      return { ok: false, error: 'يرجى إدخال اسم الفرع والعنوان المكتوب.' };
    }
    const hasCoords = typeof input.branch_lat === 'number' && typeof input.branch_lng === 'number';
    persistAndBroadcast((prev) => ({
      ...prev,
      branches: prev.branches.map((b) =>
        b.id !== id
          ? b
          : {
              ...b,
              name: input.name.trim(),
              nameEn: input.nameEn?.trim() || b.nameEn || input.name.trim(),
              area: input.area.trim() || b.area,
              areaEn: input.areaEn?.trim() || b.areaEn || input.area.trim(),
              address: input.address.trim(),
              addressEn: input.addressEn?.trim() || b.addressEn || input.address.trim(),
              phone: input.phone !== undefined ? (input.phone.trim() || undefined) : b.phone,
              landline: input.landline !== undefined ? (input.landline.trim() || undefined) : b.landline,
              hours: input.hours.trim() || b.hours,
              hoursEn: input.hoursEn?.trim() || b.hoursEn || input.hours.trim(),
              branch_lat: hasCoords ? input.branch_lat : undefined,
              branch_lng: hasCoords ? input.branch_lng : undefined,
              branch_maps_link: input.branch_maps_link !== undefined
                ? (input.branch_maps_link.trim() || undefined)
                : hasCoords
                ? `https://www.google.com/maps?q=${input.branch_lat},${input.branch_lng}`
                : b.branch_maps_link,
            }
      ),
    }));
    return { ok: true };
  };

  const deleteBranch: StoreContextValue['deleteBranch'] = (id) => {
    if (!hasPermission(currentUser, 'manageBranches')) {
      return { ok: false, error: 'صلاحية إدارة الفروع مطلوبة.' };
    }
    if (state.branches.length <= 1) {
      return { ok: false, error: 'يجب الإبقاء على فرع واحد على الأقل.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      branches: prev.branches.filter((b) => b.id !== id),
      tables: prev.tables.filter((t) => t.branchId !== id),
    }));
    return { ok: true };
  };

  // DELIVERY ZONES
  const addDeliveryZone: StoreContextValue['addDeliveryZone'] = (zone) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    if (!zone.name.trim()) return { ok: false, error: 'يرجى إدخال اسم المنطقة.' };
    const newZone: DeliveryZone = {
      ...zone,
      id: `zone_${Date.now()}`,
      name: zone.name.trim(),
      nameEn: zone.nameEn?.trim() || zone.name.trim(),
      deliveryFee: Math.max(0, Number(zone.deliveryFee) || 0),
      minOrder: Math.max(0, Number(zone.minOrder) || 0),
    };
    persistAndBroadcast((prev) => ({
      ...prev,
      deliveryZones: [...prev.deliveryZones, newZone],
    }));
    return { ok: true };
  };

  const updateDeliveryZone: StoreContextValue['updateDeliveryZone'] = (id, updates) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      deliveryZones: prev.deliveryZones.map((z) => (z.id === id ? { ...z, ...updates } : z)),
    }));
    return { ok: true };
  };

  const deleteDeliveryZone: StoreContextValue['deleteDeliveryZone'] = (id) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      deliveryZones: prev.deliveryZones.filter((z) => z.id !== id),
    }));
    return { ok: true };
  };

  // COUPONS
  const addCoupon: StoreContextValue['addCoupon'] = (coupon) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    const cleanCode = coupon.code.trim().toUpperCase();
    if (!cleanCode || coupon.discountValue <= 0) {
      return { ok: false, error: 'يرجى إدخال كود خصم صحيح وقيمة موجبة.' };
    }
    if (state.coupons.some((c) => c.code.toUpperCase() === cleanCode)) {
      return { ok: false, error: 'هذا الكود موجود بالفعل.' };
    }
    const newCoupon: Coupon = {
      ...coupon,
      id: `cpn_${Date.now()}`,
      code: cleanCode,
      usedCount: 0,
    };
    persistAndBroadcast((prev) => ({
      ...prev,
      coupons: [newCoupon, ...prev.coupons],
    }));
    return { ok: true };
  };

  const updateCoupon: StoreContextValue['updateCoupon'] = (id, updates) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      coupons: prev.coupons.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
    return { ok: true };
  };

  const deleteCoupon: StoreContextValue['deleteCoupon'] = (id) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      coupons: prev.coupons.filter((c) => c.id !== id),
    }));
    return { ok: true };
  };

  // TABLES & RESERVATIONS
  const setBranchTablesCount: StoreContextValue['setBranchTablesCount'] = (branchId, count) => {
    if (!currentUser || (!isAdminOrOwnerUser(currentUser) && currentUser.role !== 'cashier')) {
      return { ok: false, error: 'صلاحية الكاشير أو الإدارة فقط.' };
    }
    const rounded = Math.round(Number(count));
    if (!Number.isFinite(rounded) || rounded < 1 || rounded > 1000) {
      return { ok: false, error: 'عدد الطاولات يجب أن يكون بين 1 و 1000.' };
    }
    const safeCount = rounded;
    persistAndBroadcast((prev) => {
      const others = prev.tables.filter((t) => t.branchId !== branchId);
      const existingMap = new Map(
        prev.tables.filter((t) => t.branchId === branchId).map((t) => [t.tableNumber, t])
      );
      const updatedBranchTables: RestaurantTable[] = [];
      for (let i = 1; i <= safeCount; i++) {
        const found = existingMap.get(i);
        if (found) {
          updatedBranchTables.push({
            id: found.id,
            branchId: found.branchId,
            tableNumber: found.tableNumber,
            status: found.status,
          });
        } else {
          updatedBranchTables.push({
            id: `tbl_${branchId}_${i}`,
            branchId,
            tableNumber: i,
            status: 'available',
          });
        }
      }
      return { ...prev, tables: [...others, ...updatedBranchTables] };
    });

    void apiFetch('/api/admin/tables-count', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ branchId, tables_count: safeCount }),
    }).catch(() => {});

    return { ok: true };
  };

  const updateTableDetails: StoreContextValue['updateTableDetails'] = (tableId, updates) => {
    if (!currentUser || (!isAdminOrOwnerUser(currentUser) && currentUser.role !== 'cashier')) {
      return { ok: false, error: 'صلاحية الكاشير أو الإدارة فقط.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => (t.id === tableId ? { ...t, ...updates } : t)),
    }));
    return { ok: true };
  };

  const createTableReservation: StoreContextValue['createTableReservation'] = (input) => {
    if (!input.customerName.trim() || !/^01[0125][0-9]{8}$/.test(input.customerPhone.trim())) {
      return { ok: false, error: 'يرجى كتابة الاسم ورقم موبايل مصري صحيح (11 رقم).' };
    }
    const branch = state.branches.find((b) => b.id === input.branchId);
    const table = state.tables.find((t) => t.id === input.tableId) || state.tables.find((t) => t.branchId === input.branchId);
    if (!branch) {
      return { ok: false, error: 'يرجى اختيار الفرع أولاً.' };
    }

    const reqDeposit = state.restaurantSettings.requireTableDeposit;
    const depositAmount = reqDeposit ? state.restaurantSettings.tableDepositAmount : 0;
    const now = new Date().toISOString();
    const partySize = Math.max(1, Math.min(1000, Math.round(Number(input.partySize) || 1)));
    const tableCount = Math.max(1, Math.min(1000, Math.round(Number(input.tableCount) || 1)));

    const reservation: TableReservation = {
      id: `res_${Date.now()}`,
      code: `RES-${String(Date.now()).slice(-4)}`,
      customerUid: currentUser?.uid,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      extraPhone: input.extraPhone?.trim() || undefined,
      whatsappNumber: input.whatsappNumber?.trim() || undefined,
      branchId: branch.id,
      branchName: branch.name,
      tableId: table?.id || `tbl_${branch.id}_1`,
      tableNumber: table?.tableNumber || 1,
      tableCount,
      date: input.date,
      time: input.time,
      partySize,
      guestsCount: partySize,
      lat: input.lat,
      lng: input.lng,
      requireDeposit: reqDeposit,
      depositAmount,
      depositPaymentMethod: input.depositPaymentMethod,
      depositSenderPhone: input.depositSenderPhone?.trim() || undefined,
      depositSenderName: input.depositSenderName?.trim() || undefined,
      depositProofUrl: input.depositProofUrl || undefined,
      depositRef: input.depositRef?.trim() || undefined,
      status: reqDeposit ? 'awaiting_deposit' : 'confirmed',
      notes: input.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    persistAndBroadcast(
      (prev) => ({
        ...prev,
        tables: table
          ? prev.tables.map((t) => (t.id === table.id ? { ...t, status: 'reserved' as const } : t))
          : prev.tables,
        reservations: [reservation, ...prev.reservations],
      }),
      undefined,
      undefined,
      {
        type: 'reservation:created',
        eventId: `evt_res_${reservation.id}`,
        senderClientId: clientIdRef.current,
        reservation,
      }
    );

    void apiFetch('/api/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reservation),
    }).catch(() => {});

    return { ok: true, reservation };
  };

  const confirmTableDeposit: StoreContextValue['confirmTableDeposit'] = (reservationId) => {
    if (!currentUser || (!isAdminOrOwnerUser(currentUser) && currentUser.role !== 'cashier')) {
      return { ok: false, error: 'صلاحية الكاشير أو الإدارة فقط.' };
    }
    const now = new Date().toISOString();
    persistAndBroadcast((prev) => ({
      ...prev,
      reservations: prev.reservations.map((r) =>
        r.id === reservationId ? { ...r, status: 'confirmed', updatedAt: now } : r
      ),
    }));
    return { ok: true };
  };

  const cancelTableReservation: StoreContextValue['cancelTableReservation'] = (reservationId) => {
    if (!currentUser || (!isAdminOrOwnerUser(currentUser) && currentUser.role !== 'cashier')) {
      return { ok: false, error: 'صلاحية الكاشير أو الإدارة فقط.' };
    }
    const target = state.reservations.find((r) => r.id === reservationId);
    if (!target) return { ok: false, error: 'الحجز غير موجود.' };
    const now = new Date().toISOString();
    persistAndBroadcast((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === target.tableId ? { ...t, status: 'available' } : t
      ),
      reservations: prev.reservations.map((r) =>
        r.id === reservationId ? { ...r, status: 'cancelled', updatedAt: now } : r
      ),
    }));
    return { ok: true };
  };

  // EXPENSES & SHIFTS
  const addExpense: StoreContextValue['addExpense'] = (data) => {
    if (!currentUser || !isAdminOrOwnerUser(currentUser)) {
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
    if (!currentUser || !isAdminOrOwnerUser(currentUser)) {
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
    if (!currentUser || !isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    return { ok: true };
  };

  const closeShift: StoreContextValue['closeShift'] = (data) => {
    if (!currentUser || !isAdminOrOwnerUser(currentUser)) {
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

  // TEAM & PERMISSIONS
  const fetchStaffUsers = async () => {
    if (!currentUser || (currentUser.role !== 'admin' && (currentUser.role as string) !== 'owner')) return;
    try {
      const res = await apiFetch('/api/users');
      const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; users?: UserAccount[] }>(res);
      if (res.ok && parsed.parsed && Array.isArray(parsed.data?.users)) {
        const usersListSafe = parsed.data.users;
        persistAndBroadcast((prev) => {
          const nextUsers = { ...prev.users };
          for (const u of usersListSafe) {
            const uId = u.uid || (u as any).id;
            if (!uId) continue;
            nextUsers[uId] = {
              ...u,
              uid: uId,
              preferredBranchId: u.preferredBranchId || (u as any).branchId || (u as any).branch || '',
              permissions: u.permissions || DEFAULT_PERMISSIONS_BY_ROLE[u.role] || DEFAULT_PERMISSIONS_BY_ROLE.cashier,
            };
          }
          return { ...prev, users: nextUsers };
        });
      }
    } catch {
      // ignore network fetch errors on silent refresh
    }
  };

  const upsertStaffUserByEmail: StoreContextValue['upsertStaffUserByEmail'] = async (
    rawEmail,
    name,
    role,
    permissions,
    password,
    branchId
  ) => {
    if (!currentUser || (currentUser.role !== 'admin' && (currentUser.role as string) !== 'owner')) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    const email = rawEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' };
    }
    const cleanPass = password?.trim() || '';
    if (!cleanPass || cleanPass.length < 4) {
      return { ok: false, error: 'كلمة المرور يجب ألا تقل عن 4 أحرف.' };
    }

    try {
      const res = await apiFetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email,
          password: cleanPass,
          role,
          permissions,
          branch: branchId || '',
          branchId: branchId || '',
        }),
      });
      const parsed = await safeReadJson<{
        ok?: boolean;
        success?: boolean;
        error?: string;
        message?: string;
        id?: string;
        user?: UserAccount & { id?: string; branch?: string; branchId?: string };
      }>(res);
      if (!parsed.parsed) {
        return { ok: false, error: parsed.error };
      }
      const data = parsed.data;
      const succeeded = res.ok && data.success !== false && (data.ok === true || data.success === true);
      if (!succeeded) {
        return { ok: false, error: data.error || 'تعذر إنشاء المستخدم.' };
      }
      if (data.user) {
        const u = data.user;
        const uId = u.uid || u.id || data.id || `usr_${Date.now()}`;
        persistAndBroadcast((prev) => ({
          ...prev,
          users: {
            ...prev.users,
            [uId]: {
              ...u,
              uid: uId,
              preferredBranchId: u.preferredBranchId || u.branchId || u.branch || branchId || '',
              permissions: u.permissions || DEFAULT_PERMISSIONS_BY_ROLE[u.role] || DEFAULT_PERMISSIONS_BY_ROLE.cashier,
            },
          },
        }));
      }
      await fetchStaffUsers();
      return { ok: true, message: data.message || 'تم انشاء المستخدم بنجاح' };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'تعذر الاتصال بالخادم لحفظ المستخدم.' };
    }
  };

  const deleteStaffUser: StoreContextValue['deleteStaffUser'] = async (targetUid) => {
    if (!currentUser || (currentUser.role !== 'admin' && (currentUser.role as string) !== 'owner')) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    const target = state.users[targetUid];
    if (target?.uid === currentUser.uid) {
      return { ok: false, error: 'لا يمكنك حذف حسابك الحالي.' };
    }
    if (target?.uid === 'admin1' || ['admin@elmotam.com', 'khaledalnimr2212003@gmail.com'].includes((target?.email || '').toLowerCase())) {
      return { ok: false, error: 'لا يمكن حذف حساب المالك الرئيسي.' };
    }
    try {
      const res = await apiFetch(`/api/users/${encodeURIComponent(targetUid)}`, {
        method: 'DELETE',
      });
      const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; error?: string }>(res);
      if (!parsed.parsed) {
        return { ok: false, error: parsed.error };
      }
      const data = parsed.data;
      const succeeded = res.ok && data.success !== false && (data.ok === true || data.success === true);
      if (!succeeded) {
        return { ok: false, error: data.error || 'تعذر حذف الحساب من الخادم.' };
      }
      persistAndBroadcast((prev) => {
        const nextUsers = { ...prev.users };
        delete nextUsers[targetUid];
        return { ...prev, users: nextUsers };
      });
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'تعذر الاتصال بالخادم' };
    }
  };

  const setUserRole: StoreContextValue['setUserRole'] = async (targetUid, role) => {
    if (!currentUser || (currentUser.role !== 'admin' && (currentUser.role as string) !== 'owner')) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    const target = state.users[targetUid];
    if (!target) return { ok: false, error: 'المستخدم غير موجود.' };
    if (
      (target.uid === 'admin1' || ['admin@elmotam.com', 'khaledalnimr2212003@gmail.com'].includes((target.email || '').toLowerCase())) &&
      role !== 'admin' &&
      role !== 'owner'
    ) {
      return { ok: false, error: 'لا يمكن سحب صلاحية الإدارة من المالك الرئيسي.' };
    }
    const nextPerms = DEFAULT_PERMISSIONS_BY_ROLE[role] || DEFAULT_PERMISSIONS_BY_ROLE.cashier;
    try {
      const res = await apiFetch(`/api/users/${encodeURIComponent(targetUid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, permissions: nextPerms, name: target.name, active: (target as any).active ?? 1 }),
      });
      const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; error?: string }>(res);
      if (!parsed.parsed) {
        return { ok: false, error: parsed.error };
      }
      const data = parsed.data;
      const succeeded = res.ok && data.success !== false && (data.ok === true || data.success === true);
      if (!succeeded) {
        return { ok: false, error: data.error || 'تعذر تحديث دور المستخدم' };
      }
      persistAndBroadcast((prev) => ({
        ...prev,
        users: {
          ...prev.users,
          [targetUid]: {
            ...prev.users[targetUid],
            role,
            permissions: nextPerms,
          },
        },
      }));
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'تعذر الاتصال بالخادم' };
    }
  };

  const updateUserActive: StoreContextValue['updateUserActive'] = async (targetUid, active) => {
    if (!currentUser || (currentUser.role !== 'admin' && (currentUser.role as string) !== 'owner')) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    const target = state.users[targetUid];
    if (!target) return { ok: false, error: 'المستخدم غير موجود.' };
    try {
      const res = await apiFetch(`/api/users/${encodeURIComponent(targetUid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: active ? 1 : 0, name: target.name, role: target.role, permissions: target.permissions }),
      });
      const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; error?: string }>(res);
      if (!parsed.parsed) {
        return { ok: false, error: parsed.error };
      }
      const data = parsed.data;
      const succeeded = res.ok && data.success !== false && (data.ok === true || data.success === true);
      if (!succeeded) {
        return { ok: false, error: data.error || 'تعذر تحديث حالة المستخدم' };
      }
      persistAndBroadcast((prev) => ({
        ...prev,
        users: {
          ...prev.users,
          [targetUid]: {
            ...prev.users[targetUid],
            active: active ? 1 : 0,
          } as any,
        },
      }));
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'تعذر الاتصال بالخادم' };
    }
  };

  const resetStaffUserPassword: StoreContextValue['resetStaffUserPassword'] = async (targetUid, newPassword) => {
    if (!currentUser || (currentUser.role !== 'admin' && (currentUser.role as string) !== 'owner')) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    if (!newPassword || newPassword.trim().length < 4) {
      return { ok: false, error: 'كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف.' };
    }
    try {
      const res = await apiFetch(`/api/users/${encodeURIComponent(targetUid)}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: newPassword.trim() }),
      });
      const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; error?: string; message?: string }>(res);
      if (!parsed.parsed) {
        return { ok: false, error: parsed.error };
      }
      const data = parsed.data;
      const succeeded = res.ok && data.success !== false && (data.ok === true || data.success === true);
      if (!succeeded) {
        return { ok: false, error: data.error || 'تعذر تغيير كلمة المرور' };
      }
      return { ok: true, message: data.message || 'تم تغيير كلمة المرور بنجاح' };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'تعذر الاتصال بالخادم' };
    }
  };

  const updateUserPermissions: StoreContextValue['updateUserPermissions'] = (
    targetUid,
    permissions
  ) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    const target = state.users[targetUid];
    if (!target) return { ok: false, error: 'المستخدم غير موجود.' };
    persistAndBroadcast((prev) => ({
      ...prev,
      users: {
        ...prev.users,
        [targetUid]: {
          ...prev.users[targetUid],
          permissions,
        },
      },
    }));
    return { ok: true };
  };

  const updateLoyaltySettings: StoreContextValue['updateLoyaltySettings'] = (updates) => {
    if (!hasPermission(currentUser, 'manageLoyalty')) {
      return { ok: false, error: 'صلاحية إدارة كارت الولاء مطلوبة.' };
    }
    persistAndBroadcast((prev) => {
      const nextNeeded =
        updates.orders_needed === null
          ? null
          : updates.orders_needed !== undefined
          ? Math.max(1, Math.round(updates.orders_needed))
          : prev.loyaltySettings.orders_needed;
      return {
        ...prev,
        loyaltySettings: {
          ...prev.loyaltySettings,
          ...updates,
          orders_needed: nextNeeded,
        },
      };
    });
    return { ok: true };
  };

  const updateRestaurantSettings: StoreContextValue['updateRestaurantSettings'] = (updates) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    if (updates.whatsappNumber !== undefined) {
      const cleanDigits = updates.whatsappNumber.replace(/[^\d]/g, '');
      if (cleanDigits.length < 8) {
        return {
          ok: false,
          error: 'يرجى إدخال رقم واتساب صحيح بكود الدولة (مثال: +201012345678).',
        };
      }
      const normalizedWithCode = `+${cleanDigits}`;
      updates = { ...updates, whatsappNumber: normalizedWithCode };
    }
    if (updates.hotline !== undefined && !updates.hotline.trim()) {
      return { ok: false, error: 'يرجى إدخال رقم الخط الساخن الأساسي.' };
    }
    if (updates.heroSlides && updates.heroSlides.length > 10) {
      updates = { ...updates, heroSlides: updates.heroSlides.slice(0, 10) };
    }
    persistAndBroadcast((prev) => ({
      ...prev,
      restaurantSettings: {
        ...prev.restaurantSettings,
        ...updates,
      },
    }));
    return { ok: true };
  };

  const saveConfigToServer: StoreContextValue['saveConfigToServer'] = async (partialConfig) => {
    if (!currentUser || String(currentUser.role) !== 'admin' && String(currentUser.role) !== 'owner') {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    try {
      const res = await apiFetch('/api/admin/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partialConfig),
      });
      const parsed = await safeReadJson<{ ok?: boolean; error?: string }>(res);
      if (!res.ok || (parsed.parsed && parsed.data.ok === false)) {
        const errMsg = parsed.parsed
          ? parsed.data.error || 'تعذر حفظ الإعدادات على الخادم.'
          : parsed.error || 'تعذر حفظ الإعدادات على الخادم.';
        return { ok: false, error: errMsg };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'تعذر الاتصال بالخادم.' };
    }
  };

  const saveBrandingToServer: StoreContextValue['saveBrandingToServer'] = async ({
    restaurantName,
    restaurantNameEn,
    logoFile,
    logoUrl,
    restoreDefault,
  }) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    try {
      let res: Response;
      if (logoFile) {
        const form = new FormData();
        form.append('restaurantName', restaurantName.trim());
        form.append('restaurantNameEn', restaurantNameEn.trim());
        form.append('logo', logoFile);
        const blobs = await resizeLogoFileToPngBlobs(logoFile);
        if (blobs) {
          form.append('icon192', blobs.icon192Blob, 'icon-192.png');
          form.append('icon512', blobs.icon512Blob, 'icon-512.png');
        }
        res = await apiFetch('/api/admin/branding', {
          method: 'POST',
          body: form,
        });
      } else {
        let logoDataUrl: string | undefined;
        let icon192DataUrl: string | undefined;
        let icon512DataUrl: string | undefined;

        if (!restoreDefault && logoUrl && logoUrl.startsWith('data:image/')) {
          logoDataUrl = logoUrl;
          const resized = await resizeLogoToPngIcons(logoUrl);
          if (resized) {
            icon192DataUrl = resized.icon192DataUrl;
            icon512DataUrl = resized.icon512DataUrl;
          }
        }

        res = await apiFetch('/api/admin/branding', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            restaurantName: restaurantName.trim(),
            restaurantNameEn: restaurantNameEn.trim(),
            logoDataUrl,
            icon192DataUrl,
            icon512DataUrl,
            logoUrl: !logoDataUrl && logoUrl ? logoUrl : undefined,
            restoreDefault: Boolean(restoreDefault),
          }),
        });
      }

      const data = (await res.json()) as {
        ok?: boolean;
        success?: boolean;
        branding_version?: number;
        logo_url?: string | null;
        error?: string;
      };
      if (!res.ok || data.success === false || !data.ok) {
        return { ok: false, error: data.error || 'تعذر حفظ الهوية على الخادم.' };
      }

      const nextVer = Number(data.branding_version || (state.restaurantSettings.brandingVersion || 1) + 1);
      const rawLogo = restoreDefault ? '' : data.logo_url || logoUrl || '';
      const versionedLogo = rawLogo ? withBrandingVersion(rawLogo, nextVer) : undefined;

      persistAndBroadcast((prev) => ({
        ...prev,
        restaurantSettings: {
          ...prev.restaurantSettings,
          heroTitleAr: restaurantName.trim(),
          heroTitleEn: restaurantNameEn.trim(),
          logoUrl: versionedLogo,
          brandingVersion: nextVer,
        },
      }));

      await resetPwaCachesAndServiceWorkers(nextVer);
      return { ok: true, brandingVersion: nextVer, logoUrl: versionedLogo || null };
    } catch {
      return { ok: false, error: 'تعذر الاتصال بالخادم لتحديث الشعار.' };
    }
  };

  const deleteBrandingLogo: StoreContextValue['deleteBrandingLogo'] = async () => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    try {
      const res = await apiFetch('/api/admin/branding/logo', {
        method: 'DELETE',
      });
      const data = (await res.json()) as {
        ok?: boolean;
        success?: boolean;
        branding_version?: number;
        error?: string;
      };
      if (!res.ok || data.success === false || !data.ok) {
        return { ok: false, error: data.error || 'تعذر حذف الشعار من الخادم.' };
      }

      const nextVer = Number(data.branding_version || (state.restaurantSettings.brandingVersion || 1) + 1);
      persistAndBroadcast((prev) => ({
        ...prev,
        restaurantSettings: {
          ...prev.restaurantSettings,
          logoUrl: undefined,
          brandingVersion: nextVer,
        },
      }));

      await resetPwaCachesAndServiceWorkers(nextVer);
      return { ok: true, brandingVersion: nextVer };
    } catch {
      return { ok: false, error: 'تعذر الاتصال بالخادم لحذف الشعار.' };
    }
  };

  const saveWelcomeMessageToServer: StoreContextValue['saveWelcomeMessageToServer'] = async (
    welcomeMessage
  ) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    const clean = welcomeMessage.trim() || 'أهلا بيك في مطعم النمر';
    persistAndBroadcast((prev) => ({
      ...prev,
      restaurantSettings: {
        ...prev.restaurantSettings,
        welcomeMessageAr: clean,
      },
    }));
    try {
      const res = await apiFetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ welcome_message: clean }),
      });
      if (!res.ok) {
        return { ok: false, error: 'تم الحفظ محلياً، تعذر التحديث على الخادم.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'تم الحفظ محلياً فقط.' };
    }
  };

  const saveGoogleOAuthSettings: StoreContextValue['saveGoogleOAuthSettings'] = async ({
    clientId,
    clientSecret,
    clearSecret,
  }) => {
    if (!isAdminOrOwnerUser(currentUser)) {
      return { ok: false, error: 'صلاحية الإدارة فقط.' };
    }
    try {
      const payload: Record<string, unknown> = {
        google_client_id: clientId.trim(),
      };
      if (clearSecret) {
        payload.clear_google_secret = true;
      } else if (clientSecret && clientSecret.trim()) {
        payload.google_client_secret = clientSecret.trim();
      }
      const res = await apiFetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        google_client_id?: string;
        db_google_client_id?: string;
        google_secret_configured?: boolean;
        google_oauth_configured?: boolean;
      };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'تعذر حفظ إعدادات جوجل.' };
      }
      persistAndBroadcast((prev) => ({
        ...prev,
        restaurantSettings: {
          ...prev.restaurantSettings,
          googleClientId: data.google_client_id ?? prev.restaurantSettings.googleClientId,
          dbGoogleClientId: data.db_google_client_id ?? clientId.trim(),
          googleSecretConfigured:
            data.google_secret_configured !== undefined
              ? Boolean(data.google_secret_configured)
              : prev.restaurantSettings.googleSecretConfigured,
          googleOauthConfigured:
            data.google_oauth_configured !== undefined
              ? Boolean(data.google_oauth_configured)
              : prev.restaurantSettings.googleOauthConfigured,
        },
      }));
      return {
        ok: true,
        googleClientId: data.google_client_id,
        dbGoogleClientId: data.db_google_client_id,
        googleSecretConfigured: data.google_secret_configured,
        googleOauthConfigured: data.google_oauth_configured,
      };
    } catch {
      return { ok: false, error: 'تعذر الاتصال بالخادم لحفظ إعدادات جوجل.' };
    }
  };

  const sendAdminNotification: StoreContextValue['sendAdminNotification'] = (title, body) => {
    if (!hasPermission(currentUser, 'sendNotifications')) {
      return { ok: false, error: 'صلاحية إرسال الإشعارات مطلوبة.' };
    }
    if (!body.trim()) {
      return { ok: false, error: 'يرجى كتابة نص الإشعار.' };
    }
    const cleanTitle = title.trim() || BRAND.name;
    const cleanBody = body.trim();
    const now = new Date().toISOString();

    const pushPayload = {
      title: cleanTitle,
      body: cleanBody,
      tag: `admin-${Date.now()}`,
    };

    persistAndBroadcast(
      (prev) => ({
        ...prev,
        notifications: [
          {
            id: `notif_${Date.now()}`,
            title: cleanTitle,
            body: cleanBody,
            kind: 'custom' as const,
            createdAt: now,
            byName: currentUser?.name,
          },
          ...prev.notifications,
        ].slice(0, 40),
      }),
      undefined,
      pushPayload
    );

    return { ok: true };
  };

  const recordQrScan = (rawKey: string) => {
    const key = rawKey.trim() || 'all';
    const now = new Date().toISOString();
    persistAndBroadcast((prev) => {
      const existing = prev.qrTracking?.[key] || { scans: 0, opens: 0 };
      return {
        ...prev,
        qrTracking: {
          ...(prev.qrTracking || {}),
          [key]: {
            ...existing,
            scans: existing.scans + 1,
            lastScanAt: now,
          },
        },
      };
    });
  };

  const recordMenuLinkOpen = (rawKey: string) => {
    const key = rawKey.trim() || 'all';
    const now = new Date().toISOString();
    persistAndBroadcast((prev) => {
      const existing = prev.qrTracking?.[key] || { scans: 0, opens: 0 };
      return {
        ...prev,
        qrTracking: {
          ...(prev.qrTracking || {}),
          [key]: {
            ...existing,
            opens: existing.opens + 1,
            lastOpenAt: now,
          },
        },
      };
    });
  };

  return (
    <StoreContext.Provider
      value={{
        currentUser,
        usersList,
        deliveryDrivers,
        cart: state.cart,
        cartCount,
        cartSubtotal,
        categories: state.categories,
        menuItems: state.menuItems,
        bestSellerItems,
        lowStockItems,
        branches: state.branches,
        deliveryZones: state.deliveryZones,
        coupons: state.coupons,
        tables: state.tables,
        reservations: state.reservations,
        myReservations,
        orders: state.orders,
        myOrders,
        expenses: state.expenses,
        shifts: state.shifts,
        reviews: state.reviews,
        itemRatings: state.itemRatings,
        loyaltyCards: state.loyaltyCards,
        loyaltySettings: state.loyaltySettings,
        restaurantSettings: state.restaurantSettings,
        openStatus,
        notifications: state.notifications,
        qrTracking: state.qrTracking || {},
        liveAlerts,
        preselectedBranchId,
        setPreselectedBranchId,
        dismissAlert,
        getLoyaltyCardForPhone,
        canApplyLoyaltyRewardForPhone,
        getItemAverageRating,
        activeTheme,
        colorMode,
        setColorMode,
        toggleColorMode,
        isUsingDefaultAdminPassword: state.isDefaultAdminPassword,
        savedCustomerProfile,
        saveCustomerPref,
        setSaveCustomerPref,
        saveCustomerProfileData,
        clearSavedCustomerProfile,
        findSavedProfileByPhone,
        authToken,
        isGuestSession,
        authReady,
        needsNameCompletion,
        completeProfileName,
        signInWithCredentials,
        loginWithServer,
        bootstrapAdminAccount,
        registerWithServer,
        enterAsGuest,
        signInWithEmail,
        changeAdminPassword,
        changeAdminCredentials,
        signOut,
        updateMyProfile,
        addToCart,
        updateCartItem,
        removeCartItem,
        clearCart,
        placeOrder,
        advanceOrderStatus,
        confirmClosedOrder,
        assignOrderToDelivery,
        confirmOrderWhatsapp,
        autoCancelExpiredWhatsappOrders,
        cancelOrder,
        verifyOrderPayment,
        rejectOrderPayment,
        addCustomerReview,
        deleteCustomerReview,
        submitOrderFoodRating,
        promptedRatingIds,
        markOrderRatingPrompted,
        addCategory,
        updateCategory,
        deleteCategory,
        addMenuItem,
        updateMenuItem,
        deleteMenuItem,
        toggleItemAvailability,
        toggleItemPinnedBestSeller,
        toggleItemBogoOffer,
        updateItemCost,
        addBranch,
        updateBranch,
        deleteBranch,
        addDeliveryZone,
        updateDeliveryZone,
        deleteDeliveryZone,
        addCoupon,
        updateCoupon,
        deleteCoupon,
        setBranchTablesCount,
        updateTableDetails,
        createTableReservation,
        confirmTableDeposit,
        cancelTableReservation,
        addExpense,
        editExpense,
        deleteExpense,
        closeShift,
        upsertStaffUserByEmail,
        deleteStaffUser,
        setUserRole,
        updateUserActive,
        resetStaffUserPassword,
        fetchStaffUsers,
        updateUserPermissions,
        updateLoyaltySettings,
        updateRestaurantSettings,
        saveConfigToServer,
        saveBrandingToServer,
        deleteBrandingLogo,
        saveWelcomeMessageToServer,
        saveGoogleOAuthSettings,
        sendAdminNotification,
        recordQrScan,
        recordMenuLinkOpen,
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
