import type sql from 'mssql';
import type {
  AnalyticsFilters,
  AnalyticsGranularity,
  AnalyticsSeriesPoint,
  AppSettings,
  SituacaoCategoria,
  StatusCatalogoItem,
} from '../../../src/types/erp.ts';
import { SITUACAO_LABELS } from '../statusClassifier.ts';
import { fetchStatusCatalogFromSql } from './ordersSql.ts';

export interface PeriodSummaryAgg {
  faturamento: number;
  pedidosFaturados: number;
  unidadesVendidas: number;
  clientesAtivos: number;
  pedidosValidosGeral: number;
  valorValidoGeral: number;
  pedidosEmAbertoQtd: number;
  pedidosEmAbertoValor: number;
  pedidosCanceladosQtd: number;
}

function buildBillingConditionLoja1(
  request: sql.Request,
  sqlLib: typeof sql,
  billingCodes: string[],
  statusExpr = "UPPER(RTRIM(ISNULL(st.cd_status, '')))",
): string {
  if (!billingCodes.length) {
    return '1 = 0';
  }
  const placeholders = billingCodes.map((code, idx) => {
    const param = `bs${idx}`;
    request.input(param, sqlLib.VarChar(16), code.toUpperCase());
    return `@${param}`;
  });
  return `${statusExpr} IN (${placeholders.join(', ')})`;
}

