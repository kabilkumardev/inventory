import { sequelize } from '../config/database';
import { Category } from './Category';
import { Brand, Color, Material, Size, SizeSystem, SubCategory } from './Masters';
import { Product } from './Product';
import { Role, RolePermission } from './Role';
import { ProductVariant } from './ProductVariant';
import { Sale } from './Sale';
import { SaleItem } from './SaleItem';
import { SalePayment } from './SalePayment';
import { StockMovement } from './StockMovement';
import { User } from './User';
import { Setting } from './Setting';

Role.initModel(sequelize);
RolePermission.initModel(sequelize);
User.initModel(sequelize);
Category.initModel(sequelize);
Brand.initModel(sequelize);
Color.initModel(sequelize);
Material.initModel(sequelize);
SizeSystem.initModel(sequelize);
Size.initModel(sequelize);
SubCategory.initModel(sequelize);
Product.initModel(sequelize);
ProductVariant.initModel(sequelize);
Sale.initModel(sequelize);
SaleItem.initModel(sequelize);
SalePayment.initModel(sequelize);
StockMovement.initModel(sequelize);
Setting.initModel(sequelize);

// Roles & permissions
Role.hasMany(RolePermission, { foreignKey: 'roleId', as: 'permissions', onDelete: 'CASCADE' });
RolePermission.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });
Role.hasMany(User, { foreignKey: 'roleId', as: 'users' });
User.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

// Masters
SizeSystem.hasMany(Size, { foreignKey: 'sizeSystemId', as: 'sizes', onDelete: 'CASCADE' });
Size.belongsTo(SizeSystem, { foreignKey: 'sizeSystemId', as: 'sizeSystem' });
Category.hasMany(SubCategory, { foreignKey: 'categoryId', as: 'subCategories', onDelete: 'CASCADE' });
SubCategory.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });
Category.belongsTo(SizeSystem, { foreignKey: 'defaultSizeSystemId', as: 'defaultSizeSystem' });

// Products
Category.hasMany(Product, { foreignKey: 'categoryId', as: 'products' });
Product.belongsTo(Category, { foreignKey: 'categoryId', as: 'category' });
Product.belongsTo(Brand, { foreignKey: 'brandId', as: 'brand' });
Product.belongsTo(SubCategory, { foreignKey: 'subCategoryId', as: 'subCategory' });
Product.belongsTo(SizeSystem, { foreignKey: 'sizeSystemId', as: 'sizeSystem' });

Product.hasMany(ProductVariant, { foreignKey: 'productId', as: 'variants', onDelete: 'CASCADE' });
ProductVariant.belongsTo(Product, { foreignKey: 'productId', as: 'product' });
ProductVariant.belongsTo(Size, { foreignKey: 'sizeId', as: 'size' });
ProductVariant.belongsTo(Color, { foreignKey: 'colorId', as: 'color' });
ProductVariant.belongsTo(Material, { foreignKey: 'materialId', as: 'material' });

// Stock movements
ProductVariant.hasMany(StockMovement, { foreignKey: 'variantId', as: 'movements' });
StockMovement.belongsTo(ProductVariant, { foreignKey: 'variantId', as: 'variant' });
StockMovement.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Sales and receipts
User.hasMany(Sale, { foreignKey: 'userId', as: 'sales' });
Sale.belongsTo(User, { foreignKey: 'userId', as: 'cashier' });
Sale.hasMany(SaleItem, { foreignKey: 'saleId', as: 'items', onDelete: 'CASCADE' });
SaleItem.belongsTo(Sale, { foreignKey: 'saleId', as: 'sale' });
Sale.hasMany(SalePayment, { foreignKey: 'saleId', as: 'payments', onDelete: 'CASCADE' });
SalePayment.belongsTo(Sale, { foreignKey: 'saleId', as: 'sale' });
ProductVariant.hasMany(SaleItem, { foreignKey: 'variantId', as: 'saleItems' });
SaleItem.belongsTo(ProductVariant, { foreignKey: 'variantId', as: 'variant' });

export {
  sequelize,
  Brand,
  Category,
  Color,
  Material,
  Product,
  ProductVariant,
  Role,
  RolePermission,
  Sale,
  SaleItem,
  SalePayment,
  Size,
  SizeSystem,
  StockMovement,
  SubCategory,
  User,
  Setting,
};
