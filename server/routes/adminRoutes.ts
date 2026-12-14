import { Router } from 'express';
import {
  createUser,
  getAppSettings,
  listUsers,
  updateAppSettings,
  updateUserStatus,
} from '../config/store.ts';
import { testSqlConnection } from '../db/sqlServerClient.ts';
import { requireAdmin, requireAuth } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import { clearAnalyticsCache } from '../services/analyticsService.ts';
import { checkControplanMenuReadAccess } from '../services/controplanAuthService.ts';
import type { AppSettings, UserRole } from '../../src/types/erp.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth);

adminRouter.get('/settings', (_req, res) => {
  res.json({ settings: getAppSettings() });
});

adminRouter.put('/settings', requireAdmin, (req, res, next) => {
  try {
    const body = req.body as Partial<AppSettings>;
    const updated = updateAppSettings(body);
    clearAnalyticsCache();
    res.json({ settings: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', requireAdmin, (_req, res) => {
  res.json({ users: listUsers() });
});

adminRouter.post('/users', requireAdmin, (req, res, next) => {
  try {
    const { username, name, email, role, password } = req.body as {
      username?: string;
      name?: string;
      email?: string;
      role?: UserRole;
      password?: string;
    };

    if (!username || !/^[a-zA-Z0-9._-]{3,32}$/.test(username.trim())) {
      throw new HttpError(400, 'Login inválido. Use 3 a 32 caracteres sem espaços.');
    }
    if (!name || name.trim().length < 2) {
      throw new HttpError(400, 'Informe o nome completo do usuário.');
    }
    if (!password || password.length < 8) {
      throw new HttpError(400, 'A senha deve possuir no mínimo 8 caracteres.');
    }
    const validRole: UserRole = role === 'admin' || role === 'gestor' ? role : 'consulta';

    const created = createUser({
      username: username.trim(),
      name: name.trim(),
      email: email?.trim(),
      role: validRole,
      password,
    });
    res.status(201).json({ user: created });
  } catch (err) {
    if (err instanceof Error && err.message.includes('Já existe')) {
      next(new HttpError(409, err.message));
      return;
    }
    next(err);
  }
});

adminRouter.patch('/users/:id', requireAdmin, (req, res, next) => {
  try {
    const { active, role } = req.body as { active?: boolean; role?: UserRole };
    if (typeof active !== 'boolean') {
      throw new HttpError(400, 'Informe o estado ativo (true/false).');
    }
    const validRole: UserRole | undefined =
      role === 'admin' || role === 'gestor' || role === 'consulta' ? role : undefined;

    const updated = updateUserStatus(req.params.id, active, validRole);
    res.json({ user: updated });
  } catch (err) {
    if (err instanceof Error) {
      next(new HttpError(400, err.message));
      return;
    }
    next(err);
  }
});

adminRouter.post('/test-sql', requireAdmin, async (_req, res, next) => {
  try {
    const diagnostic = await testSqlConnection();
    const controplan = diagnostic.reachable ? await checkControplanMenuReadAccess() : null;
    res.json({
      ...diagnostic,
      controplanReachable: controplan?.reachable ?? false,
      controplanMessage: controplan?.message,
    });
  } catch (err) {
    next(err);
  }
});
