import { createHash } from 'node:crypto';
import { Router } from 'express';
import { Op, UniqueConstraintError } from 'sequelize';
import { z } from 'zod';
import { authenticate, can, requireAnyPermission, requirePermission } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { Product, ProductVariant, Sale, SaleItem, SalePayment, sequelize } from '../../models';
import { PAYMENT_METHODS } from '../../models/Sale';
import { ApiError } from '../../utils/ApiError';
import { adjustStock } from '../inventory/stock.service';
import { variantInclude, variantLabel } from '../products/products.shared';
import {
  amountFromCents,
  calculateSaleLine,
  normalizeSaleItems,
  priceToCents,
  validateSalePayments,
  MAX_AMOUNT_CENTS,
  type RequestedSaleItem,
} from './billing.service';

const router = Router();
router.use(authenticate);
const createSaleSchema = z.object({
  requestId: z.string().uuid(),
  customerName: z.string().trim().max(120).nullish(),
  customerPhone: z.string().trim().max(20).nullish(),
  storeAddress: z.string().trim().max(255).nullish(),
  storePhone: z.string().trim().max(20).nullish(),
  items: z.array(z.object({
    barcode: z.string().trim().min(1).max(60),
    quantity: z.coerce.number().int().min(1).max(1000),
    discountPercent: z.coerce.number().min(0).max(100).multipleOf(0.01).default(0),
  })).min(1).max(100),
  payments: z.array(z.object({
    method: z.enum(PAYMENT_METHODS),
    amountCents: z.coerce.number().int().min(1).max(MAX_AMOUNT_CENTS),
    confirmed: z.boolean().default(false),
  })).min(1).max(3),
}).superRefine((body, context) => {
  if (new Set(body.payments.map((payment) => payment.method)).size !== body.payments.length) {
    context.addIssue({ code: 'custom', path: ['payments'], message: 'Each payment method can be entered only once' });
  }
});

const historyQuery = z.object({
  q: z.string().trim().max(160).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).refine((query) => !query.from || !query.to || query.from <= query.to, {
  message: '`from` must be on or before `to`',
  path: ['to'],
});

function istDayBoundary(day: Date, dayOffset = 0) {
  const utcMidnight = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + dayOffset);
  return new Date(utcMidnight - 330 * 60 * 1000);
}

async function loadSale(id: number, transaction?: import('sequelize').Transaction) {
  const sale = await Sale.findByPk(id, {
    include: [
      { model: SaleItem, as: 'items', separate: true, order: [['id', 'ASC']] },
      { model: SalePayment, as: 'payments', separate: true, order: [['id', 'ASC']] },
    ],
    transaction,
  });
  if (!sale) throw ApiError.notFound('Invoice not found');
  return sale;
}

