import type sql from 'mssql';
import type { AppSettings, OrigemPedido } from '../../../src/types/erp.ts';
import type {
  ExpirationStatusCategory,
  ProductLastPurchaseItem,
  ProductLastSaleItem,
  ProductPurchaseHistoryEntry,
  ProductPurchaseHistoryResponse,
  ProductPurchaseListQuery,
  ProductSaleHistoryEntry,
  ProductSaleHistoryResponse,
  ProductSalesListQuery,
  ProductStockDepositBalance,
  ProductStockDepositOption,
  ProductStockDetailResponse,
  ProductStockItem,
  ProductStockListQuery,
  ProductStockMovementEntry,
  ProductSupplierChartItem,
  ProductSupplierOption,
  ProductValidityDetailResponse,
  ProductValidityListQuery,
  ProductValidityLotItem,
  StockStatusCategory,
} from '../../../src/types/products.ts';

const STOCK_STATUS_LABELS: Record<StockStatusCategory, string> = {
  normal: 'Estoque normal',
  baixo: 'Estoque baixo',
  sem_estoque: 'Sem estoque',
  sem_minimo: 'Sem estoque mínimo definido',
};

const VALIDITY_STATUS_LABELS: Record<ExpirationStatusCategory, string> = {
  vencido: 'Vencido',
  ate_7: 'Vence em até 7 dias',
  de_8_a_15: 'Vence entre 8 e 15 dias',
  de_16_a_30: 'Vence entre 16 e 30 dias',
  de_31_a_60: 'Vence entre 31 e 60 dias',
  acima_60: 'Validade superior a 60 dias',
};

function classifyStock(qty: number, minQty: number | null): StockStatusCategory {
  if (qty <= 0) return 'sem_estoque';
  if (minQty === null || minQty <= 0) return 'sem_minimo';
  if (qty <= minQty) return 'baixo';
  return 'normal';
}

function classifyValidity(daysToExpire: number | null): ExpirationStatusCategory {
  if (daysToExpire === null) return 'acima_60';
  if (daysToExpire < 0) return 'vencido';
  if (daysToExpire <= 7) return 'ate_7';
  if (daysToExpire <= 15) return 'de_8_a_15';
  if (daysToExpire <= 30) return 'de_16_a_30';
  if (daysToExpire <= 60) return 'de_31_a_60';
  return 'acima_60';
}

function formatStoreName(lojaId: number | null, rawName: string | null, settings: AppSettings): string {
  if (!lojaId) return 'Não informado';
  const saved = settings.stores.find((s) => s.lojaId === lojaId);
  if (saved?.nomeExibicao) return saved.nomeExibicao;
  if (lojaId === 1) return 'ALTERNATIVA';
  if (lojaId === 2) return 'OPD';
  return (rawName || `Local ${lojaId}`).trim();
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
    const param = `pbs${idx}`;
    request.input(param, sqlLib.VarChar(16), code.toUpperCase());
    return `@${param}`;
  });
  return `${statusExpr} IN (${placeholders.join(', ')})`;
}

// ============================================================================
// ÁREA 1 — ÚLTIMAS COMPRAS DOS PRODUTOS (dbo.NotaCompra + dbo.NotaCompraProduto)
// ============================================================================
export async function queryProductPurchasesFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  query: ProductPurchaseListQuery,
  settings: AppSettings,
): Promise<{
  kpis: {
    valorTotalComprasPeriodo: number;
    produtosCompradosQtd: number;
    numeroFornecedores: number;
    quantidadeComprasRealizadas: number;
    valorMedioCompras: number;
  };
  topFornecedoresPeriodo: ProductSupplierChartItem[];
  fornecedores: ProductSupplierOption[];
  items: ProductLastPurchaseItem[];
  total: number;
}> {
  // 1) KPIs e Top Fornecedores no período selecionado
  const kpiReq = pool.request();
  const kpiConds: string[] = [
    'nc.dt_cancela IS NULL',
    'nc.TransferenciaId IS NULL',
    "(nc.EntradaSaida IS NULL OR UPPER(RTRIM(nc.EntradaSaida)) = 'E')",
    '(nat.Entrada IS NULL OR nat.Entrada = 1)',
  ];

  if (query.dataInicio) {
    kpiConds.push('COALESCE(nc.DataEntrada, nc.DataEmi) >= @dataInicio');
    kpiReq.input('dataInicio', sqlLib.DateTime, new Date(`${query.dataInicio}T00:00:00`));
  }
  if (query.dataFim) {
    kpiConds.push('COALESCE(nc.DataEntrada, nc.DataEmi) <= @dataFim');
    kpiReq.input('dataFim', sqlLib.DateTime, new Date(`${query.dataFim}T23:59:59.997`));
  }
  if (query.fornecedorId && query.fornecedorId !== 'todos') {
    kpiConds.push('nc.fornecedorID = @fornecedorId');
    kpiReq.input('fornecedorId', sqlLib.Int, query.fornecedorId);
  }
  if (query.search?.trim()) {
    kpiConds.push(`(
      RTRIM(ISNULL(pr.cd_ref, '')) LIKE @searchLike
      OR RTRIM(ISNULL(pr.ds_completa, '')) LIKE @searchLike
      OR RTRIM(ISNULL(pr.ds_resumida, '')) LIKE @searchLike
      OR RTRIM(ISNULL(ncp.codFor, '')) LIKE @searchLike
    )`);
    kpiReq.input('searchLike', sqlLib.VarChar(120), `%${query.search.trim()}%`);
  }

  const kpiWhere = kpiConds.join(' AND ');

  const kpiSql = `
    WITH PurchaseLines AS (
      SELECT
        nc.NotaCompraId,
        nc.fornecedorID,
        COALESCE(NULLIF(RTRIM(f.fantasia), ''), NULLIF(RTRIM(f.razao_social), ''), 'Fornecedor não informado') AS FornecedorNome,
        pr.produtoID,
        CAST(
          COALESCE(
            NULLIF(ncp.valor_total, 0),
            ISNULL(ncp.Qtd, 0) * ISNULL(ncp.custo_u, 0),
            0
          ) AS DECIMAL(18, 2)
        ) AS ValorItem
      FROM dbo.NotaCompraProduto ncp
      INNER JOIN dbo.NotaCompra nc ON nc.NotaCompraId = ncp.NotaCompraId
      LEFT JOIN dbo.Natureza nat ON nat.NaturezaId = nc.NaturezaId
      LEFT JOIN dbo.fornecedor f ON f.fornecedorID = nc.fornecedorID
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = ncp.produto_gradeID
      INNER JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
      WHERE ${kpiWhere}
    )
    SELECT
      CAST(ISNULL(SUM(ValorItem), 0) AS DECIMAL(18, 2)) AS valorTotalComprasPeriodo,
      COUNT(DISTINCT produtoID) AS produtosCompradosQtd,
      COUNT(DISTINCT fornecedorID) AS numeroFornecedores,
      COUNT(DISTINCT NotaCompraId) AS quantidadeComprasRealizadas
    FROM PurchaseLines;

    SELECT TOP 6
      fornecedorID AS fornecedorId,
      MAX(FornecedorNome) AS fornecedorNome,
      CAST(ISNULL(SUM(ValorItem), 0) AS DECIMAL(18, 2)) AS valorTotal,
      COUNT(DISTINCT NotaCompraId) AS comprasQtd
    FROM (
      SELECT
        nc.NotaCompraId,
        nc.fornecedorID,
        COALESCE(NULLIF(RTRIM(f.fantasia), ''), NULLIF(RTRIM(f.razao_social), ''), 'Fornecedor não informado') AS FornecedorNome,
        CAST(COALESCE(NULLIF(ncp.valor_total, 0), ISNULL(ncp.Qtd, 0) * ISNULL(ncp.custo_u, 0), 0) AS DECIMAL(18, 2)) AS ValorItem
      FROM dbo.NotaCompraProduto ncp
      INNER JOIN dbo.NotaCompra nc ON nc.NotaCompraId = ncp.NotaCompraId
      LEFT JOIN dbo.Natureza nat ON nat.NaturezaId = nc.NaturezaId
      LEFT JOIN dbo.fornecedor f ON f.fornecedorID = nc.fornecedorID
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = ncp.produto_gradeID
      INNER JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
      WHERE ${kpiWhere}
    ) s
    GROUP BY fornecedorID
    ORDER BY valorTotal DESC;
  `;

  // 2) Fornecedores disponíveis para filtro
  const suppliersSql = `
    SELECT DISTINCT
      f.fornecedorID AS fornecedorId,
      COALESCE(NULLIF(RTRIM(f.fantasia), ''), RTRIM(f.razao_social)) AS nome
    FROM dbo.fornecedor f
    WHERE EXISTS (
      SELECT 1
      FROM dbo.NotaCompra nc
      WHERE nc.fornecedorID = f.fornecedorID
        AND nc.dt_cancela IS NULL
        AND nc.TransferenciaId IS NULL
    )
    ORDER BY nome ASC;
  `;

  // 3) Lista paginada das últimas compras por produto (histórico completo ou apenas período selecionado)
  const listReq = pool.request();
  const lineConds: string[] = [
    'nc.dt_cancela IS NULL',
    'nc.TransferenciaId IS NULL',
    "(nc.EntradaSaida IS NULL OR UPPER(RTRIM(nc.EntradaSaida)) = 'E')",
    '(nat.Entrada IS NULL OR nat.Entrada = 1)',
  ];

  if (query.scope === 'periodo') {
    if (query.dataInicio) {
      lineConds.push('COALESCE(nc.DataEntrada, nc.DataEmi) >= @lDataInicio');
      listReq.input('lDataInicio', sqlLib.DateTime, new Date(`${query.dataInicio}T00:00:00`));
    }
    if (query.dataFim) {
      lineConds.push('COALESCE(nc.DataEntrada, nc.DataEmi) <= @lDataFim');
      listReq.input('lDataFim', sqlLib.DateTime, new Date(`${query.dataFim}T23:59:59.997`));
    }
  }

  if (query.fornecedorId && query.fornecedorId !== 'todos') {
    lineConds.push('nc.fornecedorID = @lFornecedorId');
    listReq.input('lFornecedorId', sqlLib.Int, query.fornecedorId);
  }

  const outerConds: string[] = ['1 = 1'];
  if (!query.includeWithoutPurchase) {
    outerConds.push('lp.DataUltimaCompra IS NOT NULL');
  }
  if (query.search?.trim()) {
    listReq.input('lSearchLike', sqlLib.VarChar(120), `%${query.search.trim()}%`);
    outerConds.push('(lp.Codigo LIKE @lSearchLike OR lp.Nome LIKE @lSearchLike)');
  }

  const dir = query.sortDir === 'asc' ? 'ASC' : 'DESC';
  let orderClause = `CASE WHEN lp.DataUltimaCompra IS NULL THEN 1 ELSE 0 END ASC, lp.DataUltimaCompra ${dir}, lp.Nome ASC`;
  switch (query.sortBy) {
    case 'valor':
      orderClause = `ISNULL(lp.ValorTotalCompra, -1) ${dir}, lp.DataUltimaCompra DESC, lp.Nome ASC`;
      break;
    case 'quantidade':
      orderClause = `ISNULL(lp.QuantidadeComprada, -1) ${dir}, lp.DataUltimaCompra DESC, lp.Nome ASC`;
      break;
    case 'nome':
      orderClause = `lp.Nome ${dir}`;
      break;
    case 'data':
    default:
      orderClause = `CASE WHEN lp.DataUltimaCompra IS NULL THEN 1 ELSE 0 END ASC, lp.DataUltimaCompra ${dir}, lp.Nome ASC`;
      break;
  }

  const page = Math.max(1, query.page || 1);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  listReq.input('offset', sqlLib.Int, (page - 1) * pageSize);
  listReq.input('pageSize', sqlLib.Int, pageSize);

  const listSql = `
    WITH ValidPurchaseLines AS (
      SELECT
        pg.produtoID AS ProdutoID,
        pg.produto_gradeID AS ProdutoGradeID,
        COALESCE(nc.DataEntrada, nc.DataEmi) AS DataCompra,
        nc.NotaCompraId AS NotaCompraId,
        ncp.notaCompraProdutoId AS NotaCompraProdutoId,
        nc.fornecedorID AS FornecedorId,
        COALESCE(NULLIF(RTRIM(f.fantasia), ''), NULLIF(RTRIM(f.razao_social), ''), 'Fornecedor não informado') AS FornecedorNome,
        CAST(ISNULL(ncp.Qtd, 0) AS DECIMAL(18, 4)) AS QuantidadeComprada,
        CAST(
          COALESCE(
            NULLIF(ncp.custo_u, 0),
            CASE WHEN ISNULL(ncp.Qtd, 0) > 0 THEN ISNULL(ncp.valor_total, 0) / ncp.Qtd ELSE 0 END,
            0
          ) AS DECIMAL(18, 4)
        ) AS ValorUnitario,
        CAST(
          COALESCE(
            NULLIF(ncp.valor_total, 0),
            ISNULL(ncp.Qtd, 0) * ISNULL(ncp.custo_u, 0),
            0
          ) AS DECIMAL(18, 2)
        ) AS ValorTotalCompra,
        CONCAT(
          RTRIM(ISNULL(nc.Numero, '')),
          CASE WHEN NULLIF(RTRIM(nc.Serie), '') IS NOT NULL THEN '/' + RTRIM(nc.Serie) ELSE '' END
        ) AS NumeroDocumento,
        nc.lojaID AS LojaID,
        RTRIM(l.ds_loja) AS LojaNomeRaw,
        ROW_NUMBER() OVER (
          PARTITION BY pg.produtoID
          ORDER BY COALESCE(nc.DataEntrada, nc.DataEmi) DESC, nc.NotaCompraId DESC, ncp.notaCompraProdutoId DESC
        ) AS rn,
        COUNT(*) OVER (PARTITION BY pg.produtoID) AS TotalComprasHistorico
      FROM dbo.NotaCompraProduto ncp
      INNER JOIN dbo.NotaCompra nc ON nc.NotaCompraId = ncp.NotaCompraId
      LEFT JOIN dbo.Natureza nat ON nat.NaturezaId = nc.NaturezaId
      LEFT JOIN dbo.fornecedor f ON f.fornecedorID = nc.fornecedorID
      LEFT JOIN dbo.loja l ON l.lojaID = nc.lojaID
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = ncp.produto_gradeID
      WHERE ${lineConds.join(' AND ')}
    ),
    ProductWithLastPurchase AS (
      SELECT
        pr.produtoID AS ProdutoId,
        COALESCE(vpl.ProdutoGradeID, pgDef.produto_gradeID) AS ProdutoGradeId,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS Codigo,
        COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS Nome,
        COALESCE(NULLIF(RTRIM(g.ds_grupo), ''), NULLIF(RTRIM(fam.ds_familia), ''), 'Sem categoria') AS Categoria,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS Unidade,
        vpl.DataCompra AS DataUltimaCompra,
        vpl.FornecedorId AS FornecedorId,
        vpl.FornecedorNome AS FornecedorNome,
        vpl.QuantidadeComprada AS QuantidadeComprada,
        vpl.ValorUnitario AS ValorUnitario,
        vpl.ValorTotalCompra AS ValorTotalCompra,
        NULLIF(vpl.NumeroDocumento, '') AS NumeroDocumento,
        vpl.LojaID AS LojaId,
        vpl.LojaNomeRaw AS LojaNomeRaw,
        ISNULL(vpl.TotalComprasHistorico, 0) AS TotalComprasHistorico
      FROM dbo.Produto pr
      LEFT JOIN dbo.Grupo g ON g.GrupoID = pr.GrupoID
      LEFT JOIN dbo.familia fam ON fam.familiaID = pr.familiaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      OUTER APPLY (
        SELECT TOP 1 pg2.produto_gradeID
        FROM dbo.produto_grade pg2
        WHERE pg2.produtoID = pr.produtoID
        ORDER BY ISNULL(pg2.Ativo, 1) DESC, pg2.produto_gradeID ASC
      ) pgDef
      LEFT JOIN ValidPurchaseLines vpl ON vpl.ProdutoID = pr.produtoID AND vpl.rn = 1
      WHERE ISNULL(pr.ProdutoServico, 0) = 0
    )
    SELECT
      lp.*,
      COUNT(*) OVER () AS totalRows
    FROM ProductWithLastPurchase lp
    WHERE ${outerConds.join(' AND ')}
    ORDER BY ${orderClause}
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `;

  const [kpiRes, supRes, listRes] = await Promise.all([
    kpiReq.query<{
      valorTotalComprasPeriodo?: number;
      produtosCompradosQtd?: number;
      numeroFornecedores?: number;
      quantidadeComprasRealizadas?: number;
      fornecedorId?: number;
      fornecedorNome?: string;
      valorTotal?: number;
      comprasQtd?: number;
    }>(kpiSql),
    pool.request().query<{ fornecedorId: number; nome: string }>(suppliersSql),
    listReq.query<{
      ProdutoId: number;
      ProdutoGradeId: number | null;
      Codigo: string;
      Nome: string;
      Categoria: string;
      Unidade: string;
      DataUltimaCompra: Date | null;
      FornecedorId: number | null;
      FornecedorNome: string | null;
      QuantidadeComprada: number | null;
      ValorUnitario: number | null;
      ValorTotalCompra: number | null;
      NumeroDocumento: string | null;
      LojaId: number | null;
      LojaNomeRaw: string | null;
      TotalComprasHistorico: number;
      totalRows: number;
    }>(listSql),
  ]);

  const kpiSets = (kpiRes.recordsets || []) as Array<Array<Record<string, unknown>>>;
  const kpiRow = kpiSets[0]?.[0] || {};
  const valorTotalComprasPeriodo = Number(kpiRow.valorTotalComprasPeriodo || 0);
  const quantidadeComprasRealizadas = Number(kpiRow.quantidadeComprasRealizadas || 0);

  const topFornecedoresPeriodo: ProductSupplierChartItem[] = (kpiSets[1] || []).map((r) => ({
    fornecedorId: Number(r.fornecedorId || 0),
    fornecedorNome: String(r.fornecedorNome || 'Fornecedor não informado').trim(),
    valorTotal: Number(r.valorTotal || 0),
    comprasQtd: Number(r.comprasQtd || 0),
  }));

  const total = listRes.recordset.length > 0 ? Number(listRes.recordset[0].totalRows || 0) : 0;
  const items: ProductLastPurchaseItem[] = listRes.recordset.map((r) => ({
    produtoId: Number(r.ProdutoId),
    produtoGradeId: r.ProdutoGradeId !== null ? Number(r.ProdutoGradeId) : null,
    codigo: (r.Codigo || '').trim(),
    nome: (r.Nome || 'Produto sem descrição').trim(),
    categoria: (r.Categoria || 'Sem categoria').trim(),
    unidade: (r.Unidade || 'UN').trim(),
    dataUltimaCompra: r.DataUltimaCompra ? new Date(r.DataUltimaCompra).toISOString() : null,
    fornecedorId: r.FornecedorId !== null ? Number(r.FornecedorId) : null,
    fornecedorNome: r.FornecedorNome ? r.FornecedorNome.trim() : null,
    quantidadeComprada: r.QuantidadeComprada !== null ? Number(r.QuantidadeComprada) : null,
    valorUnitario: r.ValorUnitario !== null ? Number(r.ValorUnitario) : null,
    valorTotalCompra: r.ValorTotalCompra !== null ? Number(r.ValorTotalCompra) : null,
    numeroDocumento: r.NumeroDocumento ? r.NumeroDocumento.trim() : null,
    lojaNome: r.LojaId ? formatStoreName(Number(r.LojaId), r.LojaNomeRaw, settings) : null,
    totalComprasHistorico: Number(r.TotalComprasHistorico || 0),
  }));

  return {
    kpis: {
      valorTotalComprasPeriodo,
      produtosCompradosQtd: Number(kpiRow.produtosCompradosQtd || 0),
      numeroFornecedores: Number(kpiRow.numeroFornecedores || 0),
      quantidadeComprasRealizadas,
      valorMedioCompras:
        quantidadeComprasRealizadas > 0
          ? Number((valorTotalComprasPeriodo / quantidadeComprasRealizadas).toFixed(2))
          : 0,
    },
    topFornecedoresPeriodo,
    fornecedores: supRes.recordset.map((s) => ({
      fornecedorId: Number(s.fornecedorId),
      nome: (s.nome || '').trim(),
    })),
    items,
    total,
  };
}

export async function queryProductPurchaseHistoryFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  produtoId: number,
  settings: AppSettings,
): Promise<ProductPurchaseHistoryResponse | null> {
  const req = pool.request();
  req.input('produtoId', sqlLib.Int, produtoId);

  const [prodRes, histRes] = await Promise.all([
    req.query<{
      produtoId: number;
      codigo: string;
      nome: string;
      categoria: string;
      marca: string | null;
      unidade: string;
    }>(`
      SELECT TOP 1
        pr.produtoID AS produtoId,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS codigo,
        COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS nome,
        COALESCE(NULLIF(RTRIM(g.ds_grupo), ''), NULLIF(RTRIM(fam.ds_familia), ''), 'Sem categoria') AS categoria,
        NULLIF(RTRIM(mc.ds_marca), '') AS marca,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS unidade
      FROM dbo.Produto pr
      LEFT JOIN dbo.Grupo g ON g.GrupoID = pr.GrupoID
      LEFT JOIN dbo.familia fam ON fam.familiaID = pr.familiaID
      LEFT JOIN dbo.Marca mc ON mc.MarcaID = pr.MarcaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      WHERE pr.produtoID = @produtoId;
    `),
    pool.request().input('produtoId', sqlLib.Int, produtoId).query<{
      notaCompraId: number;
      notaCompraProdutoId: number;
      data: Date;
      fornecedorId: number | null;
      fornecedorNome: string;
      documento: string;
      quantidade: number;
      valorUnitario: number;
      valorTotal: number;
      unidade: string;
      lojaId: number | null;
      lojaNomeRaw: string | null;
    }>(`
      SELECT
        nc.NotaCompraId AS notaCompraId,
        ncp.notaCompraProdutoId AS notaCompraProdutoId,
        COALESCE(nc.DataEntrada, nc.DataEmi) AS data,
        nc.fornecedorID AS fornecedorId,
        COALESCE(NULLIF(RTRIM(f.fantasia), ''), NULLIF(RTRIM(f.razao_social), ''), 'Fornecedor não informado') AS fornecedorNome,
        COALESCE(
          NULLIF(CONCAT(RTRIM(ISNULL(nc.Numero, '')), CASE WHEN NULLIF(RTRIM(nc.Serie), '') IS NOT NULL THEN '/' + RTRIM(nc.Serie) ELSE '' END), ''),
          CONCAT('#', nc.NotaCompraId)
        ) AS documento,
        CAST(ISNULL(ncp.Qtd, 0) AS DECIMAL(18, 4)) AS quantidade,
        CAST(
          COALESCE(
            NULLIF(ncp.custo_u, 0),
            CASE WHEN ISNULL(ncp.Qtd, 0) > 0 THEN ISNULL(ncp.valor_total, 0) / ncp.Qtd ELSE 0 END,
            0
          ) AS DECIMAL(18, 4)
        ) AS valorUnitario,
        CAST(
          COALESCE(
            NULLIF(ncp.valor_total, 0),
            ISNULL(ncp.Qtd, 0) * ISNULL(ncp.custo_u, 0),
            0
          ) AS DECIMAL(18, 2)
        ) AS valorTotal,
        COALESCE(NULLIF(RTRIM(ncp.unidade), ''), RTRIM(u.cd_unidade), 'UN') AS unidade,
        nc.lojaID AS lojaId,
        RTRIM(l.ds_loja) AS lojaNomeRaw
      FROM dbo.NotaCompraProduto ncp
      INNER JOIN dbo.NotaCompra nc ON nc.NotaCompraId = ncp.NotaCompraId
      LEFT JOIN dbo.Natureza nat ON nat.NaturezaId = nc.NaturezaId
      LEFT JOIN dbo.fornecedor f ON f.fornecedorID = nc.fornecedorID
      LEFT JOIN dbo.loja l ON l.lojaID = nc.lojaID
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = ncp.produto_gradeID
      INNER JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      WHERE pg.produtoID = @produtoId
        AND nc.dt_cancela IS NULL
        AND nc.TransferenciaId IS NULL
        AND (nc.EntradaSaida IS NULL OR UPPER(RTRIM(nc.EntradaSaida)) = 'E')
        AND (nat.Entrada IS NULL OR nat.Entrada = 1)
      ORDER BY COALESCE(nc.DataEntrada, nc.DataEmi) DESC, nc.NotaCompraId DESC, ncp.notaCompraProdutoId DESC;
    `),
  ]);

  const prod = prodRes.recordset[0];
  if (!prod) return null;

  const historico: ProductPurchaseHistoryEntry[] = histRes.recordset.map((r) => ({
    notaCompraId: Number(r.notaCompraId),
    notaCompraProdutoId: Number(r.notaCompraProdutoId),
    data: new Date(r.data).toISOString(),
    fornecedorId: r.fornecedorId !== null ? Number(r.fornecedorId) : null,
    fornecedorNome: (r.fornecedorNome || 'Fornecedor não informado').trim(),
    documento: (r.documento || '').trim(),
    quantidade: Number(r.quantidade || 0),
    valorUnitario: Number(r.valorUnitario || 0),
    valorTotal: Number(r.valorTotal || 0),
    unidade: (r.unidade || 'UN').trim(),
    lojaNome: formatStoreName(r.lojaId ? Number(r.lojaId) : null, r.lojaNomeRaw, settings),
  }));

  const quantidadeTotalComprada = Number(
    historico.reduce((acc, h) => acc + h.quantidade, 0).toFixed(4),
  );
  const valorTotalComprado = Number(historico.reduce((acc, h) => acc + h.valorTotal, 0).toFixed(2));
  const latest = historico[0] || null;

  return {
    dataSourceMode: 'sqlserver',
    produto: {
      produtoId: Number(prod.produtoId),
      codigo: (prod.codigo || '').trim(),
      nome: (prod.nome || '').trim(),
      categoria: (prod.categoria || 'Sem categoria').trim(),
      marca: prod.marca ? prod.marca.trim() : null,
      unidade: (prod.unidade || 'UN').trim(),
    },
    resumo: {
      totalCompras: historico.length,
      quantidadeTotalComprada,
      valorTotalComprado,
      dataUltimaCompra: latest ? latest.data : null,
      valorUnitarioUltimaCompra: latest ? latest.valorUnitario : null,
      ultimoFornecedor: latest ? latest.fornecedorNome : null,
    },
    historico,
  };
}

