// Used by sequelize-cli for migrations and seeders.
require('dotenv').config();

// MySQL 8's default auth (caching_sha2_password) needs TLS, so SSL is on by default.
// Set DB_SSL=false for a server that has TLS disabled.
const useSsl = process.env.DB_SSL !== 'false';

const base = {
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD || null,
  database: process.env.DB_NAME,
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  dialect: 'mysql',
  timezone: '+05:30',
  define: { underscored: true },
  ...(useSsl && { dialectOptions: { ssl: { rejectUnauthorized: false } } }),
};

module.exports = {
  development: base,
  test: { ...base, database: `${process.env.DB_NAME}_test` },
  production: { ...base, logging: false },
};
