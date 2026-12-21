import {
  CreationOptional,
  DataTypes,
  ForeignKey,
  InferAttributes,
  InferCreationAttributes,
  Model,
  Sequelize,
} from 'sequelize';
import type { ProductVariant } from './ProductVariant';
import type { Sale } from './Sale';

export class SaleItem extends Model<InferAttributes<SaleItem>, InferCreationAttributes<SaleItem>> {
  declare id: CreationOptional<number>;
  declare saleId: ForeignKey<Sale['id']>;
  declare variantId: ForeignKey<ProductVariant['id']> | null;
  declare productName: string;
  declare sku: string;
  declare barcode: string;
  declare variantLabel: string;
  declare unitPrice: string;
  declare quantity: number;
  declare discountPercent: string;
  declare discountAmount: string;
  declare gstPercent: string;
  declare taxableAmount: string;
  declare gstAmount: string;
  declare lineTotal: string;
  declare createdAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    SaleItem.init(
      {
        id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
        productName: { type: DataTypes.STRING(160), allowNull: false },
        sku: { type: DataTypes.STRING(60), allowNull: false },
        barcode: { type: DataTypes.STRING(60), allowNull: false },
        variantLabel: { type: DataTypes.STRING(180), allowNull: false, defaultValue: '' },
        unitPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
        discountPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
        discountAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        gstPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
        taxableAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        gstAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        lineTotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        createdAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'sale_items', updatedAt: false },
    );
  }
}
