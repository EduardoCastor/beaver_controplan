# Central de Consulta e Gestão de Pedidos de Venda (Alternativa & OPD)

Aplicação web corporativa desenvolvida para consultar, analisar e exportar pedidos de venda armazenados no **Microsoft SQL Server** do ERP comercial, atendendo às lojas **Loja 1 — ALTERNATIVA** (`lojaID = 1`) e **Loja 2 — OPD** (`lojaID = 2`) sem duplicidade e em modo **estritamente somente leitura**.

---

## 1. Arquitetura do Sistema

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons.
- **Backend:** Node.js + Express 4 (`server.ts`), driver oficial `mssql` com pool de conexões e `readOnlyIntent: true`, exportação real em Excel (`.xlsx` via `exceljs`) e CSV UTF-8 BOM.
- **Banco de Dados:** Microsoft SQL Server existente (acesso exclusivamente `SELECT` no backend — o navegador nunca se conecta ao banco).
- **Segurança:**
  - Autenticação com tokens Bearer assinados (`HMAC-SHA256`) mantidos em memória JS;
  - Hash de senhas com `crypto.scryptSync` + salt aleatório;
  - Limitação de tentativas de login (HTTP 429);
  - Consultas 100% parametrizadas contra SQL Injection;
  - Credenciais isoladas exclusivamente em variáveis de ambiente do servidor.

### Consolidação Híbrida sem Duplicidade

- **Loja 1 (`ALTERNATIVA`):** origem principal em `dbo.PreVendaNota` (itens em `dbo.PreVendaProd`, pagamentos em `dbo.PreVendaPgto`, marketplace em `dbo.DetalheSite`). Quando existir `PreVendaNota.NotaVendaId`, os dados de `dbo.NotaVenda` e `dbo.NotaFiscal` são exibidos de forma complementar sem gerar segundo pedido.
- **Loja 2 (`OPD`):** origem principal em `dbo.NotaVenda` (itens em `dbo.NotaVendaProd`, pagamentos em `dbo.NotaVendaPgto`), com filtro `NOT EXISTS` em `dbo.PreVendaNota` para eliminar duplicidade histórica.
- **Cancelamentos reais:** detectados por `dt_cancela IS NOT NULL` ou status `CN`/`CE` de `dbo.status` (cobrindo o comportamento de `dbo.NotaVenda`, onde notas canceladas mantêm `Statusid = 10 CF`).
- **Identificador lógico único:** `<lojaId>-<PRE_VENDA|NOTA_VENDA>-<idOriginal>`.

---

## 2. Estrutura do Projeto

```text
├── server.ts                          # Servidor Express + Vite middleware / dist
├── server/
│   ├── config/
│   │   ├── env.ts                     # Leitura de variáveis de ambiente
│   │   └── store.ts                   # Configurações e usuários (data/app-state.json)
│   ├── db/
│   │   ├── sqlServerClient.ts         # Pool mssql somente leitura e diagnóstico
│   │   ├── statusClassifier.ts        # Classificação dinâmica de dbo.status
│   │   ├── demoRepository.ts          # Modo Demonstração quando DB_HOST não está acessível
│   │   └── queries/
│   │       └── ordersSql.ts           # Queries SQL parametrizadas (Loja 1 + Loja 2)
│   ├── middleware/
│   │   ├── auth.ts                    # Verificação Bearer, RBAC e rate limit
│   │   └── errorHandler.ts            # Tratamento centralizado sem vazar credenciais
│   ├── routes/                        # authRoutes, orderRoutes, dashboardRoutes, exportRoutes, adminRoutes
│   ├── services/                      # orderService, exportService (.xlsx / .csv)
│   └── utils/filterParser.ts          # Validação e sanitização de parâmetros
└── src/
    ├── types/erp.ts                   # Contratos TypeScript compartilhados
    ├── services/apiClient.ts          # Cliente REST tipado
    ├── utils/formatters.ts            # Formatação BRL, CPF/CNPJ, fuso America/Sao_Paulo
    ├── components/                    # ErpShell, LoginScreen, ErpCharts, OrderDetailDrawer
    └── pages/                         # DashboardPage, OrdersPage, SettingsPage
```

---

## 3. Configuração do SQL Server (Conta Somente Leitura)

Crie um login dedicado com permissão exclusiva de `SELECT` nas tabelas utilizadas pela consulta:

```sql
USE [master];
CREATE LOGIN [consulta_pedidos_ro] WITH PASSWORD = 'SUBSTITUA_POR_SENHA_FORTE', CHECK_POLICY = ON;
GO
USE [SEU_BANCO_ERP];
CREATE USER [consulta_pedidos_ro] FOR LOGIN [consulta_pedidos_ro];

GRANT SELECT ON dbo.PreVendaNota   TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.PreVendaProd   TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.PreVendaPgto   TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.DetalheSite    TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.NotaVenda      TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.NotaVendaProd  TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.NotaVendaPgto  TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.NotaFiscal     TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.SituacaoSefaz  TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.cliente        TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.telefone       TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.cep            TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.Bairro         TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.cidade         TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.UF             TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.Pais           TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.Produto        TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.produto_grade  TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.ProdutoEan     TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.Unidade        TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.Marca          TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.vendedor       TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.loja           TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.Modalidade     TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.status         TO [consulta_pedidos_ro];
GRANT SELECT ON dbo.fornecedor     TO [consulta_pedidos_ro];
GO
```

---

## 4. Variáveis de Ambiente

Copie `.env.example` para `.env` no servidor que possui acesso de rede ao SQL Server:

- `DB_HOST`: IP ou hostname do SQL Server
- `DB_PORT`: Porta TCP (padrão `1433`)
- `DB_NAME`: Nome do banco comercial
- `DB_USER` / `DB_PASSWORD`: Usuário somente leitura criado acima
- `DB_ENCRYPT` / `DB_TRUST_SERVER_CERTIFICATE`: Conforme certificado TLS da instância
- `ADMIN_USERNAME` / `ADMIN_PASSWORD`: Credencial inicial do administrador (se `ADMIN_PASSWORD` estiver vazio, a tela inicial exibe o cadastro seguro do primeiro administrador)
- `AUTH_SECRET`: Chave secreta longa para assinatura dos tokens de sessão
- `PORT`: Porta HTTP do servidor (padrão `3000`)

> **Modo Demonstração:** Caso `DB_HOST` esteja vazio ou o ambiente de preview não alcance a rede privada do SQL Server, a aplicação opera automaticamente com um conjunto de dados ilustrativo identificado claramente na interface, sem simular conexão real.

---

## 5. Instalação, Execução Local e Implantação

```bash
# 1. Instalar dependências
npm install

# 2. Configurar .env com os dados do servidor SQL Server
cp .env.example .env

# 3. Executar em desenvolvimento (porta 3000)
npm run dev

# 4. Validar tipagem e gerar build de produção
npm run lint
npm run build

# 5. Executar em produção (Node.js 22+)
NODE_ENV=production npm start
```

---

## 6. Preparação para Futura Integração API / n8n

A tipagem (`PedidoIntegracaoInfo`), a listagem de pedidos e a aba **Dados Gerais** já contemplam os campos previstos para sincronização externa (`NAO_CONFIGURADO`, `PENDENTE`, `PROCESSANDO`, `ENVIADO`, `ERRO`, `ATUALIZADO`, `CANCELADO_DESTINO`, identificador de destino, data e mensagem de retorno). Nenhuma chamada externa ou alteração no banco comercial é executada nesta versão.
