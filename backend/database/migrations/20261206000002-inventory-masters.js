'use strict';

/**
 * Inventory module schema (from the admin/store prototype):
 *   Masters: brands, sub_categories (per category / product type), size_systems + sizes, colors, materials
 *   products        -> brand_id, sub_category_id, size_system_id (replaces free-text brand)
 *   product_variants-> size_id, color_id, material_id, sold_qty (replaces free-text size/color)
 *   stock_movements -> audit log of every stock change (stock in, sale, damaged, adjustment, ...)
 *   sequences       -> counters, e.g. auto-generated barcodes (JK10000001, ...)
 *
 * Tables products / product_variants were empty when this was written, so columns are dropped directly.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const timestamps = {
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
    };
    const id = { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true };
    const fk = (model, allowNull = false, onDelete = 'RESTRICT') => ({
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull,
      references: { model, key: 'id' },
      onUpdate: 'CASCADE',
      onDelete,
    });
    const simpleMaster = (extra = {}) => ({
      id,
      name: { type: Sequelize.STRING(100), allowNull: false, unique: true },
      ...extra,
      sort_order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...timestamps,
    });

    // MySQL DDL auto-commits, so no transaction here.
    const opt = {};
    {
      // ---------- Masters ----------
      await queryInterface.createTable('brands', simpleMaster(), opt);
      await queryInterface.createTable(
        'colors',
        simpleMaster({ hex_code: { type: Sequelize.STRING(9), allowNull: true } }),
        opt,
      );
      await queryInterface.createTable('materials', simpleMaster(), opt);
      await queryInterface.createTable('size_systems', simpleMaster(), opt);

      await queryInterface.createTable(
        'sizes',
        {
          id,
          size_system_id: fk('size_systems', false, 'CASCADE'),
          name: { type: Sequelize.STRING(30), allowNull: false },
          sort_order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps,
        },
        opt,
      );
      await queryInterface.addIndex('sizes', ['size_system_id', 'name'], { unique: true, ...opt });

      await queryInterface.createTable(
        'sub_categories',
        {
          id,
          category_id: fk('categories', false, 'CASCADE'),
          name: { type: Sequelize.STRING(100), allowNull: false },
          sort_order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
          is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps,
        },
        opt,
      );
      await queryInterface.addIndex('sub_categories', ['category_id', 'name'], { unique: true, ...opt });

      // categories = "product types" (Saree, T-Shirt, ...)
      await queryInterface.addColumn(
        'categories',
        'default_size_system_id',
        fk('size_systems', true, 'SET NULL'),
        opt,
      );
      await queryInterface.addColumn(
        'categories',
        'sort_order',
        { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        opt,
      );

      // ---------- products ----------
      await queryInterface.removeColumn('products', 'brand', opt);
      await queryInterface.addColumn('products', 'brand_id', fk('brands', true), opt);
      await queryInterface.addColumn('products', 'sub_category_id', fk('sub_categories', true), opt);
      await queryInterface.addColumn('products', 'size_system_id', fk('size_systems', true), opt);

      // ---------- product_variants ----------
      await queryInterface.removeColumn('product_variants', 'size', opt);
      await queryInterface.removeColumn('product_variants', 'color', opt);
      await queryInterface.addColumn('product_variants', 'size_id', fk('sizes', true), opt);
      await queryInterface.addColumn('product_variants', 'color_id', fk('colors', true), opt);
      await queryInterface.addColumn('product_variants', 'material_id', fk('materials', true), opt);
      await queryInterface.addColumn(
        'product_variants',
        'sold_qty',
        { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        opt,
      );
      await queryInterface.addIndex('product_variants', ['stock_qty'], opt);

      // ---------- stock_movements ----------
      await queryInterface.createTable(
        'stock_movements',
        {
          id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
          variant_id: fk('product_variants'),
          reason: {
            type: Sequelize.ENUM('opening', 'stock_in', 'sale', 'return', 'damaged', 'adjustment'),
            allowNull: false,
          },
          qty_change: { type: Sequelize.INTEGER, allowNull: false },
          stock_before: { type: Sequelize.INTEGER, allowNull: false },
          stock_after: { type: Sequelize.INTEGER, allowNull: false },
          unit_price: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
          note: { type: Sequelize.STRING(255), allowNull: true },
          user_id: fk('users', true, 'SET NULL'),
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
          },
        },
        opt,
      );
      await queryInterface.addIndex('stock_movements', ['variant_id', 'created_at'], opt);
      await queryInterface.addIndex('stock_movements', ['reason', 'created_at'], opt);
      await queryInterface.addIndex('stock_movements', ['created_at'], opt);

      // ---------- sequences ----------
      await queryInterface.createTable(
        'sequences',
        {
          name: { type: Sequelize.STRING(40), primaryKey: true },
          value: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0 },
        },
        opt,
      );
      await queryInterface.bulkInsert('sequences', [{ name: 'barcode', value: 10000000 }], opt);
    }
  },

  async down(queryInterface, Sequelize) {
    const opt = {};
    {
      await queryInterface.dropTable('sequences', opt);
      await queryInterface.dropTable('stock_movements', opt);

      for (const col of ['size_id', 'color_id', 'material_id']) {
        await queryInterface.removeColumn('product_variants', col, opt);
      }
      await queryInterface.removeColumn('product_variants', 'sold_qty', opt);
      await queryInterface.removeIndex('product_variants', ['stock_qty'], opt);
      await queryInterface.addColumn(
        'product_variants',
        'size',
        { type: Sequelize.STRING(20), allowNull: true },
        opt,
      );
      await queryInterface.addColumn(
        'product_variants',
        'color',
        { type: Sequelize.STRING(40), allowNull: true },
        opt,
      );

      for (const col of ['brand_id', 'sub_category_id', 'size_system_id']) {
        await queryInterface.removeColumn('products', col, opt);
      }
      await queryInterface.addColumn(
        'products',
        'brand',
        { type: Sequelize.STRING(100), allowNull: true },
        opt,
      );

      await queryInterface.removeColumn('categories', 'default_size_system_id', opt);
      await queryInterface.removeColumn('categories', 'sort_order', opt);

      await queryInterface.dropTable('sub_categories', opt);
      await queryInterface.dropTable('sizes', opt);
      await queryInterface.dropTable('size_systems', opt);
      await queryInterface.dropTable('materials', opt);
      await queryInterface.dropTable('colors', opt);
      await queryInterface.dropTable('brands', opt);
    }
  },
};
