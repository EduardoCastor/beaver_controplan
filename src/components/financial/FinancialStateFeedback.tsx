import React from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Database, FileX2, RefreshCw, ShieldAlert } from 'lucide-react';
import { FinancialApiError } from '../../services/financialApiClient';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class FinancialErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset?: () => void },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; onReset?: () => void }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('[FinancialErrorBoundary]', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Não foi possível exibir esta seção financeira
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Ocorreu uma falha inesperada ao renderizar os dados financeiros. Nenhum dado sensível foi exposto.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onReset?.();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold hover:opacity-90 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Tentar novamente
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export function getFinancialErrorMessage(err: unknown): { title: string; detail: string; isPermission: boolean } {
  if (err instanceof FinancialApiError) {
    if (err.status === 401) {
      return {
        title: 'Sessão expirada ou não autenticada.',
        detail: 'Faça login novamente para acessar as informações financeiras.',
        isPermission: true,
      };
    }
    if (err.status === 403) {
      return {
        title: 'Acesso financeiro restrito.',
        detail: err.message || 'Você não possui permissão para consultar esta tela financeira.',
        isPermission: true,
      };
    }
  }
  return {
    title: 'Não foi possível carregar as informações financeiras. Tente novamente.',
    detail: err instanceof Error && err.message ? err.message : 'Verifique a conexão com o servidor e tente novamente.',
    isPermission: false,
  };
}

export function FinancialErrorState({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const { title, detail, isPermission } = getFinancialErrorMessage(error);
  return (
    <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 shrink-0">
          {isPermission ? <ShieldAlert className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
        </div>
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{detail}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Tentar novamente
        </button>
      )}
    </div>
  );
}

export function FinancialUnconfiguredNotice({ message }: { message?: string }) {
  return (
    <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl px-4 py-3 flex items-start gap-3">
      <Database className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
      <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
        <span className="font-semibold">SQL Server do ControPlan desconectado neste ambiente: </span>
        {message ||
          'Os indicadores e listagens financeiras permanecem zerados até que a conexão real com o SQL Server esteja configurada (nenhum valor financeiro fictício é exibido).'}
      </div>
    </div>
  );
}

export function FinancialEmptyState({
  message = 'Não existem registros financeiros para os filtros selecionados.',
  onClearFilters,
}: {
  message?: string;
  onClearFilters?: () => void;
}) {
  return (
    <div className="py-12 px-4 text-center space-y-3">
      <div className="w-10 h-10 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center">
        <FileX2 className="w-5 h-5" />
      </div>
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{message}</p>
      {onClearFilters && (
        <button
          type="button"
          onClick={onClearFilters}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
        >
          Limpar filtros
        </button>
      )}
    </div>
  );
}

export function FinancialPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(total, page * pageSize);

  return (
    <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
      <div className="tabular-nums">
        Mostrando <span className="font-semibold text-slate-900 dark:text-slate-100">{startItem}</span>–
        <span className="font-semibold text-slate-900 dark:text-slate-100">{endItem}</span> de{' '}
        <span className="font-semibold text-slate-900 dark:text-slate-100">{total}</span> registro(s)
      </div>

      <div className="flex items-center gap-3">
        {onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Registros por página"
            className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value={25}>25 / página</option>
            <option value={50}>50 / página</option>
            <option value={100}>100 / página</option>
          </select>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Anterior
          </button>
          <span className="px-2 tabular-nums font-medium text-slate-800 dark:text-slate-200">
            Página {page} de {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer disabled:cursor-not-allowed"
          >
            Próxima
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
