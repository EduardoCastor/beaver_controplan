import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { envConfig } from '../config/env.ts';
import type {
  AppPermissions,
  AuthSource,
  AuthUser,
  PermissionKey,
  UserRole,
} from '../../src/types/erp.ts';
import { EMPTY_PERMISSIONS, getRoleFallbackPermissions, hasPermission } from '../../src/utils/permissions.ts';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

interface TokenPayload {
  id: string;
  username: string;
  name: string;
  email: string;
  role: UserRole;
  authSource?: AuthSource;
  controplanUserId?: number;
  groups?: string[];
  permissions?: AppPermissions;
  vendedorId?: number | null;
  vendedorNome?: string | null;
  exp: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 horas

export function issueSessionToken(user: AuthUser): { token: string; expiresAt: string } {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload: TokenPayload = {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email,
    role: user.role,
    authSource: user.authSource,
    controplanUserId: user.controplanUserId,
    groups: user.groups,
    permissions: user.permissions,
    vendedorId: user.vendedorId ?? null,
    vendedorNome: user.vendedorNome ?? null,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', envConfig.authSecret).update(encoded).digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifySessionToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', envConfig.authSecret).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return {
      id: payload.id,
      username: payload.username,
      name: payload.name,
      email: payload.email || '',
      role: payload.role,
      active: true,
      createdAt: '',
      authSource: payload.authSource,
      controplanUserId: payload.controplanUserId,
      groups: Array.isArray(payload.groups) ? payload.groups : [],
      permissions: {
        ...EMPTY_PERMISSIONS,
        ...(payload.permissions || getRoleFallbackPermissions(payload.role)),
      },
      vendedorId: payload.vendedorId ?? null,
      vendedorNome: payload.vendedorNome ?? null,
    };
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Sessão não autenticada. Faça login para continuar.' });
    return;
  }
  const user = verifySessionToken(match[1]);
  if (!user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return;
  }
  req.user = user;
  next();
}

export function requirePermission(required: PermissionKey | PermissionKey[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Sessão não autenticada.' });
      return;
    }
    if (!hasPermission(req.user, required)) {
      res.status(403).json({
        error: 'Você não possui permissão para acessar este módulo.',
      });
      return;
    }
    next();
  };
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Sessão não autenticada.' });
    return;
  }
  if (!hasPermission(req.user, 'admin')) {
    res.status(403).json({ error: 'Permissão negada. Apenas administradores podem alterar esta configuração.' });
    return;
  }
  next();
}

// Rate limiter em memória para proteger login contra força bruta
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 6;
const WINDOW_MS = 15 * 60 * 1000;

export function checkAuthRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = loginAttempts.get(ip);

  if (entry && entry.resetAt > now && entry.count >= MAX_ATTEMPTS) {
    const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `Muitas tentativas de autenticação. Aguarde ${Math.ceil(retryAfterSec / 60)} minuto(s) e tente novamente.`,
    });
    return;
  }

  if (entry && entry.resetAt <= now) {
    loginAttempts.delete(ip);
  }
  next();
}

export function registerFailedAuthAttempt(req: Request): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearAuthAttempts(req: Request): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  loginAttempts.delete(ip);
}
