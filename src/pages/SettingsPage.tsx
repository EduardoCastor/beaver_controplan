import { useEffect, useState, type FormEvent } from 'react';
import { Database, Save, UserPlus } from 'lucide-react';
import { apiClient } from '../services/apiClient';
import type {
  AppSettings,
  AuthUser,
  CatalogosMeta,
  SituacaoCategoria,
  UserRole,
} from '../types/erp';

interface SettingsPageProps {
  user: AuthUser;
  settings: AppSettings;
  catalogs: CatalogosMeta | null;
  controplanEnabled?: boolean;
  onSettingsUpdated: (next: AppSettings) => void;
  onRefreshCatalogs: () => Promise<void>;
}

const CATEGORIA_OPTIONS: Array<{ value: SituacaoCategoria; label: string }> = [
  { value: 'aguardando_confirmacao', label: 'Aguardando confirmação' },
  { value: 'aguardando_pagamento', label: 'Aguardando pagamento' },
  { value: 'confirmado', label: 'Confirmado' },
  { value: 'faturado', label: 'Faturado' },
  { value: 'cancelado', label: 'Cancelado' },
  { value: 'devolvido', label: 'Devolvido' },
  { value: 'outros', label: 'Outros' },
];

export function SettingsPage({
  user,
  settings,
  catalogs,
  controplanEnabled = false,
  onSettingsUpdated,
  onRefreshCatalogs,
}: SettingsPageProps) {
  const isAdmin = user.role === 'admin';
  const [form, setForm] = useState<AppSettings>(() => structuredClone(settings));
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [sqlTesting, setSqlTesting] = useState(false);
  const [sqlDiagnostic, setSqlDiagnostic] = useState<{
    configured: boolean;
    reachable: boolean;
    message: string;
    serverTime?: string;
    controplanReachable?: boolean;
    controplanMessage?: string;
  } | null>(null);

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [newUsername, setNewUsername] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('consulta');
  const [newPassword, setNewPassword] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);

  useEffect(() => {
    setForm(structuredClone(settings));
  }, [settings]);

  useEffect(() => {
    if (isAdmin) {
      void apiClient
        .listUsers()
        .then((res) => setUsers(res.users))
        .catch(() => {
          // silently handled
        });
    }
  }, [isAdmin]);

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setSaveMessage(null);
    setError(null);
    try {
      const res = await apiClient.updateSettings(form);
      onSettingsUpdated(res.settings);
      await onRefreshCatalogs();
      setSaveMessage('Configurações salvas no servidor com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestSql() {
    if (!isAdmin) return;
    setSqlTesting(true);
    setError(null);
    try {
      const diag = await apiClient.testSqlConnection();
      setSqlDiagnostic(diag);
      await onRefreshCatalogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao testar conexão com a base da empresa.');
    } finally {
      setSqlTesting(false);
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setCreatingUser(true);
    setError(null);
    try {
      const res = await apiClient.createUser({
        username: newUsername,
        name: newName,
        email: newEmail,
        role: newRole,
        password: newPassword,
      });
      setUsers((prev) => [...prev, res.user]);
      setNewUsername('');
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('consulta');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar usuário.');
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleToggleUser(target: AuthUser) {
    if (!isAdmin) return;
    setError(null);
    try {
      const res = await apiClient.updateUserStatus(target.id, { active: !target.active });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar usuário.');
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {!isAdmin && (
        <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
          Seu perfil atual ({user.role}) possui acesso de leitura às configurações. Apenas administradores podem salvar alterações.
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {saveMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300">
          {saveMessage}
        </div>
      )}

      {/* Diagnóstico da Base de Dados */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Conexão com a Base de Dados da Empresa (Somente Leitura)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Acesso configurado de forma segura no servidor para consulta de pedidos e clientes sem risco de alteração.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              disabled={sqlTesting}
              onClick={() => void handleTestSql()}
              className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{sqlTesting ? 'Testando...' : 'Testar Conexão'}</span>
            </button>
          )}
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
          <div>
            <strong>Status atual:</strong>{' '}
            {sqlDiagnostic
              ? sqlDiagnostic.message
              : catalogs?.sqlServerMessage || 'Verificando estado...'}
          </div>
          {sqlDiagnostic?.controplanMessage && (
            <div className="mt-1 text-slate-600 dark:text-slate-400">
              <strong>Autenticação ControPlan:</strong> {sqlDiagnostic.controplanMessage}
            </div>
          )}
          {sqlDiagnostic?.serverTime && (
            <div className="mt-1 font-mono text-slate-500">
              Horário do servidor: {sqlDiagnostic.serverTime}
            </div>
          )}
        </div>
      </section>

      {/* Preferências Gerais & Lojas */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5"
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Preferências Gerais, Lojas e Visualização
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Nome da Aplicação
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={form.appName}
              onChange={(e) => setForm((f) => ({ ...f, appName: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Registros por Página
            </label>
            <select
              disabled={!isAdmin}
              value={form.defaultPageSize}
              onChange={(e) => setForm((f) => ({ ...f, defaultPageSize: Number(e.target.value) }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs disabled:opacity-60"
            >
              <option value={10}>10 registros</option>
              <option value={25}>25 registros</option>
              <option value={50}>50 registros</option>
              <option value={100}>100 registros</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Fuso Horário
            </label>
            <select
              disabled={!isAdmin}
              value={form.timezone}
              onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs disabled:opacity-60"
            >
              <option value="America/Sao_Paulo">America/Sao_Paulo (Brasília)</option>
              <option value="America/Manaus">America/Manaus</option>
              <option value="UTC">UTC</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex flex-wrap items-center gap-5 pt-4">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={form.denseTable}
                onChange={(e) => setForm((f) => ({ ...f, denseTable: e.target.checked }))}
              />
              <span>Tabela compacta (monitores ERP)</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={form.showIntegrationColumns}
                onChange={(e) =>
                  setForm((f) => ({ ...f, showIntegrationColumns: e.target.checked }))
                }
              />
              <span>Exibir coluna de sincronização externa na lista de pedidos</span>
            </label>
          </div>
        </div>

        {/* Lojas */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Identificação das Lojas Integradas
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {form.stores.map((st, idx) => (
              <div
                key={st.lojaId}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2"
              >
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Loja {st.lojaId} · Origem: {st.origemPrincipal === 'PRE_VENDA' ? 'Pré-Vendas' : 'Vendas Diretas'}
                </div>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={st.nomeExibicao}
                  onChange={(e) =>
                    setForm((f) => {
                      const next = [...f.stores];
                      next[idx] = { ...next[idx], nomeExibicao: e.target.value };
                      return { ...f, stores: next };
                    })
                  }
                  className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs disabled:opacity-60"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Critério de Faturamento da Loja 1 */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Critério de Faturamento Padrão — Loja 1 (ALTERNATIVA)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Defina quais situações comerciais são consideradas como faturamento efetivo nos painéis gerenciais. Pedidos cancelados ou devolvidos são excluídos automaticamente.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({ ...f, billingStatusCodesLoja1: ['CF', 'EN'] }))
                }
                className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Restaurar padrão (CF e EN)
              </button>
            )}
          </div>

          <div className="text-[11px] text-slate-600 dark:text-slate-400">
            Selecionados atualmente:{' '}
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
              {form.billingStatusCodesLoja1?.length
                ? form.billingStatusCodesLoja1.join(', ')
                : 'Nenhum'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {(catalogs?.statusCatalogo || [])
              .filter((st) => !['CN', 'CE', 'DV', 'AD'].includes(st.cdStatus.toUpperCase()))
              .map((st) => {
                const code = st.cdStatus.toUpperCase();
                const checked = (form.billingStatusCodesLoja1 || []).includes(code);
                return (
                  <label
                    key={st.statusId}
                    className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-700'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950'
                    } ${!isAdmin ? 'opacity-65 cursor-not-allowed' : ''}`}
                  >
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={checked}
                      onChange={() => {
                        setForm((f) => {
                          const current = new Set(f.billingStatusCodesLoja1 || []);
                          if (current.has(code)) current.delete(code);
                          else current.add(code);
                          return { ...f, billingStatusCodesLoja1: Array.from(current) };
                        });
                      }}
                    />
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {code}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400 truncate">
                      {st.dsStatus}
                    </span>
                  </label>
                );
              })}
          </div>
        </div>

        {/* Classificação dinâmica de dbo.status */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Classificação Dinâmica de Situações dos Pedidos
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Carregada diretamente do cadastro comercial da empresa. Ajuste aqui caso alguma situação mude de interpretação nos painéis.
            </p>
          </div>

          <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                <tr>
                  <th className="py-2 px-3 font-medium">ID</th>
                  <th className="py-2 px-3 font-medium">Sigla</th>
                  <th className="py-2 px-3 font-medium">Descrição da Situação</th>
                  <th className="py-2 px-3 font-medium">Classificação Comercial</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(catalogs?.statusCatalogo || []).map((st) => {
                  const currentVal = form.statusOverrides[st.statusId] || st.categoria;
                  return (
                    <tr key={st.statusId}>
                      <td className="py-2 px-3 font-mono tabular-nums">{st.statusId}</td>
                      <td className="py-2 px-3 font-mono font-semibold">{st.cdStatus}</td>
                      <td className="py-2 px-3">{st.dsStatus}</td>
                      <td className="py-1.5 px-3">
                        <select
                          disabled={!isAdmin}
                          value={currentVal}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              statusOverrides: {
                                ...f.statusOverrides,
                                [st.statusId]: e.target.value as SituacaoCategoria,
                              },
                            }))
                          }
                          className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs disabled:opacity-60"
                        >
                          {CATEGORIA_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {isAdmin && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Salvando...' : 'Salvar Configurações'}</span>
            </button>
          </div>
        )}
      </form>

      {/* Usuários Autorizados */}
      {isAdmin && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Usuários e Permissões de Acesso
            </h2>
            {controplanEnabled && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Integrado ao ControPlan
              </span>
            )}
          </div>

          {controplanEnabled ? (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
              <p className="font-medium text-slate-900 dark:text-slate-100">
                O ControPlan é a fonte oficial de usuários, senhas e grupos de acesso.
              </p>
              <p>
                Novos funcionários, alterações de senha, mudanças de grupo ou exclusões de ex-colaboradores devem ser realizados diretamente no ControPlan e passam a valer imediatamente neste portal.
              </p>
            </div>
          ) : (
            <>
              <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Login
              </label>
              <input
                type="text"
                required
                placeholder="ex.: compras"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nome
              </label>
              <input
                type="text"
                required
                placeholder="Nome completo"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Perfil
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                <option value="consulta">Consulta</option>
                <option value="gestor">Gestor</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Senha (mín. 8)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={creatingUser}
              className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </form>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Login</th>
                  <th className="py-2.5 px-3 font-medium">Nome</th>
                  <th className="py-2.5 px-3 font-medium">Perfil</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-3 font-mono font-medium">{u.username}</td>
                    <td className="py-2.5 px-3">{u.name}</td>
                    <td className="py-2.5 px-3 capitalize">{u.role}</td>
                    <td className="py-2.5 px-3">
                      <span className={u.active ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-red-600'}>
                        {u.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {u.id !== 'env-admin' ? (
                        <button
                          type="button"
                          onClick={() => void handleToggleUser(u)}
                          className="text-xs font-medium underline underline-offset-2 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                        >
                          {u.active ? 'Desativar' : 'Ativar'}
                        </button>
                      ) : (
                        <span className="text-slate-400">Via Env</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
