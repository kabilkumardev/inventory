'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('sales', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      invoice_number: { type: Sequelize.STRING(30), allowNull: true, unique: true },
      request_id: { type: Sequelize.STRING(36), allowNull: false, unique: true },
      request_hash: { type: Sequelize.STRING(64), allowNull: false },
      payment_status: { type: Sequelize.ENUM('paid'), allowNull: false, defaultValue: 'paid' },
      customer_name: { type: Sequelize.STRING(120), allowNull: true },
      customer_phone: { type: Sequelize.STRING(20), allowNull: true },
      store_address: { type: Sequelize.STRING(255), allowNull: true },
      store_phone: { type: Sequelize.STRING(20), allowNull: true },
      subtotal: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      discount_total: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      gst_total: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      grand_total: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      amount_received: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      change_due: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      user_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.createTable('sale_items', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      sale_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'sales', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      variant_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: true,
        references: { model: 'product_variants', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      product_name: { type: Sequelize.STRING(160), allowNull: false },
      sku: { type: Sequelize.STRING(60), allowNull: false },
      barcode: { type: Sequelize.STRING(60), allowNull: false },
      variant_label: { type: Sequelize.STRING(180), allowNull: false, defaultValue: '' },
      unit_price: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      quantity: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false },
      discount_percent: { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
      discount_amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      gst_percent: { type: Sequelize.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
      taxable_amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      gst_amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      line_total: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });
    await queryInterface.addIndex('sale_items', ['sale_id']);
    await queryInterface.addIndex('sale_items', ['variant_id']);

    await queryInterface.createTable('sale_payments', {
      id: { type: Sequelize.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
      sale_id: {
        type: Sequelize.INTEGER.UNSIGNED,
        allowNull: false,
        references: { model: 'sales', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      method: { type: Sequelize.ENUM('cash', 'upi', 'card'), allowNull: false },
      amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      confirmed: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });
    await queryInterface.addIndex('sales', ['created_at']);
    await queryInterface.addIndex('sales', ['customer_name']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('sale_payments');
    await queryInterface.dropTable('sale_items');
    await queryInterface.dropTable('sales');
  },
};
