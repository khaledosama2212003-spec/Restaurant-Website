import { useEffect, useState } from 'react';
import AuthModal from './components/AuthModal';
import ProductModal from './components/ProductModal';
import SplashScreen from './components/SplashScreen';
import TopHeader from './components/TopHeader';
import AccountPage from './pages/AccountPage';
import AdminPage from './pages/AdminPage';
import BranchesPage from './pages/BranchesPage';
import CartCheckoutPage from './pages/CartCheckoutPage';
import CashierPage from './pages/CashierPage';
import HomePage from './pages/HomePage';
import MenuPage from './pages/MenuPage';
import OrdersPage from './pages/OrdersPage';
import QrPage from './pages/QrPage';
import { StoreProvider, useStore } from './store/useStore';
import { AppPage, CategoryId, MenuItem } from './types';

function AppShell() {
  const { addToCart } = useStore();
  // Splash screen renders ONLY once on initial website mount, never between route changes
  const [showSplash, setShowSplash] = useState(true);
  const [activePage, setActivePage] = useState<AppPage>(() => {
    const hash = window.location.hash.replace('#', '');
    if (
      hash === 'menu' ||
      hash === 'branches' ||
      hash === 'cart' ||
      hash === 'orders' ||
      hash === 'account' ||
      hash === 'cashier' ||
      hash === 'admin' ||
      hash === 'qr'
    ) {
      return hash;
    }
    return 'home';
  });
  const [menuCategory, setMenuCategory] = useState<CategoryId | 'all'>('all');
  const [selectedProduct, setSelectedProduct] = useState<MenuItem | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dir = 'rtl';
    document.documentElement.lang = 'ar';
  }, []);

  const navigate = (page: AppPage, categoryFilter?: CategoryId | 'all') => {
    if (categoryFilter) {
      setMenuCategory(categoryFilter);
    }
    setActivePage(page);
    window.location.hash = page === 'home' ? '' : page;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#12100E]">
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}

      <TopHeader
        activePage={activePage}
        onNavigate={(p) => navigate(p)}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <main className="mx-auto max-w-6xl px-4 pt-6 pb-24 sm:px-6 md:pb-12">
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
          />
        )}
        {activePage === 'account' && (
          <AccountPage
            onNavigate={(p) => navigate(p)}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}
        {activePage === 'cashier' && <CashierPage onOpenAuth={() => setAuthModalOpen(true)} />}
        {activePage === 'admin' && <AdminPage onOpenAuth={() => setAuthModalOpen(true)} />}
        {activePage === 'qr' && <QrPage />}
      </main>

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={(product, qty, note) => addToCart(product, qty, note)}
      />

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
