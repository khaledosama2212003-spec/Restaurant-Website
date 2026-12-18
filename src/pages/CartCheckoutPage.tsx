import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Edit3,
  ExternalLink,
  Gift,
  Lock,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Save,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  X,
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
  evaluateCoupon,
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
    savedCustomerProfile,
    saveCustomerPref,
    setSaveCustomerPref,
    saveCustomerProfileData,
    findSavedProfileByPhone,
    cart,
    menuItems,
    branches,
    deliveryZones,
    coupons,
    loyaltySettings,
    restaurantSettings,
    openStatus,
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
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [landline, setLandline] = useState('');
  const [orderType, setOrderType] = useState<'delivery' | 'pickup'>('delivery');
  const [pickupTime, setPickupTime] = useState('');
  const [branchId, setBranchId] = useState(preselectedBranchId || branches[0]?.id || 'downtown');
  const [deliveryZoneId, setDeliveryZoneId] = useState<string>('');
  const [writtenAddress, setWrittenAddress] = useState('');
  const [deliveryLat, setDeliveryLat] = useState<number | undefined>(undefined);
  const [deliveryLng, setDeliveryLng] = useState<number | undefined>(undefined);
  const [deliveryEta, setDeliveryEta] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState('');

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [couponError, setCouponError] = useState('');

  // Dynamic Payment Methods
  const enabledPaymentMethods = useMemo(() => {
    const pm = restaurantSettings.paymentMethods;
    const list: PaymentMethod[] = [];
    if (pm.cash) list.push('cash');
    if (pm.vodafone_cash) list.push('vodafone_cash');
    if (pm.instapay) list.push('instapay');
    if (pm.online_card) list.push('online_card');
    return list.length > 0 ? list : (['cash'] as PaymentMethod[]);
  }, [restaurantSettings.paymentMethods]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(enabledPaymentMethods[0]);
  const [paymentRefNumber, setPaymentRefNumber] = useState('');
  const [paymentSenderPhone, setPaymentSenderPhone] = useState('');
  const [paymentReceiptDataUrl, setPaymentReceiptDataUrl] = useState<string | undefined>(undefined);
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptError, setReceiptError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [selectedOnlineGateway, setSelectedOnlineGateway] = useState<'paymob' | 'fawry'>('paymob');
  const [simulatingGateway, setSimulatingGateway] = useState(false);
  const [gatewaySimResult, setGatewaySimResult] = useState<{
    transactionRef: string;
    message: string;
  } | null>(null);

  const [submitPhase, setSubmitPhase] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAdditionalPhone, setEditAdditionalPhone] = useState('');
  const [editLandline, setEditLandline] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editBranchId, setEditBranchId] = useState(branches[0]?.id || 'downtown');
  const [editLat, setEditLat] = useState<number | undefined>(undefined);
  const [editLng, setEditLng] = useState<number | undefined>(undefined);
  const [editMsg, setEditMsg] = useState('');

  const activeZones = useMemo(
    () =>
      deliveryZones.filter(
        (z) => z.isActive && (!z.branchId || z.branchId === 'all' || z.branchId === branchId)
      ),
    [deliveryZones, branchId]
  );

  useEffect(() => {
    if (!enabledPaymentMethods.includes(paymentMethod)) {
      setPaymentMethod(enabledPaymentMethods[0]);
    }
  }, [enabledPaymentMethods, paymentMethod]);

  useEffect(() => {
    if (!deliveryZoneId && activeZones[0]) {
      setDeliveryZoneId(activeZones[0].id);
    } else if (deliveryZoneId && deliveryZoneId !== 'outside' && !activeZones.some((z) => z.id === deliveryZoneId)) {
      setDeliveryZoneId(activeZones[0]?.id || 'outside');
    }
  }, [activeZones, deliveryZoneId]);

  useEffect(() => {
    const srcName = savedCustomerProfile?.name || currentUser?.name || '';
    const srcPhone = savedCustomerProfile?.phone || currentUser?.phone || '';
    const srcAdditional = savedCustomerProfile?.additionalPhone || currentUser?.additionalPhone || '';
    const srcWhatsapp =
      savedCustomerProfile?.whatsappNumber ||
      currentUser?.whatsappNumber ||
      savedCustomerProfile?.phone ||
      currentUser?.phone ||
      '';
    const srcLandline = savedCustomerProfile?.landline || currentUser?.landline || '';
    const srcAddress = savedCustomerProfile?.writtenAddress || currentUser?.savedAddress || '';
    const srcBranch = savedCustomerProfile?.preferredBranchId || currentUser?.preferredBranchId || '';
    const srcLat = savedCustomerProfile?.lat;
    const srcLng = savedCustomerProfile?.lng;

    if (srcName) setCustomerName((prev) => prev || srcName);
    if (srcPhone) setPhone((prev) => prev || srcPhone);
    if (srcAdditional) setAdditionalPhone((prev) => prev || srcAdditional);
    if (srcWhatsapp) setWhatsappNumber((prev) => prev || srcWhatsapp);
    if (srcLandline) setLandline((prev) => prev || srcLandline);
    if (srcAddress) setWrittenAddress((prev) => prev || srcAddress);
    if (srcBranch && branches.some((b) => b.id === srcBranch)) {
      setBranchId(srcBranch);
    }
    if (typeof srcLat === 'number' && typeof srcLng === 'number') {
      setDeliveryLat((prev) => (prev === undefined ? srcLat : prev));
      setDeliveryLng((prev) => (prev === undefined ? srcLng : prev));
    }
  }, [savedCustomerProfile, currentUser, branches]);

  const activePhone = phone.trim() || currentUser?.phone || '';
  const loyaltyCard = getLoyaltyCardForPhone(activePhone);
  const isRewardUnlocked = canApplyLoyaltyRewardForPhone(activePhone);
  const hasLoyaltyTarget =
    typeof loyaltySettings.orders_needed === 'number' && loyaltySettings.orders_needed > 0;
  const totalNeeded = hasLoyaltyTarget ? Number(loyaltySettings.orders_needed) : 0;
  const rewardDesc = describeLoyaltyReward(loyaltySettings, menuItems);

  const rawSubtotal = useMemo(
    () => Math.round(cart.reduce((s, item) => s + item.qty * item.price, 0)),
    [cart]
  );

  const couponEvaluation = useMemo(
    () =>
      appliedCouponCode
        ? evaluateCoupon(appliedCouponCode, rawSubtotal, coupons, lang, cart)
        : undefined,
    [appliedCouponCode, rawSubtotal, coupons, lang, cart]
  );

  const isPickup = orderType === 'pickup';
  const selectedZone = activeZones.find((z) => z.id === deliveryZoneId);
  const isOutsideZone =
    !isPickup && deliveryZones.length > 0 && (deliveryZoneId === 'outside' || !selectedZone);
  const deliveryFee = isPickup
    ? 0
    : selectedZone
    ? selectedZone.deliveryFee
    : PAYMENT_GATEWAY_CONFIG.defaultDeliveryFee;

  const totals = useMemo(
    () =>
      calculateOrderTotals(
        cart,
        loyaltySettings,
        isRewardUnlocked,
        menuItems,
        deliveryFee,
        couponEvaluation
      ),
    [cart, loyaltySettings, isRewardUnlocked, menuItems, deliveryFee, couponEvaluation]
  );

  const selectedBranch = branches.find((b) => b.id === branchId) || branches[0];
  const hasMapLocation = typeof deliveryLat === 'number' && typeof deliveryLng === 'number';
  const googleMapsLink = hasMapLocation
    ? `https://www.google.com/maps?q=${deliveryLat},${deliveryLng}`
    : '';

  const brandNameAr = restaurantSettings.heroTitleAr || BRAND.name;
  const brandNameEn = restaurantSettings.heroTitleEn || BRAND.englishName;
  const hotline = restaurantSettings.hotline || BRAND.hotline;
  const vfCashNumber = restaurantSettings.vodafoneCashNumber || BRAND.vodafoneCashNumber;
  const instaPayNumber = restaurantSettings.instaPayNumber || BRAND.instaPayNumber;
  const gwConfig = restaurantSettings.paymentGateways;
  const activeOnlineGateways = [
    gwConfig?.paymob?.enabled ? { id: 'paymob' as const, label: 'Paymob (باي موب)', test: gwConfig.paymob.testMode } : null,
    gwConfig?.fawry?.enabled ? { id: 'fawry' as const, label: 'Fawry (فوري)', test: gwConfig.fawry.testMode } : null,
  ].filter(Boolean) as { id: 'paymob' | 'fawry'; label: string; test: boolean }[];

  const handleApplyCoupon = () => {
    setCouponError('');
    const check = evaluateCoupon(couponInput, rawSubtotal, coupons, lang, cart);
    if (!check.valid) {
      setAppliedCouponCode('');
      setCouponError(check.error || t('كود غير صالح', 'Invalid coupon'));
      return;
    }
    setAppliedCouponCode(check.code || couponInput.trim().toUpperCase());
  };

  const buildWhatsAppOrderMessage = (opts: {
    code?: string;
    name: string;
    phoneVal: string;
    extraPhone?: string;
    whatsappVal?: string;
    landlineVal?: string;
    ordType?: 'delivery' | 'pickup';
    pickTime?: string;
    etaVal?: string;
    branch: string;
    zoneName?: string;
    address: string;
    itemsList: { name: string; nameEn?: string; qty: number; price: number; note: string; bogoFreeQty?: number }[];
    subtotalAmount: number;
    deliveryFeeAmount: number;
    couponCodeVal?: string;
    couponDiscountAmount?: number;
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
      const bogoTag = item.bogoFreeQty ? ` (+${item.bogoFreeQty} 1+1)` : '';
      return isEn
        ? `- ${iName} - Qty: ${item.qty}${bogoTag} - ${lineTotal}${item.note ? ` (Note: ${item.note})` : ''}`
        : `- ${iName} - الكمية: ${item.qty}${bogoTag} - ${lineTotal}${item.note ? ` (ملاحظة: ${item.note})` : ''}`;
    });

    if (isEn) {
      const lines = [
        opts.code
          ? `New Order from ${brandNameEn} (${opts.code})`
          : `New Order from ${brandNameEn}`,
        `Order Type: ${opts.ordType === 'pickup' ? 'Pickup from Restaurant' : 'Delivery'}`,
        ...(opts.ordType === 'pickup' && opts.pickTime ? [`Pickup Time: ${opts.pickTime}`] : []),
        `Customer Name: ${opts.name || 'Not specified'}`,
        `Phone: ${opts.phoneVal || 'Not specified'}${opts.extraPhone ? ` / ${opts.extraPhone}` : ''}`,
      ];
      if (opts.whatsappVal?.trim()) lines.push(`WhatsApp: ${opts.whatsappVal.trim()}`);
      if (opts.landlineVal?.trim()) lines.push(`Landline: ${opts.landlineVal.trim()}`);
      lines.push(`Branch: ${opts.branch}`);
      if (opts.ordType !== 'pickup' && opts.zoneName) lines.push(`Delivery Zone: ${opts.zoneName}`);
      if (opts.ordType !== 'pickup' && opts.etaVal) lines.push(`Estimated Delivery: ${opts.etaVal}`);
      lines.push(`Items:`, ...itemLines, `Subtotal: ${formatEgp(opts.subtotalAmount, 'en')}`);
      lines.push(`Delivery Fee: ${formatEgp(opts.deliveryFeeAmount, 'en')}`);
      if (opts.couponCodeVal && (opts.couponDiscountAmount || 0) > 0) {
        lines.push(`Coupon (${opts.couponCodeVal}): -${formatEgp(opts.couponDiscountAmount || 0, 'en')}`);
      }
      if (opts.loyaltyDiscountAmount > 0 || opts.loyaltyRewardLabel) {
        lines.push(
          `Loyalty Card Discount: ${
            opts.loyaltyDiscountAmount > 0 ? `-${formatEgp(opts.loyaltyDiscountAmount, 'en')}` : ''
          }${opts.loyaltyRewardLabel ? ` (${opts.loyaltyRewardLabel})` : ''}`
        );
      }
      lines.push(`Total: ${formatEgp(opts.totalAmount, 'en')}`);
      lines.push(`Payment Method: ${PAYMENT_METHOD_LABELS_EN[opts.payMethod]}`);
      if (opts.ordType !== 'pickup') {
        lines.push(`Written Address: ${opts.address || 'Not specified'}`);
      }
      lines.push(`Customer Notes: ${opts.notes?.trim() || 'None'}`);
      if (opts.ordType !== 'pickup' && opts.mapLink) {
        lines.push(`Map Location: ${opts.mapLink}`);
      }
      return lines.join('\n');
    }

    const lines = [
      opts.code
        ? `طلب جديد من ${brandNameAr} (${opts.code})`
        : `طلب جديد من ${brandNameAr}`,
      `نوع الطلب: ${opts.ordType === 'pickup' ? 'استلام من المطعم' : 'دليفري'}`,
      ...(opts.ordType === 'pickup' && opts.pickTime ? [`وقت الاستلام: ${opts.pickTime}`] : []),
      `اسم العميل: ${opts.name || 'غير محدد'}`,
      `رقم التليفون: ${opts.phoneVal || 'غير محدد'}${opts.extraPhone ? ` / ${opts.extraPhone}` : ''}`,
    ];
    if (opts.whatsappVal?.trim()) lines.push(`واتساب: ${opts.whatsappVal.trim()}`);
    if (opts.landlineVal?.trim()) lines.push(`رقم أرضي: ${opts.landlineVal.trim()}`);
    lines.push(`الفرع: ${opts.branch}`);
    if (opts.ordType !== 'pickup' && opts.zoneName) lines.push(`منطقة التوصيل: ${opts.zoneName}`);
    if (opts.ordType !== 'pickup' && opts.etaVal) lines.push(`الوقت المتوقع للتوصيل: ${opts.etaVal}`);
    lines.push(`الاصناف:`, ...itemLines, `المجموع: ${formatEgp(opts.subtotalAmount, 'ar')}`);
    lines.push(`رسوم التوصيل: ${formatEgp(opts.deliveryFeeAmount, 'ar')}`);
    if (opts.couponCodeVal && (opts.couponDiscountAmount || 0) > 0) {
      lines.push(`خصم الكوبون (${opts.couponCodeVal}): -${formatEgp(opts.couponDiscountAmount || 0, 'ar')}`);
    }
    if (opts.loyaltyDiscountAmount > 0 || opts.loyaltyRewardLabel) {
      lines.push(
        `الخصم من كارت الولاء: ${
          opts.loyaltyDiscountAmount > 0 ? `-${formatEgp(opts.loyaltyDiscountAmount, 'ar')}` : ''
        }${opts.loyaltyRewardLabel ? ` (${opts.loyaltyRewardLabel})` : ''}`
      );
    }
    lines.push(`الإجمالي النهائي: ${formatEgp(opts.totalAmount, 'ar')}`);
    lines.push(`طريقة الدفع: ${PAYMENT_METHOD_LABELS[opts.payMethod]}`);
    if (opts.ordType !== 'pickup') {
      lines.push(`العنوان المكتوب: ${opts.address || 'غير محدد'}`);
    }
    lines.push(`ملاحظات العميل: ${opts.notes?.trim() || 'لا يوجد'}`);
    if (opts.ordType !== 'pickup' && opts.mapLink) {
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

  const openEditProfileModal = () => {
    setEditName(customerName || savedCustomerProfile?.name || currentUser?.name || '');
    setEditPhone(phone || savedCustomerProfile?.phone || currentUser?.phone || '');
    setEditAdditionalPhone(
      additionalPhone || savedCustomerProfile?.additionalPhone || currentUser?.additionalPhone || ''
    );
    setEditLandline(landline || savedCustomerProfile?.landline || currentUser?.landline || '');
    setEditAddress(writtenAddress || savedCustomerProfile?.writtenAddress || currentUser?.savedAddress || '');
    setEditBranchId(branchId || savedCustomerProfile?.preferredBranchId || branches[0]?.id || 'downtown');
    setEditLat(deliveryLat ?? savedCustomerProfile?.lat);
    setEditLng(deliveryLng ?? savedCustomerProfile?.lng);
    setEditMsg('');
    setEditModalOpen(true);
  };

  const handleSaveEditedProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || !editPhone.trim() || !editAddress.trim()) {
      setEditMsg(t('يرجى إدخال الاسم ورقم الموبايل والعنوان.', 'Please enter name, phone, and address.'));
      return;
    }
    saveCustomerProfileData({
      name: editName.trim(),
      phone: editPhone.trim(),
      additionalPhone: editAdditionalPhone.trim() || undefined,
      landline: editLandline.trim() || undefined,
      writtenAddress: editAddress.trim(),
      lat: editLat,
      lng: editLng,
      preferredBranchId: editBranchId,
    });
    setCustomerName(editName.trim());
    setPhone(editPhone.trim());
    setAdditionalPhone(editAdditionalPhone.trim());
    setLandline(editLandline.trim());
    setWrittenAddress(editAddress.trim());
    setBranchId(editBranchId);
    if (typeof editLat === 'number' && typeof editLng === 'number') {
      setDeliveryLat(editLat);
      setDeliveryLng(editLng);
    }
    setEditModalOpen(false);
  };

  const handlePhoneInputChange = (val: string) => {
    setPhone(val);
    const matched = findSavedProfileByPhone(val);
    if (matched) {
      if (!customerName.trim() && matched.name) setCustomerName(matched.name);
      if (!writtenAddress.trim() && matched.writtenAddress) setWrittenAddress(matched.writtenAddress);
      if (!additionalPhone.trim() && matched.additionalPhone) setAdditionalPhone(matched.additionalPhone);
      if (!landline.trim() && matched.landline) setLandline(matched.landline);
      if (matched.preferredBranchId && branches.some((b) => b.id === matched.preferredBranchId)) {
        setBranchId(matched.preferredBranchId);
      }
      if (typeof matched.lat === 'number' && typeof matched.lng === 'number' && deliveryLat === undefined) {
        setDeliveryLat(matched.lat);
        setDeliveryLng(matched.lng);
      }
    }
  };

  const handleSimulateGateway = async () => {
    setSimulatingGateway(true);
    setGatewaySimResult(null);
    const gwToUse: 'paymob' | 'fawry' =
      activeOnlineGateways.find((g) => g.id === selectedOnlineGateway)?.id ||
      activeOnlineGateways[0]?.id ||
      selectedOnlineGateway;
    const result = await processOnlinePayment(
      {
        orderCode: 'PREVIEW',
        amount: totals.total,
        currency: 'EGP',
        customerName: customerName || currentUser?.name || savedCustomerProfile?.name || 'Guest Customer',
        customerEmail: currentUser?.email || 'guest@alnimr.eg',
        customerPhone: phone || '01000000000',
        branchId,
      },
      gwToUse
    );
    setSimulatingGateway(false);
    setGatewaySimResult({
      transactionRef: result.transactionRef,
      message: result.message,
    });
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!isPickup && isOutsideZone) {
      setFormError(
        t(
          'خارج نطاق التوصيل - يمكنك الاستلام من المطعم',
          'Outside delivery area - you can switch to Pickup from Restaurant.'
        )
      );
      return;
    }

    if (!isPickup && !hasMapLocation) {
      setFormError(
        t(
          'من فضلك حدد موقعك على الخريطة عشان الدليفري يوصلك بسرعة',
          'Please pin your location on the map so delivery reaches you fast'
        )
      );
      return;
    }

    const effectiveAddress = isPickup
      ? writtenAddress.trim() || t('استلام من المطعم', 'Pickup from Restaurant')
      : writtenAddress;

    const validationError = validateCheckoutForm({
      customerName,
      phone,
      additionalPhone,
      whatsappNumber,
      orderType,
      pickupTime,
      writtenAddress: effectiveAddress,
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
      const gwToUse: 'paymob' | 'fawry' =
        activeOnlineGateways.find((g) => g.id === selectedOnlineGateway)?.id ||
        activeOnlineGateways[0]?.id ||
        selectedOnlineGateway;
      setSubmitPhase(
        t(
          `جاري تجهيز جلسة الدفع الإلكتروني (${gwToUse === 'fawry' ? 'فوري' : 'Paymob'})...`,
          `Preparing ${gwToUse === 'fawry' ? 'Fawry' : 'Paymob'} payment session...`
        )
      );
      const gwRes = await processOnlinePayment(
        {
          orderCode: `ORD-${String(Date.now()).slice(-4)}`,
          amount: totals.total,
          currency: 'EGP',
          customerName,
          customerEmail: currentUser?.email || 'guest@restaurant.local',
          customerPhone: phone,
          branchId,
        },
        gwToUse
      );
      gatewayRef = gwRes.transactionRef;
    }

    setSubmitPhase(t('جاري حفظ الطلب وإرساله للمطبخ...', 'Saving order and sending to kitchen...'));
    const result = placeOrder({
      customerName,
      phone,
      additionalPhone,
      whatsappNumber: whatsappNumber.trim() || phone.trim(),
      landline: landline.trim() || undefined,
      orderType,
      pickupTime: isPickup ? pickupTime.trim() || undefined : undefined,
      writtenAddress: effectiveAddress,
      deliveryLat: isPickup ? undefined : deliveryLat,
      deliveryLng: isPickup ? undefined : deliveryLng,
      deliveryZoneId: isPickup ? undefined : selectedZone?.id,
      deliveryEta: isPickup ? undefined : deliveryEta || selectedZone?.deliveryTime,
      branchId,
      paymentMethod,
      paymentRefNumber,
      paymentSenderPhone,
      paymentReceiptDataUrl,
      gatewayTransactionRef: gatewayRef,
      couponCode: totals.couponCode,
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

          {confirmedOrder.placedWhileClosed && (
            <div className="mt-3 rounded-xl border border-[#D4A43A]/45 bg-[#D4A43A]/12 px-3 py-2 text-xs font-extrabold text-[#9C6F14]">
              {t(
                'تم إرسال طلبك أثناء الإغلاق — بانتظار تأكيد المطعم عند الافتتاح.',
                'Sent while closed — awaiting restaurant confirmation at opening.'
              )}
            </div>
          )}

          <div
            className={`mt-6 space-y-2 rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 ${
              lang === 'en' ? 'text-left' : 'text-right'
            } text-xs`}
          >
            <div className="flex justify-between">
              <span className="text-[#12100E]/65">{t('نوع الطلب', 'Order Type')}</span>
              <span className="font-bold text-[#12100E]">
                {confirmedOrder.orderType === 'pickup'
                  ? t('استلام من المطعم', 'Pickup from Restaurant')
                  : t('دليفري', 'Delivery')}
                {confirmedOrder.orderType === 'pickup' && confirmedOrder.pickupTime
                  ? ` (${confirmedOrder.pickupTime})`
                  : ''}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#12100E]/65">{t('الإجمالي النهائي', 'Final Total')}</span>
              <span className="font-mono-num font-black text-[#12100E]">
                {formatEgp(confirmedOrder.total, lang)}
              </span>
            </div>
            {confirmedOrder.orderType !== 'pickup' && confirmedOrder.deliveryZoneName && (
              <div className="flex justify-between">
                <span className="text-[#12100E]/65">{t('منطقة التوصيل', 'Delivery Zone')}</span>
                <span className="font-bold text-[#12100E]">{confirmedOrder.deliveryZoneName}</span>
              </div>
            )}
            {confirmedOrder.orderType !== 'pickup' && confirmedOrder.deliveryEta && (
              <div className="flex justify-between">
                <span className="text-[#12100E]/65">{t('الوقت المتوقع للتوصيل', 'Estimated Delivery')}</span>
                <span className="font-bold text-[#9C6F14]">{confirmedOrder.deliveryEta}</span>
              </div>
            )}
            {(confirmedOrder.couponDiscount || 0) > 0 && (
              <div className="flex justify-between text-[#1B6B3A]">
                <span className="font-bold">
                  {t('كوبون خصم', 'Coupon')} ({confirmedOrder.couponCode})
                </span>
                <span className="font-mono-num font-bold">
                  -{formatEgp(confirmedOrder.couponDiscount || 0, lang)}
                </span>
              </div>
            )}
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
            <div className="flex justify-between gap-2">
              <span className="shrink-0 text-[#12100E]/65">{t('العنوان المكتوب', 'Written Address')}</span>
              <span className="max-w-[160px] truncate font-bold text-[#12100E] sm:max-w-[240px]">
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
                  whatsappVal: confirmedOrder.whatsappNumber,
                  landlineVal: confirmedOrder.landline,
                  ordType: confirmedOrder.orderType,
                  pickTime: confirmedOrder.pickupTime,
                  etaVal: confirmedOrder.deliveryEta,
                  branch:
                    lang === 'en'
                      ? confirmedOrder.branchNameEn || confirmedOrder.branchName
                      : confirmedOrder.branchName,
                  zoneName: confirmedOrder.deliveryZoneName,
                  address: confirmedOrder.writtenAddress,
                  itemsList: confirmedOrder.items,
                  subtotalAmount: confirmedOrder.subtotal,
                  deliveryFeeAmount: confirmedOrder.deliveryFee,
                  couponCodeVal: confirmedOrder.couponCode,
                  couponDiscountAmount: confirmedOrder.couponDiscount,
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
      {!openStatus.isOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D4A43A]/45 bg-[#D4A43A]/12 p-4 text-xs font-extrabold text-[#9C6F14]">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              {t(
                'المطعم مغلق الآن - يمكنك إرسال طلبك وسيتم تأكيده والتواصل معك عند الافتتاح',
                'Restaurant is closed now — you can submit your order and it will be confirmed when we open.'
              )}
            </span>
          </div>
        </div>
      )}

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
            className="rounded-xl border border-[#D4A43A] bg-[#0D0C0B] px-4 py-2 text-xs font-extrabold text-[#D4A43A]"
          >
            {t(
              'ربط بحساب جوجل (اختياري)',
              'Link Google Account (Optional)'
            )}
          </button>
        )}
      </div>

      {savedCustomerProfile?.name && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1B6B3A]/30 bg-[#1B6B3A]/10 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-[#1B6B3A]">
            <UserCheck className="h-4.5 w-4.5 shrink-0" />
            <span>
              {t(
                `أهلا بيك تاني يا ${savedCustomerProfile.name}، بياناتك محفوظة`,
                `Welcome back ${savedCustomerProfile.name}, your details are auto-filled`
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={openEditProfileModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-1.5 text-xs font-extrabold text-[#D4A43A]"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>{t('تعديل بياناتي', 'Edit My Details')}</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left/Main Column */}
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Cart Line Items */}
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
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-extrabold text-[#12100E]">
                          {lang === 'en' ? line.nameEn || line.name : line.name}
                        </h3>
                        {line.bogoOffer && (
                          <span className="rounded bg-[#9E1C22] px-1.5 py-0.5 text-[10px] font-black text-white">
                            +{line.qty} 1+1
                          </span>
                        )}
                      </div>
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

          {/* 2. Customer Info, Branch, Delivery Zone & Written Address */}
          <section className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black text-[#12100E]">
                {t('بيانات العميل ومنطقة التوصيل', 'Customer Details & Delivery Zone')}
              </h2>
              <button
                type="button"
                onClick={openEditProfileModal}
                className="inline-flex items-center gap-1 rounded-lg border border-[#12100E]/15 bg-[#FAF6EE] px-3 py-1.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
              >
                <Edit3 className="h-3.5 w-3.5 text-[#9C6F14]" />
                <span>{t('تعديل بياناتي', 'Edit My Details')}</span>
              </button>
            </div>

            {/* Delivery vs Pickup Toggle */}
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-1.5">
              <button
                type="button"
                onClick={() => setOrderType('delivery')}
                className={`rounded-lg py-2.5 text-xs font-black transition ${
                  !isPickup
                    ? 'bg-[#0D0C0B] text-[#D4A43A] shadow-sm'
                    : 'text-[#12100E]/70 hover:text-[#12100E]'
                }`}
              >
                {t('دليفري (توصيل للمنزل)', 'Delivery')}
              </button>
              <button
                type="button"
                onClick={() => setOrderType('pickup')}
                className={`rounded-lg py-2.5 text-xs font-black transition ${
                  isPickup
                    ? 'bg-[#0D0C0B] text-[#D4A43A] shadow-sm'
                    : 'text-[#12100E]/70 hover:text-[#12100E]'
                }`}
              >
                {t('استلام من المطعم', 'Pickup from Restaurant')}
              </button>
            </div>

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
                  onChange={(e) => handlePhoneInputChange(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="gb-input text-left font-mono-num"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('رقم الواتساب (للمتابعة)', 'WhatsApp Number')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="gb-input text-left font-mono-num"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('رقم موبايل إضافي (اختياري)', 'Secondary Mobile (Optional)')}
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
                  {t('رقم أرضي (اختياري)', 'Landline Number (Optional)')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={landline}
                  onChange={(e) => setLandline(e.target.value)}
                  placeholder="02XXXXXXXX"
                  className="gb-input text-left font-mono-num"
                />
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
                      {lang === 'en' ? `${b.nameEn || b.name}` : b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedBranch?.branch_maps_link && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#12100E]/8 bg-[#FAF6EE] px-3 py-2 text-xs">
                <span className="font-semibold text-[#12100E]/75">
                  {lang === 'en'
                    ? selectedBranch.addressEn || selectedBranch.address
                    : selectedBranch.address}
                </span>
                <a
                  href={selectedBranch.branch_maps_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-extrabold text-[#9C6F14] hover:underline"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#D4A43A]" />
                  <span>{t('عرض على الخريطة', 'View on Map')}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            {isPickup ? (
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('موعد الاستلام المفضل (اختياري)', 'Preferred Pickup Time (Optional)')}
                </label>
                <input
                  type="text"
                  value={pickupTime}
                  onChange={(e) => setPickupTime(e.target.value)}
                  placeholder={t('مثال: خلال 20 دقيقة أو 8:30 مساءً', 'e.g., In 20 mins or 8:30 PM')}
                  className="gb-input"
                />
              </div>
            ) : (
              <>
                {/* Delivery Zone Selector */}
                {deliveryZones.length > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-extrabold text-[#12100E]">
                      {t('منطقة التوصيل', 'Delivery Zone')} <span className="text-[#9E1C22]">*</span>
                    </label>
                    <select
                      value={deliveryZoneId}
                      onChange={(e) => setDeliveryZoneId(e.target.value)}
                      className="gb-input"
                    >
                      {activeZones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {lang === 'en' ? z.nameEn || z.name : z.name} —{' '}
                          {t(
                            `التوصيل ${z.deliveryFee} ج · ${z.deliveryTime}`,
                            `Fee ${z.deliveryFee} EGP · ${z.deliveryTimeEn || z.deliveryTime}`
                          )}
                        </option>
                      ))}
                      <option value="outside">
                        {t('منطقة أخرى خارج نطاق التوصيل', 'Other Area (Outside Coverage)')}
                      </option>
                    </select>

                    {isOutsideZone && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/10 px-3 py-2.5 text-xs font-extrabold text-[#9E1C22]">
                        <span>
                          {t(
                            'خارج نطاق التوصيل - يمكنك الاستلام من المطعم',
                            'Outside delivery coverage - you can pick up from the restaurant'
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => setOrderType('pickup')}
                          className="rounded-lg bg-[#0D0C0B] px-3 py-1.5 text-[11px] font-black text-[#D4A43A]"
                        >
                          {t('التحويل للاستلام من المطعم', 'Switch to Pickup')}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-extrabold text-[#12100E]">
                    {t('العنوان التفصيلي مكتوباً', 'Full Written Address')}{' '}
                    <span className="text-[#9E1C22]">*</span> {t('(إلزامي)', '(Required)')}
                  </label>
                  <textarea
                    rows={2}
                    required={!isPickup}
                    value={writtenAddress}
                    onChange={(e) => setWrittenAddress(e.target.value)}
                    placeholder={t(
                      'اكتب الشارع، رقم العمارة، الدور، الشقة، وأقرب علامة مميزة',
                      'Street, building number, floor, apartment, and nearest landmark'
                    )}
                    className="gb-input resize-none"
                  />
                </div>
              </>
            )}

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

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#D4A43A]/35 bg-[#FAF6EE] px-4 py-3 text-xs">
              <span className="font-extrabold text-[#12100E]">
                {t('احفظ بياناتي للمرة الجاية', 'Save my details for next order')}
              </span>
              <input
                type="checkbox"
                checked={saveCustomerPref}
                onChange={(e) => setSaveCustomerPref(e.target.checked)}
                className="h-4 w-4 accent-[#0D0C0B]"
              />
            </label>
          </section>

          {/* 3. Always-Visible Interactive OpenStreetMap Pin (hidden for pickup) */}
          {!isPickup && (
            <section className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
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

              <DeliveryMap
                lat={deliveryLat}
                lng={deliveryLng}
                branchLat={selectedBranch?.branch_lat}
                branchLng={selectedBranch?.branch_lng}
                branchName={
                  lang === 'en'
                    ? selectedBranch?.nameEn || selectedBranch?.name
                    : selectedBranch?.name
                }
                onEtaCalculated={(eta) => setDeliveryEta(eta)}
                onChangeLocation={(lat, lng) => {
                  setDeliveryLat(lat);
                  setDeliveryLng(lng);
                }}
                onClearLocation={() => {
                  setDeliveryLat(undefined);
                  setDeliveryLng(undefined);
                  setDeliveryEta('');
                }}
              />
            </section>
          )}

          {/* 4. Dynamic Payment Method Selection */}
          <section className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <h2 className="text-base font-black text-[#12100E]">
              {t('طريقة الدفع', 'Payment Method')}
            </h2>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {enabledPaymentMethods.map((methodId) => {
                const selected = paymentMethod === methodId;
                const title =
                  methodId === 'cash'
                    ? t('كاش عند الاستلام', 'Cash on Delivery')
                    : methodId === 'vodafone_cash'
                    ? t('فودافون كاش', 'Vodafone Cash')
                    : methodId === 'instapay'
                    ? t('إنستا باي (InstaPay)', 'InstaPay')
                    : t('فيزا / بطاقة بنكية أونلاين', 'Visa / Online Card');
                const sub =
                  methodId === 'cash'
                    ? t('ادفع نقداً للمندوب عند الاستلام', 'Pay cash to courier upon delivery')
                    : methodId === 'vodafone_cash'
                    ? `${t('حول على', 'Wallet')} ${vfCashNumber}`
                    : methodId === 'instapay'
                    ? `${t('حول على', 'Account')} ${instaPayNumber}`
                    : t('دفع آمن عبر البوابة', 'Secure online gateway');

                return (
                  <label
                    key={methodId}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                      selected
                        ? 'border-[#D4A43A] bg-[#D4A43A]/12'
                        : 'border-[#12100E]/12 bg-[#FAF6EE] hover:border-[#D4A43A]/60'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={methodId}
                      checked={selected}
                      onChange={() => setPaymentMethod(methodId)}
                      className="mt-1 accent-[#0D0C0B]"
                    />
                    <div>
                      <p className="text-sm font-extrabold text-[#12100E]">{title}</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#12100E]/65">{sub}</p>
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
                      {paymentMethod === 'vodafone_cash' ? vfCashNumber : instaPayNumber}
                    </p>
                    <p className="mt-0.5 text-xs text-[#D4A43A]">
                      {t('حول على الرقم ده وابعت صورة التحويل', 'Transfer to this number and attach screenshot')} ·{' '}
                      <strong className="font-mono-num">{formatEgp(totals.total, lang)}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        paymentMethod === 'vodafone_cash' ? vfCashNumber : instaPayNumber,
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
                      'صورة إيصال التحويل / لقطة شاشة (اختياري)',
                      'Transfer Receipt Screenshot (Optional)'
                    )}
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#12100E]/25 bg-[#FFFDF9] px-4 py-3 text-xs font-bold text-[#12100E]/80 transition hover:border-[#D4A43A]">
                    <Upload className="h-4 w-4 text-[#9C6F14]" />
                    <span>
                      {receiptFileName || t('اضغط لرفع صورة التحويل', 'Upload Transfer Screenshot')}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleReceiptChange}
                      className="hidden"
                    />
                  </label>
                  {receiptError && <p className="mt-1.5 text-xs font-bold text-[#9E1C22]">{receiptError}</p>}
                  {paymentReceiptDataUrl && (
                    <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-[#12100E]/10 bg-[#FFFDF9] p-2">
                      <img
                        src={paymentReceiptDataUrl}
                        alt="Receipt preview"
                        className="h-14 w-14 rounded-lg object-cover"
                      />
                      <div className="flex-1 text-xs">
                        <p className="font-bold text-[#12100E]">
                          {t('تم إرفاق صورة التحويل', 'Receipt attached')}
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
                      {activeOnlineGateways.length > 0
                        ? t(
                            `بوابات الدفع المفعّلة: ${activeOnlineGateways.map((g) => g.label).join(' / ')}`,
                            `Active Gateways: ${activeOnlineGateways.map((g) => g.label).join(' / ')}`
                          )
                        : t(
                            'بوابة الدفع الإلكتروني بالبطاقة (Paymob / Fawry)',
                            'Online Card Payment Gateway (Paymob / Fawry)'
                          )}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#12100E]/70">
                      {t(
                        'حفاظاً على أمان بياناتك، لا يتم إدخال أو تخزين أرقام البطاقة أو CVV داخل الموقع.',
                        'For security, card numbers and CVV are never entered or stored in this app.'
                      )}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(activeOnlineGateways.length > 0
                        ? activeOnlineGateways
                        : [
                            { id: 'paymob' as const, label: 'Paymob (باي موب)', test: true },
                            { id: 'fawry' as const, label: 'Fawry (فوري)', test: true },
                          ]
                      ).map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setSelectedOnlineGateway(g.id)}
                          className={`rounded-lg border px-3 py-1.5 text-[11px] font-black transition ${
                            selectedOnlineGateway === g.id
                              ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]'
                              : 'border-[#D4A43A]/40 bg-white text-[#12100E]'
                          }`}
                        >
                          {g.label} {g.test ? `(${t('تجريبي', 'Test')})` : `(${t('مباشر', 'Live')})`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#12100E]/10 pt-3">
                  <span className="text-xs font-bold text-[#12100E]/65">
                    {t('معاينة بوابة الدفع', 'Gateway Preview')}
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
                        ? t('جاري محاكاة الدفع...', 'Simulating...')
                        : t('اختبار الدفع بالبطاقة', 'Test Card Gateway')}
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

        {/* Right Column: Loyalty Card + Coupon + Order Summary */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-5">
          {/* Loyalty Card Box */}
          <div className="rounded-2xl border border-[#D4A43A]/40 bg-[#0D0C0B] p-5 text-[#FAF6EE]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#D4A43A]" />
                <h2 className="text-sm font-extrabold text-[#D4A43A]">
                  {t('كارت الولاء — Loyalty Card', 'Loyalty Card')}
                </h2>
              </div>
              {hasLoyaltyTarget && (
                <span className="font-mono-num text-xs font-black text-[#D4A43A]">
                  {loyaltyCard.is_reward_unlocked
                    ? `${totalNeeded}/${totalNeeded} 🎁`
                    : `${Math.min(totalNeeded, loyaltyCard.stamps_count)}/${totalNeeded}`}
                </span>
              )}
            </div>

            {!loyaltySettings.is_active || !hasLoyaltyTarget ? (
              <p className="mt-2.5 text-xs text-[#FAF6EE]/65">
                {!loyaltySettings.is_active
                  ? t('برنامج كارت الولاء متوقف مؤقتاً من الإدارة.', 'Loyalty Card is paused.')
                  : t('لم يتم تحديد عدد طلبات المكافأة بعد.', 'Loyalty reward target is not configured yet.')}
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
                        `(${totals.reward.freeItemEn}) will be added free automatically`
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

          {/* Promo Coupon Box */}
          <div className="space-y-2.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#12100E]">
              <Tag className="h-4 w-4 text-[#9C6F14]" />
              <span>{t('كود خصم (اختياري)', 'Promo Coupon Code (Optional)')}</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="AHMED10"
                className="gb-input min-w-0 flex-1 text-left font-mono-num uppercase"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="shrink-0 rounded-xl bg-[#0D0C0B] px-4 py-2 text-xs font-extrabold text-[#D4A43A]"
              >
                {t('تطبيق', 'Apply')}
              </button>
            </div>
            {couponError && <p className="text-xs font-bold text-[#9E1C22]">{couponError}</p>}
            {couponEvaluation?.valid && (
              <div className="flex items-center justify-between text-xs font-bold text-[#1B6B3A]">
                <span>
                  {t(
                    `تم تطبيق كود الخصم: ${couponEvaluation.code} - وفرت ${totals.couponDiscount} ج`,
                    `Discount code applied: ${couponEvaluation.code} - Saved ${totals.couponDiscount} EGP`
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCouponCode('');
                    setCouponInput('');
                  }}
                  className="text-[#9E1C22] hover:underline"
                >
                  {t('إزالة', 'Remove')}
                </button>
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
                <span className="text-[#12100E]/70">
                  {t('رسوم التوصيل', 'Delivery Fee')}
                  {selectedZone ? ` (${selectedZone.deliveryTime})` : ''}
                </span>
                <span className="font-mono-num text-xs font-bold text-[#12100E]/75">
                  {formatEgp(totals.deliveryFee, lang)}
                </span>
              </div>
              {totals.couponDiscount > 0 && (
                <div className="flex items-center justify-between text-[#1B6B3A]">
                  <span className="font-bold">
                    {t('خصم الكوبون', 'Coupon Discount')} ({totals.couponCode})
                  </span>
                  <span className="font-mono-num font-extrabold">
                    - {formatEgp(totals.couponDiscount, lang)}
                  </span>
                </div>
              )}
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
              disabled={
                (!isPickup && (!hasMapLocation || isOutsideZone)) ||
                Boolean(submitPhase)
              }
              className="w-full rounded-xl bg-[#0D0C0B] py-3.5 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitPhase
                ? submitPhase
                : t('تأكيد الطلب (Confirm Order)', 'Confirm Order')}
            </button>

            {!isPickup && !hasMapLocation && (
              <p className="text-center text-xs font-bold text-[#DC2626]">
                {t(
                  'من فضلك حدد موقعك على الخريطة عشان الدليفري يوصلك بسرعة',
                  'Please pin your location on the map so delivery reaches you fast'
                )}
              </p>
            )}

            {(isPickup || (hasMapLocation && !isOutsideZone)) && (
              <a
                href={getWhatsAppUrl(
                  buildWhatsAppOrderMessage({
                    name: customerName || currentUser?.name || '',
                    phoneVal: phone,
                    extraPhone: additionalPhone,
                    whatsappVal: whatsappNumber,
                    landlineVal: landline,
                    ordType: orderType,
                    pickTime: pickupTime,
                    etaVal: deliveryEta,
                    branch:
                      lang === 'en'
                        ? selectedBranch?.nameEn || selectedBranch?.name || ''
                        : selectedBranch?.name || '',
                    zoneName: selectedZone?.name,
                    address: isPickup
                      ? writtenAddress || t('استلام من المطعم', 'Pickup')
                      : writtenAddress,
                    itemsList: cart,
                    subtotalAmount: totals.subtotal,
                    deliveryFeeAmount: totals.deliveryFee,
                    couponCodeVal: totals.couponCode,
                    couponDiscountAmount: totals.couponDiscount,
                    loyaltyDiscountAmount: totals.loyaltyDiscount,
                    loyaltyRewardLabel: totals.reward.applied
                      ? lang === 'en'
                        ? totals.reward.labelEn
                        : totals.reward.labelAr
                      : undefined,
                    totalAmount: totals.total,
                    payMethod: paymentMethod,
                    mapLink: isPickup ? undefined : googleMapsLink,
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
              href={`tel:${hotline}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] py-2.5 text-xs font-extrabold text-[#12100E] hover:border-[#D4A43A]"
            >
              <Phone className="h-3.5 w-3.5 text-[#9C6F14]" />
              <span>
                {t(`أو اطلب تليفونياً على ${hotline}`, `Or call hotline ${hotline}`)}
              </span>
            </a>
          </div>
        </aside>
      </div>

      {/* Edit My Data Modal */}
      {editModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setEditModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#12100E]/10 pb-3">
              <h3 className="text-base font-black text-[#12100E]">
                {t('تعديل بياناتي المحفوظة', 'Edit Saved Details')}
              </h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="rounded-lg p-1.5 text-[#12100E]/60 hover:bg-[#FAF6EE]"
                aria-label={t('إغلاق', 'Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                    {t('الاسم بالكامل', 'Full Name')}
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="gb-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                    {t('رقم الموبايل', 'Phone')}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="gb-input text-left font-mono-num"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                    {t('رقم إضافي', 'Secondary Phone')}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={editAdditionalPhone}
                    onChange={(e) => setEditAdditionalPhone(e.target.value)}
                    className="gb-input text-left font-mono-num"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                    {t('رقم أرضي (اختياري)', 'Landline (Optional)')}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={editLandline}
                    onChange={(e) => setEditLandline(e.target.value)}
                    placeholder="02XXXXXXXX"
                    className="gb-input text-left font-mono-num"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                    {t('الفرع المفضل', 'Preferred Branch')}
                  </label>
                  <select
                    value={editBranchId}
                    onChange={(e) => setEditBranchId(e.target.value)}
                    className="gb-input"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {lang === 'en' ? b.nameEn || b.name : b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('العنوان التفصيلي', 'Written Address')}
                </label>
                <textarea
                  rows={2}
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="gb-input resize-none"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-bold text-[#12100E]/80">
                  {t('الموقع على الخريطة', 'Saved Map Pin')}
                </p>
                <DeliveryMap
                  lat={editLat}
                  lng={editLng}
                  onChangeLocation={(la, ln) => {
                    setEditLat(la);
                    setEditLng(ln);
                  }}
                  onClearLocation={() => {
                    setEditLat(undefined);
                    setEditLng(undefined);
                  }}
                />
              </div>

              {editMsg && <p className="text-xs font-bold text-[#9E1C22]">{editMsg}</p>}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleSaveEditedProfile}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A]"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{t('حفظ وتحديث البيانات', 'Save & Apply')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-4 py-2.5 text-xs font-extrabold text-[#12100E]"
                >
                  {t('إلغاء', 'Cancel')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