function buildAnalyticsWhereAndInputs(
  request: sql.Request,
  sqlLib: typeof sql,
  filters: AnalyticsFilters,
  statusCatalog: StatusCatalogoItem[],
  billingCodes: string[],
): { whereClause: string; loja1BillingExpr: string } {
  const loja1BillingExpr = buildBillingConditionLoja1(request, sqlLib, billingCodes);
  const conditions: string[] = ['1 = 1'];

  if (filters.dataInicio) {
    conditions.push('b.DataPedido >= @dataInicio');
    request.input('dataInicio', sqlLib.DateTime, new Date(`${filters.dataInicio}T00:00:00`));
  }

  if (filters.dataFim) {
    conditions.push('b.DataPedido <= @dataFim');
    request.input('dataFim', sqlLib.DateTime, new Date(`${filters.dataFim}T23:59:59.997`));
  }

  if (filters.lojaId && filters.lojaId !== 'todas') {
    conditions.push('b.LojaID = @lojaId');
    request.input('lojaId', sqlLib.Int, filters.lojaId);
  }

  if (filters.statusId && filters.statusId !== 'todos') {
    conditions.push('b.StatusId = @statusId');
    request.input('statusId', sqlLib.Int, filters.statusId);
  }

  if (filters.vendedorId && filters.vendedorId !== 'todos') {
    conditions.push('b.VendedorId = @vendedorId');
    request.input('vendedorId', sqlLib.Int, filters.vendedorId);
  }

  if (filters.pedidoNumero?.trim()) {
    conditions.push('(b.NumeroPedido LIKE @pedidoNumero OR b.MarketplaceOrderId LIKE @pedidoNumero)');
    request.input('pedidoNumero', sqlLib.VarChar(60), `%${filters.pedidoNumero.trim()}%`);
  }

  if (filters.clienteBusca?.trim()) {
    const raw = filters.clienteBusca.trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 3) {
      conditions.push(
        "(b.ClienteNome LIKE @clienteLike OR REPLACE(REPLACE(REPLACE(ISNULL(b.ClienteCpfCnpj, ''), '.', ''), '-', ''), '/', '') LIKE @clienteDigits OR b.ClienteCodigo LIKE @clienteLike)",
      );
      request.input('clienteLike', sqlLib.VarChar(120), `%${raw}%`);
      request.input('clienteDigits', sqlLib.VarChar(30), `%${digits}%`);
    } else {
      conditions.push('(b.ClienteNome LIKE @clienteLike OR b.ClienteCodigo LIKE @clienteLike)');
      request.input('clienteLike', sqlLib.VarChar(120), `%${raw}%`);
    }
  }

  if (filters.produtoBusca?.trim()) {
    request.input('produtoLike', sqlLib.VarChar(120), `%${filters.produtoBusca.trim()}%`);
    conditions.push(`(
      (b.OrigemRegistro = 'PRE_VENDA' AND EXISTS (
        SELECT 1 FROM dbo.PreVendaProd pp
        LEFT JOIN dbo.produto_grade pg ON pg.produto_gradeID = pp.produto_gradeID
        LEFT JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
        WHERE pp.PreVendaNotaID = b.PedidoOrigemID
          AND (RTRIM(pp.codigo) LIKE @produtoLike OR RTRIM(pr.cd_ref) LIKE @produtoLike OR RTRIM(pr.ds_completa) LIKE @produtoLike)
      ))
      OR
      (b.OrigemRegistro = 'NOTA_VENDA' AND EXISTS (
        SELECT 1 FROM dbo.NotaVendaProd nvp
        LEFT JOIN dbo.produto_grade pg ON pg.produto_gradeID = nvp.produto_gradeID
        LEFT JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
        WHERE nvp.NotaVendaId = b.PedidoOrigemID
          AND (RTRIM(nvp.codigo) LIKE @produtoLike OR RTRIM(pr.cd_ref) LIKE @produtoLike OR RTRIM(pr.ds_completa) LIKE @produtoLike)
      ))
    )`);
  }

  if (filters.situacao && filters.situacao !== 'todas') {
    const idsForCat = (cat: SituacaoCategoria) =>
      statusCatalog.filter((s) => s.categoria === cat).map((s) => s.statusId);
    const inList = (ids: number[]) => (ids.length ? ids.join(',') : '-999999');

    const cancelIds = idsForCat('cancelado');
    const devolIds = idsForCat('devolvido');
    const confIds = idsForCat('confirmado');
    const fatIds = idsForCat('faturado');
    const agConfIds = idsForCat('aguardando_confirmacao');
    const agPagIds = idsForCat('aguardando_pagamento');
    const outIds = idsForCat('outros');

    switch (filters.situacao) {
      case 'cancelado':
        conditions.push('b.IsCancelado = 1');
        break;
      case 'devolvido':
        conditions.push('(b.IsCancelado = 0 AND b.IsDevolvido = 1)');
        break;
      case 'faturado':
        conditions.push(
          `(b.IsCancelado = 0 AND b.IsDevolvido = 0 AND (b.StatusId IN (${inList(fatIds)}) OR (b.PossuiNotaFiscal = 1 AND b.StatusId IN (${inList(confIds)}))))`,
        );
        break;
      case 'confirmado':
        conditions.push(
          `(b.IsCancelado = 0 AND b.IsDevolvido = 0 AND b.StatusId IN (${inList(confIds)}) AND b.PossuiNotaFiscal = 0)`,
        );
        break;
      case 'aguardando_confirmacao':
        conditions.push(`(b.IsCancelado = 0 AND b.IsDevolvido = 0 AND b.StatusId IN (${inList(agConfIds)}))`);
        break;
      case 'aguardando_pagamento':
        conditions.push(`(b.IsCancelado = 0 AND b.IsDevolvido = 0 AND b.StatusId IN (${inList(agPagIds)}))`);
        break;
      case 'outros':
        conditions.push(
          `(b.IsCancelado = 0 AND b.IsDevolvido = 0 AND b.StatusId IN (${inList(outIds)}) AND b.StatusId NOT IN (${inList([...cancelIds, ...devolIds])}))`,
        );
        break;
    }
  }

  return {
    whereClause: conditions.join(' AND '),
    loja1BillingExpr,
  };
}

