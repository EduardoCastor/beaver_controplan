import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Database,
  DollarSign,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Package,
  Settings,
  ShoppingBag,
  Sun,
  X,
} from 'lucide-react';
import type { AuthUser } from '../../types/erp';
import { getEffectivePermissions, hasAnyFinancialPermission } from '../../utils/permissions';
import { openTvRoute } from '../../utils/tvSession';

export type ActivePage = 'overview' | 'dashboard' | 'orders' | 'products' | 'financial' | 'settings';

interface ErpShellProps {
  appName: string;
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
  user: AuthUser;
  onLogout: () => void;
  dataSourceMode: 'sqlserver' | 'demo';
  sqlServerMessage?: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  children: ReactNode;
}

const PAGE_TITLES: Record<ActivePage, string> = {
  overview: 'Visão Geral',
  dashboard: 'Dashboard de Vendas',
  orders: 'Pedidos de Venda',
  products: 'Produtos',
  financial: 'Gestão Financeira',
  settings: 'Administração',
};

export function ErpShell({
  appName,
  activePage,
  onNavigate,
  user,
  onLogout,
  dataSourceMode,
  sqlServerMessage,
  darkMode,
  onToggleDarkMode,
  children,
}: ErpShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const permissions = getEffectivePermissions(user);

  const allNavItems: Array<{
    id: ActivePage;
    label: string;
    icon: typeof BarChart3;
    allowed: boolean;
  }> = [
    { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard, allowed: permissions.overview },
    { id: 'dashboard', label: 'Dashboard de Vendas', icon: BarChart3, allowed: permissions.dashboard },
    { id: 'orders', label: 'Pedidos de Venda', icon: ShoppingBag, allowed: permissions.orders },
    {
      id: 'products',
      label: 'Produtos',
      icon: Package,
      allowed: permissions.productsSales || permissions.productsStockPurchase,
    },
    {
      id: 'financial',
      label: 'Gestão Financeira',
      icon: DollarSign,
      allowed: hasAnyFinancialPermission(permissions),
    },
    { id: 'settings', label: 'Administração', icon: Settings, allowed: permissions.admin },
  ];
  const navItems = allNavItems.filter((item) => item.allowed);

  function handleSelect(page: ActivePage) {
    onNavigate(page);
    setMobileOpen(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Backdrop mobile */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar lateral recolhível */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-200 lg:static ${
          collapsed ? 'w-[68px]' : 'w-60'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
          {!collapsed && (
            <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {appName}
            </span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Fechar menu"
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-2.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full h-10 px-3 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
          {!collapsed && (
            <div className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="font-medium text-slate-800 dark:text-slate-200 truncate">{user.name}</div>
              <div className="truncate">
                {user.groups && user.groups.length > 0
                  ? `${user.username} · ${user.groups.join(', ')}`
                  : `${user.username} · ${user.role === 'admin' ? 'Administrador' : user.role === 'gestor' ? 'Gestor' : 'Consulta'}`}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            title={collapsed ? 'Sair' : undefined}
            className={`w-full h-9 px-3 rounded-lg flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Encerrar Sessão</span>}
          </button>
        </div>
      </aside>

      {/* Área Principal */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 lg:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                Gestão Comercial
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {PAGE_TITLES[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <Database className="w-3.5 h-3.5" />
              {dataSourceMode === 'sqlserver'
                ? 'Base da Empresa (Somente Leitura)'
                : 'Modo Demonstração'}
            </span>
            <button
              type="button"
              onClick={openTvRoute}
              className="hidden sm:inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Monitor className="w-4 h-4" />
              Painel da TV
            </button>
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Ativar tema claro' : 'Ativar tema escuro'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {dataSourceMode === 'demo' && (
          <div className="px-4 lg:px-6 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Modo Demonstração:</strong> {sqlServerMessage || 'Exibindo dados ilustrativos para visualização neste ambiente.'}
            </span>
            {permissions.admin && (
              <button
                type="button"
                onClick={() => handleSelect('settings')}
                className="font-medium underline underline-offset-2 hover:text-amber-950 dark:hover:text-white cursor-pointer whitespace-nowrap"
              >
                Verificar conexão em Administração
              </button>
            )}
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
