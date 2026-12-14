import { useState } from 'react';
import type {
  CashFlowSummary,
  DelinquencySummary,
  FinancialKpis,
  FinancialTitlesSummary,
  SuppliersOpenSummary,
} from '../../types/financial';
import { formatCurrencyBRL } from '../../utils/formatters';

function EmptyFinancialChart({ message = 'Sem dados suficientes para exibir o gráfico neste recorte.' }: { message?: string }) {
  return (
    <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 text-center px-4">
      {message}
    </div>
  );
}

export function OverviewComparisonChart({ kpis }: { kpis: FinancialKpis }) {
  const items = [
    { label: 'A Receber (Aberto)', value: kpis.totalReceivableOpen, color: 'bg-emerald-600' },
    { label: 'A Receber (Vencido)', value: kpis.totalReceivableOverdue, color: 'bg-rose-600' },
    { label: 'A Pagar (Aberto)', value: kpis.totalPayableOpen, color: 'bg-amber-500' },
    { label: 'A Pagar (Vencido)', value: kpis.totalPayableOverdue, color: 'bg-red-700' },
    { label: 'Entradas Realizadas', value: kpis.realizedInflowMonth, color: 'bg-blue-600' },
    { label: 'Saídas Realizadas', value: kpis.realizedOutflowMonth, color: 'bg-slate-600 dark:bg-slate-400' },
  ];

  const maxVal = Math.max(...items.map((i) => i.value), 0);
  if (maxVal <= 0) {
    return <EmptyFinancialChart message="Nenhum saldo ou movimentação financeira encontrada para comparação." />;
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const pct = item.value > 0 ? Math.max(4, Math.round((item.value / maxVal) * 100)) : 0;
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">{item.label}</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrencyBRL(item.value)}
              </span>
            </div>
            <div className="h-2.5 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div style={{ width: `${pct}%` }} className={`h-full rounded ${item.color}`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OverviewStoreBreakdownChart({ stores }: { stores: FinancialKpis['storeBreakdown'] }) {
  if (!stores.length || stores.every((s) => s.receivableOpen === 0 && s.payableOpen === 0)) {
    return <EmptyFinancialChart message="Sem saldos em aberto por loja para comparar." />;
  }

  const maxVal = Math.max(1, ...stores.flatMap((s) => [s.receivableOpen, s.payableOpen]));

  return (
    <div className="space-y-4">
      {stores.map((s) => {
        const recPct = s.receivableOpen > 0 ? Math.max(4, Math.round((s.receivableOpen / maxVal) * 100)) : 0;
        const payPct = s.payableOpen > 0 ? Math.max(4, Math.round((s.payableOpen / maxVal) * 100)) : 0;
        return (
          <div key={s.lojaId} className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Loja {s.lojaId} · {s.lojaNome}
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>A Receber em Aberto</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatCurrencyBRL(s.receivableOpen)}
                </span>
              </div>
              <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div style={{ width: `${recPct}%` }} className="h-full rounded bg-emerald-600" />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>A Pagar em Aberto</span>
                <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                  {formatCurrencyBRL(s.payableOpen)}
                </span>
              </div>
              <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div style={{ width: `${payPct}%` }} className="h-full rounded bg-amber-500" />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TitleStatusChart({ summary }: { summary: FinancialTitlesSummary }) {
  if (!summary.statusDistribution.length || summary.totalTitulos === 0) {
    return <EmptyFinancialChart />;
  }

  const maxVal = Math.max(1, ...summary.statusDistribution.map((s) => s.valorTotal));
  const colorMap: Record<string, string> = {
    aberto: 'bg-blue-600',
    vencido: 'bg-rose-600',
    parcial: 'bg-amber-500',
    pago: 'bg-emerald-600',
  };

  return (
    <div className="space-y-3">
      {summary.statusDistribution.map((item) => {
        const pct = item.valorTotal > 0 ? Math.max(4, Math.round((item.valorTotal / maxVal) * 100)) : 0;
        const share = summary.totalTitulos > 0 ? Math.round((item.quantidade / summary.totalTitulos) * 100) : 0;
        return (
          <div key={item.status} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {item.label} ({item.quantidade} · {share}%)
              </span>
              <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatCurrencyBRL(item.valorTotal)}
              </span>
            </div>
            <div className="h-2.5 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div style={{ width: `${pct}%` }} className={`h-full rounded ${colorMap[item.status] || 'bg-slate-500'}`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TitleTimelineChart({ timeline }: { timeline: FinancialTitlesSummary['timeline'] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!timeline.length) return <EmptyFinancialChart />;

  const sliced = timeline.slice(-24);
  const maxVal = Math.max(1, ...sliced.map((d) => d.valorTitulo));

  return (
    <div className="space-y-2">
      <div className="h-44 flex items-end gap-1.5 pt-6 pb-2 px-1 relative">
        {sliced.map((item, idx) => {
          const pct = item.valorTitulo > 0 ? Math.max(6, Math.round((item.valorTitulo / maxVal) * 100)) : 2;
          const active = hoverIdx === idx;
          return (
            <div
              key={item.data}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="flex-1 min-w-[14px] h-full flex flex-col justify-end items-center relative cursor-default"
            >
              {active && (
                <div className="absolute -top-2 z-10 px-2 py-1 rounded bg-slate-900 dark:bg-slate-700 text-white text-[11px] whitespace-nowrap shadow-sm pointer-events-none tabular-nums">
                  {item.label}: {formatCurrencyBRL(item.valorTitulo)} ({item.quantidade} tít.)
                </div>
              )}
              <div
                style={{ height: `${pct}%` }}
                className={`w-full max-w-[26px] rounded-t transition-colors ${
                  active ? 'bg-blue-600' : 'bg-slate-700 dark:bg-blue-500/80'
                }`}
              />
              <span className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums truncate max-w-full">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CashFlowDailyChart({ series }: { series: CashFlowSummary['dailySeries'] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!series.length) return <EmptyFinancialChart />;

  const sliced = series.slice(-20);
  const maxVal = Math.max(
    1,
    ...sliced.flatMap((d) => [
      d.entradasRealizadas + d.entradasPrevistas,
      d.saidasRealizadas + d.saidasPrevistas,
    ]),
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
          Entradas (Realizadas / Previstas)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-600 inline-block" />
          Saídas (Realizadas / Previstas)
        </span>
      </div>
      <div className="h-44 flex items-end gap-2 pt-6 pb-2 px-1 relative">
        {sliced.map((d, idx) => {
          const totalIn = d.entradasRealizadas + d.entradasPrevistas;
          const totalOut = d.saidasRealizadas + d.saidasPrevistas;
          const hIn = totalIn > 0 ? Math.max(6, Math.round((totalIn / maxVal) * 100)) : 2;
          const hOut = totalOut > 0 ? Math.max(6, Math.round((totalOut / maxVal) * 100)) : 2;
          const active = hoverIdx === idx;
          return (
            <div
              key={d.data}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="flex-1 min-w-[20px] h-full flex flex-col justify-end items-center relative cursor-default"
            >
              {active && (
                <div className="absolute -top-2 z-10 px-2 py-1 rounded bg-slate-900 dark:bg-slate-700 text-white text-[11px] whitespace-nowrap shadow-sm pointer-events-none tabular-nums">
                  {d.label}: Entr. {formatCurrencyBRL(totalIn)} · Saídas {formatCurrencyBRL(totalOut)}
                </div>
              )}
              <div className="w-full h-full flex items-end justify-center gap-0.5">
                <div style={{ height: `${hIn}%` }} className="w-2.5 sm:w-3 rounded-t bg-emerald-600" />
                <div style={{ height: `${hOut}%` }} className="w-2.5 sm:w-3 rounded-t bg-rose-600" />
              </div>
              <span className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums truncate max-w-full">
                {d.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CashFlowGroupsChart({ groups }: { groups: CashFlowSummary['groupBreakdown'] }) {
  if (!groups.length) return <EmptyFinancialChart />;
  const maxVal = Math.max(1, ...groups.map((g) => g.valor));

  return (
    <div className="space-y-2.5">
      {groups.slice(0, 8).map((g) => {
        const pct = g.valor > 0 ? Math.max(4, Math.round((g.valor / maxVal) * 100)) : 0;
        return (
          <div key={`${g.grupoId}-${g.tipo}`} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                {g.grupoNome} ({g.tipo === 'E' ? 'Entrada' : 'Saída'})
              </span>
              <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {formatCurrencyBRL(g.valor)}
              </span>
            </div>
            <div className="h-2 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${pct}%` }}
                className={`h-full rounded ${g.tipo === 'E' ? 'bg-emerald-600' : 'bg-rose-600'}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DelinquencyAgingChart({ aging }: { aging: DelinquencySummary['aging'] }) {
  const buckets = [
    { label: '1 a 7 dias', value: aging.aging1to7, color: 'bg-amber-400' },
    { label: '8 a 15 dias', value: aging.aging8to15, color: 'bg-amber-500' },
    { label: '16 a 30 dias', value: aging.aging16to30, color: 'bg-orange-500' },
    { label: '31 a 60 dias', value: aging.aging31to60, color: 'bg-rose-500' },
    { label: '61 a 90 dias', value: aging.aging61to90, color: 'bg-rose-600' },
    { label: 'Acima de 90 dias', value: aging.agingOver90, color: 'bg-red-800' },
  ];

  const maxVal = Math.max(...buckets.map((b) => b.value), 0);
  if (maxVal <= 0) return <EmptyFinancialChart message="Nenhum valor vencido para compor a curva de aging." />;

  return (
    <div className="space-y-2.5">
      {buckets.map((b) => {
        const pct = b.value > 0 ? Math.max(4, Math.round((b.value / maxVal) * 100)) : 0;
        return (
          <div key={b.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">{b.label}</span>
              <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatCurrencyBRL(b.value)}
              </span>
            </div>
            <div className="h-2.5 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div style={{ width: `${pct}%` }} className={`h-full rounded ${b.color}`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SuppliersScheduleChart({ summary }: { summary: SuppliersOpenSummary }) {
  const buckets = [
    { label: 'Vencidos', value: summary.totalGeralVencido, color: 'bg-rose-600' },
    { label: 'Vence Hoje', value: summary.totalVenceHoje, color: 'bg-amber-500' },
    { label: '1 a 7 dias', value: summary.totalVence7Dias, color: 'bg-orange-500' },
    { label: '8 a 15 dias', value: summary.totalVence15Dias, color: 'bg-blue-600' },
    { label: '16 a 30 dias', value: summary.totalVence30Dias, color: 'bg-indigo-600' },
    { label: 'Acima de 30 dias', value: summary.totalVenceMais30, color: 'bg-slate-600 dark:bg-slate-400' },
  ];

  const maxVal = Math.max(...buckets.map((b) => b.value), 0);
  if (maxVal <= 0) return <EmptyFinancialChart message="Nenhum compromisso em aberto com fornecedores neste recorte." />;

  return (
    <div className="space-y-2.5">
      {buckets.map((b) => {
        const pct = b.value > 0 ? Math.max(4, Math.round((b.value / maxVal) * 100)) : 0;
        return (
          <div key={b.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">{b.label}</span>
              <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {formatCurrencyBRL(b.value)}
              </span>
            </div>
            <div className="h-2.5 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div style={{ width: `${pct}%` }} className={`h-full rounded ${b.color}`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