function getAnalyticsBaseCte(loja1BillingExpr: string): string {
  return `
WITH SalesOrdersBase AS (
    SELECT
        CAST('PRE_VENDA' AS VARCHAR(20)) AS OrigemRegistro,
        p.lojaID AS LojaID,
        p.PreVendaNotaID AS PedidoOrigemID,
        RTRIM(p.Numero) AS NumeroPedido,
        p.Data AS DataPedido,
        p.StatusId AS StatusId,
        UPPER(RTRIM(ISNULL(st.cd_status, ''))) AS CodigoStatus,
        RTRIM(ISNULL(st.ds_status, '')) AS DescricaoStatus,
        p.clienteId AS ClienteId,
        RTRIM(c.cd_cliente) AS ClienteCodigo,
        COALESCE(NULLIF(RTRIM(c.Nome), ''), NULLIF(RTRIM(p.clientebalcao), ''), 'Consumidor não identificado') AS ClienteNome,
        COALESCE(NULLIF(RTRIM(c.CNPJ_CPF), ''), NULLIF(RTRIM(p.cpf_cnpj), '')) AS ClienteCpfCnpj,
        p.vendedorID AS VendedorId,
        COALESCE(NULLIF(RTRIM(v.ds_nome), ''), 'Sem vendedor') AS VendedorNome,
        CAST(ISNULL(p.ValorVenda, 0) AS DECIMAL(18, 2)) AS ValorTotal,
        CAST(CASE WHEN d.DetalheSiteID IS NOT NULL THEN 1 ELSE 0 END AS INT) AS EhMarketplace,
        d.id_Order AS MarketplaceOrderId,
        CAST(CASE WHEN COALESCE(nv.NotaFiscalId, p.NotaFiscalId) IS NOT NULL AND nf.dt_cancela IS NULL THEN 1 ELSE 0 END AS INT) AS PossuiNotaFiscal,
        CASE
            WHEN p.dt_cancela IS NOT NULL OR nv.dt_cancela IS NOT NULL OR UPPER(RTRIM(ISNULL(st.cd_status, ''))) IN ('CN', 'CE') THEN 1
            ELSE 0
        END AS IsCancelado,
        CASE
            WHEN ISNULL(p.DEVOLUCAO, 0) = 1 OR UPPER(RTRIM(ISNULL(st.cd_status, ''))) IN ('DV', 'AD') THEN 1
            ELSE 0
        END AS IsDevolvido,
        CASE
            WHEN p.dt_cancela IS NULL
             AND nv.dt_cancela IS NULL
             AND ISNULL(p.DEVOLUCAO, 0) = 0
             AND UPPER(RTRIM(ISNULL(st.cd_status, ''))) NOT IN ('CN', 'CE', 'DV', 'AD')
             AND (${loja1BillingExpr})
            THEN 1
            ELSE 0
        END AS IsFaturamento,
        ISNULL(qi.Unidades, 0) AS UnidadesPedido
    FROM dbo.PreVendaNota p
    LEFT JOIN dbo.NotaVenda nv ON nv.NotaVendaId = p.NotaVendaId
    LEFT JOIN dbo.NotaFiscal nf ON nf.NotaFiscalId = COALESCE(nv.NotaFiscalId, p.NotaFiscalId)
    LEFT JOIN dbo.status st ON st.Statusid = p.StatusId
    LEFT JOIN dbo.cliente c ON c.clienteId = p.clienteId
    LEFT JOIN dbo.vendedor v ON v.vendedorID = p.vendedorID
    OUTER APPLY (
        SELECT TOP 1 ds.DetalheSiteID, ds.id_Order
        FROM dbo.DetalheSite ds
        WHERE ds.PreVendaNotaID = p.PreVendaNotaID
        ORDER BY ds.DetalheSiteID DESC
    ) d
    OUTER APPLY (
        SELECT CAST(ISNULL(SUM(ISNULL(pp.Qtd, 0)), 0) AS DECIMAL(18, 4)) AS Unidades
        FROM dbo.PreVendaProd pp
        WHERE pp.PreVendaNotaID = p.PreVendaNotaID
    ) qi
    WHERE p.lojaID = 1

    UNION ALL

    SELECT
        CAST('NOTA_VENDA' AS VARCHAR(20)) AS OrigemRegistro,
        nv.lojaID AS LojaID,
        nv.NotaVendaId AS PedidoOrigemID,
        RTRIM(nv.Numero) AS NumeroPedido,
        nv.Data AS DataPedido,
        nv.Statusid AS StatusId,
        UPPER(RTRIM(ISNULL(st.cd_status, ''))) AS CodigoStatus,
        RTRIM(ISNULL(st.ds_status, '')) AS DescricaoStatus,
        nv.clienteId AS ClienteId,
        RTRIM(c.cd_cliente) AS ClienteCodigo,
        COALESCE(NULLIF(RTRIM(c.Nome), ''), NULLIF(RTRIM(nv.clientebalcao), ''), 'Consumidor não identificado') AS ClienteNome,
        COALESCE(NULLIF(RTRIM(c.CNPJ_CPF), ''), NULLIF(RTRIM(nv.cpf_cnpj), '')) AS ClienteCpfCnpj,
        nv.vendedorID AS VendedorId,
        COALESCE(NULLIF(RTRIM(v.ds_nome), ''), 'Sem vendedor') AS VendedorNome,
        CAST(ISNULL(nv.vl_nota, 0) AS DECIMAL(18, 2)) AS ValorTotal,
        CAST(0 AS INT) AS EhMarketplace,
        CAST(NULL AS NVARCHAR(100)) AS MarketplaceOrderId,
        CAST(CASE WHEN nv.NotaFiscalId IS NOT NULL AND nf.dt_cancela IS NULL THEN 1 ELSE 0 END AS INT) AS PossuiNotaFiscal,
        CASE
            WHEN nv.dt_cancela IS NOT NULL OR UPPER(RTRIM(ISNULL(st.cd_status, ''))) IN ('CN', 'CE') THEN 1
            ELSE 0
        END AS IsCancelado,
        CASE
            WHEN nv.Statusid = 6 OR UPPER(RTRIM(ISNULL(st.cd_status, ''))) IN ('DV', 'AD') THEN 1
            ELSE 0
        END AS IsDevolvido,
        CASE
            WHEN nv.dt_cancela IS NULL
             AND nv.Statusid <> 6
             AND UPPER(RTRIM(ISNULL(st.cd_status, ''))) NOT IN ('CN', 'CE', 'DV', 'AD')
            THEN 1
            ELSE 0
        END AS IsFaturamento,
        ISNULL(qi.Unidades, 0) AS UnidadesPedido
    FROM dbo.NotaVenda nv
    LEFT JOIN dbo.NotaFiscal nf ON nf.NotaFiscalId = nv.NotaFiscalId
    LEFT JOIN dbo.status st ON st.Statusid = nv.Statusid
    LEFT JOIN dbo.cliente c ON c.clienteId = nv.clienteId
    LEFT JOIN dbo.vendedor v ON v.vendedorID = nv.vendedorID
    OUTER APPLY (
        SELECT CAST(ISNULL(SUM(ISNULL(nvp.qtd, 0)), 0) AS DECIMAL(18, 4)) AS Unidades
        FROM dbo.NotaVendaProd nvp
        WHERE nvp.NotaVendaId = nv.NotaVendaId
    ) qi
    WHERE nv.lojaID = 2
      AND NOT EXISTS (
          SELECT 1
          FROM dbo.PreVendaNota p
          WHERE p.NotaVendaId = nv.NotaVendaId
      )
)
`;
}

