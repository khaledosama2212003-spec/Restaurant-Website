import { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, MessageCircle, Star, Users } from 'lucide-react';
import {
  buildWhatsAppLink,
  createSuiteReservation,
  fetchSuitePublic,
  submitSuiteReview,
} from './suiteApi';

export function OnlineReservationPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('20:00');
  const [guests, setGuests] = useState(4);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [occasion, setOccasion] = useState('');
  const [tableCode, setTableCode] = useState('');
  const [notes, setNotes] = useState('');
  const [tables, setTables] = useState<any[]>([]);
  const [bookedSlots, setBookedSlots] = useState<{ date: string; time: string; tableCode: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<any>(null);

  useEffect(() => {
    fetchSuitePublic().then((r) => {
      if (r.ok && r.data) {
        setTables(r.data.tables || []);
        setBookedSlots(r.data.bookedSlots || []);
      }
    });
  }, []);

  // Hide tables that are already booked for the selected date & time
  const availableTables = useMemo(() => {
    const booked = new Set(
      bookedSlots.filter((s) => s.date === date && s.time === time).map((s) => s.tableCode)
    );
    return tables.filter((t) => !booked.has(t.code));
  }, [tables, bookedSlots, date, time]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await createSuiteReservation({
      date, time, guests, customerName: name.trim(), customerPhone: phone.trim(),
      occasion, tableCode: tableCode || undefined, notes,
    });
    setSubmitting(false);
    if (!res.ok || !res.data?.reservation) {
      setError(res.error || 'تعذر تسجيل الحجز');
      return;
    }
    setConfirmed(res.data.reservation);
  };

  if (confirmed) {
    const waText = `حجزك النهاردة الساعة ${confirmed.time} على طاولة ${confirmed.tableCode} (${confirmed.guests} أفراد)${confirmed.occasion ? ` - مناسبة: ${confirmed.occasion}` : ''}`;
    return (
      <div dir="rtl" className="mx-auto max-w-lg space-y-4 rounded-3xl border border-[#1B6B3A]/30 bg-[#FFFDF9] p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-14 w-14 text-[#1B6B3A]" />
        <h2 className="text-2xl font-black text-[#12100E]">تم استلام حجزك بنجاح!</h2>
        <p className="text-sm font-bold text-[#12100E]/75">
          كود الحجز: <strong className="font-mono-num text-[#9C6F14]">{confirmed.code}</strong> · طاولة <strong>{confirmed.tableCode}</strong>
        </p>
        <p className="rounded-2xl bg-[#FAF6EE] p-3 text-xs font-bold">{waText}</p>
        <a
          href={buildWhatsAppLink(confirmed.customerPhone, waText)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B6B3A] px-5 py-3 text-sm font-black text-white"
        >
          <MessageCircle className="h-4 w-4" /> إرسال تذكير واتساب
        </a>
        <div>
          <button type="button" onClick={() => setConfirmed(null)} className="mt-2 text-xs font-bold text-[#9C6F14] underline">
            حجز طاولة أخرى
          </button>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="mx-auto max-w-xl space-y-5 rounded-3xl border border-[#D4A43A]/35 bg-[#FFFDF9] p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0D0C0B] text-[#D4A43A]">
          <Calendar className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-black">احجز طاولتك أونلاين</h1>
          <p className="text-xs font-bold text-[#9C6F14]">الطاولات المحجوزة في نفس الوقت تختفي تلقائياً</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold">التاريخ</label>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="gb-input" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">الوقت</label>
            <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="gb-input" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">عدد الأفراد</label>
            <div className="flex items-center gap-1">
              <Users className="h-4 w-4 text-[#9C6F14]" />
              <input type="number" min={1} max={20} required value={guests} onChange={(e) => setGuests(Number(e.target.value) || 2)} className="gb-input" />
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold">اختر الطاولة المتاحة ({availableTables.length} متاحة)</label>
          <select value={tableCode} onChange={(e) => setTableCode(e.target.value)} className="gb-input">
            <option value="">تخصيص تلقائي لأفضل طاولة متاحة</option>
            {availableTables.map((t) => (
              <option key={t.code} value={t.code}>
                {t.code} — {t.name} ({t.seats} مقاعد)
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="الاسم بالكامل" className="gb-input" />
          <input type="tel" dir="ltr" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className="gb-input text-left font-mono-num" />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold">المناسبة (اختياري)</label>
          <select value={occasion} onChange={(e) => setOccasion(e.target.value)} className="gb-input">
            <option value="">بدون مناسبة</option>
            <option value="عيد ميلاد">عيد ميلاد 🎂</option>
            <option value="خطوبة">خطوبة 💍</option>
            <option value="احتفال عائلي">احتفال عائلي</option>
          </select>
        </div>

        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات خاصة (ديكور، كرسي أطفال...)" rows={2} className="gb-input" />

        {error && <p className="text-xs font-black text-[#9E1C22]">{error}</p>}

        <button type="submit" disabled={submitting} className="w-full rounded-xl bg-[#0D0C0B] py-3.5 text-sm font-black text-[#D4A43A] disabled:opacity-60">
          {submitting ? 'جارٍ الحجز...' : 'تأكيد حجز الطاولة'}
        </button>
      </form>
    </div>
  );
}

function StarRow({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-[#FAF6EE] px-4 py-3">
      <span className="text-sm font-black">{label}</span>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => onChange(n)} className="p-0.5">
            <Star className={`h-7 w-7 ${n <= value ? 'fill-[#D4A43A] text-[#D4A43A]' : 'text-[#12100E]/20'}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function CustomerReviewPage() {
  const [invoiceNumber, setInvoiceNumber] = useState(() => new URLSearchParams(window.location.search).get('order') || '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [foodRating, setFoodRating] = useState(5);
  const [serviceRating, setServiceRating] = useState(5);
  const [speedRating, setSpeedRating] = useState(5);
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await submitSuiteReview({
      invoiceNumber: invoiceNumber.trim(),
      customerName: name.trim() || 'عميل',
      customerPhone: phone.trim(),
      foodRating, serviceRating, speedRating, note: note.trim(),
    });
    setSubmitting(false);
    setDone(true);
  };

  if (done) {
    return (
      <div dir="rtl" className="mx-auto max-w-md rounded-3xl border border-[#1B6B3A]/30 bg-[#FFFDF9] p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-14 w-14 text-[#1B6B3A]" />
        <h2 className="mt-3 text-xl font-black">شكراً لتقييمك!</h2>
        <p className="mt-1 text-sm text-[#12100E]/70">رأيك يهمنا ويساعدنا نحسن الخدمة باستمرار.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} dir="rtl" className="mx-auto max-w-lg space-y-4 rounded-3xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-6 shadow-sm">
      <div className="text-center">
        <h1 className="text-2xl font-black">قيّم تجربتك معانا ⭐</h1>
        <p className="mt-1 text-xs font-bold text-[#9C6F14]">التقييمات المنخفضة (1 أو 2 نجوم) تصل للإدارة فوراً للمتابعة</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك (اختياري)" className="gb-input" />
        <input type="text" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="رقم الأوردر مثل #1024" className="gb-input font-mono-num" />
      </div>
      <input type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="رقم موبايلك (اختياري)" className="gb-input text-left font-mono-num" />

      <div className="space-y-2.5">
        <StarRow label="جودة الأكل" value={foodRating} onChange={setFoodRating} />
        <StarRow label="الخدمة" value={serviceRating} onChange={setServiceRating} />
        <StarRow label="السرعة" value={speedRating} onChange={setSpeedRating} />
      </div>

      <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="اكتب ملاحظتك أو اقتراحك..." rows={3} className="gb-input" />

      <button type="submit" disabled={submitting} className="w-full rounded-xl bg-[#0D0C0B] py-3.5 text-sm font-black text-[#D4A43A]">
        {submitting ? 'جارٍ الإرسال...' : 'إرسال التقييم'}
      </button>
    </form>
  );
}
