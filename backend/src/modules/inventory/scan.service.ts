import { ApiError } from '../../utils/ApiError';

export type ScanMode = 'in' | 'out' | 'lookup';
export type ScanStockReason = 'stock_in' | 'sale';

export interface ScanCommand {
  barcode: string;
  mode: ScanMode;
  qty: number;
}

export interface ScanVariant {
  id: number;
  barcode: string;
  stockQty: number;
  sellingPrice: string | number;
  product?: { name: string };
  size?: { name: string } | null;
  color?: { name: string } | null;
  material?: { name: string } | null;
}

export interface ScanRepository {
  findByBarcode(barcode: string): Promise<{ id: number; stockQty: number } | null>;
  updateStock(input: {
    variantId: number;
    delta: number;
    reason: ScanStockReason;
    userId: number;
  }): Promise<{ before: number; after: number }>;
  loadVariant(variantId: number): Promise<ScanVariant | null>;
}

export interface ScanActor {
  userId: number;
  /** POS lookups use Billing permissions; stock changes use Inventory permissions. */
  allowedModes: Record<ScanMode, boolean>;
}

export async function executeBarcodeScan(
  command: ScanCommand,
  actor: ScanActor,
  repository: ScanRepository,
) {
  if (!actor.allowedModes[command.mode]) {
    throw ApiError.forbidden();
  }

  const found = await repository.findByBarcode(command.barcode);
  if (!found) throw ApiError.notFound(`No product found for ${command.barcode}`);

  let before = found.stockQty;
  let after = found.stockQty;
  if (command.mode !== 'lookup') {
    try {
      const changed = await repository.updateStock({
        variantId: found.id,
        delta: command.mode === 'in' ? command.qty : -command.qty,
        reason: command.mode === 'in' ? 'stock_in' : 'sale',
        userId: actor.userId,
      });
      before = changed.before;
      after = changed.after;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        throw ApiError.badRequest('Insufficient stock', error.details);
      }
      throw error;
    }
  }

  const variant = await repository.loadVariant(found.id);
  if (!variant?.product) throw ApiError.notFound(`No product found for ${command.barcode}`);
  const size = [variant.size?.name, variant.color?.name, variant.material?.name].filter(Boolean).join(' / ');

  return {
    name: variant.product.name,
    barcode: variant.barcode,
    size,
    stock: after,
    price: Number(variant.sellingPrice),
    mode: command.mode,
    qty: command.mode === 'lookup' ? 0 : command.qty,
    before,
    after,
    variant,
  };
}
