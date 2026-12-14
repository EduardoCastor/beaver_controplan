import sqlLib from 'mssql';
import { getSqlPool } from '../sqlServerClient.ts';
import type {
  CashFlowProjectedItem,
  CashFlowSummary,
  CashFlowTransaction,
  DelinquencySummary,
  DelinquentClient,
  FinancialDateField,
  FinancialKpis,
  FinancialTitleStatus,
  FinancialTitlesSummary,
  PayableItem,
  ReceivableItem,
  SupplierOpenItem,
  SuppliersOpenSummary,
} from '../../../src/types/financial.ts';

function parseStartDate(ymd?: string): Date | undefined {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return undefined;
  const d = new Date(`${ymd}T00:00:00`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function parseEndDate(ymd?: string): Date | undefined {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return undefined;
  const d = new Date(`${ymd}T23:59:59.997`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function toIsoOrNull(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function toYmdLabel(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}`;
}

function mapTitleStatus(row: {
  pagamento: unknown;
  valorPago: number;
  saldoAberto: number;
  isOverdue: number;
}): FinancialTitleStatus {
  if (row.pagamento) return 'pago';
  if (row.valorPago > 0.009 && row.saldoAberto > 0.009) return 'parcial';
  if (row.isOverdue === 1) return 'vencido';
  return 'aberto';
}

const STATUS_LABELS: Record<FinancialTitleStatus, string> = {
  aberto: 'Em Aberto',
  vencido: 'Vencido',
  parcial: 'Parcial',
  pago: 'Quitado',
};

const OPEN_BALANCE_SQL = (alias: string) =>
  `CASE WHEN ${alias}.dt_pago IS NOT NULL THEN CAST(0 AS DECIMAL(18,2)) WHEN (ISNULL(${alias}.Vl_titulo, 0) - ISNULL(${alias}.vl_pago, 0)) > 0 THEN (ISNULL(${alias}.Vl_titulo, 0) - ISNULL(${alias}.vl_pago, 0)) ELSE CAST(0 AS DECIMAL(18,2)) END`;

const IS_OPEN_CONDITION = (alias: string) =>
  `${alias}.dt_pago IS NULL AND ISNULL(${alias}.Vl_titulo, 0) > 0 AND (ISNULL(${alias}.Vl_titulo, 0) - ISNULL(${alias}.vl_pago, 0)) > 0.009`;

const IS_OVERDUE_CONDITION = (alias: string) =>
  `${IS_OPEN_CONDITION(alias)} AND ${alias}.dt_venc IS NOT NULL AND CAST(${alias}.dt_venc AS DATE) < CAST(GETDATE() AS DATE)`;

const FLOW_TYPE_SQL = `
  CASE
    WHEN UPPER(LTRIM(RTRIM(COALESCE(NULLIF(LTRIM(RTRIM(cg.DC)), ''), NULLIF(LTRIM(RTRIM(bm.DC)), ''), NULLIF(LTRIM(RTRIM(cm.dc)), ''), '')))) IN ('D', 'S', '-') THEN 'S'
    WHEN UPPER(LTRIM(RTRIM(COALESCE(NULLIF(LTRIM(RTRIM(cg.DC)), ''), NULLIF(LTRIM(RTRIM(bm.DC)), ''), NULLIF(LTRIM(RTRIM(cm.dc)), ''), '')))) IN ('C', 'E', '+') THEN 'E'
    WHEN ISNULL(ff.valor, 0) < 0 THEN 'S'
    ELSE 'E'
  END
`;

export async function queryFinancialKpis(opts?: {
  lojaId?: number;
  startDate?: string;
  endDate?: string;
}): Promise<Omit<FinancialKpis, 'dataSourceMode' | 'sqlServerConfigured' | 'message'>> {
  const pool = await getSqlPool();
  const req = pool.request();

  const hasLoja = Boolean(opts?.lojaId && opts.lojaId > 0);
  if (hasLoja) {
    req.input('lojaId', sqlLib.Int, opts!.lojaId!);
  }

  const startDt = parseStartDate(opts?.startDate);
  const endDt = parseEndDate(opts?.endDate);
  if (startDt) req.input('startDate', sqlLib.DateTime, startDt);
  if (endDt) req.input('endDate', sqlLib.DateTime, endDt);

  const lojaFilter = (alias: string) => (hasLoja ? ` AND ${alias}.lojaID = @lojaId` : '');
  const lojaBankFilter = hasLoja ? ' AND bc.Lojaid = @lojaId' : '';
  const lojaCashFilter = hasLoja ? ' AND cx.lojaID = @lojaId' : '';
  const paidRangeFilter = (alias: string) => {
    if (startDt && endDt) return ` AND ${alias}.dt_pago >= @startDate AND ${alias}.dt_pago <= @endDate`;
    if (startDt) return ` AND ${alias}.dt_pago >= @startDate`;
    if (endDt) return ` AND ${alias}.dt_pago <= @endDate`;
    return ` AND ${alias}.dt_pago >= DATEADD(month, DATEDIFF(month, 0, GETDATE()), 0)`;
  };

  const res = await req.query<{
    recOpen: number;
    recOverdue: number;
    recUpcoming: number;
    payOpen: number;
    payOverdue: number;
    payUpcoming: number;
    inflowPeriod: number;
    outflowPeriod: number;
    bankBalance: number;
    cashBalance: number;
    delinquentCount: number;
    openSuppliersCount: number;
  }>(`
    SELECT
      (SELECT ISNULL(SUM(${OPEN_BALANCE_SQL('r')}), 0) FROM dbo.cntReceber r WHERE ${IS_OPEN_CONDITION('r')}${lojaFilter('r')}) AS recOpen,
      (SELECT ISNULL(SUM(${OPEN_BALANCE_SQL('r')}), 0) FROM dbo.cntReceber r WHERE ${IS_OVERDUE_CONDITION('r')}${lojaFilter('r')}) AS recOverdue,
      (SELECT ISNULL(SUM(${OPEN_BALANCE_SQL('r')}), 0) FROM dbo.cntReceber r WHERE ${IS_OPEN_CONDITION('r')} AND (r.dt_venc IS NULL OR CAST(r.dt_venc AS DATE) >= CAST(GETDATE() AS DATE))${lojaFilter('r')}) AS recUpcoming,
      (SELECT ISNULL(SUM(${OPEN_BALANCE_SQL('p')}), 0) FROM dbo.cntPagar p WHERE ${IS_OPEN_CONDITION('p')}${lojaFilter('p')}) AS payOpen,
      (SELECT ISNULL(SUM(${OPEN_BALANCE_SQL('p')}), 0) FROM dbo.cntPagar p WHERE ${IS_OVERDUE_CONDITION('p')}${lojaFilter('p')}) AS payOverdue,
      (SELECT ISNULL(SUM(${OPEN_BALANCE_SQL('p')}), 0) FROM dbo.cntPagar p WHERE ${IS_OPEN_CONDITION('p')} AND (p.dt_venc IS NULL OR CAST(p.dt_venc AS DATE) >= CAST(GETDATE() AS DATE))${lojaFilter('p')}) AS payUpcoming,
      (SELECT ISNULL(SUM(ISNULL(r.vl_pago, 0)), 0) FROM dbo.cntReceber r WHERE r.dt_pago IS NOT NULL${paidRangeFilter('r')}${lojaFilter('r')}) AS inflowPeriod,
      (SELECT ISNULL(SUM(ISNULL(p.vl_pago, 0)), 0) FROM dbo.cntPagar p WHERE p.dt_pago IS NOT NULL${paidRangeFilter('p')}${lojaFilter('p')}) AS outflowPeriod,
      (SELECT ISNULL(SUM(ISNULL(bc.SaldoAtual, 0)), 0) FROM dbo.BancoConta bc WHERE bc.Ativo = 1${lojaBankFilter}) AS bankBalance,
      (SELECT ISNULL(SUM(ISNULL(cx.vl_saldo, 0)), 0) FROM dbo.caixa cx WHERE cx.Ativo = 1${lojaCashFilter}) AS cashBalance,
      (SELECT COUNT(DISTINCT r.clienteId) FROM dbo.cntReceber r WHERE ${IS_OVERDUE_CONDITION('r')}${lojaFilter('r')}) AS delinquentCount,
      (SELECT COUNT(DISTINCT p.fornecedorID) FROM dbo.cntPagar p WHERE ${IS_OPEN_CONDITION('p')}${lojaFilter('p')}) AS openSuppliersCount;
  `);

  const storeReq = pool.request();
  if (hasLoja) storeReq.input('lojaId', sqlLib.Int, opts!.lojaId!);

  const storeRes = await storeReq.query<{
    lojaId: number;
    lojaNome: string;
    receivableOpen: number;
    receivableOverdue: number;
    payableOpen: number;
    payableOverdue: number;
  }>(`
    SELECT
      l.lojaID AS lojaId,
      ISNULL(RTRIM(l.ds_loja), 'Loja ' + CAST(l.lojaID AS VARCHAR(5))) AS lojaNome,
      ISNULL((SELECT SUM(${OPEN_BALANCE_SQL('r')}) FROM dbo.cntReceber r WHERE r.lojaID = l.lojaID AND ${IS_OPEN_CONDITION('r')}), 0) AS receivableOpen,
      ISNULL((SELECT SUM(${OPEN_BALANCE_SQL('r')}) FROM dbo.cntReceber r WHERE r.lojaID = l.lojaID AND ${IS_OVERDUE_CONDITION('r')}), 0) AS receivableOverdue,
      ISNULL((SELECT SUM(${OPEN_BALANCE_SQL('p')}) FROM dbo.cntPagar p WHERE p.lojaID = l.lojaID AND ${IS_OPEN_CONDITION('p')}), 0) AS payableOpen,
      ISNULL((SELECT SUM(${OPEN_BALANCE_SQL('p')}) FROM dbo.cntPagar p WHERE p.lojaID = l.lojaID AND ${IS_OVERDUE_CONDITION('p')}), 0) AS payableOverdue
    FROM dbo.loja l
    WHERE l.lojaID IN (1, 2)${hasLoja ? ' AND l.lojaID = @lojaId' : ''}
    ORDER BY l.lojaID ASC;
  `);

  const row = res.recordset[0] || {
    recOpen: 0,
    recOverdue: 0,
    recUpcoming: 0,
    payOpen: 0,
    payOverdue: 0,
    payUpcoming: 0,
    inflowPeriod: 0,
    outflowPeriod: 0,
    bankBalance: 0,
    cashBalance: 0,
    delinquentCount: 0,
    openSuppliersCount: 0,
  };

  return {
    totalReceivableOpen: Number(row.recOpen || 0),
    totalReceivableOverdue: Number(row.recOverdue || 0),
    totalReceivableUpcoming: Number(row.recUpcoming || 0),
    totalPayableOpen: Number(row.payOpen || 0),
    totalPayableOverdue: Number(row.payOverdue || 0),
    totalPayableUpcoming: Number(row.payUpcoming || 0),
    realizedInflowMonth: Number(row.inflowPeriod || 0),
    realizedOutflowMonth: Number(row.outflowPeriod || 0),
    cashAndBankBalance: Number(row.bankBalance || 0) + Number(row.cashBalance || 0),
    delinquentClientsCount: Number(row.delinquentCount || 0),
    openSuppliersCount: Number(row.openSuppliersCount || 0),
    storeBreakdown: storeRes.recordset.map((s) => ({
      lojaId: Number(s.lojaId),
      lojaNome: String(s.lojaNome || `Loja ${s.lojaId}`).trim(),
      receivableOpen: Number(s.receivableOpen || 0),
      receivableOverdue: Number(s.receivableOverdue || 0),
      payableOpen: Number(s.payableOpen || 0),
      payableOverdue: Number(s.payableOverdue || 0),
    })),
    periodStart: opts?.startDate,
    periodEnd: opts?.endDate,
  };
}

function buildTitlesSortClause(
  sortBy: string | undefined,
  sortDir: 'asc' | 'desc' | undefined,
  kind: 'receivable' | 'payable',
): string {
  const dir = sortDir === 'desc' ? 'DESC' : 'ASC';
  const alias = kind === 'receivable' ? 'r' : 'p';
  const idCol = kind === 'receivable' ? 'cntReceberId' : 'cntPagarId';
  switch (sortBy) {
    case 'emissao':
      return `${alias}.dt_emi ${dir}, ${alias}.${idCol} DESC`;
    case 'pagamento':
      return `${alias}.dt_pago ${dir}, ${alias}.${idCol} DESC`;
    case 'valorTitulo':
      return `ISNULL(${alias}.Vl_titulo, 0) ${dir}, ${alias}.${idCol} DESC`;
    case 'saldoAberto':
      return `(${OPEN_BALANCE_SQL(alias)}) ${dir}, ${alias}.dt_venc ASC`;
    case 'diasAtraso':
      return `CASE WHEN ${IS_OVERDUE_CONDITION(alias)} THEN DATEDIFF(day, CAST(${alias}.dt_venc AS DATE), CAST(GETDATE() AS DATE)) ELSE 0 END ${dir}, ${alias}.dt_venc ASC`;
    case 'clienteNome':
      return kind === 'receivable'
        ? `ISNULL(c.Nome, '') ${dir}, ${alias}.dt_venc ASC`
        : `ISNULL(f.razao_social, '') ${dir}, ${alias}.dt_venc ASC`;
    case 'fornecedorNome':
      return kind === 'payable'
        ? `ISNULL(f.razao_social, '') ${dir}, ${alias}.dt_venc ASC`
        : `${alias}.dt_venc ${dir}`;
    case 'vencimento':
    default:
      return `${alias}.dt_venc ${dir}, ${alias}.${idCol} DESC`;
  }
}

export async function queryReceivables(opts: {
  page: number;
  pageSize: number;
  search?: string;
  lojaId?: number;
  status?: string;
  startDate?: string;
  endDate?: string;
  dateField?: FinancialDateField;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}): Promise<{ data: ReceivableItem[]; total: number; summary: FinancialTitlesSummary }> {
  const pool = await getSqlPool();
  const req = pool.request();
  const offset = (opts.page - 1) * opts.pageSize;

  let where = '1=1';
  if (opts.search) {
    req.input('search', sqlLib.VarChar, `%${opts.search}%`);
    where += ' AND (r.Titulo LIKE @search OR c.Nome LIKE @search OR c.CNPJ_CPF LIKE @search)';
  }
  if (opts.lojaId && opts.lojaId > 0) {
    req.input('lojaId', sqlLib.Int, opts.lojaId);
    where += ' AND r.lojaID = @lojaId';
  }
  if (opts.status === 'vencido') {
    where += ` AND ${IS_OVERDUE_CONDITION('r')}`;
  } else if (opts.status === 'aberto') {
    where += ` AND ${IS_OPEN_CONDITION('r')} AND (r.dt_venc IS NULL OR CAST(r.dt_venc AS DATE) >= CAST(GETDATE() AS DATE))`;
  } else if (opts.status === 'parcial') {
    where += ` AND ${IS_OPEN_CONDITION('r')} AND ISNULL(r.vl_pago, 0) > 0.009`;
  } else if (opts.status === 'pago') {
    where += ' AND r.dt_pago IS NOT NULL';
  }

  const dateCol =
    opts.dateField === 'emissao' ? 'r.dt_emi' : opts.dateField === 'pagamento' ? 'r.dt_pago' : 'r.dt_venc';
  const startDt = parseStartDate(opts.startDate);
  const endDt = parseEndDate(opts.endDate);
  if (startDt) {
    req.input('startDate', sqlLib.DateTime, startDt);
    where += ` AND ${dateCol} >= @startDate`;
  }
  if (endDt) {
    req.input('endDate', sqlLib.DateTime, endDt);
    where += ` AND ${dateCol} <= @endDate`;
  }

  req.input('offset', sqlLib.Int, offset);
  req.input('limit', sqlLib.Int, opts.pageSize);

  const orderBy = buildTitlesSortClause(opts.sortBy, opts.sortDir, 'receivable');

  const dataQuery = `
    SELECT
      r.cntReceberId AS id,
      r.lojaID AS lojaId,
      ISNULL(RTRIM(l.ds_loja), 'Loja ' + CAST(r.lojaID AS VARCHAR(5))) AS lojaNome,
      r.clienteId,
      ISNULL(RTRIM(c.Nome), 'Cliente ' + CAST(r.clienteId AS VARCHAR(10))) AS clienteNome,
      ISNULL(RTRIM(c.CNPJ_CPF), '') AS clienteCnpjCpf,
      ISNULL(RTRIM(r.Titulo), '') AS titulo,
      r.dt_emi AS emissao,
      r.dt_venc AS vencimento,
      r.dt_pago AS pagamento,
      ISNULL(r.Vl_titulo, 0) AS valorTitulo,
      ISNULL(r.vl_pago, 0) AS valorPago,
      ISNULL(r.vl_desc, 0) AS valorDesconto,
      ISNULL(r.vl_acre, 0) AS valorAcrescimo,
      (${OPEN_BALANCE_SQL('r')}) AS saldoAberto,
      CASE WHEN ${IS_OVERDUE_CONDITION('r')} THEN 1 ELSE 0 END AS isOverdue,
      CASE
        WHEN ${IS_OVERDUE_CONDITION('r')} THEN DATEDIFF(day, CAST(r.dt_venc AS DATE), CAST(GETDATE() AS DATE))
        ELSE 0
      END AS diasAtraso,
      NULLIF(RTRIM(r.CodBanco), '') AS banco,
      NULLIF(LTRIM(RTRIM(CAST(r.obs AS VARCHAR(MAX)))), '') AS observacao,
      COUNT(*) OVER() AS totalCount
    FROM dbo.cntReceber r
    LEFT JOIN dbo.cliente c ON c.clienteId = r.clienteId
    LEFT JOIN dbo.loja l ON l.lojaID = r.lojaID
    WHERE ${where}
    ORDER BY ${orderBy}
    OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
  `;

  const statusAggQuery = `
    SELECT
      CASE
        WHEN r.dt_pago IS NOT NULL THEN 'pago'
        WHEN ISNULL(r.vl_pago, 0) > 0.009 AND (ISNULL(r.Vl_titulo, 0) - ISNULL(r.vl_pago, 0)) > 0.009 THEN 'parcial'
        WHEN ${IS_OVERDUE_CONDITION('r')} THEN 'vencido'
        ELSE 'aberto'
      END AS statusKey,
      COUNT(*) AS quantidade,
      ISNULL(SUM(ISNULL(r.Vl_titulo, 0)), 0) AS totalValorTitulo,
      ISNULL(SUM(ISNULL(r.vl_pago, 0)), 0) AS totalValorPago,
      ISNULL(SUM(${OPEN_BALANCE_SQL('r')}), 0) AS totalSaldoAberto,
      ISNULL(SUM(CASE WHEN ${IS_OVERDUE_CONDITION('r')} THEN ${OPEN_BALANCE_SQL('r')} ELSE 0 END), 0) AS totalVencido
    FROM dbo.cntReceber r
    LEFT JOIN dbo.cliente c ON c.clienteId = r.clienteId
    WHERE ${where}
    GROUP BY
      CASE
        WHEN r.dt_pago IS NOT NULL THEN 'pago'
        WHEN ISNULL(r.vl_pago, 0) > 0.009 AND (ISNULL(r.Vl_titulo, 0) - ISNULL(r.vl_pago, 0)) > 0.009 THEN 'parcial'
        WHEN ${IS_OVERDUE_CONDITION('r')} THEN 'vencido'
        ELSE 'aberto'
      END;
  `;

  const timelineQuery = `
    SELECT TOP 31
      CONVERT(VARCHAR(10), CAST(${dateCol} AS DATE), 23) AS dataKey,
      COUNT(*) AS quantidade,
      ISNULL(SUM(ISNULL(r.Vl_titulo, 0)), 0) AS valorTitulo,
      ISNULL(SUM(${OPEN_BALANCE_SQL('r')}), 0) AS saldoAberto
    FROM dbo.cntReceber r
    LEFT JOIN dbo.cliente c ON c.clienteId = r.clienteId
    WHERE ${where} AND ${dateCol} IS NOT NULL
    GROUP BY CAST(${dateCol} AS DATE)
    ORDER BY CAST(${dateCol} AS DATE) ASC;
  `;

  const summaryReq = pool.request();
  const timelineReq = pool.request();
  for (const r of [summaryReq, timelineReq]) {
    if (opts.search) r.input('search', sqlLib.VarChar, `%${opts.search}%`);
    if (opts.lojaId && opts.lojaId > 0) r.input('lojaId', sqlLib.Int, opts.lojaId);
    if (startDt) r.input('startDate', sqlLib.DateTime, startDt);
    if (endDt) r.input('endDate', sqlLib.DateTime, endDt);
  }

  const [dataRes, statusRes, timelineRes] = await Promise.all([
    req.query<any>(dataQuery),
    summaryReq.query<any>(statusAggQuery),
    timelineReq.query<any>(timelineQuery),
  ]);

  const total = dataRes.recordset.length > 0 ? Number(dataRes.recordset[0].totalCount || 0) : 0;

  const data: ReceivableItem[] = dataRes.recordset.map((row: any) => {
    const valorPago = Number(row.valorPago || 0);
    const saldoAberto = Number(row.saldoAberto || 0);
    const isOverdue = Number(row.isOverdue || 0);
    const pagamento = toIsoOrNull(row.pagamento);
    return {
      id: Number(row.id),
      lojaId: Number(row.lojaId),
      lojaNome: String(row.lojaNome || `Loja ${row.lojaId}`).trim(),
      clienteId: Number(row.clienteId),
      clienteNome: String(row.clienteNome || '').trim(),
      clienteCnpjCpf: String(row.clienteCnpjCpf || '').trim(),
      titulo: String(row.titulo || '').trim(),
      emissao: toIsoOrNull(row.emissao),
      vencimento: toIsoOrNull(row.vencimento),
      pagamento,
      valorTitulo: Number(row.valorTitulo || 0),
      valorPago,
      valorDesconto: Number(row.valorDesconto || 0),
      valorAcrescimo: Number(row.valorAcrescimo || 0),
      saldoAberto,
      diasAtraso: Math.max(0, Number(row.diasAtraso || 0)),
      status: mapTitleStatus({ pagamento, valorPago, saldoAberto, isOverdue }),
      banco: row.banco ? String(row.banco).trim() : null,
      observacao: row.observacao ? String(row.observacao).trim() : null,
    };
  });

  let totalValorTitulo = 0;
  let totalValorPago = 0;
  let totalSaldoAberto = 0;
  let totalVencido = 0;
  let totalTitulos = 0;
  const statusDistribution = statusRes.recordset.map((s: any) => {
    const key = String(s.statusKey) as FinancialTitleStatus;
    const qty = Number(s.quantidade || 0);
    const val = Number(s.totalValorTitulo || 0);
    const open = Number(s.totalSaldoAberto || 0);
    totalTitulos += qty;
    totalValorTitulo += val;
    totalValorPago += Number(s.totalValorPago || 0);
    totalSaldoAberto += open;
    totalVencido += Number(s.totalVencido || 0);
    return {
      status: key,
      label: STATUS_LABELS[key] || key,
      quantidade: qty,
      valorTotal: val,
      saldoAberto: open,
    };
  });

  const timeline = timelineRes.recordset.map((t: any) => ({
    data: String(t.dataKey),
    label: toYmdLabel(String(t.dataKey)),
    valorTitulo: Number(t.valorTitulo || 0),
    saldoAberto: Number(t.saldoAberto || 0),
    quantidade: Number(t.quantidade || 0),
  }));

  return {
    data,
    total,
    summary: {
      totalValorTitulo,
      totalValorPago,
      totalSaldoAberto,
      totalVencido,
      totalTitulos,
      statusDistribution,
      timeline,
    },
  };
}

export async function queryPayables(opts: {
  page: number;
  pageSize: number;
  search?: string;
  lojaId?: number;
  status?: string;
  startDate?: string;
  endDate?: string;
  dateField?: FinancialDateField;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}): Promise<{ data: PayableItem[]; total: number; summary: FinancialTitlesSummary }> {
  const pool = await getSqlPool();
  const req = pool.request();
  const offset = (opts.page - 1) * opts.pageSize;

  let where = '1=1';
  if (opts.search) {
    req.input('search', sqlLib.VarChar, `%${opts.search}%`);
    where += ' AND (p.Titulo LIKE @search OR f.razao_social LIKE @search OR f.cnpj LIKE @search)';
  }
  if (opts.lojaId && opts.lojaId > 0) {
    req.input('lojaId', sqlLib.Int, opts.lojaId);
    where += ' AND p.lojaID = @lojaId';
  }
  if (opts.status === 'vencido') {
    where += ` AND ${IS_OVERDUE_CONDITION('p')}`;
  } else if (opts.status === 'aberto') {
    where += ` AND ${IS_OPEN_CONDITION('p')} AND (p.dt_venc IS NULL OR CAST(p.dt_venc AS DATE) >= CAST(GETDATE() AS DATE))`;
  } else if (opts.status === 'parcial') {
    where += ` AND ${IS_OPEN_CONDITION('p')} AND ISNULL(p.vl_pago, 0) > 0.009`;
  } else if (opts.status === 'pago') {
    where += ' AND p.dt_pago IS NOT NULL';
  }

  const dateCol =
    opts.dateField === 'emissao' ? 'p.dt_emi' : opts.dateField === 'pagamento' ? 'p.dt_pago' : 'p.dt_venc';
  const startDt = parseStartDate(opts.startDate);
  const endDt = parseEndDate(opts.endDate);
  if (startDt) {
    req.input('startDate', sqlLib.DateTime, startDt);
    where += ` AND ${dateCol} >= @startDate`;
  }
  if (endDt) {
    req.input('endDate', sqlLib.DateTime, endDt);
    where += ` AND ${dateCol} <= @endDate`;
  }

  req.input('offset', sqlLib.Int, offset);
  req.input('limit', sqlLib.Int, opts.pageSize);

  const orderBy = buildTitlesSortClause(opts.sortBy, opts.sortDir, 'payable');

  const dataQuery = `
    SELECT
      p.cntPagarId AS id,
      p.lojaID AS lojaId,
      ISNULL(RTRIM(l.ds_loja), 'Loja ' + CAST(p.lojaID AS VARCHAR(5))) AS lojaNome,
      p.fornecedorID AS fornecedorId,
      ISNULL(RTRIM(f.razao_social), 'Fornecedor ' + CAST(p.fornecedorID AS VARCHAR(10))) AS fornecedorNome,
      ISNULL(RTRIM(f.cnpj), '') AS fornecedorCnpj,
      ISNULL(RTRIM(p.Titulo), '') AS titulo,
      p.dt_emi AS emissao,
      p.dt_venc AS vencimento,
      p.dt_pago AS pagamento,
      ISNULL(p.Vl_titulo, 0) AS valorTitulo,
      ISNULL(p.vl_pago, 0) AS valorPago,
      ISNULL(p.vl_desc, 0) AS valorDesconto,
      ISNULL(p.vl_acre, 0) AS valorAcrescimo,
      (${OPEN_BALANCE_SQL('p')}) AS saldoAberto,
      CASE WHEN ${IS_OVERDUE_CONDITION('p')} THEN 1 ELSE 0 END AS isOverdue,
      CASE
        WHEN ${IS_OVERDUE_CONDITION('p')} THEN DATEDIFF(day, CAST(p.dt_venc AS DATE), CAST(GETDATE() AS DATE))
        ELSE 0
      END AS diasAtraso,
      NULLIF(LTRIM(RTRIM(CAST(p.obs AS VARCHAR(MAX)))), '') AS observacao,
      COUNT(*) OVER() AS totalCount
    FROM dbo.cntPagar p
    LEFT JOIN dbo.fornecedor f ON f.fornecedorID = p.fornecedorID
    LEFT JOIN dbo.loja l ON l.lojaID = p.lojaID
    WHERE ${where}
    ORDER BY ${orderBy}
    OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
  `;

  const statusAggQuery = `
    SELECT
      CASE
        WHEN p.dt_pago IS NOT NULL THEN 'pago'
        WHEN ISNULL(p.vl_pago, 0) > 0.009 AND (ISNULL(p.Vl_titulo, 0) - ISNULL(p.vl_pago, 0)) > 0.009 THEN 'parcial'
        WHEN ${IS_OVERDUE_CONDITION('p')} THEN 'vencido'
        ELSE 'aberto'
      END AS statusKey,
      COUNT(*) AS quantidade,
      ISNULL(SUM(ISNULL(p.Vl_titulo, 0)), 0) AS totalValorTitulo,
      ISNULL(SUM(ISNULL(p.vl_pago, 0)), 0) AS totalValorPago,
      ISNULL(SUM(${OPEN_BALANCE_SQL('p')}), 0) AS totalSaldoAberto,
      ISNULL(SUM(CASE WHEN ${IS_OVERDUE_CONDITION('p')} THEN ${OPEN_BALANCE_SQL('p')} ELSE 0 END), 0) AS totalVencido
    FROM dbo.cntPagar p
    LEFT JOIN dbo.fornecedor f ON f.fornecedorID = p.fornecedorID
    WHERE ${where}
    GROUP BY
      CASE
        WHEN p.dt_pago IS NOT NULL THEN 'pago'
        WHEN ISNULL(p.vl_pago, 0) > 0.009 AND (ISNULL(p.Vl_titulo, 0) - ISNULL(p.vl_pago, 0)) > 0.009 THEN 'parcial'
        WHEN ${IS_OVERDUE_CONDITION('p')} THEN 'vencido'
        ELSE 'aberto'
      END;
  `;

  const timelineQuery = `
    SELECT TOP 31
      CONVERT(VARCHAR(10), CAST(${dateCol} AS DATE), 23) AS dataKey,
      COUNT(*) AS quantidade,
      ISNULL(SUM(ISNULL(p.Vl_titulo, 0)), 0) AS valorTitulo,
      ISNULL(SUM(${OPEN_BALANCE_SQL('p')}), 0) AS saldoAberto
    FROM dbo.cntPagar p
    LEFT JOIN dbo.fornecedor f ON f.fornecedorID = p.fornecedorID
    WHERE ${where} AND ${dateCol} IS NOT NULL
    GROUP BY CAST(${dateCol} AS DATE)
    ORDER BY CAST(${dateCol} AS DATE) ASC;
  `;

  const summaryReq = pool.request();
  const timelineReq = pool.request();
  for (const r of [summaryReq, timelineReq]) {
    if (opts.search) r.input('search', sqlLib.VarChar, `%${opts.search}%`);
    if (opts.lojaId && opts.lojaId > 0) r.input('lojaId', sqlLib.Int, opts.lojaId);
    if (startDt) r.input('startDate', sqlLib.DateTime, startDt);
    if (endDt) r.input('endDate', sqlLib.DateTime, endDt);
  }

  const [dataRes, statusRes, timelineRes] = await Promise.all([
    req.query<any>(dataQuery),
    summaryReq.query<any>(statusAggQuery),
    timelineReq.query<any>(timelineQuery),
  ]);

  const total = dataRes.recordset.length > 0 ? Number(dataRes.recordset[0].totalCount || 0) : 0;

  const data: PayableItem[] = dataRes.recordset.map((row: any) => {
    const valorPago = Number(row.valorPago || 0);
    const saldoAberto = Number(row.saldoAberto || 0);
    const isOverdue = Number(row.isOverdue || 0);
    const pagamento = toIsoOrNull(row.pagamento);
    return {
      id: Number(row.id),
      lojaId: Number(row.lojaId),
      lojaNome: String(row.lojaNome || `Loja ${row.lojaId}`).trim(),
      fornecedorId: Number(row.fornecedorId),
      fornecedorNome: String(row.fornecedorNome || '').trim(),
      fornecedorCnpj: String(row.fornecedorCnpj || '').trim(),
      titulo: String(row.titulo || '').trim(),
      emissao: toIsoOrNull(row.emissao),
      vencimento: toIsoOrNull(row.vencimento),
      pagamento,
      valorTitulo: Number(row.valorTitulo || 0),
      valorPago,
      valorDesconto: Number(row.valorDesconto || 0),
      valorAcrescimo: Number(row.valorAcrescimo || 0),
      saldoAberto,
      diasAtraso: Math.max(0, Number(row.diasAtraso || 0)),
      status: mapTitleStatus({ pagamento, valorPago, saldoAberto, isOverdue }),
      observacao: row.observacao ? String(row.observacao).trim() : null,
    };
  });

  let totalValorTitulo = 0;
  let totalValorPago = 0;
  let totalSaldoAberto = 0;
  let totalVencido = 0;
  let totalTitulos = 0;
  const statusDistribution = statusRes.recordset.map((s: any) => {
    const key = String(s.statusKey) as FinancialTitleStatus;
    const qty = Number(s.quantidade || 0);
    const val = Number(s.totalValorTitulo || 0);
    const open = Number(s.totalSaldoAberto || 0);
    totalTitulos += qty;
    totalValorTitulo += val;
    totalValorPago += Number(s.totalValorPago || 0);
    totalSaldoAberto += open;
    totalVencido += Number(s.totalVencido || 0);
    return {
      status: key,
      label: STATUS_LABELS[key] || key,
      quantidade: qty,
      valorTotal: val,
      saldoAberto: open,
    };
  });

  const timeline = timelineRes.recordset.map((t: any) => ({
    data: String(t.dataKey),
    label: toYmdLabel(String(t.dataKey)),
    valorTitulo: Number(t.valorTitulo || 0),
    saldoAberto: Number(t.saldoAberto || 0),
    quantidade: Number(t.quantidade || 0),
  }));

  return {
    data,
    total,
    summary: {
      totalValorTitulo,
      totalValorPago,
      totalSaldoAberto,
      totalVencido,
      totalTitulos,
      statusDistribution,
      timeline,
    },
  };
}

export async function queryCashFlow(opts: {
  startDate?: string;
  endDate?: string;
  lojaId?: number;
  tipo?: '' | 'E' | 'S';
  origem?: '' | 'banco' | 'caixa';
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  data: CashFlowTransaction[];
  projected: CashFlowProjectedItem[];
  total: number;
  summary: CashFlowSummary;
}> {
  const pool = await getSqlPool();
  const page = Math.max(1, opts.page || 1);
  const pageSize = Math.min(200, Math.max(10, opts.pageSize || 50));
  const offset = (page - 1) * pageSize;

  let where = "ff.data >= '2005-01-01' AND ff.data <= '2035-01-01' AND ISNULL(cg.ContaGrupoID, 0) NOT IN (5, 12)";
  const startDt = parseStartDate(opts.startDate);
  const endDt = parseEndDate(opts.endDate);

  const bindFlowParams = (r: sqlLib.Request) => {
    if (startDt) r.input('startDate', sqlLib.DateTime, startDt);
    if (endDt) r.input('endDate', sqlLib.DateTime, endDt);
    if (opts.lojaId && opts.lojaId > 0) r.input('lojaId', sqlLib.Int, opts.lojaId);
    if (opts.search) r.input('search', sqlLib.VarChar, `%${opts.search}%`);
  };

  if (startDt) {
    where += ' AND ff.data >= @startDate';
  } else {
    where += ' AND ff.data >= DATEADD(day, -30, CAST(GETDATE() AS DATE))';
  }
  if (endDt) {
    where += ' AND ff.data <= @endDate';
  }
  if (opts.lojaId && opts.lojaId > 0) {
    where += ' AND ff.lojaID = @lojaId';
  }
  if (opts.origem === 'caixa') {
    where += ' AND ff.CaixaMovId IS NOT NULL';
  } else if (opts.origem === 'banco') {
    where += ' AND ff.CaixaMovId IS NULL';
  }
  if (opts.tipo === 'E' || opts.tipo === 'S') {
    where += ` AND (${FLOW_TYPE_SQL}) = '${opts.tipo}'`;
  }
  if (opts.search) {
    where += ' AND (CAST(ff.historico AS VARCHAR(MAX)) LIKE @search OR ct.ds_conta LIKE @search OR cg.ds_GrupoConta LIKE @search)';
  }

  const joins = `
    FROM dbo.FluxoFinanceiro ff
    LEFT JOIN dbo.contas ct ON ct.contasId = ff.contasId
    LEFT JOIN dbo.ContaGrupo cg ON cg.ContaGrupoID = ct.ContaGrupoID
    LEFT JOIN dbo.BancoMov bm ON bm.BancoMovId = ff.BancoMovId
    LEFT JOIN dbo.CaixaMov cm ON cm.CaixaMovId = ff.CaixaMovId
    LEFT JOIN dbo.loja l ON l.lojaID = ff.lojaID
  `;

  const reqData = pool.request();
  bindFlowParams(reqData);
  reqData.input('offset', sqlLib.Int, offset);
  reqData.input('limit', sqlLib.Int, pageSize);

  const dataQuery = `
    SELECT
      CAST(ff.FluxoFinanceiroId AS VARCHAR(20)) AS id,
      CASE WHEN ff.CaixaMovId IS NOT NULL THEN 'caixa' ELSE 'banco' END AS origem,
      ff.data,
      (${FLOW_TYPE_SQL}) AS tipo,
      ABS(ISNULL(ff.valor, 0)) AS valor,
      ISNULL(LTRIM(RTRIM(CAST(ff.historico AS VARCHAR(MAX)))), '') AS historico,
      ISNULL(RTRIM(ct.cd_conta), '') AS contaCodigo,
      ISNULL(RTRIM(ct.ds_conta), '') AS contaDescricao,
      ISNULL(cg.ContaGrupoID, 0) AS grupoId,
      ISNULL(RTRIM(cg.ds_GrupoConta), 'Geral') AS grupoNome,
      ff.lojaID AS lojaId,
      ISNULL(RTRIM(l.ds_loja), 'Loja ' + CAST(ff.lojaID AS VARCHAR(5))) AS lojaNome,
      COUNT(*) OVER() AS totalCount
    ${joins}
    WHERE ${where}
    ORDER BY ff.data DESC, ff.FluxoFinanceiroId DESC
    OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
  `;

  const reqAgg = pool.request();
  bindFlowParams(reqAgg);
  const aggQuery = `
    SELECT
      (${FLOW_TYPE_SQL}) AS tipo,
      ISNULL(SUM(ABS(ISNULL(ff.valor, 0))), 0) AS totalValor
    ${joins}
    WHERE ${where}
    GROUP BY (${FLOW_TYPE_SQL});
  `;

  const reqDaily = pool.request();
  bindFlowParams(reqDaily);
  const dailyRealizedQuery = `
    SELECT
      CONVERT(VARCHAR(10), CAST(ff.data AS DATE), 23) AS dataKey,
      ISNULL(SUM(CASE WHEN (${FLOW_TYPE_SQL}) = 'E' THEN ABS(ISNULL(ff.valor, 0)) ELSE 0 END), 0) AS entradas,
      ISNULL(SUM(CASE WHEN (${FLOW_TYPE_SQL}) = 'S' THEN ABS(ISNULL(ff.valor, 0)) ELSE 0 END), 0) AS saidas
    ${joins}
    WHERE ${where}
    GROUP BY CAST(ff.data AS DATE)
    ORDER BY CAST(ff.data AS DATE) ASC;
  `;

  const reqGroup = pool.request();
  bindFlowParams(reqGroup);
  const groupQuery = `
    SELECT TOP 12
      ISNULL(cg.ContaGrupoID, 0) AS grupoId,
      ISNULL(RTRIM(cg.ds_GrupoConta), 'Geral') AS grupoNome,
      (${FLOW_TYPE_SQL}) AS tipo,
      ISNULL(SUM(ABS(ISNULL(ff.valor, 0))), 0) AS valor
    ${joins}
    WHERE ${where}
    GROUP BY ISNULL(cg.ContaGrupoID, 0), ISNULL(RTRIM(cg.ds_GrupoConta), 'Geral'), (${FLOW_TYPE_SQL})
    ORDER BY valor DESC;
  `;

  // Previsões de títulos em aberto (A Receber e A Pagar) dentro do período + saldo atual de caixa e bancos
  const reqProjected = pool.request();
  if (startDt) reqProjected.input('startDate', sqlLib.DateTime, startDt);
  if (endDt) reqProjected.input('endDate', sqlLib.DateTime, endDt);
  if (opts.lojaId && opts.lojaId > 0) reqProjected.input('lojaId', sqlLib.Int, opts.lojaId);

  const lojaFilterRec = opts.lojaId && opts.lojaId > 0 ? ' AND r.lojaID = @lojaId' : '';
  const lojaFilterPay = opts.lojaId && opts.lojaId > 0 ? ' AND p.lojaID = @lojaId' : '';
  const lojaBankFilter = opts.lojaId && opts.lojaId > 0 ? ' AND bc.Lojaid = @lojaId' : '';
  const lojaCashFilter = opts.lojaId && opts.lojaId > 0 ? ' AND cx.lojaID = @lojaId' : '';

  const recRange = `${startDt ? ' AND r.dt_venc >= @startDate' : ' AND r.dt_venc >= CAST(GETDATE() AS DATE)'}${endDt ? ' AND r.dt_venc <= @endDate' : ''}`;
  const payRange = `${startDt ? ' AND p.dt_venc >= @startDate' : ' AND p.dt_venc >= CAST(GETDATE() AS DATE)'}${endDt ? ' AND p.dt_venc <= @endDate' : ''}`;

  const projectedTotalsQuery = `
    SELECT
      (SELECT ISNULL(SUM(${OPEN_BALANCE_SQL('r')}), 0) FROM dbo.cntReceber r WHERE ${IS_OPEN_CONDITION('r')}${lojaFilterRec}${recRange}) AS entradasPrevistas,
      (SELECT ISNULL(SUM(${OPEN_BALANCE_SQL('p')}), 0) FROM dbo.cntPagar p WHERE ${IS_OPEN_CONDITION('p')}${lojaFilterPay}${payRange}) AS saidasPrevistas,
      (SELECT ISNULL(SUM(ISNULL(bc.SaldoAtual, 0)), 0) FROM dbo.BancoConta bc WHERE bc.Ativo = 1${lojaBankFilter})
      + (SELECT ISNULL(SUM(ISNULL(cx.vl_saldo, 0)), 0) FROM dbo.caixa cx WHERE cx.Ativo = 1${lojaCashFilter}) AS saldoAtualCaixaBancos;
  `;

  const reqProjectedDaily = pool.request();
  if (startDt) reqProjectedDaily.input('startDate', sqlLib.DateTime, startDt);
  if (endDt) reqProjectedDaily.input('endDate', sqlLib.DateTime, endDt);
  if (opts.lojaId && opts.lojaId > 0) reqProjectedDaily.input('lojaId', sqlLib.Int, opts.lojaId);

  const projectedDailyQuery = `
    SELECT
      dataKey,
      ISNULL(SUM(entradasPrevistas), 0) AS entradasPrevistas,
      ISNULL(SUM(saidasPrevistas), 0) AS saidasPrevistas
    FROM (
      SELECT
        CONVERT(VARCHAR(10), CAST(r.dt_venc AS DATE), 23) AS dataKey,
        (${OPEN_BALANCE_SQL('r')}) AS entradasPrevistas,
        CAST(0 AS DECIMAL(18,2)) AS saidasPrevistas
      FROM dbo.cntReceber r
      WHERE ${IS_OPEN_CONDITION('r')} AND r.dt_venc IS NOT NULL${lojaFilterRec}${recRange}
      UNION ALL
      SELECT
        CONVERT(VARCHAR(10), CAST(p.dt_venc AS DATE), 23) AS dataKey,
        CAST(0 AS DECIMAL(18,2)) AS entradasPrevistas,
        (${OPEN_BALANCE_SQL('p')}) AS saidasPrevistas
      FROM dbo.cntPagar p
      WHERE ${IS_OPEN_CONDITION('p')} AND p.dt_venc IS NOT NULL${lojaFilterPay}${payRange}
    ) u
    GROUP BY dataKey
    ORDER BY dataKey ASC;
  `;

  const reqProjectedList = pool.request();
  if (startDt) reqProjectedList.input('startDate', sqlLib.DateTime, startDt);
  if (endDt) reqProjectedList.input('endDate', sqlLib.DateTime, endDt);
  if (opts.lojaId && opts.lojaId > 0) reqProjectedList.input('lojaId', sqlLib.Int, opts.lojaId);

  const projectedListQuery = `
    SELECT TOP 60 *
    FROM (
      SELECT
        'R-' + CAST(r.cntReceberId AS VARCHAR(20)) AS id,
        'receber' AS natureza,
        r.dt_venc AS dataVencimento,
        ISNULL(RTRIM(c.Nome), 'Cliente ' + CAST(r.clienteId AS VARCHAR(10))) AS entidade,
        ISNULL(RTRIM(r.Titulo), '#' + CAST(r.cntReceberId AS VARCHAR(20))) AS titulo,
        r.lojaID AS lojaId,
        ISNULL(RTRIM(l.ds_loja), 'Loja ' + CAST(r.lojaID AS VARCHAR(5))) AS lojaNome,
        (${OPEN_BALANCE_SQL('r')}) AS saldoAberto
      FROM dbo.cntReceber r
      LEFT JOIN dbo.cliente c ON c.clienteId = r.clienteId
      LEFT JOIN dbo.loja l ON l.lojaID = r.lojaID
      WHERE ${IS_OPEN_CONDITION('r')} AND r.dt_venc IS NOT NULL${lojaFilterRec}${recRange}
      UNION ALL
      SELECT
        'P-' + CAST(p.cntPagarId AS VARCHAR(20)) AS id,
        'pagar' AS natureza,
        p.dt_venc AS dataVencimento,
        ISNULL(RTRIM(f.razao_social), 'Fornecedor ' + CAST(p.fornecedorID AS VARCHAR(10))) AS entidade,
        ISNULL(RTRIM(p.Titulo), '#' + CAST(p.cntPagarId AS VARCHAR(20))) AS titulo,
        p.lojaID AS lojaId,
        ISNULL(RTRIM(l.ds_loja), 'Loja ' + CAST(p.lojaID AS VARCHAR(5))) AS lojaNome,
        (${OPEN_BALANCE_SQL('p')}) AS saldoAberto
      FROM dbo.cntPagar p
      LEFT JOIN dbo.fornecedor f ON f.fornecedorID = p.fornecedorID
      LEFT JOIN dbo.loja l ON l.lojaID = p.lojaID
      WHERE ${IS_OPEN_CONDITION('p')} AND p.dt_venc IS NOT NULL${lojaFilterPay}${payRange}
    ) proj
    ORDER BY dataVencimento ASC;
  `;

  const [dataRes, aggRes, dailyRealizedRes, groupRes, projectedTotalsRes, projectedDailyRes, projectedListRes] =
    await Promise.all([
      reqData.query<any>(dataQuery),
      reqAgg.query<any>(aggQuery),
      reqDaily.query<any>(dailyRealizedQuery),
      reqGroup.query<any>(groupQuery),
      reqProjected.query<any>(projectedTotalsQuery),
      reqProjectedDaily.query<any>(projectedDailyQuery),
      reqProjectedList.query<any>(projectedListQuery),
    ]);

  const total = dataRes.recordset.length > 0 ? Number(dataRes.recordset[0].totalCount || 0) : 0;

  const data: CashFlowTransaction[] = dataRes.recordset.map((r: any) => ({
    id: String(r.id),
    origem: r.origem === 'caixa' ? 'caixa' : 'banco',
    data: toIsoOrNull(r.data) || '',
    tipo: r.tipo === 'S' ? 'S' : 'E',
    valor: Number(r.valor || 0),
    historico: String(r.historico || '').trim(),
    contaCodigo: String(r.contaCodigo || '').trim(),
    contaDescricao: String(r.contaDescricao || '').trim(),
    grupoId: Number(r.grupoId || 0),
    grupoNome: String(r.grupoNome || 'Geral').trim(),
    lojaId: Number(r.lojaId || 0),
    lojaNome: String(r.lojaNome || `Loja ${r.lojaId}`).trim(),
  }));

  let entradasRealizadas = 0;
  let saidasRealizadas = 0;
  for (const row of aggRes.recordset) {
    if (row.tipo === 'S') saidasRealizadas += Number(row.totalValor || 0);
    else entradasRealizadas += Number(row.totalValor || 0);
  }

  const projTot = projectedTotalsRes.recordset[0] || {
    entradasPrevistas: 0,
    saidasPrevistas: 0,
    saldoAtualCaixaBancos: 0,
  };
  const entradasPrevistas = opts.tipo === 'S' ? 0 : Number(projTot.entradasPrevistas || 0);
  const saidasPrevistas = opts.tipo === 'E' ? 0 : Number(projTot.saidasPrevistas || 0);
  const saldoAtualCaixaBancos = Number(projTot.saldoAtualCaixaBancos || 0);

  const dailyMap = new Map<
    string,
    {
      data: string;
      label: string;
      entradasRealizadas: number;
      saidasRealizadas: number;
      entradasPrevistas: number;
      saidasPrevistas: number;
    }
  >();

  for (const d of dailyRealizedRes.recordset) {
    const key = String(d.dataKey);
    dailyMap.set(key, {
      data: key,
      label: toYmdLabel(key),
      entradasRealizadas: Number(d.entradas || 0),
      saidasRealizadas: Number(d.saidas || 0),
      entradasPrevistas: 0,
      saidasPrevistas: 0,
    });
  }
  for (const d of projectedDailyRes.recordset) {
    const key = String(d.dataKey);
    const existing = dailyMap.get(key) || {
      data: key,
      label: toYmdLabel(key),
      entradasRealizadas: 0,
      saidasRealizadas: 0,
      entradasPrevistas: 0,
      saidasPrevistas: 0,
    };
    existing.entradasPrevistas = opts.tipo === 'S' ? 0 : Number(d.entradasPrevistas || 0);
    existing.saidasPrevistas = opts.tipo === 'E' ? 0 : Number(d.saidasPrevistas || 0);
    dailyMap.set(key, existing);
  }

  const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.data.localeCompare(b.data));

  const groupBreakdown = groupRes.recordset.map((g: any) => ({
    grupoId: Number(g.grupoId || 0),
    grupoNome: String(g.grupoNome || 'Geral').trim(),
    tipo: (g.tipo === 'S' ? 'S' : 'E') as 'E' | 'S',
    valor: Number(g.valor || 0),
  }));

  const projected: CashFlowProjectedItem[] = projectedListRes.recordset
    .filter((p: any) => !opts.tipo || (opts.tipo === 'E' && p.natureza === 'receber') || (opts.tipo === 'S' && p.natureza === 'pagar'))
    .map((p: any) => ({
      id: String(p.id),
      natureza: p.natureza === 'pagar' ? 'pagar' : 'receber',
      dataVencimento: toIsoOrNull(p.dataVencimento) || '',
      entidade: String(p.entidade || '').trim(),
      titulo: String(p.titulo || '').trim(),
      lojaId: Number(p.lojaId || 0),
      lojaNome: String(p.lojaNome || `Loja ${p.lojaId}`).trim(),
      saldoAberto: Number(p.saldoAberto || 0),
    }));

  return {
    data,
    projected,
    total,
    summary: {
      entradasRealizadas,
      saidasRealizadas,
      resultadoLiquidoRealizado: entradasRealizadas - saidasRealizadas,
      entradasPrevistas,
      saidasPrevistas,
      resultadoPrevisto: entradasPrevistas - saidasPrevistas,
      saldoAtualCaixaBancos,
      saldoProjetado: saldoAtualCaixaBancos + entradasPrevistas - saidasPrevistas,
      dailySeries,
      groupBreakdown,
    },
  };
}

export async function queryDelinquency(opts?: {
  page?: number;
  pageSize?: number;
  search?: string;
  lojaId?: number;
  minDays?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}): Promise<{ data: DelinquentClient[]; total: number; summary: DelinquencySummary }> {
  const pool = await getSqlPool();
  const page = Math.max(1, opts?.page || 1);
  const pageSize = Math.min(100, Math.max(10, opts?.pageSize || 25));
  const offset = (page - 1) * pageSize;

  let where = IS_OVERDUE_CONDITION('r');
  if (opts?.lojaId && opts.lojaId > 0) {
    where += ' AND r.lojaID = @lojaId';
  }
  if (opts?.search) {
    where += ' AND (c.Nome LIKE @search OR c.CNPJ_CPF LIKE @search OR cid.ds_cidade LIKE @search)';
  }

  let having = '1=1';
  if (opts?.minDays && opts.minDays > 0) {
    having = 'MAX(DATEDIFF(day, CAST(r.dt_venc AS DATE), CAST(GETDATE() AS DATE))) >= @minDays';
  }

  const bindParams = (req: sqlLib.Request) => {
    if (opts?.lojaId && opts.lojaId > 0) req.input('lojaId', sqlLib.Int, opts.lojaId);
    if (opts?.search) req.input('search', sqlLib.VarChar, `%${opts.search}%`);
    if (opts?.minDays && opts.minDays > 0) req.input('minDays', sqlLib.Int, opts.minDays);
  };

  const dir = opts?.sortDir === 'asc' ? 'ASC' : 'DESC';
  let orderBy = `totalVencido ${dir}, maiorAtrasoDias DESC`;
  switch (opts?.sortBy) {
    case 'maiorAtrasoDias':
      orderBy = `maiorAtrasoDias ${dir}, totalVencido DESC`;
      break;
    case 'titulosVencidosCount':
      orderBy = `titulosVencidosCount ${dir}, totalVencido DESC`;
      break;
    case 'totalAberto':
      orderBy = `totalAberto ${dir}, totalVencido DESC`;
      break;
    case 'clienteNome':
      orderBy = `clienteNome ${dir}, totalVencido DESC`;
      break;
  }

  const groupedCte = `
    WITH DelinquentClients AS (
      SELECT
        c.clienteId,
        ISNULL(RTRIM(c.Nome), 'Cliente ' + CAST(c.clienteId AS VARCHAR(10))) AS clienteNome,
        ISNULL(RTRIM(c.CNPJ_CPF), '') AS cnpjCpf,
        ISNULL(COALESCE(
          NULLIF(RTRIM(c.TELFINANCEIRO), ''),
          NULLIF(RTRIM(c.Celular), ''),
          NULLIF(RTRIM(c.Telefones), ''),
          NULLIF(RTRIM(c.TelComercial), '')
        ), '') AS telefone,
        CASE
          WHEN cid.ds_cidade IS NOT NULL AND uf.cd_uf IS NOT NULL THEN RTRIM(cid.ds_cidade) + '/' + RTRIM(uf.cd_uf)
          WHEN cid.ds_cidade IS NOT NULL THEN RTRIM(cid.ds_cidade)
          ELSE ''
        END AS cidadeUf,
        COUNT(r.cntReceberId) AS titulosVencidosCount,
        MAX(DATEDIFF(day, CAST(r.dt_venc AS DATE), CAST(GETDATE() AS DATE))) AS maiorAtrasoDias,
        SUM(${OPEN_BALANCE_SQL('r')}) AS totalAberto,
        SUM(${OPEN_BALANCE_SQL('r')}) AS totalVencido,
        SUM(CASE WHEN DATEDIFF(day, CAST(r.dt_venc AS DATE), CAST(GETDATE() AS DATE)) BETWEEN 1 AND 7 THEN ${OPEN_BALANCE_SQL('r')} ELSE 0 END) AS aging1to7,
        SUM(CASE WHEN DATEDIFF(day, CAST(r.dt_venc AS DATE), CAST(GETDATE() AS DATE)) BETWEEN 8 AND 15 THEN ${OPEN_BALANCE_SQL('r')} ELSE 0 END) AS aging8to15,
        SUM(CASE WHEN DATEDIFF(day, CAST(r.dt_venc AS DATE), CAST(GETDATE() AS DATE)) BETWEEN 16 AND 30 THEN ${OPEN_BALANCE_SQL('r')} ELSE 0 END) AS aging16to30,
        SUM(CASE WHEN DATEDIFF(day, CAST(r.dt_venc AS DATE), CAST(GETDATE() AS DATE)) BETWEEN 31 AND 60 THEN ${OPEN_BALANCE_SQL('r')} ELSE 0 END) AS aging31to60,
        SUM(CASE WHEN DATEDIFF(day, CAST(r.dt_venc AS DATE), CAST(GETDATE() AS DATE)) BETWEEN 61 AND 90 THEN ${OPEN_BALANCE_SQL('r')} ELSE 0 END) AS aging61to90,
        SUM(CASE WHEN DATEDIFF(day, CAST(r.dt_venc AS DATE), CAST(GETDATE() AS DATE)) > 90 THEN ${OPEN_BALANCE_SQL('r')} ELSE 0 END) AS agingOver90
      FROM dbo.cntReceber r
      INNER JOIN dbo.cliente c ON c.clienteId = r.clienteId
      LEFT JOIN dbo.cep cep ON cep.cepID = c.cepID
      LEFT JOIN dbo.Bairro b ON b.bairroId = cep.bairroId
      LEFT JOIN dbo.cidade cid ON cid.cidadeID = b.cidadeID
      LEFT JOIN dbo.UF uf ON uf.ufID = cid.ufID
      WHERE ${where}
      GROUP BY
        c.clienteId,
        c.Nome,
        c.CNPJ_CPF,
        c.TELFINANCEIRO,
        c.Celular,
        c.Telefones,
        c.TelComercial,
        cid.ds_cidade,
        uf.cd_uf
      HAVING ${having}
    )
  `;

  const reqRows = pool.request();
  bindParams(reqRows);
  reqRows.input('offset', sqlLib.Int, offset);
  reqRows.input('limit', sqlLib.Int, pageSize);

  const reqSum = pool.request();
  bindParams(reqSum);

  const [rowsRes, sumRes] = await Promise.all([
    reqRows.query<any>(`
      ${groupedCte}
      SELECT *, COUNT(*) OVER() AS totalCount
      FROM DelinquentClients
      ORDER BY ${orderBy}
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    `),
    reqSum.query<any>(`
      ${groupedCte}
      SELECT
        COUNT(*) AS totalClientes,
        ISNULL(SUM(titulosVencidosCount), 0) AS totalTitulosVencidos,
        ISNULL(SUM(totalAberto), 0) AS totalGeralAberto,
        ISNULL(SUM(totalVencido), 0) AS totalGeralVencido,
        ISNULL(MAX(maiorAtrasoDias), 0) AS maiorAtrasoDias,
        ISNULL(SUM(aging1to7), 0) AS aging1to7,
        ISNULL(SUM(aging8to15), 0) AS aging8to15,
        ISNULL(SUM(aging16to30), 0) AS aging16to30,
        ISNULL(SUM(aging31to60), 0) AS aging31to60,
        ISNULL(SUM(aging61to90), 0) AS aging61to90,
        ISNULL(SUM(agingOver90), 0) AS agingOver90
      FROM DelinquentClients;
    `),
  ]);

  const total = rowsRes.recordset.length > 0 ? Number(rowsRes.recordset[0].totalCount || 0) : 0;

  const data: DelinquentClient[] = rowsRes.recordset.map((r: any) => ({
    clienteId: Number(r.clienteId),
    clienteNome: String(r.clienteNome || '').trim(),
    cnpjCpf: String(r.cnpjCpf || '').trim(),
    telefone: String(r.telefone || '').trim(),
    cidadeUf: String(r.cidadeUf || '').trim(),
    titulosVencidosCount: Number(r.titulosVencidosCount || 0),
    maiorAtrasoDias: Number(r.maiorAtrasoDias || 0),
    totalAberto: Number(r.totalAberto || 0),
    totalVencido: Number(r.totalVencido || 0),
    aging1to7: Number(r.aging1to7 || 0),
    aging8to15: Number(r.aging8to15 || 0),
    aging16to30: Number(r.aging16to30 || 0),
    aging31to60: Number(r.aging31to60 || 0),
    aging61to90: Number(r.aging61to90 || 0),
    agingOver90: Number(r.agingOver90 || 0),
  }));

  const s = sumRes.recordset[0] || {};
  return {
    data,
    total,
    summary: {
      totalClientes: Number(s.totalClientes || 0),
      totalTitulosVencidos: Number(s.totalTitulosVencidos || 0),
      totalGeralAberto: Number(s.totalGeralAberto || 0),
      totalGeralVencido: Number(s.totalGeralVencido || 0),
      maiorAtrasoDias: Number(s.maiorAtrasoDias || 0),
      aging: {
        aging1to7: Number(s.aging1to7 || 0),
        aging8to15: Number(s.aging8to15 || 0),
        aging16to30: Number(s.aging16to30 || 0),
        aging31to60: Number(s.aging31to60 || 0),
        aging61to90: Number(s.aging61to90 || 0),
        agingOver90: Number(s.agingOver90 || 0),
      },
    },
  };
}

export async function querySuppliersOpen(opts?: {
  page?: number;
  pageSize?: number;
  search?: string;
  lojaId?: number;
  dueBucket?: '' | 'vencidos' | 'hoje' | '7d' | '15d' | '30d';
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}): Promise<{ data: SupplierOpenItem[]; total: number; summary: SuppliersOpenSummary }> {
  const pool = await getSqlPool();
  const page = Math.max(1, opts?.page || 1);
  const pageSize = Math.min(100, Math.max(10, opts?.pageSize || 25));
  const offset = (page - 1) * pageSize;

  let where = IS_OPEN_CONDITION('p');
  if (opts?.lojaId && opts.lojaId > 0) {
    where += ' AND p.lojaID = @lojaId';
  }
  if (opts?.search) {
    where += ' AND (f.razao_social LIKE @search OR f.cnpj LIKE @search)';
  }

  let having = '1=1';
  if (opts?.dueBucket === 'vencidos') having = 'SUM(CASE WHEN CAST(p.dt_venc AS DATE) < CAST(GETDATE() AS DATE) THEN ' + OPEN_BALANCE_SQL('p') + ' ELSE 0 END) > 0';
  else if (opts?.dueBucket === 'hoje') having = 'SUM(CASE WHEN CAST(p.dt_venc AS DATE) = CAST(GETDATE() AS DATE) THEN ' + OPEN_BALANCE_SQL('p') + ' ELSE 0 END) > 0';
  else if (opts?.dueBucket === '7d') having = 'SUM(CASE WHEN CAST(p.dt_venc AS DATE) > CAST(GETDATE() AS DATE) AND CAST(p.dt_venc AS DATE) <= DATEADD(day, 7, CAST(GETDATE() AS DATE)) THEN ' + OPEN_BALANCE_SQL('p') + ' ELSE 0 END) > 0';
  else if (opts?.dueBucket === '15d') having = 'SUM(CASE WHEN CAST(p.dt_venc AS DATE) > DATEADD(day, 7, CAST(GETDATE() AS DATE)) AND CAST(p.dt_venc AS DATE) <= DATEADD(day, 15, CAST(GETDATE() AS DATE)) THEN ' + OPEN_BALANCE_SQL('p') + ' ELSE 0 END) > 0';
  else if (opts?.dueBucket === '30d') having = 'SUM(CASE WHEN CAST(p.dt_venc AS DATE) > DATEADD(day, 15, CAST(GETDATE() AS DATE)) AND CAST(p.dt_venc AS DATE) <= DATEADD(day, 30, CAST(GETDATE() AS DATE)) THEN ' + OPEN_BALANCE_SQL('p') + ' ELSE 0 END) > 0';

  const bindParams = (req: sqlLib.Request) => {
    if (opts?.lojaId && opts.lojaId > 0) req.input('lojaId', sqlLib.Int, opts.lojaId);
    if (opts?.search) req.input('search', sqlLib.VarChar, `%${opts.search}%`);
  };

  const dir = opts?.sortDir === 'asc' ? 'ASC' : 'DESC';
  let orderBy = `totalAberto ${dir}, totalVencido DESC`;
  switch (opts?.sortBy) {
    case 'totalVencido':
      orderBy = `totalVencido ${dir}, totalAberto DESC`;
      break;
    case 'venceHoje':
      orderBy = `venceHoje ${dir}, totalAberto DESC`;
      break;
    case 'vence7Dias':
      orderBy = `vence7Dias ${dir}, totalAberto DESC`;
      break;
    case 'titulosAbertosCount':
      orderBy = `titulosAbertosCount ${dir}, totalAberto DESC`;
      break;
    case 'fornecedorNome':
      orderBy = `fornecedorNome ${dir}, totalAberto DESC`;
      break;
  }

  const groupedCte = `
    WITH SuppliersOpen AS (
      SELECT
        f.fornecedorID AS fornecedorId,
        ISNULL(RTRIM(f.razao_social), 'Fornecedor ' + CAST(f.fornecedorID AS VARCHAR(10))) AS fornecedorNome,
        ISNULL(RTRIM(f.cnpj), '') AS cnpj,
        COUNT(p.cntPagarId) AS titulosAbertosCount,
        SUM(${OPEN_BALANCE_SQL('p')}) AS totalAberto,
        SUM(CASE WHEN p.dt_venc IS NOT NULL AND CAST(p.dt_venc AS DATE) < CAST(GETDATE() AS DATE) THEN ${OPEN_BALANCE_SQL('p')} ELSE 0 END) AS totalVencido,
        SUM(CASE WHEN p.dt_venc IS NOT NULL AND CAST(p.dt_venc AS DATE) = CAST(GETDATE() AS DATE) THEN ${OPEN_BALANCE_SQL('p')} ELSE 0 END) AS venceHoje,
        SUM(CASE WHEN p.dt_venc IS NOT NULL AND CAST(p.dt_venc AS DATE) > CAST(GETDATE() AS DATE) AND CAST(p.dt_venc AS DATE) <= DATEADD(day, 7, CAST(GETDATE() AS DATE)) THEN ${OPEN_BALANCE_SQL('p')} ELSE 0 END) AS vence7Dias,
        SUM(CASE WHEN p.dt_venc IS NOT NULL AND CAST(p.dt_venc AS DATE) > DATEADD(day, 7, CAST(GETDATE() AS DATE)) AND CAST(p.dt_venc AS DATE) <= DATEADD(day, 15, CAST(GETDATE() AS DATE)) THEN ${OPEN_BALANCE_SQL('p')} ELSE 0 END) AS vence15Dias,
        SUM(CASE WHEN p.dt_venc IS NOT NULL AND CAST(p.dt_venc AS DATE) > DATEADD(day, 15, CAST(GETDATE() AS DATE)) AND CAST(p.dt_venc AS DATE) <= DATEADD(day, 30, CAST(GETDATE() AS DATE)) THEN ${OPEN_BALANCE_SQL('p')} ELSE 0 END) AS vence30Dias,
        SUM(CASE WHEN p.dt_venc IS NULL OR CAST(p.dt_venc AS DATE) > DATEADD(day, 30, CAST(GETDATE() AS DATE)) THEN ${OPEN_BALANCE_SQL('p')} ELSE 0 END) AS venceMais30
      FROM dbo.cntPagar p
      INNER JOIN dbo.fornecedor f ON f.fornecedorID = p.fornecedorID
      WHERE ${where}
      GROUP BY f.fornecedorID, f.razao_social, f.cnpj
      HAVING ${having}
    )
  `;

  const reqRows = pool.request();
  bindParams(reqRows);
  reqRows.input('offset', sqlLib.Int, offset);
  reqRows.input('limit', sqlLib.Int, pageSize);

  const reqSum = pool.request();
  bindParams(reqSum);

  const [rowsRes, sumRes] = await Promise.all([
    reqRows.query<any>(`
      ${groupedCte}
      SELECT *, COUNT(*) OVER() AS totalCount
      FROM SuppliersOpen
      ORDER BY ${orderBy}
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
    `),
    reqSum.query<any>(`
      ${groupedCte}
      SELECT
        COUNT(*) AS totalFornecedores,
        ISNULL(SUM(titulosAbertosCount), 0) AS totalTitulosAbertos,
        ISNULL(SUM(totalAberto), 0) AS totalGeralAberto,
        ISNULL(SUM(totalVencido), 0) AS totalGeralVencido,
        ISNULL(SUM(venceHoje), 0) AS totalVenceHoje,
        ISNULL(SUM(vence7Dias), 0) AS totalVence7Dias,
        ISNULL(SUM(vence15Dias), 0) AS totalVence15Dias,
        ISNULL(SUM(vence30Dias), 0) AS totalVence30Dias,
        ISNULL(SUM(venceMais30), 0) AS totalVenceMais30
      FROM SuppliersOpen;
    `),
  ]);

  const total = rowsRes.recordset.length > 0 ? Number(rowsRes.recordset[0].totalCount || 0) : 0;

  const data: SupplierOpenItem[] = rowsRes.recordset.map((r: any) => ({
    fornecedorId: Number(r.fornecedorId),
    fornecedorNome: String(r.fornecedorNome || '').trim(),
    cnpj: String(r.cnpj || '').trim(),
    titulosAbertosCount: Number(r.titulosAbertosCount || 0),
    totalAberto: Number(r.totalAberto || 0),
    totalVencido: Number(r.totalVencido || 0),
    venceHoje: Number(r.venceHoje || 0),
    vence7Dias: Number(r.vence7Dias || 0),
    vence15Dias: Number(r.vence15Dias || 0),
    vence30Dias: Number(r.vence30Dias || 0),
    venceMais30: Number(r.venceMais30 || 0),
  }));

  const s = sumRes.recordset[0] || {};
  return {
    data,
    total,
    summary: {
      totalFornecedores: Number(s.totalFornecedores || 0),
      totalTitulosAbertos: Number(s.totalTitulosAbertos || 0),
      totalGeralAberto: Number(s.totalGeralAberto || 0),
      totalGeralVencido: Number(s.totalGeralVencido || 0),
      totalVenceHoje: Number(s.totalVenceHoje || 0),
      totalVence7Dias: Number(s.totalVence7Dias || 0),
      totalVence15Dias: Number(s.totalVence15Dias || 0),
      totalVence30Dias: Number(s.totalVence30Dias || 0),
      totalVenceMais30: Number(s.totalVenceMais30 || 0),
    },
  };
}
