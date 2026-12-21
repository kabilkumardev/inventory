import { Router } from 'express';
import { Op, WhereOptions } from 'sequelize';
import { z } from 'zod';
import { validate } from '../../middlewares/validate';
import { Brand, Category, Product, sequelize } from '../../models';
import { ApiError } from '../../utils/ApiError';
import { productInclude, variantOrder } from '../products/products.shared';

/**
 * Public customer store (no login). Only products with is_active = 1 AND show_in_store = 1.
 * Never exposes cost price.
 *   GET /store/categories        product types for the nav (with product counts)
 *   GET /store/brands            brands that have store products
 *   GET /store/products          catalogue (category, brand, search, sort, paging)
 *   GET /store/products/:id      product detail + variants + "you may also like"
 */
const router = Router();

const visible = { isActive: true, showInStore: true };

/** Card shape for the product grid. */
function card(p: Product) {
  const vs = p.variants ?? [];
  const stock = vs.reduce((a, v) => a + v.stockQty, 0);
  const prices = vs.map((v) => Number(v.sellingPrice));
  const mrps = vs.map((v) => Number(v.mrp));
  const lowAt = vs.reduce((a, v) => a + v.lowStockThreshold, 0) / (vs.length || 1);
  const colors = new Map(
    vs.filter((v) => v.color).map((v) => [v.color!.id, { name: v.color!.name, hex: v.color!.hexCode }]),
  );
  const display = vs.find((v) => v.stockQty > 0) ?? vs[0];
  return {
    id: p.id,
    name: p.name,
    category: p.category?.name ?? null,
    categoryId: p.categoryId,
    brand: p.brand?.name ?? null,
    subCategory: p.subCategory?.name ?? null,
    price: prices.length ? Math.min(...prices) : null,
    mrp: mrps.length ? Math.max(...mrps) : null,
    colors: [...colors.values()],
    displayColor: display?.color?.name ?? null,
    inStock: stock > 0,
    /** "Only N left" badge when total stock is low (same rule as the prototype: ≤ 2 × threshold) */
    onlyLeft: stock > 0 && stock <= lowAt * 2 ? stock : null,
    soldCount: vs.reduce((a, v) => a + v.soldQty, 0),
  };
}

/** GET /store/categories */
router.get('/categories', async (_req, res) => {
  const rows = await Category.findAll({
    where: { isActive: true },
    attributes: [
      'id',
      'name',
      [
        sequelize.literal(
          '(SELECT COUNT(*) FROM products p WHERE p.category_id = Category.id AND p.is_active = 1 AND p.show_in_store = 1)',
        ),
        'productCount',
      ],
    ],
    order: [
      ['sortOrder', 'ASC'],
      ['name', 'ASC'],
    ],
  });
  res.json({ data: rows });
});

/** GET /store/brands */
router.get('/brands', async (_req, res) => {
  const rows = await Brand.findAll({
    where: {
      isActive: true,
      id: {
        [Op.in]: sequelize.literal(
          '(SELECT brand_id FROM products WHERE is_active = 1 AND show_in_store = 1)',
        ),
      },
    },
    attributes: ['id', 'name'],
    order: [['name', 'ASC']],
  });
  res.json({ data: rows });
});

const listQuery = z.object({
  categoryId: z.coerce.number().int().positive().optional(),
  brandId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().optional(),
  sort: z.enum(['featured', 'popular', 'price_asc', 'price_desc', 'newest']).default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});

