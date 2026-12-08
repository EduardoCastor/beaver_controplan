import { Router } from 'express';
import {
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

export const authRouter = Router();

authRouter.get('/status', (_req, res) => {
  const settings = getAppSettings();
  res.json({
    setupRequired: isInitialSetupRequired(),
    appName: settings.appName,
  });
});

authRouter.post('/setup', checkAuthRateLimit, (req, res, next) => {
  try {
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

authRouter.post('/login', checkAuthRateLimit, (req, res, next) => {
  try {
    if (isInitialSetupRequired()) {
      throw new HttpError(409, 'Defina primeiro a senha do administrador inicial.');
    }
    const { username, password } = req.body as { username?: string; password?: string };
    if (!username || !password) {
      throw new HttpError(400, 'Informe usuário e senha.');
    }

    const user = authenticateUser(username, password);
    if (!user) {
      registerFailedAuthAttempt(req);
      throw new HttpError(401, 'Usuário ou senha inválidos.');
    }

    clearAuthAttempts(req);
    const session = issueSessionToken(user);
    res.json({ user, ...session });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});