// ============================================================================
// ÁREA 2 — ÚLTIMAS VENDAS DOS PRODUTOS (Estratégia Híbrida L1 + L2 sem duplicação)
// ============================================================================
function getEffectiveProductSalesCte(
  loja1BillingExpr: string,
  lojaFilterL1: string,
  lojaFilterL2: string,
): string {
  return `
    WITH EffectiveProductSales AS (
      SELECT
        pg.produtoID AS ProdutoID,
        pp.produto_gradeID AS ProdutoGradeID,
        CAST('PRE_VENDA' AS VARCHAR(20)) AS OrigemRegistro,
        p.PreVendaNotaID AS PedidoOrigemID,
        pp.PreVendaProdID AS ItemOrigemID,
        p.lojaID AS LojaID,
        p.Data AS DataVenda,
        RTRIM(p.Numero) AS NumeroPedido,
        p.clienteId AS ClienteId,
        COALESCE(NULLIF(RTRIM(c.Nome), ''), NULLIF(RTRIM(p.clientebalcao), ''), 'Consumidor não identificado') AS ClienteNome,
        RTRIM(c.cd_cliente) AS ClienteCodigo,
        RTRIM(c.CNPJ_CPF) AS ClienteCpfCnpj,
        CAST(ISNULL(pp.Qtd, 0) AS DECIMAL(18, 4)) AS Quantidade,
        CAST(
          COALESCE(
            NULLIF(pp.ValorLiquido, 0),
            ISNULL(pp.Valor_Unitario, 0) - ISNULL(pp.Desconto_unitario, 0) - ISNULL(pp.DescontoUnitarioNota, 0),
            0
          ) AS DECIMAL(18, 4)
        ) AS ValorUnitario,
        CAST(
          ROUND(
            ISNULL(pp.Qtd, 0) * COALESCE(
              pp.ValorLiquido,
              ISNULL(pp.Valor_Unitario, 0) - ISNULL(pp.Desconto_unitario, 0) - ISNULL(pp.DescontoUnitarioNota, 0),
              0
            ),
            2
          ) AS DECIMAL(18, 2)
        ) AS ValorTotal
      FROM dbo.PreVendaProd pp
      INNER JOIN dbo.PreVendaNota p ON p.PreVendaNotaID = pp.PreVendaNotaID
      LEFT JOIN dbo.NotaVenda nv ON nv.NotaVendaId = p.NotaVendaId
      LEFT JOIN dbo.status st ON st.Statusid = p.StatusId
      LEFT JOIN dbo.cliente c ON c.clienteId = p.clienteId
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = pp.produto_gradeID
      WHERE p.lojaID = 1
        AND p.dt_cancela IS NULL
        AND nv.dt_cancela IS NULL
        AND ISNULL(p.DEVOLUCAO, 0) = 0
        AND UPPER(RTRIM(ISNULL(st.cd_status, ''))) NOT IN ('CN', 'CE', 'DV', 'AD')
        AND (${loja1BillingExpr})
        ${lojaFilterL1}

      UNION ALL

      SELECT
        pg.produtoID AS ProdutoID,
        nvp.produto_gradeID AS ProdutoGradeID,
        CAST('NOTA_VENDA' AS VARCHAR(20)) AS OrigemRegistro,
        nv.NotaVendaId AS PedidoOrigemID,
        nvp.NotaVendaProdId AS ItemOrigemID,
        nv.lojaID AS LojaID,
        nv.Data AS DataVenda,
        RTRIM(nv.Numero) AS NumeroPedido,
        nv.clienteId AS ClienteId,
        COALESCE(NULLIF(RTRIM(c.Nome), ''), NULLIF(RTRIM(nv.clientebalcao), ''), 'Consumidor não identificado') AS ClienteNome,
        RTRIM(c.cd_cliente) AS ClienteCodigo,
        RTRIM(c.CNPJ_CPF) AS ClienteCpfCnpj,
        CAST(ISNULL(nvp.qtd, 0) AS DECIMAL(18, 4)) AS Quantidade,
        CAST(
          CASE
            WHEN ISNULL(nvp.qtd, 0) > 0 AND ISNULL(nvp.valor_total, 0) > 0
              THEN nvp.valor_total / nvp.qtd
            ELSE ISNULL(nvp.valor_unitario, 0)
          END AS DECIMAL(18, 4)
        ) AS ValorUnitario,
        CAST(ISNULL(nvp.valor_total, 0) AS DECIMAL(18, 2)) AS ValorTotal
      FROM dbo.NotaVendaProd nvp
      INNER JOIN dbo.NotaVenda nv ON nv.NotaVendaId = nvp.NotaVendaId
      LEFT JOIN dbo.status st ON st.Statusid = nv.Statusid
      LEFT JOIN dbo.cliente c ON c.clienteId = nv.clienteId
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = nvp.produto_gradeID
      WHERE nv.lojaID = 2
        AND nv.dt_cancela IS NULL
        AND nv.Statusid <> 6
        AND UPPER(RTRIM(ISNULL(st.cd_status, ''))) NOT IN ('CN', 'CE', 'DV', 'AD')
        AND NOT EXISTS (SELECT 1 FROM dbo.PreVendaNota p WHERE p.NotaVendaId = nv.NotaVendaId)
        ${lojaFilterL2}
    )
  `;
}

