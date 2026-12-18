export type UserRole =
  | 'customer'
  | 'cashier'
  | 'delivery'
  | 'admin'
  | 'accountant'
  | 'sales'
  | 'warehouse'
  | 'hall_cashier'
  | 'delivery_cashier';

export interface UserPermissions {
  viewOrders: boolean;
  editMenu: boolean;
  manageBranches: boolean;
  manageLoyalty: boolean;
  sendNotifications: boolean;
  viewReports: boolean;
}

export type PermissionKey = keyof UserPermissions;

export type RoleSectionKey =
  | 'menu'
  | 'orders'
  | 'reservations'
  | 'customers'
  | 'reports'
  | 'settings'
  | 'reviews'
  | 'paymentGateways'
  | 'deliveryZones';

export type RolePermissionsMatrix = {
  delivery: Record<RoleSectionKey, boolean>;
  cashier: Record<RoleSectionKey, boolean>;
  admin: Record<RoleSectionKey, boolean>;
  accountant?: Record<RoleSectionKey, boolean>;
  sales?: Record<RoleSectionKey, boolean>;
  warehouse?: Record<RoleSectionKey, boolean>;
};

export interface PaymentGatewaysConfig {
  cash: boolean;
  vodafone_cash: boolean;
  instapay: boolean;
  online_card: boolean;
  kashier: {
    enabled: boolean;
    merchantId: string;
    testMode: boolean;
  };
  paymob: {
    enabled: boolean;
    iframeId: string;
    integrationId: string;
    testMode: boolean;
  };
  fawry: {
    enabled: boolean;
    merchantCode: string;
    testMode: boolean;
  };
}

export type NotificationTriggerType =
  | 'confirmed'
  | 'preparing'
  | 'delivering'
  | 'nearby'
  | 'delivered'
  | 'rating_prompt';

export interface NotificationTemplate {
  id: string;
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
  triggerType: NotificationTriggerType;
  active: boolean;
}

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
  orders_needed: number | null;
}

export interface HeroSlide {
  id: string;
  imageUrl: string;
  caption?: string;
}

export interface SocialLinks {
  facebook: string;
  facebookEnabled?: boolean;
  instagram: string;
  instagramEnabled?: boolean;
  tiktok: string;
  tiktokEnabled?: boolean;
  youtube?: string;
  youtubeEnabled?: boolean;
  telegram?: string;
  telegramEnabled?: boolean;
}

export interface PaymentMethodToggles {
  cash: boolean;
  vodafone_cash: boolean;
  instapay: boolean;
  online_card: boolean;
}

export interface WorkingHoursConfig {
  openTime: string; // HH:mm e.g. "12:00"
  closeTime: string; // HH:mm e.g. "03:00"
  daysOff: number[]; // 0=Sun ... 5=Fri ... 6=Sat
  allowPreOrders: boolean;
}

export type ColorMode = 'light' | 'dark';

export type ThemeFont = 'Cairo' | 'Tajawal' | 'Poppins' | 'Roboto' | 'Amiri' | 'Changa';

export interface ThemeConfig {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor?: string;
  textColor?: string;
  fontFamily: ThemeFont;
}

export interface SavedCustomerProfile {
  name: string;
  phone: string;
  additionalPhone?: string;
  whatsappNumber?: string;
  landline?: string;
  writtenAddress: string;
  lat?: number;
  lng?: number;
  preferredBranchId: string;
  updatedAt: string;
}

export interface RestaurantSettings {
  hotline: string;
  showHotline?: boolean;
  extraHotlines: string[];
  whatsappNumber: string;
  vodafoneCashNumber: string;
  instaPayNumber: string;
  paymentMethods: PaymentMethodToggles;
  homeBranchesCount: number;
  heroTitleAr: string;
  heroTitleEn: string;
  heroSubtitleAr: string;
  heroSubtitleEn: string;
  splashSubtitleAr?: string;
  splashSubtitleEn?: string;
  foundingText?: string;
  showFoundingText?: boolean;
  welcomeMessageAr?: string;
  brandingVersion?: number;
  logoUrl?: string;
  googleClientId?: string;
  dbGoogleClientId?: string;
  googleSecretConfigured?: boolean;
  googleEnvConfigured?: boolean;
  googleOauthConfigured?: boolean;
  orderNumberPrefix?: string;
  orderSequence?: number;
  availableTablesToShow?: number;
  depositCustomMessage?: string;
  autoTranslateEnabled?: boolean;
  showBestSellersFirst?: boolean;
  heroSlides: HeroSlide[];
  socialLinks: SocialLinks;
  workingHours: WorkingHoursConfig;
  requireTableDeposit: boolean;
  tableDepositAmount: number;
  rolePermissions?: RolePermissionsMatrix;
  paymentGateways?: PaymentGatewaysConfig;
  notificationTemplates?: NotificationTemplate[];
  globalTheme: ThemeConfig;
  themeCustomizedV2?: boolean;
}

