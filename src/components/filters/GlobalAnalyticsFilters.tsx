import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Calendar, Check, ChevronDown, Eraser, Filter, RefreshCw, RotateCcw } from 'lucide-react';
import type {
  AnalyticsFilters,
  AnalyticsGranularity,
  CatalogosMeta,
  SituacaoCategoria,
} from '../../types/erp';
import { getDateInputValue, getMonthStartInputValue } from '../../utils/formatters';

interface GlobalAnalyticsFiltersProps {
  filters: AnalyticsFilters;
  catalogs: CatalogosMeta | null;
  defaultBillingStatuses: string[];
  loading: boolean;
  showGranularity?: boolean;
  showInactiveDays?: boolean;
  isAdmin?: boolean;
  onChangeAndApply: (next: AnalyticsFilters) => void;
  onSaveDefaultBillingStatuses?: (codes: string[]) => Promise<void>;
  onResetFilters: () => void;
}

const EXCLUDED_BILLING_CODES = new Set(['CN', 'CE', 'DV', 'AD']);

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

type PresetId =
  | 'hoje'
  | 'ontem'
  | '7d'
  | '15d'
  | '30d'
  | '90d'
  | 'mes_atual'
  | 'mes_anterior'
  | 'trimestre_atual'
  | 'ano_atual'
  | 'ano_anterior'
  | 'todos';

const PRESET_OPTIONS: Array<{ id: PresetId; label: string }> = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'ontem', label: 'Ontem' },
  { id: '7d', label: '7 dias' },
  { id: '15d', label: '15 dias' },
  { id: '30d', label: '30 dias' },
  { id: '90d', label: '90 dias' },
  { id: 'mes_atual', label: 'Mês atual' },
  { id: 'mes_anterior', label: 'Mês anterior' },
  { id: 'trimestre_atual', label: 'Trimestre atual' },
  { id: 'ano_atual', label: 'Ano atual' },
  { id: 'ano_anterior', label: 'Ano anterior' },
  { id: 'todos', label: 'Todo histórico' },
];

export function computePresetDates(preset: PresetId): { dataInicio?: string; dataFim?: string } {
  const now = new Date();
  if (preset === 'hoje') return { dataInicio: getDateInputValue(0), dataFim: getDateInputValue(0) };
  if (preset === 'ontem') return { dataInicio: getDateInputValue(-1), dataFim: getDateInputValue(-1) };
  if (preset === '7d') return { dataInicio: getDateInputValue(-6), dataFim: getDateInputValue(0) };
  if (preset === '15d') return { dataInicio: getDateInputValue(-14), dataFim: getDateInputValue(0) };
  if (preset === '30d') return { dataInicio: getDateInputValue(-29), dataFim: getDateInputValue(0) };
  if (preset === '90d') return { dataInicio: getDateInputValue(-89), dataFim: getDateInputValue(0) };
  if (preset === 'mes_atual') return { dataInicio: getMonthStartInputValue(), dataFim: getDateInputValue(0) };
  if (preset === 'mes_anterior') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { dataInicio: toYmd(start), dataFim: toYmd(end) };
  }
  if (preset === 'trimestre_atual') {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const start = new Date(now.getFullYear(), qStartMonth, 1);
    return { dataInicio: toYmd(start), dataFim: getDateInputValue(0) };
  }
  if (preset === 'ano_atual') {
    return { dataInicio: `${now.getFullYear()}-01-01`, dataFim: getDateInputValue(0) };
  }
  if (preset === 'ano_anterior') {
    const yr = now.getFullYear() - 1;
    return { dataInicio: `${yr}-01-01`, dataFim: `${yr}-12-31` };
  }
  return { dataInicio: undefined, dataFim: undefined };
}

