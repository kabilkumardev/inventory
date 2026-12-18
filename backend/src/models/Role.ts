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
import {
  emptyPermissions,
  fullPermissions,
  MODULE_KEYS,
  type ModuleKey,
  type PermissionMap,
} from '../modules/roles/permissions';

/** A named set of privileges assigned to users. The built-in Administrator (isSystem) always has full access. */
export class Role extends Model<InferAttributes<Role>, InferCreationAttributes<Role>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare description: CreationOptional<string | null>;
  declare isSystem: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare permissions?: NonAttribute<RolePermission[]>;

  /** View / Create / Edit for every module. Needs `permissions` loaded, except for the system role. */
  permissionMap(): PermissionMap {
    if (this.isSystem) return fullPermissions();
    const map = emptyPermissions();
    for (const p of this.permissions ?? []) {
      if (!MODULE_KEYS.includes(p.module as ModuleKey)) continue;
      map[p.module as ModuleKey] = { view: p.canView, create: p.canCreate, edit: p.canEdit };
    }
    return map;
  }

  static initModel(sequelize: Sequelize) {
    Role.init(
      {
        id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
        name: { type: DataTypes.STRING(60), allowNull: false, unique: true },
        description: { type: DataTypes.STRING(255), allowNull: true },
        isSystem: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'roles' },
    );
  }
}

export class RolePermission extends Model<
  InferAttributes<RolePermission>,
  InferCreationAttributes<RolePermission>
> {
  declare id: CreationOptional<number>;
  declare roleId: ForeignKey<Role['id']>;
  declare module: string;
  declare canView: CreationOptional<boolean>;
  declare canCreate: CreationOptional<boolean>;
  declare canEdit: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    RolePermission.init(
      {
        id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
        module: { type: DataTypes.STRING(40), allowNull: false },
        canView: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        canCreate: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        canEdit: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'role_permissions' },
    );
  }
}
