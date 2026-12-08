import type sql from 'mssql';
import type {
  AppSettings,
  OrderFilters,
  OrigemPedido,
  PedidoDetalhe,
  PedidoItem,
  PedidoPagamento,
  PedidoResumo,
  SituacaoCategoria,
  StatusCatalogoItem,
  StoreConfig,
} from '../../../src/types/erp.ts';
import { classifyStatusRow, resolveOrderSituacao, SITUACAO_LABELS } from '../statusClassifier.ts';

interface RawHeaderRow {
  OrigemRegistro: OrigemPedido;
  LojaID: number;
  PedidoOrigemID: number;
  PreVendaNotaID: number | null;
  NotaVendaId: number | null;
  NotaFiscalIdEfetiva: number | null;
  NumeroPedido: string | null;
  SerieVenda: string | null;
  DavNumero: string | null;
  DataPedido: Date;
  DtAlteracao: Date | null;
  DtCancelamento: Date | null;
  MotivoCancelamento: string | null;
  DevolucaoFlag: number;
  StatusId: number;
  CodigoStatus: string | null;
  DescricaoStatus: string | null;
  ClienteId: number | null;
  ClienteCodigo: string | null;
  ClienteNome: string | null;
  ClienteCpfCnpj: string | null;
  VendedorId: number | null;
  VendedorNome: string | null;
  QuantidadeItens: number;
  ValorProdutos: number;
  ValorDesconto: number;
  ValorAcrescimo: number;
  ValorFrete: number;
  ValorTotal: number;
  EhMarketplace: number;
  MarketplaceOrderId: string | null;
  MarketplaceOrigem: string | null;
  TransportadoraNome: string | null;
  NfNumero: string | null;
  NfSerie: string | null;
  NfDtCancelamento: Date | null;
  SituacaoSefazDescricao: string | null;
}

const CTE_HYBRID_BASE = `
WITH HybridOrders AS (
    SELECT
        CAST('PRE_VENDA' AS VARCHAR(20)) AS OrigemRegistro,
        p.lojaID AS LojaID,
        p.PreVendaNotaID AS PedidoOrigemID,
        p.PreVendaNotaID AS PreVendaNotaID,
        p.NotaVendaId AS NotaVendaId,
        COALESCE(nv.NotaFiscalId, p.NotaFiscalId) AS NotaFiscalIdEfetiva,
        RTRIM(p.Numero) AS NumeroPedido,
        RTRIM(nv.Serie) AS SerieVenda,
        RTRIM(COALESCE(p.dav_numero, nv.dav_numero)) AS DavNumero,
        p.Data AS DataPedido,
        p.Dt_Alteracao AS DtAlteracao,
        COALESCE(p.dt_cancela, nv.dt_cancela) AS DtCancelamento,
        COALESCE(p.mt_cancela, nv.mt_cancela) AS MotivoCancelamento,
        CAST(ISNULL(p.DEVOLUCAO, 0) AS INT) AS DevolucaoFlag,
        p.StatusId AS StatusId,
        RTRIM(st.cd_status) AS CodigoStatus,
        RTRIM(st.ds_status) AS DescricaoStatus,
        p.clienteId AS ClienteId,
        RTRIM(c.cd_cliente) AS ClienteCodigo,
        COALESCE(NULLIF(RTRIM(c.Nome), ''), NULLIF(RTRIM(p.clientebalcao), ''), 'Consumidor não identificado') AS ClienteNome,
        COALESCE(NULLIF(RTRIM(c.CNPJ_CPF), ''), NULLIF(RTRIM(p.cpf_cnpj), '')) AS ClienteCpfCnpj,
        p.vendedorID AS VendedorId,
        RTRIM(v.ds_nome) AS VendedorNome,
        ISNULL(qi.QtdItens, 0) AS QuantidadeItens,
        CAST(ISNULL(p.ValorProduto, 0) AS DECIMAL(14, 2)) AS ValorProdutos,
        CAST(ISNULL(p.ValorDesconto, 0) AS DECIMAL(14, 2)) AS ValorDesconto,
        CAST(ISNULL(p.ValorAcrescimo, 0) AS DECIMAL(14, 2)) AS ValorAcrescimo,
        CAST(ISNULL(p.vl_Frete, 0) AS DECIMAL(14, 2)) AS ValorFrete,
        CAST(ISNULL(p.ValorVenda, 0) AS DECIMAL(14, 2)) AS ValorTotal,
        CAST(CASE WHEN d.DetalheSiteID IS NOT NULL THEN 1 ELSE 0 END AS INT) AS EhMarketplace,
        d.id_Order AS MarketplaceOrderId,
        COALESCE(NULLIF(d.OrigemPedido, ''), NULLIF(d.EmpresaEcommerce, '')) AS MarketplaceOrigem,
        COALESCE(NULLIF(RTRIM(tr.razao_social), ''), NULLIF(RTRIM(nf.tr_nome), ''), NULLIF(d.DeliveryCompany, '')) AS TransportadoraNome,
        RTRIM(nf.Numero) AS NfNumero,
        RTRIM(nf.Serie) AS NfSerie,
        nf.dt_cancela AS NfDtCancelamento,
        ss.Descricao AS SituacaoSefazDescricao
    FROM dbo.PreVendaNota p
    LEFT JOIN dbo.NotaVenda nv ON nv.NotaVendaId = p.NotaVendaId
    OUTER APPLY (
        SELECT TOP 1 ds.*
        FROM dbo.DetalheSite ds
        WHERE ds.PreVendaNotaID = p.PreVendaNotaID
        ORDER BY ds.DetalheSiteID DESC
    ) d
    OUTER APPLY (
        SELECT COUNT(*) AS QtdItens
        FROM dbo.PreVendaProd pp
        WHERE pp.PreVendaNotaID = p.PreVendaNotaID
    ) qi
    LEFT JOIN dbo.status st ON st.Statusid = p.StatusId
    LEFT JOIN dbo.cliente c ON c.clienteId = p.clienteId
    LEFT JOIN dbo.vendedor v ON v.vendedorID = p.vendedorID
    LEFT JOIN dbo.NotaFiscal nf ON nf.NotaFiscalId = COALESCE(nv.NotaFiscalId, p.NotaFiscalId)
    LEFT JOIN dbo.SituacaoSefaz ss ON ss.SituacaoSefazId = nf.SituacaoSefazId
    LEFT JOIN dbo.fornecedor tr ON tr.fornecedorID = d.TransportadoraId
    WHERE p.lojaID = 1

    UNION ALL

    SELECT
        CAST('NOTA_VENDA' AS VARCHAR(20)) AS OrigemRegistro,
        nv.lojaID AS LojaID,
        nv.NotaVendaId AS PedidoOrigemID,
        CAST(NULL AS INT) AS PreVendaNotaID,
        nv.NotaVendaId AS NotaVendaId,
        nv.NotaFiscalId AS NotaFiscalIdEfetiva,
        RTRIM(nv.Numero) AS NumeroPedido,
        RTRIM(nv.Serie) AS SerieVenda,
        RTRIM(nv.dav_numero) AS DavNumero,
        nv.Data AS DataPedido,
        CAST(NULL AS DATETIME) AS DtAlteracao,
        nv.dt_cancela AS DtCancelamento,
        nv.mt_cancela AS MotivoCancelamento,
        CAST(CASE WHEN nv.Statusid = 6 THEN 1 ELSE 0 END AS INT) AS DevolucaoFlag,
        nv.Statusid AS StatusId,
        RTRIM(st.cd_status) AS CodigoStatus,
        RTRIM(st.ds_status) AS DescricaoStatus,
        nv.clienteId AS ClienteId,
        RTRIM(c.cd_cliente) AS ClienteCodigo,
        COALESCE(NULLIF(RTRIM(c.Nome), ''), NULLIF(RTRIM(nv.clientebalcao), ''), 'Consumidor não identificado') AS ClienteNome,
        COALESCE(NULLIF(RTRIM(c.CNPJ_CPF), ''), NULLIF(RTRIM(nv.cpf_cnpj), '')) AS ClienteCpfCnpj,
        nv.vendedorID AS VendedorId,
        RTRIM(v.ds_nome) AS VendedorNome,
        ISNULL(qi.QtdItens, 0) AS QuantidadeItens,
        CAST(ISNULL(nv.vl_produtos, 0) AS DECIMAL(14, 2)) AS ValorProdutos,
        CAST(ISNULL(nv.vl_desconto, 0) AS DECIMAL(14, 2)) AS ValorDesconto,
        CAST(ISNULL(nv.vl_acrescimo, 0) AS DECIMAL(14, 2)) AS ValorAcrescimo,
        CAST(ISNULL(nv.vl_frete, 0) AS DECIMAL(14, 2)) AS ValorFrete,
        CAST(ISNULL(nv.vl_nota, 0) AS DECIMAL(14, 2)) AS ValorTotal,
        CAST(0 AS INT) AS EhMarketplace,
        CAST(NULL AS NVARCHAR(100)) AS MarketplaceOrderId,
        CAST(NULL AS VARCHAR(100)) AS MarketplaceOrigem,
        NULLIF(RTRIM(nf.tr_nome), '') AS TransportadoraNome,
        RTRIM(nf.Numero) AS NfNumero,
        RTRIM(nf.Serie) AS NfSerie,
        nf.dt_cancela AS NfDtCancelamento,
        ss.Descricao AS SituacaoSefazDescricao
    FROM dbo.NotaVenda nv
    OUTER APPLY (
        SELECT COUNT(*) AS QtdItens
        FROM dbo.NotaVendaProd nvp
        WHERE nvp.NotaVendaId = nv.NotaVendaId
    ) qi
    LEFT JOIN dbo.status st ON st.Statusid = nv.Statusid
    LEFT JOIN dbo.cliente c ON c.clienteId = nv.clienteId
    LEFT JOIN dbo.vendedor v ON v.vendedorID = nv.vendedorID
    LEFT JOIN dbo.NotaFiscal nf ON nf.NotaFiscalId = nv.NotaFiscalId
    LEFT JOIN dbo.SituacaoSefaz ss ON ss.SituacaoSefazId = nf.SituacaoSefazId
    WHERE nv.lojaID = 2
      AND NOT EXISTS (
          SELECT 1
          FROM dbo.PreVendaNota p
          WHERE p.NotaVendaId = nv.NotaVendaId
      )
)
`;

