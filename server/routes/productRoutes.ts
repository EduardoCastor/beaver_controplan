import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import {
  getProductPurchaseHistoryService,
  getProductPurchasesService,
  getProductSaleHistoryService,
  getProductSalesService,
  getProductStockDetailService,
  getProductStockService,
  getProductValidityDetailService,
  getProductValidityService,
} from '../services/productService.ts';
import { parseAnalyticsFilters } from '../utils/filterParser.ts';
import {
  parseProductPurchaseQuery,
  parseProductSalesQuery,
  parseProductStockQuery,
  parseProductValidityQuery,
} from '../utils/productFilterParser.ts';

export const productRouter = Router();

productRouter.use(requireAuth);

function parseProductIdParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Código interno do produto inválido.');
  }
  return id;
}

productRouter.get('/purchases', requirePermission('productsStockPurchase'), async (req, res, next) => {
  try {
    const query = parseProductPurchaseQuery(req);
    const data = await getProductPurchasesService(query);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

productRouter.get('/:produtoId/purchases', requirePermission('productsStockPurchase'), async (req, res, next) => {
  try {
    const produtoId = parseProductIdParam(req.params.produtoId);
    const data = await getProductPurchaseHistoryService(produtoId);
    if (!data) {
      throw new HttpError(404, 'Produto não encontrado.');
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

productRouter.get('/sales', requirePermission('productsSales'), async (req, res, next) => {
  try {
    const query = parseProductSalesQuery(req);
    const data = await getProductSalesService(query);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

productRouter.get('/:produtoId/sales', requirePermission('productsSales'), async (req, res, next) => {
  try {
    const produtoId = parseProductIdParam(req.params.produtoId);
    const { billingStatuses } = parseAnalyticsFilters(req);
    const data = await getProductSaleHistoryService(produtoId, billingStatuses);
    if (!data) {
      throw new HttpError(404, 'Produto não encontrado.');
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

productRouter.get('/stock', requirePermission('productsStockPurchase'), async (req, res, next) => {
  try {
    const query = parseProductStockQuery(req);
    const data = await getProductStockService(query);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

productRouter.get('/:produtoId/stock', requirePermission('productsStockPurchase'), async (req, res, next) => {
  try {
    const produtoId = parseProductIdParam(req.params.produtoId);
    const data = await getProductStockDetailService(produtoId);
    if (!data) {
      throw new HttpError(404, 'Produto não encontrado.');
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

productRouter.get('/validity', requirePermission('productsStockPurchase'), async (req, res, next) => {
  try {
    const query = parseProductValidityQuery(req);
    const data = await getProductValidityService(query);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

productRouter.get('/:produtoId/validity', requirePermission('productsStockPurchase'), async (req, res, next) => {
  try {
    const produtoId = parseProductIdParam(req.params.produtoId);
    const data = await getProductValidityDetailService(produtoId);
    if (!data) {
      throw new HttpError(404, 'Produto não encontrado.');
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});
