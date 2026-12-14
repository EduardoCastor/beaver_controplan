import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import test from 'node:test';
import { createFinancialRouter, type FinancialRouterDeps } from '../routes/financialRoutes.ts';
import { issueSessionToken } from '../middleware/auth.ts';
import { resolveControplanAccess } from '../../src/utils/permissions.ts';
import type {
  CashFlowSummary,
  DelinquencySummary,
  FinancialKpis,
  FinancialTitlesSummary,
  SuppliersOpenSummary,
} from '../../src/types/financial.ts';

function buildTokenForGroups(
  username: string,
  groups: Array<{ grupoId: number; nome: string }>,
  menus: Array<{ menuId: number; acao: string }>,
): string {
  const access = resolveControplanAccess(groups, menus);
  return issueSessionToken({
    id: `cp-${username.toLowerCase()}`,
    username,
    name: username,
    email: '',
    role: access.role,
    active: true,
    createdAt: '',
    authSource: 'controplan',
    groups: access.groupNames,
    permissions: access.permissions,
  }).token;
}

const emptyTitlesSummary: FinancialTitlesSummary = {
  totalValorTitulo: 0,
  totalValorPago: 0,
  totalSaldoAberto: 0,
  totalVencido: 0,
  totalTitulos: 0,
  statusDistribution: [],
  timeline: [],
};

const emptyCashFlowSummary: CashFlowSummary = {
  entradasRealizadas: 0,
  saidasRealizadas: 0,
  resultadoLiquidoRealizado: 0,
  entradasPrevistas: 0,
  saidasPrevistas: 0,
  resultadoPrevisto: 0,
  saldoAtualCaixaBancos: 0,
  saldoProjetado: 0,
  dailySeries: [],
  groupBreakdown: [],
};

const emptyDelinquencySummary: DelinquencySummary = {
  totalClientes: 0,
  totalTitulosVencidos: 0,
  totalGeralAberto: 0,
  totalGeralVencido: 0,
  maiorAtrasoDias: 0,
  aging: {
    aging1to7: 0,
    aging8to15: 0,
    aging16to30: 0,
    aging31to60: 0,
    aging61to90: 0,
    agingOver90: 0,
  },
};

const emptySuppliersSummary: SuppliersOpenSummary = {
  totalFornecedores: 0,
  totalTitulosAbertos: 0,
  totalGeralAberto: 0,
  totalGeralVencido: 0,
  totalVenceHoje: 0,
  totalVence7Dias: 0,
  totalVence15Dias: 0,
  totalVence30Dias: 0,
  totalVenceMais30: 0,
};