export async function queryProductSalesFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  query: ProductSalesListQuery,
  settings: AppSettings,
  billingCodes: string[],
): Promise<{
  kpis: {
    faturamentoTotalPeriodo: number;
    quantidadeTotalVendida: number;
    numeroProdutosVendidos: number;
    quantidadeClientesCompradores: number;
    ticketMedioPorProduto: number;
  };
  topProdutosPeriodo: Array<{
    produtoId: number;
    codigo: string;
    nome: string;
    quantidadeVendida: number;
    faturamento: number;
  }>;
  items: ProductLastSaleItem[];
  total: number;
}> {
  const req = pool.request();
  const loja1BillingExpr = buildBillingConditionLoja1(req, sqlLib, billingCodes);
  const lojaFilterL1 = query.lojaId === 2 ? 'AND 1 = 0' : '';
  const lojaFilterL2 = query.lojaId === 1 ? 'AND 1 = 0' : '';

  const periodConds: string[] = ['1 = 1'];
  if (query.dataInicio) {
    periodConds.push('s.DataVenda >= @dataInicio');
    req.input('dataInicio', sqlLib.DateTime, new Date(`${query.dataInicio}T00:00:00`));
  }
  if (query.dataFim) {
    periodConds.push('s.DataVenda <= @dataFim');
    req.input('dataFim', sqlLib.DateTime, new Date(`${query.dataFim}T23:59:59.997`));
  }

  const clientFilterConds: string[] = ['1 = 1'];
  if (query.clienteBusca?.trim()) {
    const raw = query.clienteBusca.trim();
    const digits = raw.replace(/\D/g, '');
    req.input('clienteLike', sqlLib.VarChar(120), `%${raw}%`);
    if (digits.length >= 3) {
      req.input('clienteDigits', sqlLib.VarChar(30), `%${digits}%`);
      clientFilterConds.push(
        "(s.ClienteNome LIKE @clienteLike OR s.ClienteCodigo LIKE @clienteLike OR REPLACE(REPLACE(REPLACE(ISNULL(s.ClienteCpfCnpj, ''), '.', ''), '-', ''), '/', '') LIKE @clienteDigits)",
      );
    } else {
      clientFilterConds.push('(s.ClienteNome LIKE @clienteLike OR s.ClienteCodigo LIKE @clienteLike)');
    }
  }

  const outerConds: string[] = ['1 = 1'];
  if (!query.includeWithoutSales) {
    outerConds.push('ps.DataUltimaVenda IS NOT NULL');
  }
  if (query.search?.trim()) {
    req.input('searchLike', sqlLib.VarChar(120), `%${query.search.trim()}%`);
    outerConds.push('(ps.Codigo LIKE @searchLike OR ps.Nome LIKE @searchLike)');
  }
  if (query.minInactiveDays && query.minInactiveDays > 0) {
    req.input('minInactiveDays', sqlLib.Int, query.minInactiveDays);
    outerConds.push('ps.DiasSemVender > @minInactiveDays');
  }

  const dir = query.sortDir === 'asc' ? 'ASC' : 'DESC';
  let orderClause = `CASE WHEN ps.DataUltimaVenda IS NULL THEN 1 ELSE 0 END ASC, ps.DataUltimaVenda ${dir}, ps.Nome ASC`;
  switch (query.sortBy) {
    case 'diasSemVender':
      orderClause = `CASE WHEN ps.DiasSemVender IS NULL THEN 1 ELSE 0 END ASC, ps.DiasSemVender ${dir}, ps.DataUltimaVenda ASC`;
      break;
    case 'quantidade':
      orderClause = `ps.QuantidadeNoPeriodo ${dir}, ISNULL(ps.QuantidadeVendida, -1) ${dir}, ps.Nome ASC`;
      break;
    case 'faturamento':
      orderClause = `ps.FaturamentoNoPeriodo ${dir}, ISNULL(ps.ValorTotalVenda, -1) ${dir}, ps.Nome ASC`;
      break;
    case 'nome':
      orderClause = `ps.Nome ${dir}`;
      break;
    case 'ultimaVenda':
    default:
      orderClause = `CASE WHEN ps.DataUltimaVenda IS NULL THEN 1 ELSE 0 END ASC, ps.DataUltimaVenda ${dir}, ps.Nome ASC`;
      break;
  }

  const page = Math.max(1, query.page || 1);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  req.input('offset', sqlLib.Int, (page - 1) * pageSize);
  req.input('pageSize', sqlLib.Int, pageSize);

  const prodSearchJoinCond = query.search?.trim()
    ? 'AND (COALESCE(NULLIF(RTRIM(pr.cd_ref), \'\'), CAST(pr.produtoID AS VARCHAR(20))) LIKE @searchLike OR COALESCE(NULLIF(RTRIM(pr.ds_completa), \'\'), NULLIF(RTRIM(pr.ds_resumida), \'\'), \'\') LIKE @searchLike)'
    : '';

  const fullSql = `
    ${getEffectiveProductSalesCte(loja1BillingExpr, lojaFilterL1, lojaFilterL2)},
    FilteredSalesByClient AS (
      SELECT s.*
      FROM EffectiveProductSales s
      WHERE ${clientFilterConds.join(' AND ')}
    ),
    PeriodSales AS (
      SELECT s.*
      FROM FilteredSalesByClient s
      INNER JOIN dbo.Produto pr ON pr.produtoID = s.ProdutoID
      WHERE ${periodConds.join(' AND ')}
        ${prodSearchJoinCond}
    ),
    RankedLastSale AS (
      SELECT
        s.*,
        ROW_NUMBER() OVER (
          PARTITION BY s.ProdutoID
          ORDER BY s.DataVenda DESC, s.PedidoOrigemID DESC, s.ItemOrigemID DESC
        ) AS rn
      FROM FilteredSalesByClient s
    ),
    PeriodAggByProduct AS (
      SELECT
        ProdutoID,
        CAST(ISNULL(SUM(Quantidade), 0) AS DECIMAL(18, 4)) AS QuantidadeNoPeriodo,
        CAST(ISNULL(SUM(ValorTotal), 0) AS DECIMAL(18, 2)) AS FaturamentoNoPeriodo
      FROM PeriodSales
      GROUP BY ProdutoID
    ),
    ProductSalesSummary AS (
      SELECT
        pr.produtoID AS ProdutoId,
        COALESCE(r.ProdutoGradeID, pgDef.produto_gradeID) AS ProdutoGradeId,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS Codigo,
        COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS Nome,
        COALESCE(NULLIF(RTRIM(g.ds_grupo), ''), NULLIF(RTRIM(fam.ds_familia), ''), 'Sem categoria') AS Categoria,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS Unidade,
        r.DataVenda AS DataUltimaVenda,
        CASE
          WHEN r.DataVenda IS NULL THEN NULL
          WHEN DATEDIFF(DAY, CAST(r.DataVenda AS DATE), CAST(GETDATE() AS DATE)) < 0 THEN 0
          ELSE DATEDIFF(DAY, CAST(r.DataVenda AS DATE), CAST(GETDATE() AS DATE))
        END AS DiasSemVender,
        r.ClienteId AS ClienteId,
        r.ClienteNome AS ClienteNome,
        r.Quantidade AS QuantidadeVendida,
        r.ValorUnitario AS ValorUnitario,
        r.ValorTotal AS ValorTotalVenda,
        r.NumeroPedido AS NumeroPedido,
        r.OrigemRegistro AS OrigemRegistro,
        r.PedidoOrigemID AS PedidoOrigemId,
        r.LojaID AS LojaId,
        ISNULL(pa.QuantidadeNoPeriodo, 0) AS QuantidadeNoPeriodo,
        ISNULL(pa.FaturamentoNoPeriodo, 0) AS FaturamentoNoPeriodo
      FROM dbo.Produto pr
      LEFT JOIN dbo.Grupo g ON g.GrupoID = pr.GrupoID
      LEFT JOIN dbo.familia fam ON fam.familiaID = pr.familiaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      OUTER APPLY (
        SELECT TOP 1 pg2.produto_gradeID
        FROM dbo.produto_grade pg2
        WHERE pg2.produtoID = pr.produtoID
        ORDER BY ISNULL(pg2.Ativo, 1) DESC, pg2.produto_gradeID ASC
      ) pgDef
      LEFT JOIN RankedLastSale r ON r.ProdutoID = pr.produtoID AND r.rn = 1
      LEFT JOIN PeriodAggByProduct pa ON pa.ProdutoID = pr.produtoID
      WHERE ISNULL(pr.ProdutoServico, 0) = 0
    )
    SELECT
      CAST(ISNULL(SUM(ValorTotal), 0) AS DECIMAL(18, 2)) AS faturamentoTotalPeriodo,
      CAST(ISNULL(SUM(Quantidade), 0) AS DECIMAL(18, 4)) AS quantidadeTotalVendida,
      COUNT(DISTINCT ProdutoID) AS numeroProdutosVendidos,
      COUNT(DISTINCT CASE WHEN ClienteId IS NOT NULL THEN CAST(ClienteId AS VARCHAR(20)) ELSE ClienteNome END) AS quantidadeClientesCompradores
    FROM PeriodSales;

    ${getEffectiveProductSalesCte(loja1BillingExpr, lojaFilterL1, lojaFilterL2)},
    FilteredSalesByClient AS (
      SELECT s.*
      FROM EffectiveProductSales s
      WHERE ${clientFilterConds.join(' AND ')}
    ),
    PeriodSales AS (
      SELECT s.*
      FROM FilteredSalesByClient s
      INNER JOIN dbo.Produto pr ON pr.produtoID = s.ProdutoID
      WHERE ${periodConds.join(' AND ')}
        ${prodSearchJoinCond}
    )
    SELECT TOP 6
      pr.produtoID AS produtoId,
      COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS codigo,
      COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS nome,
      CAST(ISNULL(SUM(ps.Quantidade), 0) AS DECIMAL(18, 4)) AS quantidadeVendida,
      CAST(ISNULL(SUM(ps.ValorTotal), 0) AS DECIMAL(18, 2)) AS faturamento
    FROM PeriodSales ps
    INNER JOIN dbo.Produto pr ON pr.produtoID = ps.ProdutoID
    GROUP BY pr.produtoID, pr.cd_ref, pr.ds_completa, pr.ds_resumida
    ORDER BY faturamento DESC, quantidadeVendida DESC;

    ${getEffectiveProductSalesCte(loja1BillingExpr, lojaFilterL1, lojaFilterL2)},
    FilteredSalesByClient AS (
      SELECT s.*
      FROM EffectiveProductSales s
      WHERE ${clientFilterConds.join(' AND ')}
    ),
    PeriodSales AS (
      SELECT s.*
      FROM FilteredSalesByClient s
      INNER JOIN dbo.Produto pr ON pr.produtoID = s.ProdutoID
      WHERE ${periodConds.join(' AND ')}
        ${prodSearchJoinCond}
    ),
    RankedLastSale AS (
      SELECT
        s.*,
        ROW_NUMBER() OVER (
          PARTITION BY s.ProdutoID
          ORDER BY s.DataVenda DESC, s.PedidoOrigemID DESC, s.ItemOrigemID DESC
        ) AS rn
      FROM FilteredSalesByClient s
    ),
    PeriodAggByProduct AS (
      SELECT
        ProdutoID,
        CAST(ISNULL(SUM(Quantidade), 0) AS DECIMAL(18, 4)) AS QuantidadeNoPeriodo,
        CAST(ISNULL(SUM(ValorTotal), 0) AS DECIMAL(18, 2)) AS FaturamentoNoPeriodo
      FROM PeriodSales
      GROUP BY ProdutoID
    ),
    ProductSalesSummary AS (
      SELECT
        pr.produtoID AS ProdutoId,
        COALESCE(r.ProdutoGradeID, pgDef.produto_gradeID) AS ProdutoGradeId,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS Codigo,
        COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS Nome,
        COALESCE(NULLIF(RTRIM(g.ds_grupo), ''), NULLIF(RTRIM(fam.ds_familia), ''), 'Sem categoria') AS Categoria,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS Unidade,
        r.DataVenda AS DataUltimaVenda,
        CASE
          WHEN r.DataVenda IS NULL THEN NULL
          WHEN DATEDIFF(DAY, CAST(r.DataVenda AS DATE), CAST(GETDATE() AS DATE)) < 0 THEN 0
          ELSE DATEDIFF(DAY, CAST(r.DataVenda AS DATE), CAST(GETDATE() AS DATE))
        END AS DiasSemVender,
        r.ClienteId AS ClienteId,
        r.ClienteNome AS ClienteNome,
        r.Quantidade AS QuantidadeVendida,
        r.ValorUnitario AS ValorUnitario,
        r.ValorTotal AS ValorTotalVenda,
        r.NumeroPedido AS NumeroPedido,
        r.OrigemRegistro AS OrigemRegistro,
        r.PedidoOrigemID AS PedidoOrigemId,
        r.LojaID AS LojaId,
        ISNULL(pa.QuantidadeNoPeriodo, 0) AS QuantidadeNoPeriodo,
        ISNULL(pa.FaturamentoNoPeriodo, 0) AS FaturamentoNoPeriodo
      FROM dbo.Produto pr
      LEFT JOIN dbo.Grupo g ON g.GrupoID = pr.GrupoID
      LEFT JOIN dbo.familia fam ON fam.familiaID = pr.familiaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      OUTER APPLY (
        SELECT TOP 1 pg2.produto_gradeID
        FROM dbo.produto_grade pg2
        WHERE pg2.produtoID = pr.produtoID
        ORDER BY ISNULL(pg2.Ativo, 1) DESC, pg2.produto_gradeID ASC
      ) pgDef
      LEFT JOIN RankedLastSale r ON r.ProdutoID = pr.produtoID AND r.rn = 1
      LEFT JOIN PeriodAggByProduct pa ON pa.ProdutoID = pr.produtoID
      WHERE ISNULL(pr.ProdutoServico, 0) = 0
    )
    SELECT
      ps.*,
      COUNT(*) OVER () AS totalRows
    FROM ProductSalesSummary ps
    WHERE ${outerConds.join(' AND ')}
    ORDER BY ${orderClause}
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `;

  const res = await req.query<Record<string, unknown>>(fullSql);
  const sets = (res.recordsets || []) as Array<Array<Record<string, unknown>>>;
  const kpiRow = sets[0]?.[0] || {};
  const faturamentoTotalPeriodo = Number(kpiRow.faturamentoTotalPeriodo || 0);
  const numeroProdutosVendidos = Number(kpiRow.numeroProdutosVendidos || 0);

  const topProdutosPeriodo = (sets[1] || []).map((r) => ({
    produtoId: Number(r.produtoId),
    codigo: String(r.codigo || '').trim(),
    nome: String(r.nome || '').trim(),
    quantidadeVendida: Number(r.quantidadeVendida || 0),
    faturamento: Number(r.faturamento || 0),
  }));

  const rows = sets[2] || [];
  const total = rows.length > 0 ? Number(rows[0].totalRows || 0) : 0;

  const items: ProductLastSaleItem[] = rows.map((r) => {
    const lojaId = r.LojaId !== null && r.LojaId !== undefined ? Number(r.LojaId) : null;
    return {
      produtoId: Number(r.ProdutoId),
      produtoGradeId: r.ProdutoGradeId !== null && r.ProdutoGradeId !== undefined ? Number(r.ProdutoGradeId) : null,
      codigo: String(r.Codigo || '').trim(),
      nome: String(r.Nome || '').trim(),
      categoria: String(r.Categoria || 'Sem categoria').trim(),
      unidade: String(r.Unidade || 'UN').trim(),
      dataUltimaVenda: r.DataUltimaVenda ? new Date(r.DataUltimaVenda as string | Date).toISOString() : null,
      diasSemVender: r.DiasSemVender !== null && r.DiasSemVender !== undefined ? Number(r.DiasSemVender) : null,
      clienteId: r.ClienteId !== null && r.ClienteId !== undefined ? Number(r.ClienteId) : null,
      clienteNome: r.ClienteNome ? String(r.ClienteNome).trim() : null,
      quantidadeVendida:
        r.QuantidadeVendida !== null && r.QuantidadeVendida !== undefined ? Number(r.QuantidadeVendida) : null,
      valorUnitario: r.ValorUnitario !== null && r.ValorUnitario !== undefined ? Number(r.ValorUnitario) : null,
      valorTotalVenda: r.ValorTotalVenda !== null && r.ValorTotalVenda !== undefined ? Number(r.ValorTotalVenda) : null,
      numeroPedido: r.NumeroPedido ? String(r.NumeroPedido).trim() : null,
      origemRegistro: (r.OrigemRegistro as OrigemPedido) || null,
      pedidoOrigemId: r.PedidoOrigemId !== null && r.PedidoOrigemId !== undefined ? Number(r.PedidoOrigemId) : null,
      lojaId,
      origemVendaNome: lojaId ? formatStoreName(lojaId, null, settings) : null,
      quantidadeNoPeriodo: Number(r.QuantidadeNoPeriodo || 0),
      faturamentoNoPeriodo: Number(r.FaturamentoNoPeriodo || 0),
    };
  });

  return {
    kpis: {
      faturamentoTotalPeriodo,
      quantidadeTotalVendida: Number(kpiRow.quantidadeTotalVendida || 0),
      numeroProdutosVendidos,
      quantidadeClientesCompradores: Number(kpiRow.quantidadeClientesCompradores || 0),
      ticketMedioPorProduto:
        numeroProdutosVendidos > 0
          ? Number((faturamentoTotalPeriodo / numeroProdutosVendidos).toFixed(2))
          : 0,
    },
    topProdutosPeriodo,
    items,
    total,
  };
}

