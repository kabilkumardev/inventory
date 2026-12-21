import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../src/utils/ApiError';
import {
  executeBarcodeScan,
  type ScanRepository,
  type ScanVariant,
} from '../src/modules/inventory/scan.service';

const adminModes = { lookup: true, out: true, in: true };
/** Default Sales role: Billing › View + Create, no Inventory Edit (Stock In) */
const salesModes = { lookup: true, out: true, in: false };

function createRepository(initialStock: number) {
  const variant: ScanVariant = {
    id: 8,
    barcode: 'JK10000001',
    stockQty: initialStock,
    sellingPrice: '499.00',
    product: { name: 'Classic Tee' },
    size: { name: 'M' },
    color: { name: 'Blue' },
    material: { name: 'Cotton' },
  };
  const movements: Array<{ delta: number; reason: string; userId: number }> = [];
  let sold = 0;
  const repository: ScanRepository = {
    async findByBarcode(barcode) {
      return barcode === variant.barcode ? { id: variant.id, stockQty: variant.stockQty } : null;
    },
    async updateStock({ delta, reason, userId }) {
      const before = variant.stockQty;
      const after = before + delta;
      if (after < 0) throw ApiError.conflict(`Not enough stock: only ${before} left`);
      variant.stockQty = after;
      if (reason === 'sale') sold += -delta;
      movements.push({ delta, reason, userId });
      return { before, after };
    },
    async loadVariant() {
      return variant;
    },
  };

  return { repository, variant, movements, getSold: () => sold };
}

test('stock-in scans add quantity and record a movement', async () => {
  const state = createRepository(4);
  const result = await executeBarcodeScan(
    { barcode: 'JK10000001', mode: 'in', qty: 3 },
    { userId: 2, allowedModes: adminModes },
    state.repository,
  );

  assert.equal(result.before, 4);
  assert.equal(result.after, 7);
  assert.equal(result.name, 'Classic Tee');
  assert.equal(result.size, 'M / Blue / Cotton');
  assert.deepEqual(state.movements, [{ delta: 3, reason: 'stock_in', userId: 2 }]);
});

test('stock-out scans decrease stock and increment sold quantity', async () => {
  const state = createRepository(5);
  const result = await executeBarcodeScan(
    { barcode: 'JK10000001', mode: 'out', qty: 2 },
    { userId: 3, allowedModes: salesModes },
    state.repository,
  );

  assert.equal(result.after, 3);
  assert.equal(state.getSold(), 2);
  assert.deepEqual(state.movements, [{ delta: -2, reason: 'sale', userId: 3 }]);
});

test('lookup returns product details without changing stock', async () => {
  const state = createRepository(6);
  const result = await executeBarcodeScan(
    { barcode: 'JK10000001', mode: 'lookup', qty: 1 },
    { userId: 4, allowedModes: salesModes },
    state.repository,
  );

  assert.equal(result.stock, 6);
  assert.equal(result.qty, 0);
  assert.equal(state.movements.length, 0);
});

test('unknown barcodes return 404', async () => {
  const state = createRepository(6);

  await assert.rejects(
    executeBarcodeScan(
      { barcode: 'UNKNOWN', mode: 'lookup', qty: 1 },
      { userId: 4, allowedModes: salesModes },
      state.repository,
    ),
    (error: unknown) => error instanceof ApiError && error.status === 404,
  );
});

test('stock-out with insufficient stock returns a clear 400 error', async () => {
  const state = createRepository(1);

  await assert.rejects(
    executeBarcodeScan(
      { barcode: 'JK10000001', mode: 'out', qty: 2 },
      { userId: 3, allowedModes: salesModes },
      state.repository,
    ),
    (error: unknown) => error instanceof ApiError
      && error.status === 400
      && error.message === 'Insufficient stock',
  );
});

test('stock-in scans are refused without Inventory Edit permission', async () => {
  const state = createRepository(4);

  await assert.rejects(
    executeBarcodeScan(
      { barcode: 'JK10000001', mode: 'in', qty: 1 },
      { userId: 3, allowedModes: salesModes },
      state.repository,
    ),
    (error: unknown) => error instanceof ApiError && error.status === 403,
  );
  assert.equal(state.movements.length, 0);
});
