// PM2 config: `npm run build && pm2 start ecosystem.config.cjs`
module.exports = {
  apps: [
    {
      name: 'vallalar-fast-fashion-backend',
      script: 'dist/server.js',
      instances: 1,
      env: { NODE_ENV: 'production' },
    },
  ],
};
