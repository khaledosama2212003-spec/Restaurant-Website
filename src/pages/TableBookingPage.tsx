import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Check, CheckCircle2, Copy, MessageCircle, Users } from 'lucide-react';
import { BRAND, formatEgp, getWhatsAppUrl } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { TableReservation } from '../types';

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
  const [partySize, setPartySize] = useState(4);
  const [selectedTableId, setSelectedTableId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [depositMethod, setDepositMethod] = useState<'vodafone_cash' | 'instapay'>('vodafone_cash');
  const [depositRef, setDepositRef] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmedReservation, setConfirmedReservation] = useState<TableReservation | null>(null);

  useEffect(() => {
    const srcName = savedCustomerProfile?.name || currentUser?.name || '';
    const srcPhone = savedCustomerProfile?.phone || currentUser?.phone || '';
    if (srcName) setCustomerName((p) => p || srcName);
    if (srcPhone) setCustomerPhone((p) => p || srcPhone);
  }, [currentUser, savedCustomerProfile]);

  const branchTables = useMemo(
    () =>
      tables
        .filter((tb) => tb.branchId === branchId)
        .sort((a, b) => a.tableNumber - b.tableNumber),
    [tables, branchId]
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
      const bestMatch =
        availableBranchTables.find((tb) => tb.seats >= partySize) || availableBranchTables[0];
      setSelectedTableId(bestMatch?.id || '');
    }
  }, [availableBranchTables, selectedTableId, partySize]);

  const handleCopy = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const buildBookingWhatsAppText = (res: TableReservation) => {
    const bName =
      lang === 'en'
        ? branches.find((b) => b.id === res.branchId)?.nameEn || res.branchName
        : res.branchName;
    if (lang === 'en') {
      return `New Table Reservation: ${res.customerName}, Branch: ${bName}, Table #${res.tableNumber}, Date: ${res.date}, Time: ${res.time}, Guests: ${res.partySize}`;
    }
    return `حجز طاولة جديد: ${res.customerName}، ${bName}، طاولة رقم ${res.tableNumber}، التاريخ ${res.date}، الوقت ${res.time}، عدد الأفراد ${res.partySize}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedTableId || bookedTableIds.has(selectedTableId)) {
      setError(
        t(
          'يرجى اختيار طاولة متاحة (الطاولات المحجوزة غير متاحة للاختيار).',
          'Please select an available table.'
        )
      );
      return;
    }
    const res = createTableReservation({
      customerName,
      customerPhone,
      branchId,
      tableId: selectedTableId,
      date,
      time,
      partySize,
      depositPaymentMethod: restaurantSettings.requireTableDeposit ? depositMethod : undefined,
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
              <strong className="font-mono-num">
                {confirmedReservation.partySize} ({confirmedReservation.seats} {t('مقاعد', 'seats')})
              </strong>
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
          <span>{t('طاولات مجهزة للعائلات والأفراد', 'Dine-in Seating Reservations')}</span>
        </p>
        <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">
          {t('حجز طاولة — Book a Table', 'Book a Table')}
        </h1>
        <p className="mt-1 text-sm text-[#12100E]/65">
          {t(
            'اختر الفرع والتاريخ وعدد الأفراد، وتظهر لك الطاولات المتاحة فقط للحجز الفوري.',
            'Select branch, date, time, and party size — only currently available tables are displayed.'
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
                {t('عدد الأفراد', 'Party Size')} *
              </label>
              <div className="relative">
                <Users className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9C6F14]" />
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={partySize}
                  onChange={(e) => setPartySize(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                  className="gb-input font-mono-num"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('التاريخ', 'Date')} *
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
                {t('الوقت', 'Time')} *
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
                {t('رقم الموبايل', 'Mobile Number')} *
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
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
              {t('ملاحظات (اختياري)', 'Special Requests (Optional)')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('مثال: كرسي أطفال أو طاولة بعيدة عن التكييف', 'e.g., Baby chair or quiet corner')}
              className="gb-input"
            />
          </div>

          {/* Available & Booked Tables Grid (booked tables disabled; only available count shown) */}
          <div className="space-y-2.5 border-t border-[#12100E]/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-[#12100E]">
                {t('اختر طاولة من المتاح حالياً:', 'Select an Available Table:')}
              </h2>
              <span className="font-mono-num text-xs font-bold text-[#9C6F14]">
                {t(
                  `عدد الطاولات المتاحة: ${availableBranchTables.length}`,
                  `Available Tables: ${availableBranchTables.length}`
                )}
              </span>
            </div>

            {availableBranchTables.length === 0 && (
              <p className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/8 p-4 text-center text-xs font-bold text-[#9E1C22]">
                {t(
                  'لا توجد طاولات متاحة في هذا الفرع حالياً. جرّب فرعاً آخر أو اتصل بالخط الساخن.',
                  'No tables available at this branch currently. Try another branch.'
                )}
              </p>
            )}

            {branchTables.length > 0 && (
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                {branchTables.map((tb) => {
                  const isBooked = bookedTableIds.has(tb.id);
                  const selected = !isBooked && tb.id === selectedTableId;
                  const fitsParty = tb.seats >= partySize;

                  if (isBooked) {
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        disabled
                        aria-disabled="true"
                        className="cursor-not-allowed rounded-xl border border-[#9E1C22]/25 bg-[#12100E]/8 p-2.5 text-center opacity-55"
                      >
                        <p className="font-mono-num text-sm font-black text-[#12100E]/60">
                          #{tb.tableNumber}
                        </p>
                        <p className="text-[10px] font-extrabold text-[#9E1C22]">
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
                      className={`rounded-xl border p-2.5 text-center transition ${
                        selected
                          ? 'border-[#D4A43A] bg-[#0D0C0B] text-[#D4A43A]'
                          : fitsParty
                          ? 'border-[#12100E]/15 bg-[#FAF6EE] text-[#12100E] hover:border-[#D4A43A]'
                          : 'border-[#12100E]/10 bg-[#FAF6EE]/60 text-[#12100E]/60 hover:border-[#D4A43A]'
                      }`}
                    >
                      <p className="font-mono-num text-sm font-black">#{tb.tableNumber}</p>
                      <p className="text-[10px] font-bold">
                        {tb.seats} {t('أفراد', 'seats')}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Summary & Deposit Card */}
        <aside className="space-y-4 lg:col-span-5">
          {restaurantSettings.requireTableDeposit && (
            <div className="space-y-3 rounded-3xl border border-[#D4A43A]/45 bg-[#0D0C0B] p-5 text-[#FAF6EE]">
              <p className="text-sm font-black text-[#D4A43A]">
                {t(
                  `ادفع عربون ${restaurantSettings.tableDepositAmount} ج لتأكيد الحجز`,
                  `Pay a ${formatEgp(restaurantSettings.tableDepositAmount, 'en')} deposit to confirm booking`
                )}
              </p>
              <p className="text-xs leading-relaxed text-[#FAF6EE]/75">
                {t(
                  'حول مبلغ العربون على أحد الأرقام التالية وسيتم تأكيد حجزك فور مراجعته من الإدارة أو الكاشير:',
                  'Transfer the deposit to one of the numbers below; staff will confirm shortly:'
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

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDepositMethod('vodafone_cash')}
                  className={`rounded-xl py-2 text-xs font-extrabold ${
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
                  className={`rounded-xl py-2 text-xs font-extrabold ${
                    depositMethod === 'instapay'
                      ? 'bg-[#D4A43A] text-[#0D0C0B]'
                      : 'border border-[#FAF6EE]/20 text-[#FAF6EE]'
                  }`}
                >
                  {t('إنستا باي', 'InstaPay')}
                </button>
              </div>

              <input
                type="text"
                value={depositRef}
                onChange={(e) => setDepositRef(e.target.value)}
                placeholder={t('رقم مرجع التحويل أو رقمك المحول منه', 'Transfer reference or sender phone')}
                className="w-full rounded-xl border border-[#FAF6EE]/20 bg-[#171513] px-3 py-2.5 text-xs font-bold text-[#FAF6EE] placeholder:text-[#FAF6EE]/45"
              />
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
              disabled={!selectedTableId}
              className="w-full rounded-xl bg-[#0D0C0B] py-3.5 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {t('تأكيد حجز الطاولة الآن', 'Confirm Table Reservation')}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
