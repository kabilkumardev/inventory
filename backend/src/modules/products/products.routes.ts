import { Router } from 'express';
import { Op, Transaction, WhereOptions } from 'sequelize';
import { z } from 'zod';
import { authenticate, requirePermission } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { Product, ProductVariant, Size, StockMovement, SubCategory, sequelize } from '../../models';
import { ApiError } from '../../utils/ApiError';
import { adjustStock, nextBarcode } from '../inventory/stock.service';
import {
  productDto,
  productInclude,
  productMetaInclude,
  variantDto,
  variantInclude,
  variantLabel,
  variantOrder,
} from './products.shared';

/**
 * Product Management
 *   GET    /products                 list (search name / brand / sub category / SKU / barcode, filter by type & brand)
 *   GET    /products/barcode/:code   lookup a variant by barcode
 *   GET    /products/:id             one product with variants
 *   GET    /products/:id/labels      data for printing barcode labels
 *   POST   /products                 create product + variants (blank barcode = auto JKxxxxxxxx)
 *   PUT    /products/:id             full update incl. variants (add / edit / remove)
 *   PATCH  /products/:id             update product fields only
 *   DELETE /products/:id             soft delete (keeps sales history)
 */
const router = Router();
router.use(authenticate);

const money = z.coerce.number().nonnegative().multipleOf(0.01);
const fkId = z.coerce.number().int().positive();

const variantSchema = z.object({
  /** Existing variant id — only for PUT. Omit for new variants. */
  id: fkId.optional(),
  sizeId: fkId.nullish(),
  colorId: fkId.nullish(),
  materialId: fkId.nullish(),
  /** Blank = auto-generate. Or type / scan the maker's barcode. */
  barcode: z.string().trim().max(60).optional().default(''),
  sku: z.string().trim().max(60).optional(),
  costPrice: money.optional(),
  /** Defaults to the product price */
  mrp: money.optional(),
  sellingPrice: money.optional(),
  stockQty: z.coerce.number().int().min(0).default(0),
  /** Defaults to the product's lowStockThreshold */
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
});

const productFields = z.object({
  name: z.string().trim().min(1).max(160),
  categoryId: fkId,
  brandId: fkId.nullish(),
  subCategoryId: fkId.nullish(),
  sizeSystemId: fkId.nullish(),
  description: z.string().nullish(),
  hsnCode: z.string().max(20).nullish(),
  gstPercent: z.coerce.number().min(0).max(100).default(0),
  showInStore: z.boolean().default(true),
});

const productSchema = productFields.extend({
  /** Default selling price (and MRP) for variants that don't set their own. */
  price: money.refine((n) => n > 0, 'Price must be greater than 0'),
  lowStockThreshold: z.coerce.number().int().min(0).default(5),
  variants: z.array(variantSchema).min(1, 'Add at least one variant'),
});
type ProductInput = z.infer<typeof productSchema>;

