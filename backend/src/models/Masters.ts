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

/** Shared columns for the simple lookup tables (brands, colours, materials, size systems). */
const base = {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  createdAt: DataTypes.DATE,
  updatedAt: DataTypes.DATE,
};

abstract class MasterModel<M extends Model> extends Model<InferAttributes<M>, InferCreationAttributes<M>> {}

export class Brand extends MasterModel<Brand> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare sortOrder: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Brand.init(base, { sequelize, tableName: 'brands' });
  }
}

export class Material extends MasterModel<Material> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare sortOrder: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Material.init(base, { sequelize, tableName: 'materials' });
  }
}

export class Color extends MasterModel<Color> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare hexCode: CreationOptional<string | null>;
  declare sortOrder: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Color.init(
      { ...base, hexCode: { type: DataTypes.STRING(9), allowNull: true } },
      { sequelize, tableName: 'colors' },
    );
  }
}

/** e.g. General (S/M/L), Centimeter (38 cm...), Waist (28, 30...), Free Size */
export class SizeSystem extends MasterModel<SizeSystem> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare sortOrder: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare sizes?: NonAttribute<Size[]>;

  static initModel(sequelize: Sequelize) {
    SizeSystem.init(base, { sequelize, tableName: 'size_systems' });
  }
}

export class Size extends MasterModel<Size> {
  declare id: CreationOptional<number>;
  declare sizeSystemId: ForeignKey<SizeSystem['id']>;
  declare name: string;
  declare sortOrder: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Size.init(
      { ...base, name: { type: DataTypes.STRING(30), allowNull: false } },
      { sequelize, tableName: 'sizes', indexes: [{ unique: true, fields: ['size_system_id', 'name'] }] },
    );
  }
}

export class SubCategory extends MasterModel<SubCategory> {
  declare id: CreationOptional<number>;
  declare categoryId: ForeignKey<Category['id']>;
  declare name: string;
  declare sortOrder: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    SubCategory.init(
      { ...base, name: { type: DataTypes.STRING(100), allowNull: false } },
      {
        sequelize,
        tableName: 'sub_categories',
        indexes: [{ unique: true, fields: ['category_id', 'name'] }],
      },
    );
  }
}
