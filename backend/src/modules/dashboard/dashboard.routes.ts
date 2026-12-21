import { Router } from 'express';
import { authenticate, requirePermission } from '../../middlewares/auth';
import { Product, ProductVariant, StockMovement } from '../../models';
import {
  dailySales,
  lowStock,
  salesBy,
  stockByCategory,
  topProducts,
  totals,
} from '../inventory/reports.service';
import { variantInclude, variantLabel } from '../products/products.shared';

/**
 * GET /dashboard?days=7  - everything the admin dashboard shows, in one call:
 * tiles, sales per day, stock & revenue by type, revenue by brand, top products, low stock, recent movements.
 */
const router = Router();
router.use(authenticate, requirePermission('dashboard', 'view'));

router.get('/', async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 90);

  const [tiles, daily, stock, revenueByCategory, revenueByBrand, top, low, recent] = await Promise.all([
    totals(),
    dailySales(days),
    stockByCategory(),
    salesBy('category'),
    salesBy('brand'),
    topProducts(5),
    lowStock(5),
    StockMovement.findAll({
      include: [
        {
          model: ProductVariant,
          as: 'variant',
          attributes: ['id', 'barcode'],
          include: [{ model: Product, as: 'product', attributes: ['id', 'name'] }, ...variantInclude],
        },
      ],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: 7,
    }),
  ]);

  res.json({
    data: {
      tiles,
      sales: {
        days: daily,
        totalRevenue: daily.reduce((a, d) => a + d.revenue, 0),
        totalUnits: daily.reduce((a, d) => a + d.units, 0),
      },
      stockByCategory: stock.filter((s) => s.categoryId !== null),
      revenueByCategory,
      revenueByBrand: revenueByBrand.filter((b) => b.revenue !== 0),
      topProducts: top,
      lowStock: low,
      recentMovements: recent.map((m) => ({
        id: m.id,
        createdAt: m.createdAt,
        reason: m.reason,
        qtyChange: m.qtyChange,
        stockAfter: m.stockAfter,
        barcode: m.variant?.barcode,
        productId: m.variant?.product?.id,
        name: m.variant?.product?.name,
        label: m.variant ? variantLabel(m.variant) : '',
      })),
    },
  });
});

export default router;
