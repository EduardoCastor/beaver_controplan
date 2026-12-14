import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { envConfig } from './server/config/env.ts';
import { testSqlConnection } from './server/db/sqlServerClient.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';
import { analyticsRouter } from './server/routes/analyticsRoutes.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { dashboardRouter } from './server/routes/dashboardRoutes.ts';
import { exportRouter } from './server/routes/exportRoutes.ts';
import { orderRouter } from './server/routes/orderRoutes.ts';
import { productRouter } from './server/routes/productRoutes.ts';
import { financialRouter } from './server/routes/financialRoutes.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Cabeçalhos de segurança básicos sem bloquear iframe do AI Studio
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (envConfig.corsAllowedOrigin && req.headers.origin === envConfig.corsAllowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', envConfig.corsAllowedOrigin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const sqlDiag = await testSqlConnection();
    res.json({
      status: 'ok',
      sqlServerConfigured: sqlDiag.configured,
      sqlServerReachable: sqlDiag.reachable,
      mode: sqlDiag.reachable ? 'sqlserver' : 'demo',
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api', orderRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/products', productRouter);
  app.use('/api/export', exportRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/financial', financialRouter);

  app.use(errorHandler);

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = envConfig.nodeEnv === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(envConfig.port, '0.0.0.0', () => {
    console.log(`Central de Pedidos ativa na porta ${envConfig.port} (${isProd ? 'produção' : 'desenvolvimento'})`);
  });
}

startServer().catch((err) => {
  console.error('Falha ao iniciar servidor:', err);
  process.exit(1);
});
