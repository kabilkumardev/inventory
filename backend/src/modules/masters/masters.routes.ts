import { Router } from 'express';
import type { ModelStatic } from 'sequelize';
import { z, ZodTypeAny } from 'zod';
import { authenticate, requirePermission } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { Brand, Category, Color, Material, Product, Setting, Size, SizeSystem, SubCategory } from '../../models';
import { ApiError } from '../../utils/ApiError';

/**
 * Masters / Settings: lookup values used when creating products.
 *
 *   GET    /masters                       everything in one call (for the product form)
 *   GET    /masters/:kind                 list   (kind = categories | brands | colors | materials | size-systems | sub-categories | sizes)
 *   POST   /masters/:kind                 create
 *   PATCH  /masters/:kind/:id             rename / reorder / activate
 *   DELETE /masters/:kind/:id             delete (409 if a product still uses it)
 */
const router = Router();
router.use(authenticate);

const order = [
  ['sortOrder', 'ASC'],
  ['name', 'ASC'],
] as [string, string][];

const common = {
  name: z.string().trim().min(1).max(100),
  sortOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
};

interface Kind {
  model: ModelStatic<any>;
  create: z.AnyZodObject;
  /** query filter for the list endpoint, e.g. ?categoryId= */
  filter?: string;
  /** extra in-use check before delete (FK RESTRICT covers the rest) */
  inUse?: (id: number) => Promise<string | null>;
  /** where clause for the case-insensitive duplicate check */
  scope?: (body: any) => Record<string, unknown>;
}

