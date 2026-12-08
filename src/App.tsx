import { useEffect, useState } from 'react';
import { LoginScreen } from './components/auth/LoginScreen';
import { type ActivePage, ErpShell } from './components/layout/ErpShell';
import { DashboardPage } from './pages/DashboardPage';
import { OrdersPage } from './pages/OrdersPage';
import { SettingsPage } from './pages/SettingsPage';
import { apiClient, setAuthToken } from './services/apiClient';
import type { AppSettings, AuthUser, CatalogosMeta, OrderFilters } from './types/erp';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [appName, setAppName] = useState('Central de Pedidos — Alternativa & OPD');
  const [user, setUser] = useState<AuthUser | null>(null);

  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [catalogs, setCatalogs] = useState<CatalogosMeta | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [presetOrdersFilter, setPresetOrdersFilter] = useState<Partial<OrderFilters> | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    async function init() {
      try {
        const status = await apiClient.getAuthStatus();
        setSetupRequired(status.setupRequired);
        setAppName(status.appName);
      } catch {
        // fallback mantém valores padrão
      } finally {
        setBooting(false);
      }
    }
    void init();
  }, []);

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

  function handleAuthenticated(loggedUser: AuthUser) {
    setUser(loggedUser);
    setSetupRequired(false);
    void loadWorkspaceData();
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setCatalogs(null);
    setSettings(null);
    setActivePage('dashboard');
  }

  function handleOpenOrdersWithFilter(filters: Partial<OrderFilters>) {
    setPresetOrdersFilter(filters);
    setActivePage('orders');
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm text-slate-600 dark:text-slate-400">
        Inicializando Central de Pedidos...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        setupRequired={setupRequired}
        appName={appName}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <ErpShell
      appName={settings?.appName || appName}
      activePage={activePage}
      onNavigate={setActivePage}
      user={user}
      onLogout={handleLogout}
      dataSourceMode={catalogs?.dataSourceMode || 'demo'}
      sqlServerMessage={catalogs?.sqlServerMessage}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((v) => !v)}
    >
      {activePage === 'dashboard' && (
        <DashboardPage catalogs={catalogs} onOpenOrdersWithFilter={handleOpenOrdersWithFilter} />
      )}

      {activePage === 'orders' && (
        <OrdersPage
          catalogs={catalogs}
          settings={settings}
          initialPresetFilter={presetOrdersFilter}
          onConsumePresetFilter={() => setPresetOrdersFilter(null)}
        />
      )}

      {activePage === 'settings' && settings && (
        <SettingsPage
          user={user}
          settings={settings}
          catalogs={catalogs}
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
