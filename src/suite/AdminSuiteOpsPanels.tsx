import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  MessageCircle,
  Package,
  Plus,
  Tag,
  Trash2,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import { formatEgp } from '../data/restaurant';
import { useStore } from '../store/useStore';
import {
  adjustInventoryWaste,
  buildWhatsAppLink,
  clockEmployee,
  createPurchaseInvoice,
  deleteInventoryItem,
  deleteSuiteCoupon,
  deleteSuiteEmployee,
  fetchSuiteState,
  saveInventoryItem,
  saveSuiteCoupon,
  saveSuiteEmployee,
  saveSuiteRecipe,
  saveSuiteSupplier,
  updateSuiteReservationStatus,
} from './suiteApi';
import { SuiteState } from './suiteTypes';

function useSuite() {
  const [state, setState] = useState<SuiteState | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = async () => {
    setLoading(true);
    const r = await fetchSuiteState();
    if (r.ok && r.data) setState(r.data);
    setLoading(false);
  };
  useEffect(() => { refresh(); }, []);
  return { state, loading, refresh };
}

/* ==================== 1. COUPONS PANEL ==================== */
export function AdminCouponsSuitePanel() {
  const { state, refresh } = useSuite();
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('10');
  const [maxDiscount, setMaxDiscount] = useState('150');
  const [expiresAt, setExpiresAt] = useState('2027-12-31');
  const [maxUses, setMaxUses] = useState('200');
  const [scope, setScope] = useState<'both' | 'hall' | 'delivery'>('both');
  const [msg, setMsg] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await saveSuiteCoupon({
      code: code.trim().toUpperCase(),
      type,
      value: Number(value) || 0,
      maxDiscount: Number(maxDiscount) || 0,
      expiresAt,
      maxUses: Number(maxUses) || 100,
      scope,
      active: true,
    });
    if (res.ok) {
      setCode('');
      setMsg('✅ تم حفظ الكوبون بنجاح');
      refresh();
      setTimeout(() => setMsg(''), 3000);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSave} className="space-y-3 rounded-2xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-5">
        <h2 className="flex items-center gap-2 text-base font-black"><Tag className="h-5 w-5 text-[#9C6F14]" /> إنشاء كوبون خصم جديد</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input required dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ELMOTAM10" className="gb-input text-left font-bold uppercase" />
          <select value={type} onChange={(e) => setType(e.target.value as any)} className="gb-input">
            <option value="percent">نسبة مئوية (%)</option>
            <option value="fixed">مبلغ ثابت (ج)</option>
          </select>
          <input required type="number" value={value} onChange={(e) => setValue(e.target.value)} placeholder="القيمة" className="gb-input" />
          <input type="number" value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} placeholder="أقصى خصم (ج)" className="gb-input" />
          <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="gb-input" />
          <input type="number" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="عدد مرات الاستخدام" className="gb-input" />
          <select value={scope} onChange={(e) => setScope(e.target.value as any)} className="gb-input">
            <option value="both">صالة + دليفري</option>
            <option value="hall">صالة فقط</option>
            <option value="delivery">دليفري فقط</option>
          </select>
          <button type="submit" className="rounded-xl bg-[#0D0C0B] px-5 py-2.5 text-xs font-black text-[#D4A43A]">حفظ الكوبون</button>
        </div>
        {msg && <p className="text-xs font-black text-[#1B6B3A]">{msg}</p>}
      </form>

      <div className="overflow-x-auto rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h3 className="mb-3 text-sm font-black">تقرير الكوبونات (الاستخدام وإجمالي التوفير)</h3>
        <table className="w-full min-w-[600px] text-right text-xs">
          <thead>
            <tr className="border-b border-[#12100E]/10 text-[#9C6F14]">
              <th className="py-2">الكود</th>
              <th>الخصم</th>
              <th>النطاق</th>
              <th>الانتهاء</th>
              <th>مرات الاستخدام</th>
              <th>إجمالي التوفير</th>
              <th>إجراء</th>
            </tr>
          </thead>
          <tbody>
            {(state?.coupons || []).map((c) => (
              <tr key={c.id} className="border-b border-[#12100E]/5">
                <td className="py-2.5 font-mono-num font-black">{c.code}</td>
                <td>{c.type === 'percent' ? `${c.value}%` : `${c.value}ج`}</td>
                <td>{c.scope === 'both' ? 'الاتنين' : c.scope === 'hall' ? 'صالة' : 'دليفري'}</td>
                <td className="font-mono-num">{c.expiresAt || 'مفتوح'}</td>
                <td className="font-mono-num font-bold">{c.usedCount} / {c.maxUses}</td>
                <td className="font-mono-num font-black text-[#1B6B3A]">{formatEgp(c.totalSaved, 'ar')}</td>
                <td>
                  <button
                    type="button"
                    onClick={async () => { await deleteSuiteCoupon(c.id); refresh(); }}
                    className="rounded-lg p-1.5 text-[#9E1C22] hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ==================== 2. INVENTORY & SUPPLIERS PANEL ==================== */
export function AdminInventorySuppliersPanel() {
  const { state, refresh } = useSuite();
  const { menuItems } = useStore();
  const [sub, setSub] = useState<'stock' | 'recipes' | 'suppliers'>('stock');

  // Stock form
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<'kg' | 'piece' | 'liter'>('kg');
  const [qty, setQty] = useState('10');
  const [minQty, setMinQty] = useState('3');
  const [costPrice, setCostPrice] = useState('100');

  // Recipe form
  const [recProdId, setRecProdId] = useState('');
  const [recInvId, setRecInvId] = useState('');
  const [recQty, setRecQty] = useState('0.15');

  // Supplier + Purchase Invoice form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supMat, setSupMat] = useState('');
  const [invSupId, setInvSupId] = useState('');
  const [invItemId, setInvItemId] = useState('');
  const [invQty, setInvQty] = useState('10');
  const [invCost, setInvCost] = useState('120');
  const [invPaid, setInvPaid] = useState('0');
  const [msg, setMsg] = useState('');

  const lowStock = useMemo(
    () => (state?.inventory || []).filter((i) => i.qty <= i.minQty),
    [state?.inventory]
  );

  const unitLabel = (u: string) => (u === 'kg' ? 'كيلو' : u === 'piece' ? 'قطعة' : 'لتر');

  const topConsumed = useMemo(
    () => [...(state?.inventory || [])].sort((a, b) => b.consumedQty - a.consumedQty)[0],
    [state?.inventory]
  );
  const topWaste = useMemo(
    () => [...(state?.inventory || [])].sort((a, b) => b.wasteQty - a.wasteQty)[0],
    [state?.inventory]
  );

  return (
    <div className="space-y-5">
      {lowStock.length > 0 && (
        <div className="rounded-2xl border-2 border-[#9E1C22] bg-red-50 p-4 text-xs font-black text-[#9E1C22]">
          <p className="flex items-center gap-2 text-sm">
            <AlertTriangle className="h-5 w-5" />
            <span>تنبيه مخزون منخفض:</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {lowStock.map((it) => (
              <span key={it.id} className="rounded-lg bg-[#9E1C22] px-3 py-1 text-white">
                {it.name} هتخلص — باقي {it.qty} {unitLabel(it.unit)}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {([['stock', 'الخامات والمخزون'], ['recipes', 'ربط الأصناف بالخامات'], ['suppliers', 'الموردين وفواتير الشراء']] as const).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSub(k)}
            className={`rounded-xl px-4 py-2.5 text-xs font-black ${sub === k ? 'bg-[#0D0C0B] text-[#D4A43A]' : 'border border-[#12100E]/15 bg-[#FFFDF9]'}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {msg && <p className="rounded-xl bg-[#1B6B3A]/10 px-4 py-2 text-xs font-black text-[#1B6B3A]">{msg}</p>}

      {sub === 'stock' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-[11px] font-bold text-[#9C6F14]">أكثر خامة استهلاكاً</p>
              <p className="mt-1 text-base font-black">{topConsumed ? `${topConsumed.name} (${topConsumed.consumedQty} ${unitLabel(topConsumed.unit)})` : 'لا يوجد'}</p>
            </div>
            <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
              <p className="text-[11px] font-bold text-[#9E1C22]">أكثر خامة هالك / تترمي</p>
              <p className="mt-1 text-base font-black">{topWaste ? `${topWaste.name} (${topWaste.wasteQty} ${unitLabel(topWaste.unit)})` : 'لا يوجد'}</p>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveInventoryItem({ name, unit, qty: Number(qty), minQty: Number(minQty), costPrice: Number(costPrice) });
              setName(''); setMsg('✅ تم إضافة الخامة'); refresh();
            }}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-5 sm:grid-cols-6"
          >
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم الخامة" className="gb-input sm:col-span-2" />
            <select value={unit} onChange={(e) => setUnit(e.target.value as any)} className="gb-input">
              <option value="kg">كيلو</option>
              <option value="piece">قطعة</option>
              <option value="liter">لتر</option>
            </select>
            <input type="number" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="الكمية" className="gb-input" />
            <input type="number" step="0.01" value={minQty} onChange={(e) => setMinQty(e.target.value)} placeholder="حد التنبيه" className="gb-input" />
            <button type="submit" className="rounded-xl bg-[#0D0C0B] text-xs font-black text-[#D4A43A]">+ حفظ خامة</button>
          </form>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {(state?.inventory || []).map((it) => {
              const low = it.qty <= it.minQty;
              return (
                <div key={it.id} className={`rounded-2xl border p-4 ${low ? 'border-[#9E1C22] bg-red-50' : 'border-[#12100E]/10 bg-[#FFFDF9]'}`}>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-black">{it.name}</p>
                      <p className={`mt-1 font-mono-num text-lg font-black ${low ? 'text-[#9E1C22]' : 'text-[#1B6B3A]'}`}>
                        {it.qty} {unitLabel(it.unit)}
                      </p>
                      <p className="text-[11px] font-bold text-[#12100E]/60">حد التنبيه: {it.minQty} · سعر: {it.costPrice}ج</p>
                    </div>
                    <Package className={`h-5 w-5 ${low ? 'text-[#9E1C22]' : 'text-[#9C6F14]'}`} />
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={async () => { await adjustInventoryWaste(it.id, 1); refresh(); }}
                      className="flex-1 rounded-lg border border-amber-300 bg-amber-50 py-1.5 text-[11px] font-black text-amber-900"
                    >
                      -1 هالك
                    </button>
                    <button
                      type="button"
                      onClick={async () => { await deleteInventoryItem(it.id); refresh(); }}
                      className="rounded-lg border border-red-200 px-2.5 text-[#9E1C22]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {sub === 'recipes' && (
        <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
          <h3 className="text-sm font-black">ربط الصنف بالخامات (تُخصم تلقائياً عند البيع)</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <select value={recProdId} onChange={(e) => setRecProdId(e.target.value)} className="gb-input">
              <option value="">اختر الصنف...</option>
              {menuItems.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select value={recInvId} onChange={(e) => setRecInvId(e.target.value)} className="gb-input">
              <option value="">اختر الخامة...</option>
              {(state?.inventory || []).map((i) => <option key={i.id} value={i.id}>{i.name} ({unitLabel(i.unit)})</option>)}
            </select>
            <input type="number" step="0.01" value={recQty} onChange={(e) => setRecQty(e.target.value)} placeholder="الكمية (مثال 0.15)" className="gb-input" />
            <button
              type="button"
              onClick={async () => {
                if (!recProdId || !recInvId) return;
                const prod = menuItems.find((m) => m.id === recProdId);
                const inv = state?.inventory.find((i) => i.id === recInvId);
                const existing = state?.recipes.find((r) => r.productId === recProdId);
                const ings = [...(existing?.ingredients || []), { inventoryId: recInvId, name: inv?.name || '', qty: Number(recQty) || 0.1, unit: inv?.unit || 'kg' }];
                await saveSuiteRecipe({ productId: recProdId, productName: prod?.name || '', ingredients: ings });
                setMsg('✅ تم ربط الخامة بالصنف'); refresh();
              }}
              className="rounded-xl bg-[#0D0C0B] text-xs font-black text-[#D4A43A]"
            >
              ربط بالوصفة
            </button>
          </div>
          <div className="space-y-2">
            {(state?.recipes || []).map((r) => (
              <div key={r.productId} className="rounded-xl bg-[#FAF6EE] p-3 text-xs">
                <p className="font-black">{r.productName}</p>
                <p className="mt-1 text-[#12100E]/75">
                  {r.ingredients.map((ig) => `${ig.name}: ${ig.qty} ${unitLabel(ig.unit)}`).join(' + ')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'suppliers' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveSuiteSupplier({ name: supName, phone: supPhone, materials: supMat, totalDue: 0 });
              setSupName(''); setSupPhone(''); setSupMat(''); setMsg('✅ تم إضافة المورد'); refresh();
            }}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-5 sm:grid-cols-4"
          >
            <input required value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="اسم المورد" className="gb-input" />
            <input dir="ltr" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="01XXXXXXXXX" className="gb-input text-left font-mono-num" />
            <input value={supMat} onChange={(e) => setSupMat(e.target.value)} placeholder="الخامات اللي بيجيبها" className="gb-input" />
            <button type="submit" className="rounded-xl bg-[#0D0C0B] text-xs font-black text-[#D4A43A]">+ إضافة مورد</button>
          </form>

          {/* Purchase Invoice -> Auto increase inventory */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!invSupId || !invItemId) return;
              const it = state?.inventory.find((x) => x.id === invItemId);
              await createPurchaseInvoice({
                supplierId: invSupId,
                items: [{ inventoryId: invItemId, name: it?.name || '', qty: Number(invQty) || 0, unitCost: Number(invCost) || 0 }],
                paid: Number(invPaid) || 0,
              });
              setMsg('✅ تم تسجيل فاتورة الشراء وزيادة المخزون تلقائياً'); refresh();
            }}
            className="space-y-3 rounded-2xl border border-[#1B6B3A]/35 bg-[#1B6B3A]/5 p-5"
          >
            <h3 className="flex items-center gap-2 text-sm font-black text-[#1B6B3A]"><Truck className="h-4 w-4" /> إضافة فاتورة شراء (تزود المخزون تلقائياً)</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              <select required value={invSupId} onChange={(e) => setInvSupId(e.target.value)} className="gb-input">
                <option value="">المورد...</option>
                {(state?.suppliers || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select required value={invItemId} onChange={(e) => setInvItemId(e.target.value)} className="gb-input">
                <option value="">الخامة...</option>
                {(state?.inventory || []).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
              <input type="number" step="0.1" value={invQty} onChange={(e) => setInvQty(e.target.value)} placeholder="الكمية" className="gb-input" />
              <input type="number" value={invCost} onChange={(e) => setInvCost(e.target.value)} placeholder="سعر الوحدة" className="gb-input" />
              <input type="number" value={invPaid} onChange={(e) => setInvPaid(e.target.value)} placeholder="المدفوع" className="gb-input" />
              <button type="submit" className="rounded-xl bg-[#1B6B3A] text-xs font-black text-white">تسجيل الفاتورة</button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(state?.suppliers || []).map((s) => (
              <div key={s.id} className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-black">{s.name}</p>
                    <p dir="ltr" className="font-mono-num text-xs text-right text-[#12100E]/65">{s.phone}</p>
                    <p className="mt-1 text-xs font-bold text-[#9C6F14]">{s.materials}</p>
                  </div>
                  <div className="text-left">
                    <p className="text-[10px] font-bold text-[#9E1C22]">المستحق عليه</p>
                    <p className="font-mono-num text-base font-black text-[#9E1C22]">{formatEgp(s.totalDue, 'ar')}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 3. HR, ATTENDANCE & PAYROLL PANEL ==================== */
export function AdminHrAttendancePanel() {
  const { state, refresh } = useSuite();
  const [name, setName] = useState('');
  const [role, setRole] = useState('كاشير');
  const [phone, setPhone] = useState('');
  const [salary, setSalary] = useState('5000');
  const [shiftStart, setShiftStart] = useState('10:00');
  const [msg, setMsg] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const monthKey = today.slice(0, 7);

  const payroll = useMemo(() => {
    return (state?.employees || []).map((emp) => {
      const monthRows = (state?.attendance || []).filter(
        (a) => a.employeeId === emp.id && a.date.startsWith(monthKey)
      );
      const totalHours = monthRows.reduce((s, r) => s + (r.hoursWorked || 0), 0);
      const lateCount = monthRows.filter((r) => r.lateMinutes > 15).length;
      const overtime = monthRows.reduce((s, r) => s + (r.overtimeEgp || 0), 0);
      const deductions = monthRows.reduce((s, r) => s + (r.deductionEgp || 0), 0);
      const daysPresent = monthRows.length;
      const netSalary = Math.max(0, emp.monthlySalary - deductions + overtime);
      const todayRec = monthRows.find((r) => r.date === today);
      return { emp, totalHours, lateCount, overtime, deductions, daysPresent, netSalary, todayRec };
    });
  }, [state?.employees, state?.attendance, monthKey, today]);

  return (
    <div className="space-y-5">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await saveSuiteEmployee({ name, role, phone, monthlySalary: Number(salary) || 0, shiftStart, hireDate: today });
          setName(''); setPhone(''); setMsg('✅ تم إضافة الموظف'); refresh();
        }}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-5 sm:grid-cols-6"
      >
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم الموظف" className="gb-input" />
        <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="الدور" className="gb-input" />
        <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className="gb-input text-left font-mono-num" />
        <input type="number" value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="الراتب الشهري" className="gb-input" />
        <input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} className="gb-input" title="بداية الشيفت" />
        <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0D0C0B] text-xs font-black text-[#D4A43A]">
          <Plus className="h-4 w-4" /> إضافة موظف
        </button>
      </form>

      {msg && <p className="text-xs font-black text-[#1B6B3A]">{msg}</p>}

      <div className="space-y-3">
        {payroll.map(({ emp, totalHours, lateCount, overtime, deductions, daysPresent, netSalary, todayRec }) => (
          <div key={emp.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Users className="h-4 w-4 text-[#9C6F14]" />
                <p className="text-sm font-black">{emp.name}</p>
                <span className="rounded-md bg-[#0D0C0B] px-2 py-0.5 text-[10px] font-bold text-[#D4A43A]">{emp.role}</span>
                {todayRec?.lateMinutes && todayRec.lateMinutes > 15 ? (
                  <span className="rounded-md bg-[#9E1C22] px-2 py-0.5 text-[10px] font-black text-white">تأخير {todayRec.lateMinutes} دقيقة</span>
                ) : null}
              </div>
              <p className="text-[11px] font-bold text-[#12100E]/70">
                ساعات الشهر: {Math.round(totalHours * 10) / 10} ساعة · أيام حضور: {daysPresent} · تأخيرات: {lateCount} · إضافي: {overtime}ج · خصم: {deductions}ج
              </p>
              <p className="text-xs font-black text-[#1B6B3A]">المرتب المستحق: {formatEgp(netSalary, 'ar')} (أساسي {formatEgp(emp.monthlySalary, 'ar')})</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const r = await clockEmployee(emp.id, 'in');
                  if (r.ok) { setMsg(`✅ تم تسجيل دخول ${emp.name}`); refresh(); }
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#1B6B3A] px-3.5 py-2 text-xs font-black text-white"
              >
                <UserCheck className="h-4 w-4" /> دخول
              </button>
              <button
                type="button"
                onClick={async () => {
                  const r = await clockEmployee(emp.id, 'out');
                  if (r.ok) { setMsg(`✅ تم تسجيل خروج ${emp.name}`); refresh(); }
                  else setMsg(r.error || 'سجّل الدخول أولاً');
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#D4A43A] px-3.5 py-2 text-xs font-black text-[#0D0C0B]"
              >
                <Clock className="h-4 w-4" /> خروج
              </button>
              <button type="button" onClick={async () => { await deleteSuiteEmployee(emp.id); refresh(); }} className="rounded-xl border border-red-200 p-2 text-[#9E1C22]">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================== 4. RESERVATIONS PANEL ==================== */
export function AdminReservationsSuitePanel() {
  const { state, refresh } = useSuite();
  const statusLabels: Record<string, string> = {
    pending: 'قيد الانتظار',
    confirmed: 'مؤكد',
    arrived: 'تم الحضور',
    cancelled: 'ملغي',
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
      <h2 className="flex items-center gap-2 text-base font-black">
        <Calendar className="h-5 w-5 text-[#9C6F14]" /> الحجوزات الأونلاين ({state?.reservations.length || 0})
      </h2>
      <div className="space-y-2.5">
        {(state?.reservations || []).length === 0 ? (
          <p className="rounded-xl bg-[#FAF6EE] p-6 text-center text-xs font-bold text-[#12100E]/60">لا توجد حجوزات حالياً</p>
        ) : (
          (state?.reservations || []).map((r) => {
            const waText = `حجزك النهاردة الساعة ${r.time} على طاولة ${r.tableCode} (${r.guests} أفراد)`;
            return (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4">
                <div>
                  <p className="text-sm font-black">
                    {r.customerName} <span className="font-mono-num text-xs text-[#9C6F14]">({r.code})</span>
                  </p>
                  <p className="text-xs font-bold text-[#12100E]/75">
                    {r.date} الساعة {r.time} · طاولة <strong>{r.tableCode}</strong> · {r.guests} أفراد {r.occasion ? `· ${r.occasion}` : ''}
                  </p>
                  <p dir="ltr" className="font-mono-num text-right text-[11px] text-[#12100E]/60">{r.customerPhone}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={r.status}
                    onChange={async (e) => {
                      await updateSuiteReservationStatus(r.id, e.target.value as any);
                      refresh();
                    }}
                    className="gb-input !w-auto !min-h-[36px] !py-1 text-xs font-black"
                  >
                    {Object.entries(statusLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <a
                    href={buildWhatsAppLink(r.customerPhone, waText)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={async () => { await updateSuiteReservationStatus(r.id, r.status, true); refresh(); }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#1B6B3A] px-3 py-2 text-xs font-black text-white"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> تذكير واتساب
                  </a>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
