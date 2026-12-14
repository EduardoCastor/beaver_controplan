import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import { getCatalogsMeta, getOrderDetail, getOrdersPaged } from '../services/orderService.ts';
import { parseOrderFilters } from '../utils/filterParser.ts';
import type { OrigemPedido } from '../../src/types/erp.ts';

export const orderRouter = Router();

orderRouter.use(requireAuth);

orderRouter.get('/meta/catalogs', async (_req, res, next) => {
  try {
    const catalogs = await getCatalogsMeta();
    res.json(catalogs);
  } catch (err) {
    next(err);
  }
});

orderRouter.get('/orders', requirePermission('orders'), async (req, res, next) => {
  try {
    const filters = parseOrderFilters(req);
    const result = await getOrdersPaged(filters);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

orderRouter.get('/orders/:origem/:id', requirePermission('orders'), async (req, res, next) => {
  try {
    const origemRaw = req.params.origem;
    if (origemRaw !== 'PRE_VENDA' && origemRaw !== 'NOTA_VENDA') {
      throw new HttpError(400, 'Origem do pedido inválida.');
    }
    const pedidoId = Number(req.params.id);
    if (!Number.isInteger(pedidoId) || pedidoId <= 0) {
      throw new HttpError(400, 'Identificador do pedido inválido.');
    }

    const { detail, dataSourceMode } = await getOrderDetail(origemRaw as OrigemPedido, pedidoId);
    if (!detail) {
      throw new HttpError(404, 'Pedido não encontrado.');
    }
    res.json({ detail, dataSourceMode });
  } catch (err) {
    next(err);
  }
});
