import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import test from 'node:test';
import {
  authenticateWithControplan,
  CONTROPLAN_MAX_PASSWORD_BYTES,
  CONTROPLAN_MAX_USERNAME_BYTES,
  decryptControplanBytes,
  encryptControplanValue,
  matchesControplanField,
  type ControplanDataGateway,
  type ControplanUsuarioRow,
} from '../services/controplanAuthService.ts';
import {
  checkAuthRateLimit,
  issueSessionToken,
  registerFailedAuthAttempt,
  requireAdmin,
  requireAuth,
  requirePermission,
  verifySessionToken,
} from '../middleware/auth.ts';
import {
  resolveControplanAccess,
  type ControplanFinancialMenuInput,
} from '../../src/utils/permissions.ts';

function buildSqlCharBuffer(encrypted: Buffer, charLen: number): Buffer {
  const buf = Buffer.alloc(charLen, 0x20);
  encrypted.copy(buf, 0);
  return buf;
}

function makeFakeGateway(config: {
  users: Array<{ id: number; nome: string; senha: string }>;
  groupsByUserId: Record<number, Array<{ grupoId: number; nome: string }>>;
  financialMenusByGroupId?: Record<number, ControplanFinancialMenuInput[]>;
  vendedores?: Record<string, { vendedorId: number; vendedorNome: string; inativa: boolean }>;
  failUsers?: boolean;
  failGroups?: boolean;
  failFinancialMenus?: boolean;
}): ControplanDataGateway {
  const rows: ControplanUsuarioRow[] = config.users.map((u) => ({
    UsuarioId: u.id,
    NomeRaw: buildSqlCharBuffer(encryptControplanValue(u.nome), CONTROPLAN_MAX_USERNAME_BYTES),
    SenhaRaw: buildSqlCharBuffer(encryptControplanValue(u.senha), CONTROPLAN_MAX_PASSWORD_BYTES),
  }));

  return {
    async fetchUsuarios() {
      if (config.failUsers) throw new Error('ECONNREFUSED');
      return rows;
    },
    async fetchUserGroups(usuarioId: number) {
      if (config.failGroups) throw new Error('SELECT permission denied');
      return config.groupsByUserId[usuarioId] || [];
    },
    async fetchVisibleFinancialMenus(grupoIds: number[]) {
      if (config.failFinancialMenus) return [];
      const merged: ControplanFinancialMenuInput[] = [];
      for (const gid of grupoIds) {
        merged.push(...(config.financialMenusByGroupId?.[gid] || []));
      }
      return merged;
    },
    async fetchVendedorByLogin(normalizedLogin: string) {
      return config.vendedores?.[normalizedLogin] || null;
    },
  };
}

test('1. Criptografia XOR-9 valida exatamente os 3 registros descartáveis de diagnóstico (174, 175, 176)', () => {
  const nome174 = encryptControplanValue('AAAA').toString('hex').toUpperCase();
  const senha174 = encryptControplanValue('1111').toString('hex').toUpperCase();
  assert.equal(nome174, '485A4C4B');
  assert.equal(senha174, '382A3C3B');

  const nome175 = encryptControplanValue('TESTE').toString('hex').toUpperCase();
  const senha175 = encryptControplanValue('abc123').toString('hex').toUpperCase();
  assert.equal(nome175, '5D5E5E5E5E');
  assert.equal(senha175, '48594E3B293A');

  const nome176 = encryptControplanValue('aaaaaaaaaaaaaaaaaaaa').toString('hex').toUpperCase();
  const senha176 = encryptControplanValue('1111111111').toString('hex').toUpperCase();
  assert.equal(nome176, '485A4C4B5A48484B4C485A4C4B5A48484B4C485A');
  assert.equal(senha176, '382A3C3B2A38383B3C38');

  assert.equal(decryptControplanBytes(Buffer.from('48594E3B293A20202020', 'hex')), 'ABC123');
});

test('2. Autenticação case-insensitive e padding CHAR(20)/CHAR(10) no ControPlan', async () => {
  const gw = makeFakeGateway({
    users: [{ id: 10, nome: 'TESTE', senha: 'ABC123' }],
    groupsByUserId: { 10: [{ grupoId: 118, nome: 'Comercial' }] },
    vendedores: {
      TESTE: { vendedorId: 42, vendedorNome: 'CARLOS COMERCIAL', inativa: false },
    },
  });

  const okMixed = await authenticateWithControplan('  teste  ', 'abc123', gw);
  assert.equal(okMixed.ok, true);
  if (okMixed.ok) {
    assert.equal(okMixed.user.authSource, 'controplan');
    assert.equal(okMixed.user.controplanUserId, 10);
    assert.equal(okMixed.user.name, 'CARLOS COMERCIAL');
    assert.equal(okMixed.user.vendedorId, 42);
    assert.equal(okMixed.user.role, 'gestor');
    assert.deepEqual(okMixed.user.groups, ['Comercial']);
    assert.equal(okMixed.user.permissions?.overview, true);
    assert.equal(okMixed.user.permissions?.admin, false);
  }
});