/** GET /store/products?categoryId=&brandId=&q=&sort=&page=&limit= */
router.get('/products', validate({ query: listQuery }), async (_req, res) => {
  const { categoryId, brandId, q, sort, page, limit } = res.locals.query as z.infer<typeof listQuery>;
  const where: WhereOptions = { ...visible };
  if (categoryId) Object.assign(where, { categoryId });
  if (brandId) Object.assign(where, { brandId });
  if (q) {
    const like = sequelize.escape(`%${q}%`);
    Object.assign(where, {
      [Op.or]: [
        { name: { [Op.like]: `%${q}%` } },
        { brandId: { [Op.in]: sequelize.literal(`(SELECT id FROM brands WHERE name LIKE ${like})`) } },
        {
          subCategoryId: {
            [Op.in]: sequelize.literal(`(SELECT id FROM sub_categories WHERE name LIKE ${like})`),
          },
        },
        { categoryId: { [Op.in]: sequelize.literal(`(SELECT id FROM categories WHERE name LIKE ${like})`) } },
      ],
    });
  }

  // Price / popularity are per-variant aggregates, so sort in memory (a shop catalogue is small).
  const products = await Product.findAll({
    where,
    include: productInclude,
    order: [['createdAt', 'DESC'], ...variantOrder],
  });
  const cards = products.map(card).filter((c) => c.price !== null);
  if (sort === 'price_asc') cards.sort((a, b) => a.price! - b.price!);
  if (sort === 'price_desc') cards.sort((a, b) => b.price! - a.price!);
  if (sort === 'popular') cards.sort((a, b) => b.soldCount - a.soldCount);
  if (sort === 'featured') cards.sort((a, b) => Number(b.inStock) - Number(a.inStock));

  res.json({
    data: cards.slice((page - 1) * limit, page * limit).map(({ soldCount: _s, ...c }) => c),
    meta: { page, limit, total: cards.length },
  });
});

/** GET /store/products/:id */
router.get(
  '/products/:id',
  validate({ params: z.object({ id: z.coerce.number().int().positive() }) }),
  async (_req, res) => {
    const { id } = res.locals.params as { id: number };
    const p = await Product.findOne({
      where: { id, ...visible },
      include: productInclude,
      order: variantOrder,
    });
    if (!p) throw ApiError.notFound('Product not found');

    const variants = (p.variants ?? []).map((v) => ({
      id: v.id,
      sku: v.barcode,
      size: v.size ? { id: v.size.id, name: v.size.name } : null,
      color: v.color ? { id: v.color.id, name: v.color.name, hex: v.color.hexCode } : null,
      material: v.material ? { id: v.material.id, name: v.material.name } : null,
      mrp: Number(v.mrp),
      price: Number(v.sellingPrice),
      stock: v.stockQty,
      status: v.stockQty <= 0 ? 'out_of_stock' : v.stockQty <= v.lowStockThreshold ? 'low_stock' : 'in_stock',
    }));
    const uniqBy = <T extends { id: number } | null>(xs: T[]) => [
      ...new Map(xs.filter(Boolean).map((x) => [x!.id, x!])).values(),
    ];

    // "You may also like": same product type first, then others
    const findRelated = (categoryId: any, limit: number) =>
      Product.findAll({
        where: { ...visible, id: { [Op.ne]: p.id }, categoryId },
        include: productInclude,
        order: [['createdAt', 'DESC'], ...variantOrder],
        limit,
      });
    const related = await findRelated(p.categoryId ?? { [Op.is]: null }, 4);
    if (related.length < 4) {
      related.push(
        ...(await findRelated(
          p.categoryId ? { [Op.ne]: p.categoryId } : { [Op.not]: null },
          4 - related.length,
        )),
      );
    }

    res.json({
      data: {
        ...(({ soldCount: _s, ...c }) => c)(card(p)),
        description: p.description,
        sizeSystem: p.sizeSystem?.name ?? null,
        gstPercent: Number(p.gstPercent),
        // option lists for the size / colour / material pickers (sizes already in size-system order)
        options: {
          sizes: uniqBy(variants.map((v) => v.size)),
          colors: uniqBy(variants.map((v) => v.color)),
          materials: uniqBy(variants.map((v) => v.material)),
        },
        variants,
        related: related.map(card).map(({ soldCount: _s, ...c }) => c),
      },
    });
  },
);

export default router;