export function GlobalAnalyticsFilters({
  filters,
  catalogs,
  defaultBillingStatuses,
  loading,
  showGranularity = false,
  showInactiveDays = false,
  isAdmin = false,
  onChangeAndApply,
  onSaveDefaultBillingStatuses,
  onResetFilters,
}: GlobalAnalyticsFiltersProps) {
  const [draft, setDraft] = useState<AnalyticsFilters>(filters);
  const [expanded, setExpanded] = useState(false);
  const [billingMenuOpen, setBillingMenuOpen] = useState(false);
  const [savingDefault, setSavingDefault] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(filters);
  }, [filters]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setBillingMenuOpen(false);
      }
    }
    if (billingMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
      return () => document.removeEventListener('mousedown', handleOutside);
    }
  }, [billingMenuOpen]);

  const effectiveBillingCodes =
    draft.billingStatuses !== undefined ? draft.billingStatuses : defaultBillingStatuses;

  function applyPartial(patch: Partial<AnalyticsFilters>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    onChangeAndApply(next);
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    onChangeAndApply(draft);
  }

  function toggleBillingCode(code: string) {
    const upper = code.toUpperCase();
    if (EXCLUDED_BILLING_CODES.has(upper)) return;
    const current = new Set(effectiveBillingCodes.map((c) => c.toUpperCase()));
    if (current.has(upper)) {
      current.delete(upper);
    } else {
      current.add(upper);
    }
    const nextCodes = Array.from(current);
    setDraft((prev) => ({ ...prev, billingStatuses: nextCodes }));
  }

  async function handleSaveAsDefault() {
    if (!onSaveDefaultBillingStatuses) return;
    setSavingDefault(true);
    try {
      await onSaveDefaultBillingStatuses(effectiveBillingCodes);
      onChangeAndApply({ ...draft, billingStatuses: effectiveBillingCodes });
      setBillingMenuOpen(false);
    } finally {
      setSavingDefault(false);
    }
  }

  const eligibleStatuses = (catalogs?.statusCatalogo || []).filter(
    (s) => !EXCLUDED_BILLING_CODES.has(s.cdStatus.toUpperCase()),
  );

  return (
    <form
      onSubmit={handleFormSubmit}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
    >
      {/* Linha principal: Período, Lojas, Granularidade, Critério Loja 1 e Ações */}
      <div className="flex flex-wrap items-end gap-2.5">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Data Inicial
          </label>
          <input
            type="date"
            value={draft.dataInicio || ''}
            onChange={(e) => setDraft((d) => ({ ...d, dataInicio: e.target.value || undefined }))}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Data Final
          </label>
          <input
            type="date"
            value={draft.dataFim || ''}
            onChange={(e) => setDraft((d) => ({ ...d, dataFim: e.target.value || undefined }))}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Loja
          </label>
          <select
            value={String(draft.lojaId || 'todas')}
            onChange={(e) =>
              applyPartial({
                lojaId: e.target.value === 'todas' ? 'todas' : Number(e.target.value),
              })
            }
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="todas">Todas as lojas</option>
            {(catalogs?.lojas || []).map((l) => (
              <option key={l.lojaId} value={l.lojaId}>
                Loja {l.lojaId} · {l.nomeExibicao}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Vendedor
          </label>
          <select
            value={String(draft.vendedorId || 'todos')}
            onChange={(e) =>
              applyPartial({
                vendedorId: e.target.value === 'todos' ? 'todos' : Number(e.target.value),
              })
            }
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs max-w-[190px]"
          >
            <option value="todos">Todos os vendedores</option>
            {(catalogs?.vendedores || []).map((v) => (
              <option key={v.vendedorId} value={v.vendedorId}>
                {v.nome}
              </option>
            ))}
          </select>
        </div>

        {showGranularity && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Agrupamento
            </label>
            <select
              value={draft.granularity || 'day'}
              onChange={(e) =>
                applyPartial({ granularity: e.target.value as AnalyticsGranularity })
              }
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="day">Diário</option>
              <option value="week">Semanal</option>
              <option value="month">Mensal</option>
              <option value="year">Anual</option>
            </select>
          </div>
        )}

        {showInactiveDays && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Inatividade (dias)
            </label>
            <select
              value={String(draft.inactiveDays || 30)}
              onChange={(e) => applyPartial({ inactiveDays: Number(e.target.value) })}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
            >
              <option value="15">15 dias</option>
              <option value="30">30 dias</option>
              <option value="60">60 dias</option>
              <option value="90">90 dias</option>
              <option value="180">180 dias</option>
            </select>
          </div>
        )}

        {/* Seletor de cd_status da Loja 1 para Faturamento */}
        <div className="relative" ref={popoverRef}>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Faturamento Loja 1 (cd_status)
          </label>
          <button
            type="button"
            onClick={() => setBillingMenuOpen((v) => !v)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
              {effectiveBillingCodes.length > 0 ? effectiveBillingCodes.join(', ') : 'Nenhum'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          </button>

          {billingMenuOpen && (
            <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 z-30 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Status de Faturamento — Loja 1
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Selecione quais códigos <span className="font-mono">cd_status</span> de{' '}
                    <span className="font-mono">PreVendaNota</span> contam como faturamento. Padrão: CF e EN.
                  </p>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {eligibleStatuses.map((st) => {
                  const code = st.cdStatus.toUpperCase();
                  const checked = effectiveBillingCodes.includes(code);
                  return (
                    <label
                      key={st.statusId}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBillingCode(code)}
                          className="rounded border-slate-300"
                        />
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                          {code}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400 truncate">
                          {st.dsStatus}
                        </span>
                      </span>
                      {checked && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...draft, billingStatuses: ['CF', 'EN'] };
                    setDraft(next);
                    onChangeAndApply(next);
                  }}
                  className="text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Padrão (CF, EN)</span>
                </button>

                <div className="flex items-center gap-1.5">
                  {isAdmin && onSaveDefaultBillingStatuses && (
                    <button
                      type="button"
                      disabled={savingDefault}
                      onClick={() => void handleSaveAsDefault()}
                      className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                    >
                      {savingDefault ? 'Salvando...' : 'Salvar padrão'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onChangeAndApply(draft);
                      setBillingMenuOpen(false);
                    }}
                    className="h-7 px-2.5 rounded bg-slate-900 dark:bg-blue-600 text-white text-[11px] font-medium cursor-pointer"
                  >
                    Aplicar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>{expanded ? 'Menos filtros' : 'Mais filtros'}</span>
          </button>

          <button
            type="button"
            onClick={onResetFilters}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            title="Limpar filtros e voltar aos últimos 30 dias"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Limpar</span>
          </button>

          <button
            type="submit"
            disabled={loading}
            className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Filtros avançados expansíveis */}
      {expanded && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Situação Agrupada
            </label>
            <select
              value={draft.situacao || 'todas'}
              onChange={(e) =>
                applyPartial({ situacao: e.target.value as SituacaoCategoria | 'todas' })
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas as situações</option>
              <option value="faturado">Faturado</option>
              <option value="confirmado">Confirmado</option>
              <option value="aguardando_confirmacao">Aguardando confirmação</option>
              <option value="aguardando_pagamento">Aguardando pagamento</option>
              <option value="cancelado">Cancelado</option>
              <option value="devolvido">Devolvido</option>
              <option value="outros">Outros</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Status ERP (dbo.status)
            </label>
            <select
              value={String(draft.statusId || 'todos')}
              onChange={(e) =>
                applyPartial({
                  statusId: e.target.value === 'todos' ? 'todos' : Number(e.target.value),
                })
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todos">Todos os status</option>
              {(catalogs?.statusCatalogo || []).map((st) => (
                <option key={st.statusId} value={st.statusId}>
                  {st.cdStatus} · {st.dsStatus}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Cliente (Nome / CPF / CNPJ)
            </label>
            <input
              type="text"
              placeholder="Buscar cliente..."
              value={draft.clienteBusca || ''}
              onChange={(e) => setDraft((d) => ({ ...d, clienteBusca: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Produto (Código / Descrição)
            </label>
            <input
              type="text"
              placeholder="Buscar produto..."
              value={draft.produtoBusca || ''}
              onChange={(e) => setDraft((d) => ({ ...d, produtoBusca: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Nº Pedido / Marketplace
            </label>
            <input
              type="text"
              placeholder="Ex.: 012511..."
              value={draft.pedidoNumero || ''}
              onChange={(e) => setDraft((d) => ({ ...d, pedidoNumero: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>
        </div>
      )}

      {/* Atalhos rápidos de período */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mr-1">
          <Calendar className="w-3 h-3" />
          Período:
        </span>
        {PRESET_OPTIONS.map((p) => {
          const dates = computePresetDates(p.id);
          const isActive =
            (dates.dataInicio || undefined) === (draft.dataInicio || undefined) &&
            (dates.dataFim || undefined) === (draft.dataFim || undefined);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPartial(dates)}
              className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
    </form>
  );
}
