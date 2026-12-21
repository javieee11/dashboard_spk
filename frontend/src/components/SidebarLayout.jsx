import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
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
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import SystemHealthBar from './SystemHealthBar';
import { extractApiError, getDashboard } from '../api/client';
import { useLanguage } from '../context/LanguageContext';

const SIDEBAR_STORAGE_KEY = 'spk_sidebar_collapsed';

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

const NAV_GROUPS_CONFIG = [
  {
    phaseKey: 'nav.phases.overview',
    items: [
      {
        to: '/',
        aliases: ['/'],
        labelKey: 'nav.items.dashboard',
        titleKey: 'nav.pageTitles.dashboard',
        icon: LayoutDashboard,
        end: true,
      },
    ],
  },
  {
    phaseKey: 'nav.phases.phase1',
    items: [
      {
        to: '/criteria',
        aliases: ['/criteria', '/kriteria'],
        labelKey: 'nav.items.criteria',
        titleKey: 'nav.pageTitles.criteria',
        icon: SlidersHorizontal,
      },
      {
        to: '/alternatives',
        aliases: ['/alternatives', '/alternatif'],
        labelKey: 'nav.items.alternatives',
        titleKey: 'nav.pageTitles.alternatives',
        icon: Layers,
      },
    ],
  },
  {
    phaseKey: 'nav.phases.phase2',
    items: [
      {
        to: '/ahp',
        aliases: ['/ahp'],
        labelKey: 'nav.items.ahp',
        titleKey: 'nav.pageTitles.ahp',
        icon: Grid2x2Check,
      },
      {
        to: '/saw',
        aliases: ['/saw'],
        labelKey: 'nav.items.saw',
        titleKey: 'nav.pageTitles.saw',
        icon: Calculator,
      },
      {
        to: '/wp',
        aliases: ['/wp'],
        labelKey: 'nav.items.wp',
        titleKey: 'nav.pageTitles.wp',
        icon: Sigma,
      },
      {
        to: '/topsis',
        aliases: ['/topsis'],
        labelKey: 'nav.items.topsis',
        titleKey: 'nav.pageTitles.topsis',
        icon: Target,
      },
      {
        to: '/ahp-topsis',
        aliases: ['/ahp-topsis'],
        labelKey: 'nav.items.ahpTopsis',
        titleKey: 'nav.pageTitles.ahpTopsis',
        icon: Sparkles,
      },
    ],
  },
  {
    phaseKey: 'nav.phases.phase3',
    items: [
      {
        to: '/comparison',
        aliases: ['/comparison', '/perbandingan'],
        labelKey: 'nav.items.comparison',
        titleKey: 'nav.pageTitles.comparison',
        icon: GitCompareArrows,
      },
    ],
  },
  {
    phaseKey: 'nav.phases.phase4',
    items: [
      {
        to: '/conclusion',
        aliases: ['/conclusion', '/kesimpulan'],
        labelKey: 'nav.items.conclusion',
        titleKey: 'nav.pageTitles.conclusion',
        icon: Rocket,
      },
    ],
  },
];

