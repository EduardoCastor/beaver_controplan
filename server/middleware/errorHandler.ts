import type { NextFunction, Request, Response } from 'express';

export class HttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  const message = err instanceof Error ? err.message : 'Erro interno inesperado no servidor.';
  // Log seguro sem expor credenciais ou connection strings
  const sanitizedMessage = message.replace(/(password|pwd|secret|token)\s*=\s*[^;\s]+/gi, '$1=***');
  console.error('[API Error]', sanitizedMessage);

  const isTimeout = /timeout|ETIMEOUT|ESOCKET/i.test(message);
  if (isTimeout) {
    res.status(504).json({
      error: 'Tempo limite excedido ao consultar o SQL Server. Refine o período ou os filtros aplicados.',
    });
    return;
  }

  res.status(500).json({
    error: 'Não foi possível processar a solicitação no servidor.',
  });
}
