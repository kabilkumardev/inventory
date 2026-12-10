import {
  CreationOptional,
  DataTypes,
  ForeignKey,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { Color, Material, Size } from './Masters';
import type { Product } from './Product';

/** A sellable unit: one product in one size/colour/material, with its own barcode and stock. */
export class ProductVariant extends Model<
  InferAttributes<ProductVariant>,
  InferCreationAttributes<ProductVariant>
> {
  declare id: CreationOptional<number>;
  declare productId: ForeignKey<Product['id']>;
  declare sku: string;
  declare barcode: string;
  declare sizeId: ForeignKey<Size['id']> | null;
  declare colorId: ForeignKey<Color['id']> | null;
  declare materialId: ForeignKey<Material['id']> | null;
  declare costPrice: CreationOptional<string>;
  declare mrp: string;
  declare sellingPrice: string;
  declare stockQty: CreationOptional<number>;
  declare soldQty: CreationOptional<number>;
  declare lowStockThreshold: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare product?: NonAttribute<Product>;
  declare size?: NonAttribute<Size>;
  declare color?: NonAttribute<Color>;
  declare material?: NonAttribute<Material>;

  static initModel(sequelize: Sequelize) {
    ProductVariant.init(
      {
        id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
        sku: { type: DataTypes.STRING(60), allowNull: false, unique: true },
        barcode: { type: DataTypes.STRING(60), allowNull: false, unique: true },
        costPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        mrp: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        sellingPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        stockQty: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        soldQty: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        lowStockThreshold: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
        isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'product_variants' },
    );
  }
}
