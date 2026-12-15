import {
  CreationOptional,
  DataTypes,
  ForeignKey,
  InferAttributes,
  InferCreationAttributes,
  Model,
  Sequelize,
} from 'sequelize';
import type { PaymentMethod, Sale } from './Sale';

export class SalePayment extends Model<InferAttributes<SalePayment>, InferCreationAttributes<SalePayment>> {
  declare id: CreationOptional<number>;
  declare saleId: ForeignKey<Sale['id']>;
  declare method: PaymentMethod;
  declare amount: string;
  declare confirmed: boolean;
  declare createdAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    SalePayment.init(
      {
        id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
        method: { type: DataTypes.ENUM('cash', 'upi', 'card'), allowNull: false },
        amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        confirmed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        createdAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'sale_payments', updatedAt: false },
    );
  }
}
