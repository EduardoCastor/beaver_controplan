import axios from 'axios';
import type {
  FinancialKpis,
  ReceivableItem,
  PayableItem,
  CashFlowTransaction,
  DelinquentClient,
  SupplierOpenItem,
} from '../types/financial.ts';

const client = axios.create({
  baseURL: '/api/financial',
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('controplan_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const financialApi = {
  async getKpis(): Promise<FinancialKpis> {
    const res = await client.get<FinancialKpis>('/kpis');
    return res.data;
  },

  async getReceivables(params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    lojaId?: number;
    status?: string;
  }): Promise<{ data: ReceivableItem[]; total: number; page: number; pageSize: number }> {
    const res = await client.get('/receivables', { params });
    return res.data;
  },

  async getPayables(params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    lojaId?: number;
    status?: string;
  }): Promise<{ data: PayableItem[]; total: number; page: number; pageSize: number }> {
    const res = await client.get('/payables', { params });
    return res.data;
  },

  async getCashFlow(params?: { startDate?: string; endDate?: string; lojaId?: number }): Promise<CashFlowTransaction[]> {
    const res = await client.get<CashFlowTransaction[]>('/cash-flow', { params });
    return res.data;
  },

  async getDelinquency(): Promise<DelinquentClient[]> {
    const res = await client.get<DelinquentClient[]>('/delinquency');
    return res.data;
  },

  async getSuppliersOpen(): Promise<SupplierOpenItem[]> {
    const res = await client.get<SupplierOpenItem[]>('/suppliers-open');
    return res.data;
  },
};
