import { ORDER_STATUS_LABELS, ORDER_STATUS_LABELS_EN, PAYMENT_METHOD_LABELS, PAYMENT_METHOD_LABELS_EN } from '../data/restaurant';
import { AppLang } from '../i18n/LanguageContext';
import { Order } from '../types';

function escapeCsv(val: string | number | undefined): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function downloadOrdersReportExcel(
  orders: Order[],
  lang: AppLang,
  dateRangeLabel: string
): void {
  const headers =
    lang === 'en'
      ? [
          'Order Code',
          'Date',
          'Branch',
          'Customer',
          'Phone',
          'Payment Method',
          'Status',
          'Subtotal',
          'Delivery Fee',
          'Discounts',
          'Total (EGP)',
        ]
      : [
          'رقم الطلب',
          'التاريخ',
          'الفرع',
          'العميل',
          'الموبايل',
          'طريقة الدفع',
          'الحالة',
          'المجموع الفرعي',
          'رسوم التوصيل',
          'الخصومات',
          'الإجمالي (ج.م)',
        ];

  const rows = orders.map((o) => {
    const discounts = (o.loyaltyDiscount || 0) + (o.couponDiscount || 0);
    return [
      o.code,
      o.createdAt.slice(0, 16).replace('T', ' '),
      lang === 'en' ? o.branchNameEn || o.branchName : o.branchName,
      o.customerName,
      o.phone,
      lang === 'en' ? PAYMENT_METHOD_LABELS_EN[o.paymentMethod] : PAYMENT_METHOD_LABELS[o.paymentMethod],
      lang === 'en' ? ORDER_STATUS_LABELS_EN[o.status] : ORDER_STATUS_LABELS[o.status],
      o.subtotal,
      o.deliveryFee,
      discounts,
      o.total,
    ]
      .map(escapeCsv)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `alnimr-report-${dateRangeLabel}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
