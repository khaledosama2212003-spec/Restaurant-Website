import { AppLang } from '../i18n/LanguageContext';
import { CartItem, LoyaltySettings, MenuItem, PaymentMethod } from '../types';

export interface PaymentGatewayConfig {
  provider: 'paymob' | 'kashier' | 'stripe' | null;
  isConfigured: boolean;
  defaultDeliveryFee: number;
  maxReceiptSizeBytes: number;
  allowedReceiptMimeTypes: string[];
}

export const PAYMENT_GATEWAY_CONFIG: PaymentGatewayConfig = {
  provider: null,
  isConfigured: false,
  defaultDeliveryFee: 0,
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
  lang?: AppLang;
}

export interface LoyaltyRewardEvaluation {
  applied: boolean;
  discount: number;
  labelAr: string;
  labelEn: string;
  freeItemAr?: string;
  freeItemEn?: string;
  hintAr?: string;
  hintEn?: string;
}

export interface CheckoutTotals {
  subtotal: number;
  deliveryFee: number;
  loyaltyDiscount: number;
  total: number;
  reward: LoyaltyRewardEvaluation;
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

export function describeLoyaltyReward(
  settings: LoyaltySettings,
  menuItems: MenuItem[]
): { labelAr: string; labelEn: string } {
  const targetItem = menuItems.find((m) => m.id === settings.reward_item_id);
  const itemAr = targetItem?.name || 'صنف مختار';
  const itemEn = targetItem?.nameEn || targetItem?.name || 'Selected Item';

  switch (settings.reward_type) {
    case 'free_order':
      return {
        labelAr: 'الاوردر مجاني بالكامل',
        labelEn: '100% Free Order',
      };
    case 'free_meal':
      return {
        labelAr: `وجبة مجانية مع الاوردر (${itemAr})`,
        labelEn: `Free Meal with Order (${itemEn})`,
      };
    case 'free_extra':
      return {
        labelAr: `إضافة مجانية مع الاوردر (${itemAr})`,
        labelEn: `Free Extra with Order (${itemEn})`,
      };
    case 'discount_50_order':
      return {
        labelAr: 'خصم 50% على الاوردر بالكامل',
        labelEn: '50% Off Entire Order',
      };
    case 'discount_50_item':
      return {
        labelAr: `خصم 50% على ${itemAr}`,
        labelEn: `50% Off ${itemEn}`,
      };
  }
}

export function evaluateLoyaltyReward(
  cart: CartItem[],
  subtotal: number,
  settings: LoyaltySettings,
  isRewardUnlocked: boolean,
  menuItems: MenuItem[]
): LoyaltyRewardEvaluation {
  if (!settings.is_active || !isRewardUnlocked) {
    return {
      applied: false,
      discount: 0,
      labelAr: '',
      labelEn: '',
    };
  }

  const safeSubtotal = Math.max(0, Math.round(subtotal));
  const targetItem = menuItems.find((m) => m.id === settings.reward_item_id);
  const { labelAr, labelEn } = describeLoyaltyReward(settings, menuItems);

  if (settings.reward_type === 'free_order') {
    return {
      applied: true,
      discount: safeSubtotal,
      labelAr,
      labelEn,
    };
  }

  if (settings.reward_type === 'discount_50_order') {
    return {
      applied: true,
      discount: Math.round(safeSubtotal * 0.5),
      labelAr,
      labelEn,
    };
  }

  if (settings.reward_type === 'free_meal' || settings.reward_type === 'free_extra') {
    const inCart = targetItem ? cart.find((c) => c.productId === targetItem.id) : undefined;
    if (inCart && targetItem) {
      return {
        applied: true,
        discount: Math.min(safeSubtotal, targetItem.price),
        labelAr,
        labelEn,
      };
    }
    if (targetItem) {
      return {
        applied: true,
        discount: 0,
        labelAr,
        labelEn,
        freeItemAr: targetItem.name,
        freeItemEn: targetItem.nameEn || targetItem.name,
      };
    }
    return { applied: true, discount: 0, labelAr, labelEn };
  }

  if (settings.reward_type === 'discount_50_item') {
    const inCart = targetItem ? cart.find((c) => c.productId === targetItem.id) : undefined;
    if (inCart && targetItem) {
      return {
        applied: true,
        discount: Math.min(safeSubtotal, Math.round(targetItem.price * 0.5)),
        labelAr,
        labelEn,
      };
    }
    return {
      applied: false,
      discount: 0,
      labelAr,
      labelEn,
      hintAr: `هدية كارت الولاء جاهزة: ${labelAr} — أضف الصنف للسلة لتطبيق الخصم تلقائياً`,
      hintEn: `Loyalty reward ready: ${labelEn} — add this item to cart to apply automatically`,
    };
  }

  return { applied: false, discount: 0, labelAr: '', labelEn: '' };
}

export function calculateOrderTotals(
  cart: CartItem[],
  loyaltySettings: LoyaltySettings,
  isRewardUnlocked: boolean,
  menuItems: MenuItem[],
  deliveryFee = PAYMENT_GATEWAY_CONFIG.defaultDeliveryFee
): CheckoutTotals {
  const subtotal = Math.max(
    0,
    Math.round(cart.reduce((s, item) => s + item.qty * item.price, 0))
  );
  const reward = evaluateLoyaltyReward(
    cart,
    subtotal,
    loyaltySettings,
    isRewardUnlocked,
    menuItems
  );
  const loyaltyDiscount = Math.min(subtotal, Math.max(0, reward.discount));
  const total = Math.max(0, subtotal - loyaltyDiscount + deliveryFee);

  return {
    subtotal,
    deliveryFee,
    loyaltyDiscount,
    total,
    reward,
  };
}

export function validateReceiptFile(file: File, lang: AppLang = 'ar'): { valid: boolean; error?: string } {
  if (!PAYMENT_GATEWAY_CONFIG.allowedReceiptMimeTypes.includes(file.type)) {
    return {
      valid: false,
      error:
        lang === 'en'
          ? 'Please upload a valid image receipt only (JPG, PNG, or WebP).'
          : 'يرجى رفع صورة إيصال صالحة فقط (JPG أو PNG أو WebP).',
    };
  }
  if (file.size > PAYMENT_GATEWAY_CONFIG.maxReceiptSizeBytes) {
    return {
      valid: false,
      error:
        lang === 'en'
          ? 'Receipt image size exceeds the 8 MB limit.'
          : 'حجم صورة الإيصال يتجاوز الحد الأقصى المسموح به (8 ميجابايت).',
    };
  }
  return { valid: true };
}

export async function compressReceiptImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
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
  const isEn = input.lang === 'en';
  if (!input.items.length) {
    return isEn
      ? 'Your cart is empty. Please add items before checking out.'
      : 'السلة فارغة، أضف أصنافاً أولاً قبل إتمام الطلب.';
  }
  if (input.customerName.trim().length < 2) {
    return isEn
      ? 'Please enter your full name (at least 2 characters).'
      : 'يرجى كتابة الاسم الكامل (حرفين على الأقل).';
  }
  const cleanPhone = input.phone.trim().replace(/\s+/g, '');
  if (!/^01[0125][0-9]{8}$/.test(cleanPhone)) {
    return isEn
      ? 'Please enter a valid Egyptian mobile number (11 digits starting with 01).'
      : 'يرجى إدخال رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01).';
  }
  const cleanExtra = input.additionalPhone.trim().replace(/\s+/g, '');
  if (cleanExtra && !/^01[0125][0-9]{8}$/.test(cleanExtra)) {
    return isEn
      ? 'Invalid secondary phone number (must be 11 digits starting with 01).'
      : 'رقم الموبايل الإضافي غير صحيح (يجب أن يكون 11 رقم يبدأ بـ 01).';
  }
  if (!input.branchId) {
    return isEn
      ? 'Please select the nearest branch.'
      : 'يرجى اختيار الفرع الأقرب للتوصيل.';
  }
  if (input.writtenAddress.trim().length < 8) {
    return isEn
      ? 'Please enter your full written address (street, building, floor, apartment, landmark).'
      : 'يرجى كتابة العنوان التفصيلي يدوياً (الشارع، رقم العمارة، الدور، الشقة، علامة مميزة).';
  }
  if (input.paymentMethod === 'vodafone_cash' || input.paymentMethod === 'instapay') {
    const sender = input.paymentSenderPhone.trim().replace(/\s+/g, '');
    if (sender && !/^01[0125][0-9]{8}$/.test(sender)) {
      return isEn
        ? 'Invalid sender mobile number (11 digits starting with 01, or leave empty).'
        : 'الرقم المحوّل منه غير صحيح (يجب أن يكون 11 رقم يبدأ بـ 01 أو اتركه فارغاً).';
    }
  }
  return null;
}

export async function processOnlinePayment(
  orderData: OnlinePaymentPayload
): Promise<OnlinePaymentResult> {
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