export async function queryProductSaleHistoryFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  produtoId: number,
  settings: AppSettings,
  billingCodes: string[],
): Promise<ProductSaleHistoryResponse | null> {
  const prodReq = pool.request();
  prodReq.input('produtoId', sqlLib.Int, produtoId);

  const histReq = pool.request();
  histReq.input('produtoId', sqlLib.Int, produtoId);
  const loja1BillingExpr = buildBillingConditionLoja1(histReq, sqlLib, billingCodes);

  const [prodRes, histRes] = await Promise.all([
    prodReq.query<{
      produtoId: number;
      codigo: string;
      nome: string;
      categoria: string;
      marca: string | null;
      unidade: string;
    }>(`
      SELECT TOP 1
        pr.produtoID AS produtoId,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS codigo,
        COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS nome,
        COALESCE(NULLIF(RTRIM(g.ds_grupo), ''), NULLIF(RTRIM(fam.ds_familia), ''), 'Sem categoria') AS categoria,
        NULLIF(RTRIM(mc.ds_marca), '') AS marca,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS unidade
      FROM dbo.Produto pr
      LEFT JOIN dbo.Grupo g ON g.GrupoID = pr.GrupoID
      LEFT JOIN dbo.familia fam ON fam.familiaID = pr.familiaID
      LEFT JOIN dbo.Marca mc ON mc.MarcaID = pr.MarcaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      WHERE pr.produtoID = @produtoId;
    `),
    histReq.query<{
      origem: OrigemPedido;
      pedidoOrigemId: number;
      data: Date;
      clienteId: number | null;
      clienteNome: string;
      pedidoNumero: string;
      quantidade: number;
      valorUnitario: number;
      valorTotal: number;
      unidade: string;
      lojaId: number;
    }>(`
      ${getEffectiveProductSalesCte(loja1BillingExpr, '', '')}
      SELECT TOP 250
        s.OrigemRegistro AS origem,
        s.PedidoOrigemID AS pedidoOrigemId,
        s.DataVenda AS data,
        s.ClienteId AS clienteId,
        s.ClienteNome AS clienteNome,
        COALESCE(NULLIF(s.NumeroPedido, ''), CAST(s.PedidoOrigemID AS VARCHAR(20))) AS pedidoNumero,
        s.Quantidade AS quantidade,
        s.ValorUnitario AS valorUnitario,
        s.ValorTotal AS valorTotal,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS unidade,
        s.LojaID AS lojaId
      FROM EffectiveProductSales s
      INNER JOIN dbo.Produto pr ON pr.produtoID = s.ProdutoID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      WHERE s.ProdutoID = @produtoId
      ORDER BY s.DataVenda DESC, s.PedidoOrigemID DESC;
    `),
  ]);

  const prod = prodRes.recordset[0];
  if (!prod) return null;

  const historico: ProductSaleHistoryEntry[] = histRes.recordset.map((r) => {
    const lojaId = Number(r.lojaId);
    return {
      origem: r.origem,
      pedidoOrigemId: Number(r.pedidoOrigemId),
      data: new Date(r.data).toISOString(),
      clienteId: r.clienteId !== null ? Number(r.clienteId) : null,
      clienteNome: (r.clienteNome || 'Consumidor não identificado').trim(),
      pedidoNumero: (r.pedidoNumero || '').trim(),
      quantidade: Number(r.quantidade || 0),
      valorUnitario: Number(r.valorUnitario || 0),
      valorTotal: Number(r.valorTotal || 0),
      unidade: (r.unidade || 'UN').trim(),
      lojaId,
      origemVendaNome: formatStoreName(lojaId, null, settings),
    };
  });

  const quantidadeTotalVendida = Number(
    historico.reduce((acc, h) => acc + h.quantidade, 0).toFixed(4),
  );
  const faturamentoTotal = Number(historico.reduce((acc, h) => acc + h.valorTotal, 0).toFixed(2));
  const latest = historico[0] || null;

  let diasSemVender: number | null = null;
  if (latest) {
    const todayUtc = Date.UTC(
      new Date().getFullYear(),
      new Date().getMonth(),
      new Date().getDate(),
    );
    const d = new Date(latest.data);
    const saleUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    diasSemVender = Math.max(0, Math.round((todayUtc - saleUtc) / 86_400_000));
  }

  return {
    dataSourceMode: 'sqlserver',
    activeBillingStatusesLoja1: billingCodes,
    produto: {
      produtoId: Number(prod.produtoId),
      codigo: (prod.codigo || '').trim(),
      nome: (prod.nome || '').trim(),
      categoria: (prod.categoria || 'Sem categoria').trim(),
      marca: prod.marca ? prod.marca.trim() : null,
      unidade: (prod.unidade || 'UN').trim(),
    },
    resumo: {
      totalVendas: historico.length,
      quantidadeTotalVendida,
      faturamentoTotal,
      dataUltimaVenda: latest ? latest.data : null,
      diasSemVender,
      ultimoCliente: latest ? latest.clienteNome : null,
    },
    historico,
  };
}

// ============================================================================
// ÁREA 3 — CONTROLE DE ESTOQUE (dbo.produtoEstoque + dbo.loja + dbo.ProdutoMov)
// ============================================================================
export async function queryProductStockFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  query: ProductStockListQuery,
  settings: AppSettings,
): Promise<{
  kpis: {
    totalProdutosCadastrados: number;
    produtosComEstoque: number;
    produtosEstoqueBaixo: number;
    produtosSemEstoque: number;
    valorTotalEstimadoEstoque: number;
  };
  categorias: string[];
  depositos: ProductStockDepositOption[];
  items: ProductStockItem[];
  total: number;
}> {
  const req = pool.request();

  let depositoJoinFilter = 'pe.lojaID IN (1, 2)';
  let depositoDefaultLabel = 'ALTERNATIVA + OPD';
  if (query.depositoId === 'todos') {
    depositoJoinFilter = '1 = 1';
    depositoDefaultLabel = 'Todos os depósitos';
  } else if (typeof query.depositoId === 'number') {
    req.input('depositoId', sqlLib.Int, query.depositoId);
    depositoJoinFilter = 'pe.lojaID = @depositoId';
    depositoDefaultLabel = formatStoreName(query.depositoId, null, settings);
  }

  const activeCond = query.onlyActive !== false ? 'ISNULL(pr.ativo, 1) = 1' : '1 = 1';

  const outerConds: string[] = ['1 = 1'];
  if (query.search?.trim()) {
    req.input('searchLike', sqlLib.VarChar(120), `%${query.search.trim()}%`);
    outerConds.push('(s.Codigo LIKE @searchLike OR s.Nome LIKE @searchLike)');
  }
  if (query.categoria?.trim() && query.categoria !== 'todas') {
    req.input('categoria', sqlLib.VarChar(80), query.categoria.trim());
    outerConds.push('s.Categoria = @categoria');
  }
  if (query.situacao && query.situacao !== 'todas') {
    req.input('situacao', sqlLib.VarChar(20), query.situacao);
    outerConds.push('s.SituacaoEstoque = @situacao');
  }

  const dir = query.sortDir === 'asc' ? 'ASC' : 'DESC';
  let orderClause = `s.EstoqueAtual ${dir}, s.Nome ASC`;
  switch (query.sortBy) {
    case 'valorTotal':
      orderClause = `s.ValorTotalEstoque ${dir}, s.EstoqueAtual DESC`;
      break;
    case 'nome':
      orderClause = `s.Nome ${dir}`;
      break;
    case 'codigo':
      orderClause = `s.Codigo ${dir}`;
      break;
    case 'quantidade':
    default:
      orderClause = `s.EstoqueAtual ${dir}, s.Nome ASC`;
      break;
  }

  const page = Math.max(1, query.page || 1);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  req.input('offset', sqlLib.Int, (page - 1) * pageSize);
  req.input('pageSize', sqlLib.Int, pageSize);

  const stockCte = `
    WITH StockByProduct AS (
      SELECT
        pr.produtoID AS ProdutoId,
        MIN(pg.produto_gradeID) AS ProdutoGradeId,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS Codigo,
        COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS Nome,
        COALESCE(NULLIF(RTRIM(g.ds_grupo), ''), NULLIF(RTRIM(fam.ds_familia), ''), 'Sem categoria') AS Categoria,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS Unidade,
        CAST(ISNULL(pr.ativo, 1) AS BIT) AS Ativo,
        CAST(ISNULL(SUM(ISNULL(pe.Qtd, 0)), 0) AS DECIMAL(18, 4)) AS EstoqueAtual,
        CASE
          WHEN SUM(CASE WHEN ISNULL(pe.QtdMin, 0) > 0 THEN 1 ELSE 0 END) > 0
            THEN CAST(SUM(ISNULL(pe.QtdMin, 0)) AS DECIMAL(18, 4))
          ELSE NULL
        END AS EstoqueMinimo,
        CASE
          WHEN SUM(CASE WHEN ISNULL(pe.QtdMax, 0) > 0 THEN 1 ELSE 0 END) > 0
            THEN CAST(SUM(ISNULL(pe.QtdMax, 0)) AS DECIMAL(18, 4))
          ELSE NULL
        END AS EstoqueMaximo,
        CAST(ISNULL(SUM(ISNULL(pe.Reservas, 0)), 0) AS DECIMAL(18, 4)) AS Reservas,
        MAX(NULLIF(RTRIM(pe.Localizacao), '')) AS Localizacao,
        CAST(
          CASE
            WHEN SUM(CASE WHEN ISNULL(pe.Qtd, 0) > 0 THEN ISNULL(pe.Qtd, 0) ELSE 0 END) > 0
             AND SUM(CASE WHEN ISNULL(pe.Qtd, 0) > 0 AND COALESCE(NULLIF(pe.CustoMedio, 0), NULLIF(pe.CustoUltimaCompra, 0), 0) > 0 THEN 1 ELSE 0 END) > 0
              THEN SUM(
                CASE
                  WHEN ISNULL(pe.Qtd, 0) > 0
                    THEN ISNULL(pe.Qtd, 0) * COALESCE(NULLIF(pe.CustoMedio, 0), NULLIF(pe.CustoUltimaCompra, 0), 0)
                  ELSE 0
                END
              ) / NULLIF(SUM(CASE WHEN ISNULL(pe.Qtd, 0) > 0 THEN ISNULL(pe.Qtd, 0) ELSE 0 END), 0)
            ELSE MAX(COALESCE(NULLIF(pe.CustoMedio, 0), NULLIF(pe.CustoUltimaCompra, 0)))
          END AS DECIMAL(18, 4)
        ) AS CustoUnitario,
        CAST(
          ISNULL(
            SUM(
              CASE
                WHEN ISNULL(pe.Qtd, 0) > 0
                  THEN ISNULL(pe.Qtd, 0) * COALESCE(NULLIF(pe.CustoMedio, 0), NULLIF(pe.CustoUltimaCompra, 0), 0)
                ELSE 0
              END
            ),
            0
          ) AS DECIMAL(18, 2)
        ) AS ValorTotalEstoque
      FROM dbo.Produto pr
      LEFT JOIN dbo.Grupo g ON g.GrupoID = pr.GrupoID
      LEFT JOIN dbo.familia fam ON fam.familiaID = pr.familiaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      LEFT JOIN dbo.produto_grade pg ON pg.produtoID = pr.produtoID
      LEFT JOIN dbo.produtoEstoque pe ON pe.produto_gradeID = pg.produto_gradeID AND (${depositoJoinFilter})
      WHERE ISNULL(pr.ProdutoServico, 0) = 0
        AND ${activeCond}
      GROUP BY pr.produtoID, pr.cd_ref, pr.ds_completa, pr.ds_resumida, g.ds_grupo, fam.familiaID, fam.ds_familia, u.cd_unidade, pr.ativo
    ),
    ClassifiedStock AS (
      SELECT
        sb.*,
        CASE
          WHEN sb.EstoqueAtual <= 0 THEN 'sem_estoque'
          WHEN sb.EstoqueMinimo IS NULL OR sb.EstoqueMinimo <= 0 THEN 'sem_minimo'
          WHEN sb.EstoqueAtual <= sb.EstoqueMinimo THEN 'baixo'
          ELSE 'normal'
        END AS SituacaoEstoque
      FROM StockByProduct sb
    )
  `;

  const sqlText = `
    ${stockCte}
    SELECT
      COUNT(*) AS totalProdutosCadastrados,
      SUM(CASE WHEN s.EstoqueAtual > 0 THEN 1 ELSE 0 END) AS produtosComEstoque,
      SUM(CASE WHEN s.SituacaoEstoque = 'baixo' THEN 1 ELSE 0 END) AS produtosEstoqueBaixo,
      SUM(CASE WHEN s.SituacaoEstoque = 'sem_estoque' THEN 1 ELSE 0 END) AS produtosSemEstoque,
      CAST(ISNULL(SUM(s.ValorTotalEstoque), 0) AS DECIMAL(18, 2)) AS valorTotalEstimadoEstoque
    FROM ClassifiedStock s
    WHERE ${outerConds.join(' AND ')};

    ${stockCte}
    SELECT DISTINCT s.Categoria AS categoria
    FROM ClassifiedStock s
    ORDER BY s.Categoria ASC;

    SELECT DISTINCT
      l.lojaID AS depositoId,
      RTRIM(l.ds_loja) AS nomeRaw
    FROM dbo.loja l
    WHERE EXISTS (SELECT 1 FROM dbo.produtoEstoque pe WHERE pe.lojaID = l.lojaID)
    ORDER BY l.lojaID ASC;

    ${stockCte}
    SELECT
      s.*,
      COUNT(*) OVER () AS totalRows
    FROM ClassifiedStock s
    WHERE ${outerConds.join(' AND ')}
    ORDER BY ${orderClause}
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `;

  const res = await req.query<Record<string, unknown>>(sqlText);
  const sets = (res.recordsets || []) as Array<Array<Record<string, unknown>>>;
  const kpiRow = sets[0]?.[0] || {};
  const categorias = (sets[1] || []).map((r) => String(r.categoria || '').trim()).filter(Boolean);
  const depositos: ProductStockDepositOption[] = (sets[2] || []).map((r) => {
    const id = Number(r.depositoId);
    return {
      depositoId: id,
      nome: formatStoreName(id, r.nomeRaw ? String(r.nomeRaw) : null, settings),
      comercial: id === 1 || id === 2,
    };
  });

  const rows = sets[3] || [];
  const total = rows.length > 0 ? Number(rows[0].totalRows || 0) : 0;

  const items: ProductStockItem[] = rows.map((r) => {
    const situacaoEstoque = (r.SituacaoEstoque as StockStatusCategory) || 'sem_estoque';
    return {
      produtoId: Number(r.ProdutoId),
      produtoGradeId: r.ProdutoGradeId !== null && r.ProdutoGradeId !== undefined ? Number(r.ProdutoGradeId) : null,
      codigo: String(r.Codigo || '').trim(),
      nome: String(r.Nome || '').trim(),
      categoria: String(r.Categoria || 'Sem categoria').trim(),
      unidade: String(r.Unidade || 'UN').trim(),
      ativo: Boolean(r.Ativo),
      estoqueAtual: Number(r.EstoqueAtual || 0),
      estoqueMinimo: r.EstoqueMinimo !== null && r.EstoqueMinimo !== undefined ? Number(r.EstoqueMinimo) : null,
      estoqueMaximo: r.EstoqueMaximo !== null && r.EstoqueMaximo !== undefined ? Number(r.EstoqueMaximo) : null,
      custoUnitario: r.CustoUnitario !== null && r.CustoUnitario !== undefined ? Number(r.CustoUnitario) : null,
      valorTotalEstoque: Number(r.ValorTotalEstoque || 0),
      depositoNome: depositoDefaultLabel,
      localizacao: r.Localizacao ? String(r.Localizacao).trim() : null,
      reservas: Number(r.Reservas || 0),
      situacaoEstoque,
      situacaoLabel: STOCK_STATUS_LABELS[situacaoEstoque],
    };
  });

  return {
    kpis: {
      totalProdutosCadastrados: Number(kpiRow.totalProdutosCadastrados || 0),
      produtosComEstoque: Number(kpiRow.produtosComEstoque || 0),
      produtosEstoqueBaixo: Number(kpiRow.produtosEstoqueBaixo || 0),
      produtosSemEstoque: Number(kpiRow.produtosSemEstoque || 0),
      valorTotalEstimadoEstoque: Number(kpiRow.valorTotalEstimadoEstoque || 0),
    },
    categorias,
    depositos,
    items,
    total,
  };
}