function getInitialCollapsed() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function SidebarLayout({ children }) {
  const { t } = useLanguage();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(getInitialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [railTooltip, setRailTooltip] = useState(null); // { label: string, top: number }

  const [dashboardData, setDashboardData] = useState(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // Ignore storage write errors
    }
    if (!collapsed) {
      setRailTooltip(null);
    }
  }, [collapsed]);

  // Close mobile drawer automatically on route change or Escape key
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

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

  const toggleDesktopSidebar = useCallback(() => {
    setCollapsed((prev) => !prev);
  }, []);

  const activeNavMeta = useMemo(() => {
    const cleanPath = location.pathname.replace(/\/+$/, '') || '/';
    for (const group of NAV_GROUPS_CONFIG) {
      for (const item of group.items) {
        if (item.aliases.includes(cleanPath)) {
          return {
            title: t(item.titleKey),
            phase: t(group.phaseKey),
            canonicalTo: item.to,
          };
        }
      }
    }
    return {
      title: t('nav.pageTitles.dashboard'),
      phase: t('nav.phases.overview'),
      canonicalTo: '/',
    };
  }, [location.pathname, t]);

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

  const handleRailEnter = (e, label, isRail) => {
    if (!isRail) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setRailTooltip({
      label,
      top: rect.top + rect.height / 2,
    });
  };

  const handleRailLeave = () => {
    setRailTooltip(null);
  };

  const renderSidebarInner = ({ isMobile = false, isCollapsed = false }) => {
    const isRail = !isMobile && isCollapsed;

    return (
      <div className="flex flex-col h-full w-full bg-spk-surface border-r border-spk-border select-none transition-colors duration-200">
        {/* Top Brand Header (Locked) */}
        <div
          className={`shrink-0 h-16 border-b border-spk-border flex items-center ${
            isRail ? 'justify-center px-2' : 'justify-between px-4'
          } gap-2`}
        >
          <div className={`flex items-center ${isRail ? 'justify-center' : 'gap-3 min-w-0'}`}>
            <div
              title="Warungin DSS — Kelompok 6"
              className="w-9 h-9 rounded-xl bg-[#8CB31D] text-[#0A0C09] flex items-center justify-center font-extrabold text-sm shrink-0 shadow-sm"
            >
              W6
            </div>
            {!isRail && (
              <div className="min-w-0">
                <div className="text-sm font-bold text-spk-text tracking-tight truncate">
                  Warungin DSS
                </div>
                <div className="text-[11px] text-spk-secondary truncate">
                  {t('nav.brandSubtitle')}
                </div>
              </div>
            )}
          </div>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label={t('nav.closeMenu')}
              className="p-1.5 rounded-lg text-spk-secondary hover:text-spk-text hover:bg-spk-elevated transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            !isRail && (
              <button
                type="button"
                onClick={toggleDesktopSidebar}
                title={t('nav.collapseSidebar')}
                aria-label={t('nav.collapseSidebar')}
                className="p-1.5 rounded-lg text-spk-secondary hover:text-spk-text hover:bg-spk-elevated border border-transparent hover:border-spk-border transition-all"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Collapsed Expand Button Strip */}
        {isRail && (
          <div className="shrink-0 px-2.5 pt-2.5 pb-1 flex justify-center">
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              onMouseEnter={(e) => handleRailEnter(e, t('nav.expandSidebar'), true)}
              onMouseLeave={handleRailLeave}
              aria-label={t('nav.expandSidebar')}
              title={t('nav.expandSidebar')}
              className="w-full py-1.5 rounded-lg flex items-center justify-center text-spk-secondary hover:text-spk-text hover:bg-spk-elevated border border-spk-border transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Middle Scrollable Navigation (flex-1 overflow-y-auto) */}
        <nav
          className={`flex-1 overflow-y-auto thin-scrollbar py-3 ${
            isRail ? 'px-2.5 space-y-3' : 'px-3 space-y-4'
          }`}
          aria-label={t('nav.ariaMain')}
        >
          {NAV_GROUPS_CONFIG.map((group, gIdx) => {
            const phaseLabel = t(group.phaseKey);
            return (
              <div key={group.phaseKey}>
                {isRail ? (
                  gIdx > 0 && <div className="my-2 border-t border-spk-border mx-1.5" />
                ) : (
                  <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-spk-muted truncate">
                    {phaseLabel}
                  </div>
                )}

                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const label = t(item.labelKey);
                    const cleanPath = location.pathname.replace(/\/+$/, '') || '/';
                    const aliasActive = item.aliases.includes(cleanPath);

                    return (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={item.end}
                          title={isRail ? label : undefined}
                          onMouseEnter={(e) => handleRailEnter(e, label, isRail)}
                          onMouseLeave={handleRailLeave}
                          onClick={() => {
                            if (isMobile) setMobileOpen(false);
                          }}
                          className={({ isActive }) => {
                            const active = isActive || aliasActive;
                            return `group flex items-center ${
                              isRail ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
                            } rounded-xl text-xs transition-all duration-200 ${
                              active
                                ? 'bg-[#8CB31D] text-[#0A0C09] font-bold shadow-sm'
                                : 'text-spk-secondary hover:bg-spk-elevated hover:text-spk-text font-medium'
                            }`;
                          }}
                        >
                          {({ isActive }) => {
                            const active = isActive || aliasActive;
                            return (
                              <>
                                <Icon
                                  className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                                    active
                                      ? 'text-[#0A0C09] stroke-[2.4]'
                                      : 'text-spk-accent group-hover:scale-105'
                                  }`}
                                />
                                {!isRail && <span className="truncate">{label}</span>}
                              </>
                            );
                          }}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Bottom Architecture Engine Footer (Locked) */}
        <div className="shrink-0 p-3 border-t border-spk-border">
          {isRail ? (
            <div
              onMouseEnter={(e) =>
                handleRailEnter(
                  e,
                  `${t('nav.engineTitle')} — ${t('nav.engineSubtitle')}`,
                  true
                )
              }
              onMouseLeave={handleRailLeave}
              title={`${t('nav.engineTitle')} — ${t('nav.engineSubtitle')}`}
              className="w-full py-2.5 rounded-xl bg-spk-inset border border-spk-borderaccent flex items-center justify-center"
            >
              <ShieldCheck className="w-4 h-4 text-spk-accent" />
            </div>
          ) : (
            <div className="rounded-xl bg-spk-inset border border-spk-borderaccent px-3 py-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-spk-text">
                <ShieldCheck className="w-4 h-4 text-spk-accent shrink-0" />
                <span className="truncate">{t('nav.engineTitle')}</span>
              </div>
              <p className="mt-1 text-[11px] text-spk-secondary leading-snug truncate">
                {t('nav.engineSubtitle')}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <AppContext.Provider value={contextValue}>
      <div className="min-h-screen bg-spk-canvas text-spk-text transition-colors duration-200">
        {/* Desktop Persistent Fixed 100% Viewport Sidebar */}
        <aside
          className={`hidden lg:flex fixed inset-y-0 left-0 z-30 h-screen flex-col transition-[width] duration-300 ease-in-out ${
            collapsed ? 'w-[80px]' : 'w-[268px]'
          }`}
        >
          {renderSidebarInner({ isMobile: false, isCollapsed: collapsed })}
        </aside>

        {/* Floating Unclipped Tooltip for Desktop Icon-Rail Mode */}
        {collapsed && railTooltip && (
          <div
            style={{ top: `${railTooltip.top}px`, left: '88px' }}
            className="hidden lg:block fixed z-50 -translate-y-1/2 pointer-events-none px-3 py-1.5 rounded-lg bg-spk-elevated text-spk-text border border-spk-borderaccent shadow-xl text-xs font-semibold whitespace-nowrap"
          >
            {railTooltip.label}
          </div>
        )}

        {/* Mobile & Tablet Slide-Over Backdrop */}
        <div
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
          className={`fixed inset-0 z-40 lg:hidden bg-black/55 backdrop-blur-[2px] transition-opacity duration-300 ${
            mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Mobile & Tablet Slide-Over Drawer */}
        <aside
          aria-hidden={!mobileOpen}
          className={`fixed inset-y-0 left-0 z-50 lg:hidden w-[276px] max-w-[85vw] h-screen flex flex-col shadow-2xl transition-transform duration-300 ease-in-out ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderSidebarInner({ isMobile: true, isCollapsed: false })}
        </aside>

        {/* Main Content Shell with Smooth Dynamic Left Margin */}
        <div
          className={`min-h-screen min-w-0 flex flex-col transition-[margin] duration-300 ease-in-out ${
            collapsed ? 'lg:ml-[80px]' : 'lg:ml-[268px]'
          }`}
        >
          <SystemHealthBar
            health={dashboardData?.health ?? null}
            loading={healthLoading}
            error={healthError}
            pageTitle={activeNavMeta.title}
            pagePhase={activeNavMeta.phase}
            sidebarCollapsed={collapsed}
            onToggleDesktopSidebar={toggleDesktopSidebar}
            onRefresh={triggerRefresh}
            onOpenMobileMenu={() => setMobileOpen(true)}
          />

          <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6">
            <div
              key={activeNavMeta.canonicalTo}
              className="max-w-7xl mx-auto space-y-6 animate-page-enter"
            >
              {children ?? <Outlet />}
            </div>
          </main>
        </div>
      </div>
    </AppContext.Provider>
  );
}
