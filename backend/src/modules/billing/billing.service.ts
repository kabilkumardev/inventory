import { ApiError } from '../../utils/ApiError';
import type { PaymentMethod } from '../../models/Sale';

export const MAX_AMOUNT_CENTS = 999_999_999_999;

export interface RequestedSaleItem {
  barcode: string;
  quantity: number;
  discountPercent: number;
}

export interface RequestedPayment {
  method: PaymentMethod;
  amountCents: number;
  confirmed: boolean;
}

export function normalizeSaleItems(items: RequestedSaleItem[]): RequestedSaleItem[] {
  const grouped = new Map<string, RequestedSaleItem>();
  for (const item of items) {
    const barcode = item.barcode.trim().toUpperCase();
    const existing = grouped.get(barcode);
    if (existing && existing.discountPercent !== item.discountPercent) {
      throw ApiError.badRequest(`Duplicate barcode ${barcode} has conflicting discounts`);
    }
    const quantity = (existing?.quantity ?? 0) + item.quantity;
    if (quantity > 1000) throw ApiError.badRequest('A barcode quantity cannot exceed 1000');
    grouped.set(barcode, { barcode, quantity, discountPercent: item.discountPercent });
  }
  return [...grouped.values()].sort((left, right) => left.barcode.localeCompare(right.barcode));
}

export function priceToCents(price: string | number): number {
  const amount = Number(price);
  if (!Number.isFinite(amount) || amount <= 0) throw ApiError.badRequest('A product has an invalid selling price');
  return Math.round(amount * 100);
}

export function amountFromCents(amount: number): string {
  return `${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, '0')}`;
}

export function calculateSaleLine(
  unitPriceCents: number,
  quantity: number,
  gstPercent: number,
  discountPercent: number,
) {
  const subtotalCents = unitPriceCents * quantity;
  const discountCents = Math.round(subtotalCents * discountPercent / 100);
  const lineTotalCents = subtotalCents - discountCents;
  const gstCents = Math.round(lineTotalCents * gstPercent / (100 + gstPercent));
  return {
    subtotalCents,
    discountCents,
    gstCents,
    taxableCents: lineTotalCents - gstCents,
    lineTotalCents,
  };
}

export function validateSalePayments(payments: RequestedPayment[], grandTotalCents: number) {
  if (!payments.length) throw ApiError.badRequest('Add at least one payment method');
  if (new Set(payments.map((payment) => payment.method)).size !== payments.length) {
    throw ApiError.badRequest('Each payment method can be entered only once');
  }
  if (payments.some((payment) => payment.method !== 'cash' && !payment.confirmed)) {
    throw ApiError.badRequest('Confirm UPI and card payments before completing the sale');
  }

  const amountReceivedCents = payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  if (!Number.isSafeInteger(amountReceivedCents) || amountReceivedCents > MAX_AMOUNT_CENTS) {
    throw ApiError.badRequest('Payment amount exceeds the supported amount');
  }
  if (amountReceivedCents < grandTotalCents) throw ApiError.badRequest('Amount received must cover the bill total');
  const changeDueCents = amountReceivedCents - grandTotalCents;
  const cashReceivedCents = payments
    .filter((payment) => payment.method === 'cash')
    .reduce((sum, payment) => sum + payment.amountCents, 0);
  if (changeDueCents > cashReceivedCents) {
    throw ApiError.badRequest('Change due cannot exceed the cash received');
  }
  return { amountReceivedCents, changeDueCents };
}