test('3 & 4. Senha inválida e usuário inexistente/excluído do ControPlan são rejeitados', async () => {
  const gw = makeFakeGateway({
    users: [{ id: 11, nome: 'JOAO', senha: 'PASS99' }],
    groupsByUserId: { 11: [{ grupoId: 1, nome: 'Administradores' }] },
  });

  const wrongPass = await authenticateWithControplan('JOAO', 'ERRADA', gw);
  assert.deepEqual(wrongPass, { ok: false, reason: 'INVALID_CREDENTIALS' });

  const deletedEmployee = await authenticateWithControplan('EXFUNC', 'PASS99', gw);
  assert.deepEqual(deletedEmployee, { ok: false, reason: 'INVALID_CREDENTIALS' });

  const tooLongPass = await authenticateWithControplan('JOAO', '12345678901', gw);
  assert.deepEqual(tooLongPass, { ok: false, reason: 'INVALID_CREDENTIALS' });
});

test('5. Grupos bloqueados (Caixa, NFCE, Cnt_Receber) e grupo auxiliar isolado (Fechar_Inv) são negados', async () => {
  const gw = makeFakeGateway({
    users: [
      { id: 20, nome: 'OPCAIXA', senha: '123' },
      { id: 21, nome: 'OPNFCE', senha: '123' },
      { id: 22, nome: 'OPREC', senha: '123' },
      { id: 23, nome: 'OPINV', senha: '123' },
      { id: 24, nome: 'SEMGRUPO', senha: '123' },
    ],
    groupsByUserId: {
      20: [{ grupoId: 117, nome: 'Caixa' }],
      21: [{ grupoId: 124, nome: 'NFCE' }],
      22: [{ grupoId: 122, nome: 'Cnt_Receber' }],
      23: [{ grupoId: 128, nome: 'Fechar_Inv' }],
      24: [],
    },
  });

  for (const login of ['OPCAIXA', 'OPNFCE', 'OPREC', 'OPINV', 'SEMGRUPO']) {
    const res = await authenticateWithControplan(login, '123', gw);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.reason, 'NO_WEB_PERMISSION');
    }
  }
});

test('6. União de permissões para usuário com múltiplos grupos', () => {
  const caixaMaisComercial = resolveControplanAccess([
    { grupoId: 117, nome: 'Caixa' },
    { grupoId: 118, nome: 'Comercial' },
  ]);
  assert.equal(caixaMaisComercial.hasWebAccess, true);
  assert.equal(caixaMaisComercial.role, 'gestor');
  assert.equal(caixaMaisComercial.permissions.overview, true);
  assert.equal(caixaMaisComercial.permissions.orders, true);
  assert.equal(caixaMaisComercial.permissions.admin, false);

  const comprasMaisLogistica = resolveControplanAccess([
    { grupoId: 125, nome: 'Compras' },
    { grupoId: 121, nome: 'Logistica' },
  ]);
  assert.equal(comprasMaisLogistica.hasWebAccess, true);
  assert.equal(comprasMaisLogistica.permissions.orders, true);
  assert.equal(comprasMaisLogistica.permissions.productsSales, true);
  assert.equal(comprasMaisLogistica.permissions.productsStockPurchase, true);
  assert.equal(comprasMaisLogistica.permissions.export, true);
  assert.equal(comprasMaisLogistica.permissions.overview, false);
  assert.equal(comprasMaisLogistica.permissions.dashboard, false);
  assert.equal(comprasMaisLogistica.permissions.admin, false);
});

