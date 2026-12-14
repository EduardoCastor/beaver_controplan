import sqlLib from 'mssql';
import { getSqlPool } from '../sqlServerClient.ts';

export async function queryFinancialKpis() {
  const pool = await getSqlPool();
  const res = await pool.request().query<{
    recOpen: number;
    recOverdue: number;
    payOpen: number;
    payOverdue: number;
    inflowMonth: number;
    outflowMonth: number;
    bankBalance: number;
    cashBalance: number;
    delinquentCount: number;
  }>(`
    SELECT
      (SELECT ISNULL(SUM(Vl_titulo - ISNULL(vl_pago, 0)), 0) FROM Gwnet.dbo.cntReceber WHERE dt_pago IS NULL AND Vl_titulo > 0) AS recOpen,
      (SELECT ISNULL(SUM(Vl_titulo - ISNULL(vl_pago, 0)), 0) FROM Gwnet.dbo.cntReceber WHERE dt_pago IS NULL AND dt_venc < CAST(GETDATE() AS DATE) AND Vl_titulo > 0) AS recOverdue,
      (SELECT ISNULL(SUM(Vl_titulo - ISNULL(vl_pago, 0)), 0) FROM Gwnet.dbo.cntPagar WHERE dt_pago IS NULL AND Vl_titulo > 0) AS payOpen,
      (SELECT ISNULL(SUM(Vl_titulo - ISNULL(vl_pago, 0)), 0) FROM Gwnet.dbo.cntPagar WHERE dt_pago IS NULL AND dt_venc < CAST(GETDATE() AS DATE) AND Vl_titulo > 0) AS payOverdue,
      (SELECT ISNULL(SUM(vl_pago), 0) FROM Gwnet.dbo.cntReceber WHERE dt_pago >= DATEADD(month, DATEDIFF(month, 0, GETDATE()), 0)) AS inflowMonth,
      (SELECT ISNULL(SUM(vl_pago), 0) FROM Gwnet.dbo.cntPagar WHERE dt_pago >= DATEADD(month, DATEDIFF(month, 0, GETDATE()), 0)) AS outflowMonth,
      (SELECT ISNULL(SUM(SaldoAtual), 0) FROM Gwnet.dbo.BancoConta WHERE Ativo = 1) AS bankBalance,
      (SELECT ISNULL(SUM(vl_saldo), 0) FROM Gwnet.dbo.caixa WHERE Ativo = 1) AS cashBalance,
      (SELECT COUNT(DISTINCT clienteId) FROM Gwnet.dbo.cntReceber WHERE dt_pago IS NULL AND dt_venc < CAST(GETDATE() AS DATE)) AS delinquentCount;
  `);

  const row = res.recordset[0] || {
    recOpen: 0,
    recOverdue: 0,
    payOpen: 0,
    payOverdue: 0,
    inflowMonth: 0,
    outflowMonth: 0,
    bankBalance: 0,
    cashBalance: 0,
    delinquentCount: 0,
  };

  return {
    totalReceivableOpen: Number(row.recOpen),
    totalReceivableOverdue: Number(row.recOverdue),
    totalPayableOpen: Number(row.payOpen),
    totalPayableOverdue: Number(row.payOverdue),
    realizedInflowMonth: Number(row.inflowMonth),
    realizedOutflowMonth: Number(row.outflowMonth),
    cashAndBankBalance: Number(row.bankBalance) + Number(row.cashBalance),
    delinquentClientsCount: Number(row.delinquentCount),
  };
}

