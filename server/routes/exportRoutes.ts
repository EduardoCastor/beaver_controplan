import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import {
  type ExportFormat,
  type ExportScope,
  generateCsvBuffer,
  generateExcelBuffer,
} from '../services/exportService.ts';
import { getExportPayload } from '../services/orderService.ts';
import { parseOrderFilters } from '../utils/filterParser.ts';

export const exportRouter = Router();

exportRouter.use(requireAuth);

exportRouter.get('/', requirePermission('export'), async (req, res, next) => {
  try {
    const formatRaw = req.query.format;
    const scopeRaw = req.query.scope;

    const format: ExportFormat = formatRaw === 'csv' ? 'csv' : 'xlsx';
    const scope: ExportScope =
      scopeRaw === 'orders_with_items' || scopeRaw === 'consolidated_report' ? scopeRaw : 'orders_only';

    if (formatRaw && formatRaw !== 'xlsx' && formatRaw !== 'csv') {
      throw new HttpError(400, 'Formato de exportação inválido. Use xlsx ou csv.');
    }

    const filters = parseOrderFilters(req);
    const includeItems = scope === 'orders_with_items' || scope === 'consolidated_report';
    const { orders, itemsMap } = await getExportPayload(filters, includeItems);

    const timestamp = new Date().toISOString().slice(0, 10);
    const filenameBase = `pedidos_${scope}_${timestamp}`;

    if (format === 'csv') {
      const buf = generateCsvBuffer(orders, itemsMap, scope);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.csv"`);
      res.send(buf);
      return;
    }

    const buf = await generateExcelBuffer(orders, itemsMap, scope);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.xlsx"`);
    res.send(buf);
  } catch (err) {
    next(err);
  }
});
