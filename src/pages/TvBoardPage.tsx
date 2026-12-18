import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Monitor, Moon, Radio, Sun } from 'lucide-react';
import { apiClient } from '../services/apiClient';
import type { AppPermissions, PedidoResumo, SalesDashboardResponse } from '../types/erp';
import { formatCurrencyBRL, formatDateSP, formatDateTimeSP, formatNumberBR, getDateInputValue } from '../utils/formatters';
import { closeTvRoute } from '../utils/tvSession';

const REFRESH_MS = 20_000;

interface TvBoardPageProps {
  appName: string;
  timezone: string;
  permissions: AppPermissions;
  onSessionExpired: () => void;
}

type OrdersScope = 'hoje' | 'recentes';

function isAuthError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : '';
  return /sessão|401|login novamente/i.test(message);
}

function formatClock(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

function formatLongDate(date: Date, timezone: string): string {
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    timeZone: timezone,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatOrderDate(iso: string, timezone: string, now: Date): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const dayFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone });
  return dayFormatter.format(date) === dayFormatter.format(now)
    ? formatDateSP(iso, timezone)
    : formatDateTimeSP(iso, timezone);
}

function variationLabel(pct: number | null | undefined, oneDay: boolean): string | null {
  if (pct === null || pct === undefined) return null;
  const sign = pct > 0 ? '+' : '';
  const base = oneDay ? 'vs. ontem' : 'vs. período anterior';
  return `${sign}${formatNumberBR(pct, 1)}% ${base}`;
}

