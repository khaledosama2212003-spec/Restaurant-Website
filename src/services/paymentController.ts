import { CartItem, PaymentMethod } from '../types';
import { LOYALTY_CONFIG } from '../data/restaurant';

export interface PaymentGatewayConfig {
  provider: 'paymob' | 'kashier' | 'stripe' | null;
  isConfigured: boolean;
  defaultDeliveryFee: number;
  maxReceiptSizeBytes: number;
  allowedReceiptMimeTypes: string[];
}

export const PAYMENT_GATEWAY_CONFIG: PaymentGatewayConfig = {
  // Change provider and set isConfigured = true once your server-side session endpoint is connected.
  provider: null,
  isConfigured: false,
  defaultDeliveryFee: 0, // 0 indicates delivery fee determined by area / free promotional delivery
  maxReceiptSizeBytes: 8 * 1024 * 1024, // 8 MB
  allowedReceiptMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
};

export interface CheckoutValidationInput {
  customerName: string;
  phone: string;
  additionalPhone: string;
  writtenAddress: string;
  branchId: string;
  paymentMethod: PaymentMethod;
  paymentSenderPhone: string;
  paymentRefNumber: string;
  items: CartItem[];
}

export interface CheckoutTotals {
  subtotal: number;
  deliveryFee: number;
  pointsRedeemed: number;
  pointsDiscount: number;
  total: number;
  pointsWillEarn: number;
}

export interface OnlinePaymentPayload {
  orderCode: string;
  amount: number;
  currency: 'EGP';
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  branchId: string;
}

export interface OnlinePaymentResult {
  success: boolean;
  simulated: boolean;
  transactionRef: string;
  message: string;
}

export function calculateOrderTotals(
  subtotal: number,
  requestedPointsToRedeem: number,
  availablePoints: number,
  deliveryFee = PAYMENT_GATEWAY_CONFIG.defaultDeliveryFee
): CheckoutTotals {
  const safeSubtotal = Math.max(0, Math.round(subtotal));
  const safeAvailable = Math.max(0, Math.floor(availablePoints));
  const maxRedeemablePoints = Math.min(
    safeAvailable,
    Math.floor(safeSubtotal / LOYALTY_CONFIG.egpPerPointRedeemed)
  );
  const pointsRedeemed = Math.max(0, Math.min(Math.floor(requestedPointsToRedeem), maxRedeemablePoints));
  const pointsDiscount = pointsRedeemed * LOYALTY_CONFIG.egpPerPointRedeemed;
  const total = Math.max(0, safeSubtotal - pointsDiscount + deliveryFee);
  const pointsWillEarn = Math.floor(total / LOYALTY_CONFIG.egpPerPointEarned);

  return {
    subtotal: safeSubtotal,
    deliveryFee,
    pointsRedeemed,
    pointsDiscount,
    total,
    pointsWillEarn,
  };
}

export function validateReceiptFile(file: File): { valid: boolean; error?: string } {
  if (!PAYMENT_GATEWAY_CONFIG.allowedReceiptMimeTypes.includes(file.type)) {
    return {
      valid: false,
      error: 'يرجى رفع صورة إيصال صالحة فقط (JPG أو PNG أو WebP).',
    };
  }
  if (file.size > PAYMENT_GATEWAY_CONFIG.maxReceiptSizeBytes) {
    return {
      valid: false,
      error: 'حجم صورة الإيصال يتجاوز الحد الأقصى المسموح به (8 ميجابايت).',
    };
  }
  return { valid: true };
}

/**
 * Compresses an uploaded receipt image in-browser so storage stays fast and compact.
 */
export async function compressReceiptImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ملف الصورة غير صالح.'));
      img.onload = () => {
        const maxDim = 1100;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function validateCheckoutForm(input: CheckoutValidationInput): string | null {
  if (!input.items.length) {
    return 'السلة فارغة، أضف أصنافاً أولاً قبل إتمام الطلب.';
  }
  if (input.customerName.trim().length < 2) {
    return 'يرجى كتابة الاسم الكامل (حرفين على الأقل).';
  }
  const cleanPhone = input.phone.trim().replace(/\s+/g, '');
  if (!/^01[0125][0-9]{8}$/.test(cleanPhone)) {
    return 'يرجى إدخال رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01).';
  }
  const cleanExtra = input.additionalPhone.trim().replace(/\s+/g, '');
  if (cleanExtra && !/^01[0125][0-9]{8}$/.test(cleanExtra)) {
    return 'رقم الموبايل الإضافي غير صحيح (يجب أن يكون 11 رقم يبدأ بـ 01).';
  }
  if (!input.branchId) {
    return 'يرجى اختيار الفرع الأقرب للتوصيل.';
  }
  // Mandatory written address — completely independent from GPS map pin
  if (input.writtenAddress.trim().length < 8) {
    return 'يرجى كتابة العنوان التفصيلي يدوياً (الشارع، رقم العمارة، الدور، الشقة، علامة مميزة).';
  }
  // Sender phone on Vodafone Cash / InstaPay is optional, but if entered must be 11 valid digits
  if (input.paymentMethod === 'vodafone_cash' || input.paymentMethod === 'instapay') {
    const sender = input.paymentSenderPhone.trim().replace(/\s+/g, '');
    if (sender && !/^01[0125][0-9]{8}$/.test(sender)) {
      return 'الرقم المحوّل منه غير صحيح (يجب أن يكون 11 رقم يبدأ بـ 01 أو اتركه فارغاً).';
    }
    // Note: paymentRefNumber is strictly OPTIONAL as requested.
  }
  return null;
}

/**
 * Dedicated gateway controller seam for future Paymob / Kashier / Stripe integration.
 * Never collects or stores raw PAN/CVV numbers inside this application.
 */
export async function processOnlinePayment(
  orderData: OnlinePaymentPayload
): Promise<OnlinePaymentResult> {
  // TODO: Replace this mock block with actual Payment Gateway SDK / API request here
  // Example for Paymob / Kashier / Stripe:
  // const response = await fetch('/api/payments/create-session', {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json' },
  //   body: JSON.stringify(orderData),
  // });
  // return await response.json();

  return new Promise((resolve) => {
    setTimeout(() => {
      const ref = `SIM-${orderData.orderCode.replace('#', '')}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;
      resolve({
        success: true,
        simulated: true,
        transactionRef: ref,
        message: 'تمت محاكاة بوابة الدفع بنجاح (وضع تجريبي — لا يتم خصم أي مبالغ حقيقية).',
      });
    }, 2000);
  });
}