export async function queryReceivables(opts: {
  page: number;
  pageSize: number;
  search?: string;
  lojaId?: number;
  status?: string;
}) {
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
    where += ' AND r.dt_pago IS NULL AND r.dt_venc < CAST(GETDATE() AS DATE)';
  } else if (opts.status === 'aberto') {
    where += ' AND r.dt_pago IS NULL AND r.dt_venc >= CAST(GETDATE() AS DATE)';
  } else if (opts.status === 'pago') {
    where += ' AND r.dt_pago IS NOT NULL';
  }

  req.input('offset', sqlLib.Int, offset);
  req.input('limit', sqlLib.Int, opts.pageSize);

  const dataRes = await req.query<any>(`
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
      (ISNULL(r.Vl_titulo, 0) - ISNULL(r.vl_pago, 0)) AS saldoAberto,
      DATEDIFF(day, r.dt_venc, GETDATE()) AS diasAtraso,
      r.CodBanco AS banco,
      ISNULL(CAST(r.obs AS VARCHAR(MAX)), '') AS observacao
    FROM Gwnet.dbo.cntReceber r
    LEFT JOIN Gwnet.dbo.cliente c ON c.clienteId = r.clienteId
    LEFT JOIN Gwnet.dbo.loja l ON l.lojaID = r.lojaID
    WHERE ${where}
    ORDER BY r.dt_venc ASC, r.cntReceberId DESC
    OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
  `);

  return dataRes.recordset.map((row: any) => {
    const isPaid = Boolean(row.pagamento);
    const isOverdue = !isPaid && row.vencimento && new Date(row.vencimento).getTime() < Date.now();
    return {
      ...row,
      lojaId: Number(row.lojaId),
      clienteId: Number(row.clienteId),
      valorTitulo: Number(row.valorTitulo),
      valorPago: Number(row.valorPago),
      valorDesconto: Number(row.valorDesconto),
      valorAcrescimo: Number(row.valorAcrescimo),
      saldoAberto: Number(row.saldoAberto),
      diasAtraso: Math.max(0, Number(row.diasAtraso || 0)),
      status: isPaid ? 'pago' : isOverdue ? 'vencido' : 'aberto',
    };
  });
}

export async function queryPayables(opts: {
  page: number;
  pageSize: number;
  search?: string;
  lojaId?: number;
  status?: string;
}) {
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
    where += ' AND p.dt_pago IS NULL AND p.dt_venc < CAST(GETDATE() AS DATE)';
  } else if (opts.status === 'aberto') {
    where += ' AND p.dt_pago IS NULL AND p.dt_venc >= CAST(GETDATE() AS DATE)';
  } else if (opts.status === 'pago') {
    where += ' AND p.dt_pago IS NOT NULL';
  }

  req.input('offset', sqlLib.Int, offset);
  req.input('limit', sqlLib.Int, opts.pageSize);

  const dataRes = await req.query<any>(`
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
      (ISNULL(p.Vl_titulo, 0) - ISNULL(p.vl_pago, 0)) AS saldoAberto,
      DATEDIFF(day, p.dt_venc, GETDATE()) AS diasAtraso,
      ISNULL(CAST(p.obs AS VARCHAR(MAX)), '') AS observacao
    FROM Gwnet.dbo.cntPagar p
    LEFT JOIN Gwnet.dbo.fornecedor f ON f.fornecedorID = p.fornecedorID
    LEFT JOIN Gwnet.dbo.loja l ON l.lojaID = p.lojaID
    WHERE ${where}
    ORDER BY p.dt_venc ASC, p.cntPagarId DESC
    OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
  `);

  return dataRes.recordset.map((row: any) => {
    const isPaid = Boolean(row.pagamento);
    const isOverdue = !isPaid && row.vencimento && new Date(row.vencimento).getTime() < Date.now();
    return {
      ...row,
      lojaId: Number(row.lojaId),
      fornecedorId: Number(row.fornecedorId),
      valorTitulo: Number(row.valorTitulo),
      valorPago: Number(row.valorPago),
      valorDesconto: Number(row.valorDesconto),
      valorAcrescimo: Number(row.valorAcrescimo),
      saldoAberto: Number(row.saldoAberto),
      diasAtraso: Math.max(0, Number(row.diasAtraso || 0)),
      status: isPaid ? 'pago' : isOverdue ? 'vencido' : 'aberto',
    };
  });
}

