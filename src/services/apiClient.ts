import type {
  AnalyticsFilters,
  AppSettings,
  AuthUser,
  CatalogosMeta,
  CustomerHistoryResponse,
  CustomerLastPurchasesQuery,
  CustomerLastPurchasesResponse,
  DashboardMetrics,
  OrderFilters,
  OrdersPagedResponse,
  OrigemPedido,
  OverviewAnalyticsResponse,
  PedidoDetalhe,
  SalesDashboardResponse,
  TopCustomersResponse,
  UserRole,
} from '../types/erp';

// Token mantido exclusivamente em memória JS (nunca em localStorage/sessionStorage)
let authTokenInMemory: string | null = null;

export function setAuthToken(token: string | null): void {
  authTokenInMemory = token;
}

export function getAuthToken(): string | null {
  return authTokenInMemory;
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (authTokenInMemory) {
    headers.set('Authorization', `Bearer ${authTokenInMemory}`);
  }

  const res = await fetch(path, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let message = `Erro HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // ignora parse se corpo não for JSON
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

function buildFilterQueryString(filters: OrderFilters, extra?: Record<string, string>): string {
  const params = new URLSearchParams();
  const entries = Object.entries(filters) as Array<[string, string | number | undefined]>;
  for (const [k, v] of entries) {
    if (v !== undefined && v !== '' && v !== 'todas' && v !== 'todos') {
      params.set(k, String(v));
    }
  }
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      params.set(k, v);
    }
  }
  return params.toString();
}

function buildAnalyticsQueryString(filters: AnalyticsFilters): string {
  const params = new URLSearchParams();
  if (filters.dataInicio) params.set('dataInicio', filters.dataInicio);
  if (filters.dataFim) params.set('dataFim', filters.dataFim);
  if (filters.lojaId && filters.lojaId !== 'todas') params.set('lojaId', String(filters.lojaId));
  if (filters.situacao && filters.situacao !== 'todas') params.set('situacao', filters.situacao);
  if (filters.statusId && filters.statusId !== 'todos') params.set('statusId', String(filters.statusId));
  if (filters.vendedorId && filters.vendedorId !== 'todos') params.set('vendedorId', String(filters.vendedorId));
  if (filters.clienteBusca?.trim()) params.set('clienteBusca', filters.clienteBusca.trim());
  if (filters.produtoBusca?.trim()) params.set('produtoBusca', filters.produtoBusca.trim());
  if (filters.pedidoNumero?.trim()) params.set('pedidoNumero', filters.pedidoNumero.trim());
  if (filters.granularity) params.set('granularity', filters.granularity);
  if (filters.inactiveDays) params.set('inactiveDays', String(filters.inactiveDays));
  if (filters.billingStatuses !== undefined) {
    params.set('billingStatuses', filters.billingStatuses.join(','));
  }
  return params.toString();
}

export const apiClient = {
  getAuthStatus: () =>
    apiRequest<{ setupRequired: boolean; controplanEnabled?: boolean; appName: string }>('/api/auth/status'),

  setupAdmin: (payload: { username: string; name: string; password: string }) =>
    apiRequest<{ user: AuthUser; token: string; expiresAt: string }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { username: string; password: string }) =>
    apiRequest<{ user: AuthUser; token: string; expiresAt: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => apiRequest<{ user: AuthUser }>('/api/auth/me'),

  getCatalogs: () => apiRequest<CatalogosMeta>('/api/meta/catalogs'),

  getDashboardMetrics: (filters: OrderFilters) => {
    const qs = buildFilterQueryString(filters);
    return apiRequest<DashboardMetrics>(`/api/dashboard/metrics${qs ? `?${qs}` : ''}`);
  },

  getOverviewAnalytics: (filters: AnalyticsFilters) => {
    const qs = buildAnalyticsQueryString(filters);
    return apiRequest<OverviewAnalyticsResponse>(`/api/analytics/overview${qs ? `?${qs}` : ''}`);
  },

  getSalesDashboardAnalytics: (filters: AnalyticsFilters) => {
    const qs = buildAnalyticsQueryString(filters);
    return apiRequest<SalesDashboardResponse>(`/api/analytics/sales${qs ? `?${qs}` : ''}`);
  },

  getTopCustomers: (filters: AnalyticsFilters) => {
    const qs = buildAnalyticsQueryString(filters);
    return apiRequest<TopCustomersResponse>(`/api/analytics/customers/top${qs ? `?${qs}` : ''}`);
  },

  getCustomersLastPurchases: (query: CustomerLastPurchasesQuery) => {
    const params = new URLSearchParams();
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.minInactiveDays && query.minInactiveDays > 0) {
      params.set('minInactiveDays', String(query.minInactiveDays));
    }
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortDir) params.set('sortDir', query.sortDir);
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    if (query.lojaId && query.lojaId !== 'todas') params.set('lojaId', String(query.lojaId));
    if (query.billingStatuses !== undefined) {
      params.set('billingStatuses', query.billingStatuses.join(','));
    }
    const qs = params.toString();
    return apiRequest<CustomerLastPurchasesResponse>(
      `/api/analytics/customers/last-purchases${qs ? `?${qs}` : ''}`,
    );
  },

  getCustomerHistory: (clienteId: number, billingStatuses?: string[]) => {
    const params = new URLSearchParams();
    if (billingStatuses !== undefined) {
      params.set('billingStatuses', billingStatuses.join(','));
    }
    const qs = params.toString();
    return apiRequest<CustomerHistoryResponse>(
      `/api/analytics/customers/${clienteId}/history${qs ? `?${qs}` : ''}`,
    );
  },

  getOrders: (filters: OrderFilters) => {
    const qs = buildFilterQueryString(filters);
    return apiRequest<OrdersPagedResponse>(`/api/orders${qs ? `?${qs}` : ''}`);
  },

  getOrderDetail: (origem: OrigemPedido, id: number) =>
    apiRequest<{ detail: PedidoDetalhe; dataSourceMode: 'sqlserver' | 'demo' }>(`/api/orders/${origem}/${id}`),

  downloadExport: async (
    filters: OrderFilters,
    format: 'xlsx' | 'csv',
    scope: 'orders_only' | 'orders_with_items' | 'consolidated_report',
  ): Promise<void> => {
    const qs = buildFilterQueryString(filters, { format, scope });
    const headers = new Headers();
    if (authTokenInMemory) {
      headers.set('Authorization', `Bearer ${authTokenInMemory}`);
    }
    const res = await fetch(`/api/export?${qs}`, { headers });
    if (!res.ok) {
      let msg = 'Falha ao gerar exportação.';
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) msg = body.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const ext = format === 'csv' ? 'csv' : 'xlsx';
    a.download = `pedidos_${scope}_${new Date().toISOString().slice(0, 10)}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getSettings: () => apiRequest<{ settings: AppSettings }>('/api/admin/settings'),

  updateSettings: (settings: Partial<AppSettings>) =>
    apiRequest<{ settings: AppSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  listUsers: () => apiRequest<{ users: AuthUser[] }>('/api/admin/users'),

  createUser: (payload: { username: string; name: string; email?: string; role: UserRole; password: string }) =>
    apiRequest<{ user: AuthUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUserStatus: (id: string, payload: { active: boolean; role?: UserRole }) =>
    apiRequest<{ user: AuthUser }>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  testSqlConnection: () =>
    apiRequest<{
      configured: boolean;
      reachable: boolean;
      message: string;
      serverTime?: string;
      controplanReachable?: boolean;
      controplanMessage?: string;
    }>('/api/admin/test-sql', { method: 'POST' }),
};