export async function queryProductStockDetailFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  produtoId: number,
  settings: AppSettings,
): Promise<ProductStockDetailResponse | null> {
  const prodReq = pool.request().input('produtoId', sqlLib.Int, produtoId);
  const depReq = pool.request().input('produtoId', sqlLib.Int, produtoId);
  const movReq = pool.request().input('produtoId', sqlLib.Int, produtoId);

  const [prodRes, depRes, movRes] = await Promise.all([
    prodReq.query<{
      produtoId: number;
      codigo: string;
      nome: string;
      categoria: string;
      marca: string | null;
      unidade: string;
      ativo: boolean;
    }>(`
      SELECT TOP 1
        pr.produtoID AS produtoId,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS codigo,
        COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS nome,
        COALESCE(NULLIF(RTRIM(g.ds_grupo), ''), NULLIF(RTRIM(fam.ds_familia), ''), 'Sem categoria') AS categoria,
        NULLIF(RTRIM(mc.ds_marca), '') AS marca,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS unidade,
        CAST(ISNULL(pr.ativo, 1) AS BIT) AS ativo
      FROM dbo.Produto pr
      LEFT JOIN dbo.Grupo g ON g.GrupoID = pr.GrupoID
      LEFT JOIN dbo.familia fam ON fam.familiaID = pr.familiaID
      LEFT JOIN dbo.Marca mc ON mc.MarcaID = pr.MarcaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      WHERE pr.produtoID = @produtoId;
    `),
    depReq.query<{
      depositoId: number;
      nomeRaw: string | null;
      estoqueAtual: number;
      estoqueMinimo: number | null;
      estoqueMaximo: number | null;
      reservas: number;
      custoUnitario: number | null;
      localizacao: string | null;
    }>(`
      SELECT
        pe.lojaID AS depositoId,
        MAX(RTRIM(l.ds_loja)) AS nomeRaw,
        CAST(ISNULL(SUM(ISNULL(pe.Qtd, 0)), 0) AS DECIMAL(18, 4)) AS estoqueAtual,
        CASE
          WHEN SUM(CASE WHEN ISNULL(pe.QtdMin, 0) > 0 THEN 1 ELSE 0 END) > 0
            THEN CAST(SUM(ISNULL(pe.QtdMin, 0)) AS DECIMAL(18, 4))
          ELSE NULL
        END AS estoqueMinimo,
        CASE
          WHEN SUM(CASE WHEN ISNULL(pe.QtdMax, 0) > 0 THEN 1 ELSE 0 END) > 0
            THEN CAST(SUM(ISNULL(pe.QtdMax, 0)) AS DECIMAL(18, 4))
          ELSE NULL
        END AS estoqueMaximo,
        CAST(ISNULL(SUM(ISNULL(pe.Reservas, 0)), 0) AS DECIMAL(18, 4)) AS reservas,
        MAX(COALESCE(NULLIF(pe.CustoMedio, 0), NULLIF(pe.CustoUltimaCompra, 0))) AS custoUnitario,
        MAX(NULLIF(RTRIM(pe.Localizacao), '')) AS localizacao
      FROM dbo.produtoEstoque pe
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = pe.produto_gradeID
      LEFT JOIN dbo.loja l ON l.lojaID = pe.lojaID
      WHERE pg.produtoID = @produtoId
      GROUP BY pe.lojaID
      ORDER BY pe.lojaID ASC;
    `),
    movReq.query<{
      movimentoId: number;
      data: Date;
      entSai: string | null;
      qtdLanca: number;
      saldoAnterior: number | null;
      saldoAtual: number | null;
      documento: string | null;
      historicoDoc: string | null;
      historicoTipo: string | null;
      lojaId: number | null;
      lojaNomeRaw: string | null;
      lote: string | null;
    }>(`
      SELECT TOP 120
        pm.ProdutoMovId AS movimentoId,
        pmd.Data AS data,
        UPPER(RTRIM(ISNULL(pmd.EntSai, ISNULL(eh.EntradaSaida, '')))) AS entSai,
        CAST(ISNULL(pm.QtdLanca, 0) AS DECIMAL(18, 4)) AS qtdLanca,
        pm.SaldoAntesLacto AS saldoAnterior,
        pm.SaldoAposLcto AS saldoAtual,
        NULLIF(RTRIM(pmd.NumDoc), '') AS documento,
        NULLIF(RTRIM(pmd.Historico), '') AS historicoDoc,
        NULLIF(RTRIM(eh.ds_historico), '') AS historicoTipo,
        pmd.lojaID AS lojaId,
        RTRIM(l.ds_loja) AS lojaNomeRaw,
        NULLIF(RTRIM(pm.Lote), '') AS lote
      FROM dbo.ProdutoMov pm
      INNER JOIN dbo.ProdMovDoc pmd ON pmd.ProdMovDocId = pm.ProdMovDocId
      LEFT JOIN dbo.EstoqueHistorico eh ON eh.EstoqueHistoricoId = pmd.EstoqueHistoricoId
      LEFT JOIN dbo.loja l ON l.lojaID = pmd.lojaID
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = pm.produto_gradeID
      WHERE pg.produtoID = @produtoId
      ORDER BY pmd.Data DESC, pm.ProdutoMovId DESC;
    `),
  ]);

  const prod = prodRes.recordset[0];
  if (!prod) return null;

  const depositos: ProductStockDepositBalance[] = depRes.recordset.map((r) => {
    const estAtual = Number(r.estoqueAtual || 0);
    const estMin = r.estoqueMinimo !== null ? Number(r.estoqueMinimo) : null;
    const custo = r.custoUnitario !== null ? Number(r.custoUnitario) : null;
    const sit = classifyStock(estAtual, estMin);
    return {
      depositoId: Number(r.depositoId),
      depositoNome: formatStoreName(Number(r.depositoId), r.nomeRaw, settings),
      estoqueAtual: estAtual,
      estoqueMinimo: estMin,
      estoqueMaximo: r.estoqueMaximo !== null ? Number(r.estoqueMaximo) : null,
      reservas: Number(r.reservas || 0),
      custoUnitario: custo,
      valorTotalEstoque: estAtual > 0 && custo ? Number((estAtual * custo).toFixed(2)) : 0,
      localizacao: r.localizacao ? r.localizacao.trim() : null,
      situacaoEstoque: sit,
      situacaoLabel: STOCK_STATUS_LABELS[sit],
    };
  });

  const comercialDepositos = depositos.filter((d) => d.depositoId === 1 || d.depositoId === 2);
  const summaryBase = comercialDepositos.length > 0 ? comercialDepositos : depositos;

  const estoqueAtualTotal = Number(summaryBase.reduce((acc, d) => acc + d.estoqueAtual, 0).toFixed(4));
  const hasMin = summaryBase.some((d) => d.estoqueMinimo !== null && d.estoqueMinimo > 0);
  const estoqueMinimoTotal = hasMin
    ? Number(summaryBase.reduce((acc, d) => acc + (d.estoqueMinimo || 0), 0).toFixed(4))
    : null;
  const hasMax = summaryBase.some((d) => d.estoqueMaximo !== null && d.estoqueMaximo > 0);
  const estoqueMaximoTotal = hasMax
    ? Number(summaryBase.reduce((acc, d) => acc + (d.estoqueMaximo || 0), 0).toFixed(4))
    : null;
  const valorTotalEstimado = Number(
    summaryBase.reduce((acc, d) => acc + d.valorTotalEstoque, 0).toFixed(2),
  );
  const custoUnitarioMedio =
    estoqueAtualTotal > 0 && valorTotalEstimado > 0
      ? Number((valorTotalEstimado / estoqueAtualTotal).toFixed(4))
      : summaryBase.find((d) => d.custoUnitario !== null)?.custoUnitario || null;
  const resumoSit = classifyStock(estoqueAtualTotal, estoqueMinimoTotal);

  const movimentacoes: ProductStockMovementEntry[] = movRes.recordset.map((m) => {
    const flag = (m.entSai || '').trim().toUpperCase();
    const histTxt = (m.historicoTipo || m.historicoDoc || '').trim();
    const isAjuste = /invent|ajust|acert|balan/i.test(histTxt);
    const tipo: 'entrada' | 'saida' | 'ajuste' = isAjuste
      ? 'ajuste'
      : flag === 'E'
        ? 'entrada'
        : flag === 'S'
          ? 'saida'
          : Number(m.qtdLanca) >= 0
            ? 'entrada'
            : 'saida';
    const tipoLabel = tipo === 'entrada' ? 'Entrada' : tipo === 'saida' ? 'Saída' : 'Ajuste';
    return {
      movimentoId: Number(m.movimentoId),
      data: new Date(m.data).toISOString(),
      tipo,
      tipoLabel,
      quantidade: Number(m.qtdLanca || 0),
      saldoAnterior: m.saldoAnterior !== null ? Number(m.saldoAnterior) : null,
      saldoAtual: m.saldoAtual !== null ? Number(m.saldoAtual) : null,
      documento: m.documento ? m.documento.trim() : null,
      historico: histTxt || tipoLabel,
      depositoNome: formatStoreName(m.lojaId ? Number(m.lojaId) : null, m.lojaNomeRaw, settings),
      lote: m.lote ? m.lote.trim() : null,
    };
  });

  return {
    dataSourceMode: 'sqlserver',
    produto: {
      produtoId: Number(prod.produtoId),
      codigo: (prod.codigo || '').trim(),
      nome: (prod.nome || '').trim(),
      categoria: (prod.categoria || 'Sem categoria').trim(),
      marca: prod.marca ? prod.marca.trim() : null,
      unidade: (prod.unidade || 'UN').trim(),
      ativo: Boolean(prod.ativo),
    },
    resumo: {
      estoqueAtualTotal,
      estoqueMinimoTotal,
      estoqueMaximoTotal,
      custoUnitarioMedio,
      valorTotalEstimado,
      situacaoEstoque: resumoSit,
      situacaoLabel: STOCK_STATUS_LABELS[resumoSit],
    },
    depositos,
    movimentacoesDisponiveis: true,
    movimentacoes,
  };
}

