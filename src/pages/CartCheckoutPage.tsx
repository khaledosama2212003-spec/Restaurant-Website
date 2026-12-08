import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Gift,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import DeliveryMap from '../components/DeliveryMap';
import {
  BRAND,
  formatEgp,
  getWhatsAppUrl,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_LABELS_EN,
} from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import {
  calculateOrderTotals,
  compressReceiptImage,
  describeLoyaltyReward,
  PAYMENT_GATEWAY_CONFIG,
  processOnlinePayment,
  validateCheckoutForm,
  validateReceiptFile,
} from '../services/paymentController';
import { useStore } from '../store/useStore';
import { AppPage, Order, PaymentMethod } from '../types';

interface CartCheckoutPageProps {
  onNavigate: (page: AppPage) => void;
  onOpenAuth: () => void;
}

export default function CartCheckoutPage({ onNavigate, onOpenAuth }: CartCheckoutPageProps) {
  const {
    currentUser,
    cart,
    menuItems,
    branches,
    loyaltySettings,
    restaurantSettings,
    preselectedBranchId,
    getLoyaltyCardForPhone,
    canApplyLoyaltyRewardForPhone,
    updateCartItem,
    removeCartItem,
    placeOrder,
  } = useStore();
  const { lang, t } = useLanguage();

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [additionalPhone, setAdditionalPhone] = useState('');
  const [branchId, setBranchId] = useState(preselectedBranchId || branches[0]?.id || 'downtown');
  const [writtenAddress, setWrittenAddress] = useState('');
  const [deliveryLat, setDeliveryLat] = useState<number | undefined>(undefined);
  const [deliveryLng, setDeliveryLng] = useState<number | undefined>(undefined);
  const [orderNotes, setOrderNotes] = useState('');

  // Payment fields (Cash, Vodafone Cash, InstaPay, Online Card) — NO Visa on Delivery!
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentRefNumber, setPaymentRefNumber] = useState('');
  const [paymentSenderPhone, setPaymentSenderPhone] = useState('');
  const [paymentReceiptDataUrl, setPaymentReceiptDataUrl] = useState<string | undefined>(undefined);
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptError, setReceiptError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [simulatingGateway, setSimulatingGateway] = useState(false);
  const [gatewaySimResult, setGatewaySimResult] = useState<{
    transactionRef: string;
    message: string;
  } | null>(null);

  const [submitPhase, setSubmitPhase] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (currentUser) {
      setCustomerName((prev) => prev || currentUser.name || '');
      setPhone((prev) => prev || currentUser.phone || '');
      setAdditionalPhone((prev) => prev || currentUser.additionalPhone || '');
      setWrittenAddress((prev) => prev || currentUser.savedAddress || '');
      if (currentUser.preferredBranchId && branches.some((b) => b.id === currentUser.preferredBranchId)) {
        setBranchId(currentUser.preferredBranchId);
      }
    }
  }, [currentUser, branches]);

  const activePhone = phone.trim() || currentUser?.phone || '';
  const loyaltyCard = getLoyaltyCardForPhone(activePhone);
  const isRewardUnlocked = canApplyLoyaltyRewardForPhone(activePhone);
  const totalNeeded = Math.max(1, loyaltySettings.orders_needed || 5);
  const rewardDesc = describeLoyaltyReward(loyaltySettings, menuItems);

  const totals = useMemo(
    () =>
      calculateOrderTotals(
        cart,
        loyaltySettings,
        isRewardUnlocked,
        menuItems,
        PAYMENT_GATEWAY_CONFIG.defaultDeliveryFee
      ),
    [cart, loyaltySettings, isRewardUnlocked, menuItems]
  );

  const selectedBranch = branches.find((b) => b.id === branchId) || branches[0];
  const hasMapLocation = typeof deliveryLat === 'number' && typeof deliveryLng === 'number';
  const googleMapsLink = hasMapLocation
    ? `https://www.google.com/maps?q=${deliveryLat},${deliveryLng}`
    : '';

  const buildWhatsAppOrderMessage = (opts: {
    code?: string;
    name: string;
    phoneVal: string;
    extraPhone?: string;
    branch: string;
    address: string;
    itemsList: { name: string; nameEn?: string; qty: number; price: number; note: string }[];
    subtotalAmount: number;
    loyaltyDiscountAmount: number;
    loyaltyRewardLabel?: string;
    totalAmount: number;
    payMethod: PaymentMethod;
    mapLink?: string;
    notes?: string;
  }) => {
    const isEn = lang === 'en';
    const itemLines = opts.itemsList.map((item) => {
      const iName = isEn ? item.nameEn || item.name : item.name;
      const lineTotal = formatEgp(item.price * item.qty, lang);
      return isEn
        ? `- ${iName} - Qty: ${item.qty} - ${lineTotal}${item.note ? ` (Note: ${item.note})` : ''}`
        : `- ${iName} - الكمية: ${item.qty} - ${lineTotal}${item.note ? ` (ملاحظة: ${item.note})` : ''}`;
    });

    if (isEn) {
      const lines = [
        opts.code
          ? `New Order from ${BRAND.englishName} (${opts.code})`
          : `New Order from ${BRAND.englishName}`,
        `Customer Name: ${opts.name || 'Not specified'}`,
        `Phone: ${opts.phoneVal || 'Not specified'}${opts.extraPhone ? ` / ${opts.extraPhone}` : ''}`,
        `Branch: ${opts.branch}`,
        `Items:`,
        ...itemLines,
        `Subtotal: ${formatEgp(opts.subtotalAmount, 'en')}`,
      ];
      if (opts.loyaltyDiscountAmount > 0 || opts.loyaltyRewardLabel) {
        lines.push(
          `Loyalty Card Discount: ${
            opts.loyaltyDiscountAmount > 0 ? `-${formatEgp(opts.loyaltyDiscountAmount, 'en')}` : ''
          }${opts.loyaltyRewardLabel ? ` (${opts.loyaltyRewardLabel})` : ''}`
        );
      }
      lines.push(`Total: ${formatEgp(opts.totalAmount, 'en')}`);
      lines.push(`Payment Method: ${PAYMENT_METHOD_LABELS_EN[opts.payMethod]}`);
      lines.push(`Written Address: ${opts.address || 'Not specified'}`);
      if (opts.mapLink) {
        lines.push(`Map Location: ${opts.mapLink}`);
      }
      lines.push(`Customer Notes: ${opts.notes?.trim() || 'None'}`);
      return lines.join('\n');
    }

    const lines = [
      opts.code
        ? `طلب جديد من ${BRAND.name} (${opts.code})`
        : `طلب جديد من ${BRAND.name}`,
      `اسم العميل: ${opts.name || 'غير محدد'}`,
      `رقم التليفون: ${opts.phoneVal || 'غير محدد'}${opts.extraPhone ? ` / ${opts.extraPhone}` : ''}`,
      `الفرع: ${opts.branch}`,
      `الاصناف:`,
      ...itemLines,
      `المجموع: ${formatEgp(opts.subtotalAmount, 'ar')}`,
    ];
    if (opts.loyaltyDiscountAmount > 0 || opts.loyaltyRewardLabel) {
      lines.push(
        `الخصم من كارت الولاء: ${
          opts.loyaltyDiscountAmount > 0 ? `-${formatEgp(opts.loyaltyDiscountAmount, 'ar')}` : ''
        }${opts.loyaltyRewardLabel ? ` (${opts.loyaltyRewardLabel})` : ''}`
      );
    }
    lines.push(`الإجمالي النهائي: ${formatEgp(opts.totalAmount, 'ar')}`);
    lines.push(`طريقة الدفع: ${PAYMENT_METHOD_LABELS[opts.payMethod]}`);
    lines.push(`العنوان المكتوب: ${opts.address || 'غير محدد'}`);
    if (opts.mapLink) {
      lines.push(`الموقع على الخريطة: ${opts.mapLink}`);
    }
    lines.push(`ملاحظات العميل: ${opts.notes?.trim() || 'لا يوجد'}`);
    return lines.join('\n');
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setReceiptError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateReceiptFile(file, lang);
    if (!check.valid) {
      setReceiptError(check.error || t('ملف غير صالح.', 'Invalid file.'));
      return;
    }
    try {
      const compressed = await compressReceiptImage(file);
      setPaymentReceiptDataUrl(compressed);
      setReceiptFileName(file.name);
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : t('تعذر معالجة الصورة.', 'Image error.'));
    }
  };

  const handleSimulateGateway = async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setSimulatingGateway(true);
    setGatewaySimResult(null);
    const result = await processOnlinePayment({
      orderCode: 'PREVIEW',
      amount: totals.total,
      currency: 'EGP',
      customerName: customerName || currentUser.name,
      customerEmail: currentUser.email,
      customerPhone: phone || '01000000000',
      branchId,
    });
    setSimulatingGateway(false);
    setGatewaySimResult({
      transactionRef: result.transactionRef,
      message: result.message,
    });
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!currentUser) {
      onOpenAuth();
      return;
    }

    if (!hasMapLocation) {
      setFormError(
        t(
          'من فضلك حدد موقعك على الخريطة عشان الدليفري يوصلك بسرعة',
          'Please pin your location on the map so delivery reaches you fast'
        )
      );
      return;
    }

    const validationError = validateCheckoutForm({
      customerName,
      phone,
      additionalPhone,
      writtenAddress,
      branchId,
      paymentMethod,
      paymentSenderPhone,
      paymentRefNumber,
      items: cart,
      lang,
    });

    if (validationError) {
      setFormError(validationError);
      return;
    }

    let gatewayRef = gatewaySimResult?.transactionRef;

    if (paymentMethod === 'online_card') {
      setSubmitPhase(t('جاري تجهيز جلسة الدفع الإلكتروني...', 'Preparing payment gateway session...'));
      const gwRes = await processOnlinePayment({
        orderCode: `GB-${String(Date.now()).slice(-4)}`,
        amount: totals.total,
        currency: 'EGP',
        customerName,
        customerEmail: currentUser.email,
        customerPhone: phone,
        branchId,
      });
      gatewayRef = gwRes.transactionRef;
    }

    setSubmitPhase(t('جاري حفظ الطلب وإرساله للمطبخ...', 'Saving order and sending to kitchen...'));
    const result = placeOrder({
      customerName,
      phone,
      additionalPhone,
      writtenAddress,
      deliveryLat,
      deliveryLng,
      branchId,
      paymentMethod,
      paymentRefNumber,
      paymentSenderPhone,
      paymentReceiptDataUrl,
      gatewayTransactionRef: gatewayRef,
      orderNotes,
      deliveryFee: totals.deliveryFee,
    });

    setSubmitPhase(null);
    if (!result.ok) {
      setFormError('error' in result ? result.error : t('تعذر إرسال الطلب.', 'Failed to place order.'));
      return;
    }
    setConfirmedOrder(result.order);
  };

  if (confirmedOrder) {
    const confirmedMapLink =
      confirmedOrder.deliveryMapLink ||
      (typeof confirmedOrder.deliveryLat === 'number' &&
      typeof confirmedOrder.deliveryLng === 'number'
        ? `https://www.google.com/maps?q=${confirmedOrder.deliveryLat},${confirmedOrder.deliveryLng}`
        : undefined);

    return (
      <div className="mx-auto max-w-xl py-6">
        <div className="rounded-3xl border border-[#D4A43A]/35 bg-[#FFFDF9] p-6 text-center shadow-lg sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#0D0C0B] text-[#D4A43A]">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <p className="mt-4 text-xs font-bold text-[#9C6F14]">
            {t('تم استلام طلبك بنجاح', 'Your order has been received')}
          </p>
          <h1 className="mt-1 text-2xl font-black text-[#12100E]">
            {t('رقم الطلب', 'Order Code')}{' '}
            <span className="font-mono-num text-[#9C6F14]">{confirmedOrder.code}</span>
          </h1>
          <p className="mt-2 text-sm text-[#12100E]/70">
            {t('تم توجيه الطلب إلى', 'Order sent to')}{' '}
            <strong>
              {lang === 'en'
                ? confirmedOrder.branchNameEn || confirmedOrder.branchName
                : confirmedOrder.branchName}
            </strong>
            .{' '}
            {t(
              'يمكنك متابعة كل مرحلة لحظياً من صفحة «طلباتي».',
              'Track every stage live from "My Orders".'
            )}
          </p>

          <div
            className={`mt-6 space-y-2 rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 ${
              lang === 'en' ? 'text-left' : 'text-right'
            } text-xs`}
          >
            <div className="flex justify-between">
              <span className="text-[#12100E]/65">{t('الإجمالي النهائي', 'Final Total')}</span>
              <span className="font-mono-num font-black text-[#12100E]">
                {formatEgp(confirmedOrder.total, lang)}
              </span>
            </div>
            {confirmedOrder.loyaltyRewardUsed && (
              <div className="flex justify-between text-[#1B6B3A]">
                <span className="font-bold">
                  {t('هدية كارت الولاء المطبقة', 'Loyalty Card Reward Applied')}
                </span>
                <span className="font-bold">
                  {lang === 'en'
                    ? confirmedOrder.loyaltyRewardAppliedEn || confirmedOrder.loyaltyRewardApplied
                    : confirmedOrder.loyaltyRewardApplied}
                  {confirmedOrder.loyaltyDiscount > 0
                    ? ` (-${formatEgp(confirmedOrder.loyaltyDiscount, lang)})`
                    : ''}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#12100E]/65">{t('العنوان المكتوب', 'Written Address')}</span>
              <span className="max-w-[240px] truncate font-bold text-[#12100E]">
                {confirmedOrder.writtenAddress}
              </span>
            </div>
            {confirmedMapLink && (
              <div className="flex justify-between">
                <span className="text-[#12100E]/65">{t('رابط الموقع', 'Map Pin Link')}</span>
                <a
                  href={confirmedMapLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#9C6F14] hover:underline"
                >
                  {t('فتح على خرائط جوجل', 'Open in Google Maps')}
                </a>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="flex-1 rounded-xl bg-[#0D0C0B] py-3 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
            >
              {t('متابعة الطلب لحظياً', 'Track Order Live')}
            </button>
            <a
              href={getWhatsAppUrl(
                buildWhatsAppOrderMessage({
                  code: confirmedOrder.code,
                  name: confirmedOrder.customerName,
                  phoneVal: confirmedOrder.phone,
                  extraPhone: confirmedOrder.additionalPhone,
                  branch:
                    lang === 'en'
                      ? confirmedOrder.branchNameEn || confirmedOrder.branchName
                      : confirmedOrder.branchName,
                  address: confirmedOrder.writtenAddress,
                  itemsList: confirmedOrder.items,
                  subtotalAmount: confirmedOrder.subtotal,
                  loyaltyDiscountAmount: confirmedOrder.loyaltyDiscount,
                  loyaltyRewardLabel:
                    lang === 'en'
                      ? confirmedOrder.loyaltyRewardAppliedEn || confirmedOrder.loyaltyRewardApplied
                      : confirmedOrder.loyaltyRewardApplied,
                  totalAmount: confirmedOrder.total,
                  payMethod: confirmedOrder.paymentMethod,
                  mapLink: confirmedMapLink,
                  notes: confirmedOrder.orderNotes,
                }),
                restaurantSettings.whatsappNumber
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-3 text-sm font-extrabold text-[#12100E] transition hover:border-[#D4A43A]"
            >
              <MessageCircle className="h-4 w-4 text-[#9C6F14]" />
              <span>{t('اطلب على واتساب', 'Order on WhatsApp')}</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-12 text-center">
        <div className="rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAF6EE] text-[#9C6F14]">
            <ShoppingBag className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-black text-[#12100E]">
            {t('سلة الطلبات فارغة', 'Your Cart is Empty')}
          </h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            {t(
              'تصفح المنيو الدمشقي وأضف وجباتك المفضلة مع ملاحظاتك الخاصة لكل صنف.',
              'Browse our Damascene menu and add your favorite dishes with custom notes.'
            )}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="mt-5 rounded-xl bg-[#0D0C0B] px-6 py-3 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
          >
            {t('استعرض المنيو', 'Browse Menu')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmitOrder} className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-[#9C6F14]">
            {t('مراجعة الطلب وتأكيد التوصيل', 'Review Order & Confirm Delivery')}
          </p>
          <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">
            {t('السلة وإتمام الطلب', 'Cart & Checkout')}
          </h1>
        </div>
        {!currentUser && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-xl bg-[#D4A43A] px-4 py-2 text-xs font-extrabold text-[#0D0C0B]"
          >
            {t(
              'سجّل دخولك لحفظ الطلب وأختام كارت الولاء',
              'Sign in to save orders & Loyalty Card stamps'
            )}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left/Main Column: Cart Items + Customer Info + Map + Payment */}
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Cart Line Items with inline Note & Qty Editing */}
          <section className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <h2 className="mb-4 text-base font-black text-[#12100E]">
              {t('الأصناف المختارة', 'Selected Items')} ({cart.length})
            </h2>
            <div className="space-y-4">
              {cart.map((line) => (
                <div
                  key={line.lineId}
                  className="rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#12100E]">
                        {lang === 'en' ? line.nameEn || line.name : line.name}
                      </h3>
                      <p className="font-mono-num text-xs font-bold text-[#9C6F14]">
                        {formatEgp(line.price, lang)} /{' '}
                        {lang === 'en' ? line.unitEn || line.unit : line.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 rounded-lg border border-[#12100E]/12 bg-[#FFFDF9] p-0.5">
                        <button
                          type="button"
                          onClick={() => updateCartItem(line.lineId, line.qty - 1, line.note)}
                          className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[#D4A43A]/25"
                          aria-label={t('تقليل الكمية', 'Decrease quantity')}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono-num w-6 text-center text-xs font-black">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartItem(line.lineId, line.qty + 1, line.note)}
                          className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[#D4A43A]/25"
                          aria-label={t('زيادة الكمية', 'Increase quantity')}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCartItem(line.lineId)}
                        className="rounded-lg p-1.5 text-[#9E1C22]/75 hover:bg-[#9E1C22]/10"
                        aria-label={t('حذف الصنف', 'Remove item')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Direct inline note display & editing */}
                  <div className="mt-2.5">
                    <label className="mb-1 block text-[11px] font-bold text-[#12100E]/65">
                      {t('ملاحظات على هذا الصنف:', 'Item Notes:')}
                    </label>
                    <input
                      type="text"
                      maxLength={220}
                      value={line.note}
                      onChange={(e) => updateCartItem(line.lineId, line.qty, e.target.value)}
                      placeholder={t(
                        'أضف أو عدّل ملاحظاتك على هذا الصنف...',
                        'Add or edit notes for this item...'
                      )}
                      className="w-full rounded-lg border border-[#12100E]/12 bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#12100E] outline-none focus:border-[#B58420]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Customer Information & Mandatory Written Address */}
          <section className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <h2 className="text-base font-black text-[#12100E]">
              {t('بيانات العميل والعنوان', 'Customer Details & Address')}
            </h2>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('الاسم بالكامل', 'Full Name')} <span className="text-[#9E1C22]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t('الاسم بالكامل', 'Enter full name')}
                  className="gb-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('رقم الموبايل الأساسي', 'Primary Mobile')} <span className="text-[#9E1C22]">*</span>
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="gb-input text-left font-mono-num"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('رقم موبايل إضافي للتواصل (اختياري)', 'Secondary Mobile (Optional)')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={additionalPhone}
                  onChange={(e) => setAdditionalPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="gb-input text-left font-mono-num"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('البريد الإلكتروني (من حسابك)', 'Email (from account)')}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  readOnly
                  value={currentUser?.email || t('يرجى تسجيل الدخول', 'Please sign in')}
                  className="gb-input cursor-not-allowed bg-[#12100E]/5 text-left text-[#12100E]/65"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('الفرع الأقرب', 'Nearest Branch')} <span className="text-[#9E1C22]">*</span>
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="gb-input"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {lang === 'en' ? `${b.nameEn || b.name} — ${b.areaEn || b.area}` : `${b.name} — ${b.area}`}
                  </option>
                ))}
              </select>

              {selectedBranch && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#12100E]/8 bg-[#FAF6EE] px-3 py-2 text-xs">
                  <span className="font-semibold text-[#12100E]/75">
                    {lang === 'en'
                      ? selectedBranch.addressEn || selectedBranch.address
                      : selectedBranch.address}
                  </span>
                  {selectedBranch.branch_maps_link && (
                    <a
                      href={selectedBranch.branch_maps_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-extrabold text-[#9C6F14] hover:underline"
                    >
                      <span>{t('موقع الفرع على الخريطة', 'Branch on Map')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#12100E]">
                {t('العنوان التفصيلي مكتوباً', 'Full Written Address')}{' '}
                <span className="text-[#9E1C22]">*</span>{' '}
                {t('(إلزامي)', '(Required)')}
              </label>
              <textarea
                rows={2}
                required
                value={writtenAddress}
                onChange={(e) => setWrittenAddress(e.target.value)}
                placeholder={t(
                  'اكتب الشارع، رقم العمارة، الدور، الشقة، وأقرب علامة مميزة',
                  'Street, building number, floor, apartment, and nearest landmark'
                )}
                className="gb-input resize-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('ملاحظات عامة للطلب أو المندوب (اختياري)', 'General Order / Courier Notes (Optional)')}
              </label>
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder={t(
                  'مثال: الجرس لا يعمل، يرجى الاتصال عند الوصول',
                  'e.g., Bell broken, please call upon arrival'
                )}
                className="gb-input"
              />
            </div>
          </section>

          {/* 3. Always-Visible Interactive OpenStreetMap Pin */}
          <section className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-1.5 text-base font-black text-[#12100E]">
                  <MapPin className="h-4.5 w-4.5 text-[#9C6F14]" />
                  <span>{t('موقع التوصيل على الخريطة', 'Delivery Location on Map')}</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#12100E]/65">
                  {t(
                    'اسحب الدبوس بإيدك أو اضغط على بيتك على الخريطة مباشرة (ويمكنك استخدام زر تحديد الموقع اختيارياً).',
                    'Click anywhere on the map or drag the pin to your exact location (GPS button is optional).'
                  )}
                </p>
              </div>
            </div>

            <DeliveryMap
              lat={deliveryLat}
              lng={deliveryLng}
              onChangeLocation={(lat, lng) => {
                setDeliveryLat(lat);
                setDeliveryLng(lng);
              }}
              onClearLocation={() => {
                setDeliveryLat(undefined);
                setDeliveryLng(undefined);
              }}
            />
          </section>

          {/* 4. Payment Method Selection */}
          <section className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <h2 className="text-base font-black text-[#12100E]">
              {t('طريقة الدفع', 'Payment Method')}
            </h2>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                {
                  id: 'cash' as PaymentMethod,
                  title: t('كاش عند الاستلام', 'Cash on Delivery'),
                  sub: t('ادفع نقداً للمندوب عند استلام طلبك', 'Pay cash to courier upon delivery'),
                },
                {
                  id: 'vodafone_cash' as PaymentMethod,
                  title: t('فودافون كاش', 'Vodafone Cash'),
                  sub: `${t('محفظة', 'Wallet')} ${BRAND.vodafoneCashNumber}`,
                },
                {
                  id: 'instapay' as PaymentMethod,
                  title: t('إنستا باي (InstaPay)', 'InstaPay'),
                  sub: `${t('رقم الدفع', 'Account')} ${BRAND.instaPayNumber}`,
                },
                {
                  id: 'online_card' as PaymentMethod,
                  title: t('بطاقة بنكية أونلاين', 'Online Card'),
                  sub: PAYMENT_GATEWAY_CONFIG.isConfigured
                    ? t('دفع آمن عبر البوابة', 'Secure gateway checkout')
                    : t('بوابة دفع قابلة للربط (معاينة)', 'Payment gateway preview'),
                },
              ].map((opt) => {
                const selected = paymentMethod === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                      selected
                        ? 'border-[#D4A43A] bg-[#D4A43A]/12'
                        : 'border-[#12100E]/12 bg-[#FAF6EE] hover:border-[#D4A43A]/60'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={opt.id}
                      checked={selected}
                      onChange={() => setPaymentMethod(opt.id)}
                      className="mt-1 accent-[#0D0C0B]"
                    />
                    <div>
                      <p className="text-sm font-extrabold text-[#12100E]">{opt.title}</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#12100E]/65">
                        {opt.sub}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            {(paymentMethod === 'vodafone_cash' || paymentMethod === 'instapay') && (
              <div className="space-y-4 rounded-2xl border border-[#D4A43A]/45 bg-[#FAF6EE] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0D0C0B] p-3.5 text-[#FAF6EE]">
                  <div>
                    <p className="text-xs font-bold text-[#D4A43A]">
                      {paymentMethod === 'vodafone_cash'
                        ? t('رقم محفظة فودافون كاش', 'Vodafone Cash Wallet')
                        : t('رقم التحويل عبر إنستا باي', 'InstaPay Account Number')}
                    </p>
                    <p className="font-mono-num mt-0.5 text-lg font-black tracking-wider text-[#FAF6EE]">
                      {paymentMethod === 'vodafone_cash'
                        ? BRAND.vodafoneCashNumber
                        : BRAND.instaPayNumber}
                    </p>
                    <p className="mt-0.5 text-xs text-[#FAF6EE]/70">
                      {t('المبلغ المطلوب تحويله:', 'Amount to transfer:')}{' '}
                      <strong className="font-mono-num text-[#D4A43A]">
                        {formatEgp(totals.total, lang)}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        paymentMethod === 'vodafone_cash'
                          ? BRAND.vodafoneCashNumber
                          : BRAND.instaPayNumber,
                        paymentMethod
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-3.5 py-2 text-xs font-extrabold text-[#0D0C0B]"
                  >
                    {copiedKey === paymentMethod ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>{t('تم النسخ', 'Copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>{t('نسخ الرقم', 'Copy Number')}</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-xs font-semibold text-[#12100E]/75">
                  {t(
                    'صورة الإيصال أو رقم العملية أو الرقم المحوّل منه — أي واحد منهم يكفي، وكل حقول التأكيد أدناه اختيارية، ويقوم الكاشير بمراجعة الدفع يدوياً وتأكيده.',
                    'Screenshot, reference ID, or sender phone — any one is enough; cashier verifies manually.'
                  )}
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                      {t('تأكيد الرقم اللي حوّلت منه (اختياري)', 'Sender Mobile (Optional)')}
                    </label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={paymentSenderPhone}
                      onChange={(e) => setPaymentSenderPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="gb-input bg-[#FFFDF9] text-left font-mono-num"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                      {t('رقم عملية التحويل / المرجع (اختياري)', 'Reference ID (Optional)')}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={paymentRefNumber}
                      onChange={(e) => setPaymentRefNumber(e.target.value)}
                      placeholder={t('تقدر تسيبه فاضي', 'Optional')}
                      className="gb-input bg-[#FFFDF9] text-left font-mono-num"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#12100E]/80">
                    {t(
                      'صورة إيصال التحويل / لقطة شاشة (اختياري — حد أقصى 8MB)',
                      'Transfer Receipt Screenshot (Optional — Max 8MB)'
                    )}
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#12100E]/25 bg-[#FFFDF9] px-4 py-3 text-xs font-bold text-[#12100E]/80 transition hover:border-[#D4A43A]">
                    <Upload className="h-4 w-4 text-[#9C6F14]" />
                    <span>
                      {receiptFileName ||
                        t('اضغط لرفع صورة الإيصال (JPG / PNG / WebP)', 'Upload Receipt Image')}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleReceiptChange}
                      className="hidden"
                    />
                  </label>
                  {receiptError && (
                    <p className="mt-1.5 text-xs font-bold text-[#9E1C22]">{receiptError}</p>
                  )}
                  {paymentReceiptDataUrl && (
                    <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-[#12100E]/10 bg-[#FFFDF9] p-2">
                      <img
                        src={paymentReceiptDataUrl}
                        alt="Receipt preview"
                        className="h-14 w-14 rounded-lg object-cover"
                      />
                      <div className="flex-1 text-xs">
                        <p className="font-bold text-[#12100E]">
                          {t('تم إرفاق صورة الإيصال', 'Receipt image attached')}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentReceiptDataUrl(undefined);
                            setReceiptFileName('');
                          }}
                          className="mt-0.5 font-bold text-[#9E1C22] hover:underline"
                        >
                          {t('حذف الصورة', 'Remove')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {paymentMethod === 'online_card' && (
              <div className="space-y-3 rounded-2xl border border-[#D4A43A]/40 bg-[#FAF6EE] p-4">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#9C6F14]" />
                  <div>
                    <p className="text-xs font-extrabold text-[#12100E]">
                      {t(
                        'بوابة الدفع الإلكتروني بالبطاقة (Paymob / Kashier / Stripe)',
                        'Online Card Payment Gateway (Paymob / Kashier / Stripe)'
                      )}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#12100E]/70">
                      {t(
                        'حفاظاً على أمان بياناتك، لا يتم إدخال أو تخزين أرقام البطاقة أو CVV داخل الموقع.',
                        'For security, raw card numbers and CVV are never entered or stored in this app.'
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#12100E]/10 pt-3">
                  <span className="text-xs font-bold text-[#12100E]/65">
                    {PAYMENT_GATEWAY_CONFIG.isConfigured
                      ? `Connected (${PAYMENT_GATEWAY_CONFIG.provider})`
                      : t('جاهزة للربط (وضع محاكاة تجريبي)', 'Ready to connect (Test Preview)')}
                  </span>
                  <button
                    type="button"
                    onClick={handleSimulateGateway}
                    disabled={simulatingGateway}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>
                      {simulatingGateway
                        ? t('جاري محاكاة الدفع...', 'Simulating payment...')
                        : t('اختبار محاكاة البوابة', 'Test Gateway Simulation')}
                    </span>
                  </button>
                </div>

                {gatewaySimResult && (
                  <div className="rounded-xl border border-[#1B6B3A]/25 bg-[#1B6B3A]/10 p-3 text-xs font-bold text-[#1B6B3A]">
                    <p>{gatewaySimResult.message}</p>
                    <p className="font-mono-num mt-1">{gatewaySimResult.transactionRef}</p>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Sticky Order Summary + Automatic Loyalty Card Reward */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-5">
          {/* Loyalty Card Box (No coupon code needed — 100% automatic) */}
          <div className="rounded-2xl border border-[#D4A43A]/40 bg-[#0D0C0B] p-5 text-[#FAF6EE]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#D4A43A]" />
                <h2 className="text-sm font-extrabold text-[#D4A43A]">
                  {t('كارت الولاء — Loyalty Card', 'Loyalty Card')}
                </h2>
              </div>
              <span className="font-mono-num text-xs font-black text-[#D4A43A]">
                {loyaltyCard.is_reward_unlocked
                  ? `${totalNeeded}/${totalNeeded} 🎁`
                  : `${Math.min(totalNeeded, loyaltyCard.stamps_count)}/${totalNeeded}`}
              </span>
            </div>

            {!loyaltySettings.is_active ? (
              <p className="mt-2.5 text-xs text-[#FAF6EE]/65">
                {t('برنامج كارت الولاء متوقف مؤقتاً من الإدارة.', 'Loyalty Card is currently paused.')}
              </p>
            ) : totals.reward.applied ? (
              <div className="mt-3 rounded-xl border border-[#D4A43A] bg-[#D4A43A]/18 p-3.5">
                <div className="flex items-center gap-2 text-[#D4A43A]">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <p className="text-xs font-black">
                    {t(
                      `تم تطبيق هدية كارت الولاء: ${totals.reward.labelAr}`,
                      `Loyalty Card Reward Applied: ${totals.reward.labelEn}`
                    )}
                  </p>
                </div>
                {totals.reward.freeItemAr && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[#FAF6EE]">
                    <Gift className="h-3.5 w-3.5 text-[#D4A43A]" />
                    <span>
                      {t(
                        `سيتم إرفاق (${totals.reward.freeItemAr}) مجاناً مع الطلب تلقائياً`,
                        `(${totals.reward.freeItemEn}) will be added for free automatically`
                      )}
                    </span>
                  </p>
                )}
              </div>
            ) : totals.reward.hintAr ? (
              <div className="mt-3 rounded-xl border border-[#D4A43A]/45 bg-[#171513] p-3 text-xs font-bold text-[#D4A43A]">
                {lang === 'en' ? totals.reward.hintEn : totals.reward.hintAr}
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <p className="text-xs font-bold text-[#FAF6EE]/85">
                  {activePhone
                    ? t(
                        `ليك ${Math.min(totalNeeded, loyaltyCard.stamps_count)} من ${totalNeeded}، فاضلك ${Math.max(
                          0,
                          totalNeeded - loyaltyCard.stamps_count
                        )} وتاخد هديتك`,
                        `You have ${Math.min(totalNeeded, loyaltyCard.stamps_count)} of ${totalNeeded} stamps (${Math.max(
                          0,
                          totalNeeded - loyaltyCard.stamps_count
                        )} left)`
                      )
                    : t(
                        'اكتب رقم موبايلك لحساب أختام كارت الولاء وتطبيق المكافآت تلقائياً.',
                        'Enter your phone number to track your Loyalty Card stamps automatically.'
                      )}
                </p>
                <p className="text-[11px] text-[#FAF6EE]/60">
                  {t(
                    `الهدية بعد ${totalNeeded} طلبات مكتملة: ${rewardDesc.labelAr}`,
                    `Reward after ${totalNeeded} completed orders: ${rewardDesc.labelEn}`
                  )}
                </p>
              </div>
            )}
          </div>

          {/* Order Summary */}
          <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <h2 className="text-base font-black text-[#12100E]">
              {t('ملخص الطلب', 'Order Summary')}
            </h2>

            <div className="space-y-2.5 border-b border-[#12100E]/10 pb-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#12100E]/70">
                  {t('المجموع الفرعي للأصناف', 'Items Subtotal')}
                </span>
                <span className="font-mono-num font-bold">
                  {formatEgp(totals.subtotal, lang)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#12100E]/70">{t('رسوم التوصيل', 'Delivery Fee')}</span>
                <span className="text-xs font-bold text-[#12100E]/75">
                  {totals.deliveryFee > 0
                    ? formatEgp(totals.deliveryFee, lang)
                    : t('تُحدد حسب المنطقة', 'Based on area')}
                </span>
              </div>
              {totals.loyaltyDiscount > 0 && (
                <div className="flex items-center justify-between text-[#1B6B3A]">
                  <span className="font-bold">
                    {t('خصم كارت الولاء', 'Loyalty Card Discount')}
                  </span>
                  <span className="font-mono-num font-extrabold">
                    - {formatEgp(totals.loyaltyDiscount, lang)}
                  </span>
                </div>
              )}
              {totals.reward.freeItemAr && (
                <div className="flex items-center justify-between text-[#1B6B3A]">
                  <span className="font-bold">
                    {t('هدية مجانية', 'Free Gift')}:{' '}
                    {lang === 'en' ? totals.reward.freeItemEn : totals.reward.freeItemAr}
                  </span>
                  <span className="font-mono-num font-extrabold">{formatEgp(0, lang)}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-base font-black">
              <span>{t('الإجمالي المطلوب', 'Total Due')}</span>
              <span className="font-mono-num text-xl text-[#9C6F14]">
                {formatEgp(totals.total, lang)}
              </span>
            </div>

            {formError && (
              <div className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/8 p-3 text-xs font-bold text-[#9E1C22]">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={!hasMapLocation || Boolean(submitPhase)}
              className="w-full rounded-xl bg-[#0D0C0B] py-3.5 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitPhase
                ? submitPhase
                : currentUser
                ? t('تأكيد الطلب (Confirm Order)', 'Confirm Order')
                : t('سجّل دخولك لتأكيد الطلب', 'Sign In to Confirm Order')}
            </button>

            {!hasMapLocation && (
              <p className="text-center text-xs font-bold text-[#DC2626]">
                {t(
                  'من فضلك حدد موقعك على الخريطة عشان الدليفري يوصلك بسرعة',
                  'Please pin your location on the map so delivery reaches you fast'
                )}
              </p>
            )}

            {hasMapLocation && (
              <a
                href={getWhatsAppUrl(
                  buildWhatsAppOrderMessage({
                    name: customerName || currentUser?.name || '',
                    phoneVal: phone,
                    extraPhone: additionalPhone,
                    branch:
                      lang === 'en'
                        ? selectedBranch?.nameEn || selectedBranch?.name || ''
                        : selectedBranch?.name || '',
                    address: writtenAddress,
                    itemsList: cart,
                    subtotalAmount: totals.subtotal,
                    loyaltyDiscountAmount: totals.loyaltyDiscount,
                    loyaltyRewardLabel: totals.reward.applied
                      ? lang === 'en'
                        ? totals.reward.labelEn
                        : totals.reward.labelAr
                      : undefined,
                    totalAmount: totals.total,
                    payMethod: paymentMethod,
                    mapLink: googleMapsLink,
                    notes: orderNotes,
                  }),
                  restaurantSettings.whatsappNumber
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4A43A]/45 bg-[#D4A43A]/12 py-2.5 text-xs font-extrabold text-[#12100E] transition hover:bg-[#D4A43A]/25"
              >
                <MessageCircle className="h-4 w-4 text-[#9C6F14]" />
                <span>{t('اطلب على واتساب', 'Order on WhatsApp')}</span>
              </a>
            )}

            <a
              href={`tel:${BRAND.hotline}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
            >
              <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
              <span>
                {t(`أو اطلب تليفونياً على ${BRAND.hotline}`, `Or call hotline ${BRAND.hotline}`)}
              </span>
            </a>
          </div>
        </aside>
      </div>
    </form>
  );
}
