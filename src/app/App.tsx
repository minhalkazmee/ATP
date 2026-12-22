import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { AnimatePresence } from "./components/ui/MotionPresence";
import { Navbar } from "./components/Navbar";
import { HeroStrip } from "./components/HeroStrip";
import { CategoryTabs } from "./components/CategoryTabs";
import { InventorySections } from "./components/InventorySections";
import { FAQSection } from "./components/FAQSection";
import { Footer } from "./components/Footer";
import { WatchlistDrawer, loadPrefs, type WatchlistPrefs } from "./components/WatchlistDrawer";
import { ProfilePopup } from "./components/ProfilePopup";
import { useIdleEmailPrompt } from "./hooks/useIdleEmailPrompt";
import { fetchAllDeals, DealsData } from "./services/sunhubApi";
import { trackEvent, setTrackedEmail } from "./services/acTrack";
import { track, initScrollTracking, initTimeTracking } from "./services/analytics";
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Liquidation = lazy(() => import("./pages/Liquidation"));

const liquidationSubRoutes: Record<string, string> = {
  '/liquidation/residential-modules': 'liq-residential',
  '/liquidation/commercial-modules': 'liq-ci',
  '/liquidation/batteries': 'liq-batteries',
  '/liquidation/accessories': 'liq-accessories',
  '/liquidation/inverters': 'liq-inverters',
};
const liquidationCategoryRoutes: Record<string, 'residentialModules' | 'ciModules' | 'inverters' | 'batteries' | 'accessories'> = {
  '/liquidation/residential-modules': 'residentialModules',
  '/liquidation/commercial-modules': 'ciModules',
  '/liquidation/inverters': 'inverters',
  '/liquidation/batteries': 'batteries',
  '/liquidation/accessories': 'accessories',
  '/liquidation/accessories/pegasus': 'accessories',
};

const _path = window.location.pathname.toLowerCase().replace(/\/$/, "");
const isLiquidationRoute = _path === '/liquidation' || _path.startsWith('/liquidation/');
const inventoryRouteCategory = _path.match(/^\/inventory\/(solar-panels|inverters|storage|racking|accessories|diy|components|misc)$/)?.[1];

// Render dashboard/liquidation for their routes
if (window.location.pathname === '/dashboard' || isLiquidationRoute) {
  const root = document.getElementById('root');
  if (root) root.style.cssText = '';
}

const sectionIds = ["solar-panels", "inverters", "storage", "racking", "accessories", "diy", "components", "misc"];

const categoryLabels: Record<string, string> = {
  "solar-panels": "Solar Panels",
  "inverters": "Inverters",
  "storage": "Storage & Batteries",
  "racking": "Racking & Mounts",
  "accessories": "Solar Accessories",
  "diy": "DIY & Smart Energy",
  "components": "Components & Parts",
  "misc": "EV Charging & Misc",
};


export default function App() {
  if (window.location.pathname === '/dashboard') return <Suspense fallback={<div role="status" className="p-8">Loading dashboard…</div>}><Dashboard /></Suspense>;
  if (isLiquidationRoute) return <Suspense fallback={<div role="status" className="p-8">Loading liquidation deals…</div>}><Liquidation scrollTo={liquidationSubRoutes[_path]} focusCategory={liquidationCategoryRoutes[_path]} brand={_path === '/liquidation/accessories/pegasus' ? 'Pegasus' : undefined} /></Suspense>;
  const [activeTab, setActiveTab] = useState(inventoryRouteCategory || "solar-panels");
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [prefs, setPrefs] = useState<WatchlistPrefs>(loadPrefs);
  const isClickScroll = useRef(false);
  const inquireOpenRef = useRef(false);

  const [data, setData] = useState<DealsData>({
    panels: [], inverters: [], storage: [], racking: [], accessories: [], diy: [], components: [], misc: []
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Reset data on start to avoid duplicates on retry
      setData({
        panels: [], inverters: [], storage: [], racking: [], accessories: [], diy: [], components: [], misc: []
      });

      // Stream data page-by-page for each category
      await fetchAllDeals((key, items) => {
        setData(prev => ({
          ...prev,
          [key]: [...prev[key], ...items]
        }));
      });
    } catch (err: any) {
      console.error("API error:", err);
      setError(err.message || "Failed to fetch inventory");
    } finally {
      setLoading(false);
    }
  }, []);

  useIdleEmailPrompt(profileOpen, setProfileOpen, inquireOpenRef);

  useEffect(() => {
    loadData();
    const pageProps = {
      url:       window.location.href,
      referrer:  document.referrer || 'direct',
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
    };
    trackEvent('page_viewed', pageProps);
    track('page_view', pageProps);
    const cleanupScroll = initScrollTracking();
    const cleanupTime   = initTimeTracking();
    return () => { cleanupScroll(); cleanupTime(); };
  }, [loadData]);

  const refs: Record<string, React.RefObject<HTMLElement | null>> = {
    "solar-panels": useRef<HTMLElement>(null),
    inverters: useRef<HTMLElement>(null),
    storage: useRef<HTMLElement>(null),
    racking: useRef<HTMLElement>(null),
    accessories: useRef<HTMLElement>(null),
    diy: useRef<HTMLElement>(null),
    components: useRef<HTMLElement>(null),
    misc: useRef<HTMLElement>(null),
  };

  const handleTabClick = useCallback((id: string) => {
    if (inventoryRouteCategory && id !== inventoryRouteCategory) {
      window.location.assign(`/inventory/${id}`);
      return;
    }
    setActiveTab(id);
    const catProps = { category: id, label: categoryLabels[id] ?? id, timestamp: new Date().toISOString() };
    trackEvent('category_viewed', catProps);
    track('category_tab', catProps);
    isClickScroll.current = true;
    const el = document.getElementById(id);
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: y, behavior: "smooth" });
      setTimeout(() => {
        isClickScroll.current = false;
      }, 800);
    }
  }, []);

  useEffect(() => {
    const onScroll = () => {
      if (isClickScroll.current) return;
      const offset = 110;
      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(sectionIds[i]);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= offset) {
            setActiveTab(sectionIds[i]);
            return;
          }
        }
      }
      setActiveTab(sectionIds[0]);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>
      <Navbar onOpenWatchlist={() => setWatchlistOpen(true)} />
      {!prefs.focusMode && <HeroStrip data={data} loading={loading} error={error} title={inventoryRouteCategory ? `${categoryLabels[inventoryRouteCategory]} Inventory` : undefined} />}
      {!prefs.focusMode && <CategoryTabs active={activeTab} onTabClick={handleTabClick} />}
      <InventorySections refs={refs} data={data} loading={loading} error={error} onRetry={loadData} prefs={prefs} focusCategory={inventoryRouteCategory} onInquireOpenChange={v => { inquireOpenRef.current = v; }} />
      {!prefs.focusMode && <FAQSection />}
      <Footer />
      <WatchlistDrawer open={watchlistOpen} onClose={() => setWatchlistOpen(false)} prefs={prefs} onChange={setPrefs} />
      <AnimatePresence>
        {profileOpen && <ProfilePopup onClose={() => setProfileOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