async function withServer(
  deps: FinancialRouterDeps,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use('/api/financial', createFinancialRouter(deps));
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const msg = err instanceof Error ? err.message : 'Erro interno';
    res.status(500).json({ error: msg });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function makeBaseDeps(configured: boolean): FinancialRouterDeps {
  return {
    isConfigured: () => configured,
    queryFinancialKpis: async () => ({
      totalReceivableOpen: 15000,
      totalReceivableOverdue: 3200,
      totalReceivableUpcoming: 11800,
      totalPayableOpen: 9000,
      totalPayableOverdue: 1000,
      totalPayableUpcoming: 8000,
      realizedInflowMonth: 42000,
      realizedOutflowMonth: 21000,
      cashAndBankBalance: 55000,
      delinquentClientsCount: 4,
      openSuppliersCount: 7,
      storeBreakdown: [],
    }),
    queryReceivables: async () => ({ data: [], total: 0, summary: emptyTitlesSummary }),
    queryPayables: async () => ({ data: [], total: 0, summary: emptyTitlesSummary }),
    queryCashFlow: async () => ({ data: [], projected: [], total: 0, summary: emptyCashFlowSummary }),
    queryDelinquency: async () => ({ data: [], total: 0, summary: emptyDelinquencySummary }),
    querySuppliersOpen: async () => ({ data: [], total: 0, summary: emptySuppliersSummary }),
  };
}

const FINANCIAL_ENDPOINTS = [
  '/api/financial/kpis',
  '/api/financial/receivables',
  '/api/financial/payables',
  '/api/financial/cash-flow',
  '/api/financial/delinquency',
  '/api/financial/suppliers-open',
];

test('1. Todas as 6 rotas financeiras exigem autenticação (401 sem token ou token inválido)', async () => {
  await withServer(makeBaseDeps(false), async (baseUrl) => {
    for (const endpoint of FINANCIAL_ENDPOINTS) {
      const noAuth = await fetch(`${baseUrl}${endpoint}`);
      assert.equal(noAuth.status, 401, `${endpoint} sem token deve retornar 401`);

      const badAuth = await fetch(`${baseUrl}${endpoint}`, {
        headers: { Authorization: 'Bearer token.adulterado' },
      });
      assert.equal(badAuth.status, 401, `${endpoint} com token inválido deve retornar 401`);
    }
  });
});

test('2. RBAC granular do ControPlan protege cada aba financeira (403 em acessos não autorizados)', async () => {
  const comercialToken = buildTokenForGroups('COMERCIAL', [{ grupoId: 118, nome: 'Comercial' }], []);
  const pagarToken = buildTokenForGroups(
    'PAGAR',
    [{ grupoId: 119, nome: 'Cnt_Pagar' }],
    [
      { menuId: 16631, acao: 'finposicaofinanceira' },
      { menuId: 5765, acao: 'pagagenda' },
      { menuId: 5766, acao: 'pagfornecedor' },
    ],
  );
  const receberToken = buildTokenForGroups(
    'RECEBER',
    [{ grupoId: 122, nome: 'Cnt_Receber' }],
    [
      { menuId: 5760, acao: 'recagenda' },
      { menuId: 16543, acao: 'reltitulosvenc' },
    ],
  );

  await withServer(makeBaseDeps(false), async (baseUrl) => {
    const getStatus = async (endpoint: string, token: string) =>
      (await fetch(`${baseUrl}${endpoint}`, { headers: { Authorization: `Bearer ${token}` } })).status;

    for (const endpoint of FINANCIAL_ENDPOINTS) {
      assert.equal(await getStatus(endpoint, comercialToken), 403, `Comercial deve receber 403 em ${endpoint}`);
    }

    assert.equal(await getStatus('/api/financial/kpis', pagarToken), 200);
    assert.equal(await getStatus('/api/financial/payables', pagarToken), 200);
    assert.equal(await getStatus('/api/financial/suppliers-open', pagarToken), 200);
    assert.equal(await getStatus('/api/financial/receivables', pagarToken), 403);
    assert.equal(await getStatus('/api/financial/cash-flow', pagarToken), 403);
    assert.equal(await getStatus('/api/financial/delinquency', pagarToken), 403);

    assert.equal(await getStatus('/api/financial/receivables', receberToken), 200);
    assert.equal(await getStatus('/api/financial/delinquency', receberToken), 200);
    assert.equal(await getStatus('/api/financial/kpis', receberToken), 403);
    assert.equal(await getStatus('/api/financial/payables', receberToken), 403);
    assert.equal(await getStatus('/api/financial/cash-flow', receberToken), 403);
    assert.equal(await getStatus('/api/financial/suppliers-open', receberToken), 403);
  });
});

test('3. Sem SQL Server configurado retorna zeros honestos e dataSourceMode=demo sem dados fictícios', async () => {
  const finToken = buildTokenForGroups(
    'FIN',
    [{ grupoId: 126, nome: 'Financeiro' }],
    [
      { menuId: 16631, acao: 'finposicaofinanceira' },
      { menuId: 5784, acao: 'finfluxodecaixa' },
      { menuId: 5760, acao: 'recagenda' },
      { menuId: 5765, acao: 'pagagenda' },
      { menuId: 5766, acao: 'pagfornecedor' },
      { menuId: 16543, acao: 'reltitulosvenc' },
    ],
  );

  await withServer(makeBaseDeps(false), async (baseUrl) => {
    const kpiRes = await fetch(`${baseUrl}/api/financial/kpis`, {
      headers: { Authorization: `Bearer ${finToken}` },
    });
    assert.equal(kpiRes.status, 200);
    const kpis = (await kpiRes.json()) as FinancialKpis;
    assert.equal(kpis.dataSourceMode, 'demo');
    assert.equal(kpis.sqlServerConfigured, false);
    assert.equal(kpis.totalReceivableOpen, 0);
    assert.equal(kpis.totalPayableOpen, 0);
    assert.equal(kpis.cashAndBankBalance, 0);
    assert.ok(kpis.message && kpis.message.includes('SQL Server'));

    for (const endpoint of FINANCIAL_ENDPOINTS.slice(1)) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        headers: { Authorization: `Bearer ${finToken}` },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        dataSourceMode: string;
        sqlServerConfigured: boolean;
        data: unknown[];
        total: number;
      };
      assert.equal(body.dataSourceMode, 'demo');
      assert.equal(body.sqlServerConfigured, false);
      assert.deepEqual(body.data, []);
      assert.equal(body.total, 0);
    }
  });
});

