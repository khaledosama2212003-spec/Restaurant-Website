import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  Upload,
  Users,
} from 'lucide-react';
import DeliveryMap from '../components/DeliveryMap';
import { BRAND, formatEgp, getWhatsAppUrl } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { TableReservation } from '../types';
import { uploadProofImageToR2 } from '../utils/apiAuth';

export default function TableBookingPage() {
  const {
    currentUser,
    savedCustomerProfile,
    branches,
    tables,
    reservations,
    restaurantSettings,
    createTableReservation,
  } = useStore();
  const { lang, t } = useLanguage();

  const today = new Date().toISOString().slice(0, 10);
  const [branchId, setBranchId] = useState(branches[0]?.id || 'downtown');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('19:00');
  const [partySize, setPartySize] = useState<string>('');
  const [tableCount, setTableCount] = useState<string>('1');
  const [selectedTableId, setSelectedTableId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [extraPhone, setExtraPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [lat, setLat] = useState<number | undefined>(undefined);
  const [lng, setLng] = useState<number | undefined>(undefined);

  const [depositMethod, setDepositMethod] = useState<'vodafone_cash' | 'instapay' | 'visa'>(
    'vodafone_cash'
  );
  const [depositSenderPhone, setDepositSenderPhone] = useState('');
  const [depositSenderName, setDepositSenderName] = useState('');
  const [depositProofUrl, setDepositProofUrl] = useState('');
  const [depositProofUploading, setDepositProofUploading] = useState(false);
  const [depositRef, setDepositRef] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmedReservation, setConfirmedReservation] = useState<TableReservation | null>(null);

  useEffect(() => {
    const srcName = savedCustomerProfile?.name || currentUser?.name || '';
    const srcPhone = savedCustomerProfile?.phone || currentUser?.phone || '';
    const srcExtra = savedCustomerProfile?.additionalPhone || currentUser?.additionalPhone || '';
    const srcWa = savedCustomerProfile?.whatsappNumber || currentUser?.whatsappNumber || '';
    if (srcName) setCustomerName((p) => p || srcName);
    if (srcPhone) setCustomerPhone((p) => p || srcPhone);
    if (srcExtra) setExtraPhone((p) => p || srcExtra);
    if (srcWa) setWhatsappNumber((p) => p || srcWa);
  }, [currentUser, savedCustomerProfile]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === branchId) || branches[0],
    [branches, branchId]
  );

  const maxTablesLimit = Math.max(1, Math.min(1000, restaurantSettings.availableTablesToShow || 10));

  const branchTables = useMemo(
    () =>
      tables
        .filter((tb) => tb.branchId === branchId)
        .sort((a, b) => a.tableNumber - b.tableNumber)
        .slice(0, maxTablesLimit),
    [tables, branchId, maxTablesLimit]
  );

  const bookedTableIds = useMemo(() => {
    const set = new Set<string>();
    for (const tb of branchTables) {
      if (tb.status !== 'available') {
        set.add(tb.id);
      }
    }
    for (const r of reservations) {
      if (
        r.branchId === branchId &&
        r.status !== 'cancelled' &&
        r.date === date &&
        r.time === time
      ) {
        set.add(r.tableId);
      }
    }
    return set;
  }, [branchTables, reservations, branchId, date, time]);

  const availableBranchTables = useMemo(
    () => branchTables.filter((tb) => !bookedTableIds.has(tb.id)),
    [branchTables, bookedTableIds]
  );

  useEffect(() => {
    if (!availableBranchTables.some((tb) => tb.id === selectedTableId)) {
      setSelectedTableId(availableBranchTables[0]?.id || branchTables[0]?.id || '');
    }
  }, [availableBranchTables, branchTables, selectedTableId]);

  const handleCopy = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setDepositProofUploading(true);
    const res = await uploadProofImageToR2(file);
    setDepositProofUploading(false);
    if (!res.ok) {
      setError(res.error || t('تعذر رفع صورة التحويل.', 'Failed to upload deposit proof.'));
      return;
    }
    if (!res.url) {
      setError(t('تعذر رفع صورة التحويل.', 'Failed to upload deposit proof.'));
      return;
    }
    setDepositProofUrl(res.url);
  };

  const buildBookingWhatsAppText = (res: TableReservation) => {
    const bName =
      lang === 'en'
        ? branches.find((b) => b.id === res.branchId)?.nameEn || res.branchName
        : res.branchName;
    if (lang === 'en') {
      return `New Table Reservation (${res.code}): ${res.customerName}, Phone: ${res.customerPhone}, Branch: ${bName}, Table #${res.tableNumber}, Tables: ${res.tableCount || 1}, Guests: ${res.partySize}, Date: ${res.date}, Time: ${res.time}`;
    }
    return `حجز طاولة جديد (${res.code}): ${res.customerName}، الهاتف: ${res.customerPhone}، ${bName}، طاولة رقم ${res.tableNumber}، عدد الطاولات: ${res.tableCount || 1}، عدد الأفراد: ${res.partySize}، التاريخ: ${res.date}، الوقت: ${res.time}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedParty = Math.max(1, Math.min(1000, Math.round(Number(partySize) || 1)));
    const parsedTables = Math.max(1, Math.min(1000, Math.round(Number(tableCount) || 1)));

    if (!selectedTableId && branchTables.length > 0 && availableBranchTables.length === 0) {
      setError(
        t(
          'لا توجد طاولات متاحة في هذا الموعد، اختر موعداً أو فرعاً آخر.',
          'No tables available for this slot. Please try another time or branch.'
        )
      );
      return;
    }

    const res = createTableReservation({
      customerName,
      customerPhone,
      extraPhone: extraPhone.trim() || undefined,
      whatsappNumber: whatsappNumber.trim() || undefined,
      branchId,
      tableId: selectedTableId || `tbl_${branchId}_1`,
      tableCount: parsedTables,
      date,
      time,
      partySize: parsedParty,
      lat,
      lng,
      depositPaymentMethod: restaurantSettings.requireTableDeposit ? depositMethod : undefined,
      depositSenderPhone: restaurantSettings.requireTableDeposit ? depositSenderPhone : undefined,
      depositSenderName: restaurantSettings.requireTableDeposit ? depositSenderName : undefined,
      depositProofUrl: restaurantSettings.requireTableDeposit ? depositProofUrl : undefined,
      depositRef: restaurantSettings.requireTableDeposit ? depositRef : undefined,
      notes,
    });
    if (!res.ok) {
      setError('error' in res ? res.error : t('تعذر تأكيد الحجز.', 'Reservation failed.'));
      return;
    }
    setConfirmedReservation(res.reservation);
  };

  if (confirmedReservation) {
    const isPendingDeposit = confirmedReservation.status === 'awaiting_deposit';
    return (
      <div className="mx-auto max-w-xl py-8">
        <div className="rounded-3xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-6 text-center shadow-lg sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#0D0C0B] text-[#D4A43A]">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <p className="mt-4 text-xs font-extrabold text-[#9C6F14]">
            {isPendingDeposit
              ? t('بانتظار تأكيد العربون', 'Awaiting Deposit Confirmation')
              : t('تم الحجز بنجاح', 'Table Reserved Successfully')}
          </p>
          <h1 className="mt-1 text-2xl font-black text-[#12100E]">
            {isPendingDeposit
              ? t(
                  `طلب حجز طاولة رقم ${confirmedReservation.tableNumber} (${confirmedReservation.code})`,
                  `Reservation Request — Table #${confirmedReservation.tableNumber} (${confirmedReservation.code})`
                )
              : t(
                  `حجزك اتأكد - طاولة رقم ${confirmedReservation.tableNumber}`,
                  `Your Table is Confirmed — Table #${confirmedReservation.tableNumber}`
                )}
          </h1>

          <div
            className={`mt-5 space-y-2 rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 text-xs ${
              lang === 'en' ? 'text-left' : 'text-right'
            }`}
          >
            <div className="flex justify-between">
              <span className="text-[#12100E]/60">{t('الفرع:', 'Branch:')}</span>
              <strong>{confirmedReservation.branchName}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#12100E]/60">{t('التاريخ والوقت:', 'Date & Time:')}</span>
              <strong className="font-mono-num">
                {confirmedReservation.date} · {confirmedReservation.time}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#12100E]/60">{t('عدد الأفراد:', 'Party Size:')}</span>
              <strong className="font-mono-num">{confirmedReservation.partySize}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#12100E]/60">{t('عدد الطاولات:', 'Tables:')}</span>
              <strong className="font-mono-num">{confirmedReservation.tableCount || 1}</strong>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <a
              href={getWhatsAppUrl(
                buildBookingWhatsAppText(confirmedReservation),
                restaurantSettings.whatsappNumber
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0D0C0B] py-3 text-xs font-extrabold text-[#D4A43A] hover:bg-[#1E1A16]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{t('إرسال تفاصيل الحجز على واتساب', 'Send Booking on WhatsApp')}</span>
            </a>
            <button
              type="button"
              onClick={() => setConfirmedReservation(null)}
              className="rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-5 py-3 text-xs font-extrabold text-[#12100E]"
            >
              {t('حجز جديد', 'New Booking')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <div>
        <p className="flex items-center gap-1.5 text-xs font-bold text-[#9C6F14]">
          <CalendarClock className="h-4 w-4" />
          <span>{t('حجوزات الصالة والعائلات والمجموعات', 'Dine-in & Group Reservations')}</span>
        </p>
        <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">
          {t('حجز طاولة — Book a Table', 'Book a Table')}
        </h1>
        <p className="mt-1 text-sm text-[#12100E]/65">
          {t(
            'اكتب عدد الأفراد وعدد الطاولات المطلوبة بحرية كاملة، واختر الفرع والتاريخ.',
            'Type any party size and table count freely, then choose branch, date, and time.'
          )}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('الفرع', 'Branch')} *
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="gb-input"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {lang === 'en' ? b.nameEn || b.name : b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('عدد الأفراد', 'Number of Guests')} *
              </label>
              <div className="relative">
                <Users className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9C6F14]" />
                <input
                  type="number"
                  min={1}
                  max={1000}
                  required
                  value={partySize}
                  onChange={(e) => setPartySize(e.target.value)}
                  placeholder={t('اكتب أي عدد', 'Type any number')}
                  className="gb-input font-mono-num"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('عدد الطاولات', 'Number of Tables')} *
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                required
                value={tableCount}
                onChange={(e) => setTableCount(e.target.value)}
                placeholder="1"
                className="gb-input font-mono-num"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('تاريخ الحجز', 'Reservation Date')} *
              </label>
              <input
                type="date"
                min={today}
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('وقت الحجز', 'Reservation Time')} *
              </label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('الاسم بالكامل', 'Full Name')} *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={t('اسم صاحب الحجز', 'Reservation name')}
                className="gb-input"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('رقم الهاتف', 'Phone Number')} *
              </label>
              <input
                type="tel"
                dir="ltr"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="gb-input text-left font-mono-num"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('رقم إضافي آخر (اختياري)', 'Additional Phone (Optional)')}
              </label>
              <input
                type="tel"
                dir="ltr"
                value={extraPhone}
                onChange={(e) => setExtraPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="gb-input text-left font-mono-num"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('رقم الواتساب (اختياري)', 'WhatsApp Number (Optional)')}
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
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
              {t('الملاحظات (اختياري)', 'Notes (Optional)')}
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t(
                'مثال: كرسي أطفال، مناسبة عائلية، طاولة هادئة...',
                'e.g., Baby chair, family celebration, quiet corner...'
              )}
              className="gb-input resize-none"
            />
          </div>

          {/* Available & Booked Tables Grid (NO "seats" text) */}
          <div className="space-y-2.5 border-t border-[#12100E]/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-[#12100E]">
                {t('اختر الطاولة المفضلة:', 'Select Preferred Table:')}
              </h2>
              <span className="font-mono-num text-xs font-bold text-[#9C6F14]">
                {t(
                  `الطاولات المتاحة: ${availableBranchTables.length}`,
                  `Available: ${availableBranchTables.length}`
                )}
              </span>
            </div>

            {branchTables.length > 0 && (
              <div className="grid max-h-[420px] grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-5">
                {branchTables.map((tb) => {
                  const isBooked = bookedTableIds.has(tb.id);
                  const selected = !isBooked && tb.id === selectedTableId;

                  if (isBooked) {
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        disabled
                        aria-disabled="true"
                        className="cursor-not-allowed rounded-xl border border-[#9E1C22]/25 bg-[#12100E]/8 p-2.5 text-center opacity-55"
                      >
                        <p className="font-mono-num text-xs font-black text-[#12100E]/60">
                          {t(`طاولة ${tb.tableNumber}`, `Table ${tb.tableNumber}`)}
                        </p>
                        <p className="mt-1 text-[10px] font-extrabold text-[#9E1C22]">
                          {t('محجوزة', 'Booked')}
                        </p>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => setSelectedTableId(tb.id)}
                      className={`flex flex-col items-center justify-between gap-1 rounded-xl border p-2.5 text-center transition ${
                        selected
                          ? 'border-[#D4A43A] bg-[#0D0C0B] text-[#D4A43A]'
                          : 'border-[#12100E]/15 bg-[#FAF6EE] text-[#12100E] hover:border-[#D4A43A]'
                      }`}
                    >
                      <p className="font-mono-num text-xs font-black">
                        {t(`طاولة ${tb.tableNumber}`, `Table ${tb.tableNumber}`)}
                      </p>
                      <p className="text-[10px] font-bold">{t('متاحة', 'Available')}</p>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-black ${
                          selected
                            ? 'bg-[#D4A43A] text-[#0D0C0B]'
                            : 'bg-[#0D0C0B] text-[#D4A43A]'
                        }`}
                      >
                        {selected ? t('محددة', 'Selected') : t('حجز', 'Book')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Map showing Branch Location & Customer Pin (#6) */}
          <div className="space-y-2 border-t border-[#12100E]/10 pt-4">
            <h2 className="text-sm font-black text-[#12100E]">
              {t('موقع الفرع وتحديد موقعك على الخريطة (اختياري)', 'Branch & Location Map (Optional)')}
            </h2>
            <DeliveryMap
              lat={lat}
              lng={lng}
              branchLat={selectedBranch?.branch_lat}
              branchLng={selectedBranch?.branch_lng}
              branchName={lang === 'en' ? selectedBranch?.nameEn || selectedBranch?.name : selectedBranch?.name}
              onChangeLocation={(la, ln) => {
                setLat(la);
                setLng(ln);
              }}
              onClearLocation={() => {
                setLat(undefined);
                setLng(undefined);
              }}
            />
          </div>
        </div>

        {/* Right Summary & Deposit Card */}
        <aside className="space-y-4 lg:col-span-5">
          {restaurantSettings.requireTableDeposit && (
            <div className="space-y-3 rounded-3xl border border-[#D4A43A]/45 bg-[#0D0C0B] p-5 text-[#FAF6EE]">
              <p className="text-sm font-black text-[#D4A43A]">
                {restaurantSettings.depositCustomMessage?.trim() ||
                  t(
                    `ادفع عربون ${restaurantSettings.tableDepositAmount} ج لتأكيد الحجز`,
                    `Pay a ${formatEgp(restaurantSettings.tableDepositAmount, 'en')} deposit to confirm booking`
                  )}
              </p>

              <div className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#171513] p-3">
                  <div>
                    <p className="text-[#D4A43A]">{t('فودافون كاش', 'Vodafone Cash')}</p>
                    <p className="font-mono-num font-black">
                      {restaurantSettings.vodafoneCashNumber || BRAND.vodafoneCashNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        restaurantSettings.vodafoneCashNumber || BRAND.vodafoneCashNumber,
                        'vf'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#D4A43A] px-2.5 py-1 text-[11px] font-extrabold text-[#0D0C0B]"
                  >
                    {copiedKey === 'vf' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'vf' ? t('تم النسخ', 'Copied') : t('نسخ', 'Copy')}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#171513] p-3">
                  <div>
                    <p className="text-[#D4A43A]">{t('إنستا باي', 'InstaPay')}</p>
                    <p className="font-mono-num font-black">
                      {restaurantSettings.instaPayNumber || BRAND.instaPayNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        restaurantSettings.instaPayNumber || BRAND.instaPayNumber,
                        'ipn'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#D4A43A] px-2.5 py-1 text-[11px] font-extrabold text-[#0D0C0B]"
                  >
                    {copiedKey === 'ipn' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'ipn' ? t('تم النسخ', 'Copied') : t('نسخ', 'Copy')}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDepositMethod('vodafone_cash')}
                  className={`rounded-xl py-2 text-[11px] font-extrabold ${
                    depositMethod === 'vodafone_cash'
                      ? 'bg-[#D4A43A] text-[#0D0C0B]'
                      : 'border border-[#FAF6EE]/20 text-[#FAF6EE]'
                  }`}
                >
                  {t('فودافون كاش', 'Vodafone Cash')}
                </button>
                <button
                  type="button"
                  onClick={() => setDepositMethod('instapay')}
                  className={`rounded-xl py-2 text-[11px] font-extrabold ${
                    depositMethod === 'instapay'
                      ? 'bg-[#D4A43A] text-[#0D0C0B]'
                      : 'border border-[#FAF6EE]/20 text-[#FAF6EE]'
                  }`}
                >
                  {t('إنستا باي', 'InstaPay')}
                </button>
                <button
                  type="button"
                  onClick={() => setDepositMethod('visa')}
                  className={`rounded-xl py-2 text-[11px] font-extrabold ${
                    depositMethod === 'visa'
                      ? 'bg-[#D4A43A] text-[#0D0C0B]'
                      : 'border border-[#FAF6EE]/20 text-[#FAF6EE]'
                  }`}
                >
                  {t('فيزا', 'Visa')}
                </button>
              </div>

              <div className="space-y-2">
                <input
                  type="tel"
                  dir="ltr"
                  value={depositSenderPhone}
                  onChange={(e) => setDepositSenderPhone(e.target.value)}
                  placeholder={t('رقم الهاتف المحول منه', 'Sender phone number')}
                  className="w-full rounded-xl border border-[#FAF6EE]/20 bg-[#171513] px-3 py-2.5 text-left text-xs font-bold text-[#FAF6EE] placeholder:text-[#FAF6EE]/45 font-mono-num"
                />
                <input
                  type="text"
                  value={depositSenderName}
                  onChange={(e) => setDepositSenderName(e.target.value)}
                  placeholder={t('الاسم على التحويل', 'Sender name on transfer')}
                  className="w-full rounded-xl border border-[#FAF6EE]/20 bg-[#171513] px-3 py-2.5 text-xs font-bold text-[#FAF6EE] placeholder:text-[#FAF6EE]/45"
                />
                <input
                  type="text"
                  value={depositRef}
                  onChange={(e) => setDepositRef(e.target.value)}
                  placeholder={t('رقم العملية / المرجع (اختياري)', 'Reference ID (optional)')}
                  className="w-full rounded-xl border border-[#FAF6EE]/20 bg-[#171513] px-3 py-2.5 text-xs font-bold text-[#FAF6EE] placeholder:text-[#FAF6EE]/45"
                />

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D4A43A]/50 bg-[#171513] px-3 py-2.5 text-xs font-bold text-[#D4A43A] transition hover:bg-[#1E1A16]">
                  {depositProofUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  <span>
                    {depositProofUrl
                      ? t('تم رفع إثبات التحويل ✓', 'Transfer Proof Uploaded ✓')
                      : t('رفع صورة إثبات التحويل', 'Upload Deposit Proof Screenshot')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleProofUpload}
                    className="hidden"
                  />
                </label>

                {depositProofUrl && (
                  <img
                    src={depositProofUrl}
                    alt="Deposit proof"
                    className="h-24 w-full rounded-xl border border-[#FAF6EE]/15 object-cover"
                  />
                )}
              </div>
            </div>
          )}

          <div className="space-y-4 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
            <h2 className="text-base font-black text-[#12100E]">
              {t('تأكيد حجز الطاولة', 'Confirm Reservation')}
            </h2>
            {error && (
              <p className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/10 p-3 text-xs font-bold text-[#9E1C22]">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#0D0C0B] py-3.5 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
            >
              {t('تأكيد حجز الطاولة الآن', 'Confirm Table Reservation')}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