test('7 & 10 & 11. Guards de autorização HTTP, token HMAC e rejeição de sessão adulterada/ausente', async () => {
  const app = express();
  app.use(express.json());
  app.get('/api/analytics/overview', requireAuth, requirePermission('overview'), (_req, res) => res.json({ ok: true }));
  app.get('/api/analytics/sales', requireAuth, requirePermission('dashboard'), (_req, res) => res.json({ ok: true }));
  app.get('/api/orders', requireAuth, requirePermission('orders'), (_req, res) => res.json({ ok: true }));
  app.get('/api/products/sales', requireAuth, requirePermission('productsSales'), (_req, res) => res.json({ ok: true }));
  app.get('/api/products/stock', requireAuth, requirePermission('productsStockPurchase'), (_req, res) => res.json({ ok: true }));
  app.get('/api/export', requireAuth, requirePermission('export'), (_req, res) => res.json({ ok: true }));
  app.put('/api/admin/settings', requireAuth, requireAdmin, (_req, res) => res.json({ ok: true }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Sem token -> 401
    const unauth = await fetch(`${baseUrl}/api/orders`);
    assert.equal(unauth.status, 401);

    // Token adulterado -> 401
    const forged = await fetch(`${baseUrl}/api/orders`, {
      headers: { Authorization: 'Bearer fake.signature' },
    });
    assert.equal(forged.status, 401);

    // Compras: acessa products/sales, products/stock, export; bloqueado em orders, overview, dashboard, admin
    const comprasAccess = resolveControplanAccess([{ grupoId: 125, nome: 'Compras' }]);
    const comprasToken = issueSessionToken({
      id: 'cp-50',
      username: 'COMPRADOR',
      name: 'COMPRADOR',
      email: '',
      role: comprasAccess.role,
      active: true,
      createdAt: '',
      authSource: 'controplan',
      groups: comprasAccess.groupNames,
      permissions: comprasAccess.permissions,
    }).token;

    const getStatus = async (path: string, token: string) =>
      (await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } })).status;

    assert.equal(await getStatus('/api/products/sales', comprasToken), 200);
    assert.equal(await getStatus('/api/products/stock', comprasToken), 200);
    assert.equal(await getStatus('/api/export', comprasToken), 200);
    assert.equal(await getStatus('/api/orders', comprasToken), 403);
    assert.equal(await getStatus('/api/analytics/overview', comprasToken), 403);
    assert.equal(await getStatus('/api/analytics/sales', comprasToken), 403);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/settings`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${comprasToken}` },
        })
      ).status,
      403,
    );

    // Logistica: acessa orders e stock; bloqueado em products/sales e overview
    const logAccess = resolveControplanAccess([{ grupoId: 121, nome: 'Logistica' }]);
    const logToken = issueSessionToken({
      id: 'cp-51',
      username: 'LOGISTICA',
      name: 'LOGISTICA',
      email: '',
      role: logAccess.role,
      active: true,
      createdAt: '',
      authSource: 'controplan',
      groups: logAccess.groupNames,
      permissions: logAccess.permissions,
    }).token;

    assert.equal(await getStatus('/api/orders', logToken), 200);
    assert.equal(await getStatus('/api/products/stock', logToken), 200);
    assert.equal(await getStatus('/api/products/sales', logToken), 403);
    assert.equal(await getStatus('/api/analytics/overview', logToken), 403);

    // Cnt_Pagar: somente overview
    const cpAccess = resolveControplanAccess([{ grupoId: 119, nome: 'Cnt_Pagar' }]);
    const cpToken = issueSessionToken({
      id: 'cp-52',
      username: 'PAGAR',
      name: 'PAGAR',
      email: '',
      role: cpAccess.role,
      active: true,
      createdAt: '',
      authSource: 'controplan',
      groups: cpAccess.groupNames,
      permissions: cpAccess.permissions,
    }).token;
    assert.equal(await getStatus('/api/analytics/overview', cpToken), 200);
    assert.equal(await getStatus('/api/export', cpToken), 403);
    assert.equal(await getStatus('/api/orders', cpToken), 403);

    // Administradores: acesso total incluindo /api/admin/settings
    const admAccess = resolveControplanAccess([{ grupoId: 1, nome: 'Administradores' }]);
    const admToken = issueSessionToken({
      id: 'cp-1',
      username: 'DIRETOR',
      name: 'DIRETOR',
      email: '',
      role: admAccess.role,
      active: true,
      createdAt: '',
      authSource: 'controplan',
      groups: admAccess.groupNames,
      permissions: admAccess.permissions,
    }).token;
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/settings`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${admToken}` },
        })
      ).status,
      200,
    );
    assert.ok(verifySessionToken(admToken)?.permissions?.admin);
  } finally {
    server.close();
  }
});

test('8. Rate limiter bloqueia após 6 tentativas inválidas consecutivas', () => {
  const fakeReq = { ip: '203.0.113.77', socket: { remoteAddress: '203.0.113.77' } } as express.Request;
  for (let i = 0; i < 6; i += 1) {
    registerFailedAuthAttempt(fakeReq);
  }

  let blockedStatus = 0;
  const fakeRes = {
    setHeader() {
      return this;
    },
    status(code: number) {
      blockedStatus = code;
      return {
        json() {
          return undefined;
        },
      };
    },
  } as unknown as express.Response;

  let nextCalled = false;
  checkAuthRateLimit(fakeReq, fakeRes, () => {
    nextCalled = true;
  });

  assert.equal(blockedStatus, 429);
  assert.equal(nextCalled, false);
});

