import React, { useEffect, useState } from 'react';
import { Globe, Loader2 } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { useStore } from '../../store/useStore';
import { SocialLinks } from '../../types';
import { apiFetch } from '../../utils/apiAuth';

export function AdminSocialLinksCard() {
  const { restaurantSettings, updateRestaurantSettings, saveConfigToServer } = useStore();
  const { t } = useLanguage();

  const [social, setSocial] = useState<SocialLinks>(() => ({
    facebook: restaurantSettings.socialLinks?.facebook || '',
    facebookEnabled: Boolean(restaurantSettings.socialLinks?.facebookEnabled),
    instagram: restaurantSettings.socialLinks?.instagram || '',
    instagramEnabled: Boolean(restaurantSettings.socialLinks?.instagramEnabled),
    tiktok: restaurantSettings.socialLinks?.tiktok || '',
    tiktokEnabled: Boolean(restaurantSettings.socialLinks?.tiktokEnabled),
    youtube: restaurantSettings.socialLinks?.youtube || '',
    youtubeEnabled: Boolean(restaurantSettings.socialLinks?.youtubeEnabled),
    telegram: restaurantSettings.socialLinks?.telegram || '',
    telegramEnabled: Boolean(restaurantSettings.socialLinks?.telegramEnabled),
  }));

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [warnMsg, setWarnMsg] = useState('');

  useEffect(() => {
    setSocial({
      facebook: restaurantSettings.socialLinks?.facebook || '',
      facebookEnabled: Boolean(restaurantSettings.socialLinks?.facebookEnabled),
      instagram: restaurantSettings.socialLinks?.instagram || '',
      instagramEnabled: Boolean(restaurantSettings.socialLinks?.instagramEnabled),
      tiktok: restaurantSettings.socialLinks?.tiktok || '',
      tiktokEnabled: Boolean(restaurantSettings.socialLinks?.tiktokEnabled),
      youtube: restaurantSettings.socialLinks?.youtube || '',
      youtubeEnabled: Boolean(restaurantSettings.socialLinks?.youtubeEnabled),
      telegram: restaurantSettings.socialLinks?.telegram || '',
      telegramEnabled: Boolean(restaurantSettings.socialLinks?.telegramEnabled),
    });
  }, [restaurantSettings.socialLinks]);

  const rows: Array<{
    key: 'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'telegram';
    enabledKey:
      | 'facebookEnabled'
      | 'instagramEnabled'
      | 'tiktokEnabled'
      | 'youtubeEnabled'
      | 'telegramEnabled';
    label: string;
    placeholder: string;
    badgeClass: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'facebook',
      enabledKey: 'facebookEnabled',
      label: 'Facebook',
      placeholder: 'https://facebook.com/...',
      badgeClass: 'bg-[#1877F2] text-white',
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
        </svg>
      ),
    },
    {
      key: 'instagram',
      enabledKey: 'instagramEnabled',
      label: 'Instagram',
      placeholder: 'https://instagram.com/...',
      badgeClass: 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white',
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zm5.25-2.05a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z" />
        </svg>
      ),
    },
    {
      key: 'tiktok',
      enabledKey: 'tiktokEnabled',
      label: 'TikTok',
      placeholder: 'https://tiktok.com/@...',
      badgeClass: 'bg-black text-white',
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.23 8.23 0 0 0 4.76 1.5v-3.4a4.85 4.85 0 0 1-1-.22z" />
        </svg>
      ),
    },
    {
      key: 'youtube',
      enabledKey: 'youtubeEnabled',
      label: 'YouTube',
      placeholder: 'https://youtube.com/...',
      badgeClass: 'bg-[#FF0000] text-white',
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M23.5 6.2a3.01 3.01 0 0 0-2.12-2.13C19.52 3.56 12 3.56 12 3.56s-7.52 0-9.38.51A3.01 3.01 0 0 0 .5 6.2C0 8.07 0 12 0 12s0 3.93.5 5.8a3.01 3.01 0 0 0 2.12 2.13c1.86.51 9.38.51 9.38.51s7.52 0 9.38-.51a3.01 3.01 0 0 0 2.12-2.13c.5-1.87.5-5.8.5-5.8s0-3.93-.5-5.8zM9.6 15.56V8.44L15.82 12 9.6 15.56z" />
        </svg>
      ),
    },
    {
      key: 'telegram',
      enabledKey: 'telegramEnabled',
      label: 'Telegram',
      placeholder: 'https://t.me/...',
      badgeClass: 'bg-[#26A5E4] text-white',
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
        </svg>
      ),
    },
  ];

  const hasMissingEnabledUrl = rows.some(
    (r) => Boolean(social[r.enabledKey]) && !String(social[r.key] || '').trim()
  );

  const handleSaveSocial = async () => {
    setSavedMsg('');
    setWarnMsg('');

    const missing = rows.find(
      (r) => Boolean(social[r.enabledKey]) && !String(social[r.key] || '').trim()
    );
    if (missing) {
      setWarnMsg(`${missing.label}: ${t('حط اللينك الأول', 'Please add the link first')}`);
    }

    const cleaned: SocialLinks = {
      facebook: (social.facebook || '').trim(),
      facebookEnabled: Boolean(social.facebookEnabled),
      instagram: (social.instagram || '').trim(),
      instagramEnabled: Boolean(social.instagramEnabled),
      tiktok: (social.tiktok || '').trim(),
      tiktokEnabled: Boolean(social.tiktokEnabled),
      youtube: (social.youtube || '').trim(),
      youtubeEnabled: Boolean(social.youtubeEnabled),
      telegram: (social.telegram || '').trim(),
      telegramEnabled: Boolean(social.telegramEnabled),
    };

    setSaving(true);
    try {
      updateRestaurantSettings({ socialLinks: cleaned });
      await apiFetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facebook_enabled: cleaned.facebookEnabled ? 1 : 0,
          facebook_url: cleaned.facebook,
          instagram_enabled: cleaned.instagramEnabled ? 1 : 0,
          instagram_url: cleaned.instagram,
          tiktok_enabled: cleaned.tiktokEnabled ? 1 : 0,
          tiktok_url: cleaned.tiktok,
          youtube_enabled: cleaned.youtubeEnabled ? 1 : 0,
          youtube_url: cleaned.youtube || '',
          telegram_enabled: cleaned.telegramEnabled ? 1 : 0,
          telegram_url: cleaned.telegram || '',
        }),
      });
      await saveConfigToServer({ socialLinks: cleaned });
      setSavedMsg(t('تم حفظ إعدادات التواصل الاجتماعي بنجاح!', 'Social media settings saved!'));
      window.setTimeout(() => setSavedMsg(''), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
          <Globe className="h-4.5 w-4.5 text-[#9C6F14]" />
          <span>{t('التواصل الاجتماعي', 'Social Media Links')}</span>
        </h2>
        <span className="text-[11px] font-bold text-[#12100E]/60">
          {t('تظهر الأيقونة فقط عند التفعيل وإدخال الرابط', 'Shown only when enabled with a valid URL')}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {rows.map((r) => {
          const isEnabled = Boolean(social[r.enabledKey]);
          const val = String(social[r.key] || '');
          const emptyWhileEnabled = isEnabled && !val.trim();

          return (
            <div
              key={r.key}
              className="space-y-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${r.badgeClass}`}>
                    {r.icon}
                  </span>
                  <span className="text-xs font-black text-[#12100E]">{r.label}</span>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold">
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setSocial((prev) => ({ ...prev, [r.enabledKey]: checked }));
                      if (!checked) setWarnMsg('');
                    }}
                    className="h-4 w-4 accent-[#0D0C0B]"
                  />
                  <span className={isEnabled ? 'text-[#1B6B3A]' : 'text-[#12100E]/55'}>
                    {isEnabled ? t('مفعّل', 'ON') : t('معطّل', 'OFF')}
                  </span>
                </label>
              </div>

              <input
                type="url"
                dir="ltr"
                value={val}
                onChange={(e) => {
                  const nextUrl = e.target.value;
                  setSocial((prev) => ({ ...prev, [r.key]: nextUrl }));
                }}
                placeholder={r.placeholder}
                className="gb-input text-left"
              />

              {emptyWhileEnabled && (
                <p className="text-xs font-extrabold text-[#9E1C22]">
                  {t('حط اللينك الأول', 'Add link first')}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {(warnMsg || hasMissingEnabledUrl) && (
        <p className="rounded-xl border border-amber-400/50 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-900">
          {warnMsg || t('تنبيه: حط اللينك الأول لأي منصة مفعلة علشان تظهر للعملاء.', 'Warning: add the link first for enabled platforms.')}
        </p>
      )}
      {savedMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{savedMsg}</p>}

      <button
        type="button"
        disabled={saving}
        onClick={handleSaveSocial}
        className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-xs font-black text-[#D4A43A] disabled:opacity-60"
      >
        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        <span>{t('حفظ روابط التواصل الاجتماعي', 'Save Social Links')}</span>
      </button>
    </div>
  );
}
