import { Router } from 'express';
import { sequelize } from '../models';
import authRoutes from '../modules/auth/auth.routes';
import billingRoutes from '../modules/billing/billing.routes';
import dashboardRoutes from '../modules/dashboard/dashboard.routes';
import inventoryRoutes from '../modules/inventory/inventory.routes';
import masterRoutes from '../modules/masters/masters.routes';
import productRoutes from '../modules/products/products.routes';
import storeRoutes from '../modules/store/store.routes';

const router = Router();

router.get('/health', async (_req, res) => {
  await sequelize.authenticate();
  res.json({ status: 'ok', db: 'up', time: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/products', productRoutes);
router.use('/masters', masterRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/billing', billingRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/store', storeRoutes); // public customer-facing API

// Next modules (per SRS):
// router.use('/employees', employeeRoutes);
// router.use('/incentives', incentiveRoutes);
// router.use('/reports', reportRoutes);

export default router;
