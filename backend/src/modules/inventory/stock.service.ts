import { QueryTypes, Transaction } from 'sequelize';
import { ProductVariant, sequelize, StockMovement } from '../../models';
import type { MovementReason } from '../../models/StockMovement';
import { ApiError } from '../../utils/ApiError';

export interface AdjustInput {
  /** Find the variant by id or by barcode. */
  variantId?: number;
  barcode?: string;
  /** + adds stock, - removes stock. */
  delta: number;
  reason: MovementReason;
  note?: string | null;
  userId?: number | null;
}

/**
 * The single place where stock changes. Locks the variant row, checks stock can't go negative,
 * updates stock_qty / sold_qty and writes a stock_movements row.
 * Used by the inventory +/- buttons, "set stock", barcode scans and product edits.
 */
export async function adjustStock(input: AdjustInput, outer?: Transaction) {
  const run = async (transaction: Transaction) => {
    const where = input.variantId ? { id: input.variantId } : { barcode: input.barcode ?? '' };
    const variant = await ProductVariant.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
    if (!variant) throw ApiError.notFound('No product found for this barcode');
    if (!input.delta) throw ApiError.badRequest('Quantity change cannot be 0');

    const before = variant.stockQty;
    const after = before + input.delta;
    if (after < 0) {
      throw ApiError.conflict(`Not enough stock: only ${before} left`, {
        stock: before,
        requested: -input.delta,
      });
    }

    // Sales add to sold_qty; returns take it back.
    let sold = variant.soldQty;
    if (input.reason === 'sale') sold += -input.delta;
    if (input.reason === 'return') sold = Math.max(0, sold - input.delta);

    await variant.update({ stockQty: after, soldQty: sold }, { transaction });
    const movement = await StockMovement.create(
      {
        variantId: variant.id,
        reason: input.reason,
        qtyChange: input.delta,
        stockBefore: before,
        stockAfter: after,
        unitPrice: variant.sellingPrice,
        note: input.note ?? null,
        userId: input.userId ?? null,
      },
      { transaction },
    );
    return { variant, movement };
  };

  return outer ? run(outer) : sequelize.transaction(run);
}

/** Sets stock to an exact count (records the difference as an adjustment). */
export async function setStock(
  variantId: number,
  stock: number,
  userId?: number | null,
  note?: string | null,
) {
  return sequelize.transaction(async (t) => {
    const v = await ProductVariant.findByPk(variantId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!v) throw ApiError.notFound('Variant not found');
    const delta = stock - v.stockQty;
    if (!delta) return { variant: v, movement: null };
    return adjustStock({ variantId, delta, reason: 'adjustment', note, userId }, t);
  });
}

/** Next free auto barcode, e.g. JK10000031. Must run inside a transaction. */
export async function nextBarcode(transaction: Transaction, taken: Set<string> = new Set()): Promise<string> {
  for (;;) {
    const isSqlite = sequelize.getDialect() === 'sqlite';
    if (isSqlite) {
      await sequelize.query(
        "CREATE TABLE IF NOT EXISTS sequences (name TEXT PRIMARY KEY, value INTEGER NOT NULL)",
        { transaction },
      );
      await sequelize.query(
        "INSERT OR IGNORE INTO sequences (name, value) VALUES ('barcode', 10000000)",
        { transaction },
      );
    }
    const [row] = await sequelize.query<{ value: string }>(
      "SELECT value FROM sequences WHERE name = 'barcode'",
      { type: QueryTypes.SELECT, transaction },
    );
    const value = Number(row?.value ?? 10000000) + 1;
    if (isSqlite) {
      await sequelize.query(
        "INSERT INTO sequences (name, value) VALUES ('barcode', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value",
        { replacements: [value], transaction },
      );
    } else {
      await sequelize.query(
        "INSERT INTO sequences (name, value) VALUES ('barcode', ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
        { replacements: [value], transaction },
      );
    }
    const code = `JK${value}`;
    if (taken.has(code)) continue;
    const exists = await ProductVariant.count({ where: { barcode: code }, transaction });
    if (!exists) return code;
  }
}