export async function queryCashFlow(opts: { startDate?: string; endDate?: string; lojaId?: number }) {
  const pool = await getSqlPool();
  const req = pool.request();
  let where = "ff.data >= '2005-01-01' AND ff.data <= '2030-01-01' AND ISNULL(cg.ContaGrupoID, 0) NOT IN (5, 12)";

  if (opts.startDate) {
    req.input('startDate', sqlLib.VarChar, opts.startDate);
    where += ' AND ff.data >= @startDate';
  } else {
    where += ' AND ff.data >= DATEADD(day, -30, GETDATE())';
  }
  if (opts.endDate) {
    req.input('endDate', sqlLib.VarChar, opts.endDate);
    where += ' AND ff.data <= @endDate';
  }
  if (opts.lojaId && opts.lojaId > 0) {
    req.input('lojaId', sqlLib.Int, opts.lojaId);
    where += ' AND ff.lojaID = @lojaId';
  }

  const res = await req.query<any>(`
    SELECT TOP 300
      CAST(ff.FluxoFinanceiroId AS VARCHAR(20)) AS id,
      'banco' AS origem,
      ff.data,
      ISNULL(cg.DC, 'E') AS tipo,
      ISNULL(ff.valor, 0) AS valor,
      ISNULL(CAST(ff.historico AS VARCHAR(MAX)), '') AS historico,
      ISNULL(RTRIM(ct.cd_conta), '') AS contaCodigo,
      ISNULL(RTRIM(ct.ds_conta), '') AS contaDescricao,
      ISNULL(cg.ContaGrupoID, 0) AS grupoId,
      ISNULL(RTRIM(cg.ds_GrupoConta), 'Geral') AS grupoNome,
      ff.lojaID AS lojaId
    FROM Gwnet.dbo.FluxoFinanceiro ff
    LEFT JOIN Gwnet.dbo.contas ct ON ct.contasId = ff.contasId
    LEFT JOIN Gwnet.dbo.ContaGrupo cg ON cg.ContaGrupoID = ct.ContaGrupoID
    WHERE ${where}
    ORDER BY ff.data DESC, ff.FluxoFinanceiroId DESC;
  `);

  return res.recordset.map((r: any) => ({
    ...r,
    valor: Number(r.valor),
    grupoId: Number(r.grupoId),
    lojaId: Number(r.lojaId),
  }));
}

export async function queryDelinquency() {
  const pool = await getSqlPool();
  const res = await pool.request().query<any>(`
    SELECT TOP 100
      c.clienteId,
      ISNULL(RTRIM(c.Nome), 'Cliente ' + CAST(c.clienteId AS VARCHAR(10))) AS clienteNome,
      ISNULL(RTRIM(c.CNPJ_CPF), '') AS cnpjCpf,
      ISNULL(RTRIM(c.Telefones), '') AS telefone,
      ISNULL(RTRIM(c.End_Complemento), '') AS cidadeUf,
      COUNT(r.cntReceberId) AS titulosVencidosCount,
      MAX(DATEDIFF(day, r.dt_venc, GETDATE())) AS maiorAtrasoDias,
      SUM(ISNULL(r.Vl_titulo - ISNULL(r.vl_pago, 0), 0)) AS totalAberto,
      SUM(CASE WHEN r.dt_venc < CAST(GETDATE() AS DATE) THEN ISNULL(r.Vl_titulo - ISNULL(r.vl_pago, 0), 0) ELSE 0 END) AS totalVencido,
      SUM(CASE WHEN DATEDIFF(day, r.dt_venc, GETDATE()) BETWEEN 1 AND 7 THEN ISNULL(r.Vl_titulo - ISNULL(r.vl_pago, 0), 0) ELSE 0 END) AS aging1to7,
      SUM(CASE WHEN DATEDIFF(day, r.dt_venc, GETDATE()) BETWEEN 8 AND 15 THEN ISNULL(r.Vl_titulo - ISNULL(r.vl_pago, 0), 0) ELSE 0 END) AS aging8to15,
      SUM(CASE WHEN DATEDIFF(day, r.dt_venc, GETDATE()) BETWEEN 16 AND 30 THEN ISNULL(r.Vl_titulo - ISNULL(r.vl_pago, 0), 0) ELSE 0 END) AS aging16to30,
      SUM(CASE WHEN DATEDIFF(day, r.dt_venc, GETDATE()) BETWEEN 31 AND 60 THEN ISNULL(r.Vl_titulo - ISNULL(r.vl_pago, 0), 0) ELSE 0 END) AS aging31to60,
      SUM(CASE WHEN DATEDIFF(day, r.dt_venc, GETDATE()) BETWEEN 61 AND 90 THEN ISNULL(r.Vl_titulo - ISNULL(r.vl_pago, 0), 0) ELSE 0 END) AS aging61to90,
      SUM(CASE WHEN DATEDIFF(day, r.dt_venc, GETDATE()) > 90 THEN ISNULL(r.Vl_titulo - ISNULL(r.vl_pago, 0), 0) ELSE 0 END) AS agingOver90
    FROM Gwnet.dbo.cntReceber r
    INNER JOIN Gwnet.dbo.cliente c ON c.clienteId = r.clienteId
    WHERE r.dt_pago IS NULL AND r.dt_venc < CAST(GETDATE() AS DATE) AND r.Vl_titulo > 0
    GROUP BY c.clienteId, c.Nome, c.CNPJ_CPF, c.Telefones, c.End_Complemento
    ORDER BY totalVencido DESC;
  `);

  return res.recordset.map((r: any) => ({
    clienteId: Number(r.clienteId),
    clienteNome: r.clienteNome,
    cnpjCpf: r.cnpjCpf,
    telefone: r.telefone,
    cidadeUf: r.cidadeUf,
    titulosVencidosCount: Number(r.titulosVencidosCount),
    maiorAtrasoDias: Number(r.maiorAtrasoDias),
    totalAberto: Number(r.totalAberto),
    totalVencido: Number(r.totalVencido),
    aging1to7: Number(r.aging1to7),
    aging8to15: Number(r.aging8to15),
    aging16to30: Number(r.aging16to30),
    aging31to60: Number(r.aging31to60),
    aging61to90: Number(r.aging61to90),
    agingOver90: Number(r.agingOver90),
  }));
}

