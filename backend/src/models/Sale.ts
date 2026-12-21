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
import type { SaleItem } from './SaleItem';
import type { SalePayment } from './SalePayment';
import type { User } from './User';

export const PAYMENT_METHODS = ['cash', 'upi', 'card'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export class Sale extends Model<InferAttributes<Sale>, InferCreationAttributes<Sale>> {
  declare id: CreationOptional<number>;
  declare invoiceNumber: CreationOptional<string | null>;
  declare requestId: string;
  declare requestHash: string;
  declare paymentStatus: CreationOptional<'paid'>;
  declare customerName: CreationOptional<string | null>;
  declare customerPhone: CreationOptional<string | null>;
  declare storeAddress: CreationOptional<string | null>;
  declare storePhone: CreationOptional<string | null>;
  declare subtotal: string;
  declare discountTotal: string;
  declare gstTotal: string;
  declare grandTotal: string;
  declare amountReceived: string;
  declare changeDue: string;
  declare userId: ForeignKey<User['id']> | null;
  declare createdAt: CreationOptional<Date>;

  declare items?: NonAttribute<SaleItem[]>;
  declare payments?: NonAttribute<SalePayment[]>;

  static initModel(sequelize: Sequelize) {
    Sale.init(
      {
        id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
        invoiceNumber: { type: DataTypes.STRING(30), allowNull: true, unique: true },
        requestId: { type: DataTypes.STRING(36), allowNull: false, unique: true },
        requestHash: { type: DataTypes.STRING(64), allowNull: false },
        paymentStatus: { type: DataTypes.ENUM('paid'), allowNull: false, defaultValue: 'paid' },
        customerName: { type: DataTypes.STRING(120), allowNull: true },
        customerPhone: { type: DataTypes.STRING(20), allowNull: true },
        storeAddress: { type: DataTypes.STRING(255), allowNull: true },
        storePhone: { type: DataTypes.STRING(20), allowNull: true },
        subtotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        discountTotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        gstTotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        grandTotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        amountReceived: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
        changeDue: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        createdAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'sales', updatedAt: false },
    );
  }
}