router.post('/', requirePermission('billing', 'create'), validate({ body: createSaleSchema }), async (req, res) => {
  const body = req.body as z.infer<typeof createSaleSchema>;
  const items = normalizeSaleItems(body.items);
  if (!can(req.user, 'billing', 'edit') && items.some((item) => item.discountPercent > 0)) {
    throw ApiError.forbidden('Only an admin can apply line discounts');
  }
  const payments = [...body.payments].sort((left, right) => left.method.localeCompare(right.method));
  const saleData = {
    customerName: body.customerName || null,
    customerPhone: body.customerPhone || null,
    storeAddress: body.storeAddress || null,
    storePhone: body.storePhone || null,
    items,
    payments,
  };
  const requestHash = createHash('sha256').update(JSON.stringify(saleData)).digest('hex');

  const createSale = async () => sequelize.transaction(async (transaction) => {
    const previous = await Sale.findOne({ where: { requestId: body.requestId }, transaction });
    if (previous) {
      if (previous.requestHash !== requestHash) {
        throw ApiError.conflict('This request ID was already used for a different sale');
      }
      return { sale: await loadSale(previous.id, transaction), created: false };
    }

    const lines: Array<{
      variant: ProductVariant;
      requested: RequestedSaleItem;
      unitPriceCents: number;
      gstPercent: number;
      lineTotals: ReturnType<typeof calculateSaleLine>;
    }> = [];
    for (const requested of items) {
      const variant = await ProductVariant.findOne({
        where: { barcode: requested.barcode, isActive: true },
        include: [{
          model: Product,
          as: 'product',
          attributes: ['id', 'name', 'gstPercent'],
          where: { isActive: true },
          required: true,
        }, ...variantInclude],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!variant) throw ApiError.notFound(`No product found for barcode ${requested.barcode}`);
      if (variant.stockQty < requested.quantity) {
        throw ApiError.conflict(`Not enough stock for ${variant.product!.name}: only ${variant.stockQty} left`, {
          barcode: requested.barcode,
          stock: variant.stockQty,
          requested: requested.quantity,
        });
      }
      const unitPriceCents = priceToCents(variant.sellingPrice);
      const gstPercent = Number(variant.product!.gstPercent);
      const lineTotals = calculateSaleLine(unitPriceCents, requested.quantity, gstPercent, requested.discountPercent);
      lines.push({ variant, requested, unitPriceCents, gstPercent, lineTotals });
    }

    const totals = lines.reduce((result, line) => ({
      subtotalCents: result.subtotalCents + line.lineTotals.subtotalCents,
      discountCents: result.discountCents + line.lineTotals.discountCents,
      gstCents: result.gstCents + line.lineTotals.gstCents,
      grandTotalCents: result.grandTotalCents + line.lineTotals.lineTotalCents,
    }), { subtotalCents: 0, discountCents: 0, gstCents: 0, grandTotalCents: 0 });
    const allTotals = [totals.subtotalCents, totals.discountCents, totals.gstCents, totals.grandTotalCents];
    if (allTotals.some((amount) => !Number.isSafeInteger(amount) || amount > MAX_AMOUNT_CENTS)) {
      throw ApiError.badRequest('Invoice total exceeds the supported amount');
    }
    if (totals.grandTotalCents <= 0) throw ApiError.badRequest('Invoice total must be greater than zero');

    const paymentTotals = validateSalePayments(payments, totals.grandTotalCents);
    const sale = await Sale.create({
      invoiceNumber: null,
      requestId: body.requestId,
      requestHash,
      paymentStatus: 'paid',
      customerName: saleData.customerName,
      customerPhone: saleData.customerPhone,
      storeAddress: saleData.storeAddress,
      storePhone: saleData.storePhone,
      subtotal: amountFromCents(totals.subtotalCents),
      discountTotal: amountFromCents(totals.discountCents),
      gstTotal: amountFromCents(totals.gstCents),
      grandTotal: amountFromCents(totals.grandTotalCents),
      amountReceived: amountFromCents(paymentTotals.amountReceivedCents),
      changeDue: amountFromCents(paymentTotals.changeDueCents),
      userId: req.user!.id,
    }, { transaction });
    const invoiceNumber = `JK-${String(sale.id).padStart(8, '0')}`;
    await sale.update({ invoiceNumber }, { transaction });

    for (const line of lines) {
      await adjustStock({
        variantId: line.variant.id,
        delta: -line.requested.quantity,
        reason: 'sale',
        note: invoiceNumber,
        userId: req.user!.id,
      }, transaction);
      await SaleItem.create({
        saleId: sale.id,
        variantId: line.variant.id,
        productName: line.variant.product!.name,
        sku: line.variant.sku,
        barcode: line.variant.barcode,
        variantLabel: variantLabel(line.variant),
        unitPrice: amountFromCents(line.unitPriceCents),
        quantity: line.requested.quantity,
        discountPercent: line.requested.discountPercent.toFixed(2),
        discountAmount: amountFromCents(line.lineTotals.discountCents),
        gstPercent: line.gstPercent.toFixed(2),
        taxableAmount: amountFromCents(line.lineTotals.taxableCents),
        gstAmount: amountFromCents(line.lineTotals.gstCents),
        lineTotal: amountFromCents(line.lineTotals.lineTotalCents),
      }, { transaction });
    }
    await SalePayment.bulkCreate(payments.map((payment) => ({
      saleId: sale.id,
      method: payment.method,
      amount: amountFromCents(payment.amountCents),
      confirmed: payment.method === 'cash' || payment.confirmed,
    })), { transaction });

    return { sale: await loadSale(sale.id, transaction), created: true };
  });

  try {
    const result = await createSale();
    res.status(result.created ? 201 : 200).json({ data: result.sale });
  } catch (error) {
    if (!(error instanceof UniqueConstraintError)) throw error;
    const previous = await Sale.findOne({ where: { requestId: body.requestId } });
    if (!previous) throw error;
    if (previous.requestHash !== requestHash) {
      throw ApiError.conflict('This request ID was already used for a different sale');
    }
    res.status(200).json({ data: await loadSale(previous.id) });
  }
});

router.get('/', requireAnyPermission(['sales', 'view'], ['billing', 'create']), validate({ query: historyQuery }), async (_req, res) => {
  const { q, from, to, page, limit } = res.locals.query as z.infer<typeof historyQuery>;
  const createdAt: Record<symbol, Date> = {};
  if (from) createdAt[Op.gte] = istDayBoundary(from);
  if (to) createdAt[Op.lt] = istDayBoundary(to, 1);
  const where: Record<string | symbol, unknown> = {};
  if (Object.keys(createdAt).length) where.createdAt = createdAt;
  if (q) {
    where[Op.or] = [
      { invoiceNumber: { [Op.like]: `%${q}%` } },
      { customerName: { [Op.like]: `%${q}%` } },
      { customerPhone: { [Op.like]: `%${q}%` } },
    ];
  }
  const { rows, count } = await Sale.findAndCountAll({
    where,
    include: [{ model: SalePayment, as: 'payments', separate: true }],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });
  res.json({ data: rows, meta: { page, limit, total: count } });
});

router.get('/:id', requireAnyPermission(['sales', 'view'], ['billing', 'create']), validate({ params: z.object({ id: z.coerce.number().int().positive() }) }), async (_req, res) => {
  const { id } = res.locals.params as { id: number };
  res.json({ data: await loadSale(id) });
});

export default router;
