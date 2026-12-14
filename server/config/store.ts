import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { envConfig } from './env.ts';
import type { AppSettings, AuthUser, SituacaoCategoria, UserRole } from '../../src/types/erp.ts';
import {
  DEMO_ADMIN_PERMISSIONS,
  FULL_ADMIN_PERMISSIONS,
  getRoleFallbackPermissions,
} from '../../src/utils/permissions.ts';

interface StoredUserRecord {
  id: string;
  username: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

interface PersistedState {
  adminClaimed: boolean;
  settings: AppSettings;
  users: StoredUserRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'app-state.json');

const DEFAULT_SETTINGS: AppSettings = {
  appName: 'Central de Pedidos — Alternativa & OPD',
  timezone: 'America/Sao_Paulo',
  defaultPageSize: 25,
  denseTable: true,
  darkModeDefault: false,
  showIntegrationColumns: true,
  billingStatusCodesLoja1: ['CF', 'EN'],
  stores: [
    {
      lojaId: 1,
      codigo: '01',
      nomeExibicao: 'ALTERNATIVA',
      nomeOriginalErp: 'ALTERNATIVA COM. ATACADISTA DE MAT DE CA',
      origemPrincipal: 'PRE_VENDA',
      ativa: true,
    },
    {
      lojaId: 2,
      codigo: '02',
      nomeExibicao: 'OPD',
      nomeOriginalErp: 'OPD',
      origemPrincipal: 'NOTA_VENDA',
      ativa: true,
    },
  ],
  statusOverrides: {},
};

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readState(): PersistedState {
  ensureDataDir();
  if (!fs.existsSync(STATE_FILE)) {
    const initial: PersistedState = {
      adminClaimed: false,
      settings: structuredClone(DEFAULT_SETTINGS),
      users: [],
    };
    fs.writeFileSync(STATE_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }

  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      adminClaimed: Boolean(parsed.adminClaimed),
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
        stores: parsed.settings?.stores?.length ? parsed.settings.stores : DEFAULT_SETTINGS.stores,
        billingStatusCodesLoja1: Array.isArray(parsed.settings?.billingStatusCodesLoja1)
          ? normalizeBillingStatusCodes(parsed.settings.billingStatusCodesLoja1)
          : DEFAULT_SETTINGS.billingStatusCodesLoja1,
        statusOverrides: parsed.settings?.statusOverrides || {},
      },
      users: Array.isArray(parsed.users) ? parsed.users : [],
    };
  } catch {
    return {
      adminClaimed: false,
      settings: structuredClone(DEFAULT_SETTINGS),
      users: [],
    };
  }
}

function writeState(state: PersistedState): void {
  ensureDataDir();
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

export function isInitialSetupRequired(): boolean {
  if (envConfig.adminPassword.length > 0) {
    return false;
  }
  const state = readState();
  const hasActiveAdmin = state.users.some((u) => u.role === 'admin' && u.active);
  return !state.adminClaimed && !hasActiveAdmin;
}

export function claimInitialAdmin(username: string, name: string, password: string): AuthUser {
  if (envConfig.adminPassword.length > 0) {
    throw new Error('A senha do administrador já está definida pelas variáveis de ambiente do servidor.');
  }
  const state = readState();
  if (state.adminClaimed || state.users.some((u) => u.role === 'admin' && u.active)) {
    throw new Error('O administrador inicial já foi configurado.');
  }

  const cleanUser = username.trim().toLowerCase();
  const { salt, hash } = hashPassword(password);
  const record: StoredUserRecord = {
    id: crypto.randomUUID(),
    username: cleanUser,
    name: name.trim() || 'Administrador',
    email: '',
    role: 'admin',
    active: true,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };

  state.adminClaimed = true;
  state.users.push(record);
  writeState(state);

  return toPublicUser(record);
}

export function authenticateEmergencyEnvAdmin(username: string, password: string): AuthUser | null {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser || !password) return null;
  if (envConfig.adminPassword.length === 0 || cleanUser !== envConfig.adminUsername.toLowerCase()) {
    return null;
  }
  const a = Buffer.from(password, 'utf8');
  const b = Buffer.from(envConfig.adminPassword, 'utf8');
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
    return {
      id: 'env-admin',
      username: envConfig.adminUsername,
      name: 'Administrador Principal',
      email: '',
      role: 'admin',
      active: true,
      createdAt: new Date().toISOString(),
      authSource: 'local_emergency',
      groups: ['Administração de Contingência'],
      permissions: { ...FULL_ADMIN_PERMISSIONS },
    };
  }
  return null;
}

export function authenticateUser(username: string, password: string): AuthUser | null {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser || !password) return null;

  // Variável de ambiente ADMIN_PASSWORD sempre prevalece para o admin principal
  if (envConfig.adminPassword.length > 0 && cleanUser === envConfig.adminUsername.toLowerCase()) {
    return authenticateEmergencyEnvAdmin(username, password);
  }

  const state = readState();
  const found = state.users.find((u) => u.username.toLowerCase() === cleanUser && u.active);
  if (!found) return null;

  const valid = verifyPassword(password, found.passwordSalt, found.passwordHash);
  return valid ? toPublicUser(found) : null;
}

