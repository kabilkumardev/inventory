'use strict';

/**
 * Roles & permissions.
 *
 * Replaces the fixed users.role enum (admin / manager / sales) with editable roles:
 *   roles             one row per role; is_system = 1 marks the built-in Administrator (always full access)
 *   role_permissions  View / Create / Edit per role per module
 *   users.role_id     the role assigned to each user
 *
 * Manager and Sales are seeded with the access they had before this migration, and existing users keep it.
 */

// Frozen copy of the starting permissions: migrations must not import app code that may change later.
const V = { can_view: true, can_create: false, can_edit: false };
const VC = { can_view: true, can_create: true, can_edit: false };
const VCE = { can_view: true, can_create: true, can_edit: true };

const ROLES = [
  { key: 'admin', name: 'Administrator', description: 'Full access to everything. Cannot be edited or deleted.', is_system: true, permissions: {} },
  {
    key: 'manager',
    name: 'Manager',
    description: 'Manages products, stock and masters. Bills without discounts.',
    is_system: false,
    permissions: { products: VCE, inventory: VCE, scan: VCE, billing: VC, sales: V, masters: VCE },
  },
  {
    key: 'sales',
    name: 'Sales',
    description: 'Billing, sale scans and stock lookup.',
    is_system: false,
    permissions: { inventory: VC, scan: VC, billing: VC, sales: V },
  },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    const timestamps = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
    };

    await queryInterface.createTable('roles', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      name: { type: Sequelize.STRING(60), allowNull: false, unique: true },
      description: { type: Sequelize.STRING(255), allowNull: true },
      is_system: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      ...timestamps,
    });

    await queryInterface.createTable('role_permissions', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      role_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'roles', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      module: { type: Sequelize.STRING(40), allowNull: false },
      can_view: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      can_create: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      can_edit: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      ...timestamps,
    });
    await queryInterface.addIndex('role_permissions', ['role_id', 'module'], {
      unique: true,
      name: 'role_permissions_role_module',
    });

    const now = new Date();
    await queryInterface.bulkInsert(
      'roles',
      ROLES.map(({ name, description, is_system }) => ({ name, description, is_system, created_at: now, updated_at: now })),
    );
    const rows = await queryInterface.sequelize.query('SELECT id, name FROM roles', {
      type: Sequelize.QueryTypes.SELECT,
    });
    const idByName = Object.fromEntries(rows.map((r) => [r.name, r.id]));

    const permissionRows = ROLES.flatMap((role) =>
      Object.entries(role.permissions).map(([module, p]) => ({
        role_id: idByName[role.name],
        module,
        ...p,
        created_at: now,
        updated_at: now,
      })),
    );
    if (permissionRows.length) await queryInterface.bulkInsert('role_permissions', permissionRows);

    await queryInterface.addColumn('users', 'role_id', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'roles', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    });
    for (const role of ROLES) {
      await queryInterface.sequelize.query('UPDATE users SET role_id = ? WHERE role = ?', {
        replacements: [idByName[role.name], role.key],
      });
    }
    await queryInterface.changeColumn('users', 'role_id', { type: Sequelize.INTEGER.UNSIGNED, allowNull: false });
    await queryInterface.removeColumn('users', 'role');
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'role', {
      type: Sequelize.ENUM('admin', 'manager', 'sales'),
      allowNull: false,
      defaultValue: 'sales',
    });
    // Custom roles have no old equivalent: their users fall back to 'sales'.
    await queryInterface.sequelize.query(
      `UPDATE users u JOIN roles r ON r.id = u.role_id
       SET u.role = CASE WHEN r.is_system = 1 THEN 'admin' WHEN r.name = 'Manager' THEN 'manager' ELSE 'sales' END`,
    );
    // MySQL won't drop a column that still has a foreign key on it.
    const fks = await queryInterface.getForeignKeyReferencesForTable('users');
    for (const fk of fks.filter((f) => f.columnName === 'role_id')) {
      await queryInterface.removeConstraint('users', fk.constraintName);
    }
    await queryInterface.removeColumn('users', 'role_id');
    await queryInterface.dropTable('role_permissions');
    await queryInterface.dropTable('roles');
  },
};
