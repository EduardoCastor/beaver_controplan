import { useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { computePresetDates } from '../filters/GlobalAnalyticsFilters';

type PastPresetId =
  | 'hoje'
  | '7d'
  | '15d'
  | '30d'
  | '90d'
  | 'mes_atual'
  | 'mes_anterior'
  | 'ano_atual';

const PAST_PRESET_OPTIONS: Array<{ id: PastPresetId; label: string }> = [
  { id: 'hoje', label: 'Hoje' },
  { id: '7d', label: 'Últimos 7 dias' },
  { id: '15d', label: 'Últimos 15 dias' },
  { id: '30d', label: 'Últimos 30 dias' },
  { id: '90d', label: 'Últimos 90 dias' },
  { id: 'mes_atual', label: 'Mês atual' },
  { id: 'mes_anterior', label: 'Mês anterior' },
  { id: 'ano_atual', label: 'Ano atual' },
];

interface ProductPeriodFilterBarProps {
  dataInicio?: string;
  dataFim?: string;
  label?: string;
  onChangeDates: (next: { dataInicio?: string; dataFim?: string }) => void;
}

export function ProductPeriodFilterBar({
  dataInicio,
  dataFim,
  label = 'Período:',
  onChangeDates,
}: ProductPeriodFilterBarProps) {
  const [customMode, setCustomMode] = useState(false);
  const startInputRef = useRef<HTMLInputElement | null>(null);

  const matchesAnyPreset = PAST_PRESET_OPTIONS.some((p) => {
    const d = computePresetDates(p.id);
    return (
      (d.dataInicio || undefined) === (dataInicio || undefined) &&
      (d.dataFim || undefined) === (dataFim || undefined)
    );
  });

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-end gap-2.5">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Data inicial
          </label>
          <input
            ref={startInputRef}
            type="date"
            value={dataInicio || ''}
            onChange={(e) => {
              setCustomMode(true);
              onChangeDates({ dataInicio: e.target.value || undefined, dataFim });
            }}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Data final
          </label>
          <input
            type="date"
            value={dataFim || ''}
            onChange={(e) => {
              setCustomMode(true);
              onChangeDates({ dataInicio, dataFim: e.target.value || undefined });
            }}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mr-1">
          <Calendar className="w-3 h-3" />
          {label}
        </span>
        {PAST_PRESET_OPTIONS.map((preset) => {
          const dates = computePresetDates(preset.id);
          const isActive =
            !customMode &&
            (dates.dataInicio || undefined) === (dataInicio || undefined) &&
            (dates.dataFim || undefined) === (dataFim || undefined);

          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setCustomMode(false);
                onChangeDates(dates);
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
            startInputRef.current?.focus();
          }}
          className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            customMode || !matchesAnyPreset
              ? 'bg-slate-900 text-white dark:bg-blue-600'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Personalizado
        </button>
      </div>
    </div>
  );
}
