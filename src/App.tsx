import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, X } from 'lucide-react';
import AuthModal from './components/AuthModal';
import FoodRatingModal from './components/FoodRatingModal';
import ProductModal from './components/ProductModal';
import PushPermissionBanner from './components/PushPermissionBanner';
import SplashScreen from './components/SplashScreen';
import TopHeader from './components/TopHeader';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import AccountPage from './pages/AccountPage';
import AdminLoginPage from './pages/AdminLoginPage';
import AdminPage from './pages/AdminPage';
import BranchesPage from './pages/BranchesPage';
import CartCheckoutPage from './pages/CartCheckoutPage';
import CashierPage from './pages/CashierPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import MenuPage from './pages/MenuPage';
import OrdersPage from './pages/OrdersPage';
import QrPage from './pages/QrPage';
import TableBookingPage from './pages/TableBookingPage';
import DeliveryCashierPage from './pos/DeliveryCashierPage';
import HallCashierPage from './pos/HallCashierPage';
import KdsKitchenPage from './suite/KdsKitchenPage';
import OnlineOrderTrackPage from './suite/OnlineOrderTrackPage';
import { CustomerReviewPage, OnlineReservationPage } from './suite/OnlineReserveReviewPages';
import { StoreProvider, useStore } from './store/useStore';
import { AppPage, CategoryId, MenuItem, Order } from './types';
import { buildMenuTargetKey } from './utils/qrExport';

function resolveInitialPage(): AppPage {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin';
  if (path === '/admin-login') return 'admin-login';
  if (path === '/cashier') return 'cashier';
  if (path === '/hall-cashier') return 'hall-cashier';
  if (path === '/delivery-cashier') return 'delivery-cashier';
  if (path === '/cashier-login') return 'cashier-login';
  if (path === '/login') return 'login';
  if (path === '/menu') return 'menu';
  if (path === '/branches') return 'branches';
  if (path === '/reservations') return 'reservations';
  if (path === '/cart') return 'cart';
  if (path === '/orders') return 'orders';
  if (path === '/account') return 'account';
  if (path === '/qr') return 'qr';
  if (path === '/kitchen' || path === '/kds') return 'kitchen';
  if (path === '/order-online') return 'order-online';
  if (path === '/track') return 'track';
  if (path === '/reserve') return 'reserve';
  if (path === '/review') return 'review';

  const hash = window.location.hash.replace('#', '').split('?')[0];
  if (
    hash === 'login' ||
    hash === 'menu' ||
    hash === 'branches' ||
    hash === 'reservations' ||
    hash === 'cart' ||
    hash === 'orders' ||
    hash === 'account' ||
    hash === 'cashier' ||
    hash === 'hall-cashier' ||
    hash === 'delivery-cashier' ||
    hash === 'admin' ||
    hash === 'admin-login' ||
    hash === 'cashier-login' ||
    hash === 'qr' ||
    hash === 'kitchen' ||
    hash === 'kds' ||
    hash === 'order-online' ||
    hash === 'track' ||
    hash === 'reserve' ||
    hash === 'review'
  ) {
    return hash;
  }
  return 'home';
}

function getInitialCategoryFromUrl(): CategoryId | 'all' {
  const searchParams = new URLSearchParams(window.location.search);
  const hashQuery = window.location.hash.includes('?')
    ? new URLSearchParams(window.location.hash.split('?')[1])
    : null;
  return searchParams.get('category') || hashQuery?.get('category') || 'all';
}