// ============================================================================
// ÁREA 4 — CONTROLE DE VALIDADES (dbo.ProdutoEstoqueLote + dbo.produtoEstoque)
// ============================================================================
export async function queryProductValidityFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  query: ProductValidityListQuery,
  settings: AppSettings,
): Promise<{
  disponivelNoBanco: boolean;
  mensagemIndisponibilidade?: string;
  kpis: {
    produtosVencidos: number;
    vencem7Dias: number;
    vencem15Dias: number;
    vencem30Dias: number;
    vencem60Dias: number;
    valorFinanceiroEmRisco: number;
  };
  fornecedores: ProductSupplierOption[];
  depositos: ProductStockDepositOption[];
  items: ProductValidityLotItem[];
  total: number;
}> {
  // Verifica rapidamente se existem registros de lotes no banco
  const checkRes = await pool.request().query<{ totalLotes: number }>(
    'SELECT COUNT(*) AS totalLotes FROM dbo.ProdutoEstoqueLote WHERE Dt_Validade IS NOT NULL;',
  );
  const totalLotesBanco = Number(checkRes.recordset[0]?.totalLotes || 0);
  if (totalLotesBanco === 0) {
    return {
      disponivelNoBanco: false,
      mensagemIndisponibilidade:
        'A base de dados atual não possui lotes com data de validade cadastrados. Para ativar este controle, é necessário registrar lote, data de validade e saldo por lote nas entradas ou inventários.',
      kpis: {
        produtosVencidos: 0,
        vencem7Dias: 0,
        vencem15Dias: 0,
        vencem30Dias: 0,
        vencem60Dias: 0,
        valorFinanceiroEmRisco: 0,
      },
      fornecedores: [],
      depositos: [],
      items: [],
      total: 0,
    };
  }

  const req = pool.request();
  const baseConds: string[] = ['pel.Dt_Validade IS NOT NULL'];
  if (!query.includeZeroBalance) {
    baseConds.push('ISNULL(pel.Qtd, ISNULL(pel.Qtd_Prd_Lote, 0)) > 0');
  }

  if (query.depositoId === 'comerciais') {
    baseConds.push('pe.lojaID IN (1, 2)');
  } else if (typeof query.depositoId === 'number') {
    req.input('depositoId', sqlLib.Int, query.depositoId);
    baseConds.push('pe.lojaID = @depositoId');
  }

  const outerConds: string[] = ['1 = 1'];
  if (query.search?.trim()) {
    req.input('searchLike', sqlLib.VarChar(120), `%${query.search.trim()}%`);
    outerConds.push('(v.Codigo LIKE @searchLike OR v.Nome LIKE @searchLike)');
  }
  if (query.lote?.trim()) {
    req.input('loteLike', sqlLib.VarChar(60), `%${query.lote.trim()}%`);
    outerConds.push('v.Lote LIKE @loteLike');
  }
  if (query.fornecedorId && query.fornecedorId !== 'todos') {
    req.input('fornecedorId', sqlLib.Int, query.fornecedorId);
    outerConds.push('v.FornecedorId = @fornecedorId');
  }
  if (query.dataInicio) {
    req.input('dataInicio', sqlLib.DateTime, new Date(`${query.dataInicio}T00:00:00`));
    outerConds.push('v.DataValidade >= @dataInicio');
  }
  if (query.dataFim) {
    req.input('dataFim', sqlLib.DateTime, new Date(`${query.dataFim}T23:59:59.997`));
    outerConds.push('v.DataValidade <= @dataFim');
  }
  if (query.situacao && query.situacao !== 'todas') {
    req.input('situacao', sqlLib.VarChar(20), query.situacao);
    outerConds.push('v.SituacaoValidade = @situacao');
  }

  const dir = query.sortDir === 'desc' ? 'DESC' : 'ASC';
  let orderClause = `v.DataValidade ${dir}, v.Nome ASC`;
  switch (query.sortBy) {
    case 'quantidade':
      orderClause = `v.QuantidadeDisponivel ${dir}, v.DataValidade ASC`;
      break;
    case 'valor':
      orderClause = `v.ValorTotalLote ${dir}, v.DataValidade ASC`;
      break;
    case 'nome':
      orderClause = `v.Nome ${dir}, v.DataValidade ASC`;
      break;
    case 'validade':
    default:
      orderClause = `v.DataValidade ${dir}, v.Nome ASC`;
      break;
  }

  const page = Math.max(1, query.page || 1);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  req.input('offset', sqlLib.Int, (page - 1) * pageSize);
  req.input('pageSize', sqlLib.Int, pageSize);

  const cte = `
    WITH LotsBase AS (
      SELECT
        pel.ProdutoEstoqueLoteId AS LoteId,
        pr.produtoID AS ProdutoId,
        pe.produto_gradeID AS ProdutoGradeId,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS Codigo,
        COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS Nome,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS Unidade,
        COALESCE(NULLIF(RTRIM(pel.Lote), ''), 'Sem lote') AS Lote,
        pel.Dt_Fabricacao AS DataFabricacao,
        pel.Dt_Validade AS DataValidade,
        DATEDIFF(DAY, CAST(GETDATE() AS DATE), CAST(pel.Dt_Validade AS DATE)) AS DiasParaVencer,
        CAST(
          CASE
            WHEN pel.Qtd IS NOT NULL THEN pel.Qtd
            ELSE ISNULL(pel.Qtd_Prd_Lote, 0)
          END AS DECIMAL(18, 4)
        ) AS QuantidadeDisponivel,
        CAST(COALESCE(NULLIF(pe.CustoMedio, 0), NULLIF(pe.CustoUltimaCompra, 0)) AS DECIMAL(18, 4)) AS CustoUnitario,
        CAST(
          CASE
            WHEN (CASE WHEN pel.Qtd IS NOT NULL THEN pel.Qtd ELSE ISNULL(pel.Qtd_Prd_Lote, 0) END) > 0
              THEN (CASE WHEN pel.Qtd IS NOT NULL THEN pel.Qtd ELSE ISNULL(pel.Qtd_Prd_Lote, 0) END)
                   * COALESCE(NULLIF(pe.CustoMedio, 0), NULLIF(pe.CustoUltimaCompra, 0), 0)
            ELSE 0
          END AS DECIMAL(18, 2)
        ) AS ValorTotalLote,
        lotForn.FornecedorId AS FornecedorId,
        lotForn.FornecedorNome AS FornecedorNome,
        pe.lojaID AS DepositoId,
        RTRIM(l.ds_loja) AS DepositoNomeRaw
      FROM dbo.ProdutoEstoqueLote pel
      INNER JOIN dbo.produtoEstoque pe ON pe.produtoEstoqueId = pel.ProdutoEstoqueId
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = pe.produto_gradeID
      INNER JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      LEFT JOIN dbo.loja l ON l.lojaID = pe.lojaID
      OUTER APPLY (
        SELECT TOP 1
          nc.fornecedorID AS FornecedorId,
          COALESCE(NULLIF(RTRIM(f.fantasia), ''), NULLIF(RTRIM(f.razao_social), '')) AS FornecedorNome
        FROM dbo.NotaCompraProduto ncp
        INNER JOIN dbo.NotaCompra nc ON nc.NotaCompraId = ncp.NotaCompraId
        INNER JOIN dbo.fornecedor f ON f.fornecedorID = nc.fornecedorID
        LEFT JOIN dbo.NotaCompraProdutoLote ncpl ON ncpl.NotaCompraProdutoId = ncp.notaCompraProdutoId
        WHERE nc.dt_cancela IS NULL
          AND ncp.produto_gradeID = pe.produto_gradeID
          AND NULLIF(RTRIM(ISNULL(pel.Lote, '')), '') IS NOT NULL
          AND (
            RTRIM(ISNULL(ncpl.Lote, '')) = RTRIM(ISNULL(pel.Lote, ''))
            OR RTRIM(ISNULL(ncp.Lote, '')) = RTRIM(ISNULL(pel.Lote, ''))
          )
        ORDER BY COALESCE(nc.DataEntrada, nc.DataEmi) DESC, ncp.notaCompraProdutoId DESC
      ) lotForn
      WHERE ${baseConds.join(' AND ')}
    ),
    ClassifiedLots AS (
      SELECT
        lb.*,
        CASE
          WHEN lb.DiasParaVencer < 0 THEN 'vencido'
          WHEN lb.DiasParaVencer <= 7 THEN 'ate_7'
          WHEN lb.DiasParaVencer <= 15 THEN 'de_8_a_15'
          WHEN lb.DiasParaVencer <= 30 THEN 'de_16_a_30'
          WHEN lb.DiasParaVencer <= 60 THEN 'de_31_a_60'
          ELSE 'acima_60'
        END AS SituacaoValidade
      FROM LotsBase lb
    )
  `;

  const sqlText = `
    ${cte}
    SELECT
      SUM(CASE WHEN v.DiasParaVencer < 0 THEN 1 ELSE 0 END) AS produtosVencidos,
      SUM(CASE WHEN v.DiasParaVencer >= 0 AND v.DiasParaVencer <= 7 THEN 1 ELSE 0 END) AS vencem7Dias,
      SUM(CASE WHEN v.DiasParaVencer >= 0 AND v.DiasParaVencer <= 15 THEN 1 ELSE 0 END) AS vencem15Dias,
      SUM(CASE WHEN v.DiasParaVencer >= 0 AND v.DiasParaVencer <= 30 THEN 1 ELSE 0 END) AS vencem30Dias,
      SUM(CASE WHEN v.DiasParaVencer >= 0 AND v.DiasParaVencer <= 60 THEN 1 ELSE 0 END) AS vencem60Dias,
      CAST(ISNULL(SUM(CASE WHEN v.DiasParaVencer <= 30 THEN v.ValorTotalLote ELSE 0 END), 0) AS DECIMAL(18, 2)) AS valorFinanceiroEmRisco
    FROM ClassifiedLots v
    WHERE ${outerConds.join(' AND ')};

    ${cte}
    SELECT DISTINCT
      v.FornecedorId AS fornecedorId,
      v.FornecedorNome AS nome
    FROM ClassifiedLots v
    WHERE v.FornecedorId IS NOT NULL AND v.FornecedorNome IS NOT NULL
    ORDER BY v.FornecedorNome ASC;

    SELECT DISTINCT
      l.lojaID AS depositoId,
      RTRIM(l.ds_loja) AS nomeRaw
    FROM dbo.loja l
    WHERE EXISTS (
      SELECT 1
      FROM dbo.ProdutoEstoqueLote pel
      INNER JOIN dbo.produtoEstoque pe ON pe.produtoEstoqueId = pel.ProdutoEstoqueId
      WHERE pe.lojaID = l.lojaID AND pel.Dt_Validade IS NOT NULL
    )
    ORDER BY l.lojaID ASC;

    ${cte}
    SELECT
      v.*,
      COUNT(*) OVER () AS totalRows
    FROM ClassifiedLots v
    WHERE ${outerConds.join(' AND ')}
    ORDER BY ${orderClause}
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `;

  const res = await req.query<Record<string, unknown>>(sqlText);
  const sets = (res.recordsets || []) as Array<Array<Record<string, unknown>>>;
  const kpiRow = sets[0]?.[0] || {};
  const fornecedores: ProductSupplierOption[] = (sets[1] || []).map((r) => ({
    fornecedorId: Number(r.fornecedorId),
    nome: String(r.nome || '').trim(),
  }));
  const depositos: ProductStockDepositOption[] = (sets[2] || []).map((r) => {
    const id = Number(r.depositoId);
    return {
      depositoId: id,
      nome: formatStoreName(id, r.nomeRaw ? String(r.nomeRaw) : null, settings),
      comercial: id === 1 || id === 2,
    };
  });

  const rows = sets[3] || [];
  const total = rows.length > 0 ? Number(rows[0].totalRows || 0) : 0;

  const items: ProductValidityLotItem[] = rows.map((r) => {
    const sit = (r.SituacaoValidade as ExpirationStatusCategory) || classifyValidity(null);
    const depId = Number(r.DepositoId);
    return {
      loteId: Number(r.LoteId),
      produtoId: Number(r.ProdutoId),
      produtoGradeId: r.ProdutoGradeId !== null && r.ProdutoGradeId !== undefined ? Number(r.ProdutoGradeId) : null,
      codigo: String(r.Codigo || '').trim(),
      nome: String(r.Nome || '').trim(),
      unidade: String(r.Unidade || 'UN').trim(),
      lote: String(r.Lote || 'Sem lote').trim(),
      dataFabricacao: r.DataFabricacao ? new Date(r.DataFabricacao as string | Date).toISOString() : null,
      dataValidade: r.DataValidade ? new Date(r.DataValidade as string | Date).toISOString() : null,
      diasParaVencer: r.DiasParaVencer !== null && r.DiasParaVencer !== undefined ? Number(r.DiasParaVencer) : null,
      quantidadeDisponivel: Number(r.QuantidadeDisponivel || 0),
      custoUnitario: r.CustoUnitario !== null && r.CustoUnitario !== undefined ? Number(r.CustoUnitario) : null,
      valorTotalLote: Number(r.ValorTotalLote || 0),
      fornecedorId: r.FornecedorId !== null && r.FornecedorId !== undefined ? Number(r.FornecedorId) : null,
      fornecedorNome: r.FornecedorNome ? String(r.FornecedorNome).trim() : null,
      depositoId: depId,
      depositoNome: formatStoreName(depId, r.DepositoNomeRaw ? String(r.DepositoNomeRaw) : null, settings),
      situacaoValidade: sit,
      situacaoLabel: VALIDITY_STATUS_LABELS[sit],
    };
  });

  return {
    disponivelNoBanco: true,
    kpis: {
      produtosVencidos: Number(kpiRow.produtosVencidos || 0),
      vencem7Dias: Number(kpiRow.vencem7Dias || 0),
      vencem15Dias: Number(kpiRow.vencem15Dias || 0),
      vencem30Dias: Number(kpiRow.vencem30Dias || 0),
      vencem60Dias: Number(kpiRow.vencem60Dias || 0),
      valorFinanceiroEmRisco: Number(kpiRow.valorFinanceiroEmRisco || 0),
    },
    fornecedores,
    depositos,
    items,
    total,
  };
}

