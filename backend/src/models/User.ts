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
import type { Role } from './Role';

export class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare email: string;
  declare phone: CreationOptional<string | null>;
  declare passwordHash: string;
  declare roleId: ForeignKey<Role['id']>;
  declare employeeCode: CreationOptional<string | null>;
  /** DECIMAL comes back from mysql2 as a string, e.g. "2.50" */
  declare incentivePercent: CreationOptional<string>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare role?: NonAttribute<Role>;

  static initModel(sequelize: Sequelize) {
    User.init(
      {
        id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
        name: { type: DataTypes.STRING(120), allowNull: false },
        email: { type: DataTypes.STRING(160), allowNull: false, unique: true, validate: { isEmail: true } },
        phone: { type: DataTypes.STRING(20), allowNull: true },
        passwordHash: { type: DataTypes.STRING(255), allowNull: false },
        employeeCode: { type: DataTypes.STRING(30), allowNull: true, unique: true },
        incentivePercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
        isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        tableName: 'users',
        defaultScope: { attributes: { exclude: ['passwordHash'] } },
        scopes: { withPassword: {} },
      },
    );
  }
}