test('4. Com SQL Server ativo encaminha filtros, ordenação e paginação e retorna dataSourceMode=sqlserver', async () => {
  const finToken = buildTokenForGroups(
    'FIN',
    [{ grupoId: 126, nome: 'Financeiro' }],
    [
      { menuId: 16631, acao: 'finposicaofinanceira' },
      { menuId: 5784, acao: 'finfluxodecaixa' },
      { menuId: 5760, acao: 'recagenda' },
      { menuId: 5765, acao: 'pagagenda' },
      { menuId: 5766, acao: 'pagfornecedor' },
      { menuId: 16543, acao: 'reltitulosvenc' },
    ],
  );

  let capturedReceivableParams: Record<string, unknown> | null = null;
  const deps: FinancialRouterDeps = {
    ...makeBaseDeps(true),
    queryReceivables: async (params) => {
      capturedReceivableParams = params as unknown as Record<string, unknown>;
      return {
        data: [
          {
            id: 101,
            lojaId: 1,
            lojaNome: 'Alternativa',
            clienteId: 55,
            clienteNome: 'CLIENTE TESTE LTDA',
            clienteCnpjCpf: '12.345.678/0001-90',
            titulo: 'NF-1001 1/2',
            emissao: '2026-01-05',
            vencimento: '2026-02-05',
            pagamento: null,
            valorTitulo: 1250.5,
            valorPago: 250.5,
            valorDesconto: 0,
            valorAcrescimo: 0,
            saldoAberto: 1000,
            diasAtraso: 10,
            status: 'vencido',
            banco: 'Itau',
            observacao: null,
          },
        ],
        total: 1,
        summary: {
          ...emptyTitlesSummary,
          totalValorTitulo: 1250.5,
          totalValorPago: 250.5,
          totalSaldoAberto: 1000,
          totalVencido: 1000,
          totalTitulos: 1,
        },
      };
    },
  };

  await withServer(deps, async (baseUrl) => {
    const res = await fetch(
      `${baseUrl}/api/financial/receivables?page=2&pageSize=25&lojaId=1&status=vencido&startDate=2026-01-01&endDate=2026-02-28&dateField=emissao&sortBy=saldoAberto&sortDir=desc&search=TESTE`,
      { headers: { Authorization: `Bearer ${finToken}` } },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      dataSourceMode: string;
      sqlServerConfigured: boolean;
      data: Array<{ id: number; status: string }>;
      total: number;
      page: number;
      pageSize: number;
    };
    assert.equal(body.dataSourceMode, 'sqlserver');
    assert.equal(body.sqlServerConfigured, true);
    assert.equal(body.total, 1);
    assert.equal(body.page, 2);
    assert.equal(body.data[0]?.id, 101);
    assert.equal(capturedReceivableParams?.lojaId, 1);
    assert.equal(capturedReceivableParams?.dateField, 'emissao');
    assert.equal(capturedReceivableParams?.sortBy, 'saldoAberto');
    assert.equal(capturedReceivableParams?.sortDir, 'desc');
    assert.equal(capturedReceivableParams?.search, 'TESTE');
  });
});

test('5. Erros de permissão SQL ou esquema retornam mensagens amigáveis sem vazar credenciais', async () => {
  const finToken = buildTokenForGroups(
    'FIN',
    [{ grupoId: 126, nome: 'Financeiro' }],
    [{ menuId: 16631, acao: 'finposicaofinanceira' }, { menuId: 5760, acao: 'recagenda' }],
  );

  const depsPermissionErr: FinancialRouterDeps = {
    ...makeBaseDeps(true),
    queryFinancialKpis: async () => {
      throw new Error('The SELECT permission was denied on the object Receber; password=SuperSecret123');
    },
    queryReceivables: async () => {
      throw new Error("Invalid column name 'ColunaInexistente'");
    },
  };

  await withServer(depsPermissionErr, async (baseUrl) => {
    const kpiRes = await fetch(`${baseUrl}/api/financial/kpis`, {
      headers: { Authorization: `Bearer ${finToken}` },
    });
    assert.equal(kpiRes.status, 403);
    const kpiBody = (await kpiRes.json()) as { error: string };
    assert.ok(!kpiBody.error.includes('SuperSecret123'));
    assert.ok(kpiBody.error.includes('permissão'));

    const recRes = await fetch(`${baseUrl}/api/financial/receivables`, {
      headers: { Authorization: `Bearer ${finToken}` },
    });
    assert.equal(recRes.status, 500);
    const recBody = (await recRes.json()) as { error: string };
    assert.ok(!recBody.error.includes('ColunaInexistente'));
    assert.ok(recBody.error.includes('estrutura financeira'));
  });
});