function bindFilterInputs(
  request: sql.Request,
  filters: OrderFilters,
  sqlLib: typeof sql,
  statusCatalog: StatusCatalogoItem[],
): string {
  const conditions: string[] = ['1 = 1'];

  if (filters.dataInicio) {
    conditions.push('h.DataPedido >= @dataInicio');
    request.input('dataInicio', sqlLib.DateTime, new Date(`${filters.dataInicio}T00:00:00`));
  }

  if (filters.dataFim) {
    conditions.push('h.DataPedido <= @dataFim');
    request.input('dataFim', sqlLib.DateTime, new Date(`${filters.dataFim}T23:59:59.997`));
  }

  if (filters.lojaId && filters.lojaId !== 'todas') {
    conditions.push('h.LojaID = @lojaId');
    request.input('lojaId', sqlLib.Int, filters.lojaId);
  }

  if (filters.origem && filters.origem !== 'todas') {
    conditions.push('h.OrigemRegistro = @origem');
    request.input('origem', sqlLib.VarChar(20), filters.origem);
  }

  if (filters.clienteBusca?.trim()) {
    const raw = filters.clienteBusca.trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 3) {
      conditions.push(
        '(h.ClienteNome LIKE @clienteLike OR REPLACE(REPLACE(REPLACE(ISNULL(h.ClienteCpfCnpj, \'\'), \'.\', \'\'), \'-\', \'\'), \'/\', \'\') LIKE @clienteDigits)',
      );
      request.input('clienteLike', sqlLib.VarChar(120), `%${raw}%`);
      request.input('clienteDigits', sqlLib.VarChar(30), `%${digits}%`);
    } else {
      conditions.push('(h.ClienteNome LIKE @clienteLike OR h.ClienteCodigo LIKE @clienteLike)');
      request.input('clienteLike', sqlLib.VarChar(120), `%${raw}%`);
    }
  }

  if (filters.clienteCodigo?.trim()) {
    conditions.push('h.ClienteCodigo LIKE @clienteCodigo');
    request.input('clienteCodigo', sqlLib.VarChar(40), `%${filters.clienteCodigo.trim()}%`);
  }

  if (filters.pedidoNumero?.trim()) {
    conditions.push('(h.NumeroPedido LIKE @pedidoNumero OR h.DavNumero LIKE @pedidoNumero OR h.MarketplaceOrderId LIKE @pedidoNumero)');
    request.input('pedidoNumero', sqlLib.VarChar(60), `%${filters.pedidoNumero.trim()}%`);
  }

  if (filters.pedidoId?.trim()) {
    const rawId = filters.pedidoId.trim();
    const numId = Number(rawId);
    if (Number.isInteger(numId) && numId > 0) {
      conditions.push('(h.PedidoOrigemID = @pedidoNumId OR h.NotaVendaId = @pedidoNumId OR h.PreVendaNotaID = @pedidoNumId)');
      request.input('pedidoNumId', sqlLib.Int, numId);
    } else {
      conditions.push("CONCAT(h.LojaID, '-', h.OrigemRegistro, '-', h.PedidoOrigemID) LIKE @pedidoIdLike");
      request.input('pedidoIdLike', sqlLib.VarChar(80), `%${rawId}%`);
    }
  }

  if (filters.statusId && filters.statusId !== 'todos') {
    conditions.push('h.StatusId = @statusId');
    request.input('statusId', sqlLib.Int, filters.statusId);
  }

  if (filters.situacao && filters.situacao !== 'todas') {
    const idsForCat = (cat: SituacaoCategoria) =>
      statusCatalog.filter((s) => s.categoria === cat).map((s) => s.statusId);

    const cancelIds = idsForCat('cancelado');
    const devolIds = idsForCat('devolvido');
    const confIds = idsForCat('confirmado');
    const fatIds = idsForCat('faturado');
    const agConfIds = idsForCat('aguardando_confirmacao');
    const agPagIds = idsForCat('aguardando_pagamento');
    const outIds = idsForCat('outros');

    const inList = (ids: number[]) => (ids.length ? ids.join(',') : '-999999');

    switch (filters.situacao) {
      case 'cancelado':
        conditions.push(`(h.DtCancelamento IS NOT NULL OR h.StatusId IN (${inList(cancelIds)}))`);
        break;
      case 'devolvido':
        conditions.push(
          `(h.DtCancelamento IS NULL AND (h.DevolucaoFlag = 1 OR h.StatusId IN (${inList(devolIds)})))`,
        );
        break;
      case 'faturado':
        conditions.push(
          `(h.DtCancelamento IS NULL AND h.DevolucaoFlag = 0 AND h.StatusId NOT IN (${inList([...cancelIds, ...devolIds])}) AND (h.StatusId IN (${inList(fatIds)}) OR (h.NotaFiscalIdEfetiva IS NOT NULL AND h.NfDtCancelamento IS NULL AND h.StatusId IN (${inList(confIds)}))))`,
        );
        break;
      case 'confirmado':
        conditions.push(
          `(h.DtCancelamento IS NULL AND h.DevolucaoFlag = 0 AND h.StatusId IN (${inList(confIds)}) AND (h.NotaFiscalIdEfetiva IS NULL OR h.NfDtCancelamento IS NOT NULL))`,
        );
        break;
      case 'aguardando_confirmacao':
        conditions.push(`(h.DtCancelamento IS NULL AND h.DevolucaoFlag = 0 AND h.StatusId IN (${inList(agConfIds)}))`);
        break;
      case 'aguardando_pagamento':
        conditions.push(`(h.DtCancelamento IS NULL AND h.DevolucaoFlag = 0 AND h.StatusId IN (${inList(agPagIds)}))`);
        break;
      case 'outros':
        conditions.push(`(h.DtCancelamento IS NULL AND h.DevolucaoFlag = 0 AND h.StatusId IN (${inList(outIds)}))`);
        break;
    }
  }

  if (filters.vendedorId && filters.vendedorId !== 'todos') {
    conditions.push('h.VendedorId = @vendedorId');
    request.input('vendedorId', sqlLib.Int, filters.vendedorId);
  }

  if (filters.marketplace === 'sim') {
    conditions.push('h.EhMarketplace = 1');
  } else if (filters.marketplace === 'nao') {
    conditions.push('h.EhMarketplace = 0');
  }

  if (filters.transportadoraBusca?.trim()) {
    conditions.push('h.TransportadoraNome LIKE @transportadoraLike');
    request.input('transportadoraLike', sqlLib.VarChar(120), `%${filters.transportadoraBusca.trim()}%`);
  }

  if (filters.comNotaFiscal === 'sim') {
    conditions.push('h.NotaFiscalIdEfetiva IS NOT NULL');
  } else if (filters.comNotaFiscal === 'nao') {
    conditions.push('h.NotaFiscalIdEfetiva IS NULL');
  }

  if (filters.comVendaEfetivada === 'sim') {
    conditions.push('h.NotaVendaId IS NOT NULL');
  } else if (filters.comVendaEfetivada === 'nao') {
    conditions.push('h.NotaVendaId IS NULL');
  }

  if (filters.produtoBusca?.trim()) {
    request.input('produtoLike', sqlLib.VarChar(120), `%${filters.produtoBusca.trim()}%`);
    conditions.push(`(
      (h.OrigemRegistro = 'PRE_VENDA' AND EXISTS (
        SELECT 1 FROM dbo.PreVendaProd pp
        LEFT JOIN dbo.produto_grade pg ON pg.produto_gradeID = pp.produto_gradeID
        LEFT JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
        WHERE pp.PreVendaNotaID = h.PedidoOrigemID
          AND (RTRIM(pp.codigo) LIKE @produtoLike OR RTRIM(pr.cd_ref) LIKE @produtoLike OR RTRIM(pr.ds_completa) LIKE @produtoLike)
      ))
      OR
      (h.OrigemRegistro = 'NOTA_VENDA' AND EXISTS (
        SELECT 1 FROM dbo.NotaVendaProd nvp
        LEFT JOIN dbo.produto_grade pg ON pg.produto_gradeID = nvp.produto_gradeID
        LEFT JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
        WHERE nvp.NotaVendaId = h.PedidoOrigemID
          AND (RTRIM(nvp.codigo) LIKE @produtoLike OR RTRIM(pr.cd_ref) LIKE @produtoLike OR RTRIM(pr.ds_completa) LIKE @produtoLike)
      ))
    )`);
  }

  if (filters.eanBusca?.trim()) {
    request.input('eanLike', sqlLib.VarChar(60), `%${filters.eanBusca.trim()}%`);
    conditions.push(`(
      (h.OrigemRegistro = 'PRE_VENDA' AND EXISTS (
        SELECT 1 FROM dbo.PreVendaProd pp
        LEFT JOIN dbo.ProdutoEan pe ON pe.produto_gradeID = pp.produto_gradeID
        WHERE pp.PreVendaNotaID = h.PedidoOrigemID
          AND RTRIM(pe.EAN) LIKE @eanLike
      ))
      OR
      (h.OrigemRegistro = 'NOTA_VENDA' AND EXISTS (
        SELECT 1 FROM dbo.NotaVendaProd nvp
        LEFT JOIN dbo.ProdutoEan pe ON pe.produto_gradeID = nvp.produto_gradeID
        WHERE nvp.NotaVendaId = h.PedidoOrigemID
          AND (RTRIM(nvp.codigo) LIKE @eanLike OR RTRIM(pe.EAN) LIKE @eanLike)
      ))
    )`);
  }

  return conditions.join(' AND ');
}