export async function querySuppliersOpen() {
  const pool = await getSqlPool();
  const res = await pool.request().query<any>(`
    SELECT TOP 100
      f.fornecedorID AS fornecedorId,
      ISNULL(RTRIM(f.razao_social), 'Fornecedor ' + CAST(f.fornecedorID AS VARCHAR(10))) AS fornecedorNome,
      ISNULL(RTRIM(f.cnpj), '') AS cnpj,
      COUNT(p.cntPagarId) AS titulosAbertosCount,
      SUM(ISNULL(p.Vl_titulo - ISNULL(p.vl_pago, 0), 0)) AS totalAberto,
      SUM(CASE WHEN p.dt_venc < CAST(GETDATE() AS DATE) THEN ISNULL(p.Vl_titulo - ISNULL(p.vl_pago, 0), 0) ELSE 0 END) AS totalVencido,
      SUM(CASE WHEN CAST(p.dt_venc AS DATE) = CAST(GETDATE() AS DATE) THEN ISNULL(p.Vl_titulo - ISNULL(p.vl_pago, 0), 0) ELSE 0 END) AS venceHoje,
      SUM(CASE WHEN p.dt_venc > CAST(GETDATE() AS DATE) AND p.dt_venc <= DATEADD(day, 7, GETDATE()) THEN ISNULL(p.Vl_titulo - ISNULL(p.vl_pago, 0), 0) ELSE 0 END) AS vence7Dias,
      SUM(CASE WHEN p.dt_venc > DATEADD(day, 7, GETDATE()) AND p.dt_venc <= DATEADD(day, 15, GETDATE()) THEN ISNULL(p.Vl_titulo - ISNULL(p.vl_pago, 0), 0) ELSE 0 END) AS vence15Dias,
      SUM(CASE WHEN p.dt_venc > DATEADD(day, 15, GETDATE()) AND p.dt_venc <= DATEADD(day, 30, GETDATE()) THEN ISNULL(p.Vl_titulo - ISNULL(p.vl_pago, 0), 0) ELSE 0 END) AS vence30Dias,
      SUM(CASE WHEN p.dt_venc > DATEADD(day, 30, GETDATE()) THEN ISNULL(p.Vl_titulo - ISNULL(p.vl_pago, 0), 0) ELSE 0 END) AS venceMais30
    FROM Gwnet.dbo.cntPagar p
    INNER JOIN Gwnet.dbo.fornecedor f ON f.fornecedorID = p.fornecedorID
    WHERE p.dt_pago IS NULL AND p.Vl_titulo > 0
    GROUP BY f.fornecedorID, f.razao_social, f.cnpj
    ORDER BY totalAberto DESC;
  `);

  return res.recordset.map((r: any) => ({
    fornecedorId: Number(r.fornecedorId),
    fornecedorNome: r.fornecedorNome,
    cnpj: r.cnpj,
    titulosAbertosCount: Number(r.titulosAbertosCount),
    totalAberto: Number(r.totalAberto),
    totalVencido: Number(r.totalVencido),
    venceHoje: Number(r.venceHoje),
    vence7Dias: Number(r.vence7Dias),
    vence15Dias: Number(r.vence15Dias),
    vence30Dias: Number(r.vence30Dias),
    venceMais30: Number(r.venceMais30),
  }));
}
