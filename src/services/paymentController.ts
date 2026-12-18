import { AppLang } from '../i18n/LanguageContext';
import { CartItem, Coupon, LoyaltySettings, MenuItem, PaymentMethod } from '../types';
import { compressUploadedImage } from '../utils/imageCompression';
import { apiFetch } from '../utils/apiAuth';

export interface PaymentGatewayConfig {
  provider: 'paymob' | 'fawry' | null;
  isConfigured: boolean;
  defaultDeliveryFee: number;
  maxReceiptSizeBytes: number;
  allowedReceiptMimeTypes: string[];
}

export const PAYMENT_GATEWAY_CONFIG: PaymentGatewayConfig = {
  provider: null,
  isConfigured: false,
  defaultDeliveryFee: 0,
  maxReceiptSizeBytes: 50 * 1024 * 1024, // auto-resized on client
  allowedReceiptMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
};

export interface CheckoutValidationInput {
  customerName: string;
  phone: string;
  additionalPhone: string;
  whatsappNumber?: string;
  orderType?: 'delivery' | 'pickup';
  pickupTime?: string;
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

export interface CouponEvaluation {
  valid: boolean;
  discount: number;
  code?: string;
  error?: string;
}

export interface CheckoutTotals {
  subtotal: number;
  deliveryFee: number;
  loyaltyDiscount: number;
  couponDiscount: number;
  couponCode?: string;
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

export interface ItemDiscountInfo {
  hasDiscount: boolean;
  originalPrice: number;
  discountedPrice: number;
  badgeTextAr: string;
  badgeTextEn: string;
  couponCode: string;
}

export function getItemDiscountInfo(item: MenuItem, coupons: Coupon[]): ItemDiscountInfo | null {
  const today = new Date().toISOString().slice(0, 10);
  let best: ItemDiscountInfo | null = null;

  for (const cp of coupons) {
    if (!cp.isActive) continue;
    if (cp.expiryDate && cp.expiryDate < today) continue;
    if (cp.usedCount >= cp.usageLimit) continue;
    if (cp.applyTo !== 'specific_items') continue;
    if (!cp.targetItemIds || !cp.targetItemIds.includes(item.id)) continue;

    const rawDiscount =
      cp.discountType === 'percent'
        ? Math.round((item.price * cp.discountValue) / 100)
        : Math.round(cp.discountValue);
    const discountedPrice = Math.max(0, item.price - Math.min(item.price, rawDiscount));

    if (!best || discountedPrice < best.discountedPrice) {
      best = {
        hasDiscount: discountedPrice < item.price,
        originalPrice: item.price,
        discountedPrice,
        badgeTextAr:
          cp.discountType === 'percent'
            ? `خصم ${cp.discountValue}%`
            : `خصم ${cp.discountValue} ج`,
        badgeTextEn:
          cp.discountType === 'percent'
            ? `${cp.discountValue}% OFF`
            : `${cp.discountValue} EGP OFF`,
        couponCode: cp.code,
      };
    }
  }

  return best && best.hasDiscount ? best : null;
}

export function evaluateCoupon(
  rawCode: string,
  subtotal: number,
  coupons: Coupon[],
  lang: AppLang = 'ar',
  cart?: CartItem[]
): CouponEvaluation {
  const clean = rawCode.trim().toUpperCase();
  if (!clean) {
    return { valid: false, discount: 0 };
  }
  const coupon = coupons.find((c) => c.code.toUpperCase() === clean);
  if (!coupon || !coupon.isActive) {
    return {
      valid: false,
      discount: 0,
      error: lang === 'en' ? 'Invalid or inactive coupon code.' : 'كود الخصم غير صحيح أو متوقف.',
    };
  }
  const today = new Date().toISOString().slice(0, 10);
  if (coupon.expiryDate && coupon.expiryDate < today) {
    return {
      valid: false,
      discount: 0,
      error: lang === 'en' ? 'This coupon has expired.' : 'انتهت صلاحية كود الخصم.',
    };
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    return {
      valid: false,
      discount: 0,
      error: lang === 'en' ? 'Coupon usage limit reached.' : 'تم استنفاد عدد مرات استخدام الكوبون.',
    };
  }
  if (coupon.minOrder > 0 && subtotal < coupon.minOrder) {
    return {
      valid: false,
      discount: 0,
      error:
        lang === 'en'
          ? 'Please add more items to apply this coupon.'
          : 'أضف أصناف أخرى لتفعيل هذا الكوبون.',
    };
  }

  let discountBase = subtotal;
  if (coupon.applyTo === 'specific_items') {
    const targetIds = coupon.targetItemIds || [];
    if (cart && cart.length > 0) {
      const matchingSubtotal = cart
        .filter((line) => targetIds.includes(line.productId))
        .reduce((s, line) => s + line.price * line.qty, 0);
      if (matchingSubtotal <= 0) {
        return {
          valid: false,
          discount: 0,
          error:
            lang === 'en'
              ? 'This coupon applies only to specific items not in your cart.'
              : 'هذا الكود مخصص لأصناف محددة غير موجودة في السلة.',
        };
      }
      discountBase = matchingSubtotal;
    }
  }

  const discount =
    coupon.discountType === 'percent'
      ? Math.round((discountBase * coupon.discountValue) / 100)
      : Math.round(coupon.discountValue);

  return {
    valid: true,
    discount: Math.min(discountBase, Math.max(0, discount)),
    code: coupon.code,
  };
}

export function calculateOrderTotals(
  cart: CartItem[],
  loyaltySettings: LoyaltySettings,
  isRewardUnlocked: boolean,
  menuItems: MenuItem[],
  deliveryFee = PAYMENT_GATEWAY_CONFIG.defaultDeliveryFee,
  couponEval?: CouponEvaluation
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
  const afterLoyalty = Math.max(0, subtotal - loyaltyDiscount);
  const couponDiscount = couponEval?.valid ? Math.min(afterLoyalty, couponEval.discount) : 0;
  const total = Math.max(0, afterLoyalty - couponDiscount + deliveryFee);

  return {
    subtotal,
    deliveryFee,
    loyaltyDiscount,
    couponDiscount,
    couponCode: couponEval?.valid ? couponEval.code : undefined,
    total,
    reward,
  };
}

export function validateReceiptFile(file: File, lang: AppLang = 'ar'): { valid: boolean; error?: string } {
  if (file.type && !PAYMENT_GATEWAY_CONFIG.allowedReceiptMimeTypes.includes(file.type)) {
    return {
      valid: false,
      error:
        lang === 'en'
          ? 'Please upload a valid image receipt only (JPG, PNG, or WebP).'
          : 'يرجى رفع صورة إيصال صالحة فقط (JPG أو PNG أو WebP).',
    };
  }
  return { valid: true };
}

export async function compressReceiptImage(file: File): Promise<string> {
  const result = await compressUploadedImage(file, 800, 150 * 1024);
  return result.dataUrl;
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
      : 'يرجى اختيار الفرع الأقرب.';
  }
  if (input.orderType !== 'pickup' && input.writtenAddress.trim().length < 8) {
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
  orderData: OnlinePaymentPayload,
  gateway: 'paymob' | 'fawry' = 'paymob'
): Promise<OnlinePaymentResult & { checkoutUrl?: string; referenceNumber?: string; gateway: 'paymob' | 'fawry' }> {
  const endpoint =
    gateway === 'fawry'
      ? '/api/payment/fawry/create-session'
      : '/api/payment/paymob/create-session';
  const gatewayLabel = gateway === 'fawry' ? 'Fawry Pay' : 'Paymob';
  const fallbackPrefix = gateway === 'fawry' ? 'FAWRY' : 'PAYMOB';

  try {
    const res = await apiFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData),
    });
    const data = (await res.json()) as any;
    if (res.ok && data.ok) {
      return {
        success: true,
        simulated: Boolean(data.simulated),
        transactionRef: data.transactionRef || `${fallbackPrefix}-${Date.now()}`,
        checkoutUrl: data.checkoutUrl,
        referenceNumber: data.referenceNumber,
        gateway,
        message: data.message || `تم إنشاء جلسة الدفع عبر ${gatewayLabel} بنجاح.`,
      };
    }
  } catch {
    // fallback below
  }

  return new Promise((resolve) => {
    setTimeout(() => {
      const ref = `${fallbackPrefix}-SIM-${orderData.orderCode.replace('#', '')}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;
      resolve({
        success: true,
        simulated: true,
        transactionRef: ref,
        gateway,
        message: `تمت محاكاة بوابة ${gatewayLabel} بنجاح (وضع تجريبي).`,
      });
    }, 600);
  });
}
