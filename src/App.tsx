import { useCallback, useEffect, useState } from 'react';
import { LoginScreen } from './components/auth/LoginScreen';
import { type ActivePage, ErpShell } from './components/layout/ErpShell';
import { DashboardPage } from './pages/DashboardPage';
import { OrdersPage } from './pages/OrdersPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProductsPage } from './pages/ProductsPage';
import { SettingsPage } from './pages/SettingsPage';
import { FinancialPage } from './pages/FinancialPage';
import { TvBoardPage } from './pages/TvBoardPage';
import { apiClient, getAuthToken, setAuthToken } from './services/apiClient';
import type {
  AnalyticsFilters,
  AppSettings,
  AuthUser,
  CatalogosMeta,
  OrderFilters,
} from './types/erp';
import { getDateInputValue } from './utils/formatters';
import { getEffectivePermissions, getFirstAllowedPage, hasAnyFinancialPermission } from './utils/permissions';
import { clearTvSession, isTvRoute, readTvSession, saveTvSession } from './utils/tvSession';

function createInitialAnalyticsFilters(): AnalyticsFilters {
  return {
    dataInicio: getDateInputValue(-29),
    dataFim: getDateInputValue(0),
    lojaId: 'todas',
    situacao: 'todas',
    statusId: 'todos',
    vendedorId: 'todos',
    granularity: 'day',
    inactiveDays: 30,
  };
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [controplanEnabled, setControplanEnabled] = useState(false);
  const [appName, setAppName] = useState('Central de Pedidos — Alternativa & OPD');
  const [user, setUser] = useState<AuthUser | null>(null);

  const [activePage, setActivePage] = useState<ActivePage>('overview');
  const [catalogs, setCatalogs] = useState<CatalogosMeta | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [tvMode, setTvMode] = useState(() => isTvRoute());
  const [presetOrdersFilter, setPresetOrdersFilter] = useState<Partial<OrderFilters> | null>(null);
  const [analyticsFilters, setAnalyticsFilters] = useState<AnalyticsFilters>(() =>
    createInitialAnalyticsFilters(),
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', tvMode || darkMode);
  }, [darkMode, tvMode]);

  useEffect(() => {
    const syncTvRoute = () => setTvMode(isTvRoute());
    window.addEventListener('hashchange', syncTvRoute);
    return () => window.removeEventListener('hashchange', syncTvRoute);
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const status = await apiClient.getAuthStatus();
        setSetupRequired(status.setupRequired);
        setControplanEnabled(Boolean(status.controplanEnabled));
        setAppName(status.appName);

        if (isTvRoute()) {
          const saved = readTvSession();
          if (saved) {
            setAuthToken(saved.token);
            try {
              const me = await apiClient.getMe();
              setUser(me.user);
              try {
                const [catRes, setRes] = await Promise.all([apiClient.getCatalogs(), apiClient.getSettings()]);
                setCatalogs(catRes);
                setSettings(setRes.settings);
                setAppName(setRes.settings.appName);
                setDarkMode(setRes.settings.darkModeDefault);
              } catch {
                // O painel segue com o fuso padrão se os catálogos não carregarem.
              }
            } catch {
              clearTvSession();
              setAuthToken(null);
            }
          }
        }
      } catch {
        // fallback mantém valores padrão
      } finally {
        setBooting(false);
      }
    }
    void init();
  }, []);

  useEffect(() => {
    if (!tvMode || !user) return;
    const token = getAuthToken();
    if (token) saveTvSession(token);
  }, [tvMode, user]);

  async function loadWorkspaceData() {
    const [catRes, setRes] = await Promise.all([apiClient.getCatalogs(), apiClient.getSettings()]);
    setCatalogs(catRes);
    setSettings(setRes.settings);
    setAppName(setRes.settings.appName);
    setDarkMode(setRes.settings.darkModeDefault);
  }

  async function refreshCatalogs() {
    const catRes = await apiClient.getCatalogs();
    setCatalogs(catRes);
  }

  function handleAuthenticated(
    loggedUser: AuthUser,
    session?: { token: string; expiresAt: string },
  ) {
    if (session && isTvRoute()) saveTvSession(session.token, session.expiresAt);
    const perms = getEffectivePermissions(loggedUser);
    setUser(loggedUser);
    setSetupRequired(false);
    setActivePage(getFirstAllowedPage(perms));
    void loadWorkspaceData();
  }

  const handleLogout = useCallback(() => {
    clearTvSession();
    setAuthToken(null);
    setUser(null);
    setCatalogs(null);
    setSettings(null);
    setActivePage('overview');
  }, []);

  const permissions = getEffectivePermissions(user);

  function handleNavigate(page: ActivePage) {
    if (page === 'overview' && !permissions.overview) return;
    if (page === 'dashboard' && !permissions.dashboard) return;
    if (page === 'orders' && !permissions.orders) return;
    if (page === 'products' && !permissions.productsSales && !permissions.productsStockPurchase) return;
    if (page === 'financial' && !hasAnyFinancialPermission(permissions)) return;
    if (page === 'settings' && !permissions.admin) return;
    setActivePage(page);
  }

  function handleOpenOrdersWithFilter(filters: Partial<OrderFilters>) {
    if (!permissions.orders) return;
    setPresetOrdersFilter(filters);
    setActivePage('orders');
  }

  async function handleSaveDefaultBillingStatuses(codes: string[]) {
    if (!user || !permissions.admin) return;
    const res = await apiClient.updateSettings({ billingStatusCodesLoja1: codes });
    setSettings(res.settings);
  }

  function handleResetAnalyticsFilters() {
    setAnalyticsFilters(createInitialAnalyticsFilters());
  }

  const defaultBillingStatuses =
    settings?.billingStatusCodesLoja1 && settings.billingStatusCodesLoja1.length > 0
      ? settings.billingStatusCodesLoja1
      : ['CF', 'EN'];

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm text-slate-600 dark:text-slate-400">
        Inicializando Central de Pedidos...
      </div>
    );
  }

  if (user && tvMode) {
    return (
      <TvBoardPage
        appName={settings?.appName || appName}
        timezone={settings?.timezone || 'America/Sao_Paulo'}
        permissions={permissions}
        onSessionExpired={handleLogout}
      />
    );
  }

  if (!user) {
    return (
      <LoginScreen
        setupRequired={setupRequired}
        controplanEnabled={controplanEnabled}
        appName={appName}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <ErpShell
      appName={settings?.appName || appName}
      activePage={activePage}
      onNavigate={handleNavigate}
      user={user}
      onLogout={handleLogout}
      dataSourceMode={catalogs?.dataSourceMode || 'demo'}
      sqlServerMessage={catalogs?.sqlServerMessage}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((v) => !v)}
    >
      {activePage === 'overview' && permissions.overview && (
        <OverviewPage
          filters={analyticsFilters}
          catalogs={catalogs}
          defaultBillingStatuses={defaultBillingStatuses}
          isAdmin={permissions.admin}
          canOpenOrders={permissions.orders}
          timezone={settings?.timezone || 'America/Sao_Paulo'}
          onFiltersChange={setAnalyticsFilters}
          onResetFilters={handleResetAnalyticsFilters}
          onSaveDefaultBillingStatuses={handleSaveDefaultBillingStatuses}
          onOpenOrdersWithFilter={handleOpenOrdersWithFilter}
        />
      )}

      {activePage === 'dashboard' && permissions.dashboard && (
        <DashboardPage
          filters={analyticsFilters}
          catalogs={catalogs}
          defaultBillingStatuses={defaultBillingStatuses}
          isAdmin={permissions.admin}
          onFiltersChange={setAnalyticsFilters}
          onResetFilters={handleResetAnalyticsFilters}
          onSaveDefaultBillingStatuses={handleSaveDefaultBillingStatuses}
          onOpenOrdersWithFilter={handleOpenOrdersWithFilter}
        />
      )}

      {activePage === 'orders' && permissions.orders && (
        <OrdersPage
          catalogs={catalogs}
          settings={settings}
          canExport={permissions.export}
          initialPresetFilter={presetOrdersFilter}
          onConsumePresetFilter={() => setPresetOrdersFilter(null)}
        />
      )}

      {activePage === 'products' && (permissions.productsSales || permissions.productsStockPurchase) && (
        <ProductsPage
          catalogs={catalogs}
          defaultBillingStatuses={defaultBillingStatuses}
          isAdmin={permissions.admin}
          canViewSales={permissions.productsSales}
          canViewStockPurchase={permissions.productsStockPurchase}
          timezone={settings?.timezone || 'America/Sao_Paulo'}
          onSaveDefaultBillingStatuses={handleSaveDefaultBillingStatuses}
        />
      )}

      {activePage === 'financial' && hasAnyFinancialPermission(permissions) && (
        <FinancialPage
          permissions={permissions}
          catalogs={catalogs}
          timezone={settings?.timezone || 'America/Sao_Paulo'}
        />
      )}

      {activePage === 'settings' && permissions.admin && settings && (
        <SettingsPage
          user={user}
          settings={settings}
          catalogs={catalogs}
          controplanEnabled={controplanEnabled}
          onSettingsUpdated={(next) => {
            setSettings(next);
            setAppName(next.appName);
          }}
          onRefreshCatalogs={refreshCatalogs}
        />
      )}
    </ErpShell>
  );
}