export async function queryProductValidityDetailFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  produtoId: number,
  settings: AppSettings,
): Promise<ProductValidityDetailResponse | null> {
  const prodReq = pool.request().input('produtoId', sqlLib.Int, produtoId);
  const lotReq = pool.request().input('produtoId', sqlLib.Int, produtoId);
  const checkReq = pool.request();

  const [prodRes, lotRes, checkRes] = await Promise.all([
    prodReq.query<{
      produtoId: number;
      codigo: string;
      nome: string;
      categoria: string;
      marca: string | null;
      unidade: string;
    }>(`
      SELECT TOP 1
        pr.produtoID AS produtoId,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), CAST(pr.produtoID AS VARCHAR(20))) AS codigo,
        COALESCE(NULLIF(RTRIM(pr.ds_completa), ''), NULLIF(RTRIM(pr.ds_resumida), ''), 'Produto sem descrição') AS nome,
        COALESCE(NULLIF(RTRIM(g.ds_grupo), ''), NULLIF(RTRIM(fam.ds_familia), ''), 'Sem categoria') AS categoria,
        NULLIF(RTRIM(mc.ds_marca), '') AS marca,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS unidade
      FROM dbo.Produto pr
      LEFT JOIN dbo.Grupo g ON g.GrupoID = pr.GrupoID
      LEFT JOIN dbo.familia fam ON fam.familiaID = pr.familiaID
      LEFT JOIN dbo.Marca mc ON mc.MarcaID = pr.MarcaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      WHERE pr.produtoID = @produtoId;
    `),
    lotReq.query<{
      loteId: number;
      produtoGradeId: number | null;
      lote: string;
      dataFabricacao: Date | null;
      dataValidade: Date | null;
      diasParaVencer: number | null;
      quantidadeDisponivel: number;
      custoUnitario: number | null;
      valorTotalLote: number;
      fornecedorId: number | null;
      fornecedorNome: string | null;
      depositoId: number;
      depositoNomeRaw: string | null;
    }>(`
      SELECT
        pel.ProdutoEstoqueLoteId AS loteId,
        pe.produto_gradeID AS produtoGradeId,
        COALESCE(NULLIF(RTRIM(pel.Lote), ''), 'Sem lote') AS lote,
        pel.Dt_Fabricacao AS dataFabricacao,
        pel.Dt_Validade AS dataValidade,
        CASE
          WHEN pel.Dt_Validade IS NULL THEN NULL
          ELSE DATEDIFF(DAY, CAST(GETDATE() AS DATE), CAST(pel.Dt_Validade AS DATE))
        END AS diasParaVencer,
        CAST(
          CASE
            WHEN pel.Qtd IS NOT NULL THEN pel.Qtd
            ELSE ISNULL(pel.Qtd_Prd_Lote, 0)
          END AS DECIMAL(18, 4)
        ) AS quantidadeDisponivel,
        CAST(COALESCE(NULLIF(pe.CustoMedio, 0), NULLIF(pe.CustoUltimaCompra, 0)) AS DECIMAL(18, 4)) AS custoUnitario,
        CAST(
          CASE
            WHEN (CASE WHEN pel.Qtd IS NOT NULL THEN pel.Qtd ELSE ISNULL(pel.Qtd_Prd_Lote, 0) END) > 0
              THEN (CASE WHEN pel.Qtd IS NOT NULL THEN pel.Qtd ELSE ISNULL(pel.Qtd_Prd_Lote, 0) END)
                   * COALESCE(NULLIF(pe.CustoMedio, 0), NULLIF(pe.CustoUltimaCompra, 0), 0)
            ELSE 0
          END AS DECIMAL(18, 2)
        ) AS valorTotalLote,
        lotForn.FornecedorId AS fornecedorId,
        lotForn.FornecedorNome AS fornecedorNome,
        pe.lojaID AS depositoId,
        RTRIM(l.ds_loja) AS depositoNomeRaw
      FROM dbo.ProdutoEstoqueLote pel
      INNER JOIN dbo.produtoEstoque pe ON pe.produtoEstoqueId = pel.ProdutoEstoqueId
      INNER JOIN dbo.produto_grade pg ON pg.produto_gradeID = pe.produto_gradeID
      LEFT JOIN dbo.loja l ON l.lojaID = pe.lojaID
      OUTER APPLY (
        SELECT TOP 1
          nc.fornecedorID AS FornecedorId,
          COALESCE(NULLIF(RTRIM(f.fantasia), ''), NULLIF(RTRIM(f.razao_social), '')) AS FornecedorNome
        FROM dbo.NotaCompraProduto ncp
        INNER JOIN dbo.NotaCompra nc ON nc.NotaCompraId = ncp.NotaCompraId
        INNER JOIN dbo.fornecedor f ON f.fornecedorID = nc.fornecedorID
        LEFT JOIN dbo.NotaCompraProdutoLote ncpl ON ncpl.NotaCompraProdutoId = ncp.notaCompraProdutoId
        WHERE nc.dt_cancela IS NULL
          AND ncp.produto_gradeID = pe.produto_gradeID
          AND NULLIF(RTRIM(ISNULL(pel.Lote, '')), '') IS NOT NULL
          AND (
            RTRIM(ISNULL(ncpl.Lote, '')) = RTRIM(ISNULL(pel.Lote, ''))
            OR RTRIM(ISNULL(ncp.Lote, '')) = RTRIM(ISNULL(pel.Lote, ''))
          )
        ORDER BY COALESCE(nc.DataEntrada, nc.DataEmi) DESC, ncp.notaCompraProdutoId DESC
      ) lotForn
      WHERE pg.produtoID = @produtoId
      ORDER BY CASE WHEN pel.Dt_Validade IS NULL THEN 1 ELSE 0 END ASC, pel.Dt_Validade ASC, pel.ProdutoEstoqueLoteId DESC;
    `),
    checkReq.query<{ totalLotes: number }>(
      'SELECT COUNT(*) AS totalLotes FROM dbo.ProdutoEstoqueLote WHERE Dt_Validade IS NOT NULL;',
    ),
  ]);

  const prod = prodRes.recordset[0];
  if (!prod) return null;
  const disponivelNoBanco = Number(checkRes.recordset[0]?.totalLotes || 0) > 0;

  const lotes: ProductValidityLotItem[] = lotRes.recordset.map((r) => {
    const days = r.diasParaVencer !== null ? Number(r.diasParaVencer) : null;
    const sit = classifyValidity(days);
    const depId = Number(r.depositoId);
    return {
      loteId: Number(r.loteId),
      produtoId: Number(prod.produtoId),
      produtoGradeId: r.produtoGradeId !== null ? Number(r.produtoGradeId) : null,
      codigo: (prod.codigo || '').trim(),
      nome: (prod.nome || '').trim(),
      unidade: (prod.unidade || 'UN').trim(),
      lote: (r.lote || 'Sem lote').trim(),
      dataFabricacao: r.dataFabricacao ? new Date(r.dataFabricacao).toISOString() : null,
      dataValidade: r.dataValidade ? new Date(r.dataValidade).toISOString() : null,
      diasParaVencer: days,
      quantidadeDisponivel: Number(r.quantidadeDisponivel || 0),
      custoUnitario: r.custoUnitario !== null ? Number(r.custoUnitario) : null,
      valorTotalLote: Number(r.valorTotalLote || 0),
      fornecedorId: r.fornecedorId !== null ? Number(r.fornecedorId) : null,
      fornecedorNome: r.fornecedorNome ? r.fornecedorNome.trim() : null,
      depositoId: depId,
      depositoNome: formatStoreName(depId, r.depositoNomeRaw, settings),
      situacaoValidade: sit,
      situacaoLabel: VALIDITY_STATUS_LABELS[sit],
    };
  });

  const activeLots = lotes.filter((l) => l.quantidadeDisponivel > 0);
  const quantidadeTotalLotes = Number(activeLots.reduce((acc, l) => acc + l.quantidadeDisponivel, 0).toFixed(4));
  const valorTotalLotes = Number(activeLots.reduce((acc, l) => acc + l.valorTotalLote, 0).toFixed(2));
  const lotesVencidos = activeLots.filter((l) => l.situacaoValidade === 'vencido').length;
  const lotesProximosVencimento = activeLots.filter(
    (l) =>
      l.situacaoValidade === 'ate_7' ||
      l.situacaoValidade === 'de_8_a_15' ||
      l.situacaoValidade === 'de_16_a_30',
  ).length;

  return {
    dataSourceMode: 'sqlserver',
    disponivelNoBanco,
    produto: {
      produtoId: Number(prod.produtoId),
      codigo: (prod.codigo || '').trim(),
      nome: (prod.nome || '').trim(),
      categoria: (prod.categoria || 'Sem categoria').trim(),
      marca: prod.marca ? prod.marca.trim() : null,
      unidade: (prod.unidade || 'UN').trim(),
    },
    resumo: {
      totalLotes: lotes.length,
      quantidadeTotalLotes,
      valorTotalLotes,
      lotesVencidos,
      lotesProximosVencimento,
    },
    lotes,
  };
}
