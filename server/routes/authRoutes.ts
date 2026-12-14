import { Router } from 'express';
import { isSqlServerConfigured } from '../config/env.ts';
import {
  authenticateEmergencyEnvAdmin,
  authenticateUser,
  claimInitialAdmin,
  getAppSettings,
  isInitialSetupRequired,
} from '../config/store.ts';
import {
  type AuthenticatedRequest,
  checkAuthRateLimit,
  clearAuthAttempts,
  issueSessionToken,
  registerFailedAuthAttempt,
  requireAuth,
} from '../middleware/auth.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import { authenticateWithControplan } from '../services/controplanAuthService.ts';

export const authRouter = Router();

authRouter.get('/status', (_req, res) => {
  const settings = getAppSettings();
  const controplanEnabled = isSqlServerConfigured();
  res.json({
    setupRequired: controplanEnabled ? false : isInitialSetupRequired(),
    controplanEnabled,
    appName: settings.appName,
  });
});

authRouter.post('/setup', checkAuthRateLimit, (req, res, next) => {
  try {
    if (isSqlServerConfigured()) {
      throw new HttpError(
        409,
        'A autenticação integrada ao ControPlan está ativa. Utilize seu usuário e senha do ControPlan.',
      );
    }
    if (!isInitialSetupRequired()) {
      throw new HttpError(409, 'A configuração inicial do administrador já foi concluída.');
    }
    const { username, name, password } = req.body as {
      username?: string;
      name?: string;
      password?: string;
    };

    const cleanUser = (username || 'admin').trim();
    const cleanName = (name || 'Administrador').trim();
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUser)) {
      throw new HttpError(400, 'Login inválido. Use de 3 a 32 caracteres (letras, números, ponto ou hífen).');
    }
    if (!password || password.length < 8) {
      throw new HttpError(400, 'A senha inicial deve ter pelo menos 8 caracteres.');
    }

    const user = claimInitialAdmin(cleanUser, cleanName, password);
    clearAuthAttempts(req);
    const session = issueSessionToken(user);
    res.status(201).json({ user, ...session });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', checkAuthRateLimit, async (req, res, next) => {
  try {
    const controplanEnabled = isSqlServerConfigured();
    if (!controplanEnabled && isInitialSetupRequired()) {
      throw new HttpError(409, 'Defina primeiro a senha do administrador inicial.');
    }

    const { username, password } = req.body as { username?: string; password?: string };
    if (!username || !password) {
      throw new HttpError(400, 'Informe usuário e senha.');
    }

    // 1. Contingência local administrativa via variável de ambiente (ADMIN_PASSWORD)
    const emergencyAdmin = authenticateEmergencyEnvAdmin(username, password);
    if (emergencyAdmin) {
      clearAuthAttempts(req);
      const session = issueSessionToken(emergencyAdmin);
      res.json({ user: emergencyAdmin, ...session });
      return;
    }

    // 2. Autenticação oficial pelo ControPlan quando conectado ao SQL Server
    if (controplanEnabled) {
      const result = await authenticateWithControplan(username, password);
      if (result.ok) {
        clearAuthAttempts(req);
        const session = issueSessionToken(result.user);
        res.json({ user: result.user, ...session });
        return;
      }

      if (result.reason === 'NO_WEB_PERMISSION') {
        throw new HttpError(
          403,
          'Seu usuário no ControPlan não pertence a um grupo com permissão de acesso a este portal.',
        );
      }

      if (result.reason === 'BACKEND_UNAVAILABLE') {
        throw new HttpError(
          503,
          'Não foi possível validar o acesso no servidor do ControPlan no momento. Tente novamente em instantes.',
        );
      }

      registerFailedAuthAttempt(req);
      throw new HttpError(401, 'Usuário ou senha inválidos.');
    }

    // 3. Fallback exclusivo para Modo Demonstração (sem SQL Server configurado)
    const demoUser = authenticateUser(username, password);
    if (!demoUser) {
      registerFailedAuthAttempt(req);
      throw new HttpError(401, 'Usuário ou senha inválidos.');
    }

    clearAuthAttempts(req);
    const session = issueSessionToken(demoUser);
    res.json({ user: demoUser, ...session });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});