export interface PushNotificationRecord {
  id: string;
  title: string;
  body: string;
  kind: 'custom' | 'new_dish' | 'new_offer' | 'delivering' | 'reservation';
  createdAt: string;
  byName?: string;
}

export interface UserAccount {
  uid: string;
  email: string;
  password?: string;
  name: string;
  displayNameSet?: boolean;
  phone: string;
  additionalPhone: string;
  whatsappNumber?: string;
  landline?: string;
  savedAddress: string;
  preferredBranchId: string;
  role: UserRole;
  permissions: UserPermissions;
  authProvider?: 'email' | 'google';
  createdAt: string;
  lastLoginAt: string;
}

export type CategoryId = string;

export interface MenuCategory {
  id: string;
  name: string;
  nameEn: string;
  subtitle: string;
  subtitleEn: string;
  image: string;
  sort: number;
}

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
  image?: string;
  isAvailable: boolean;
  stockQuantity: number; // -1 = unlimited
  popular?: boolean;
  pinnedBestSeller?: boolean;
  bogoOffer?: boolean; // Buy 1 Get 1 Free (1+1)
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
  bogoOffer?: boolean;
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
  bogoFreeQty?: number;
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
  whatsappNumber?: string;
  landline?: string;
  orderType?: 'delivery' | 'pickup';
  pickupTime?: string;
  writtenAddress: string;
  deliveryLat?: number;
  deliveryLng?: number;
  deliveryMapLink?: string;
  deliveryZoneId?: string;
  deliveryZoneName?: string;
  deliveryEta?: string;
  branchId: string;
  branchName: string;
  branchNameEn?: string;
  assignedDeliveryUid?: string;
  assignedDeliveryName?: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  couponCode?: string;
  couponDiscount?: number;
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
  scheduledDeliveryTime?: string;
  placedWhileClosed?: boolean;
  confirmedWhileClosed?: boolean;
  whatsappConfirmed?: boolean;
  isRated?: boolean;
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
  phone?: string;
  landline?: string;
  hours: string;
  hoursEn?: string;
  branch_lat?: number;
  branch_lng?: number;
  branch_maps_link?: string;
}

export interface DeliveryZone {
  id: string;
  name: string;
  nameEn?: string;
  branchId?: string; // 'all' or specific branchId
  deliveryFee: number;
  minOrder: number;
  deliveryTime: string;
  deliveryTimeEn?: string;
  isActive: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  applyTo?: 'whole_order' | 'specific_items';
  targetItemIds?: string[];
  minOrder: number;
  expiryDate: string; // YYYY-MM-DD
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
}

export interface RestaurantTable {
  id: string;
  branchId: string;
  tableNumber: number;
  status: 'available' | 'reserved';
}

export type ReservationStatus = 'awaiting_deposit' | 'confirmed' | 'cancelled';

export interface TableReservation {
  id: string;
  code: string;
  customerUid?: string;
  customerName: string;
  customerPhone: string;
  extraPhone?: string;
  whatsappNumber?: string;
  branchId: string;
  branchName: string;
  tableId: string;
  tableNumber: number;
  seats?: number;
  tableCount?: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  partySize: number;
  guestsCount?: number;
  lat?: number;
  lng?: number;
  requireDeposit: boolean;
  depositAmount: number;
  depositPaymentMethod?: 'vodafone_cash' | 'instapay' | 'visa';
  depositSenderPhone?: string;
  depositSenderName?: string;
  depositProofUrl?: string;
  depositRef?: string;
  status: ReservationStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerReview {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  orderId?: string;
  branchId?: string;
  branchName?: string;
  googleLink?: string;
  itemIds?: string[];
  source: 'google_maps' | 'website' | 'order_popup';
  createdAt: string;
}

export interface ItemRatingRecord {
  itemId: string;
  totalScore: number;
  count: number;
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

export interface QrTrackingEntry {
  scans: number;
  opens: number;
  lastScanAt?: string;
  lastOpenAt?: string;
}

export type AppPage =
  | 'login'
  | 'home'
  | 'menu'
  | 'branches'
  | 'reservations'
  | 'cart'
  | 'orders'
  | 'account'
  | 'cashier'
  | 'hall-cashier'
  | 'delivery-cashier'
  | 'admin'
  | 'admin-login'
  | 'cashier-login'
  | 'qr'
  | 'kitchen'
  | 'kds'
  | 'order-online'
  | 'track'
  | 'reserve'
  | 'review';
