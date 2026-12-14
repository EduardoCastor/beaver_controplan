import { getAuthToken } from './apiClient';
import type {
  CashFlowResponse,
  DelinquencyResponse,
  FinancialFilterParams,
  FinancialKpis,
  PayablesResponse,
  ReceivablesResponse,
  SuppliersOpenResponse,
} from '../types/financial';

export class FinancialApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function financialRequest<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const qs = new URLSearchParams();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '' && value !== null) {
        qs.set(key, String(value));
      }
    }
  }

  const queryStr = qs.toString();
  const res = await fetch(`/api/financial${path}${queryStr ? `?${queryStr}` : ''}`, { headers });
  if (!res.ok) {
    let message = `Erro HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // ignora erro de parse caso corpo não seja JSON
    }
    throw new FinancialApiError(res.status, message);
  }

  return (await res.json()) as T;
}

export const financialApi = {
  getKpis(params?: Pick<FinancialFilterParams, 'lojaId' | 'startDate' | 'endDate'>): Promise<FinancialKpis> {
    return financialRequest<FinancialKpis>('/kpis', {
      lojaId: params?.lojaId,
      startDate: params?.startDate,
      endDate: params?.endDate,
    });
  },

  getReceivables(
    params?: Pick<
      FinancialFilterParams,
      'page' | 'pageSize' | 'search' | 'lojaId' | 'status' | 'startDate' | 'endDate' | 'dateField' | 'sortBy' | 'sortDir'
    >,
  ): Promise<ReceivablesResponse> {
    return financialRequest<ReceivablesResponse>('/receivables', {
      page: params?.page,
      pageSize: params?.pageSize,
      search: params?.search?.trim() || undefined,
      lojaId: params?.lojaId,
      status: params?.status || undefined,
      startDate: params?.startDate || undefined,
      endDate: params?.endDate || undefined,
      dateField: params?.dateField || undefined,
      sortBy: params?.sortBy || undefined,
      sortDir: params?.sortDir || undefined,
    });
  },

  getPayables(
    params?: Pick<
      FinancialFilterParams,
      'page' | 'pageSize' | 'search' | 'lojaId' | 'status' | 'startDate' | 'endDate' | 'dateField' | 'sortBy' | 'sortDir'
    >,
  ): Promise<PayablesResponse> {
    return financialRequest<PayablesResponse>('/payables', {
      page: params?.page,
      pageSize: params?.pageSize,
      search: params?.search?.trim() || undefined,
      lojaId: params?.lojaId,
      status: params?.status || undefined,
      startDate: params?.startDate || undefined,
      endDate: params?.endDate || undefined,
      dateField: params?.dateField || undefined,
      sortBy: params?.sortBy || undefined,
      sortDir: params?.sortDir || undefined,
    });
  },

  getCashFlow(
    params?: Pick<
      FinancialFilterParams,
      'page' | 'pageSize' | 'startDate' | 'endDate' | 'lojaId' | 'tipo' | 'origem' | 'search'
    >,
  ): Promise<CashFlowResponse> {
    return financialRequest<CashFlowResponse>('/cash-flow', {
      page: params?.page,
      pageSize: params?.pageSize,
      startDate: params?.startDate || undefined,
      endDate: params?.endDate || undefined,
      lojaId: params?.lojaId,
      tipo: params?.tipo || undefined,
      origem: params?.origem || undefined,
      search: params?.search?.trim() || undefined,
    });
  },

  getDelinquency(
    params?: Pick<
      FinancialFilterParams,
      'page' | 'pageSize' | 'search' | 'lojaId' | 'minDays' | 'sortBy' | 'sortDir'
    >,
  ): Promise<DelinquencyResponse> {
    return financialRequest<DelinquencyResponse>('/delinquency', {
      page: params?.page,
      pageSize: params?.pageSize,
      search: params?.search?.trim() || undefined,
      lojaId: params?.lojaId,
      minDays: params?.minDays && params.minDays > 0 ? params.minDays : undefined,
      sortBy: params?.sortBy || undefined,
      sortDir: params?.sortDir || undefined,
    });
  },

  getSuppliersOpen(
    params?: Pick<
      FinancialFilterParams,
      'page' | 'pageSize' | 'search' | 'lojaId' | 'dueBucket' | 'sortBy' | 'sortDir'
    >,
  ): Promise<SuppliersOpenResponse> {
    return financialRequest<SuppliersOpenResponse>('/suppliers-open', {
      page: params?.page,
      pageSize: params?.pageSize,
      search: params?.search?.trim() || undefined,
      lojaId: params?.lojaId,
      dueBucket: params?.dueBucket || undefined,
      sortBy: params?.sortBy || undefined,
      sortDir: params?.sortDir || undefined,
    });
  },
};
