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
