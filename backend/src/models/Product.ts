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
import type { Category } from './Category';
import type { Brand, SizeSystem, SubCategory } from './Masters';
import type { ProductVariant } from './ProductVariant';

export class Product extends Model<InferAttributes<Product>, InferCreationAttributes<Product>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare categoryId: ForeignKey<Category['id']> | null;
  declare brandId: ForeignKey<Brand['id']> | null;
  declare subCategoryId: ForeignKey<SubCategory['id']> | null;
  declare sizeSystemId: ForeignKey<SizeSystem['id']> | null;
  declare description: CreationOptional<string | null>;
  declare hsnCode: CreationOptional<string | null>;
  declare gstPercent: CreationOptional<string>;
  declare isActive: CreationOptional<boolean>;
  declare showInStore: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare category?: NonAttribute<Category>;
  declare brand?: NonAttribute<Brand>;
  declare subCategory?: NonAttribute<SubCategory>;
  declare sizeSystem?: NonAttribute<SizeSystem>;
  declare variants?: NonAttribute<ProductVariant[]>;

  static initModel(sequelize: Sequelize) {
    Product.init(
      {
        id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
        name: { type: DataTypes.STRING(160), allowNull: false },
        description: { type: DataTypes.TEXT, allowNull: true },
        hsnCode: { type: DataTypes.STRING(20), allowNull: true },
        gstPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
        isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        showInStore: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'products' },
    );
  }
}
