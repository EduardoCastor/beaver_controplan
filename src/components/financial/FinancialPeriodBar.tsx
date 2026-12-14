import { useRef, useState } from 'react';
import { Calendar, Eraser } from 'lucide-react';
import { computePresetDates } from '../filters/GlobalAnalyticsFilters';
import type { StoreConfig } from '../../types/erp';
import type { FinancialDateField } from '../../types/financial';

type PresetId =
  | 'hoje'
  | '7d'
  | '15d'
  | '30d'
  | '90d'
  | 'mes_atual'
  | 'mes_anterior'
  | 'ano_atual';

const PRESETS: Array<{ id: PresetId; label: string }> = [
  { id: 'hoje', label: 'Hoje' },
  { id: '7d', label: 'Últimos 7 dias' },
  { id: '15d', label: 'Últimos 15 dias' },
  { id: '30d', label: 'Últimos 30 dias' },
  { id: '90d', label: 'Últimos 90 dias' },
  { id: 'mes_atual', label: 'Mês atual' },
  { id: 'mes_anterior', label: 'Mês anterior' },
  { id: 'ano_atual', label: 'Ano atual' },
];

interface FinancialPeriodBarProps {
  startDate?: string;
  endDate?: string;
  dateField?: FinancialDateField;
  showDateFieldSelector?: boolean;
  lojaId?: number;
  lojas?: StoreConfig[];
  onChangeDates: (next: { startDate?: string; endDate?: string }) => void;
  onChangeDateField?: (field: FinancialDateField) => void;
  onChangeLojaId?: (lojaId?: number) => void;
  onClearAll?: () => void;
}

export function FinancialPeriodBar({
  startDate,
  endDate,
  dateField = 'vencimento',
  showDateFieldSelector = false,
  lojaId,
  lojas = [],
  onChangeDates,
  onChangeDateField,
  onChangeLojaId,
  onClearAll,
}: FinancialPeriodBarProps) {
  const [customMode, setCustomMode] = useState(false);
  const startRef = useRef<HTMLInputElement | null>(null);

  const matchesAnyPreset = PRESETS.some((p) => {
    const d = computePresetDates(p.id);
    return (d.dataInicio || undefined) === (startDate || undefined) && (d.dataFim || undefined) === (endDate || undefined);
  });

  const dateFieldLabel =
    dateField === 'emissao' ? 'Emissão' : dateField === 'pagamento' ? 'Pagamento' : 'Vencimento';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        {onChangeLojaId && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Loja / Unidade
            </label>
            <select
              value={lojaId || ''}
              onChange={(e) => onChangeLojaId(e.target.value ? Number(e.target.value) : undefined)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="">Todas as lojas</option>
              {lojas.length > 0 ? (
                lojas.map((l) => (
                  <option key={l.lojaId} value={l.lojaId}>
                    Loja {l.lojaId} · {l.nomeExibicao}
                  </option>
                ))
              ) : (
                <>
                  <option value={1}>Loja 1 · ALTERNATIVA</option>
                  <option value={2}>Loja 2 · OPD</option>
                </>
              )}
            </select>
          </div>
        )}

        {showDateFieldSelector && onChangeDateField && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Data de referência
            </label>
            <select
              value={dateField}
              onChange={(e) => onChangeDateField(e.target.value as FinancialDateField)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="vencimento">Data de Vencimento</option>
              <option value="emissao">Data de Emissão</option>
              <option value="pagamento">Data de Pagamento</option>
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Data inicial {showDateFieldSelector ? `(${dateFieldLabel})` : ''}
          </label>
          <input
            ref={startRef}
            type="date"
            value={startDate || ''}
            onChange={(e) => {
              setCustomMode(true);
              onChangeDates({ startDate: e.target.value || undefined, endDate });
            }}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 tabular-nums"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Data final {showDateFieldSelector ? `(${dateFieldLabel})` : ''}
          </label>
          <input
            type="date"
            value={endDate || ''}
            onChange={(e) => {
              setCustomMode(true);
              onChangeDates({ startDate, endDate: e.target.value || undefined });
            }}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 tabular-nums"
          />
        </div>

        {onClearAll && (
          <button
            type="button"
            onClick={() => {
              setCustomMode(false);
              onClearAll();
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Limpar filtros
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mr-1">
          <Calendar className="w-3 h-3" />
          Período:
        </span>
        {PRESETS.map((preset) => {
          const dates = computePresetDates(preset.id);
          const isActive =
            !customMode &&
            (dates.dataInicio || undefined) === (startDate || undefined) &&
            (dates.dataFim || undefined) === (endDate || undefined);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setCustomMode(false);
                onChangeDates({ startDate: dates.dataInicio, endDate: dates.dataFim });
              }}
              className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setCustomMode(true);
            startRef.current?.focus();
          }}
          className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            (customMode || (Boolean(startDate || endDate) && !matchesAnyPreset))
              ? 'bg-slate-900 text-white dark:bg-blue-600'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Personalizado
        </button>
        {(startDate || endDate) && (
          <button
            type="button"
            onClick={() => {
              setCustomMode(false);
              onChangeDates({ startDate: undefined, endDate: undefined });
            }}
            className="h-7 px-2.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            Todo o histórico
          </button>
        )}
      </div>
    </div>
  );
}