test('9. Indisponibilidade do SQL Server/Menu retorna BACKEND_UNAVAILABLE sem falhar com 500', async () => {
  const gwDownUsers = makeFakeGateway({ users: [], groupsByUserId: {}, failUsers: true });
  const res1 = await authenticateWithControplan('TESTE', '123', gwDownUsers);
  assert.deepEqual(res1, { ok: false, reason: 'BACKEND_UNAVAILABLE' });

  const gwDownGroups = makeFakeGateway({
    users: [{ id: 1, nome: 'TESTE', senha: '123' }],
    groupsByUserId: {},
    failGroups: true,
  });
  const res2 = await authenticateWithControplan('TESTE', '123', gwDownGroups);
  assert.deepEqual(res2, { ok: false, reason: 'BACKEND_UNAVAILABLE' });

  assert.equal(matchesControplanField(Buffer.from('485A4C4B', 'hex'), 'AAAA', 20), true);
  assert.equal(matchesControplanField(Buffer.from('485A4C4B', 'hex'), 'AAAB', 20), false);
});

test('10. Permissões financeiras derivam exclusivamente do Menu Financeiro (admin sem menu não acessa)', async () => {
  // Administradores sem nenhum item de Menu Financeiro não ganham acesso financeiro
  const adminSemMenu = resolveControplanAccess([{ grupoId: 1, nome: 'Administradores' }], []);
  assert.equal(adminSemMenu.role, 'admin');
  assert.equal(adminSemMenu.permissions.admin, true);
  assert.equal(adminSemMenu.permissions.financialOverview, false);
  assert.equal(adminSemMenu.permissions.financialReceivable, false);
  assert.equal(adminSemMenu.permissions.financialPayable, false);
  assert.equal(adminSemMenu.permissions.financialCashFlow, false);
  assert.equal(adminSemMenu.permissions.financialDelinquency, false);
  assert.equal(adminSemMenu.permissions.financialSuppliers, false);

  // Grupo Financeiro (126) com todos os menus visíveis no ControPlan
  const gw = makeFakeGateway({
    users: [
      { id: 30, nome: 'FIN', senha: '123' },
      { id: 31, nome: 'PAG', senha: '123' },
      { id: 32, nome: 'REC', senha: '123' },
    ],
    groupsByUserId: {
      30: [{ grupoId: 126, nome: 'Financeiro' }],
      31: [{ grupoId: 119, nome: 'Cnt_Pagar' }],
      32: [{ grupoId: 122, nome: 'Cnt_Receber' }],
    },
    financialMenusByGroupId: {
      126: [
        { menuId: 5784, acao: 'finfluxodecaixa' },
        { menuId: 16631, acao: 'finposicaofinanceira' },
        { menuId: 5760, acao: 'recagenda' },
        { menuId: 5765, acao: 'pagagenda' },
        { menuId: 5766, acao: 'pagfornecedor' },
        { menuId: 16543, acao: 'reltitulosvenc' },
      ],
      119: [
        { menuId: 16631, acao: 'finposicaofinanceira' },
        { menuId: 16690, acao: 'finextratodia' },
        { menuId: 5765, acao: 'pagagenda' },
        { menuId: 5766, acao: 'pagfornecedor' },
        { menuId: 16542, acao: 'relcontaspag' },
      ],
      122: [
        { menuId: 5760, acao: 'recagenda' },
        { menuId: 5761, acao: 'reccliente' },
        { menuId: 6146, acao: 'relcontasrec' },
        { menuId: 16543, acao: 'reltitulosvenc' },
      ],
    },
  });

  const finAuth = await authenticateWithControplan('FIN', '123', gw);
  assert.equal(finAuth.ok, true);
  if (finAuth.ok) {
    assert.equal(finAuth.user.permissions?.financialOverview, true);
    assert.equal(finAuth.user.permissions?.financialReceivable, true);
    assert.equal(finAuth.user.permissions?.financialPayable, true);
    assert.equal(finAuth.user.permissions?.financialCashFlow, true);
    assert.equal(finAuth.user.permissions?.financialDelinquency, true);
    assert.equal(finAuth.user.permissions?.financialSuppliers, true);
  }

  // Cnt_Pagar (119): vê Visão Geral, Contas a Pagar e Fornecedores; bloqueado em Fluxo de Caixa, CR e Inadimplência
  const pagAuth = await authenticateWithControplan('PAG', '123', gw);
  assert.equal(pagAuth.ok, true);
  if (pagAuth.ok) {
    assert.equal(pagAuth.user.permissions?.overview, true);
    assert.equal(pagAuth.user.permissions?.financialOverview, true);
    assert.equal(pagAuth.user.permissions?.financialPayable, true);
    assert.equal(pagAuth.user.permissions?.financialSuppliers, true);
    assert.equal(pagAuth.user.permissions?.financialCashFlow, false);
    assert.equal(pagAuth.user.permissions?.financialReceivable, false);
    assert.equal(pagAuth.user.permissions?.financialDelinquency, false);
  }

  // Cnt_Receber (122): acessa somente CR e Inadimplência no Financeiro; comercial continua bloqueado
  const recAuth = await authenticateWithControplan('REC', '123', gw);
  assert.equal(recAuth.ok, true);
  if (recAuth.ok) {
    assert.equal(recAuth.user.permissions?.overview, false);
    assert.equal(recAuth.user.permissions?.orders, false);
    assert.equal(recAuth.user.permissions?.financialOverview, false);
    assert.equal(recAuth.user.permissions?.financialReceivable, true);
    assert.equal(recAuth.user.permissions?.financialDelinquency, true);
    assert.equal(recAuth.user.permissions?.financialPayable, false);
    assert.equal(recAuth.user.permissions?.financialCashFlow, false);
    assert.equal(recAuth.user.permissions?.financialSuppliers, false);
  }
});