function mapRawRowToResumo(row: RawHeaderRow, settings: AppSettings): PedidoResumo {
  const storeMeta = settings.stores.find((s) => s.lojaId === row.LojaID);
  const lojaNome = storeMeta?.nomeExibicao || (row.LojaID === 1 ? 'ALTERNATIVA' : row.LojaID === 2 ? 'OPD' : `Loja ${row.LojaID}`);
  const dtCanc = row.DtCancelamento ? new Date(row.DtCancelamento).toISOString() : null;
  const nfCancelada = Boolean(row.NfDtCancelamento);

  const situacaoRes = resolveOrderSituacao({
    origem: row.OrigemRegistro,
    statusId: row.StatusId,
    cdStatus: row.CodigoStatus || '',
    dtCancelamento: dtCanc,
    devolucaoFlag: row.DevolucaoFlag === 1,
    notaFiscalId: row.NotaFiscalIdEfetiva,
    nfCancelada,
    overrides: settings.statusOverrides,
  });

  let situacaoFiscal = 'Sem NF';
  if (row.NotaFiscalIdEfetiva) {
    if (nfCancelada) {
      situacaoFiscal = 'NF Cancelada';
    } else if (row.SituacaoSefazDescricao) {
      situacaoFiscal = row.SituacaoSefazDescricao.trim();
    } else {
      situacaoFiscal = `NF ${row.NfNumero || row.NotaFiscalIdEfetiva}`;
    }
  }

  return {
    idLogico: `${row.LojaID}-${row.OrigemRegistro}-${row.PedidoOrigemID}`,
    origem: row.OrigemRegistro,
    pedidoOrigemId: row.PedidoOrigemID,
    preVendaNotaId: row.PreVendaNotaID,
    notaVendaId: row.NotaVendaId,
    notaFiscalId: row.NotaFiscalIdEfetiva,
    lojaId: row.LojaID,
    lojaNome,
    numeroPedido: (row.NumeroPedido || String(row.PedidoOrigemID)).trim(),
    serieVenda: row.SerieVenda ? row.SerieVenda.trim() : null,
    davNumero: row.DavNumero ? row.DavNumero.trim() : null,
    data: new Date(row.DataPedido).toISOString(),
    dtAlteracao: row.DtAlteracao ? new Date(row.DtAlteracao).toISOString() : null,
    dtCancelamento: dtCanc,
    cancelado: situacaoRes.cancelado,
    motivoCancelamento: row.MotivoCancelamento ? row.MotivoCancelamento.trim() : null,
    statusId: row.StatusId,
    statusCodigo: (row.CodigoStatus || '').trim(),
    statusDescricao: (row.DescricaoStatus || '').trim(),
    situacaoCategoria: situacaoRes.categoria,
    situacaoLabel: situacaoRes.label,
    clienteId: row.ClienteId,
    clienteCodigo: row.ClienteCodigo ? row.ClienteCodigo.trim() : null,
    clienteNome: (row.ClienteNome || 'Consumidor não identificado').trim(),
    clienteCpfCnpj: row.ClienteCpfCnpj ? row.ClienteCpfCnpj.trim() : null,
    vendedorId: row.VendedorId,
    vendedorNome: row.VendedorNome ? row.VendedorNome.trim() : null,
    quantidadeItens: Number(row.QuantidadeItens || 0),
    valorProdutos: Number(row.ValorProdutos || 0),
    valorDesconto: Number(row.ValorDesconto || 0),
    valorAcrescimo: Number(row.ValorAcrescimo || 0),
    valorFrete: Number(row.ValorFrete || 0),
    valorTotal: Number(row.ValorTotal || 0),
    ehMarketplace: row.EhMarketplace === 1,
    marketplaceOrderId: row.MarketplaceOrderId ? row.MarketplaceOrderId.trim() : null,
    marketplaceOrigem: row.MarketplaceOrigem ? row.MarketplaceOrigem.trim() : null,
    transportadoraNome: row.TransportadoraNome ? row.TransportadoraNome.trim() : null,
    possuiNotaFiscal: Boolean(row.NotaFiscalIdEfetiva),
    nfNumero: row.NfNumero ? row.NfNumero.trim() : null,
    nfSerie: row.NfSerie ? row.NfSerie.trim() : null,
    situacaoFiscal,
    integracao: {
      situacao: 'NAO_CONFIGURADO',
      destinoPedidoId: null,
      ultimaSincronizacao: null,
      mensagemRetorno: 'Integração automática com API via n8n prevista para próxima fase.',
    },
  };
}