export function TvBoardPage({ appName, timezone, permissions, onSessionExpired }: TvBoardPageProps) {
  const [now, setNow] = useState(() => new Date());
  const [todaySales, setTodaySales] = useState<SalesDashboardResponse | null>(null);
  const [trend, setTrend] = useState<SalesDashboardResponse | null>(null);
  const [orders, setOrders] = useState<PedidoResumo[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [ordersScope, setOrdersScope] = useState<OrdersScope>('hoje');
  const [dataSourceMode, setDataSourceMode] = useState<'sqlserver' | 'demo' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(() => new Set());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('beaver.tv.theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem('beaver.tv.theme', next);
    } catch {
      // A preferência permanece ativa nesta janela.
    }
  }
  const seenIds = useRef<Set<string> | null>(null);

  const canSales = permissions.dashboard;
  const canOrders = permissions.orders;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    function onFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!canSales && !canOrders) {
        setLoading(false);
        return;
      }
      try {
        const today = getDateInputValue(0);
        const trendStart = getDateInputValue(-13);
        const base = {
          lojaId: 'todas' as const,
          situacao: 'todas' as const,
          statusId: 'todos' as const,
          vendedorId: 'todos' as const,
        };

        const [salesRes, trendRes, ordersRes] = await Promise.all([
          canSales
            ? apiClient.getSalesDashboardAnalytics({
                ...base,
                dataInicio: today,
                dataFim: today,
                granularity: 'day',
              })
            : Promise.resolve(null),
          canSales
            ? apiClient.getSalesDashboardAnalytics({
                ...base,
                dataInicio: trendStart,
                dataFim: today,
                granularity: 'day',
              })
            : Promise.resolve(null),
          canOrders
            ? apiClient.getOrders({
                ...base,
                origem: 'todas',
                marketplace: 'todos',
                comNotaFiscal: 'todos',
                comVendaEfetivada: 'todos',
                dataInicio: today,
                dataFim: today,
                sortBy: 'data',
                sortDir: 'desc',
                page: 1,
                pageSize: 8,
              })
            : Promise.resolve(null),
        ]);

        let nextOrders = ordersRes;
        let scope: OrdersScope = 'hoje';
        if (canOrders && nextOrders && nextOrders.items.length === 0) {
          nextOrders = await apiClient.getOrders({
            ...base,
            origem: 'todas',
            marketplace: 'todos',
            comNotaFiscal: 'todos',
            comVendaEfetivada: 'todos',
            sortBy: 'data',
            sortDir: 'desc',
            page: 1,
            pageSize: 8,
          });
          scope = 'recentes';
        }

        if (cancelled) return;

        const items = nextOrders?.items ?? [];
        const previous = seenIds.current;
        if (previous) {
          const arrived = items.filter((item) => !previous.has(item.idLogico)).map((item) => item.idLogico);
          if (arrived.length > 0) {
            setFreshIds(new Set(arrived));
          }
        }
        seenIds.current = new Set(items.map((item) => item.idLogico));

        setTodaySales(salesRes);
        setTrend(trendRes);
        setOrders(items);
        setOrdersTotal(nextOrders?.total ?? 0);
        setOrdersScope(scope);
        setDataSourceMode(salesRes?.dataSourceMode ?? trendRes?.dataSourceMode ?? nextOrders?.dataSourceMode ?? null);
        setUpdatedAt(new Date());
        setError(null);
      } catch (err) {
        if (cancelled) return;
        if (isAuthError(err)) {
          onSessionExpired();
          return;
        }
        setError(err instanceof Error ? err.message : 'Falha ao atualizar o painel.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [canOrders, canSales, onSessionExpired]);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Alguns navegadores de TV bloqueiam tela cheia sem um gesto direto.
    }
  }

  const resumo = todaySales?.resumo;
  const oneDay = todaySales?.period.diasPeriodo === 1 || todaySales?.period.diasPeriodo === null;
  const delta = variationLabel(resumo?.variacaoFaturamentoPct, Boolean(oneDay));
  const deltaUp = (resumo?.variacaoFaturamentoPct ?? 0) > 0;
  const deltaDown = (resumo?.variacaoFaturamentoPct ?? 0) < 0;
  const stores = todaySales?.comparativoLojas ?? [];
  const sellers = (todaySales?.vendasPorVendedor ?? []).slice(0, 5);
  const maxSeller = Math.max(...sellers.map((seller) => seller.faturamento), 1);
  const series = trend?.serieTemporal ?? [];
  const maxSeries = Math.max(...series.map((point) => point.faturamento), 1);
  const secondsSinceUpdate = updatedAt ? Math.max(0, Math.floor((now.getTime() - updatedAt.getTime()) / 1000)) : null;

  return (
    <div data-theme={theme} className="tv-board h-screen w-screen overflow-hidden flex flex-col px-6 py-4 gap-4">
      <header className="flex items-center justify-between gap-6 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-400/15 text-emerald-300 px-3 py-1 text-sm font-semibold tracking-wide">
              <Radio className="w-4 h-4 animate-pulse" />
              AO VIVO
            </span>
            {dataSourceMode === 'demo' && (
              <span className="rounded-full bg-amber-400/15 text-amber-200 px-3 py-1 text-sm font-medium">
                Modo demonstração
              </span>
            )}
            {dataSourceMode === 'sqlserver' && (
              <span className="rounded-full bg-sky-400/15 text-sky-200 px-3 py-1 text-sm font-medium">
                SQL Server · somente leitura
              </span>
            )}
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight truncate">{appName}</h1>
          <p className="text-slate-400 text-lg">Alternativa e OPD · vendas de hoje</p>
        </div>

        <div className="text-right shrink-0">
          <div className="font-display text-6xl font-bold tabular-nums leading-none tracking-tight">
            {formatClock(now, timezone)}
          </div>
          <div className="mt-2 text-xl text-slate-300">{formatLongDate(now, timezone)}</div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            className="h-12 px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="h-12 px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            {isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
          </button>
          <button
            type="button"
            onClick={closeTvRoute}
            className="h-12 px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Monitor className="w-4 h-4" />
            Voltar ao sistema
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-2xl border border-red-400/40 bg-red-500/15 px-5 py-3 text-red-100 text-lg shrink-0">
          {error} O painel tenta de novo automaticamente.
        </div>
      )}

      {!canSales && !canOrders && (
        <div className="flex-1 grid place-items-center text-center">
          <div>
            <p className="text-3xl font-display font-semibold">Este usuário não pode ver o painel.</p>
            <p className="mt-3 text-xl text-slate-400">
              É preciso permissão de Dashboard de Vendas ou de Pedidos.
            </p>
          </div>
        </div>
      )}

      {(canSales || canOrders) && (
        <>
          {canSales && (
            <section className="grid grid-cols-12 gap-3 shrink-0">
              <KpiCard
                className="col-span-4"
                label="Faturamento de hoje"
                value={loading && !resumo ? '…' : formatCurrencyBRL(resumo?.faturamentoAtual)}
                hint={delta}
                hintClass={deltaUp ? 'text-emerald-300' : deltaDown ? 'text-rose-300' : 'text-slate-400'}
                hero
              />
              <KpiCard
                className="col-span-2"
                label="Pedidos faturados"
                value={loading && !resumo ? '…' : formatNumberBR(resumo?.pedidosFaturados, 0)}
              />
              <KpiCard
                className="col-span-2"
                label="Em aberto"
                value={loading && !resumo ? '…' : formatNumberBR(resumo?.pedidosEmAberto, 0)}
                hint="Fora do critério de faturamento"
              />
              <KpiCard
                className="col-span-2"
                label="Ticket médio"
                value={loading && !resumo ? '…' : formatCurrencyBRL(resumo?.ticketMedio)}
              />
              <KpiCard
                className="col-span-2"
                label="Unidades"
                value={loading && !resumo ? '…' : formatNumberBR(resumo?.unidadesVendidas, 0)}
                hint={
                  resumo
                    ? `${formatNumberBR(resumo.pedidosCancelados, 0)} cancelados`
                    : undefined
                }
              />
            </section>
          )}

          <section className={`grid gap-3 min-h-0 flex-1 ${canSales && canOrders ? 'grid-cols-12' : 'grid-cols-1'}`}>
            {canOrders && (
              <article
                className={`${canSales ? 'col-span-7' : ''} min-h-0 rounded-3xl bg-[#0d1b30] border border-white/8 flex flex-col overflow-hidden`}
              >
                <div className="px-6 py-4 flex items-end justify-between gap-4 border-b border-white/8">
                  <div>
                    <h2 className="font-display text-2xl font-semibold">Últimos pedidos</h2>
                    <p className="text-slate-400 text-base mt-1">
                      {ordersScope === 'hoje'
                        ? `${formatNumberBR(ordersTotal, 0)} pedidos hoje`
                        : 'Nenhum pedido hoje — mostrando os mais recentes'}
                    </p>
                  </div>
                  <span className="text-slate-500 text-sm tabular-nums">
                    {secondsSinceUpdate === null
                      ? 'Atualizando…'
                      : `Atualizado há ${secondsSinceUpdate}s`}
                  </span>
                </div>
                <div className="flex-1 min-h-0 flex flex-col">
                  {orders.length === 0 && (
                    <div className="flex-1 grid place-items-center text-slate-400 text-2xl">
                      {loading ? 'Carregando pedidos…' : 'Nenhum pedido para exibir.'}
                    </div>
                  )}
                  {orders.map((order) => (
                    <div
                      key={order.idLogico}
                      className={`flex-1 min-h-0 grid grid-cols-[9rem_7.5rem_1fr_9rem_8.5rem] items-center gap-3 px-6 border-b border-white/6 last:border-b-0 ${
                        freshIds.has(order.idLogico) ? 'tv-row-fresh' : ''
                      }`}
                    >
                      <span className="text-lg font-semibold tabular-nums text-slate-200">
                        {formatOrderDate(order.data, timezone, now)}
                      </span>
                      <span className="text-lg font-medium text-sky-200 truncate">{order.lojaNome}</span>
                      <div className="min-w-0">
                        <div className="text-xl font-semibold truncate">{order.clienteNome}</div>
                        <div className="text-sm text-slate-400 truncate">
                          #{order.numeroPedido}
                          {order.vendedorNome ? ` · ${order.vendedorNome}` : ''}
                          {order.ehMarketplace && order.marketplaceOrigem ? ` · ${order.marketplaceOrigem}` : ''}
                        </div>
                      </div>
                      <span
                        className={`justify-self-start text-sm font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full ${
                          order.cancelado
                            ? 'bg-rose-400/15 text-rose-200'
                            : order.situacaoCategoria === 'faturado'
                              ? 'bg-emerald-400/15 text-emerald-200'
                              : 'bg-amber-400/15 text-amber-100'
                        }`}
                      >
                        {order.cancelado ? 'Cancelado' : order.situacaoLabel}
                      </span>
                      <span className="text-right text-2xl font-bold tabular-nums">
                        {formatCurrencyBRL(order.valorTotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            )}

            {canSales && (
              <div className={`${canOrders ? 'col-span-5' : ''} min-h-0 grid grid-rows-3 gap-3`}>
                <article className="rounded-3xl bg-[#0d1b30] border border-white/8 p-5 min-h-0 flex flex-col">
                  <h2 className="font-display text-xl font-semibold mb-3">Lojas hoje</h2>
                  <div className="grid grid-cols-2 gap-3 flex-1 min-h-0">
                    {(stores.length > 0 ? stores : [{ lojaId: 0, lojaNome: '—', faturamento: 0, pedidosFaturados: 0, ticketMedio: 0 }]).map(
                      (store, index) => (
                        <div
                          key={`${store.lojaId}-${store.lojaNome}`}
                          className={`rounded-2xl px-4 py-3 flex flex-col justify-between ${
                            index % 2 === 0 ? 'bg-sky-400/10' : 'bg-amber-400/10'
                          }`}
                        >
                          <div className="text-lg font-medium text-slate-200 truncate">{store.lojaNome}</div>
                          <div>
                            <div className="text-3xl font-bold tabular-nums tracking-tight">
                              {formatCurrencyBRL(store.faturamento)}
                            </div>
                            <div className="text-sm text-slate-300 mt-1">
                              {formatNumberBR(store.pedidosFaturados, 0)} pedidos · ticket {formatCurrencyBRL(store.ticketMedio)}
                            </div>
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                </article>

                <article className="rounded-3xl bg-[#0d1b30] border border-white/8 p-5 min-h-0 flex flex-col">
                  <h2 className="font-display text-xl font-semibold mb-3">Vendedores</h2>
                  <div className="flex-1 min-h-0 flex flex-col justify-center gap-2.5">
                    {sellers.length === 0 && (
                      <p className="text-slate-400 text-lg">{loading ? 'Carregando…' : 'Sem vendas faturadas hoje.'}</p>
                    )}
                    {sellers.map((seller) => (
                      <div key={`${seller.vendedorId ?? 's'}-${seller.vendedorNome}`} className="grid grid-cols-[9rem_1fr_7rem] items-center gap-3">
                        <span className="truncate text-base text-slate-200">{seller.vendedorNome}</span>
                        <div className="h-3 rounded-full bg-white/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-400"
                            style={{ width: `${Math.max(6, (seller.faturamento / maxSeller) * 100)}%` }}
                          />
                        </div>
                        <span className="text-right text-base font-semibold tabular-nums">
                          {formatCurrencyBRL(seller.faturamento)}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>

                <article className="rounded-3xl bg-[#0d1b30] border border-white/8 p-5 min-h-0 flex flex-col">
                  <div className="flex items-baseline justify-between gap-3 mb-3">
                    <h2 className="font-display text-xl font-semibold">Últimos 14 dias</h2>
                    <span className="text-sm text-slate-400">
                      {trend ? formatCurrencyBRL(trend.resumo.faturamentoAtual) : ''}
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 flex items-end gap-1.5">
                    {series.map((point) => (
                      <div key={point.chave} className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0">
                        <div
                          className="w-full rounded-t-md bg-sky-400/80"
                          style={{
                            height: `${point.faturamento > 0 ? Math.max(8, (point.faturamento / maxSeries) * 100) : 2}%`,
                          }}
                          title={`${point.label}: ${formatCurrencyBRL(point.faturamento)}`}
                        />
                        <span className="text-[10px] text-slate-500 tabular-nums truncate w-full text-center">
                          {point.label.replace(/\/\d{4}$/, '')}
                        </span>
                      </div>
                    ))}
                    {series.length === 0 && (
                      <p className="text-slate-400 text-lg">{loading ? 'Carregando série…' : 'Sem série no período.'}</p>
                    )}
                  </div>
                </article>
              </div>
            )}
          </section>
        </>
      )}

      <footer className="shrink-0 flex items-center justify-between text-sm text-slate-500">
        <span>
          Atualização a cada {REFRESH_MS / 1000}s
          {updatedAt ? ` · última leitura ${formatDateTimeSP(updatedAt.toISOString(), timezone)}` : ''}
        </span>
        <span>A sessão do painel dura 12 horas. Depois disso, entre de novo neste navegador.</span>
      </footer>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  hintClass,
  hero,
  className,
}: {
  label: string;
  value: string;
  hint?: string | null;
  hintClass?: string;
  hero?: boolean;
  className?: string;
}) {
  return (
    <article className={`rounded-3xl bg-[#0d1b30] border border-white/8 px-5 py-4 ${className ?? ''}`}>
      <div className="text-sm uppercase tracking-[0.14em] text-slate-400">{label}</div>
      <div className={`mt-2 font-display font-bold tabular-nums tracking-tight leading-none ${hero ? 'text-5xl' : 'text-4xl'}`}>
        {value}
      </div>
      {hint && <div className={`mt-2 text-base ${hintClass ?? 'text-slate-400'}`}>{hint}</div>}
    </article>
  );
}
