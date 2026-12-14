import { getAuthToken } from './apiClient';
import type {
  ProductPurchaseHistoryResponse,
  ProductPurchaseListQuery,
  ProductPurchasesResponse,
  ProductSaleHistoryResponse,
  ProductSalesListQuery,
  ProductSalesResponse,
  ProductStockDetailResponse,
  ProductStockListQuery,
  ProductStockResponse,
  ProductValidityDetailResponse,
  ProductValidityListQuery,
  ProductValidityResponse,
} from '../types/products';

async function productRequest<T>(path: string): Promise<T> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { headers });
  if (!res.ok) {
    let message = `Erro HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // ignora erro de parse caso corpo não seja JSON
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const productApiClient = {
  getPurchases: (query: ProductPurchaseListQuery) => {
    const params = new URLSearchParams();
    if (query.dataInicio) params.set('dataInicio', query.dataInicio);
    if (query.dataFim) params.set('dataFim', query.dataFim);
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.fornecedorId && query.fornecedorId !== 'todos') {
      params.set('fornecedorId', String(query.fornecedorId));
    }
    if (query.scope) params.set('scope', query.scope);
    if (query.includeWithoutPurchase) params.set('includeWithoutPurchase', 'true');
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortDir) params.set('sortDir', query.sortDir);
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    const qs = params.toString();
    return productRequest<ProductPurchasesResponse>(`/api/products/purchases${qs ? `?${qs}` : ''}`);
  },

  getProductPurchaseHistory: (produtoId: number) =>
    productRequest<ProductPurchaseHistoryResponse>(`/api/products/${produtoId}/purchases`),

  getSales: (query: ProductSalesListQuery) => {
    const params = new URLSearchParams();
    if (query.dataInicio) params.set('dataInicio', query.dataInicio);
    if (query.dataFim) params.set('dataFim', query.dataFim);
    if (query.lojaId && query.lojaId !== 'todas') params.set('lojaId', String(query.lojaId));
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.clienteBusca?.trim()) params.set('clienteBusca', query.clienteBusca.trim());
    if (query.minInactiveDays && query.minInactiveDays > 0) {
      params.set('minInactiveDays', String(query.minInactiveDays));
    }
    if (query.includeWithoutSales) params.set('includeWithoutSales', 'true');
    if (query.billingStatuses !== undefined) {
      params.set('billingStatuses', query.billingStatuses.join(','));
    }
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortDir) params.set('sortDir', query.sortDir);
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    const qs = params.toString();
    return productRequest<ProductSalesResponse>(`/api/products/sales${qs ? `?${qs}` : ''}`);
  },

  getProductSaleHistory: (produtoId: number, billingStatuses?: string[]) => {
    const params = new URLSearchParams();
    if (billingStatuses !== undefined) {
      params.set('billingStatuses', billingStatuses.join(','));
    }
    const qs = params.toString();
    return productRequest<ProductSaleHistoryResponse>(
      `/api/products/${produtoId}/sales${qs ? `?${qs}` : ''}`,
    );
  },

  getStock: (query: ProductStockListQuery) => {
    const params = new URLSearchParams();
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.categoria && query.categoria !== 'todas') params.set('categoria', query.categoria);
    if (query.situacao && query.situacao !== 'todas') params.set('situacao', query.situacao);
    if (query.depositoId !== undefined) params.set('depositoId', String(query.depositoId));
    if (query.onlyActive === false) params.set('onlyActive', 'false');
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortDir) params.set('sortDir', query.sortDir);
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    const qs = params.toString();
    return productRequest<ProductStockResponse>(`/api/products/stock${qs ? `?${qs}` : ''}`);
  },

  getProductStockDetail: (produtoId: number) =>
    productRequest<ProductStockDetailResponse>(`/api/products/${produtoId}/stock`),

  getValidity: (query: ProductValidityListQuery) => {
    const params = new URLSearchParams();
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.fornecedorId && query.fornecedorId !== 'todos') {
      params.set('fornecedorId', String(query.fornecedorId));
    }
    if (query.lote?.trim()) params.set('lote', query.lote.trim());
    if (query.situacao && query.situacao !== 'todas') params.set('situacao', query.situacao);
    if (query.depositoId !== undefined) params.set('depositoId', String(query.depositoId));
    if (query.dataInicio) params.set('dataInicio', query.dataInicio);
    if (query.dataFim) params.set('dataFim', query.dataFim);
    if (query.includeZeroBalance) params.set('includeZeroBalance', 'true');
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortDir) params.set('sortDir', query.sortDir);
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    const qs = params.toString();
    return productRequest<ProductValidityResponse>(`/api/products/validity${qs ? `?${qs}` : ''}`);
  },

  getProductValidityDetail: (produtoId: number) =>
    productRequest<ProductValidityDetailResponse>(`/api/products/${produtoId}/validity`),
};
