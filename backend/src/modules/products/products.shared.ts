import type { Includeable } from 'sequelize';
import {
  Brand,
  Category,
  Color,
  Material,
  Product,
  ProductVariant,
  Size,
  SizeSystem,
  SubCategory,
} from '../../models';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export const stockStatus = (v: { stockQty: number; lowStockThreshold: number }): StockStatus =>
  v.stockQty <= 0 ? 'out_of_stock' : v.stockQty <= v.lowStockThreshold ? 'low_stock' : 'in_stock';

/** "M / Black / Cotton" */
export const variantLabel = (v: ProductVariant) =>
  [v.size?.name, v.color?.name, v.material?.name].filter(Boolean).join(' / ');

export const variantInclude: Includeable[] = [
  { model: Size, as: 'size', attributes: ['id', 'name', 'sortOrder'] },
  { model: Color, as: 'color', attributes: ['id', 'name', 'hexCode'] },
  { model: Material, as: 'material', attributes: ['id', 'name'] },
];

export const productMetaInclude: Includeable[] = [
  { model: Category, as: 'category', attributes: ['id', 'name'] },
  { model: Brand, as: 'brand', attributes: ['id', 'name'] },
  { model: SubCategory, as: 'subCategory', attributes: ['id', 'name'] },
  { model: SizeSystem, as: 'sizeSystem', attributes: ['id', 'name'] },
];

/** Product + meta + active variants (with size/colour/material). */
export const productInclude: Includeable[] = [
  ...productMetaInclude,
  {
    model: ProductVariant,
    as: 'variants',
    where: { isActive: true },
    required: false,
    include: variantInclude,
  },
];

export const variantOrder = [
  [{ model: ProductVariant, as: 'variants' }, { model: Size, as: 'size' }, 'sortOrder', 'ASC'],
  [{ model: ProductVariant, as: 'variants' }, 'id', 'ASC'],
] as any[];

export function variantDto(v: ProductVariant) {
  return { ...v.toJSON(), label: variantLabel(v), status: stockStatus(v) };
}

/** Product JSON with totals the admin UI shows (stock, sold, price range). */
export function productDto(p: Product) {
  const variants = p.variants ?? [];
  const prices = variants.map((v) => Number(v.sellingPrice));
  return {
    ...p.toJSON(),
    variants: variants.map(variantDto),
    price: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
    totalStock: variants.reduce((a, v) => a + v.stockQty, 0),
    totalSold: variants.reduce((a, v) => a + v.soldQty, 0),
  };
}
