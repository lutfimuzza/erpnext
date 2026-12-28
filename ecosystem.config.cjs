const path = require('node:path');

const projectRoot = __dirname;

module.exports = {
  apps: [
    {
      name: 'erp-next-web',
      cwd: path.join(projectRoot, 'apps/web'),
      script: 'node_modules/next/dist/bin/next',
      args: 'start --hostname 127.0.0.1 --port 3211',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'erp-next-api',
      cwd: path.join(projectRoot, 'apps/api'),
      script: 'dist/main.js',
      env: {
        NODE_ENV: 'production',
        PORT: '4102',
        CORS_ORIGIN: 'https://erpold.casandraonline.com',
      },
    },
  ],
};
