import { Router } from 'express';
import { col, Op, where as sqlWhere, WhereOptions } from 'sequelize';
import { z } from 'zod';
import { authenticate, can, requirePermission } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { Product, ProductVariant, StockMovement, User } from '../../models';
import { MOVEMENT_REASONS } from '../../models/StockMovement';
import { ApiError } from '../../utils/ApiError';
import { productMetaInclude, variantDto, variantInclude } from '../products/products.shared';
import { lowStock, stockByCategory, topProducts } from './reports.service';
import { executeBarcodeScan, type ScanMode } from './scan.service';
import { adjustStock, setStock } from './stock.service';

/**
 * Inventory
 *   GET  /inventory                     flat variant list (filter type / status / search)
 *   GET  /inventory/summary             stock tiles per product type
 *   GET  /inventory/low-stock           low stock list
 *   GET  /inventory/top-selling         most selling products
 *   GET  /inventory/movements           stock movement history
 *   POST /inventory/adjust              +/- stock (Stock In, Sale, Return, Damaged, Adjustment)
 *   PUT  /inventory/variants/:id/stock  set an exact stock count
 *   POST /inventory/scan                barcode scan: mode in | out | lookup
 */
const router = Router();
router.use(authenticate);

const fkId = z.coerce.number().int().positive();