export async function fetchStatusCatalogFromSql(
  pool: sql.ConnectionPool,
  overrides: Record<number, SituacaoCategoria>,
): Promise<StatusCatalogoItem[]> {
  const res = await pool.request().query<{ Statusid: number; cd_status: string; ds_status: string }>(
    'SELECT Statusid, cd_status, ds_status FROM dbo.status ORDER BY Statusid;',
  );
  return res.recordset.map((r) => classifyStatusRow(r.Statusid, r.cd_status, r.ds_status, overrides));
}

export async function fetchCatalogsFromSql(
  pool: sql.ConnectionPool,
  settings: AppSettings,
): Promise<{
  lojas: StoreConfig[];
  vendedores: Array<{ vendedorId: number; nome: string; lojaId: number | null }>;
  statusCatalogo: StatusCatalogoItem[];
  transportadoras: Array<{ nome: string }>;
}> {
  const [lojasRes, vendRes, statusCatalogo, transpRes] = await Promise.all([
    pool
      .request()
      .query<{ lojaID: number; cd_loja: string; ds_loja: string }>(
        'SELECT lojaID, cd_loja, ds_loja FROM dbo.loja WHERE lojaID IN (1, 2) ORDER BY lojaID;',
      ),
    pool
      .request()
      .query<{ vendedorID: number; ds_nome: string; lojaid: number | null }>(
        'SELECT vendedorID, RTRIM(ds_nome) AS ds_nome, lojaid FROM dbo.vendedor WHERE ISNULL(inativa, 0) = 0 ORDER BY ds_nome;',
      ),
    fetchStatusCatalogFromSql(pool, settings.statusOverrides),
    pool.request().query<{ nome: string }>(`
      SELECT DISTINCT RTRIM(razao_social) AS nome
      FROM dbo.fornecedor
      WHERE Transportadora = 1 AND NULLIF(RTRIM(razao_social), '') IS NOT NULL
      ORDER BY nome;
    `),
  ]);

  const lojas: StoreConfig[] = lojasRes.recordset.map((l) => {
    const saved = settings.stores.find((s) => s.lojaId === l.lojaID);
    return {
      lojaId: l.lojaID,
      codigo: (l.cd_loja || '').trim(),
      nomeExibicao: saved?.nomeExibicao || (l.lojaID === 1 ? 'ALTERNATIVA' : 'OPD'),
      nomeOriginalErp: (l.ds_loja || '').trim(),
      origemPrincipal: l.lojaID === 1 ? 'PRE_VENDA' : 'NOTA_VENDA',
      ativa: saved?.ativa ?? true,
    };
  });

  return {
    lojas,
    vendedores: vendRes.recordset.map((v) => ({
      vendedorId: v.vendedorID,
      nome: (v.ds_nome || '').trim(),
      lojaId: v.lojaid,
    })),
    statusCatalogo,
    transportadoras: transpRes.recordset.map((t) => ({ nome: t.nome })),
  };
}

