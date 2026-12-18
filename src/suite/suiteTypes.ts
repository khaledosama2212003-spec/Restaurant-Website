export interface SuiteCoupon {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  maxDiscount: number;
  expiresAt: string;
  maxUses: number;
  usedCount: number;
  totalSaved: number;
  scope: 'hall' | 'delivery' | 'both';
  active: boolean;
  createdAt: string;
}

export interface SuiteLoyaltyAccount {
  phone: string;
  name: string;
  birthday: string;
  points: number;
  totalSpent: number;
  lastBirthdayYear: number;
  updatedAt: string;
}

export interface SuiteLoyaltyLog {
  id: string;
  phone: string;
  type: 'earn' | 'redeem' | 'birthday';
  points: number;
  amountEgp: number;
  note: string;
  createdAt: string;
}

export interface SuiteInventoryItem {
  id: string;
  name: string;
  unit: 'kg' | 'piece' | 'liter';
  qty: number;
  minQty: number;
  costPrice: number;
  branchId: string;
  consumedQty: number;
  wasteQty: number;
  updatedAt: string;
}

export interface SuiteRecipeIngredient {
  inventoryId: string;
  name: string;
  qty: number;
  unit: string;
}

export interface SuiteRecipe {
  productId: string;
  productName: string;
  ingredients: SuiteRecipeIngredient[];
  updatedAt: string;
}

export interface SuiteSupplier {
  id: string;
  name: string;
  phone: string;
  materials: string;
  totalDue: number;
  createdAt: string;
}

export interface SuitePurchaseItem {
  inventoryId: string;
  name: string;
  qty: number;
  unitCost: number;
}

export interface SuitePurchaseInvoice {
  id: string;
  supplierId: string;
  supplierName: string;
  items: SuitePurchaseItem[];
  total: number;
  paid: number;
  date: string;
  notes: string;
  createdAt: string;
}

export interface SuiteEmployee {
  id: string;
  name: string;
  role: string;
  phone: string;
  monthlySalary: number;
  hireDate: string;
  shiftStart: string; // HH:mm
  branchId: string;
  active: boolean;
  createdAt: string;
}

export interface SuiteAttendance {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string; // YYYY-MM-DD
  clockIn: string;
  clockOut: string;
  lateMinutes: number;
  hoursWorked: number;
  status: 'present' | 'late' | 'absent';
  overtimeEgp: number;
  deductionEgp: number;
  notes: string;
}

export interface SuiteReview {
  id: string;
  orderId: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  foodRating: number;
  serviceRating: number;
  speedRating: number;
  avgRating: number;
  note: string;
  alertSent: boolean;
  branchId: string;
  createdAt: string;
}

export interface SuiteBranch {
  id: string;
  name: string;
  address: string;
  phone: string;
  managerName: string;
  managerEmail: string;
  active: boolean;
  createdAt: string;
}

export interface SuiteReservation {
  id: string;
  code: string;
  tableId: string;
  tableCode: string;
  branchId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  guests: number;
  customerName: string;
  customerPhone: string;
  occasion: string;
  status: 'pending' | 'confirmed' | 'arrived' | 'cancelled';
  notes: string;
  whatsappReminded: boolean;
  createdAt: string;
}

export interface SuiteCreditInstallment {
  id: string;
  orderId: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  total: number;
  paidToday: number;
  dueLater: number;
  dueDate: string;
  status: 'pending' | 'paid';
  createdAt: string;
}

export interface SuiteBackupRecord {
  id: string;
  kind: 'auto' | 'manual';
  summary: {
    ordersCount: number;
    couponsCount: number;
    inventoryCount: number;
    employeesCount: number;
    reviewsCount: number;
  };
  createdAt: string;
}

export interface SuiteSettings {
  restaurantName: string;
  logoUrl: string;
  whatsappSupport: string;
  whatsappReportPhone: string;
  whatsappReportTime: string; // e.g. '23:59'
  whatsappReportEnabled: boolean;
  lastReportDate: string;
  lastBackupDate: string;
  instapayHandle: string;
  vodafoneCashNumber: string;
  qrBaseUrl: string;
  installmentMinTotal: number;
  loyaltyPointsPer100: number;
  loyaltyValuePer100Pts: number;
}

export interface SuiteState {
  coupons: SuiteCoupon[];
  loyaltyAccounts: SuiteLoyaltyAccount[];
  loyaltyLogs: SuiteLoyaltyLog[];
  inventory: SuiteInventoryItem[];
  recipes: SuiteRecipe[];
  suppliers: SuiteSupplier[];
  purchaseInvoices: SuitePurchaseInvoice[];
  employees: SuiteEmployee[];
  attendance: SuiteAttendance[];
  reviews: SuiteReview[];
  branches: SuiteBranch[];
  reservations: SuiteReservation[];
  installments: SuiteCreditInstallment[];
  backups: SuiteBackupRecord[];
  settings: SuiteSettings;
}

export interface SuitePublicState {
  settings: SuiteSettings;
  branches: SuiteBranch[];
  tables: { id: string; code: string; name: string; seats: number; area: string; status: string }[];
  bookedSlots: { date: string; time: string; tableCode: string; branchId: string }[];
  extras?: { id: string; name: string; price: number }[];
}

export const DEFAULT_SUITE_SETTINGS: SuiteSettings = {
  restaurantName: 'مطعم النمر',
  logoUrl: '',
  whatsappSupport: '01034285561',
  whatsappReportPhone: '01034285561',
  whatsappReportTime: '23:59',
  whatsappReportEnabled: true,
  lastReportDate: '',
  lastBackupDate: '',
  instapayHandle: 'alnimr@instapay',
  vodafoneCashNumber: '01034285561',
  qrBaseUrl: 'https://alnimr-restaurant.pages.dev',
  installmentMinTotal: 1000,
  loyaltyPointsPer100: 10,
  loyaltyValuePer100Pts: 50,
};