test('11. Falha na leitura de Menu Financeiro mantém login comercial e fecha rotas financeiras no HTTP', async () => {
  const gwFallback = makeFakeGateway({
    users: [{ id: 40, nome: 'VENDEDOR', senha: '123' }],
    groupsByUserId: { 40: [{ grupoId: 118, nome: 'Comercial' }] },
    failFinancialMenus: true,
  });

  const res = await authenticateWithControplan('VENDEDOR', '123', gwFallback);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.user.permissions?.orders, true);
    assert.equal(res.user.permissions?.financialOverview, false);
    assert.equal(res.user.permissions?.financialCashFlow, false);
  }

  const app = express();
  app.get('/api/financial/overview', requireAuth, requirePermission('financialOverview'), (_req, res2) =>
    res2.json({ ok: true }),
  );
  app.get('/api/financial/cash-flow', requireAuth, requirePermission('financialCashFlow'), (_req, res2) =>
    res2.json({ ok: true }),
  );
  app.get('/api/financial/receivables', requireAuth, requirePermission('financialReceivable'), (_req, res2) =>
    res2.json({ ok: true }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Admin sem Menu Financeiro recebe 403 nas rotas financeiras
    const adminNoFin = resolveControplanAccess([{ grupoId: 1, nome: 'Administradores' }], []);
    const adminToken = issueSessionToken({
      id: 'cp-admin-nofin',
      username: 'ADMIN',
      name: 'ADMIN',
      email: '',
      role: adminNoFin.role,
      active: true,
      createdAt: '',
      authSource: 'controplan',
      groups: adminNoFin.groupNames,
      permissions: adminNoFin.permissions,
    }).token;

    assert.equal(
      (await fetch(`${baseUrl}/api/financial/overview`, { headers: { Authorization: `Bearer ${adminToken}` } })).status,
      403,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/financial/cash-flow`, { headers: { Authorization: `Bearer ${adminToken}` } })).status,
      403,
    );

    // Usuário com CR apenas recebe 200 em receivables e 403 em cash-flow
    const recOnly = resolveControplanAccess([{ grupoId: 122, nome: 'Cnt_Receber' }], [
      { menuId: 5760, acao: 'recagenda' },
      { menuId: 16543, acao: 'reltitulosvenc' },
    ]);
    const recToken = issueSessionToken({
      id: 'cp-rec',
      username: 'REC',
      name: 'REC',
      email: '',
      role: recOnly.role,
      active: true,
      createdAt: '',
      authSource: 'controplan',
      groups: recOnly.groupNames,
      permissions: recOnly.permissions,
    }).token;

    assert.equal(
      (await fetch(`${baseUrl}/api/financial/receivables`, { headers: { Authorization: `Bearer ${recToken}` } })).status,
      200,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/financial/cash-flow`, { headers: { Authorization: `Bearer ${recToken}` } })).status,
      403,
    );
  } finally {
    server.close();
  }
});