const KINDS: Record<string, Kind> = {
  categories: {
    model: Category,
    create: z.object({ ...common, defaultSizeSystemId: z.coerce.number().int().positive().nullish() }),
    // products.category_id is ON DELETE SET NULL, so check explicitly
    inUse: async (id) => ((await Product.count({ where: { categoryId: id } })) ? 'product type' : null),
  },
  brands: { model: Brand, create: z.object(common) },
  colors: {
    model: Color,
    create: z.object({
      ...common,
      hexCode: z
        .string()
        .regex(/^#[0-9a-fA-F]{3,8}$/)
        .nullish(),
    }),
  },
  materials: { model: Material, create: z.object(common) },
  'size-systems': { model: SizeSystem, create: z.object(common) },
  'sub-categories': {
    model: SubCategory,
    create: z.object({ ...common, categoryId: z.coerce.number().int().positive() }),
    filter: 'categoryId',
    scope: (b) => ({ categoryId: b.categoryId }),
  },
  sizes: {
    model: Size,
    create: z.object({
      ...common,
      name: z.string().trim().min(1).max(30),
      sizeSystemId: z.coerce.number().int().positive(),
    }),
    filter: 'sizeSystemId',
    scope: (b) => ({ sizeSystemId: b.sizeSystemId }),
    inUse: async (id) => {
      const size = await Size.findByPk(id);
      if (size && (await Size.count({ where: { sizeSystemId: size.sizeSystemId } })) <= 1) {
        throw ApiError.conflict('A size system needs at least one size');
      }
      return null;
    },
  },
};

const kindOf = (name: string) => {
  const k = KINDS[name];
  if (!k) throw ApiError.notFound(`Unknown master "${name}"`);
  return k;
};

const idParams = z.object({ kind: z.string(), id: z.coerce.number().int().positive() });

async function assertUniqueName(k: Kind, body: { name?: string }, ownId?: number, current?: any) {
  if (!body.name) return;
  const scope = k.scope ? k.scope({ ...current?.get(), ...body }) : {};
  const rows: any[] = await k.model.findAll({ where: scope, attributes: ['id', 'name'] });
  if (rows.some((r) => r.id !== ownId && r.name.toLowerCase() === body.name!.toLowerCase())) {
    throw ApiError.conflict(`"${body.name}" already exists`);
  }
}

/** GET /masters */
router.get('/', async (_req, res) => {
  const [categories, brands, sizeSystems, colors, materials, settings] = await Promise.all([
    Category.findAll({
      include: [{ model: SubCategory, as: 'subCategories', separate: true, order }],
      order,
    }),
    Brand.findAll({ order }),
    SizeSystem.findAll({ include: [{ model: Size, as: 'sizes', separate: true, order }], order }),
    Color.findAll({ order }),
    Material.findAll({ order }),
    Setting.findAll({ where: { key: ['barcode_label_width_mm', 'barcode_label_height_mm'] } }),
  ]);
  const settingValues = Object.fromEntries(settings.map((item) => [item.key, item.value]));
  res.json({
    data: {
      categories,
      brands,
      sizeSystems,
      colors,
      materials,
      barcodeLabel: {
        widthMm: Number(settingValues.barcode_label_width_mm || 100),
        heightMm: Number(settingValues.barcode_label_height_mm || 150),
      },
    },
  });
});

/** GET /masters/barcode-label/settings */
router.get('/barcode-label/settings', async (_req, res) => {
  const rows = await Setting.findAll({
    where: { key: ['barcode_label_width_mm', 'barcode_label_height_mm'] },
  });
  const values = Object.fromEntries(rows.map((item) => [item.key, item.value]));
  res.json({
    data: {
      widthMm: Number(values.barcode_label_width_mm || 100),
      heightMm: Number(values.barcode_label_height_mm || 150),
    },
  });
});

/** PATCH /masters/barcode-label/settings */
router.patch('/barcode-label/settings',
  requirePermission('masters', 'edit'),
  async (req, res) => {
    const body = z.object({
      widthMm: z.coerce.number().int().min(20).max(300),
      heightMm: z.coerce.number().int().min(20).max(300),
    }).parse(req.body);

    await Promise.all([
      Setting.upsert({ key: 'barcode_label_width_mm', value: String(body.widthMm) }),
      Setting.upsert({ key: 'barcode_label_height_mm', value: String(body.heightMm) }),
    ]);
    res.json({ data: body });
  },
);

/** GET /masters/:kind?categoryId=&sizeSystemId=&active=true */
router.get('/:kind', async (req, res) => {
  const k = kindOf(String(req.params.kind));
  const where: Record<string, unknown> = {};
  if (k.filter && req.query[k.filter]) where[k.filter] = Number(req.query[k.filter]);
  if (req.query.active === 'true') where.isActive = true;
  res.json({ data: await k.model.findAll({ where, order }) });
});

/** POST /masters/:kind */
router.post('/:kind', requirePermission('masters', 'create'), async (req, res) => {
  const k = kindOf(String(req.params.kind));
  const body = k.create.parse(req.body);
  await assertUniqueName(k, body);
  const row = await k.model.create(body);
  res.status(201).json({ data: row });
});

/** PATCH /masters/:kind/:id */
router.patch(
  '/:kind/:id',
  requirePermission('masters', 'edit'),
  validate({ params: idParams }),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof idParams>;
    const k = kindOf(String(req.params.kind));
    const body = (k.create.partial() as ZodTypeAny).parse(req.body);
    const row = await k.model.findByPk(id);
    if (!row) throw ApiError.notFound();
    await assertUniqueName(k, body, id, row);
    await row.update(body);
    res.json({ data: row });
  },
);

/** DELETE /masters/:kind/:id */
router.delete(
  '/:kind/:id',
  requirePermission('masters', 'edit'),
  validate({ params: idParams }),
  async (req, res) => {
    const { id } = res.locals.params as z.infer<typeof idParams>;
    const k = kindOf(String(req.params.kind));
    const row = await k.model.findByPk(id);
    if (!row) throw ApiError.notFound();
    const used = await k.inUse?.(id);
    if (used) throw ApiError.conflict(`This ${used} is used by a product — change those products first`);
    await row.destroy(); // FK RESTRICT -> ForeignKeyConstraintError -> 409 (see errorHandler)
    res.status(204).end();
  },
);

export default router;
