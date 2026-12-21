import { Sequelize } from 'sequelize';
import { env } from './env';

export const sequelize =
  env.DB_DIALECT === 'sqlite'
    ? new Sequelize({
        dialect: 'sqlite',
        storage: env.DB_STORAGE || 'vallalar-fast-fashion.sqlite',
        logging: env.NODE_ENV === 'development' ? (sql) => console.log(sql) : false,
        define: { underscored: true },
      })
    : new Sequelize(env.DB_NAME, env.DB_USER, env.DB_PASSWORD, {
        host: env.DB_HOST,
        port: env.DB_PORT,
        dialect: 'mysql',
        timezone: '+05:30',
        logging: env.NODE_ENV === 'development' ? (sql) => console.log(sql) : false,
        define: { underscored: true },
        ...(env.DB_SSL && { dialectOptions: { ssl: { rejectUnauthorized: false } } }),
        pool: { max: 10, min: 0, idle: 10_000 },
      });