function AppShell() {
  const {
    currentUser,
    isGuestSession,
    authReady,
    needsNameCompletion,
    completeProfileName,
    addToCart,
    branches,
    categories,
    myOrders,
    liveAlerts,
    dismissAlert,
    submitOrderFoodRating,
    promptedRatingIds,
    markOrderRatingPrompted,
    setPreselectedBranchId,
    recordQrScan,
    recordMenuLinkOpen,
  } = useStore();
  const { t } = useLanguage();
  const [showSplash, setShowSplash] = useState(true);
  const [activePage, setActivePage] = useState<AppPage>(resolveInitialPage);
  const [menuCategory, setMenuCategory] = useState<CategoryId | 'all'>(getInitialCategoryFromUrl);
  const [selectedProduct, setSelectedProduct] = useState<MenuItem | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [ratingOrder, setRatingOrder] = useState<Order | null>(null);
  const [dismissedRatingIds, setDismissedRatingIds] = useState<Record<string, boolean>>({});
  const [loginNotice, setLoginNotice] = useState('');
  const [completeNameInput, setCompleteNameInput] = useState('');
  const [completeWaInput, setCompleteWaInput] = useState('');
  const [completeError, setCompleteError] = useState('');
  const [completingProfile, setCompletingProfile] = useState(false);

  const isAdminPortalRoute =
    activePage === 'admin' || activePage === 'admin-login' || activePage === 'cashier-login';
  const isSecretLoginRoute =
    activePage === 'admin-login' ||
    activePage === 'cashier-login' ||
    (activePage === 'admin' && (!currentUser || currentUser.role === 'customer'));
  const showLoginGate =
    !isAdminPortalRoute && authReady && ((!currentUser && !isGuestSession) || activePage === 'login');

  // Parse deep-linked /menu?branch=...&category=...&qr=... & track real scans/opens once on load
  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '');
    const searchParams = new URLSearchParams(window.location.search);
    const hashQuery = window.location.hash.includes('?')
      ? new URLSearchParams(window.location.hash.split('?')[1])
      : null;

    const branchParam = searchParams.get('branch') || hashQuery?.get('branch') || '';
    const categoryParam = searchParams.get('category') || hashQuery?.get('category') || '';
    const qrParam = searchParams.get('qr') || hashQuery?.get('qr') || '';

    let resolvedBranchId = '';
    if (branchParam) {
      const normalized = branchParam.toLowerCase();
      const matched = branches.find(
        (b) =>
          b.id.toLowerCase() === normalized ||
          (b.nameEn && b.nameEn.toLowerCase().includes(normalized)) ||
          b.name.includes(branchParam)
      );
      resolvedBranchId = matched ? matched.id : branchParam;
      setPreselectedBranchId(resolvedBranchId);
    }

    if (categoryParam) {
      const normalizedCat = categoryParam.toLowerCase();
      const matchedCat = categories.find(
        (c) =>
          c.id.toLowerCase() === normalizedCat ||
          c.nameEn.toLowerCase().includes(normalizedCat) ||
          c.name.includes(categoryParam)
      );
      if (matchedCat) {
        setMenuCategory(matchedCat.id);
      } else {
        setMenuCategory(categoryParam);
      }
    }

    const sessionTrackedKey = `gb_tracked_${path}_${window.location.search}_${window.location.hash}`;
    if (!sessionStorage.getItem(sessionTrackedKey)) {
      if (qrParam) {
        recordQrScan(qrParam);
        sessionStorage.setItem(sessionTrackedKey, '1');
      } else if (path === '/menu' || branchParam || categoryParam) {
        const key = resolvedBranchId
          ? buildMenuTargetKey('branch', resolvedBranchId)
          : categoryParam
          ? buildMenuTargetKey('category', categoryParam)
          : 'all';
        recordMenuLinkOpen(key);
        sessionStorage.setItem(sessionTrackedKey, '1');
      }
    }
    const googleAuthParam = searchParams.get('google_auth');
    if (googleAuthParam) {
      setLoginNotice(t('تعذر تسجيل الدخول بجوجل، حاول مرة أخرى.', 'Google sign-in could not be completed.'));
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('google_auth');
      window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
    }

    // Run only once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dynamically inject noindex, nofollow on secret staff login pages
  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (isSecretLoginRoute) {
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'robots';
        document.head.appendChild(meta);
      }
      meta.content = 'noindex, nofollow';
    } else if (meta) {
      meta.remove();
    }
  }, [isSecretLoginRoute]);

  // Auto-open post-delivery food rating popup ONCE per delivered order
  useEffect(() => {
    const candidate = myOrders.find(
      (o) =>
        o.status === 'delivered' &&
        !o.isRated &&
        !dismissedRatingIds[o.id] &&
        !promptedRatingIds.includes(o.id)
    );
    if (
      candidate &&
      !ratingOrder &&
      activePage !== 'admin' &&
      activePage !== 'cashier' &&
      !isSecretLoginRoute &&
      !showLoginGate
    ) {
      setRatingOrder(candidate);
      markOrderRatingPrompted(candidate.id);
    }
  }, [
    myOrders,
    dismissedRatingIds,
    promptedRatingIds,
    markOrderRatingPrompted,
    ratingOrder,
    activePage,
    isSecretLoginRoute,
    showLoginGate,
  ]);

  useEffect(() => {
    if (liveAlerts.length === 0) return;
    const timer = window.setTimeout(() => {
      const oldest = liveAlerts[liveAlerts.length - 1];
      if (oldest) dismissAlert(oldest.id);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [liveAlerts, dismissAlert]);

  const navigate = (page: AppPage, categoryFilter?: CategoryId | 'all') => {
    if (categoryFilter) {
      setMenuCategory(categoryFilter);
    }
    setActivePage(page);
    const nextPath = page === 'home' ? '/' : `/${page}`;
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    if (currentPath !== nextPath || window.location.hash) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPopState = () => {
      setActivePage(resolveInitialPage());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!authReady || !currentUser) return;
    if (activePage === 'login') {
      if (currentUser.role === 'admin' || (currentUser.role as string) === 'owner') {
        navigate('admin');
      } else if (currentUser.role === 'hall_cashier') {
        navigate('hall-cashier');
      } else if (currentUser.role === 'delivery_cashier') {
        navigate('delivery-cashier');
      } else if (currentUser.role === 'cashier' || currentUser.role === 'delivery') {
        navigate('cashier');
      } else {
        navigate('menu');
      }
    }
  }, [authReady, currentUser, activePage]);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#FAF6EE] text-[#12100E]">
      {showSplash && !isSecretLoginRoute && (
        <SplashScreen onComplete={() => setShowSplash(false)} />
      )}

      {!isSecretLoginRoute && !showLoginGate && authReady && (
        <>
          <TopHeader
            activePage={activePage}
            onNavigate={(p) => navigate(p)}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
          <PushPermissionBanner />
        </>
      )}

      {showLoginGate && !showSplash ? (
        <LoginPage
          initialNotice={loginNotice}
          onSuccess={(user) => {
            setLoginNotice('');
            if (user.role === 'admin' || (user.role as string) === 'owner') {
              navigate('admin');
            } else if (user.role === 'hall_cashier') {
              navigate('hall-cashier');
            } else if (user.role === 'delivery_cashier') {
              navigate('delivery-cashier');
            } else if (user.role === 'cashier' || user.role === 'delivery') {
              navigate('cashier');
            } else {
              navigate('menu');
            }
          }}
          onGuestContinue={() => {
            setLoginNotice('');
            navigate('menu');
          }}
          onNavigate={(p) => navigate(p)}
        />
      ) : (
        <main
          className={
            isSecretLoginRoute
              ? 'mx-auto w-full max-w-md px-4 py-10'
              : 'mx-auto w-full max-w-6xl px-3 pt-4 pb-24 sm:px-6 md:pt-6 md:pb-12'
          }
        >
          {(!authReady && !isSecretLoginRoute) ? null : (
            <>
              {activePage === 'home' && (
                <HomePage
                  onNavigate={navigate}
                  onSelectProduct={(prod) => setSelectedProduct(prod)}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              )}
              {activePage === 'menu' && (
                <MenuPage
                  initialCategory={menuCategory}
                  onSelectProduct={(prod) => setSelectedProduct(prod)}
                  onNavigate={(p) => navigate(p)}
                />
              )}
              {activePage === 'reservations' && <TableBookingPage />}
              {activePage === 'branches' && <BranchesPage onNavigate={(p) => navigate(p)} />}
              {activePage === 'cart' && (
                <CartCheckoutPage
                  onNavigate={(p) => navigate(p)}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              )}
              {activePage === 'orders' && (
                <OrdersPage
                  onNavigate={(p) => navigate(p)}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onRateOrder={(ord) => setRatingOrder(ord)}
                />
              )}
              {activePage === 'account' && (
                <AccountPage
                  onNavigate={(p) => navigate(p)}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              )}
              {activePage === 'cashier' && (
                <CashierPage
                  onOpenAuth={() => navigate('cashier-login')}
                  onNavigate={(p) => navigate(p)}
                />
              )}
              {activePage === 'hall-cashier' && (
                <HallCashierPage onNavigate={(p) => navigate(p)} />
              )}
              {activePage === 'delivery-cashier' && (
                <DeliveryCashierPage onNavigate={(p) => navigate(p)} />
              )}
              {activePage === 'admin' &&
                (!currentUser || currentUser.role === 'customer' ? (
                  <AdminLoginPage portalType="admin" onNavigate={(p) => navigate(p)} />
                ) : (
                  <AdminPage
                    onOpenAuth={() => navigate('admin')}
                    onNavigate={(p) => navigate(p)}
                  />
                ))}
              {(activePage === 'admin-login' || activePage === 'cashier-login') && (
                <AdminLoginPage
                  portalType={activePage === 'cashier-login' ? 'cashier' : 'admin'}
                  onNavigate={(p) => navigate(p)}
                />
              )}
              {activePage === 'qr' && <QrPage />}
              {(activePage === 'kitchen' || activePage === 'kds') && (
                <KdsKitchenPage onNavigate={(p) => navigate(p)} />
              )}
              {activePage === 'order-online' && (
                <OnlineOrderTrackPage initialMode="order" onNavigate={(p) => navigate(p)} />
              )}
              {activePage === 'track' && (
                <OnlineOrderTrackPage initialMode="track" onNavigate={(p) => navigate(p)} />
              )}
              {activePage === 'reserve' && <OnlineReservationPage />}
              {activePage === 'review' && <CustomerReviewPage />}
            </>
          )}
        </main>
      )}

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={(product, qty, note) => addToCart(product, qty, note)}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onNavigate={(p) => navigate(p)}
      />

      <FoodRatingModal
        order={ratingOrder}
        onClose={() => {
          if (ratingOrder) {
            setDismissedRatingIds((prev) => ({ ...prev, [ratingOrder.id]: true }));
            markOrderRatingPrompted(ratingOrder.id);
          }
          setRatingOrder(null);
        }}
        onSubmit={submitOrderFoodRating}
      />

      {/* Post-Google Mandatory Profile Name Completion Modal (#22) */}
      {currentUser && needsNameCompletion && !isSecretLoginRoute && !showSplash && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-6 text-[#12100E] shadow-2xl">
            <h2 className="text-lg font-black text-[#12100E]">
              {t('أهلاً بك! أكمل اسمك للمتابعة', 'Welcome! Complete your name to continue')}
            </h2>
            <p className="mt-1 text-xs font-semibold text-[#12100E]/65">
              {t(
                'تم ربط حسابك بجوجل بنجاح. اكتب اسمك كما تحب أن يظهر على طلباتك.',
                'Your Google account is linked. Enter your display name for orders.'
              )}
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCompleteError('');
                if (completeNameInput.trim().length < 2) {
                  setCompleteError(t('يرجى كتابة اسم من حرفين على الأقل.', 'Please enter at least 2 characters.'));
                  return;
                }
                setCompletingProfile(true);
                const res = await completeProfileName(completeNameInput.trim(), completeWaInput.trim() || undefined);
                setCompletingProfile(false);
                if (!res.ok) {
                  setCompleteError(res.error || t('تعذر الحفظ.', 'Save failed.'));
                } else {
                  setCompleteNameInput('');
                  setCompleteWaInput('');
                  if (activePage === 'login' || activePage === 'home') {
                    navigate('menu');
                  }
                }
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('اكتب اسمك', 'Your Name')} <span className="text-[#9E1C22]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={completeNameInput}
                  onChange={(e) => setCompleteNameInput(e.target.value)}
                  placeholder={t('مثال: محمد أحمد', 'e.g. Mohamed Ahmed')}
                  className="gb-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('رقم الواتساب (اختياري)', 'WhatsApp Number (Optional)')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={completeWaInput}
                  onChange={(e) => setCompleteWaInput(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="gb-input text-left font-mono-num"
                />
              </div>
              {completeError && <p className="text-xs font-bold text-[#9E1C22]">{completeError}</p>}
              <button
                type="submit"
                disabled={completingProfile}
                className="w-full rounded-xl bg-[#0D0C0B] py-3 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60"
              >
                {completingProfile ? t('جاري الحفظ...', 'Saving...') : t('حفظ ومتابعة', 'Save & Continue')}
              </button>
            </form>
          </div>
        </div>
      )}

      {!isSecretLoginRoute &&
        !(activePage === 'cashier' && currentUser?.role !== 'delivery') &&
        liveAlerts.length > 0 && (
          <div className="no-print pointer-events-none fixed bottom-20 left-3 right-3 z-50 space-y-2.5 sm:bottom-6 sm:left-6 sm:right-auto sm:w-96">
            {liveAlerts.slice(0, 4).map((alert) => {
              const isCancel = alert.type === 'order_cancelled';
              const isStatus = alert.type === 'order_status';
              return (
                <div
                  key={alert.id}
                  className={`pointer-events-auto flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs shadow-2xl transition ${
                    isCancel
                      ? 'border-[#9E1C22]/40 bg-[#FFFDF9] text-[#9E1C22]'
                      : isStatus
                      ? 'border-[#1B6B3A]/50 bg-[#0D0C0B] text-[#FAF6EE]'
                      : 'border-[#D4A43A]/55 bg-[#0D0C0B] text-[#FAF6EE]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (alert.targetPage) navigate(alert.targetPage);
                      dismissAlert(alert.id);
                    }}
                    className="flex flex-1 items-start gap-2.5 text-start"
                  >
                    {isCancel ? (
                      <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0" />
                    ) : isStatus ? (
                      <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#4ADE80]" />
                    ) : (
                      <Bell className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#D4A43A]" />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-black leading-snug">{alert.title}</p>
                      <p className="text-[11px] font-medium opacity-80 leading-snug">
                        {alert.detail}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissAlert(alert.id)}
                    className="rounded-lg p-1 opacity-70 hover:bg-white/10 hover:opacity-100"
                    aria-label={t('إغلاق الإشعار', 'Dismiss notification')}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <StoreProvider>
        <AppShell />
      </StoreProvider>
    </LanguageProvider>
  );
}
