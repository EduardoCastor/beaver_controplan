import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { apiClient, setAuthToken } from '../../services/apiClient';
import type { AuthUser } from '../../types/erp';
import { isTvRoute } from '../../utils/tvSession';

interface LoginScreenProps {
  setupRequired: boolean;
  controplanEnabled: boolean;
  appName: string;
  onAuthenticated: (user: AuthUser, session?: { token: string; expiresAt: string }) => void;
}

export function LoginScreen({
  setupRequired,
  controplanEnabled,
  appName,
  onAuthenticated,
}: LoginScreenProps) {
  const [isSetupMode, setIsSetupMode] = useState(setupRequired);
  const [username, setUsername] = useState(setupRequired ? 'admin' : '');
  const [name, setName] = useState(setupRequired ? 'Administrador' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSetupMode) {
      if (password.length < 8) {
        setError('A senha inicial do administrador deve ter pelo menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('A confirmação de senha não confere.');
        return;
      }
    }

    setLoading(true);
    try {
      const response = isSetupMode
        ? await apiClient.setupAdmin({ username, name, password })
        : await apiClient.login({ username, password });

      setAuthToken(response.token);
      setIsSetupMode(false);
      onAuthenticated(response.user, { token: response.token, expiresAt: response.expiresAt });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
        <div className="mb-6">
          <div className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100 mb-2">
            <div className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
              {isSetupMode ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-tight">{appName}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ALTERNATIVA (Loja 1) · OPD (Loja 2) · Inteligência Comercial
              </p>
              {isTvRoute() && (
                <p className="mt-2 text-xs font-medium text-sky-700 dark:text-sky-300">
                  Depois do login, esta janela abre o painel da TV.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mb-5 pb-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {isSetupMode
              ? 'Configuração Inicial do Administrador'
              : controplanEnabled
                ? 'Acesso com Usuário ControPlan'
                : 'Acesso ao Sistema'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isSetupMode
              ? 'Nenhuma senha administrativa foi definida nas variáveis de ambiente. Cadastre o administrador inicial para liberar o acesso.'
              : controplanEnabled
                ? 'Entre utilizando o mesmo nome de usuário e senha cadastrados no ControPlan da empresa.'
                : 'Informe seu usuário e senha autorizados para consultar pedidos e indicadores.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSetupMode && (
            <div>
              <label
                htmlFor="setup-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Nome Completo
              </label>
              <input
                id="setup-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-username"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Usuário
            </label>
            <input
              id="auth-username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={controplanEnabled ? 'Seu usuário do ControPlan' : 'ex.: admin'}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Senha
            </label>
            <input
              id="auth-password"
              type="password"
              required
              autoComplete={isSetupMode ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isSetupMode ? 'Mínimo de 8 caracteres' : 'Digite sua senha'}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {isSetupMode && (
            <div>
              <label
                htmlFor="setup-confirm"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Confirmar Senha
              </label>
              <input
                id="setup-confirm"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a senha"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 mt-2 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            <span>{loading ? 'Autenticando...' : isSetupMode ? 'Definir Administrador e Entrar' : 'Entrar'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
