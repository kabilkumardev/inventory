import { QueryTypes } from 'sequelize';
import { sequelize } from '../../models';

/** Revenue/units come from stock_movements: sales count +, returns count −. */
const SALES = "m.reason IN ('sale', 'return')";
const ACTIVE = 'v.is_active = 1 AND p.is_active = 1';

const select = <T extends object>(sql: string, replacements: unknown[] = []) =>
  sequelize.query<T>(sql, { type: QueryTypes.SELECT, replacements });

const num = <T extends Record<string, unknown>>(rows: T[], ...keys: (keyof T)[]) =>
  rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, Number(r[k] ?? 0)])) }) as T);

/** Variants at / below their low-stock threshold, lowest first. */
export async function lowStock(limit = 10) {
  const rows = await select<any>(
    `SELECT v.id AS variantId, v.barcode, v.stock_qty AS stockQty, v.low_stock_threshold AS lowStockThreshold,
            p.id AS productId, p.name, c.name AS category, b.name AS brand,
            s.name AS size, co.name AS color, co.hex_code AS colorHex, ma.name AS material
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN brands b ON b.id = p.brand_id
       LEFT JOIN sizes s ON s.id = v.size_id
       LEFT JOIN colors co ON co.id = v.color_id
       LEFT JOIN materials ma ON ma.id = v.material_id
      WHERE ${ACTIVE} AND v.stock_qty <= v.low_stock_threshold
      ORDER BY v.stock_qty ASC, p.name ASC
      LIMIT ?`,
    [limit],
  );
  return rows.map((r) => ({
    ...r,
    label: [r.size, r.color, r.material].filter(Boolean).join(' / '),
    status: r.stockQty <= 0 ? 'out_of_stock' : 'low_stock',
  }));
}

/** Most selling products (by units sold). */
export async function topProducts(limit = 5) {
  const rows = await select<any>(
    `SELECT p.id AS productId, p.name, b.name AS brand, c.name AS category,
            COALESCE(SUM(-m.qty_change), 0) AS unitsSold,
            COALESCE(SUM(-m.qty_change * m.unit_price), 0) AS revenue
       FROM stock_movements m
       JOIN product_variants v ON v.id = m.variant_id
       JOIN products p ON p.id = v.product_id
       LEFT JOIN brands b ON b.id = p.brand_id
       LEFT JOIN categories c ON c.id = p.category_id
      WHERE ${SALES} AND p.is_active = 1
      GROUP BY p.id, p.name, b.name, c.name
      HAVING unitsSold > 0
      ORDER BY unitsSold DESC, revenue DESC
      LIMIT ?`,
    [limit],
  );
  return num(rows, 'unitsSold', 'revenue');
}

/** Stock tiles per product type (+ an "All" row with categoryId null). */
export async function stockByCategory() {
  const rows = await select<any>(
    `SELECT c.id AS categoryId, c.name,
            COALESCE(SUM(CASE WHEN ${ACTIVE} THEN v.stock_qty END), 0) AS units,
            COALESCE(SUM(CASE WHEN ${ACTIVE} THEN v.stock_qty * v.selling_price END), 0) AS stockValue,
            COUNT(CASE WHEN ${ACTIVE} THEN v.id END) AS skus,
            COUNT(CASE WHEN ${ACTIVE} AND v.stock_qty <= v.low_stock_threshold THEN v.id END) AS lowCount,
            COUNT(CASE WHEN ${ACTIVE} AND v.stock_qty <= 0 THEN v.id END) AS outCount
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
       LEFT JOIN product_variants v ON v.product_id = p.id
      GROUP BY c.id, c.name, c.sort_order
      ORDER BY c.sort_order, c.name`,
  );
  const list = num(rows, 'units', 'stockValue', 'skus', 'lowCount', 'outCount');
  const sum = (k: string) => list.reduce((a, r: any) => a + r[k], 0);
  return [
    {
      categoryId: null,
      name: 'All',
      units: sum('units'),
      stockValue: sum('stockValue'),
      skus: sum('skus'),
      lowCount: sum('lowCount'),
      outCount: sum('outCount'),
    },
    ...list,
  ];
}

/** Lifetime revenue / units grouped by product type or brand. */
export async function salesBy(group: 'category' | 'brand') {
  const [table, col] = group === 'category' ? ['categories', 'category_id'] : ['brands', 'brand_id'];
  const rows = await select<any>(
    `SELECT g.id, g.name,
            COALESCE(SUM(-m.qty_change), 0) AS unitsSold,
            COALESCE(SUM(-m.qty_change * m.unit_price), 0) AS revenue
       FROM ${table} g
       LEFT JOIN products p ON p.${col} = g.id
       LEFT JOIN product_variants v ON v.product_id = p.id
       LEFT JOIN stock_movements m ON m.variant_id = v.id AND ${SALES}
      GROUP BY g.id, g.name
      ORDER BY revenue DESC, g.name`,
  );
  return num(rows, 'unitsSold', 'revenue');
}

/** Today's date (YYYY-MM-DD) in IST, matching the DB connection timezone (+05:30). */
const istDay = (offsetDays = 0) =>
  new Date(Date.now() + 5.5 * 3600e3 - offsetDays * 864e5).toISOString().slice(0, 10);

/** Daily sales for the last N days (oldest first), zero-filled. */
export async function dailySales(days = 7) {
  const from = istDay(days - 1);
  const dayExpression =
    sequelize.getDialect() === 'sqlite'
      ? "strftime('%Y-%m-%d', m.created_at)"
      : "DATE_FORMAT(m.created_at, '%Y-%m-%d')";
  const rows = await select<any>(
    `SELECT ${dayExpression} AS day,
            SUM(-m.qty_change) AS units, SUM(-m.qty_change * m.unit_price) AS revenue
       FROM stock_movements m
      WHERE ${SALES} AND m.created_at >= ?
      GROUP BY day`,
    [`${from} 00:00:00`],
  );
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return Array.from({ length: days }, (_, i) => {
    const day = istDay(days - 1 - i);
    const r = byDay.get(day);
    return { date: day, units: Number(r?.units ?? 0), revenue: Number(r?.revenue ?? 0) };
  });
}

/** Headline numbers for the dashboard tiles. */
export async function totals() {
  const [stock] = await select<any>(
    `SELECT COUNT(DISTINCT p.id) AS products, COUNT(v.id) AS variants,
            COALESCE(SUM(v.stock_qty), 0) AS units,
            COALESCE(SUM(v.stock_qty * v.selling_price), 0) AS stockValue,
            COALESCE(SUM(v.stock_qty * v.cost_price), 0) AS stockCost,
            COUNT(CASE WHEN v.stock_qty > 0 AND v.stock_qty <= v.low_stock_threshold THEN 1 END) AS lowStock,
            COUNT(CASE WHEN v.stock_qty <= 0 THEN 1 END) AS outOfStock
       FROM products p JOIN product_variants v ON v.product_id = p.id
      WHERE ${ACTIVE}`,
  );
  const [sales] = await select<any>(
    `SELECT COALESCE(SUM(-m.qty_change), 0) AS unitsSold, COALESCE(SUM(-m.qty_change * m.unit_price), 0) AS revenue
       FROM stock_movements m WHERE ${SALES}`,
  );
  return Object.fromEntries(Object.entries({ ...stock, ...sales }).map(([k, v]) => [k, Number(v)]));
}
