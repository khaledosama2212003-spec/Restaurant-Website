import * as XLSX from 'xlsx';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_LABELS_EN,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_LABELS_EN,
  normalizePhoneKey,
} from '../data/restaurant';
import { AppLang } from '../i18n/LanguageContext';
import { Order, TableReservation, UserAccount } from '../types';

export function downloadOrdersReportExcel(
  orders: Order[],
  lang: AppLang,
  dateRangeLabel: string,
  users: UserAccount[] = []
): void {
  const nowMonth = new Date().toISOString().slice(0, 7);
  const todayStr = new Date().toISOString().slice(0, 10);

  // Precompute customer aggregates
  const dailyTotalByCustomer = new Map<string, number>();
  const monthlyCountByCustomer = new Map<string, number>();
  const firstOrderMonthByCustomer = new Map<string, string>();

  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    const custKey = o.customerUid || normalizePhoneKey(o.phone) || o.customerName;
    const orderMonth = o.createdAt.slice(0, 7);
    const orderDay = o.createdAt.slice(0, 10);
    if (orderDay === todayStr) {
      dailyTotalByCustomer.set(custKey, (dailyTotalByCustomer.get(custKey) || 0) + (o.total || 0));
    }
    if (orderMonth === nowMonth) {
      monthlyCountByCustomer.set(custKey, (monthlyCountByCustomer.get(custKey) || 0) + 1);
    }
    const existingFirst = firstOrderMonthByCustomer.get(custKey);
    if (!existingFirst || orderMonth < existingFirst) {
      firstOrderMonthByCustomer.set(custKey, orderMonth);
    }
  }

  const userCreatedMonthMap = new Map<string, string>();
  for (const u of users) {
    if (u.uid && u.createdAt) {
      userCreatedMonthMap.set(u.uid, u.createdAt.slice(0, 7));
    }
  }

  const rows = orders.map((o) => {
    const custKey = o.customerUid || normalizePhoneKey(o.phone) || o.customerName;
    const discounts = (o.loyaltyDiscount || 0) + (o.couponDiscount || 0);
    const createdMonth = userCreatedMonthMap.get(o.customerUid) || firstOrderMonthByCustomer.get(custKey) || o.createdAt.slice(0, 7);
    const isNewThisMonth = createdMonth === nowMonth;

    if (lang === 'en') {
      return {
        'Order Code': o.code,
        Date: o.createdAt.slice(0, 16).replace('T', ' '),
        Branch: o.branchNameEn || o.branchName,
        'Order Type': o.orderType === 'pickup' ? 'Pickup' : 'Delivery',
        Customer: o.customerName,
        Phone: o.phone,
        WhatsApp: o.whatsappNumber || o.phone,
        Address: o.writtenAddress,
        Items: o.items.map((i) => `${i.nameEn || i.name} x${i.qty}`).join(' | '),
        'Payment Method': PAYMENT_METHOD_LABELS_EN[o.paymentMethod],
        Status: ORDER_STATUS_LABELS_EN[o.status],
        Subtotal: o.subtotal,
        'Delivery Fee': o.deliveryFee,
        Discounts: discounts,
        'Total (EGP)': o.total,
        'Customer Today Total': dailyTotalByCustomer.get(custKey) || 0,
        'Customer Monthly Orders': monthlyCountByCustomer.get(custKey) || 0,
        'New Customer This Month': isNewThisMonth ? 'Yes' : 'No',
      };
    }

    return {
      'رقم الطلب': o.code,
      التاريخ: o.createdAt.slice(0, 16).replace('T', ' '),
      الفرع: o.branchName,
      'نوع الطلب': o.orderType === 'pickup' ? 'استلام من المطعم' : 'دليفري',
      العميل: o.customerName,
      الموبايل: o.phone,
      الواتساب: o.whatsappNumber || o.phone,
      العنوان: o.writtenAddress,
      الأصناف: o.items.map((i) => `${i.name} ×${i.qty}`).join(' | '),
      'طريقة الدفع': PAYMENT_METHOD_LABELS[o.paymentMethod],
      الحالة: ORDER_STATUS_LABELS[o.status],
      'المجموع الفرعي': o.subtotal,
      'رسوم التوصيل': o.deliveryFee,
      الخصومات: discounts,
      'الإجمالي (ج.م)': o.total,
      'إجمالي طلبات العميل اليوم': dailyTotalByCustomer.get(custKey) || 0,
      'عدد طلبات العميل بالشهر': monthlyCountByCustomer.get(custKey) || 0,
      'عميل جديد هذا الشهر': isNewThisMonth ? 'نعم' : 'لا',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, lang === 'en' ? 'Orders' : 'الطلبات');
  const fileDate = /^\d{4}-\d{2}-\d{2}$/.test(dateRangeLabel)
    ? dateRangeLabel
    : todayStr;
  XLSX.writeFile(workbook, `orders-report-${fileDate}.xlsx`);
}

export function downloadReservationsReportExcel(
  reservations: TableReservation[],
  lang: AppLang,
  dateRangeLabel?: string
): void {
  const todayStr = new Date().toISOString().slice(0, 10);
  const statusMapAr: Record<string, string> = {
    confirmed: 'مؤكد',
    awaiting_deposit: 'بانتظار العربون',
    cancelled: 'ملغي',
  };
  const statusMapEn: Record<string, string> = {
    confirmed: 'Confirmed',
    awaiting_deposit: 'Awaiting Deposit',
    cancelled: 'Cancelled',
  };

  const rows = reservations.map((r) => {
    if (lang === 'en') {
      return {
        Code: r.code,
        Branch: r.branchName,
        Customer: r.customerName,
        Phone: r.customerPhone,
        'Extra Phone': r.extraPhone || '—',
        WhatsApp: r.whatsappNumber || '—',
        'Party Size': r.partySize,
        'Tables Count': r.tableCount || 1,
        'Table #': r.tableNumber,
        Date: r.date,
        Time: r.time,
        Deposit: r.requireDeposit ? r.depositAmount : 0,
        'Payment Method': r.depositPaymentMethod || '—',
        Status: statusMapEn[r.status] || r.status,
        Notes: r.notes || '',
      };
    }
    return {
      'كود الحجز': r.code,
      الفرع: r.branchName,
      العميل: r.customerName,
      الهاتف: r.customerPhone,
      'رقم إضافي': r.extraPhone || '—',
      الواتساب: r.whatsappNumber || '—',
      'عدد الأفراد': r.partySize,
      'عدد الطاولات': r.tableCount || 1,
      'رقم الطاولة': r.tableNumber,
      التاريخ: r.date,
      الوقت: r.time,
      العربون: r.requireDeposit ? r.depositAmount : 0,
      'وسيلة الدفع': r.depositPaymentMethod || '—',
      الحالة: statusMapAr[r.status] || r.status,
      ملاحظات: r.notes || '',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, lang === 'en' ? 'Reservations' : 'الحجوزات');
  const fileDate = dateRangeLabel && /^\d{4}-\d{2}-\d{2}$/.test(dateRangeLabel)
    ? dateRangeLabel
    : todayStr;
  XLSX.writeFile(workbook, `reservations-report-${fileDate}.xlsx`);
}