const listQuery = z.object({
  q: z.string().trim().optional(),
  categoryId: fkId.optional(),
  status: z.enum(['all', 'low', 'out']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** GET /inventory?categoryId=&status=all|low|out&q=&page=&limit= */
router.get('/', validate({ query: listQuery }), async (_req, res) => {
  const { q, categoryId, status, page, limit } = res.locals.query as z.infer<typeof listQuery>;

  const conditions: WhereOptions[] = [{ isActive: true }];
  if (status === 'low') conditions.push(sqlWhere(col('stock_qty'), Op.lte, col('low_stock_threshold')));
  if (status === 'out') conditions.push({ stockQty: { [Op.lte]: 0 } });
  if (q) {
    conditions.push({
      [Op.or]: [
        { barcode: { [Op.like]: `%${q}%` } },
        { sku: { [Op.like]: `%${q}%` } },
        { '$product.name$': { [Op.like]: `%${q}%` } },
        { '$product.brand.name$': { [Op.like]: `%${q}%` } },
        { '$size.name$': { [Op.like]: `%${q}%` } },
        { '$color.name$': { [Op.like]: `%${q}%` } },
        { '$material.name$': { [Op.like]: `%${q}%` } },
      ],
    });
  }

  const { rows, count } = await ProductVariant.findAndCountAll({
    where: { [Op.and]: conditions },
    include: [
      {
        model: Product,
        as: 'product',
        where: { isActive: true, ...(categoryId ? { categoryId } : {}) },
        include: productMetaInclude,
      },
      ...variantInclude,
    ],
    order: [
      [{ model: Product, as: 'product' }, 'name', 'ASC'],
      ['id', 'ASC'],
    ],
    limit,
    offset: (page - 1) * limit,
  });

  res.json({ data: rows.map(variantDto), meta: { page, limit, total: count } });
});

/** GET /inventory/summary */
router.get('/summary', async (_req, res) => {
  res.json({ data: await stockByCategory() });
});

/** GET /inventory/low-stock?limit=8 */
router.get('/low-stock', async (req, res) => {
  res.json({ data: await lowStock(Math.min(Number(req.query.limit) || 8, 100)) });
});

/** GET /inventory/top-selling?limit=6 */
router.get('/top-selling', async (req, res) => {
  res.json({ data: await topProducts(Math.min(Number(req.query.limit) || 6, 100)) });
});

const movementsQuery = z.object({
  variantId: fkId.optional(),
  productId: fkId.optional(),
  reason: z.enum(MOVEMENT_REASONS).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** GET /inventory/movements?variantId=&productId=&reason=&from=&to=&page=&limit= */
router.get('/movements', validate({ query: movementsQuery }), async (_req, res) => {
  const { variantId, productId, reason, from, to, page, limit } = res.locals.query as z.infer<
    typeof movementsQuery
  >;
  const where: Record<string | symbol, unknown> = {};
  if (variantId) where.variantId = variantId;
  if (reason) where.reason = reason;
  if (from || to) where.createdAt = { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) };

  const { rows, count } = await StockMovement.findAndCountAll({
    where,
    include: [
      {
        model: ProductVariant,
        as: 'variant',
        attributes: ['id', 'barcode', 'productId'],
        where: productId ? { productId } : undefined,
        include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }, ...variantInclude],
      },
      { model: User, as: 'user', attributes: ['id', 'name'] },
    ],
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
    offset: (page - 1) * limit,
  });
  res.json({ data: rows, meta: { page, limit, total: count } });
});

const adjustSchema = z
  .object({
    variantId: fkId.optional(),
    barcode: z.string().trim().min(1).optional(),
    /** + adds, − removes */
    delta: z.coerce
      .number()
      .int()
      .refine((n) => n !== 0, 'delta cannot be 0'),
    reason: z.enum(['stock_in', 'sale', 'return', 'damaged', 'adjustment']),
    note: z.string().max(255).nullish(),
  })
  .refine((b) => b.variantId || b.barcode, 'Send variantId or barcode')
  .refine(
    (b) => !['stock_in', 'return'].includes(b.reason) || b.delta > 0,
    'Stock in / return must be positive',
  )
  .refine((b) => !['sale', 'damaged'].includes(b.reason) || b.delta < 0, 'Sale / damaged must be negative');

/** POST /inventory/adjust  { variantId | barcode, delta, reason, note } */
router.post('/adjust', validate({ body: adjustSchema }), async (req, res) => {
  const b = req.body as z.infer<typeof adjustSchema>;
  // Recording a sale needs Inventory › Create; stock in, damaged, returns and adjustments need Inventory › Edit
  if (!can(req.user, 'inventory', b.reason === 'sale' ? 'create' : 'edit')) throw ApiError.forbidden();
  const { variant, movement } = await adjustStock({ ...b, userId: req.user!.id });
  res.json({ data: { variant: await withDetails(variant.id), movement } });
});

const setStockSchema = z.object({
  stockQty: z.coerce.number().int().min(0),
  note: z.string().max(255).nullish(),
});

/** PUT /inventory/variants/:id/stock  { stockQty }  - typed-in count, logged as an adjustment */
router.put(
  '/variants/:id/stock',
  requirePermission('inventory', 'edit'),
  validate({ params: z.object({ id: fkId }), body: setStockSchema }),
  async (req, res) => {
    const { id } = res.locals.params as { id: number };
    const b = req.body as z.infer<typeof setStockSchema>;
    const { movement } = await setStock(id, b.stockQty, req.user!.id, b.note);
    res.json({ data: { variant: await withDetails(id), movement } });
  },
);

const scanSchema = z.object({
  barcode: z.string().trim().min(1),
  mode: z.enum(['in', 'out', 'sale', 'lookup']),
  qty: z.coerce.number().int().min(1).default(1),
});

/**
 * POST /inventory/scan  { barcode, mode, qty }
 * USB/Bluetooth scanners type the code + Enter; the frontend posts it here.
 * 404 = unknown barcode, 400 = insufficient stock.
 */
router.post('/scan', validate({ body: scanSchema }), async (req, res) => {
  const { barcode, mode: requestedMode, qty } = req.body as z.infer<typeof scanSchema>;
  const mode: ScanMode = requestedMode === 'sale' ? 'out' : requestedMode;
  const result = await executeBarcodeScan(
    { barcode, mode, qty },
    {
      userId: req.user!.id,
      allowedModes: {
        lookup: can(req.user, 'billing', 'view') || can(req.user, 'inventory', 'view'),
        out: can(req.user, 'billing', 'create') || can(req.user, 'inventory', 'create'),
        in: can(req.user, 'inventory', 'edit'),
      },
    },
    {
      findByBarcode: async (code) => {
        const variant = await ProductVariant.findOne({ where: { barcode: code, isActive: true } });
        return variant ? { id: variant.id, stockQty: variant.stockQty } : null;
      },
      updateStock: async ({ variantId, delta, reason, userId }) => {
        const { movement } = await adjustStock({
          variantId,
          delta,
          reason,
          note: 'Barcode scan',
          userId,
        });
        return { before: movement.stockBefore, after: movement.stockAfter };
      },
      loadVariant: withDetails,
    },
  );
  res.json({ data: result });
});

async function withDetails(variantId: number) {
  const v = await ProductVariant.findByPk(variantId, {
    include: [{ model: Product, as: 'product', include: productMetaInclude }, ...variantInclude],
  });
  if (!v) throw ApiError.notFound('Variant not found');
  return variantDto(v);
}

export default router;