function getBucketKeyExpression(granularity: AnalyticsGranularity): string {
  switch (granularity) {
    case 'week':
      return 'CONVERT(VARCHAR(10), DATEADD(WEEK, DATEDIFF(WEEK, 0, b.DataPedido), 0), 23)';
    case 'month':
      return 'CONVERT(VARCHAR(7), b.DataPedido, 23)';
    case 'year':
      return 'CAST(YEAR(b.DataPedido) AS VARCHAR(4))';
    case 'day':
    default:
      return 'CONVERT(VARCHAR(10), b.DataPedido, 23)';
  }
}

export function formatBucketLabel(key: string, granularity: AnalyticsGranularity): string {
  if (granularity === 'year') return key;
  if (granularity === 'month') {
    return `${key.slice(5, 7)}/${key.slice(0, 4)}`;
  }
  if (granularity === 'week') {
    return `Sem ${key.slice(8, 10)}/${key.slice(5, 7)}`;
  }
  return `${key.slice(8, 10)}/${key.slice(5, 7)}`;
}

export async function queryPeriodSummaryFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  filters: AnalyticsFilters,
  settings: AppSettings,
  billingCodes: string[],
  statusCatalog?: StatusCatalogoItem[],
): Promise<PeriodSummaryAgg> {
  const catalog = statusCatalog || (await fetchStatusCatalogFromSql(pool, settings.statusOverrides));
  const req = pool.request();
  const { whereClause, loja1BillingExpr } = buildAnalyticsWhereAndInputs(
    req,
    sqlLib,
    filters,
    catalog,
    billingCodes,
  );

  const sqlText = `
    ${getAnalyticsBaseCte(loja1BillingExpr)}
    SELECT
      CAST(ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 THEN b.ValorTotal ELSE 0 END), 0) AS DECIMAL(18, 2)) AS faturamento,
      ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 THEN 1 ELSE 0 END), 0) AS pedidosFaturados,
      CAST(ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 THEN b.UnidadesPedido ELSE 0 END), 0) AS DECIMAL(18, 2)) AS unidadesVendidas,
      COUNT(DISTINCT CASE WHEN b.IsFaturamento = 1 AND b.ClienteId IS NOT NULL THEN b.ClienteId END) AS clientesAtivos,
      ISNULL(SUM(CASE WHEN b.IsCancelado = 0 AND b.IsDevolvido = 0 THEN 1 ELSE 0 END), 0) AS pedidosValidosGeral,
      CAST(ISNULL(SUM(CASE WHEN b.IsCancelado = 0 AND b.IsDevolvido = 0 THEN b.ValorTotal ELSE 0 END), 0) AS DECIMAL(18, 2)) AS valorValidoGeral,
      ISNULL(SUM(CASE WHEN b.IsCancelado = 0 AND b.IsDevolvido = 0 AND b.IsFaturamento = 0 THEN 1 ELSE 0 END), 0) AS pedidosEmAbertoQtd,
      CAST(ISNULL(SUM(CASE WHEN b.IsCancelado = 0 AND b.IsDevolvido = 0 AND b.IsFaturamento = 0 THEN b.ValorTotal ELSE 0 END), 0) AS DECIMAL(18, 2)) AS pedidosEmAbertoValor,
      ISNULL(SUM(CASE WHEN b.IsCancelado = 1 THEN 1 ELSE 0 END), 0) AS pedidosCanceladosQtd
    FROM SalesOrdersBase b
    WHERE ${whereClause};
  `;

  const res = await req.query<PeriodSummaryAgg>(sqlText);
  const row = res.recordset[0];
  return {
    faturamento: Number(row?.faturamento || 0),
    pedidosFaturados: Number(row?.pedidosFaturados || 0),
    unidadesVendidas: Number(row?.unidadesVendidas || 0),
    clientesAtivos: Number(row?.clientesAtivos || 0),
    pedidosValidosGeral: Number(row?.pedidosValidosGeral || 0),
    valorValidoGeral: Number(row?.valorValidoGeral || 0),
    pedidosEmAbertoQtd: Number(row?.pedidosEmAbertoQtd || 0),
    pedidosEmAbertoValor: Number(row?.pedidosEmAbertoValor || 0),
    pedidosCanceladosQtd: Number(row?.pedidosCanceladosQtd || 0),
  };
}

