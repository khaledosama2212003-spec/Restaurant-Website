import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  Upload,
} from 'lucide-react';
import DeliveryMap from '../components/DeliveryMap';
import {
  BRANCHES,
  BRAND,
  formatEgp,
  getWhatsAppUrl,
  LOYALTY_CONFIG,
  PAYMENT_METHOD_LABELS,
} from '../data/restaurant';
import {
  calculateOrderTotals,
  compressReceiptImage,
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
    cartSubtotal,
    preselectedBranchId,
    updateCartItem,
    removeCartItem,
    placeOrder,
  } = useStore();

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [additionalPhone, setAdditionalPhone] = useState('');
  const [branchId, setBranchId] = useState(preselectedBranchId || 'downtown');
  // Mandatory written address — NEVER auto-filled by GPS
  const [writtenAddress, setWrittenAddress] = useState('');
  const [deliveryLat, setDeliveryLat] = useState<number | undefined>(undefined);
  const [deliveryLng, setDeliveryLng] = useState<number | undefined>(undefined);
  const [orderNotes, setOrderNotes] = useState('');

  // Loyalty points redemption
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);

  // Payment fields (Cash, Vodafone Cash, InstaPay, Online Card) — NO Visa on Delivery!
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentRefNumber, setPaymentRefNumber] = useState('');
  const [paymentSenderPhone, setPaymentSenderPhone] = useState('');
  const [paymentReceiptDataUrl, setPaymentReceiptDataUrl] = useState<string | undefined>(undefined);
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptError, setReceiptError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Online Card simulation status
  const [simulatingGateway, setSimulatingGateway] = useState(false);
  const [gatewaySimResult, setGatewaySimResult] = useState<{
    transactionRef: string;
    message: string;
  } | null>(null);

  const [submitPhase, setSubmitPhase] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  // Pre-fill saved profile fields (written address only from saved profile, NEVER from GPS)
  useEffect(() => {
    if (currentUser) {
      setCustomerName((prev) => prev || currentUser.name || '');
      setPhone((prev) => prev || currentUser.phone || '');
      setAdditionalPhone((prev) => prev || currentUser.additionalPhone || '');
      setWrittenAddress((prev) => prev || currentUser.savedAddress || '');
      if (currentUser.preferredBranchId) {
        setBranchId(currentUser.preferredBranchId);
      }
    }
  }, [currentUser]);

  const availablePoints = currentUser?.loyaltyPoints ?? 0;
  const maxRedeemable = Math.min(availablePoints, cartSubtotal);

  useEffect(() => {
    if (!useLoyaltyPoints) {
      setPointsToRedeem(0);
    } else {
      setPointsToRedeem(maxRedeemable);
    }
  }, [useLoyaltyPoints, maxRedeemable]);

  const totals = useMemo(
    () =>
      calculateOrderTotals(
        cartSubtotal,
        useLoyaltyPoints ? pointsToRedeem : 0,
        availablePoints,
        PAYMENT_GATEWAY_CONFIG.defaultDeliveryFee
      ),
    [cartSubtotal, useLoyaltyPoints, pointsToRedeem, availablePoints]
  );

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
    itemsList: { name: string; qty: number; price: number; note: string }[];
    totalAmount: number;
    payMethod: PaymentMethod;
    mapLink?: string;
  }) => {
    const lines = [
      opts.code ? `طلب جديد من موقع ${BRAND.name} (${opts.code})` : `طلب جديد من موقع ${BRAND.name}`,
      `الاسم: ${opts.name || 'غير محدد'}`,
      `الموبايل: ${opts.phoneVal || 'غير محدد'}${opts.extraPhone ? ` / ${opts.extraPhone}` : ''}`,
      `الفرع: ${opts.branch}`,
      `العنوان المكتوب: ${opts.address || 'غير محدد'}`,
      `طريقة الدفع: ${PAYMENT_METHOD_LABELS[opts.payMethod]}`,
      `الأصناف:`,
      ...opts.itemsList.map(
        (item) =>
          `- ${item.qty}× ${item.name} (${formatEgp(item.price * item.qty)})${
            item.note ? ` — ملاحظة: ${item.note}` : ''
          }`
      ),
      `الإجمالي: ${formatEgp(opts.totalAmount)}`,
    ];
    if (opts.mapLink) {
      lines.push(`الموقع على الخريطة: ${opts.mapLink}`);
    }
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
    const check = validateReceiptFile(file);
    if (!check.valid) {
      setReceiptError(check.error || 'ملف غير صالح.');
      return;
    }
    try {
      const compressed = await compressReceiptImage(file);
      setPaymentReceiptDataUrl(compressed);
      setReceiptFileName(file.name);
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : 'تعذر معالجة الصورة.');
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
      setFormError('من فضلك حدد موقعك على الخريطة عشان الدليفري يوصلك بسرعة');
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
    });

    if (validationError) {
      setFormError(validationError);
      return;
    }

    let gatewayRef = gatewaySimResult?.transactionRef;

    if (paymentMethod === 'online_card') {
      setSubmitPhase('جاري تجهيز جلسة الدفع الإلكتروني...');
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

    setSubmitPhase('جاري حفظ الطلب وإرساله للمطبخ...');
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
      pointsToRedeem: totals.pointsRedeemed,
      deliveryFee: totals.deliveryFee,
    });

    setSubmitPhase(null);
    if (!result.ok) {
      setFormError('error' in result ? result.error : 'تعذر إرسال الطلب.');
      return;
    }
    setConfirmedOrder(result.order);
  };

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-xl py-6">
        <div className="rounded-3xl border border-[#D4A43A]/35 bg-[#FFFDF9] p-6 text-center shadow-lg sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#0D0C0B] text-[#D4A43A]">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <p className="mt-4 text-xs font-bold text-[#9C6F14]">تم استلام طلبك بنجاح</p>
          <h1 className="mt-1 text-2xl font-black text-[#12100E]">
            رقم الطلب <span className="font-mono-num text-[#9C6F14]">{confirmedOrder.code}</span>
          </h1>
          <p className="mt-2 text-sm text-[#12100E]/70">
            تم توجيه الطلب إلى <strong>{confirmedOrder.branchName}</strong>. يمكنك متابعة كل مرحلة لحظياً من صفحة «طلباتي».
          </p>

          <div className="mt-6 space-y-2 rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 text-right text-xs">
            <div className="flex justify-between">
              <span className="text-[#12100E]/65">الإجمالي النهائي</span>
              <span className="font-mono-num font-black text-[#12100E]">
                {formatEgp(confirmedOrder.total)}
              </span>
            </div>
            {confirmedOrder.pointsDiscount > 0 && (
              <div className="flex justify-between text-[#1B6B3A]">
                <span>خصم نقاط الولاء ({confirmedOrder.pointsRedeemed} نقطة)</span>
                <span className="font-mono-num font-bold">
                  - {formatEgp(confirmedOrder.pointsDiscount)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#12100E]/65">النقاط المتوقعة عند التسليم</span>
              <span className="font-mono-num font-extrabold text-[#9C6F14]">
                +{confirmedOrder.pointsEarned} نقطة
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#12100E]/65">العنوان المكتوب</span>
              <span className="max-w-[240px] truncate font-bold text-[#12100E]">
                {confirmedOrder.writtenAddress}
              </span>
            </div>
            {(confirmedOrder.deliveryMapLink ||
              (typeof confirmedOrder.deliveryLat === 'number' &&
                typeof confirmedOrder.deliveryLng === 'number')) && (
              <div className="flex justify-between">
                <span className="text-[#12100E]/65">رابط الموقع</span>
                <a
                  href={
                    confirmedOrder.deliveryMapLink ||
                    `https://www.google.com/maps?q=${confirmedOrder.deliveryLat},${confirmedOrder.deliveryLng}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#9C6F14] hover:underline"
                >
                  فتح على خرائط جوجل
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
              متابعة الطلب لحظياً
            </button>
            <a
              href={getWhatsAppUrl(
                buildWhatsAppOrderMessage({
                  code: confirmedOrder.code,
                  name: confirmedOrder.customerName,
                  phoneVal: confirmedOrder.phone,
                  extraPhone: confirmedOrder.additionalPhone,
                  branch: confirmedOrder.branchName,
                  address: confirmedOrder.writtenAddress,
                  itemsList: confirmedOrder.items,
                  totalAmount: confirmedOrder.total,
                  payMethod: confirmedOrder.paymentMethod,
                  mapLink:
                    confirmedOrder.deliveryMapLink ||
                    (typeof confirmedOrder.deliveryLat === 'number' &&
                    typeof confirmedOrder.deliveryLng === 'number'
                      ? `https://www.google.com/maps?q=${confirmedOrder.deliveryLat},${confirmedOrder.deliveryLng}`
                      : undefined),
                })
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] py-3 text-sm font-extrabold text-[#12100E] transition hover:border-[#D4A43A]"
            >
              <MessageCircle className="h-4 w-4 text-[#9C6F14]" />
              <span>إرسال الطلب واتساب</span>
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
          <h1 className="mt-4 text-xl font-black text-[#12100E]">سلة الطلبات فارغة</h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            تصفح المنيو الدمشقي وأضف وجباتك المفضلة مع ملاحظاتك الخاصة لكل صنف.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="mt-5 rounded-xl bg-[#0D0C0B] px-6 py-3 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
          >
            استعرض المنيو
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmitOrder} className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-[#9C6F14]">مراجعة الطلب وتأكيد التوصيل</p>
          <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">السلة وإتمام الطلب</h1>
        </div>
        {!currentUser && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-xl bg-[#D4A43A] px-4 py-2 text-xs font-extrabold text-[#0D0C0B]"
          >
            سجّل دخولك لحفظ الطلب وكسب نقاط الولاء
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left/Main Column: Cart Items + Customer Info + Map + Payment */}
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Cart Line Items with inline Note & Qty Editing */}
          <section className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <h2 className="mb-4 text-base font-black text-[#12100E]">
              الأصناف المختارة ({cart.length})
            </h2>
            <div className="space-y-4">
              {cart.map((line) => (
                <div
                  key={line.lineId}
                  className="rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#12100E]">{line.name}</h3>
                      <p className="font-mono-num text-xs font-bold text-[#9C6F14]">
                        {formatEgp(line.price)} / {line.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 rounded-lg border border-[#12100E]/12 bg-[#FFFDF9] p-0.5">
                        <button
                          type="button"
                          onClick={() => updateCartItem(line.lineId, line.qty - 1, line.note)}
                          className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-[#D4A43A]/25"
                          aria-label="تقليل الكمية"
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
                          aria-label="زيادة الكمية"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCartItem(line.lineId)}
                        className="rounded-lg p-1.5 text-[#9E1C22]/75 hover:bg-[#9E1C22]/10"
                        aria-label="حذف الصنف"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Direct inline note display & editing */}
                  <div className="mt-2.5">
                    <label className="mb-1 block text-[11px] font-bold text-[#12100E]/65">
                      ملاحظات على هذا الصنف:
                    </label>
                    <input
                      type="text"
                      maxLength={220}
                      value={line.note}
                      onChange={(e) => updateCartItem(line.lineId, line.qty, e.target.value)}
                      placeholder="أضف أو عدّل ملاحظاتك على هذا الصنف..."
                      className="w-full rounded-lg border border-[#12100E]/12 bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#12100E] outline-none focus:border-[#B58420]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Customer Information & Mandatory Written Address */}
          <section className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <h2 className="text-base font-black text-[#12100E]">بيانات العميل والعنوان</h2>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  الاسم بالكامل <span className="text-[#9E1C22]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="الاسم الثلاثي أو ثنائي"
                  className="gb-input"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  رقم الموبايل الأساسي <span className="text-[#9E1C22]">*</span>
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

              {/* Additional Phone directly after Name and Primary Phone as requested */}
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  رقم موبايل إضافي للتواصل (اختياري)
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
                  البريد الإلكتروني (من حسابك)
                </label>
                <input
                  type="email"
                  dir="ltr"
                  readOnly
                  value={currentUser?.email || 'يرجى تسجيل الدخول'}
                  className="gb-input cursor-not-allowed bg-[#12100E]/5 text-left text-[#12100E]/65"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                الفرع الأقرب <span className="text-[#9E1C22]">*</span>
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="gb-input"
              >
                {BRANCHES.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} — {b.area}
                  </option>
                ))}
              </select>
            </div>

            {/* Mandatory Written Address — completely separate from map */}
            <div>
              <label className="mb-1 block text-xs font-extrabold text-[#12100E]">
                العنوان التفصيلي مكتوباً <span className="text-[#9E1C22]">*</span> (إلزامي)
              </label>
              <textarea
                rows={2}
                required
                value={writtenAddress}
                onChange={(e) => setWrittenAddress(e.target.value)}
                placeholder="اكتب الشارع، رقم العمارة، الدور، الشقة، وأقرب علامة مميزة (لن يتم ملء هذه الخانة تلقائياً بالخريطة)"
                className="gb-input resize-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                ملاحظات عامة للطلب أو المندوب (اختياري)
              </label>
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="مثال: الجرس لا يعمل، يرجى الاتصال عند الوصول"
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
                  <span>موقع التوصيل على الخريطة</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#12100E]/65">
                  اسحب الدبوس بإيدك أو اضغط على بيتك على الخريطة مباشرة (ويمكنك استخدام زر تحديد الموقع اختيارياً).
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
            <h2 className="text-base font-black text-[#12100E]">طريقة الدفع</h2>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                {
                  id: 'cash' as PaymentMethod,
                  title: 'كاش عند الاستلام',
                  sub: 'ادفع نقداً للمندوب عند استلام طلبك',
                },
                {
                  id: 'vodafone_cash' as PaymentMethod,
                  title: 'فودافون كاش',
                  sub: `محفظة ${BRAND.vodafoneCashNumber}`,
                },
                {
                  id: 'instapay' as PaymentMethod,
                  title: 'إنستا باي (InstaPay)',
                  sub: `رقم الدفع ${BRAND.instaPayNumber}`,
                },
                {
                  id: 'online_card' as PaymentMethod,
                  title: 'بطاقة بنكية أونلاين',
                  sub: PAYMENT_GATEWAY_CONFIG.isConfigured
                    ? 'دفع آمن عبر البوابة'
                    : 'بوابة دفع قابلة للربط (معاينة)',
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

            {/* Vodafone Cash / InstaPay Details Panel */}
            {(paymentMethod === 'vodafone_cash' || paymentMethod === 'instapay') && (
              <div className="space-y-4 rounded-2xl border border-[#D4A43A]/45 bg-[#FAF6EE] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0D0C0B] p-3.5 text-[#FAF6EE]">
                  <div>
                    <p className="text-xs font-bold text-[#D4A43A]">
                      {paymentMethod === 'vodafone_cash'
                        ? 'رقم محفظة فودافون كاش'
                        : 'رقم التحويل عبر إنستا باي'}
                    </p>
                    <p className="font-mono-num mt-0.5 text-lg font-black tracking-wider text-[#FAF6EE]">
                      {paymentMethod === 'vodafone_cash'
                        ? BRAND.vodafoneCashNumber
                        : BRAND.instaPayNumber}
                    </p>
                    <p className="mt-0.5 text-xs text-[#FAF6EE]/70">
                      المبلغ المطلوب تحويله بالضبط:{' '}
                      <strong className="font-mono-num text-[#D4A43A]">
                        {formatEgp(totals.total)}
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
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>نسخ الرقم</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-xs font-semibold text-[#12100E]/75">
                  صورة الإيصال أو رقم العملية أو الرقم المحوّل منه — أي واحد منهم يكفي، وكل حقول التأكيد أدناه اختيارية، ويقوم الكاشير بمراجعة الدفع يدوياً وتأكيده.
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                      تأكيد الرقم اللي حوّلت منه (اختياري)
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
                      رقم عملية التحويل / المرجع (اختياري)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={paymentRefNumber}
                      onChange={(e) => setPaymentRefNumber(e.target.value)}
                      placeholder="تقدر تسيبه فاضي"
                      className="gb-input bg-[#FFFDF9] text-left font-mono-num"
                    />
                    <p className="mt-1 text-[11px] text-[#12100E]/55">
                      مش إلزامي — لو مفيش رقم عملية كفاية صورة الإيصال.
                    </p>
                  </div>
                </div>

                {/* Receipt Upload */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#12100E]/80">
                    صورة إيصال التحويل / لقطة شاشة (اختياري — حد أقصى 8MB)
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#12100E]/25 bg-[#FFFDF9] px-4 py-3 text-xs font-bold text-[#12100E]/80 transition hover:border-[#D4A43A]">
                    <Upload className="h-4 w-4 text-[#9C6F14]" />
                    <span>{receiptFileName || 'اضغط لرفع صورة الإيصال (JPG / PNG / WebP)'}</span>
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
                        alt="معاينة الإيصال"
                        className="h-14 w-14 rounded-lg object-cover"
                      />
                      <div className="flex-1 text-xs">
                        <p className="font-bold text-[#12100E]">تم إرفاق صورة الإيصال</p>
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentReceiptDataUrl(undefined);
                            setReceiptFileName('');
                          }}
                          className="mt-0.5 font-bold text-[#9E1C22] hover:underline"
                        >
                          حذف الصورة
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Online Card Gateway Architecture Panel */}
            {paymentMethod === 'online_card' && (
              <div className="space-y-3 rounded-2xl border border-[#D4A43A]/40 bg-[#FAF6EE] p-4">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#9C6F14]" />
                  <div>
                    <p className="text-xs font-extrabold text-[#12100E]">
                      بوابة الدفع الإلكتروني بالبطاقة (Paymob / Kashier / Stripe)
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#12100E]/70">
                      حفاظاً على أمان بياناتك، لا يتم إدخال أو تخزين أرقام البطاقة أو CVV داخل الموقع؛ يتم التحويل إلى صفحة البوابة المشفرة عند الربط الفعلي.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#12100E]/10 pt-3">
                  <span className="text-xs font-bold text-[#12100E]/65">
                    الحالة:{' '}
                    {PAYMENT_GATEWAY_CONFIG.isConfigured
                      ? `متصلة (${PAYMENT_GATEWAY_CONFIG.provider})`
                      : 'جاهزة للربط (وضع محاكاة تجريبي)'}
                  </span>
                  <button
                    type="button"
                    onClick={handleSimulateGateway}
                    disabled={simulatingGateway}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>
                      {simulatingGateway ? 'جاري محاكاة الدفع (2 ث)...' : 'اختبار محاكاة البوابة'}
                    </span>
                  </button>
                </div>

                {gatewaySimResult && (
                  <div className="rounded-xl border border-[#1B6B3A]/25 bg-[#1B6B3A]/10 p-3 text-xs font-bold text-[#1B6B3A]">
                    <p>{gatewaySimResult.message}</p>
                    <p className="font-mono-num mt-1">المرجع التجريبي: {gatewaySimResult.transactionRef}</p>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Sticky Order Summary + Loyalty Points Redemption */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-5">
          {/* Loyalty Points Redemption Box */}
          <div className="rounded-2xl border border-[#D4A43A]/40 bg-[#0D0C0B] p-5 text-[#FAF6EE]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#D4A43A]" />
                <h2 className="text-sm font-extrabold text-[#D4A43A]">نقاط الولاء والخصم</h2>
              </div>
              <span className="font-mono-num text-sm font-black text-[#FAF6EE]">
                رصيدك: {availablePoints} نقطة
              </span>
            </div>

            {!currentUser ? (
              <p className="mt-2.5 text-xs text-[#FAF6EE]/70">
                سجّل دخولك للاستفادة من رصيد نقاطك أو كسب نقاط جديدة على هذا الطلب.
              </p>
            ) : availablePoints <= 0 ? (
              <p className="mt-2.5 text-xs text-[#FAF6EE]/70">
                ستحصل على{' '}
                <strong className="font-mono-num text-[#D4A43A]">
                  +{totals.pointsWillEarn} نقطة
                </strong>{' '}
                فور تسليم هذا الطلب (١ نقطة لكل {LOYALTY_CONFIG.egpPerPointEarned} ج.م).
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#D4A43A]/30 bg-[#171513] px-3.5 py-2.5">
                  <div>
                    <span className="text-xs font-extrabold text-[#FAF6EE]">
                      استخدام نقاطي للخصم على هذا الطلب
                    </span>
                    <p className="text-[11px] text-[#FAF6EE]/65">
                      كل نقطة = {LOYALTY_CONFIG.egpPerPointRedeemed} ج.م خصم فوري
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={useLoyaltyPoints}
                    onChange={(e) => setUseLoyaltyPoints(e.target.checked)}
                    className="h-4 w-4 accent-[#D4A43A]"
                  />
                </label>

                {useLoyaltyPoints && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span>عدد النقاط المطبّقة:</span>
                      <span className="font-mono-num font-black text-[#D4A43A]">
                        {totals.pointsRedeemed} نقطة (-{formatEgp(totals.pointsDiscount)})
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={maxRedeemable}
                      value={pointsToRedeem}
                      onChange={(e) => setPointsToRedeem(Number(e.target.value))}
                      className="w-full accent-[#D4A43A]"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Order Summary */}
          <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <h2 className="text-base font-black text-[#12100E]">ملخص الطلب</h2>

            <div className="space-y-2.5 border-b border-[#12100E]/10 pb-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#12100E]/70">المجموع الفرعي للأصناف</span>
                <span className="font-mono-num font-bold">{formatEgp(totals.subtotal)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#12100E]/70">رسوم التوصيل</span>
                <span className="text-xs font-bold text-[#12100E]/75">
                  {totals.deliveryFee > 0 ? formatEgp(totals.deliveryFee) : 'تُحدد حسب المنطقة'}
                </span>
              </div>
              {totals.pointsDiscount > 0 && (
                <div className="flex items-center justify-between text-[#1B6B3A]">
                  <span className="font-bold">خصم نقاط الولاء</span>
                  <span className="font-mono-num font-extrabold">
                    - {formatEgp(totals.pointsDiscount)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-base font-black">
              <span>الإجمالي المطلوب</span>
              <span className="font-mono-num text-xl text-[#9C6F14]">{formatEgp(totals.total)}</span>
            </div>

            <p className="text-xs font-semibold text-[#12100E]/60">
              ستكسب عند تسليم الطلب:{' '}
              <strong className="font-mono-num text-[#9C6F14]">+{totals.pointsWillEarn} نقطة</strong>
            </p>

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
                ? 'تأكيد الطلب (Confirm Order)'
                : 'سجّل دخولك لتأكيد الطلب'}
            </button>

            {!hasMapLocation && (
              <p className="text-center text-xs font-bold text-[#DC2626]">
                من فضلك حدد موقعك على الخريطة عشان الدليفري يوصلك بسرعة
              </p>
            )}

            {hasMapLocation && (
              <a
                href={getWhatsAppUrl(
                  buildWhatsAppOrderMessage({
                    name: customerName || currentUser?.name || '',
                    phoneVal: phone,
                    extraPhone: additionalPhone,
                    branch: BRANCHES.find((b) => b.id === branchId)?.name || '',
                    address: writtenAddress,
                    itemsList: cart,
                    totalAmount: totals.total,
                    payMethod: paymentMethod,
                    mapLink: googleMapsLink,
                  })
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4A43A]/45 bg-[#D4A43A]/12 py-2.5 text-xs font-extrabold text-[#12100E] transition hover:bg-[#D4A43A]/25"
              >
                <MessageCircle className="h-4 w-4 text-[#9C6F14]" />
                <span>إرسال تفاصيل الطلب والموقع عبر واتساب</span>
              </a>
            )}

            <a
              href={`tel:${BRAND.hotline}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
            >
              <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
              <span>أو اطلب تليفونياً على {BRAND.hotline}</span>
            </a>
          </div>
        </aside>
      </div>
    </form>
  );
}
