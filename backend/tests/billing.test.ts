import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../src/utils/ApiError';
import {
  calculateSaleLine,
  normalizeSaleItems,
  priceToCents,
  validateSalePayments,
} from '../src/modules/billing/billing.service';

test('inclusive GST and line discount are calculated in cents', () => {
  const line = calculateSaleLine(priceToCents('110.00'), 2, 10, 10);
  assert.deepEqual(line, {
    subtotalCents: 22000,
    discountCents: 2200,
    gstCents: 1800,
    taxableCents: 18000,
    lineTotalCents: 19800,
  });
});

test('repeated barcodes merge quantities but conflicting discounts are rejected', () => {
  assert.deepEqual(normalizeSaleItems([
    { barcode: 'jk-2', quantity: 1, discountPercent: 5 },
    { barcode: 'JK-2', quantity: 2, discountPercent: 5 },
  ]), [{ barcode: 'JK-2', quantity: 3, discountPercent: 5 }]);
  assert.throws(
    () => normalizeSaleItems([
      { barcode: 'JK-2', quantity: 1, discountPercent: 0 },
      { barcode: 'JK-2', quantity: 1, discountPercent: 5 },
    ]),
    (error: unknown) => error instanceof ApiError && error.status === 400,
  );
});

test('split tender settles the exact total and cash change is calculated', () => {
  assert.deepEqual(validateSalePayments([
    { method: 'cash', amountCents: 10000, confirmed: true },
    { method: 'upi', amountCents: 9800, confirmed: true },
  ], 19800), { amountReceivedCents: 19800, changeDueCents: 0 });
  assert.deepEqual(validateSalePayments([
    { method: 'cash', amountCents: 20000, confirmed: true },
  ], 19800), { amountReceivedCents: 20000, changeDueCents: 200 });
});

test('digital payments must be confirmed and cannot create cash change', () => {
  assert.throws(
    () => validateSalePayments([{ method: 'card', amountCents: 20000, confirmed: false }], 19800),
    (error: unknown) => error instanceof ApiError && error.status === 400,
  );
  assert.throws(
    () => validateSalePayments([{ method: 'upi', amountCents: 20000, confirmed: true }], 19800),
    (error: unknown) => error instanceof ApiError && error.status === 400,
  );
});
