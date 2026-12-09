import { useState } from 'react';
import { Palette, RotateCcw, Save, Smartphone, Sparkles, Type } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useStore } from '../../store/useStore';
import { ThemeConfig, ThemeFont } from '../../types';
import {
  applyDocumentTheme,
  DEFAULT_THEME,
  getContrastTextColor,
  isLightHex,
  normalizeHex,
  THEME_FONTS_6,
  WEBSITE_PALETTES,
} from '../../utils/theme';

export function AdminThemePanel() {
  const { restaurantSettings, colorMode, updateRestaurantSettings } = useStore();
  const { lang, t } = useLanguage();

  const initialTheme: Required<ThemeConfig> = {
    primaryColor: restaurantSettings.globalTheme?.primaryColor || DEFAULT_THEME.primaryColor,
    secondaryColor: restaurantSettings.globalTheme?.secondaryColor || DEFAULT_THEME.secondaryColor,
    backgroundColor:
      restaurantSettings.globalTheme?.backgroundColor || DEFAULT_THEME.backgroundColor,
    textColor: restaurantSettings.globalTheme?.textColor || DEFAULT_THEME.textColor,
    fontFamily: restaurantSettings.globalTheme?.fontFamily || DEFAULT_THEME.fontFamily,
  };

  const [draft, setDraft] = useState<Required<ThemeConfig>>(initialTheme);
  const [savedMsg, setSavedMsg] = useState('');

  const updateDraftLive = (updater: (prev: Required<ThemeConfig>) => Required<ThemeConfig>) => {
    setDraft((prev) => {
      const next = updater(prev);
      applyDocumentTheme(next, colorMode);
      return next;
    });
  };

  const primHex = normalizeHex(draft.primaryColor, DEFAULT_THEME.primaryColor);
  const secHex = normalizeHex(draft.secondaryColor, DEFAULT_THEME.secondaryColor);
  const bgHex = normalizeHex(draft.backgroundColor, DEFAULT_THEME.backgroundColor);
  const textHex = normalizeHex(draft.textColor, DEFAULT_THEME.textColor);
  const primInk = getContrastTextColor(primHex);
  const secInk = getContrastTextColor(secHex);
  const priceTextOnBg = isLightHex(bgHex) && isLightHex(primHex) ? textHex : primHex;
  const discountBadgeInk = secInk;

  const handleSelectPalette = (preset: (typeof WEBSITE_PALETTES)[number]) => {
    updateDraftLive((prev) => ({
      ...prev,
      primaryColor: preset.primaryColor,
      secondaryColor: preset.secondaryColor,
      backgroundColor: preset.backgroundColor,
      textColor: preset.textColor,
    }));
    setSavedMsg('');
  };

  const handleSaveGlobal = () => {
    const clean: Required<ThemeConfig> = {
      primaryColor: primHex,
      secondaryColor: secHex,
      backgroundColor: bgHex,
      textColor: textHex,
      fontFamily: draft.fontFamily,
    };
    setDraft(clean);
    applyDocumentTheme(clean, colorMode);
    const res = updateRestaurantSettings({ globalTheme: clean, themeCustomizedV2: true });
    if (res.ok) {
      setSavedMsg(
        t(
          'تم حفظ ألوان الموقع وتطبيقها على جميع الصفحات والعملاء فوراً!',
          'Website colors saved and applied globally!'
        )
      );
      window.setTimeout(() => setSavedMsg(''), 3200);
    }
  };

  const handleResetDefault = () => {
    setDraft(DEFAULT_THEME);
    applyDocumentTheme(DEFAULT_THEME, colorMode);
    updateRestaurantSettings({ globalTheme: DEFAULT_THEME, themeCustomizedV2: false });
    setSavedMsg(
      t('تم الرجوع لألوان المطعم الافتراضية.', 'Reset to default website colors!')
    );
    window.setTimeout(() => setSavedMsg(''), 3200);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Column: Ready Palettes + 4 Custom Color Pickers + Fonts */}
      <div className="space-y-6 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-7">
        <div className="border-b border-[#12100E]/10 pb-3">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <Palette className="h-5 w-5 text-[#9C6F14]" />
            <span>{t('ألوان الموقع / Website Colors', 'Website Colors')}</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#12100E]/65">
            {t(
              'اختر باقة جاهزة أو خصّص كل لون يدوياً — يتغير شكل الموقع بالكامل فوراً أمامك قبل وبعد الحفظ.',
              'Click any ready-made palette or customize colors manually — changes apply live across the entire site.'
            )}
          </p>
        </div>

        {/* 1. 8 Ready-Made Color Palettes */}
        <div className="space-y-2.5">
          <p className="text-xs font-extrabold text-[#12100E]">
            {t('باقات الألوان الجاهزة (اضغط للتطبيق الفوري)', 'Ready-Made Color Palettes')}
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {WEBSITE_PALETTES.map((p) => {
              const selected =
                primHex === p.primaryColor.toUpperCase() &&
                secHex === p.secondaryColor.toUpperCase() &&
                bgHex === p.backgroundColor.toUpperCase();
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPalette(p)}
                  className={`flex flex-col items-start gap-2 rounded-xl border p-3 text-right transition ${
                    selected
                      ? 'border-[#0D0C0B] bg-[#FAF6EE] ring-2 ring-[#D4A43A]'
                      : 'border-[#12100E]/12 bg-[#FAF6EE] hover:border-[#D4A43A]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-5 w-5 rounded-full border border-black/15"
                      style={{ backgroundColor: p.primaryColor }}
                    />
                    <span
                      className="h-5 w-5 rounded-full border border-black/15"
                      style={{ backgroundColor: p.secondaryColor }}
                    />
                    <span
                      className="h-5 w-5 rounded-full border border-black/15"
                      style={{ backgroundColor: p.backgroundColor }}
                    />
                  </div>
                  <div>
                    <p className="text-xs font-black text-[#12100E]">
                      {lang === 'en' ? p.nameEn : p.nameAr}
                    </p>
                    <p className="text-[10px] font-bold text-[#12100E]/60">{p.subtitleAr}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. 4 Manual Color Pickers */}
        <div className="space-y-3 border-t border-[#12100E]/10 pt-4">
          <p className="text-xs font-extrabold text-[#12100E]">
            {t('تخصيص الألوان يدوياً', 'Custom Color Pickers')}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              {
                key: 'primaryColor' as const,
                label: t('اللون الرئيسي (الأزرار والهيدر والروابط)', 'Primary Color (Buttons, Header, Links)'),
                value: primHex,
              },
              {
                key: 'secondaryColor' as const,
                label: t('اللون الثانوي (الشارات والخصومات والتمييز)', 'Secondary Color (Badges, Discounts, Highlights)'),
                value: secHex,
              },
              {
                key: 'backgroundColor' as const,
                label: t('لون الخلفية (خلفية الصفحات)', 'Background Color (Page Background)'),
                value: bgHex,
              },
              {
                key: 'textColor' as const,
                label: t('لون النص (العناوين والنصوص)', 'Text Color (Titles & Text)'),
                value: textHex,
              },
            ].map((field) => (
              <div
                key={field.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] p-3"
              >
                <span className="text-[11px] font-extrabold text-[#12100E]">{field.label}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <input
                    type="color"
                    value={field.value}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      updateDraftLive((prev) => ({ ...prev, [field.key]: val }));
                    }}
                    className="h-8 w-9 cursor-pointer rounded border border-[#12100E]/15 bg-transparent"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={draft[field.key]}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateDraftLive((prev) => ({ ...prev, [field.key]: val }));
                    }}
                    className="gb-input font-mono-num !min-h-[34px] !w-22 !px-2 !py-1 text-left text-[11px] uppercase"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Font Picker (6 Fonts) */}
        <div className="space-y-2.5 border-t border-[#12100E]/10 pt-4">
          <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#12100E]">
            <Type className="h-4 w-4 text-[#9C6F14]" />
            <span>{t('نوع الخط (اختر من ٦ خطوط)', 'Font Family (6 Fonts)')}</span>
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {THEME_FONTS_6.map((f) => {
              const selected = draft.fontFamily === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() =>
                    updateDraftLive((prev) => ({ ...prev, fontFamily: f.id as ThemeFont }))
                  }
                  style={{ fontFamily: `'${f.id}', sans-serif` }}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    selected
                      ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]'
                      : 'border-[#12100E]/12 bg-[#FAF6EE] text-[#12100E] hover:border-[#D4A43A]'
                  }`}
                >
                  {lang === 'en' ? f.labelEn : f.labelAr}
                </button>
              );
            })}
          </div>
        </div>

        {savedMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{savedMsg}</p>}

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={handleSaveGlobal}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0D0C0B] px-6 py-3 text-xs font-black text-[#D4A43A]"
          >
            <Save className="h-4 w-4" />
            <span>{t('حفظ الألوان', 'Save Colors')}</span>
          </button>
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-5 py-3 text-xs font-extrabold text-[#12100E]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('رجوع للافتراضي', 'Reset to Default')}</span>
          </button>
        </div>
      </div>

      {/* Right Column: Live Fake Phone Screen Preview */}
      <div className="flex flex-col items-center rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5">
        <div className="mb-3 flex w-full items-center justify-between text-xs font-black text-[#9C6F14]">
          <span className="flex items-center gap-1.5">
            <Smartphone className="h-4 w-4" />
            <span>{t('معاينة شاشة الموبايل المباشرة', 'Live Mobile Homepage Preview')}</span>
          </span>
          <Sparkles className="h-4 w-4" />
        </div>

        {/* Fake Smartphone Mockup */}
        <div className="keep-white w-full max-w-[330px] rounded-[2.4rem] border-[7px] border-[#1A1A1A] bg-[#1A1A1A] p-2 shadow-2xl">
          {/* Top Speaker / Dynamic Island */}
          <div className="mx-auto mb-2 h-3.5 w-24 rounded-full bg-[#2E2E2E]" />

          {/* Phone Screen Content */}
          <div
            className="overflow-hidden rounded-[1.8rem]"
            style={{
              backgroundColor: bgHex,
              color: textHex,
              fontFamily: `'${draft.fontFamily}', 'Cairo', sans-serif`,
            }}
          >
            {/* Mobile Header */}
            <div
              className="flex items-center justify-between px-4 py-3"
              style={{ backgroundColor: primHex, color: primInk }}
            >
              <span className="text-sm font-black">
                {lang === 'en'
                  ? restaurantSettings.heroTitleEn || 'Al-Nimr'
                  : restaurantSettings.heroTitleAr || 'مطعم النمر'}
              </span>
              <span
                className="rounded-lg px-2.5 py-1 text-[10px] font-black"
                style={{ backgroundColor: secHex, color: secInk }}
              >
                {t('السلة (2)', 'Cart (2)')}
              </span>
            </div>

            {/* Mobile Hero Section */}
            <div
              className="space-y-2.5 px-4 py-4"
              style={{ backgroundColor: primHex, color: primInk, opacity: 0.96 }}
            >
              <p className="text-base font-black">{t('الطعم الدمشقي الفاخر', 'Authentic Taste')}</p>
              <p className="text-[11px] opacity-80">
                {t('شاورما على الفحم وتوصيل سريع لباب بيتك', 'Charcoal shawarma delivered hot')}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <span
                  className="rounded-lg px-3 py-1.5 text-[11px] font-black"
                  style={{ backgroundColor: secHex, color: secInk }}
                >
                  {t('اطلب الآن', 'Order Now')}
                </span>
                <span
                  className="rounded-lg border px-3 py-1.5 text-[11px] font-bold"
                  style={{ borderColor: secHex, color: primInk }}
                >
                  {t('احجز طاولة', 'Book Table')}
                </span>
              </div>
            </div>

            {/* Mobile Category Tabs */}
            <div className="flex gap-1.5 overflow-x-auto px-3 pt-3">
              <span
                className="rounded-lg px-3 py-1 text-[10px] font-black whitespace-nowrap"
                style={{ backgroundColor: primHex, color: primInk }}
              >
                {t('الكل', 'All')}
              </span>
              <span
                className="rounded-lg border px-3 py-1 text-[10px] font-bold whitespace-nowrap"
                style={{ borderColor: `${textHex}25`, color: textHex }}
              >
                {t('الشاورما', 'Shawarma')}
              </span>
              <span
                className="rounded-lg border px-3 py-1 text-[10px] font-bold whitespace-nowrap"
                style={{ borderColor: `${textHex}25`, color: textHex }}
              >
                {t('الغربي', 'Crispy')}
              </span>
            </div>

            {/* Sample Menu Card inside Phone */}
            <div className="space-y-2.5 p-3">
              <div
                className="rounded-2xl border p-3"
                style={{
                  borderColor: `${textHex}18`,
                  backgroundColor: bgHex === '#FFFFFF' ? '#F9FAFB' : 'rgba(255,255,255,0.6)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className="inline-block rounded px-2 py-0.5 text-[10px] font-black"
                      style={{ backgroundColor: secHex, color: discountBadgeInk }}
                    >
                      {t('خصم 20%', '20% OFF')}
                    </span>
                    <p className="mt-1 text-xs font-black" style={{ color: textHex }}>
                      {t('وجبة عربي دجاج سنجل', 'Arabi Chicken Single')}
                    </p>
                  </div>
                  <div className="text-left">
                    <p className="font-mono-num text-[10px] line-through opacity-55">150 ج</p>
                    <p className="font-mono-num text-xs font-black" style={{ color: priceTextOnBg }}>
                      120 ج
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="text-[10px] opacity-70">{t('الأكثر مبيعاً', 'Best Seller')}</span>
                  <span
                    className="rounded-lg px-3 py-1 text-[10px] font-black"
                    style={{ backgroundColor: primHex, color: primInk }}
                  >
                    {t('أضف للسلة', 'Add to Cart')}
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile Mini Footer */}
            <div
              className="px-4 py-2.5 text-center text-[10px] font-bold"
              style={{ backgroundColor: primHex, color: primInk }}
            >
              {t(
                `${restaurantSettings.heroTitleAr || 'مطعم النمر'} · الخط الساخن ${restaurantSettings.hotline || '12554'}`,
                `${restaurantSettings.heroTitleEn || 'Al-Nimr Restaurant'} · Hotline ${restaurantSettings.hotline || '12554'}`
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
