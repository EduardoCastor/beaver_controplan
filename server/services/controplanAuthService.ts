import crypto from 'node:crypto';
import sqlLib from 'mssql';
import { getSqlPool } from '../db/sqlServerClient.ts';
import type { AuthUser } from '../../src/types/erp.ts';
import {
  resolveControplanAccess,
  type ControplanFinancialMenuInput,
  type ControplanGroupInput,
} from '../../src/utils/permissions.ts';

// Chave XOR de 9 bytes identificada na tabela Menu.dbo.Usuario do ControPlan
const CONTROPLAN_XOR_KEY = Buffer.from([0x09, 0x1b, 0x0d, 0x0a, 0x1b, 0x09, 0x09, 0x0a, 0x0d]);

export const CONTROPLAN_MAX_USERNAME_BYTES = 20;
export const CONTROPLAN_MAX_PASSWORD_BYTES = 10;

export function normalizeControplanCredential(value: string): string {
  return value.trim().toUpperCase();
}

export function encryptControplanValue(plainText: string): Buffer {
  const normalized = normalizeControplanCredential(plainText);
  const raw = Buffer.from(normalized, 'latin1');
  const out = Buffer.allocUnsafe(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    out[i] = raw[i] ^ CONTROPLAN_XOR_KEY[i % CONTROPLAN_XOR_KEY.length];
  }
  return out;
}

export function decryptControplanBytes(cipherBytes: Buffer): string {
  // Remove espaços finais não criptografados de campos CHAR(N)
  let end = cipherBytes.length;
  while (end > 0 && (cipherBytes[end - 1] === 0x20 || cipherBytes[end - 1] === 0x00)) {
    end -= 1;
  }
  const out = Buffer.allocUnsafe(end);
  for (let i = 0; i < end; i += 1) {
    out[i] = cipherBytes[i] ^ CONTROPLAN_XOR_KEY[i % CONTROPLAN_XOR_KEY.length];
  }
  return out.toString('latin1');
}

function padRightSpace(buf: Buffer, targetLength: number): Buffer {
  if (buf.length === targetLength) return buf;
  if (buf.length < targetLength) {
    const padded = Buffer.alloc(targetLength, 0x20);
    buf.copy(padded, 0);
    return padded;
  }
  return buf.subarray(0, targetLength);
}

export function matchesControplanField(
  rawColumnBytes: Buffer,
  plainTextInput: string,
  maxFieldBytes: number,
): boolean {
  const normalized = normalizeControplanCredential(plainTextInput);
  if (!normalized) return false;

  const inputBytes = Buffer.from(normalized, 'latin1');
  if (inputBytes.length === 0 || inputBytes.length > maxFieldBytes) {
    return false;
  }

  // Rejeita caso a coluna do banco tenha dados além de maxFieldBytes que não sejam espaços/nulos
  for (let i = maxFieldBytes; i < rawColumnBytes.length; i += 1) {
    if (rawColumnBytes[i] !== 0x20 && rawColumnBytes[i] !== 0x00) {
      return false;
    }
  }

  const encryptedInput = encryptControplanValue(normalized);
  const expectedPadded = padRightSpace(encryptedInput, maxFieldBytes);
  const actualPadded = padRightSpace(rawColumnBytes, maxFieldBytes);

  return crypto.timingSafeEqual(actualPadded, expectedPadded);
}

export interface ControplanUsuarioRow {
  UsuarioId: number;
  NomeRaw: Buffer;
  SenhaRaw: Buffer;
}

export interface ControplanVendedorMatch {
  vendedorId: number;
  vendedorNome: string;
  inativa: boolean;
}

export interface ControplanDataGateway {
  fetchUsuarios: () => Promise<ControplanUsuarioRow[]>;
  fetchUserGroups: (usuarioId: number) => Promise<ControplanGroupInput[]>;
  fetchVisibleFinancialMenus?: (grupoIds: number[]) => Promise<ControplanFinancialMenuInput[]>;
  fetchVendedorByLogin: (normalizedLogin: string) => Promise<ControplanVendedorMatch | null>;
}

