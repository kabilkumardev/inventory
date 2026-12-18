'use strict';

const bcrypt = require('bcryptjs');

/** Seeds the first admin account. Change the password right after first login. */
module.exports = {
  async up(queryInterface) {
    const email = process.env.SEED_ADMIN_EMAIL || 'admin@jkcs.local';
    const password = process.env.SEED_ADMIN_PASSWORD || 'Admin@123';

    await queryInterface.bulkInsert('users', [
      {
        name: 'Store Admin',
        email,
        password_hash: await bcrypt.hash(password, 10),
        role: 'admin',
        employee_code: 'EMP001',
        incentive_percent: 0,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('users', { email: process.env.SEED_ADMIN_EMAIL || 'admin@jkcs.local' });
  },
};
