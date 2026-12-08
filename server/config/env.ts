import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

export interface EnvConfig {
  port: number;
  nodeEnv: string;
  dbHost: string;
  dbPort: number;
  dbName: string;
  dbUser: string;
  dbPassword: string;
  dbEncrypt: boolean;
  dbTrustServerCertificate: boolean;
  dbConnectionTimeoutMs: number;
  dbRequestTimeoutMs: number;
  adminUsername: string;
  adminPassword: string;
  authSecret: string;
  corsAllowedOrigin: string;
}

export const envConfig: EnvConfig = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  dbHost: (process.env.DB_HOST || '').trim(),
  dbPort: Number(process.env.DB_PORT || 1433),
  dbName: (process.env.DB_NAME || '').trim(),
  dbUser: (process.env.DB_USER || '').trim(),
  dbPassword: process.env.DB_PASSWORD || '',
  dbEncrypt: process.env.DB_ENCRYPT !== 'false',
  dbTrustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE === 'true',
  dbConnectionTimeoutMs: Number(process.env.DB_CONNECTION_TIMEOUT_MS || 10000),
  dbRequestTimeoutMs: Number(process.env.DB_REQUEST_TIMEOUT_MS || 20000),
  adminUsername: (process.env.ADMIN_USERNAME || 'admin').trim(),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  authSecret: (process.env.AUTH_SECRET || '').trim() || runtimeFallbackSecret,
  corsAllowedOrigin: (process.env.CORS_ALLOWED_ORIGIN || '').trim(),
};

export function isSqlServerConfigured(): boolean {
  return Boolean(envConfig.dbHost && envConfig.dbName && envConfig.dbUser && envConfig.dbPassword);
}
