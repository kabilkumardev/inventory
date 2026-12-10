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
import type { ProductVariant } from './ProductVariant';
import type { User } from './User';

export const MOVEMENT_REASONS = ['opening', 'stock_in', 'sale', 'return', 'damaged', 'adjustment'] as const;
export type MovementReason = (typeof MOVEMENT_REASONS)[number];

/** Append-only audit log: one row per stock change. */
export class StockMovement extends Model<
  InferAttributes<StockMovement>,
  InferCreationAttributes<StockMovement>
> {
  declare id: CreationOptional<number>;
  declare variantId: ForeignKey<ProductVariant['id']>;
  declare reason: MovementReason;
  /** + adds stock, - removes stock */
  declare qtyChange: number;
  declare stockBefore: number;
  declare stockAfter: number;
  /** Selling price at the time of the movement (used for revenue). */
  declare unitPrice: CreationOptional<string>;
  declare note: CreationOptional<string | null>;
  declare userId: ForeignKey<User['id']> | null;
  declare createdAt: CreationOptional<Date>;

  declare variant?: NonAttribute<ProductVariant>;

  static initModel(sequelize: Sequelize) {
    StockMovement.init(
      {
        id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        reason: { type: DataTypes.ENUM(...MOVEMENT_REASONS), allowNull: false },
        qtyChange: { type: DataTypes.INTEGER, allowNull: false },
        stockBefore: { type: DataTypes.INTEGER, allowNull: false },
        stockAfter: { type: DataTypes.INTEGER, allowNull: false },
        unitPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        note: { type: DataTypes.STRING(255), allowNull: true },
        createdAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'stock_movements', updatedAt: false },
    );
  }
}
