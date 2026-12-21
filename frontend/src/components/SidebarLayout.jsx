import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  SlidersHorizontal,
  Layers,
  Grid2x2Check,
  Calculator,
  Sigma,
  Target,
  Sparkles,
  GitCompareArrows,
  Rocket,
  X,
  ShieldCheck,
} from 'lucide-react';
import SystemHealthBar from './SystemHealthBar';
import { extractApiError, getDashboard } from '../api/client';

export const AppContext = createContext({
  health: null,
  dashboardData: null,
  healthLoading: false,
  healthError: null,
  refreshVersion: 0,
  triggerRefresh: async () => {},
});

export function useAppContext() {
  return useContext(AppContext);
}

const NAV_GROUPS = [
  {
    phase: 'Overview',
    items: [
      {
        to: '/',
        label: '1. Dashboard',
        icon: LayoutDashboard,
        end: true,
      },
    ],
  },
  {
    phase: 'Phase 1 — Intelligence',
    items: [
      {
        to: '/criteria',
        label: '2. Data Kriteria',
        icon: SlidersHorizontal,
      },
      {
        to: '/alternatives',
        label: '3. Data Alternatif',
        icon: Layers,
      },
    ],
  },
  {
    phase: 'Phase 2 — Design',
    items: [
      {
        to: '/ahp',
        label: '4. Pembobotan AHP',
        icon: Grid2x2Check,
      },
      {
        to: '/saw',
        label: '5. Perhitungan SAW',
        icon: Calculator,
      },
      {
        to: '/wp',
        label: '6. Perhitungan WP',
        icon: Sigma,
      },
      {
        to: '/topsis',
        label: '7. Perhitungan TOPSIS',
        icon: Target,
      },
      {
        to: '/ahp-topsis',
        label: '8. Perhitungan AHP-TOPSIS',
        icon: Sparkles,
      },
    ],
  },
  {
    phase: 'Phase 3 — Choice',
    items: [
      {
        to: '/comparison',
        label: '9. Perbandingan Hasil',
        icon: GitCompareArrows,
      },
    ],
  },
  {
    phase: 'Phase 4 — Implementation',
    items: [
      {
        to: '/conclusion',
        label: '10. Kesimpulan',
        icon: Rocket,
      },
    ],
  },
];

/**
 * SidebarLayout provides:
 * - Responsive Simon's 4-Phase sidebar navigation (desktop persistent + mobile drawer)
 * - Shared AppContext (health, dashboardData, refreshVersion, triggerRefresh)
 * - Top SystemHealthBar
 * - Strict overflow-x-hidden page shell so only inner table wrappers scroll horizontally
 */
export default function SidebarLayout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dashboardData, setDashboardData] = useState(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  const fetchHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const data = await getDashboard();
      setDashboardData(data);
    } catch (err) {
      setHealthError(extractApiError(err, 'Gagal memuat status sistem.'));
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  const triggerRefresh = useCallback(async () => {
    setRefreshVersion((v) => v + 1);
    await fetchHealth();
  }, [fetchHealth]);

  const contextValue = useMemo(
    () => ({
      health: dashboardData?.health ?? null,
      dashboardData,
      healthLoading,
      healthError,
      refreshVersion,
      triggerRefresh,
    }),
    [dashboardData, healthLoading, healthError, refreshVersion, triggerRefresh]
  );

  const renderNavContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#2C3E50] text-white border-r border-[#2C3E50] shadow-lg">
      {/* Brand Header */}
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#4A90E2] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-sm">
            W6
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white tracking-tight truncate">
              Warungin DSS
            </div>
            <div className="text-[11px] text-[#D9E3F0]/80 truncate">
              Kelompok 6 · SPK MADM
            </div>
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
            className="p-1.5 rounded-md text-[#D9E3F0]/80 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Navigasi SPK">
        {NAV_GROUPS.map((group) => (
          <div key={group.phase}>
            <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#D9E3F0]/60">
              {group.phase}
            </div>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={() => isMobile && setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-all ${
                          isActive
                            ? 'bg-[#4A90E2] text-white font-semibold shadow-sm'
                            : 'text-[#D9E3F0]/85 hover:bg-white/10 hover:text-white font-medium'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isActive ? 'text-white stroke-[2.3]' : 'text-[#50E3C2]'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Architecture Footer Pill */}
      <div className="p-3.5 border-t border-white/10">
        <div className="rounded-lg bg-black/20 border border-white/10 px-3 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <ShieldCheck className="w-4 h-4 text-[#50E3C2] shrink-0" />
            <span>IEEE-754 float64 Engine</span>
          </div>
          <p className="mt-1 text-[11px] text-[#D9E3F0]/75 leading-snug">
            DBMS MySQL · MBMS FastAPI · UIMS React
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <AppContext.Provider value={contextValue}>
      <div className="min-h-screen bg-[#F5F5F5] text-[#333333] flex overflow-x-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
          {renderNavContent(false)}
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#2C3E50]/60 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-64 max-w-[80vw] h-full">
              {renderNavContent(true)}
            </aside>
          </div>
        )}

        {/* Main Shell */}
        <div className="flex-1 min-w-0 flex flex-col overflow-x-hidden">
          <SystemHealthBar
            health={dashboardData?.health ?? null}
            loading={healthLoading}
            error={healthError}
            onRefresh={triggerRefresh}
            onOpenMobileMenu={() => setMobileOpen(true)}
          />

          <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6">
            <div className="max-w-7xl mx-auto space-y-6">
              {children ?? <Outlet />}
            </div>
          </main>
        </div>
      </div>
    </AppContext.Provider>
  );
}
