'use strict';

const bcrypt = require('bcryptjs');

/** Seeds the first admin account. Change the password right after first login. */
module.exports = {
  async up(queryInterface) {
    const email = process.env.SEED_ADMIN_EMAIL || 'admin@vallalar.local';
    const password = process.env.SEED_ADMIN_PASSWORD || 'Admin@123';

    // The built-in Administrator role, created by the roles-permissions migration
    const [admin] = await queryInterface.sequelize.query('SELECT id FROM roles WHERE is_system = 1 LIMIT 1', {
      type: queryInterface.sequelize.QueryTypes.SELECT,
    });
    if (!admin) throw new Error('Administrator role not found: run the migrations first');

    await queryInterface.bulkInsert('users', [
      {
        name: 'Store Admin',
        email,
        password_hash: await bcrypt.hash(password, 10),
        role_id: admin.id,
        employee_code: 'EMP001',
        incentive_percent: 0,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('users', { email: process.env.SEED_ADMIN_EMAIL || 'admin@vallalar.local' });
  },
};
