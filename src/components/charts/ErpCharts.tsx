import { useState } from 'react';
import type { DashboardMetrics } from '../../types/erp';
import { formatCurrencyBRL, formatNumberBR } from '../../utils/formatters';

function EmptyChart({ message = 'Sem registros para o período filtrado.' }: { message?: string }) {
  return (
    <div className="h-52 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
      {message}
    </div>
  );
}

// 1. Pedidos por dia (Barras verticais com tooltip interativo)
export function DailyOrdersChart({ data }: { data: DashboardMetrics['pedidosPorDia'] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!data.length) return <EmptyChart />;

  const sliced = data.slice(-20);
  const maxQty = Math.max(1, ...sliced.map((d) => d.quantidade));

  return (
    <div className="space-y-2">
      <div className="h-52 flex items-end gap-1.5 pt-6 pb-2 px-1 relative">
        {sliced.map((item, idx) => {
          const pct = Math.max(6, Math.round((item.quantidade / maxQty) * 100));
          const active = hoverIdx === idx;
          return (
            <div
              key={item.data}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="flex-1 min-w-[14px] h-full flex flex-col justify-end items-center relative group cursor-default"
            >
              {active && (
                <div className="absolute -top-2 z-10 px-2 py-1 rounded bg-slate-900 dark:bg-slate-700 text-white text-[11px] whitespace-nowrap shadow-sm pointer-events-none tabular-nums">
                  {item.label}: {item.quantidade} ped. · {formatCurrencyBRL(item.valor)}
                </div>
              )}
              <div
                style={{ height: `${pct}%` }}
                className={`w-full max-w-[28px] rounded-t transition-colors ${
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

// 2. Pedidos por mês (Barras agrupadas Loja 1 x Loja 2)
export function MonthlyOrdersChart({ data }: { data: DashboardMetrics['pedidosPorMes'] }) {
  if (!data.length) return <EmptyChart />;
  const sliced = data.slice(-12);
  const maxVal = Math.max(1, ...sliced.flatMap((m) => [m.loja1Qtd, m.loja2Qtd]));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
          Loja 1 (ALTERNATIVA)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
          Loja 2 (OPD)
        </span>
      </div>
      <div className="h-44 flex items-end gap-3 pt-4 pb-2">
        {sliced.map((m) => {
          const h1 = m.loja1Qtd > 0 ? Math.max(6, Math.round((m.loja1Qtd / maxVal) * 100)) : 2;
          const h2 = m.loja2Qtd > 0 ? Math.max(6, Math.round((m.loja2Qtd / maxVal) * 100)) : 2;
          return (
            <div key={m.mes} className="flex-1 min-w-[32px] h-full flex flex-col justify-end items-center">
              <div className="w-full h-full flex items-end justify-center gap-1">
                <div
                  title={`ALTERNATIVA (${m.label}): ${m.loja1Qtd} pedidos`}
                  style={{ height: `${h1}%` }}
                  className="w-3 sm:w-4 rounded-t bg-blue-600"
                />
                <div
                  title={`OPD (${m.label}): ${m.loja2Qtd} pedidos`}
                  style={{ height: `${h2}%` }}
                  className="w-3 sm:w-4 rounded-t bg-emerald-600"
                />
              </div>
              <span className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {m.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 3. Comparativo entre lojas
export function StoreComparisonChart({ data }: { data: DashboardMetrics['comparativoLojas'] }) {
  if (!data.length) return <EmptyChart />;
  const totalQtd = Math.max(1, data.reduce((acc, s) => acc + s.quantidade, 0));
  const totalVal = Math.max(1, data.reduce((acc, s) => acc + s.valorTotal, 0));

  return (
    <div className="space-y-5 py-2">
      {data.map((store) => {
        const pctQtd = Math.round((store.quantidade / totalQtd) * 100);
        const pctVal = Math.round((store.valorTotal / totalVal) * 100);
        const barColor = store.lojaId === 1 ? 'bg-blue-600' : 'bg-emerald-600';
        return (
          <div key={store.lojaId} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Loja {store.lojaId} · {store.lojaNome}
              </span>
              <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                {formatNumberBR(store.quantidade, 0)} pedidos ({pctQtd}%) · {formatCurrencyBRL(store.valorTotal)}
              </span>
            </div>
            <div className="h-3 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div style={{ width: `${pctVal}%` }} className={`h-full rounded ${barColor}`} />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Participação no faturamento do filtro: {pctVal}%
            </div>
          </div>
        );
      })}
    </div>
  );
}

// 4. Distribuição por situação
export function StatusDistributionChart({ data }: { data: DashboardMetrics['distribuicaoSituacao'] }) {
  if (!data.length) return <EmptyChart />;
  const total = Math.max(1, data.reduce((acc, s) => acc + s.quantidade, 0));

  const colorMap: Record<string, string> = {
    aguardando_confirmacao: 'bg-amber-500',
    aguardando_pagamento: 'bg-orange-500',
    confirmado: 'bg-blue-600',
    faturado: 'bg-emerald-600',
    cancelado: 'bg-red-600',
    devolvido: 'bg-rose-500',
    outros: 'bg-slate-500',
  };

  return (
    <div className="space-y-3 py-1">
      {data.map((item) => {
        const pct = Math.round((item.quantidade / total) * 100);
        return (
          <div key={item.categoria} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
              <span className="text-slate-600 dark:text-slate-400 tabular-nums">
                {item.quantidade} ({pct}%) · {formatCurrencyBRL(item.valorTotal)}
              </span>
            </div>
            <div className="h-2 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${Math.max(3, pct)}%` }}
                className={`h-full rounded ${colorMap[item.categoria] || 'bg-slate-600'}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// 5. Vendas por vendedor
export function SellerSalesChart({ data }: { data: DashboardMetrics['vendasPorVendedor'] }) {
  if (!data.length) return <EmptyChart />;
  const maxVal = Math.max(1, ...data.map((d) => d.valorTotal));

  return (
    <div className="space-y-3 py-1">
      {data.map((seller) => {
        const pct = Math.max(4, Math.round((seller.valorTotal / maxVal) * 100));
        return (
          <div key={String(seller.vendedorId || seller.vendedorNome)} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                {seller.vendedorNome}
              </span>
              <span className="text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {seller.quantidade} ped. · {formatCurrencyBRL(seller.valorTotal)}
              </span>
            </div>
            <div className="h-2 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div style={{ width: `${pct}%` }} className="h-full rounded bg-slate-800 dark:bg-blue-500" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// 6. Participação de marketplace
export function MarketplaceShareChart({ data }: { data: DashboardMetrics['participacaoMarketplace'] }) {
  if (!data.length) return <EmptyChart />;
  const totalQtd = Math.max(1, data.reduce((acc, d) => acc + d.quantidade, 0));
  const mkt = data[0] || { canal: 'Marketplace', quantidade: 0, valorTotal: 0 };
  const dir = data[1] || { canal: 'Venda Direta', quantidade: 0, valorTotal: 0 };
  const mktPct = Math.round((mkt.quantidade / totalQtd) * 100);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDash = (mktPct / 100) * circumference;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
      <div className="relative w-28 h-28 shrink-0">
        <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="12"
            className="text-slate-200 dark:text-slate-800"
          />
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="#2563EB"
            strokeWidth="12"
            strokeDasharray={`${strokeDash} ${circumference}`}
            strokeLinecap="butt"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">{mktPct}%</span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">Marketplace</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-3 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between font-medium text-slate-900 dark:text-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
              {mkt.canal}
            </span>
            <span className="tabular-nums">{mkt.quantidade} ped.</span>
          </div>
          <div className="text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
            {formatCurrencyBRL(mkt.valorTotal)}
          </div>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between font-medium text-slate-900 dark:text-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 dark:bg-slate-600 inline-block" />
              {dir.canal}
            </span>
            <span className="tabular-nums">{dir.quantidade} ped.</span>
          </div>
          <div className="text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
            {formatCurrencyBRL(dir.valorTotal)}
          </div>
        </div>
      </div>
    </div>
  );
}

// 7. Evolução dos valores vendidos (SVG linha dupla + total)
export function RevenueEvolutionChart({ data }: { data: DashboardMetrics['evolucaoValores'] }) {
  if (!data.length) return <EmptyChart />;
  const sliced = data.slice(-24);
  const w = 640;
  const h = 180;
  const padX = 24;
  const padY = 18;
  const maxVal = Math.max(1, ...sliced.map((d) => d.valorTotal));

  const toPoints = (getter: (item: (typeof sliced)[number]) => number) => {
    if (sliced.length === 1) {
      const y = h - padY - (getter(sliced[0]) / maxVal) * (h - padY * 2);
      return `${padX},${y} ${w - padX},${y}`;
    }
    return sliced
      .map((item, i) => {
        const x = padX + (i / (sliced.length - 1)) * (w - padX * 2);
        const y = h - padY - (getter(item) / maxVal) * (h - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-slate-900 dark:bg-slate-100 inline-block" />
          Total Vendido
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-blue-600 inline-block" />
          Loja 1 (ALTERNATIVA)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
          Loja 2 (OPD)
        </span>
      </div>
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-48 min-w-[420px]">
          <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
          <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="currentColor" strokeDasharray="3 3" className="text-slate-200 dark:text-slate-800" />
          <polyline fill="none" stroke="#2563EB" strokeWidth="2" points={toPoints((d) => d.valorLoja1)} />
          <polyline fill="none" stroke="#16A34A" strokeWidth="2" points={toPoints((d) => d.valorLoja2)} />
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="text-slate-900 dark:text-slate-100"
            points={toPoints((d) => d.valorTotal)}
          />
        </svg>
      </div>
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums px-1">
        <span>Início: {sliced[0]?.label}</span>
        <span>Pico diário: {formatCurrencyBRL(maxVal)}</span>
        <span>Fim: {sliced[sliced.length - 1]?.label}</span>
      </div>
    </div>
  );
}

// 8. Evolução do Faturamento: Período Atual vs. Período Anterior (SVG interativo)
export function PeriodComparisonEvolutionChart({
  data,
  comparacaoDisponivel,
}: {
  data: import('../../types/erp').AnalyticsSeriesPoint[];
  comparacaoDisponivel: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!data.length) return <EmptyChart />;

  const sliced = data.slice(-60);
  const w = 680;
  const h = 200;
  const padX = 28;
  const padY = 20;
  const maxVal = Math.max(
    1,
    ...sliced.flatMap((d) => [d.faturamento, d.faturamentoAnterior ?? 0]),
  );

  const getCoords = (idx: number, val: number) => {
    const x =
      sliced.length === 1
        ? w / 2
        : padX + (idx / (sliced.length - 1)) * (w - padX * 2);
    const y = h - padY - (val / maxVal) * (h - padY * 2);
    return { x, y };
  };

  const toPoints = (getter: (item: (typeof sliced)[number]) => number) => {
    if (sliced.length === 1) {
      const { y } = getCoords(0, getter(sliced[0]));
      return `${padX},${y} ${w - padX},${y}`;
    }
    return sliced
      .map((item, i) => {
        const { x, y } = getCoords(i, getter(item));
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const hovered = hoverIdx !== null ? sliced[hoverIdx] : null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-blue-600 inline-block" />
            Período Atual
          </span>
          {comparacaoDisponivel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-slate-400 inline-block" />
              Período Anterior Equivalente
            </span>
          )}
        </div>
        {hovered && (
          <div className="text-[11px] font-medium text-slate-800 dark:text-slate-200 tabular-nums">
            {hovered.label}: {formatCurrencyBRL(hovered.faturamento)}
            {comparacaoDisponivel && hovered.faturamentoAnterior !== null
              ? ` · Anterior: ${formatCurrencyBRL(hovered.faturamentoAnterior)}`
              : ''}
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-52 min-w-[440px]">
          <line
            x1={padX}
            y1={h - padY}
            x2={w - padX}
            y2={h - padY}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
          />
          <line
            x1={padX}
            y1={padY}
            x2={w - padX}
            y2={padY}
            stroke="currentColor"
            strokeDasharray="3 3"
            className="text-slate-200 dark:text-slate-800"
          />
          {comparacaoDisponivel && (
            <polyline
              fill="none"
              stroke="#94A3B8"
              strokeWidth="2"
              strokeDasharray="5 4"
              points={toPoints((d) => d.faturamentoAnterior ?? 0)}
            />
          )}
          <polyline
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.5"
            points={toPoints((d) => d.faturamento)}
          />
          {sliced.map((item, i) => {
            const { x, y } = getCoords(i, item.faturamento);
            const active = hoverIdx === i;
            return (
              <g
                key={item.chave}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x - (w - padX * 2) / Math.max(2, sliced.length * 2)}
                  y={0}
                  width={Math.max(8, (w - padX * 2) / Math.max(1, sliced.length))}
                  height={h}
                  fill="transparent"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={active ? 4.5 : sliced.length <= 31 ? 2.5 : 0}
                  fill="#2563EB"
                />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums px-1">
        <span>Início: {sliced[0]?.label}</span>
        <span>Pico no recorte: {formatCurrencyBRL(maxVal)}</span>
        <span>Fim: {sliced[sliced.length - 1]?.label}</span>
      </div>
    </div>
  );
}

// 9. Faturamento Mensal por Loja (Alternativa x OPD)
export function MonthlyRevenueByStoreChart({
  data,
}: {
  data: import('../../types/erp').AnalyticsSeriesPoint[];
}) {
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  if (!data.length) return <EmptyChart />;
  const sliced = data.slice(-12);
  const maxVal = Math.max(1, ...sliced.flatMap((m) => [m.valorLoja1, m.valorLoja2]));
  const hovered = sliced.find((m) => m.chave === hoverKey);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
            Loja 1 (ALTERNATIVA)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
            Loja 2 (OPD)
          </span>
        </div>
        {hovered && (
          <span className="text-[11px] font-medium text-slate-800 dark:text-slate-200 tabular-nums">
            {hovered.label}: L1 {formatCurrencyBRL(hovered.valorLoja1)} · L2 {formatCurrencyBRL(hovered.valorLoja2)}
          </span>
        )}
      </div>

      <div className="h-44 flex items-end gap-3 pt-4 pb-2">
        {sliced.map((m) => {
          const h1 = m.valorLoja1 > 0 ? Math.max(6, Math.round((m.valorLoja1 / maxVal) * 100)) : 2;
          const h2 = m.valorLoja2 > 0 ? Math.max(6, Math.round((m.valorLoja2 / maxVal) * 100)) : 2;
          return (
            <div
              key={m.chave}
              onMouseEnter={() => setHoverKey(m.chave)}
              onMouseLeave={() => setHoverKey(null)}
              className="flex-1 min-w-[32px] h-full flex flex-col justify-end items-center cursor-default"
            >
              <div className="w-full h-full flex items-end justify-center gap-1">
                <div
                  title={`ALTERNATIVA (${m.label}): ${formatCurrencyBRL(m.valorLoja1)}`}
                  style={{ height: `${h1}%` }}
                  className="w-3 sm:w-4 rounded-t bg-blue-600"
                />
                <div
                  title={`OPD (${m.label}): ${formatCurrencyBRL(m.valorLoja2)}`}
                  style={{ height: `${h2}%` }}
                  className="w-3 sm:w-4 rounded-t bg-emerald-600"
                />
              </div>
              <span className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {m.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 10. Quantidade de Pedidos por Período (Faturados vs. Em Aberto)
export function OrderCountEvolutionChart({
  data,
}: {
  data: import('../../types/erp').AnalyticsSeriesPoint[];
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!data.length) return <EmptyChart />;
  const sliced = data.slice(-24);
  const maxQty = Math.max(1, ...sliced.map((d) => d.pedidosFaturados + d.pedidosEmAberto));

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
          Faturados (no critério)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
          Em aberto / Trânsito
        </span>
      </div>

      <div className="h-48 flex items-end gap-1.5 pt-6 pb-2 px-1 relative">
        {sliced.map((item, idx) => {
          const total = item.pedidosFaturados + item.pedidosEmAberto;
          const totalPct = total > 0 ? Math.max(6, Math.round((total / maxQty) * 100)) : 2;
          const fatShare = total > 0 ? Math.round((item.pedidosFaturados / total) * 100) : 0;
          const active = hoverIdx === idx;
          return (
            <div
              key={item.chave}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="flex-1 min-w-[14px] h-full flex flex-col justify-end items-center relative cursor-default"
            >
              {active && (
                <div className="absolute -top-2 z-10 px-2 py-1 rounded bg-slate-900 dark:bg-slate-700 text-white text-[11px] whitespace-nowrap shadow-sm pointer-events-none tabular-nums">
                  {item.label}: {item.pedidosFaturados} fat. · {item.pedidosEmAberto} aberto
                </div>
              )}
              <div
                style={{ height: `${totalPct}%` }}
                className="w-full max-w-[26px] rounded-t overflow-hidden flex flex-col justify-end bg-amber-500"
              >
                <div
                  style={{ height: `${fatShare}%` }}
                  className="w-full bg-blue-600 transition-all"
                />
              </div>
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

// 11. Evolução do Ticket Médio
export function AvgTicketEvolutionChart({
  data,
}: {
  data: import('../../types/erp').AnalyticsSeriesPoint[];
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const valid = data.filter((d) => d.pedidosFaturados > 0).slice(-30);
  if (!valid.length) return <EmptyChart message="Sem pedidos faturados para calcular o ticket médio." />;

  const w = 640;
  const h = 180;
  const padX = 24;
  const padY = 18;
  const maxVal = Math.max(1, ...valid.map((d) => d.ticketMedio));
  const minVal = Math.min(...valid.map((d) => d.ticketMedio));
  const avgVal = valid.reduce((acc, d) => acc + d.ticketMedio, 0) / valid.length;

  const getCoords = (idx: number, val: number) => {
    const x =
      valid.length === 1 ? w / 2 : padX + (idx / (valid.length - 1)) * (w - padX * 2);
    const y = h - padY - (val / maxVal) * (h - padY * 2);
    return { x, y };
  };

  const points =
    valid.length === 1
      ? `${padX},${getCoords(0, valid[0].ticketMedio).y} ${w - padX},${getCoords(0, valid[0].ticketMedio).y}`
      : valid
          .map((item, i) => {
            const { x, y } = getCoords(i, item.ticketMedio);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ');

  const hovered = hoverIdx !== null ? valid[hoverIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
        <span>Ticket Médio por Pedido Faturado</span>
        {hovered && (
          <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
            {hovered.label}: {formatCurrencyBRL(hovered.ticketMedio)} ({hovered.pedidosFaturados} ped.)
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 min-w-[400px]">
          <line
            x1={padX}
            y1={h - padY}
            x2={w - padX}
            y2={h - padY}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
          />
          <polyline fill="none" stroke="#16A34A" strokeWidth="2.5" points={points} />
          {valid.map((item, i) => {
            const { x, y } = getCoords(i, item.ticketMedio);
            return (
              <circle
                key={item.chave}
                cx={x}
                cy={y}
                r={hoverIdx === i ? 4.5 : 2.5}
                fill="#16A34A"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              />
            );
          })}
        </svg>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums px-1">
        <span>Mínimo: {formatCurrencyBRL(minVal)}</span>
        <span>Média no recorte: {formatCurrencyBRL(avgVal)}</span>
        <span>Máximo: {formatCurrencyBRL(maxVal)}</span>
      </div>
    </div>
  );
}