export function listUsers(): AuthUser[] {
  const state = readState();
  const list = state.users.map(toPublicUser);
  if (envConfig.adminPassword.length > 0) {
    list.unshift({
      id: 'env-admin',
      username: envConfig.adminUsername,
      name: 'Administrador Principal (Env)',
      email: '',
      role: 'admin',
      active: true,
      createdAt: new Date().toISOString(),
      authSource: 'local_emergency',
      groups: ['Administração de Contingência'],
      permissions: { ...FULL_ADMIN_PERMISSIONS },
    });
  }
  return list;
}

export function createUser(input: {
  username: string;
  name: string;
  email?: string;
  role: UserRole;
  password: string;
}): AuthUser {
  const state = readState();
  const cleanUser = input.username.trim().toLowerCase();
  if (
    cleanUser === envConfig.adminUsername.toLowerCase() && envConfig.adminPassword.length > 0 ||
    state.users.some((u) => u.username.toLowerCase() === cleanUser)
  ) {
    throw new Error('Já existe um usuário cadastrado com este login.');
  }

  const { salt, hash } = hashPassword(input.password);
  const record: StoredUserRecord = {
    id: crypto.randomUUID(),
    username: cleanUser,
    name: input.name.trim(),
    email: (input.email || '').trim(),
    role: input.role,
    active: true,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };

  state.users.push(record);
  writeState(state);
  return toPublicUser(record);
}

export function updateUserStatus(userId: string, active: boolean, role?: UserRole): AuthUser {
  if (userId === 'env-admin') {
    throw new Error('O administrador definido via variável de ambiente não pode ser alterado pela interface.');
  }
  const state = readState();
  const idx = state.users.findIndex((u) => u.id === userId);
  if (idx === -1) {
    throw new Error('Usuário não encontrado.');
  }
  state.users[idx].active = active;
  if (role) {
    state.users[idx].role = role;
  }
  writeState(state);
  return toPublicUser(state.users[idx]);
}

export function getAppSettings(): AppSettings {
  return readState().settings;
}

export function updateAppSettings(partial: Partial<AppSettings>): AppSettings {
  const state = readState();
  const next: AppSettings = {
    ...state.settings,
    appName: typeof partial.appName === 'string' && partial.appName.trim() ? partial.appName.trim().slice(0, 80) : state.settings.appName,
    timezone: typeof partial.timezone === 'string' && partial.timezone.trim() ? partial.timezone.trim() : state.settings.timezone,
    defaultPageSize:
      typeof partial.defaultPageSize === 'number' && [10, 25, 50, 100].includes(partial.defaultPageSize)
        ? partial.defaultPageSize
        : state.settings.defaultPageSize,
    denseTable: typeof partial.denseTable === 'boolean' ? partial.denseTable : state.settings.denseTable,
    darkModeDefault: typeof partial.darkModeDefault === 'boolean' ? partial.darkModeDefault : state.settings.darkModeDefault,
    showIntegrationColumns:
      typeof partial.showIntegrationColumns === 'boolean'
        ? partial.showIntegrationColumns
        : state.settings.showIntegrationColumns,
    stores: Array.isArray(partial.stores) && partial.stores.length ? partial.stores : state.settings.stores,
    billingStatusCodesLoja1: Array.isArray(partial.billingStatusCodesLoja1)
      ? normalizeBillingStatusCodes(partial.billingStatusCodesLoja1)
      : state.settings.billingStatusCodesLoja1,
    statusOverrides:
      partial.statusOverrides && typeof partial.statusOverrides === 'object'
        ? normalizeStatusOverrides(partial.statusOverrides)
        : state.settings.statusOverrides,
  };
  state.settings = next;
  writeState(state);
  return next;
}

function normalizeBillingStatusCodes(raw: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().toUpperCase();
    if (/^[A-Z0-9_-]{1,10}$/.test(clean) && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function normalizeStatusOverrides(raw: Record<string | number, SituacaoCategoria>): Record<number, SituacaoCategoria> {
  const validCategories = new Set<SituacaoCategoria>([
    'aguardando_confirmacao',
    'aguardando_pagamento',
    'confirmado',
    'faturado',
    'cancelado',
    'devolvido',
    'outros',
  ]);
  const out: Record<number, SituacaoCategoria> = {};
  for (const [k, v] of Object.entries(raw)) {
    const id = Number(k);
    if (Number.isInteger(id) && id > 0 && validCategories.has(v)) {
      out[id] = v;
    }
  }
  return out;
}

function toPublicUser(u: StoredUserRecord): AuthUser {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    email: u.email,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    authSource: 'local_demo',
    groups: [u.role === 'admin' ? 'Administrador Local' : u.role === 'gestor' ? 'Gestor Local' : 'Consulta Local'],
    permissions:
      u.role === 'admin'
        ? { ...DEMO_ADMIN_PERMISSIONS }
        : getRoleFallbackPermissions(u.role),
  };
}
