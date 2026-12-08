import { useEffect, useState } from 'react';
import { Bell, WifiOff, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

const PUSH_ASKED_KEY = 'gb_push_asked_v1';

export default function PushPermissionBanner() {
  const { t } = useLanguage();
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [showPrompt, setShowPrompt] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (Notification.permission !== 'default') return false;
    try {
      return localStorage.getItem(PUSH_ASKED_KEY) !== '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  const markAsked = () => {
    setShowPrompt(false);
    try {
      localStorage.setItem(PUSH_ASKED_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleAccept = async () => {
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(t('مطعم جيت بوئتك', 'Get Boatk Restaurant'), {
          body: t(
            'تم تفعيل الإشعارات بنجاح! هتصلك أحدث العروض وحالة طلباتك لحظياً.',
            'Notifications enabled! You will receive new offers and live delivery updates.'
          ),
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
        });
      }
    } catch {
      // ignore
    } finally {
      markAsked();
    }
  };

  return (
    <div className="no-print space-y-2">
      {isOffline && (
        <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-50 px-4 py-2 text-xs font-extrabold text-amber-950">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              {t(
                'أنت غير متصل بالإنترنت — يمكنك تصفح المنيو المحفوظ وسيتم المزامنة فور عودة الاتصال.',
                'You are offline — saved menu remains available and will sync once back online.'
              )}
            </span>
          </div>
        </div>
      )}

      {showPrompt && (
        <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4A43A]/40 bg-[#0D0C0B] px-4 py-3 text-xs text-[#FAF6EE] shadow-md">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#D4A43A]/15 text-[#D4A43A]">
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <p className="font-extrabold text-[#D4A43A]">
                  {t('عايز توصلك عروضنا الجديدة؟', 'Want to receive our new offers?')}
                </p>
                <p className="text-[11px] text-[#FAF6EE]/70">
                  {t(
                    'تنبيهات فورية للأصناف الجديدة، العروض، ولحظة خروج الدليفري ليك.',
                    'Instant alerts for new dishes, deals, and when your courier is on the way.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAccept}
                className="rounded-xl bg-[#D4A43A] px-3.5 py-2 text-xs font-extrabold text-[#0D0C0B] transition hover:bg-[#E5B84B]"
              >
                {t('أيوه، فعّل الإشعارات', 'Yes, Notify Me')}
              </button>
              <button
                type="button"
                onClick={markAsked}
                className="rounded-xl border border-[#FAF6EE]/20 px-3 py-2 text-xs font-bold text-[#FAF6EE]/75 hover:text-white"
              >
                {t('لاحقاً', 'Later')}
              </button>
              <button
                type="button"
                onClick={markAsked}
                className="rounded-lg p-1 text-[#FAF6EE]/50 hover:text-white"
                aria-label={t('إغلاق', 'Dismiss')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