export async function queryNewCustomersCountFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  filters: AnalyticsFilters,
  settings: AppSettings,
  billingCodes: string[],
  statusCatalog: StatusCatalogoItem[],
): Promise<number> {
  if (!filters.dataInicio) {
    // Sem data inicial, todos os clientes ativos filtrados tiveram 1ª compra no recorte
    const sum = await queryPeriodSummaryFromSql(pool, sqlLib, filters, settings, billingCodes, statusCatalog);
    return sum.clientesAtivos;
  }

  const req = pool.request();
  const { whereClause, loja1BillingExpr } = buildAnalyticsWhereAndInputs(
    req,
    sqlLib,
    filters,
    statusCatalog,
    billingCodes,
  );
  const lojaScopeCond =
    filters.lojaId && filters.lojaId !== 'todas' ? 'AND h.LojaID = @lojaId' : '';

  const sqlText = `
    ${getAnalyticsBaseCte(loja1BillingExpr)}
    , ActivePeriodCustomers AS (
      SELECT DISTINCT b.ClienteId
      FROM SalesOrdersBase b
      WHERE ${whereClause}
        AND b.IsFaturamento = 1
        AND b.ClienteId IS NOT NULL
    )
    SELECT COUNT(*) AS novosClientes
    FROM ActivePeriodCustomers apc
    WHERE NOT EXISTS (
      SELECT 1
      FROM SalesOrdersBase h
      WHERE h.ClienteId = apc.ClienteId
        AND h.IsFaturamento = 1
        AND h.DataPedido < @dataInicio
        ${lojaScopeCond}
    );
  `;

  const res = await req.query<{ novosClientes: number }>(sqlText);
  return Number(res.recordset[0]?.novosClientes || 0);
}

export async function queryInactiveCustomersCountFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  lojaId: number | 'todas' | undefined,
  inactiveDays: number,
  billingCodes: string[],
): Promise<number> {
  const req = pool.request();
  const loja1BillingExpr = buildBillingConditionLoja1(req, sqlLib, billingCodes);
  req.input('inactiveDays', sqlLib.Int, inactiveDays);

  let lojaFilterL1 = '';
  let lojaFilterL2 = '';
  if (lojaId === 1) {
    lojaFilterL2 = 'AND 1 = 0';
  } else if (lojaId === 2) {
    lojaFilterL1 = 'AND 1 = 0';
  }

  const sqlText = `
    WITH EffectiveCustomerSales AS (
      SELECT p.clienteId AS ClienteId, p.Data AS DataPedido
      FROM dbo.PreVendaNota p
      LEFT JOIN dbo.NotaVenda nv ON nv.NotaVendaId = p.NotaVendaId
      LEFT JOIN dbo.status st ON st.Statusid = p.StatusId
      WHERE p.lojaID = 1
        AND p.clienteId IS NOT NULL
        AND p.dt_cancela IS NULL
        AND nv.dt_cancela IS NULL
        AND ISNULL(p.DEVOLUCAO, 0) = 0
        AND UPPER(RTRIM(ISNULL(st.cd_status, ''))) NOT IN ('CN', 'CE', 'DV', 'AD')
        AND (${loja1BillingExpr})
        ${lojaFilterL1}

      UNION ALL

      SELECT nv.clienteId AS ClienteId, nv.Data AS DataPedido
      FROM dbo.NotaVenda nv
      LEFT JOIN dbo.status st ON st.Statusid = nv.Statusid
      WHERE nv.lojaID = 2
        AND nv.clienteId IS NOT NULL
        AND nv.dt_cancela IS NULL
        AND nv.Statusid <> 6
        AND UPPER(RTRIM(ISNULL(st.cd_status, ''))) NOT IN ('CN', 'CE', 'DV', 'AD')
        AND NOT EXISTS (SELECT 1 FROM dbo.PreVendaNota p WHERE p.NotaVendaId = nv.NotaVendaId)
        ${lojaFilterL2}
    ),
    LastPurchases AS (
      SELECT ClienteId, MAX(DataPedido) AS UltimaCompra
      FROM EffectiveCustomerSales
      GROUP BY ClienteId
    )
    SELECT COUNT(*) AS clientesSemComprasRecentes
    FROM LastPurchases lp
    INNER JOIN dbo.cliente c ON c.clienteId = lp.ClienteId
    WHERE c.Ativo = 1
      AND lp.UltimaCompra < DATEADD(DAY, -@inactiveDays, GETDATE());
  `;

  const res = await req.query<{ clientesSemComprasRecentes: number }>(sqlText);
  return Number(res.recordset[0]?.clientesSemComprasRecentes || 0);
}

export async function querySeriesFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  filters: AnalyticsFilters,
  granularity: AnalyticsGranularity,
  billingCodes: string[],
  statusCatalog: StatusCatalogoItem[],
): Promise<AnalyticsSeriesPoint[]> {
  const req = pool.request();
  const { whereClause, loja1BillingExpr } = buildAnalyticsWhereAndInputs(
    req,
    sqlLib,
    filters,
    statusCatalog,
    billingCodes,
  );
  const bucketExpr = getBucketKeyExpression(granularity);

  const sqlText = `
    ${getAnalyticsBaseCte(loja1BillingExpr)}
    SELECT
      ${bucketExpr} AS chave,
      CAST(ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 THEN b.ValorTotal ELSE 0 END), 0) AS DECIMAL(18, 2)) AS faturamento,
      ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 THEN 1 ELSE 0 END), 0) AS pedidosFaturados,
      ISNULL(SUM(CASE WHEN b.IsCancelado = 0 AND b.IsDevolvido = 0 AND b.IsFaturamento = 0 THEN 1 ELSE 0 END), 0) AS pedidosEmAberto,
      ISNULL(SUM(CASE WHEN b.IsCancelado = 1 THEN 1 ELSE 0 END), 0) AS pedidosCancelados,
      CAST(ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 THEN b.UnidadesPedido ELSE 0 END), 0) AS DECIMAL(18, 2)) AS unidadesVendidas,
      CAST(ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 AND b.LojaID = 1 THEN b.ValorTotal ELSE 0 END), 0) AS DECIMAL(18, 2)) AS valorLoja1,
      CAST(ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 AND b.LojaID = 2 THEN b.ValorTotal ELSE 0 END), 0) AS DECIMAL(18, 2)) AS valorLoja2,
      ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 AND b.LojaID = 1 THEN 1 ELSE 0 END), 0) AS pedidosLoja1,
      ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 AND b.LojaID = 2 THEN 1 ELSE 0 END), 0) AS pedidosLoja2
    FROM SalesOrdersBase b
    WHERE ${whereClause}
    GROUP BY ${bucketExpr}
    ORDER BY chave ASC;
  `;

  const res = await req.query<{
    chave: string;
    faturamento: number;
    pedidosFaturados: number;
    pedidosEmAberto: number;
    pedidosCancelados: number;
    unidadesVendidas: number;
    valorLoja1: number;
    valorLoja2: number;
    pedidosLoja1: number;
    pedidosLoja2: number;
  }>(sqlText);

  return res.recordset.map((r) => {
    const faturamento = Number(r.faturamento || 0);
    const pedidosFaturados = Number(r.pedidosFaturados || 0);
    return {
      chave: r.chave,
      label: formatBucketLabel(r.chave, granularity),
      faturamento,
      faturamentoAnterior: null,
      pedidosFaturados,
      pedidosEmAberto: Number(r.pedidosEmAberto || 0),
      pedidosCancelados: Number(r.pedidosCancelados || 0),
      unidadesVendidas: Number(r.unidadesVendidas || 0),
      ticketMedio: pedidosFaturados > 0 ? Number((faturamento / pedidosFaturados).toFixed(2)) : 0,
      valorLoja1: Number(r.valorLoja1 || 0),
      valorLoja2: Number(r.valorLoja2 || 0),
      pedidosLoja1: Number(r.pedidosLoja1 || 0),
      pedidosLoja2: Number(r.pedidosLoja2 || 0),
    };
  });
}