const listQuery = z.object({
  q: z.string().trim().optional(),
  categoryId: fkId.optional(),
  brandId: fkId.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const idParams = z.object({ id: fkId });
const toDecimal = (n: number) => n.toFixed(2);

async function loadProduct(id: number, transaction?: Transaction) {
  const product = await Product.findOne({
    where: { id, isActive: true },
    include: productInclude,
    order: variantOrder,
    transaction,
  });
  if (!product) throw ApiError.notFound('Product not found');
  return product;
}

/** Checks the sub category / sizes fit the chosen type / size system, and variants + barcodes are unique. */
async function checkProductInput(d: ProductInput, productId: number | null, transaction: Transaction) {
  if (d.subCategoryId) {
    const sub = await SubCategory.findByPk(d.subCategoryId, { transaction });
    if (!sub || sub.categoryId !== d.categoryId)
      throw ApiError.badRequest('Sub category does not belong to this product type');
  }
  const sizeIds = [...new Set(d.variants.map((v) => v.sizeId).filter((x): x is number => !!x))];
  if (sizeIds.length) {
    if (!d.sizeSystemId) throw ApiError.badRequest('Choose a size system before picking sizes');
    const ok = await Size.count({ where: { id: sizeIds, sizeSystemId: d.sizeSystemId }, transaction });
    if (ok !== sizeIds.length)
      throw ApiError.badRequest('Some sizes do not belong to the chosen size system');
  }

  const combos = new Set<string>();
  const codes = new Set<string>();
  for (const v of d.variants) {
    const key = [v.sizeId, v.colorId, v.materialId].join('|');
    if (combos.has(key)) throw ApiError.badRequest('Duplicate variant (same size / colour / material)');
    combos.add(key);
    if (!v.barcode) continue;
    if (codes.has(v.barcode)) throw ApiError.badRequest(`Barcode ${v.barcode} is used twice in this product`);
    codes.add(v.barcode);
  }
  if (codes.size) {
    const clash = await ProductVariant.findOne({
      where: { barcode: [...codes], ...(productId ? { productId: { [Op.ne]: productId } } : {}) },
      include: [{ model: Product, as: 'product', attributes: ['name'] }],
      transaction,
    });
    if (clash) throw ApiError.conflict(`Barcode ${clash.barcode} already belongs to ${clash.product?.name}`);
  }
  return codes;
}

function productValues(d: ProductInput) {
  return {
    name: d.name,
    categoryId: d.categoryId,
    brandId: d.brandId ?? null,
    subCategoryId: d.subCategoryId ?? null,
    sizeSystemId: d.sizeSystemId ?? null,
    description: d.description ?? null,
    hsnCode: d.hsnCode ?? null,
    gstPercent: toDecimal(d.gstPercent),
    showInStore: d.showInStore,
  };
}

function variantValues(v: z.infer<typeof variantSchema>, d: ProductInput) {
  const selling = v.sellingPrice ?? d.price;
  return {
    sizeId: v.sizeId ?? null,
    colorId: v.colorId ?? null,
    materialId: v.materialId ?? null,
    costPrice: toDecimal(v.costPrice ?? 0),
    sellingPrice: toDecimal(selling),
    mrp: toDecimal(Math.max(v.mrp ?? selling, selling)),
    lowStockThreshold: v.lowStockThreshold ?? d.lowStockThreshold,
  };
}

async function createVariant(
  productId: number,
  v: z.infer<typeof variantSchema>,
  d: ProductInput,
  codes: Set<string>,
  userId: number,
  t: Transaction,
) {
  const barcode = v.barcode || (await nextBarcode(t, codes));
  codes.add(barcode);
  const created = await ProductVariant.create(
    { productId, ...variantValues(v, d), barcode, sku: v.sku || barcode, stockQty: 0 },
    { transaction: t },
  );
  if (v.stockQty > 0) {
    await adjustStock({ variantId: created.id, delta: v.stockQty, reason: 'opening', userId }, t);
  }
}

/** GET /products?q=&categoryId=&brandId=&page=&limit= */
router.get('/', validate({ query: listQuery }), async (_req, res) => {
  const { q, categoryId, brandId, page, limit } = res.locals.query as z.infer<typeof listQuery>;

  const where: WhereOptions = { isActive: true };
  if (categoryId) Object.assign(where, { categoryId });
  if (brandId) Object.assign(where, { brandId });
  if (q) {
    const like = sequelize.escape(`%${q}%`);
    Object.assign(where, {
      [Op.or]: [
        { name: { [Op.like]: `%${q}%` } },
        {
          id: {
            [Op.in]: sequelize.literal(
              `(SELECT product_id FROM product_variants WHERE barcode LIKE ${like} OR sku LIKE ${like})`,
            ),
          },
        },
        { brandId: { [Op.in]: sequelize.literal(`(SELECT id FROM brands WHERE name LIKE ${like})`) } },
        {
          subCategoryId: {
            [Op.in]: sequelize.literal(`(SELECT id FROM sub_categories WHERE name LIKE ${like})`),
          },
        },
      ],
    });
  }

  const { rows, count } = await Product.findAndCountAll({
    where,
    include: productInclude,
    order: [['createdAt', 'DESC'], ...variantOrder],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });

  res.json({ data: rows.map(productDto), meta: { page, limit, total: count } });
});

/** GET /products/barcode/:code  - scan lookup (returns the variant + its product) */
router.get('/barcode/:code', async (req, res) => {
  const variant = await ProductVariant.findOne({
    where: { barcode: req.params.code.trim(), isActive: true },
    include: [{ model: Product, as: 'product', include: productMetaInclude }, ...variantInclude],
  });
  if (!variant) throw ApiError.notFound('No product found for this barcode');
  res.json({ data: variantDto(variant) });
});

/** GET /products/:id */
router.get('/:id', validate({ params: idParams }), async (_req, res) => {
  const { id } = res.locals.params as z.infer<typeof idParams>;
  res.json({ data: productDto(await loadProduct(id)) });
});

/** GET /products/:id/labels  - one label per variant */
router.get('/:id/labels', validate({ params: idParams }), async (_req, res) => {
  const { id } = res.locals.params as z.infer<typeof idParams>;
  const p = await loadProduct(id);
  res.json({
    data: (p.variants ?? []).map((v) => ({
      variantId: v.id,
      barcode: v.barcode,
      brand: p.brand?.name ?? null,
      name: p.name,
      variant: variantLabel(v),
      mrp: v.mrp,
      price: v.sellingPrice,
    })),
  });
});

/** POST /products  - create a product with its variants in one transaction */
router.post('/', requirePermission('products', 'create'), validate({ body: productSchema }), async (req, res) => {
  const d = req.body as ProductInput;
  if (d.variants.some((v) => v.id))
    throw ApiError.badRequest('New products cannot reference existing variant ids');

  const id = await sequelize.transaction(async (t) => {
    const codes = await checkProductInput(d, null, t);
    const product = await Product.create(productValues(d), { transaction: t });
    for (const v of d.variants) await createVariant(product.id, v, d, codes, req.user!.id, t);
    return product.id;
  });

  res.status(201).json({ data: productDto(await loadProduct(id)) });
});

/**
 * PUT /products/:id  - full update from the product form.
 * Variants with `id` are updated (stock changes are logged as adjustments), variants without `id`
 * are created, and active variants missing from the list are removed (deactivated if they have history).
 */
router.put(
  '/:id',
  requirePermission('products', 'edit'),
  validate({ params: idParams, body: productSchema }),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof idParams>;
    const d = req.body as ProductInput;
    const userId = req.user!.id;

    await sequelize.transaction(async (t) => {
      const product = await Product.findOne({
        where: { id, isActive: true },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!product) throw ApiError.notFound('Product not found');
      const codes = await checkProductInput(d, id, t);
      await product.update(productValues(d), { transaction: t });

      const existing = await ProductVariant.findAll({
        where: { productId: id, isActive: true },
        transaction: t,
      });
      const byId = new Map(existing.map((v) => [v.id, v]));
      const keep = new Set<number>();

      for (const v of d.variants) {
        if (!v.id) {
          await createVariant(id, v, d, codes, userId, t);
          continue;
        }
        const row = byId.get(v.id);
        if (!row) throw ApiError.badRequest(`Variant ${v.id} does not belong to this product`);
        keep.add(v.id);
        const barcode = v.barcode || row.barcode;
        const sku = v.sku || (row.sku === row.barcode ? barcode : row.sku);
        await row.update({ ...variantValues(v, d), barcode, sku }, { transaction: t });
        if (v.stockQty !== row.stockQty) {
          await adjustStock(
            {
              variantId: row.id,
              delta: v.stockQty - row.stockQty,
              reason: 'adjustment',
              note: 'Product edit',
              userId,
            },
            t,
          );
        }
      }

      for (const row of existing) {
        if (keep.has(row.id)) continue;
        const history = await StockMovement.count({
          where: { variantId: row.id, reason: { [Op.ne]: 'opening' } },
          transaction: t,
        });
        if (history) await row.update({ isActive: false }, { transaction: t });
        else {
          await StockMovement.destroy({ where: { variantId: row.id }, transaction: t });
          await row.destroy({ transaction: t });
        }
      }
    });

    res.json({ data: productDto(await loadProduct(id)) });
  },
);

/** PATCH /products/:id  - update product fields only (name, type, brand, showInStore ...) */
router.patch(
  '/:id',
  requirePermission('products', 'edit'),
  validate({ params: idParams, body: productFields.partial() }),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof idParams>;
    const product = await Product.findOne({ where: { id, isActive: true } });
    if (!product) throw ApiError.notFound('Product not found');

    const body = req.body as Partial<z.infer<typeof productFields>>;
    await product.update({
      ...body,
      gstPercent: body.gstPercent !== undefined ? toDecimal(body.gstPercent) : undefined,
    });
    res.json({ data: productDto(await loadProduct(id)) });
  },
);

/** DELETE /products/:id  - soft delete: hides the product and its barcodes, keeps sales history */
router.delete('/:id', requirePermission('products', 'edit'), validate({ params: idParams }), async (_req, res) => {
  const { id } = res.locals.params as z.infer<typeof idParams>;
  await sequelize.transaction(async (t) => {
    const product = await Product.findOne({ where: { id, isActive: true }, transaction: t });
    if (!product) throw ApiError.notFound('Product not found');
    await product.update({ isActive: false, showInStore: false }, { transaction: t });
    await ProductVariant.update({ isActive: false }, { where: { productId: id }, transaction: t });
  });
  res.status(204).end();
});

export default router;
