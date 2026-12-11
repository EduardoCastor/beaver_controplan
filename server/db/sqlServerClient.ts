import sql from 'mssql';
import { envConfig, isSqlServerConfigured } from '../config/env.ts';

let poolInstance: sql.ConnectionPool | null = null;
let poolConnecting: Promise<sql.ConnectionPool> | null = null;

function buildPoolConfig(): sql.config {
  return {
    server: envConfig.dbHost,
    port: envConfig.dbPort,
    database: envConfig.dbName,
    user: envConfig.dbUser,
    password: envConfig.dbPassword,
    connectionTimeout: envConfig.dbConnectionTimeoutMs,
    requestTimeout: envConfig.dbRequestTimeoutMs,
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000,
    },
    options: {
      encrypt: envConfig.dbEncrypt,
      trustServerCertificate: envConfig.dbTrustServerCertificate,
      readOnlyIntent: true,
      enableArithAbort: true,
    },
  };
}

export async function getSqlPool(): Promise<sql.ConnectionPool> {
  if (!isSqlServerConfigured()) {
    throw new Error('SQL_SERVER_NOT_CONFIGURED');
  }
  if (poolInstance?.connected) {
    return poolInstance;
  }
  if (poolConnecting) {
    return poolConnecting;
  }

  const pool = new sql.ConnectionPool(buildPoolConfig());
  pool.on('error', (err) => {
    console.error('[SQL Pool Error]', err.message);
    poolInstance = null;
  });

  poolConnecting = pool
    .connect()
    .then((connected) => {
      poolInstance = connected;
      poolConnecting = null;
      return connected;
    })
    .catch((err) => {
      poolInstance = null;
      poolConnecting = null;
      throw err;
    });

  return poolConnecting;
}

export interface SqlConnectionDiagnostic {
  configured: boolean;
  reachable: boolean;
  message: string;
  serverTime?: string;
}

export async function testSqlConnection(): Promise<SqlConnectionDiagnostic> {
  if (!isSqlServerConfigured()) {
    return {
      configured: false,
      reachable: false,
      message: 'Conexão com a base de dados da empresa não configurada neste ambiente. Operando em Modo Demonstração.',
    };
  }

  try {
    const pool = await getSqlPool();
    const result = await pool.request().query<{ serverTime: Date }>('SELECT SYSDATETIME() AS serverTime;');
    const serverTime = result.recordset[0]?.serverTime
      ? new Date(result.recordset[0].serverTime).toISOString()
      : undefined;
    return {
      configured: true,
      reachable: true,
      message: 'Conexão somente leitura com a base de dados da empresa validada com sucesso.',
      serverTime,
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Falha de conexão';
    return {
      configured: true,
      reachable: false,
      message: `Não foi possível alcançar a base de dados configurada (${raw.split('\n')[0]}).`,
    };
  }
}

export { sql };