const defaultControplanGateway: ControplanDataGateway = {
  async fetchUsuarios(): Promise<ControplanUsuarioRow[]> {
    const pool = await getSqlPool();
    const result = await pool.request().query<{
      UsuarioId: number;
      NomeRaw: Buffer | null;
      SenhaRaw: Buffer | null;
    }>(`
      SELECT
        UsuarioId,
        CAST(Nome AS VARBINARY(20)) AS NomeRaw,
        CAST(Senha AS VARBINARY(10)) AS SenhaRaw
      FROM Menu.dbo.Usuario;
    `);
    return result.recordset
      .filter((r) => Buffer.isBuffer(r.NomeRaw) && Buffer.isBuffer(r.SenhaRaw))
      .map((r) => ({
        UsuarioId: r.UsuarioId,
        NomeRaw: r.NomeRaw as Buffer,
        SenhaRaw: r.SenhaRaw as Buffer,
      }));
  },

  async fetchUserGroups(usuarioId: number): Promise<ControplanGroupInput[]> {
    const pool = await getSqlPool();
    const result = await pool
      .request()
      .input('usuarioId', sqlLib.Int, usuarioId)
      .query<{ GrupoId: number; Nome: string }>(`
        SELECT
          g.GrupoId,
          RTRIM(g.Ds_Grupo) AS Nome
        FROM Menu.dbo.UsuarioGrupo ug
        INNER JOIN Menu.dbo.Grupo g ON g.GrupoId = ug.GrupoId
        WHERE ug.UsuarioId = @usuarioId
        ORDER BY g.GrupoId;
      `);
    return result.recordset.map((g) => ({
      grupoId: Number(g.GrupoId),
      nome: (g.Nome || '').trim(),
    }));
  },

  async fetchVisibleFinancialMenus(grupoIds: number[]): Promise<ControplanFinancialMenuInput[]> {
    const validIds = Array.from(new Set(grupoIds.filter((id) => Number.isInteger(id) && id > 0)));
    if (validIds.length === 0) return [];

    try {
      const pool = await getSqlPool();
      const request = pool.request();
      const placeholders = validIds.map((gid, index) => {
        const paramName = `gid${index}`;
        request.input(paramName, sqlLib.Int, gid);
        return `@${paramName}`;
      });

      const result = await request.query<{
        MenuId: number;
        Acao: string | null;
        Caption: string | null;
      }>(`
        SELECT DISTINCT
          m.MenuId,
          LOWER(RTRIM(ISNULL(m.Acao, ''))) AS Acao,
          RTRIM(ISNULL(m.Caption, '')) AS Caption
        FROM Menu.dbo.GrupoMenu gm
        INNER JOIN Menu.dbo.Menu m ON m.MenuId = gm.MenuId
        WHERE gm.GrupoId IN (${placeholders.join(', ')})
          AND ISNULL(gm.Visivel, 0) = 1
          AND m.SistemaId = 17;
      `);

      return result.recordset.map((row) => ({
        menuId: Number(row.MenuId),
        acao: (row.Acao || '').trim().toLowerCase(),
        caption: (row.Caption || '').trim(),
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message.split('\n')[0] : 'Erro desconhecido';
      console.warn(
        '[ControPlan Auth] Falha ao consultar Menu.dbo.Menu/GrupoMenu (módulo financeiro permanecerá bloqueado):',
        msg,
      );
      return [];
    }
  },

  async fetchVendedorByLogin(normalizedLogin: string): Promise<ControplanVendedorMatch | null> {
    try {
      const pool = await getSqlPool();
      const result = await pool
        .request()
        .input('nomeLogin', sqlLib.VarChar(40), normalizedLogin)
        .query<{ vendedorID: number; ds_nome: string; inativa: number }>(`
          SELECT TOP 1
            vendedorID,
            RTRIM(ds_nome) AS ds_nome,
            ISNULL(inativa, 0) AS inativa
          FROM Gwnet.dbo.vendedor
          WHERE UPPER(RTRIM(NomeLogin)) = @nomeLogin
          ORDER BY ISNULL(inativa, 0) ASC, vendedorID ASC;
        `);
      const row = result.recordset[0];
      if (!row) return null;
      return {
        vendedorId: Number(row.vendedorID),
        vendedorNome: (row.ds_nome || '').trim(),
        inativa: Number(row.inativa) === 1,
      };
    } catch {
      // A tabela Gwnet.dbo.vendedor é apenas complemento opcional de perfil comercial
      return null;
    }
  },
};

export type ControplanAuthResult =
  | { ok: true; user: AuthUser }
  | {
      ok: false;
      reason: 'INVALID_CREDENTIALS' | 'NO_WEB_PERMISSION' | 'BACKEND_UNAVAILABLE';
      groups?: string[];
    };

export async function authenticateWithControplan(
  username: string,
  password: string,
  gateway: ControplanDataGateway = defaultControplanGateway,
): Promise<ControplanAuthResult> {
  const cleanUser = normalizeControplanCredential(username);
  const cleanPass = normalizeControplanCredential(password);

  if (
    !cleanUser ||
    !cleanPass ||
    Buffer.byteLength(cleanUser, 'latin1') > CONTROPLAN_MAX_USERNAME_BYTES ||
    Buffer.byteLength(cleanPass, 'latin1') > CONTROPLAN_MAX_PASSWORD_BYTES
  ) {
    return { ok: false, reason: 'INVALID_CREDENTIALS' };
  }

  let users: ControplanUsuarioRow[];
  try {
    users = await gateway.fetchUsuarios();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido';
    console.error('[ControPlan Auth] Falha ao consultar Menu.dbo.Usuario:', msg);
    return { ok: false, reason: 'BACKEND_UNAVAILABLE' };
  }

  const matchedUser = users.find((row) =>
    matchesControplanField(row.NomeRaw, cleanUser, CONTROPLAN_MAX_USERNAME_BYTES),
  );

  if (!matchedUser) {
    return { ok: false, reason: 'INVALID_CREDENTIALS' };
  }

  const passwordValid = matchesControplanField(
    matchedUser.SenhaRaw,
    cleanPass,
    CONTROPLAN_MAX_PASSWORD_BYTES,
  );
  if (!passwordValid) {
    return { ok: false, reason: 'INVALID_CREDENTIALS' };
  }

  let groups: ControplanGroupInput[];
  try {
    groups = await gateway.fetchUserGroups(matchedUser.UsuarioId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido';
    console.error('[ControPlan Auth] Falha ao consultar grupos no ControPlan:', msg);
    return { ok: false, reason: 'BACKEND_UNAVAILABLE' };
  }

  let visibleFinancialMenus: ControplanFinancialMenuInput[] = [];
  if (groups.length > 0 && gateway.fetchVisibleFinancialMenus) {
    visibleFinancialMenus = await gateway.fetchVisibleFinancialMenus(
      groups.map((g) => g.grupoId),
    );
  }

  const access = resolveControplanAccess(groups, visibleFinancialMenus);
  if (!access.hasWebAccess) {
    return {
      ok: false,
      reason: 'NO_WEB_PERMISSION',
      groups: access.groupNames,
    };
  }

  const vendedor = await gateway.fetchVendedorByLogin(cleanUser);
  const activeVendedor = vendedor && !vendedor.inativa ? vendedor : null;

  const authUser: AuthUser = {
    id: `controplan-${matchedUser.UsuarioId}`,
    username: cleanUser,
    name: activeVendedor?.vendedorNome || cleanUser,
    email: '',
    role: access.role,
    active: true,
    createdAt: '',
    authSource: 'controplan',
    controplanUserId: matchedUser.UsuarioId,
    groups: access.groupNames,
    permissions: access.permissions,
    vendedorId: activeVendedor?.vendedorId ?? null,
    vendedorNome: activeVendedor?.vendedorNome ?? null,
  };

  return { ok: true, user: authUser };
}

export async function checkControplanMenuReadAccess(): Promise<{
  reachable: boolean;
  userCount?: number;
  message: string;
}> {
  try {
    const pool = await getSqlPool();
    const res = await pool.request().query<{ total: number }>(`
      SELECT
        (SELECT COUNT(*) FROM Menu.dbo.Usuario) AS total,
        (SELECT COUNT(*) FROM Menu.dbo.UsuarioGrupo) AS totalGruposUsuario,
        (SELECT COUNT(*) FROM Menu.dbo.Grupo) AS totalGrupos;
    `);
    const total = Number(res.recordset[0]?.total ?? 0);
    let menuFinStatus = 'Menus financeiros ativos';
    try {
      await pool.request().query(`
        SELECT TOP 1 m.MenuId
        FROM Menu.dbo.Menu m
        INNER JOIN Menu.dbo.GrupoMenu gm ON gm.MenuId = m.MenuId
        WHERE m.SistemaId = 17;
      `);
    } catch {
      menuFinStatus = 'aguardando SELECT em Menu.dbo.Menu e Menu.dbo.GrupoMenu para módulo financeiro';
    }
    return {
      reachable: true,
      userCount: total,
      message: `Integração ControPlan ativa (${total} usuários cadastrados; ${menuFinStatus}).`,
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message.split('\n')[0] : 'Erro de permissão ou conexão';
    return {
      reachable: false,
      message: `Base ControPlan indisponível para leitura (${raw}).`,
    };
  }
}