export async function queryOrdersPagedFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  filters: OrderFilters,
  settings: AppSettings,
): Promise<{
  items: PedidoResumo[];
  total: number;
  valorTotalSomado: number;
  quantidadeTotalItens: number;
}> {
  const statusCatalog = await fetchStatusCatalogFromSql(pool, settings.statusOverrides);
  const request = pool.request();
  const whereClause = bindFilterInputs(request, filters, sqlLib, statusCatalog);

  const sortColMap: Record<string, string> = {
    data: 'h.DataPedido',
    valorTotal: 'h.ValorTotal',
    numeroPedido: 'h.NumeroPedido',
  };
  const sortCol = sortColMap[filters.sortBy || 'data'] || 'h.DataPedido';
  const sortDir = filters.sortDir === 'asc' ? 'ASC' : 'DESC';
  const page = Math.max(1, filters.page || 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize || settings.defaultPageSize || 25));
  const offset = (page - 1) * pageSize;

  request.input('offsetRows', sqlLib.Int, offset);
  request.input('fetchRows', sqlLib.Int, pageSize);

  const summarySql = `
    ${CTE_HYBRID_BASE}
    SELECT
      COUNT(*) AS total,
      CAST(ISNULL(SUM(h.ValorTotal), 0) AS DECIMAL(18, 2)) AS valorTotalSomado,
      ISNULL(SUM(h.QuantidadeItens), 0) AS quantidadeTotalItens
    FROM HybridOrders h
    WHERE ${whereClause};
  `;

  const pageSql = `
    ${CTE_HYBRID_BASE}
    SELECT h.*
    FROM HybridOrders h
    WHERE ${whereClause}
    ORDER BY ${sortCol} ${sortDir}, h.PedidoOrigemID DESC
    OFFSET @offsetRows ROWS FETCH NEXT @fetchRows ROWS ONLY;
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    request.query<{ total: number; valorTotalSomado: number; quantidadeTotalItens: number }>(summarySql),
    request.query<RawHeaderRow>(pageSql),
  ]);

  const summary = summaryRes.recordset[0] || { total: 0, valorTotalSomado: 0, quantidadeTotalItens: 0 };

  return {
    items: rowsRes.recordset.map((r) => mapRawRowToResumo(r, settings)),
    total: Number(summary.total || 0),
    valorTotalSomado: Number(summary.valorTotalSomado || 0),
    quantidadeTotalItens: Number(summary.quantidadeTotalItens || 0),
  };
}

export async function queryAllFilteredOrdersFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  filters: OrderFilters,
  settings: AppSettings,
  maxRows = 5000,
): Promise<PedidoResumo[]> {
  const statusCatalog = await fetchStatusCatalogFromSql(pool, settings.statusOverrides);
  const request = pool.request();
  const whereClause = bindFilterInputs(request, filters, sqlLib, statusCatalog);
  request.input('maxRows', sqlLib.Int, maxRows);

  const sqlText = `
    ${CTE_HYBRID_BASE}
    SELECT TOP (@maxRows) h.*
    FROM HybridOrders h
    WHERE ${whereClause}
    ORDER BY h.DataPedido DESC, h.PedidoOrigemID DESC;
  `;

  const res = await request.query<RawHeaderRow>(sqlText);
  return res.recordset.map((r) => mapRawRowToResumo(r, settings));
}

export async function queryOrderItemsBatchFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  orders: Array<{ origem: OrigemPedido; pedidoOrigemId: number }>,
): Promise<Map<string, PedidoItem[]>> {
  const map = new Map<string, PedidoItem[]>();
  const pvIds = orders.filter((o) => o.origem === 'PRE_VENDA').map((o) => o.pedidoOrigemId);
  const nvIds = orders.filter((o) => o.origem === 'NOTA_VENDA').map((o) => o.pedidoOrigemId);

  if (pvIds.length > 0) {
    const req = pool.request();
    const placeholders = pvIds.map((id, i) => {
      const pName = `pv${i}`;
      req.input(pName, sqlLib.Int, id);
      return `@${pName}`;
    });
    const res = await req.query<{
      PedidoOrigemID: number;
      ItemOrigemID: number;
      ProdutoGradeID: number | null;
      ProdutoID: number | null;
      CodigoInterno: string | null;
      Ean: string | null;
      Descricao: string | null;
      Marca: string | null;
      Unidade: string | null;
      Quantidade: number;
      ValorUnitario: number;
      Desconto: number;
      ValorTotal: number;
      Observacao: string | null;
    }>(`
      SELECT
        pp.PreVendaNotaID AS PedidoOrigemID,
        pp.PreVendaProdID AS ItemOrigemID,
        pp.produto_gradeID AS ProdutoGradeID,
        pr.produtoID AS ProdutoID,
        COALESCE(NULLIF(RTRIM(pp.codigo), ''), RTRIM(pr.cd_ref), '') AS CodigoInterno,
        RTRIM(ean.EAN) AS Ean,
        COALESCE(RTRIM(pr.ds_completa), RTRIM(pr.ds_resumida), 'Produto não cadastrado') AS Descricao,
        RTRIM(mc.ds_marca) AS Marca,
        COALESCE(NULLIF(RTRIM(u.cd_unidade), ''), 'UN') AS Unidade,
        CAST(ISNULL(pp.Qtd, 0) AS DECIMAL(14, 4)) AS Quantidade,
        CAST(ISNULL(pp.Valor_Unitario, 0) AS DECIMAL(14, 4)) AS ValorUnitario,
        CAST((ISNULL(pp.Desconto_unitario, 0) + ISNULL(pp.DescontoUnitarioNota, 0)) * ISNULL(pp.Qtd, 0) AS DECIMAL(14, 2)) AS Desconto,
        CAST(ROUND(ISNULL(pp.Qtd, 0) * ISNULL(pp.ValorLiquido, 0), 2) AS DECIMAL(14, 2)) AS ValorTotal,
        pp.Obs AS Observacao
      FROM dbo.PreVendaProd pp
      LEFT JOIN dbo.produto_grade pg ON pg.produto_gradeID = pp.produto_gradeID
      LEFT JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
      LEFT JOIN dbo.Marca mc ON mc.MarcaID = pr.MarcaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      OUTER APPLY (
        SELECT TOP 1 pe.EAN
        FROM dbo.ProdutoEan pe
        WHERE pe.produto_gradeID = pp.produto_gradeID
        ORDER BY pe.GtinNFe DESC, pe.ProdutoEanID ASC
      ) ean
      WHERE pp.PreVendaNotaID IN (${placeholders.join(',')})
      ORDER BY pp.PreVendaProdID ASC;
    `);
    for (const r of res.recordset) {
      const key = `PRE_VENDA-${r.PedidoOrigemID}`;
      const list = map.get(key) || [];
      list.push({
        itemOrigemId: r.ItemOrigemID,
        origem: 'PRE_VENDA',
        produtoGradeId: r.ProdutoGradeID,
        produtoId: r.ProdutoID,
        codigoInterno: (r.CodigoInterno || '').trim(),
        ean: r.Ean ? r.Ean.trim() : null,
        descricao: (r.Descricao || '').trim(),
        marca: r.Marca ? r.Marca.trim() : null,
        unidade: (r.Unidade || 'UN').trim(),
        quantidade: Number(r.Quantidade || 0),
        valorUnitario: Number(r.ValorUnitario || 0),
        desconto: Number(r.Desconto || 0),
        valorTotal: Number(r.ValorTotal || 0),
        observacao: r.Observacao ? r.Observacao.trim() : null,
      });
      map.set(key, list);
    }
  }

  if (nvIds.length > 0) {
    const req = pool.request();
    const placeholders = nvIds.map((id, i) => {
      const pName = `nv${i}`;
      req.input(pName, sqlLib.Int, id);
      return `@${pName}`;
    });
    const res = await req.query<{
      PedidoOrigemID: number;
      ItemOrigemID: number;
      ProdutoGradeID: number | null;
      ProdutoID: number | null;
      CodigoInterno: string | null;
      Ean: string | null;
      Descricao: string | null;
      Marca: string | null;
      Unidade: string | null;
      Quantidade: number;
      ValorUnitario: number;
      Desconto: number;
      ValorTotal: number;
      Observacao: string | null;
    }>(`
      SELECT
        nvp.NotaVendaId AS PedidoOrigemID,
        nvp.NotaVendaProdId AS ItemOrigemID,
        nvp.produto_gradeID AS ProdutoGradeID,
        pr.produtoID AS ProdutoID,
        COALESCE(NULLIF(RTRIM(pr.cd_ref), ''), RTRIM(nvp.codigo), '') AS CodigoInterno,
        COALESCE(NULLIF(RTRIM(nvp.codigo), ''), RTRIM(ean.EAN)) AS Ean,
        COALESCE(RTRIM(pr.ds_completa), RTRIM(pr.ds_resumida), 'Produto não cadastrado') AS Descricao,
        RTRIM(mc.ds_marca) AS Marca,
        COALESCE(NULLIF(RTRIM(nvp.unidade), ''), RTRIM(u.cd_unidade), 'UN') AS Unidade,
        CAST(ISNULL(nvp.qtd, 0) AS DECIMAL(14, 4)) AS Quantidade,
        CAST(ISNULL(nvp.valor_unitario, 0) AS DECIMAL(14, 4)) AS ValorUnitario,
        CAST((ISNULL(nvp.Desconto_unitario, 0) + ISNULL(nvp.DescontoUnitarioNota, 0)) * ISNULL(nvp.qtd, 0) AS DECIMAL(14, 2)) AS Desconto,
        CAST(ISNULL(nvp.valor_total, 0) AS DECIMAL(14, 2)) AS ValorTotal,
        nvp.Obs AS Observacao
      FROM dbo.NotaVendaProd nvp
      LEFT JOIN dbo.produto_grade pg ON pg.produto_gradeID = nvp.produto_gradeID
      LEFT JOIN dbo.Produto pr ON pr.produtoID = pg.produtoID
      LEFT JOIN dbo.Marca mc ON mc.MarcaID = pr.MarcaID
      LEFT JOIN dbo.Unidade u ON u.UnidadeID = pr.UnidadeID
      OUTER APPLY (
        SELECT TOP 1 pe.EAN
        FROM dbo.ProdutoEan pe
        WHERE pe.produto_gradeID = nvp.produto_gradeID
        ORDER BY pe.GtinNFe DESC, pe.ProdutoEanID ASC
      ) ean
      WHERE nvp.NotaVendaId IN (${placeholders.join(',')})
      ORDER BY nvp.NotaVendaProdId ASC;
    `);
    for (const r of res.recordset) {
      const key = `NOTA_VENDA-${r.PedidoOrigemID}`;
      const list = map.get(key) || [];
      list.push({
        itemOrigemId: r.ItemOrigemID,
        origem: 'NOTA_VENDA',
        produtoGradeId: r.ProdutoGradeID,
        produtoId: r.ProdutoID,
        codigoInterno: (r.CodigoInterno || '').trim(),
        ean: r.Ean ? r.Ean.trim() : null,
        descricao: (r.Descricao || '').trim(),
        marca: r.Marca ? r.Marca.trim() : null,
        unidade: (r.Unidade || 'UN').trim(),
        quantidade: Number(r.Quantidade || 0),
        valorUnitario: Number(r.ValorUnitario || 0),
        desconto: Number(r.Desconto || 0),
        valorTotal: Number(r.ValorTotal || 0),
        observacao: r.Observacao ? r.Observacao.trim() : null,
      });
      map.set(key, list);
    }
  }

  return map;
}

export async function queryOrderDetailFromSql(
  pool: sql.ConnectionPool,
  sqlLib: typeof sql,
  origem: OrigemPedido,
  pedidoOrigemId: number,
  settings: AppSettings,
): Promise<PedidoDetalhe | null> {
  const req = pool.request();
  req.input('origem', sqlLib.VarChar(20), origem);
  req.input('pedidoOrigemId', sqlLib.Int, pedidoOrigemId);

  const headerRes = await req.query<
    RawHeaderRow & {
      Observacoes: string | null;
      ClienteFantasia: string | null;
      ClienteIE: string | null;
      ClientePessoaFisica: boolean | null;
      ClienteEmail: string | null;
      ClienteTelefone: string | null;
      Logradouro: string | null;
      NumeroEnd: string | null;
      ComplementoEnd: string | null;
      Bairro: string | null;
      Cidade: string | null;
      UF: string | null;
      Cep: string | null;
      PontoReferencia: string | null;
      ClienteBalcaoFlag: number;
      NfDataEmissao: Date | null;
      NfChave: string | null;
      NfSituacaoSefazId: number | null;
      NfValorNota: number | null;
      TransportadoraCnpj: string | null;
      ModalidadeFrete: string | null;
      NvNumero: string | null;
      NvSerie: string | null;
      NvData: Date | null;
      NvStatusDesc: string | null;
      NvDtCancela: Date | null;
    }
  >(`
    ${CTE_HYBRID_BASE}
    SELECT
      h.*,
      CASE
        WHEN h.OrigemRegistro = 'PRE_VENDA' THEN RTRIM(CAST(p.Obs AS VARCHAR(MAX)))
        ELSE RTRIM(nv.Obs)
      END AS Observacoes,
      RTRIM(c.fantasia) AS ClienteFantasia,
      RTRIM(c.InscricaoEstadual) AS ClienteIE,
      c.pessoaFisica AS ClientePessoaFisica,
      RTRIM(c.Email) AS ClienteEmail,
      COALESCE(
        NULLIF(CONCAT(ISNULL(RTRIM(tel.Cd_Ddd), ''), CASE WHEN tel.Cd_Ddd IS NOT NULL THEN ' ' ELSE '' END, RTRIM(tel.numero)), ''),
        NULLIF(RTRIM(c.Celular), ''),
        NULLIF(RTRIM(c.Telefones), ''),
        NULLIF(RTRIM(c.TelComercial), ''),
        NULLIF(RTRIM(COALESCE(p.telefone, nv.telefone)), '')
      ) AS ClienteTelefone,
      RTRIM(CONCAT(CASE WHEN cep.tipo IS NOT NULL THEN CONCAT(RTRIM(cep.tipo), ' ') ELSE '' END, RTRIM(cep.Logradouro))) AS Logradouro,
      COALESCE(NULLIF(RTRIM(tel.Num_End), ''), NULLIF(RTRIM(c.Num_End), '')) AS NumeroEnd,
      COALESCE(
        NULLIF(RTRIM(COALESCE(p.End_Complemento, nv.End_Complemento)), ''),
        NULLIF(RTRIM(tel.end_complemento), ''),
        RTRIM(c.End_Complemento)
      ) AS ComplementoEnd,
      RTRIM(b.Bairro) AS Bairro,
      RTRIM(cid.ds_cidade) AS Cidade,
      RTRIM(uf.cd_uf) AS UF,
      RTRIM(cep.cep) AS Cep,
      COALESCE(
        NULLIF(COALESCE(p.RefEnd, nv.RefEnd), ''),
        NULLIF(tel.Ref_End, ''),
        c.ref_end
      ) AS PontoReferencia,
      CASE WHEN h.ClienteId IS NULL THEN 1 ELSE 0 END AS ClienteBalcaoFlag,
      nf.DataEmissao AS NfDataEmissao,
      RTRIM(nf.ChaveNfe) AS NfChave,
      nf.SituacaoSefazId AS NfSituacaoSefazId,
      nf.valor_nota AS NfValorNota,
      COALESCE(NULLIF(RTRIM(tr.cnpj), ''), NULLIF(RTRIM(nf.TR_CNPJ), '')) AS TransportadoraCnpj,
      COALESCE(RTRIM(nf.Tr_Mod_Frete), CAST(nf.modalidadeFrete AS VARCHAR(20))) AS ModalidadeFrete,
      RTRIM(nvRef.Numero) AS NvNumero,
      RTRIM(nvRef.Serie) AS NvSerie,
      nvRef.Data AS NvData,
      RTRIM(stNv.ds_status) AS NvStatusDesc,
      nvRef.dt_cancela AS NvDtCancela
    FROM HybridOrders h
    LEFT JOIN dbo.PreVendaNota p ON h.OrigemRegistro = 'PRE_VENDA' AND p.PreVendaNotaID = h.PedidoOrigemID
    LEFT JOIN dbo.NotaVenda nv ON h.OrigemRegistro = 'NOTA_VENDA' AND nv.NotaVendaId = h.PedidoOrigemID
    LEFT JOIN dbo.NotaVenda nvRef ON nvRef.NotaVendaId = h.NotaVendaId
    LEFT JOIN dbo.status stNv ON stNv.Statusid = nvRef.Statusid
    OUTER APPLY (
      SELECT TOP 1 ds.*
      FROM dbo.DetalheSite ds
      WHERE h.OrigemRegistro = 'PRE_VENDA' AND ds.PreVendaNotaID = h.PedidoOrigemID
      ORDER BY ds.DetalheSiteID DESC
    ) d
    LEFT JOIN dbo.fornecedor tr ON tr.fornecedorID = d.TransportadoraId
    LEFT JOIN dbo.cliente c ON c.clienteId = h.ClienteId
    LEFT JOIN dbo.telefone tel ON tel.Telefoneid = COALESCE(p.telefoneid, nv.telefoneid)
    LEFT JOIN dbo.cep cep ON cep.cepID = COALESCE(p.CepId, nv.CepId, tel.cepid, c.cepID)
    LEFT JOIN dbo.Bairro b ON b.bairroId = cep.bairroId
    LEFT JOIN dbo.cidade cid ON cid.cidadeID = b.cidadeID
    LEFT JOIN dbo.UF uf ON uf.ufID = cid.ufID
    LEFT JOIN dbo.NotaFiscal nf ON nf.NotaFiscalId = h.NotaFiscalIdEfetiva
    WHERE h.OrigemRegistro = @origem AND h.PedidoOrigemID = @pedidoOrigemId;
  `);

  const row = headerRes.recordset[0];
  if (!row) return null;

  const resumo = mapRawRowToResumo(row, settings);
  const itemsMap = await queryOrderItemsBatchFromSql(pool, sqlLib, [{ origem, pedidoOrigemId }]);
  const itens = itemsMap.get(`${origem}-${pedidoOrigemId}`) || [];

  const pgReq = pool.request();
  pgReq.input('pedidoOrigemId', sqlLib.Int, pedidoOrigemId);

  let pagamentos: PedidoPagamento[] = [];
  if (origem === 'PRE_VENDA') {
    const pgRes = await pgReq.query<{
      PgtoOrigemID: number;
      ModalidadeID: number;
      CodigoModalidade: string;
      DescricaoModalidade: string;
      ValorBruto: number;
      ValorDesconto: number;
      ValorLiquido: number;
      DataVencimento: Date | null;
      Pago: boolean | number | null;
      Faturado: boolean | number | null;
    }>(`
      SELECT
        ppg.PreVendaPgtoID AS PgtoOrigemID,
        ppg.ModalidadeID AS ModalidadeID,
        RTRIM(m.cd_modalidade) AS CodigoModalidade,
        RTRIM(COALESCE(NULLIF(ppg.ds_modalidade, ''), m.ds_modalidade)) AS DescricaoModalidade,
        ISNULL(ppg.Valor, 0) AS ValorBruto,
        ISNULL(ppg.ValorDesconto, 0) AS ValorDesconto,
        ISNULL(ppg.ValorLiquido, 0) AS ValorLiquido,
        ppg.dt_vcto AS DataVencimento,
        ISNULL(ppg.Pago, 0) AS Pago,
        ISNULL(m.Faturado, 0) AS Faturado
      FROM dbo.PreVendaPgto ppg
      INNER JOIN dbo.Modalidade m ON m.ModalidadeID = ppg.ModalidadeID
      WHERE ppg.PreVendaNotaID = @pedidoOrigemId
      ORDER BY ppg.PreVendaPgtoID ASC;
    `);
    const totalParcelas = pgRes.recordset.length;
    pagamentos = pgRes.recordset.map((p) => {
      const pago = Boolean(p.Pago);
      const faturado = Boolean(p.Faturado);
      return {
        pgtoOrigemId: p.PgtoOrigemID,
        origem: 'PRE_VENDA',
        modalidadeId: p.ModalidadeID,
        codigoModalidade: (p.CodigoModalidade || '').trim(),
        descricaoModalidade: (p.DescricaoModalidade || '').trim(),
        valorBruto: Number(p.ValorBruto || 0),
        valorDesconto: Number(p.ValorDesconto || 0),
        valorLiquido: Number(p.ValorLiquido || 0),
        parcelasTotalPedido: totalParcelas,
        dataVencimento: p.DataVencimento ? new Date(p.DataVencimento).toISOString() : null,
        pagoNoErp: pago,
        situacaoPagamentoLabel: pago
          ? 'Confirmado na pré-venda'
          : faturado
            ? 'Título faturado a vencer'
            : 'Pendente de confirmação',
        observacaoSemantica:
          'Em PreVendaPgto, boletos/títulos faturados registram Pago = 0 até a baixa financeira.',
      };
    });
  } else {
    const pgRes = await pgReq.query<{
      PgtoOrigemID: number;
      ModalidadeID: number;
      CodigoModalidade: string;
      DescricaoModalidade: string;
      ValorBruto: number;
      ValorDesconto: number;
      ValorLiquido: number;
      DataVencimento: Date | null;
      Pago: boolean | number | null;
      Faturado: boolean | number | null;
    }>(`
      SELECT
        nvpg.NotaVendaPgtoId AS PgtoOrigemID,
        nvpg.ModalidadeID AS ModalidadeID,
        RTRIM(m.cd_modalidade) AS CodigoModalidade,
        RTRIM(COALESCE(NULLIF(nvpg.ds_modalidade, ''), m.ds_modalidade)) AS DescricaoModalidade,
        ISNULL(nvpg.vl_forma, 0) AS ValorBruto,
        ISNULL(nvpg.DescontoModalidade, 0) AS ValorDesconto,
        ISNULL(nvpg.vl_forma, 0) AS ValorLiquido,
        nvpg.dt_vcto AS DataVencimento,
        ISNULL(nvpg.Pago, 0) AS Pago,
        ISNULL(m.Faturado, 0) AS Faturado
      FROM dbo.NotaVendaPgto nvpg
      INNER JOIN dbo.Modalidade m ON m.ModalidadeID = nvpg.ModalidadeID
      WHERE nvpg.NotaVendaId = @pedidoOrigemId
      ORDER BY nvpg.NotaVendaPgtoId ASC;
    `);
    const totalParcelas = pgRes.recordset.length;
    pagamentos = pgRes.recordset.map((p) => {
      const pago = Boolean(p.Pago);
      const faturado = Boolean(p.Faturado);
      return {
        pgtoOrigemId: p.PgtoOrigemID,
        origem: 'NOTA_VENDA',
        modalidadeId: p.ModalidadeID,
        codigoModalidade: (p.CodigoModalidade || '').trim(),
        descricaoModalidade: (p.DescricaoModalidade || '').trim(),
        valorBruto: Number(p.ValorBruto || 0),
        valorDesconto: Number(p.ValorDesconto || 0),
        valorLiquido: Number(p.ValorLiquido || 0),
        parcelasTotalPedido: totalParcelas,
        dataVencimento: p.DataVencimento ? new Date(p.DataVencimento).toISOString() : null,
        pagoNoErp: pago,
        situacaoPagamentoLabel: pago
          ? faturado
            ? 'Fechado no PDV (boleto/título a vencer)'
            : 'Confirmado no fechamento'
          : 'Em aberto',
        observacaoSemantica:
          'Em NotaVendaPgto, Pago = 1 indica forma de pagamento confirmada no fechamento da venda (não liquidação bancária de parcelas futuras).',
      };
    });
  }

  return {
    resumo,
    observacoes: row.Observacoes ? row.Observacoes.trim() : null,
    itens,
    pagamentos,
    cliente: {
      clienteId: row.ClienteId,
      codigo: row.ClienteCodigo ? row.ClienteCodigo.trim() : null,
      nome: resumo.clienteNome,
      fantasia: row.ClienteFantasia ? row.ClienteFantasia.trim() : null,
      cpfCnpj: resumo.clienteCpfCnpj,
      inscricaoEstadual: row.ClienteIE ? row.ClienteIE.trim() : null,
      pessoaFisica: row.ClientePessoaFisica,
      email: row.ClienteEmail ? row.ClienteEmail.trim() : null,
      telefone: row.ClienteTelefone ? row.ClienteTelefone.trim() : null,
      logradouro: row.Logradouro ? row.Logradouro.trim() : null,
      numero: row.NumeroEnd ? row.NumeroEnd.trim() : null,
      complemento: row.ComplementoEnd ? row.ComplementoEnd.trim() : null,
      bairro: row.Bairro ? row.Bairro.trim() : null,
      cidade: row.Cidade ? row.Cidade.trim() : null,
      uf: row.UF ? row.UF.trim() : null,
      cep: row.Cep ? row.Cep.trim() : null,
      pontoReferencia: row.PontoReferencia ? row.PontoReferencia.trim() : null,
      clienteBalcao: row.ClienteBalcaoFlag === 1,
    },
    documentoFiscal: {
      notaFiscalId: row.NotaFiscalIdEfetiva,
      numero: row.NfNumero ? row.NfNumero.trim() : null,
      serie: row.NfSerie ? row.NfSerie.trim() : null,
      dataEmissao: row.NfDataEmissao ? new Date(row.NfDataEmissao).toISOString() : null,
      chaveNfe: row.NfChave ? row.NfChave.trim() : null,
      situacaoSefazId: row.NfSituacaoSefazId,
      situacaoSefazDescricao: row.SituacaoSefazDescricao ? row.SituacaoSefazDescricao.trim() : null,
      dtCancelamentoNf: row.NfDtCancelamento ? new Date(row.NfDtCancelamento).toISOString() : null,
      transportadoraNome: resumo.transportadoraNome,
      transportadoraCnpj: row.TransportadoraCnpj ? row.TransportadoraCnpj.trim() : null,
      modalidadeFrete: row.ModalidadeFrete ? row.ModalidadeFrete.trim() : null,
      valorNota: row.NfValorNota !== null ? Number(row.NfValorNota) : null,
    },
    historico: {
      origem,
      dataCriacao: resumo.data,
      dtAlteracao: resumo.dtAlteracao,
      dtAlteracaoDisponivel: origem === 'PRE_VENDA',
      dtCancelamento: resumo.dtCancelamento,
      motivoCancelamento: resumo.motivoCancelamento,
      preVendaNotaId: row.PreVendaNotaID,
      notaVendaId: row.NotaVendaId,
      notaVendaNumero: row.NvNumero ? row.NvNumero.trim() : null,
      notaVendaSerie: row.NvSerie ? row.NvSerie.trim() : null,
      notaVendaData: row.NvData ? new Date(row.NvData).toISOString() : null,
      notaVendaStatusDescricao: row.NvStatusDesc ? row.NvStatusDesc.trim() : null,
      notaVendaCancelada: Boolean(row.NvDtCancela),
      observacaoConsolidacao:
        origem === 'PRE_VENDA'
          ? row.NotaVendaId
            ? 'Pré-venda da Loja 1 vinculada à venda efetivada correspondente sem duplicação de totais.'
            : 'Pré-venda da Loja 1 ainda sem venda efetivada vinculada.'
          : 'Venda direta da Loja 2 (OPD) originada diretamente em dbo.NotaVenda (sem Dt_Alteracao na tabela).',
    },
  };
}