export async function queryDimensionsFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  filters: AnalyticsFilters,
  settings: AppSettings,
  billingCodes: string[],
  statusCatalog: StatusCatalogoItem[],
): Promise<{
  comparativoLojas: Array<{
    lojaId: number;
    lojaNome: string;
    pedidosFaturados: number;
    faturamento: number;
    unidadesVendidas: number;
    ticketMedio: number;
  }>;
  topVendedores: Array<{
    vendedorId: number | null;
    vendedorNome: string;
    pedidosFaturados: number;
    faturamento: number;
    ticketMedio: number;
  }>;
  participacaoCanal: Array<{
    canal: string;
    quantidade: number;
    valorTotal: number;
  }>;
  distribuicaoSituacao: Array<{
    categoria: SituacaoCategoria;
    label: string;
    quantidade: number;
    valorTotal: number;
  }>;
}> {
  const reqStores = pool.request();
  const { whereClause: w1, loja1BillingExpr: b1 } = buildAnalyticsWhereAndInputs(
    reqStores,
    sqlLib,
    filters,
    statusCatalog,
    billingCodes,
  );
  const reqSellers = pool.request();
  const { whereClause: w2, loja1BillingExpr: b2 } = buildAnalyticsWhereAndInputs(
    reqSellers,
    sqlLib,
    filters,
    statusCatalog,
    billingCodes,
  );
  const reqChannel = pool.request();
  const { whereClause: w3, loja1BillingExpr: b3 } = buildAnalyticsWhereAndInputs(
    reqChannel,
    sqlLib,
    filters,
    statusCatalog,
    billingCodes,
  );
  const reqStatus = pool.request();
  const { whereClause: w4, loja1BillingExpr: b4 } = buildAnalyticsWhereAndInputs(
    reqStatus,
    sqlLib,
    filters,
    statusCatalog,
    billingCodes,
  );

  const [storesRes, sellersRes, channelRes, statusRes] = await Promise.all([
    reqStores.query<{
      LojaID: number;
      pedidosFaturados: number;
      faturamento: number;
      unidadesVendidas: number;
    }>(`
      ${getAnalyticsBaseCte(b1)}
      SELECT
        b.LojaID,
        ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 THEN 1 ELSE 0 END), 0) AS pedidosFaturados,
        CAST(ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 THEN b.ValorTotal ELSE 0 END), 0) AS DECIMAL(18, 2)) AS faturamento,
        CAST(ISNULL(SUM(CASE WHEN b.IsFaturamento = 1 THEN b.UnidadesPedido ELSE 0 END), 0) AS DECIMAL(18, 2)) AS unidadesVendidas
      FROM SalesOrdersBase b
      WHERE ${w1}
      GROUP BY b.LojaID
      ORDER BY b.LojaID ASC;
    `),
    reqSellers.query<{
      VendedorId: number | null;
      VendedorNome: string;
      pedidosFaturados: number;
      faturamento: number;
    }>(`
      ${getAnalyticsBaseCte(b2)}
      SELECT TOP 10
        b.VendedorId,
        b.VendedorNome,
        COUNT(*) AS pedidosFaturados,
        CAST(ISNULL(SUM(b.ValorTotal), 0) AS DECIMAL(18, 2)) AS faturamento
      FROM SalesOrdersBase b
      WHERE ${w2}
        AND b.IsFaturamento = 1
      GROUP BY b.VendedorId, b.VendedorNome
      ORDER BY faturamento DESC;
    `),
    reqChannel.query<{
      EhMarketplace: number;
      quantidade: number;
      valorTotal: number;
    }>(`
      ${getAnalyticsBaseCte(b3)}
      SELECT
        b.EhMarketplace,
        COUNT(*) AS quantidade,
        CAST(ISNULL(SUM(b.ValorTotal), 0) AS DECIMAL(18, 2)) AS valorTotal
      FROM SalesOrdersBase b
      WHERE ${w3}
        AND b.IsFaturamento = 1
      GROUP BY b.EhMarketplace;
    `),
    reqStatus.query<{
      StatusId: number;
      CodigoStatus: string;
      IsCancelado: number;
      IsDevolvido: number;
      PossuiNotaFiscal: number;
      quantidade: number;
      valorTotal: number;
    }>(`
      ${getAnalyticsBaseCte(b4)}
      SELECT
        b.StatusId,
        b.CodigoStatus,
        b.IsCancelado,
        b.IsDevolvido,
        b.PossuiNotaFiscal,
        COUNT(*) AS quantidade,
        CAST(ISNULL(SUM(b.ValorTotal), 0) AS DECIMAL(18, 2)) AS valorTotal
      FROM SalesOrdersBase b
      WHERE ${w4}
      GROUP BY b.StatusId, b.CodigoStatus, b.IsCancelado, b.IsDevolvido, b.PossuiNotaFiscal;
    `),
  ]);

  const comparativoLojas = [1, 2].map((lid) => {
    const store = settings.stores.find((s) => s.lojaId === lid);
    const found = storesRes.recordset.find((r) => r.LojaID === lid);
    const pedidosFaturados = Number(found?.pedidosFaturados || 0);
    const faturamento = Number(found?.faturamento || 0);
    return {
      lojaId: lid,
      lojaNome: store?.nomeExibicao || (lid === 1 ? 'ALTERNATIVA' : 'OPD'),
      pedidosFaturados,
      faturamento,
      unidadesVendidas: Number(found?.unidadesVendidas || 0),
      ticketMedio: pedidosFaturados > 0 ? Number((faturamento / pedidosFaturados).toFixed(2)) : 0,
    };
  });

  const topVendedores = sellersRes.recordset.map((r) => {
    const pedidosFaturados = Number(r.pedidosFaturados || 0);
    const faturamento = Number(r.faturamento || 0);
    return {
      vendedorId: r.VendedorId,
      vendedorNome: (r.VendedorNome || 'Sem vendedor').trim(),
      pedidosFaturados,
      faturamento,
      ticketMedio: pedidosFaturados > 0 ? Number((faturamento / pedidosFaturados).toFixed(2)) : 0,
    };
  });

  const mktRow = channelRes.recordset.find((r) => r.EhMarketplace === 1);
  const dirRow = channelRes.recordset.find((r) => r.EhMarketplace === 0);
  const participacaoCanal = [
    {
      canal: 'Marketplace / E-commerce (DetalheSite)',
      quantidade: Number(mktRow?.quantidade || 0),
      valorTotal: Number(mktRow?.valorTotal || 0),
    },
    {
      canal: 'Venda Direta / Balcão / B2B',
      quantidade: Number(dirRow?.quantidade || 0),
      valorTotal: Number(dirRow?.valorTotal || 0),
    },
  ];

  const catMap = new Map<SituacaoCategoria, { quantidade: number; valorTotal: number }>();
  const statusMap = new Map(statusCatalog.map((s) => [s.statusId, s]));

  for (const r of statusRes.recordset) {
    let categoria: SituacaoCategoria = 'outros';
    if (r.IsCancelado === 1) {
      categoria = 'cancelado';
    } else if (r.IsDevolvido === 1) {
      categoria = 'devolvido';
    } else {
      const cat = statusMap.get(r.StatusId)?.categoria || 'outros';
      categoria = r.PossuiNotaFiscal === 1 && cat === 'confirmado' ? 'faturado' : cat;
    }
    const prev = catMap.get(categoria) || { quantidade: 0, valorTotal: 0 };
    prev.quantidade += Number(r.quantidade || 0);
    prev.valorTotal = Number((prev.valorTotal + Number(r.valorTotal || 0)).toFixed(2));
    catMap.set(categoria, prev);
  }

  const distribuicaoSituacao = Array.from(catMap.entries()).map(([categoria, v]) => ({
    categoria,
    label: SITUACAO_LABELS[categoria],
    quantidade: v.quantidade,
    valorTotal: v.valorTotal,
  }));

  return {
    comparativoLojas,
    topVendedores,
    participacaoCanal,
    distribuicaoSituacao,
  };
}
